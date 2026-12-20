/**
 * Dựng gói dữ liệu rừng theo xã (.gpmbrung) từ thư mục gói GeoPackage đã tách theo ranh xã (module rừng, bước 9:
 * `chi-muc-goi-rung.json` + `xa-*.gpkg`). Chạy tại máy có dữ liệu — KHÔNG đưa dữ liệu thật hay gói kết quả vào kho mã.
 *
 *   npx tsx tools/dong-goi-rung.mts <thư mục gói xã> <tệp ra .gpmbrung>
 *
 * - Chỉ giữ các trường trong TRUONG_GIU (không có tên chủ rừng, người nhận khoán, ngày sinh…).
 * - Hình học lấy nguyên từ GeoPackage (WKB double); mỗi điểm phải nằm đúng lưới 1 cm, nếu không thì dừng (không làm tròn).
 * - Kiểm lại: giải mã từng khối, so từng điểm với nguồn.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { dongGoi, giaiMaXa, maHoaXa, TRUONG_GIU, type ChiMucGoiRung, type LoRung, type XaTrongGoi } from "../src/loi/rung/goi-du-lieu";
import type { ToaDo } from "../src/loi/kieu";

const [thuMuc, tepRa] = process.argv.slice(2);
if (!thuMuc || !tepRa) throw new Error("Cú pháp: dong-goi-rung.mts <thư mục gói xã> <tệp ra .gpmbrung>");
const cm = JSON.parse(readFileSync(join(thuMuc, "chi-muc-goi-rung.json"), "utf8"));

/** Đọc hình học GeoPackage (tiêu đề GP + WKB Polygon/MultiPolygon 2D). */
function docGpkg(g: Uint8Array): ToaDo[][][] {
  if (g[0] !== 0x47 || g[1] !== 0x50) throw new Error("Không phải hình học GeoPackage");
  const co = g[3]!;
  const env = (co >> 1) & 7;
  let p = 8 + [0, 32, 48, 48, 64][env]!;
  const dv = new DataView(g.buffer, g.byteOffset, g.byteLength);
  const doc = (): ToaDo[][][] => {
    const le = g[p] === 1;
    p += 1;
    const kieu = dv.getUint32(p, le);
    p += 4;
    const u32 = () => ((p += 4), dv.getUint32(p - 4, le));
    const f64 = () => ((p += 8), dv.getFloat64(p - 8, le));
    const da = () => {
      const nv = u32();
      const vanh: ToaDo[][] = [];
      for (let v = 0; v < nv; v++) {
        const n = u32();
        const r: ToaDo[] = [];
        for (let k = 0; k < n; k++) r.push([f64(), f64()]);
        vanh.push(r);
      }
      return vanh;
    };
    if (kieu === 3) return [da()];
    if (kieu === 6) {
      const n = u32();
      const ra: ToaDo[][][] = [];
      for (let i = 0; i < n; i++) ra.push(...doc());
      return ra;
    }
    throw new Error(`Kiểu hình học WKB ${kieu} chưa hỗ trợ (chỉ Polygon/MultiPolygon 2D)`);
  };
  return doc();
}

const xa: XaTrongGoi[] = [];
const khoi: Record<string, Uint8Array> = {};
let tongLo = 0, tongDiem = 0, khongHinh = 0;
const t0 = Date.now();
for (const d of cm.donVi as { ma: string; ten: string; tep: string; soLo: number }[]) {
  const db = new DatabaseSync(join(thuMuc, d.tep), { readOnly: true });
  const cotCo = new Set((db.prepare("pragma table_info(thuoc_tinh)").all() as { name: string }[]).map((r) => r.name));
  const truong = TRUONG_GIU.filter((t) => cotCo.has(t));
  const tt = new Map<number, Record<string, string | number>>();
  for (const r of db.prepare(`select ${truong.map((t) => `"${t}"`).join(",")} from thuoc_tinh`).all() as Record<string, string | number | null>[]) {
    const o: Record<string, string | number> = {};
    for (const t of truong) if (r[t] !== null && r[t] !== undefined && r[t] !== "") o[t] = r[t] as string | number;
    tt.set(Number(r.nguon_stt), o);
  }
  const dsLo: LoRung[] = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, dienTich = 0;
  for (const r of db.prepare("select nguon_stt, geom from lo_rung order by nguon_stt").all() as { nguon_stt: number; geom: Uint8Array | null }[]) {
    if (!r.geom) {
      khongHinh++;
      continue;
    }
    const phan = docGpkg(r.geom);
    for (const v of phan) for (const ring of v) for (const [x, y] of ring) {
      tongDiem++;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    const thuocTinh = tt.get(Number(r.nguon_stt)) ?? { nguon_stt: r.nguon_stt };
    dienTich += Number(thuocTinh.dtich ?? 0) || 0;
    dsLo.push({ phan, thuocTinh });
  }
  db.close();
  if (!dsLo.length) {
    console.log(`  bỏ ${d.ten}: không có lô có hình`);
    continue;
  }
  const b = maHoaXa(dsLo, [...truong]);
  // kiểm lại từng điểm
  const lai = giaiMaXa(b);
  if (lai.length !== dsLo.length) throw new Error(`${d.ten}: số lô giải mã ${lai.length} ≠ ${dsLo.length}`);
  lai.forEach((l, i) => {
    const g = dsLo[i]!;
    if (JSON.stringify(l.phan) !== JSON.stringify(g.phan)) throw new Error(`${d.ten}: lô ${i} giải mã khác nguồn`);
    if (JSON.stringify(l.thuocTinh) !== JSON.stringify(g.thuocTinh)) throw new Error(`${d.ten}: thuộc tính lô ${i} khác nguồn`);
  });
  const ma = String(d.ma);
  const tep = `xa/${ma}.bin`;
  khoi[tep] = b;
  xa.push({ ma, ten: d.ten, soLo: dsLo.length, dienTich: Math.round(dienTich * 100) / 100, tep, khung: [x0, y0, x1, y1] });
  tongLo += dsLo.length;
  console.log(`  ${d.ten}: ${dsLo.length} lô, ${(b.length / 1e6).toFixed(1)} MB (đã kiểm từng điểm)`);
}

const chiMuc: ChiMucGoiRung = {
  loai: "du-lieu-rung-theo-xa",
  phienBan: 1,
  ngayTao: new Date().toISOString(),
  nguon: { tep: cm.nguon.tep, soBanGhi: cm.nguon.soBanGhiHopLe, ngayTach: cm.ngayTao },
  he: cm.he,
  moTaHe: cm.moTaHe,
  canCuPhanNhom: cm.cauHinh.canCu,
  quyTacGan: `${cm.ranh?.quyTac ?? ""} (ranh: ${cm.ranh?.tep ?? cm.truongDonVi})`,
  truong: [...TRUONG_GIU],
  xa,
  ghiChu: [
    `Tách từ ${cm.nguon.tep} (${cm.nguon.soBanGhiHopLe.toLocaleString("vi-VN")} bản ghi) theo ranh 75 xã/phường; ${tongLo.toLocaleString("vi-VN")} lô có hình${khongHinh ? `, ${khongHinh} bản ghi không có hình bị bỏ` : ""}.`,
    ...(cm.ranh?.canhBao ?? []),
    "Hình học gốc, tọa độ nguyên giá trị (lưới 1 cm của tệp gốc). Không chứa thông tin cá nhân (tên chủ rừng, người nhận khoán…).",
  ],
};
const goi = dongGoi(chiMuc, khoi);
writeFileSync(tepRa, goi);
console.log(`Xong: ${xa.length} đơn vị, ${tongLo.toLocaleString("vi-VN")} lô, ${tongDiem.toLocaleString("vi-VN")} điểm → ${tepRa} (${(goi.length / 1e6).toFixed(1)} MB), ${((Date.now() - t0) / 1000).toFixed(0)} s`);
