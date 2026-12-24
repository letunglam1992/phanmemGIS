/**
 * Dựng gói "Quy hoạch tỉnh Sơn La" (.gpmbrung, phiên bản 2) từ bản vẽ DGN V8 quy hoạch tỉnh.
 *   NODE_OPTIONS="--max-old-space-size=12000" npx tsx tools/dong-goi-qh-dgn.mts <tệp .dgn> <ranh75.geojson> <ra.gpmbrung> [KTT] [múi]
 * - Hệ tọa độ: DGN không ghi hệ → tham số KTT/múi do người dùng xác nhận (mặc định không có: bắt buộc nhập).
 * - Lấy mọi vùng kín (shape, complex shape) trừ level khung bảng; giữ màu gốc của bản vẽ (chỉ số màu và mã màu),
 *   level, tên level; nhãn = các dòng chữ nằm trong vùng (gán cho vùng nhỏ nhất chứa điểm đặt chữ), ghi nguyên văn.
 *   Không tự diễn giải màu thành loại đất.
 * - Gán xã: vùng giao ranh xã nào (diện tích giao > 0, JSTS) thì có trong gói của xã đó (nguyên hình, không cắt);
 *   ghi tỷ lệ diện tích nằm trong xã. Vùng không giao xã nào → "Ngoài ranh giới" (chú giải, khung…).
 * - Tọa độ DGN V8 là số thực → lưu lưới 1 mm, ghi sai số lớn nhất. Kiểm lại từng điểm sau giải mã.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { docDgnV8, giaiMaTcvn3, type PhanTu } from "@gpmb/gis";
import GeometryFactory from "jsts/org/locationtech/jts/geom/GeometryFactory.js";
import Coordinate from "jsts/org/locationtech/jts/geom/Coordinate.js";
import SnapIfNeededOverlayOp from "jsts/org/locationtech/jts/operation/overlay/snap/SnapIfNeededOverlayOp.js";
import OverlayOp from "jsts/org/locationtech/jts/operation/overlay/OverlayOp.js";
import BufferOp from "jsts/org/locationtech/jts/operation/buffer/BufferOp.js";
import IsValidOp from "jsts/org/locationtech/jts/operation/valid/IsValidOp.js";
import { giaiMaXa, laNhanToaDo, maHoaXa, dongGoi, type ChiMucGoiRung, type LoRung, type XaTrongGoi } from "../src/loi/rung/goi-du-lieu";
import { hamDoi, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import type { ToaDo } from "../src/loi/kieu";

const [tepDgn, tepRanh, tepRa, kttS, muiS] = process.argv.slice(2);
if (!tepDgn || !tepRanh || !tepRa || !kttS || !muiS) throw new Error("Cách dùng: dong-goi-qh-dgn.mts <tệp .dgn> <ranh75.geojson> <ra.gpmbrung> <KTT> <múi 3|6>");
const he: HeToaDo = { loai: "VN2000", kinhTuyenTruc: Number(kttS), mui: Number(muiS) === 6 ? 6 : 3 };
const LUOI = 1000;
const LEVEL_BO = new Set([135]); // Khung_bang
const LEVEL_CHU = new Set([8, 133]);
const tenTep = tepDgn.split(/[\\/]/).pop()!;

interface G {
  getArea(): number;
  isEmpty(): boolean;
  getEnvelopeInternal(): { getMinX(): number; getMaxX(): number; getMinY(): number; getMaxY(): number; intersects(e: unknown): boolean };
}
const gf = new GeometryFactory();
const giao = SnapIfNeededOverlayOp.overlayOp as unknown as (a: G, b: G, op: number) => G;
const INTERSECTION = OverlayOp.INTERSECTION as number;
const dem0 = (g: G) => (BufferOp.bufferOp as unknown as (g: G, d: number) => G)(g, 0);
const hopLe = (g: G) => new IsValidOp(g as never).isValid();
const vongKin = (r: ToaDo[]) => (r[0]![0] === r[r.length - 1]![0] && r[0]![1] === r[r.length - 1]![1] ? r : [...r, r[0]!]);
const taoVung = (vanh: ToaDo[][]): G => {
  const ring = (r: ToaDo[]) => gf.createLinearRing(vongKin(r).map(([x, y]) => new Coordinate(x, y)));
  const g = gf.createPolygon(ring(vanh[0]!), vanh.slice(1).map(ring)) as unknown as G;
  return hopLe(g) ? g : dem0(g);
};
const trong = (x: number, y: number, r: ToaDo[]) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i]!, [xj, yj] = r[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

const t0 = Date.now();
const ban = docDgnV8(new Uint8Array(readFileSync(tepDgn)));
console.log(`Đọc DGN: ${ban.phanTu.length} phần tử, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
const mauHex = (m: number) => ban.bangMau?.[m] ?? `#${"000000"}`;

// ---- vùng kín
interface Vung { pt: PhanTu & { diem: { x: number; y: number }[] }; r: ToaDo[]; dt: number; khung: [number, number, number, number]; g?: G; nhan: string[] }
const dsVung: Vung[] = [];
let boLoi = 0;
for (const p of ban.phanTu) {
  if (p.laThanhPhan || (p.loai !== "VUNG" && p.loai !== "VUNG_PHUC") || LEVEL_BO.has(p.lop)) continue;
  const r = p.diem.map((d) => [d.x, d.y] as ToaDo);
  if (r.length > 1 && r[0]![0] === r[r.length - 1]![0] && r[0]![1] === r[r.length - 1]![1]) r.pop();
  if (r.length < 3) {
    boLoi++;
    continue;
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [x, y] = r[i]!;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    s += (r[j]![0] - x) * (r[j]![1] + y);
  }
  dsVung.push({ pt: p as Vung["pt"], r, dt: Math.abs(s / 2), khung: [x0, y0, x1, y1], nhan: [] });
}

// ---- nhãn: chữ trong vùng nhỏ nhất chứa điểm đặt
const LUOI_TIM = 2000;
const o = new Map<string, Vung[]>();
for (const v of dsVung)
  for (let a = Math.floor(v.khung[0] / LUOI_TIM); a <= Math.floor(v.khung[2] / LUOI_TIM); a++)
    for (let b = Math.floor(v.khung[1] / LUOI_TIM); b <= Math.floor(v.khung[3] / LUOI_TIM); b++) (o.get(`${a},${b}`) ?? o.set(`${a},${b}`, []).get(`${a},${b}`)!).push(v);
let soChu = 0, chuNgoai = 0;
for (const p of ban.phanTu) {
  if (p.loai !== "CHU" || !LEVEL_CHU.has(p.lop)) continue;
  const s = (p.chuUnicode ?? giaiMaTcvn3(p.byteChu).chu).trim();
  if (!s) continue;
  soChu++;
  const { x, y } = p.goc;
  let tot: Vung | null = null;
  for (const v of o.get(`${Math.floor(x / LUOI_TIM)},${Math.floor(y / LUOI_TIM)}`) ?? [])
    if (x >= v.khung[0] && x <= v.khung[2] && y >= v.khung[1] && y <= v.khung[3] && (!tot || v.dt < tot.dt) && trong(x, y, v.r)) tot = v;
  if (tot) tot.nhan.push(s);
  else chuNgoai++;
}

// ---- ranh xã (chiếu sang hệ đã xác nhận)
const doi = hamDoi(WGS84, he);
const ranh = JSON.parse(readFileSync(tepRanh, "utf8")) as { features: { properties: { ten: string; stt: number }; geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] };
const dsXa = ranh.features.map((f) => {
  const ps = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
  const g = ps.map((p) => taoVung(p.map((r) => r.map((q) => doi(q as ToaDo)))));
  return { ma: String(f.properties.stt), ten: f.properties.ten, g, env: g.map((x) => x.getEnvelopeInternal()) };
});

const theoXa = new Map<string, LoRung[]>();
const dtXa = new Map<string, number>();
let loiGiao = 0, soNgoai = 0;
const hopNhan = new Map<number, Map<string, number>>();
dsVung.forEach((v, k) => {
  if (k % 1000 === 0) console.log(`  gán xã ${k}/${dsVung.length} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  let g: G;
  try {
    g = taoVung([v.r]);
  } catch {
    loiGiao++;
    return;
  }
  const dtG = g.getArea();
  const env = g.getEnvelopeInternal();
  const gan: { ma: string; tl: number }[] = [];
  for (const x of dsXa)
    x.g.forEach((xg, i) => {
      if (!x.env[i]!.intersects(env)) return;
      let a = 0;
      try {
        a = giao(g, xg, INTERSECTION).getArea();
      } catch {
        try {
          a = giao(dem0(g), dem0(xg), INTERSECTION).getArea();
        } catch {
          loiGiao++; // không tính được diện tích giao → không gán vào xã này (ghi số lần ở ghi chú)
        }
      }
      if (a > 0) {
        const c = gan.find((q) => q.ma === x.ma);
        if (c) c.tl += a;
        else gan.push({ ma: x.ma, tl: a });
      }
    });
  const mau = v.pt.mau;
  const nh = v.nhan.join(" | "), nhMau = v.nhan.filter((s) => !laNhanToaDo(s)).join(" | ");
  if (nhMau) {
    const m = hopNhan.get(mau) ?? hopNhan.set(mau, new Map()).get(mau)!;
    m.set(nhMau, (m.get(nhMau) ?? 0) + 1);
  }
  const co = {
    nguon_stt: v.pt.stt,
    level: v.pt.lop,
    ten_level: ban.tenLop?.[v.pt.lop] ?? "",
    mau_dgn: mau,
    mau: mauHex(mau),
    nhan: nh,
    dien_tich_ha: Math.round((dtG / 1e4) * 10000) / 10000,
  };
  if (!gan.length) {
    soNgoai++;
    (theoXa.get("NGOAI_RANH") ?? theoXa.set("NGOAI_RANH", []).get("NGOAI_RANH")!).push({ phan: [[v.r]], thuocTinh: { ...co, so_xa: 0, ty_le_trong_xa: 0 } });
    return;
  }
  for (const q of gan) {
    (theoXa.get(q.ma) ?? theoXa.set(q.ma, []).get(q.ma)!).push({ phan: [[v.r]], thuocTinh: { ...co, so_xa: gan.length, ty_le_trong_xa: Math.round((q.tl / dtG) * 1000) / 10 } });
    dtXa.set(q.ma, (dtXa.get(q.ma) ?? 0) + q.tl / 1e4);
  }
});

// ---- bảng màu: mỗi chỉ số màu một dòng, kèm nhãn gặp nhiều nhất (chỉ để tham khảo)
const demMau = new Map<number, number>();
for (const v of dsVung) demMau.set(v.pt.mau, (demMau.get(v.pt.mau) ?? 0) + 1);
const bang: Record<string, { nhan: string; mau: string }> = {};
for (const [m, n] of [...demMau].sort((a, b) => b[1] - a[1])) {
  const nh = [...(hopNhan.get(m) ?? new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => s);
  bang[mauHex(m)] ??= { nhan: `Màu ${mauHex(m)} (${n} vùng)${nh.length ? ` — nhãn thường gặp: ${nh.join("; ")}` : ""}`, mau: mauHex(m) };
}

const truong = ["nguon_stt", "level", "ten_level", "mau_dgn", "mau", "nhan", "dien_tich_ha", "so_xa", "ty_le_trong_xa"];
const saiSo = { max: 0 };
const khoi: Record<string, Uint8Array> = {};
const xa: XaTrongGoi[] = [];
let tongDiem = 0;
const thuTu = [...theoXa.keys()].sort((a, b) => (a === "NGOAI_RANH" ? 1e9 : Number(a)) - (b === "NGOAI_RANH" ? 1e9 : Number(b)));
for (const ma of thuTu) {
  const lo = theoXa.get(ma)!;
  const b = maHoaXa(lo, truong, { luoi: LUOI, lamTron: true, saiSo });
  const lai = giaiMaXa(b);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  lai.forEach((l, k) => {
    for (const t of truong) if ((l.thuocTinh[t] ?? null) !== (lo[k]!.thuocTinh[t] ?? null)) throw new Error(`xã ${ma} vùng ${k}: thuộc tính ${t} lệch`);
    const r = l.phan[0]![0]!, rg = lo[k]!.phan[0]![0]!;
    if (r.length !== rg.length) throw new Error(`xã ${ma} vùng ${k}: số điểm lệch`);
    r.forEach(([x, y], q) => {
      if (Math.abs(x - rg[q]![0]) > 0.0005 + 1e-9 || Math.abs(y - rg[q]![1]) > 0.0005 + 1e-9) throw new Error(`xã ${ma} vùng ${k}: điểm lệch > 0,5 mm`);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      tongDiem++;
    });
  });
  khoi[`xa/${ma}.bin`] = b;
  const ten = ma === "NGOAI_RANH" ? "Ngoài ranh giới (chú dẫn, khung…)" : dsXa.find((x) => x.ma === ma)!.ten;
  xa.push({ ma, ten, soLo: lo.length, dienTich: Math.round((dtXa.get(ma) ?? 0) * 100) / 100, tep: `xa/${ma}.bin`, khung: [x0, y0, x1, y1] });
}

const lv48 = dsVung.filter((v) => v.pt.lop === 48).length;
const chiMuc: ChiMucGoiRung = {
  loai: "du-lieu-rung-theo-xa",
  phienBan: 2,
  chuDe: "qh-tinh",
  tenChuDe: "Quy hoạch tỉnh Sơn La",
  ngayTao: new Date().toISOString(),
  nguon: { tep: tenTep, soBanGhi: dsVung.length },
  he,
  moTaHe: `VN-2000, KTT ${he.kinhTuyenTruc}°00′, múi ${he.mui}° — người dùng xác nhận ngày 21/12/2026 (DGN không ghi hệ)`,
  luoi: LUOI,
  saiSoLuoi: saiSo.max,
  canCuPhanNhom: "Màu và nhãn giữ nguyên theo bản vẽ DGN gốc (chỉ số màu của phần tử; nhãn là chữ nằm trong vùng). Phần mềm không tự diễn giải màu thành loại đất — đối chiếu chú dẫn của bản đồ.",
  quyTacGan: "Vùng giao ranh xã nào (diện tích giao > 0) thì có trong xã đó, giữ nguyên hình (không cắt theo ranh); cột ty_le_trong_xa = % diện tích vùng nằm trong xã",
  truong,
  lop: [
    { ma: "sdd", ten: "QH tỉnh – vùng sử dụng đất (level 48)", tenNgan: "QH tỉnh SDĐ", truongMau: "mau", bang, truongNhan: ["nhan"], doDucNen: 0.55, loc: { truong: "level", giaTri: [48] } },
    { ma: "khac", ten: "QH tỉnh – vùng khác (khoáng sản, du lịch, khu đất…)", tenNgan: "QH tỉnh khác", truongMau: "mau", bang, truongNhan: ["ten_level", "nhan"], doDucNen: 0.4, loc: { truong: "level", giaTri: [48], nguoc: true }, macDinhTat: true },
  ],
  xa,
  ghiChu: [
    `Từ ${tenTep}: ${dsVung.length.toLocaleString("vi-VN")} vùng kín (level 48: ${lv48.toLocaleString("vi-VN")}), ${tongDiem.toLocaleString("vi-VN")} điểm (tính cả vùng lặp ở nhiều xã); bỏ ${boLoi} vùng ít hơn 3 điểm và level khung bảng.`,
    `${soChu.toLocaleString("vi-VN")} dòng chữ ở level 8, 133 làm nhãn; ${chuNgoai.toLocaleString("vi-VN")} dòng không nằm trong vùng nào (không dùng).`,
    `${soNgoai.toLocaleString("vi-VN")} vùng không giao xã nào → "Ngoài ranh giới". ${loiGiao} lần không tính được giao (JSTS).`,
    `Tọa độ DGN V8 là số thực; gói lưu lưới 1 mm, sai số lớn nhất ${(saiSo.max * 1000).toFixed(3)} mm. Không đơn giản hóa hình.`,
    "Đây là bản vẽ quy hoạch (CAD), độ chính xác theo bản vẽ gốc; dùng tra cứu, không thay hồ sơ quy hoạch được duyệt.",
  ],
};
const ra = dongGoi(chiMuc, khoi);
writeFileSync(tepRa, ra);
console.log(`Gói ${tepRa}: ${(ra.length / 1e6).toFixed(1)} MB, ${xa.length} đơn vị, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log(chiMuc.ghiChu.join("\n"));
