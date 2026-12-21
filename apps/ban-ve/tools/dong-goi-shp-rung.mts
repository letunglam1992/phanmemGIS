/**
 * Dựng gói "Hiện trạng rừng 2025" (.gpmbrung, phiên bản 2) từ shapefile toàn tỉnh (Polygon, kèm .dbf UTF-8, .prj).
 *   NODE_OPTIONS="--max-old-space-size=12000" npx tsx tools/dong-goi-shp-rung.mts <tệp .shp> <ranh75.geojson> <ra.gpmbrung>
 * - Gán xã theo trường XA của chính dữ liệu (tên xã mới), đối chiếu tên với ranh 75 xã → mã = số thứ tự trong ranh;
 *   tên không khớp thì dừng (không tự đoán).
 * - Tọa độ tệp gốc là số thực tùy ý (không theo lưới) → lưu theo lưới 1 mm, ghi sai số lớn nhất vào chỉ mục.
 * - Chỉ giữ trường trong TRUONG_HTR (không có tên chủ rừng, người nhận khoán, ngày sinh…).
 * - Kiểm lại: giải mã từng khối, so từng điểm (|sai| ≤ 0,5 mm) và từng thuộc tính.
 * Không đưa dữ liệu thật hay gói ra kho mã.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { giaiMaXa, maHoaXa, dongGoi, NHOM_HIEN_TRANG, type ChiMucGoiRung, type LoRung, type XaTrongGoi } from "../src/loi/rung/goi-du-lieu";
import type { ToaDo } from "../src/loi/kieu";

const [tepShp, tepRanh, tepRa] = process.argv.slice(2);
if (!tepShp || !tepRanh || !tepRa) throw new Error("Cách dùng: dong-goi-shp-rung.mts <tệp .shp> <ranh75.geojson> <ra.gpmbrung>");
const goc = tepShp.replace(/\.shp$/i, "");

/** Trường giữ lại (theo tên trong .dbf). Bỏ: CHURUNG, MACHUR, NGUOINK, NGUOITRCH, MANGNK, MANGTRCH, NGSINH, KD, VD, CAPKD, CAPVD, VITRITHUA, TINH, MATINH, MAHUYEN. */
export const TRUONG_HTR = [
  "TT", "ID", "MAXA", "XA", "TK", "KHOANH", "LO", "THUAD", "TOBANDO", "DIADANH", "DTICH", "NGGOCR", "LDLR", "MALDLR", "SLDLR",
  "NAMTR", "CAPTUOI", "KTAN", "NGGOCRT", "THANHRUNG", "MGO", "MTR", "MGOLO", "MTNLO", "LAPDIA", "MALR3", "MDSD", "MAMDSD",
  "DTUONG", "TRCHAP", "QUYENSD", "THOIHANSD", "KHOAN", "NQH", "LOCU", "HUYEN",
];
const LUOI = 1000;

const t0 = Date.now();
const prj = readFileSync(`${goc}.prj`, "utf8");
if (!/VN_2000/i.test(prj) || !/Central_Meridian",105\.0/.test(prj) || !/Scale_Factor",0\.9996/.test(prj))
  throw new Error(`Tệp .prj không phải VN-2000 KTT 105° k 0,9996 như dự kiến — dừng để người dùng khai báo hệ:\n${prj}`);
const cpg = readFileSync(`${goc}.cpg`, "utf8").trim();
if (!/utf-?8/i.test(cpg)) throw new Error(`Bảng mã .cpg = ${cpg} (cần UTF-8).`);

// ---- DBF
const dbf = readFileSync(`${goc}.dbf`);
const soBan = dbf.readUInt32LE(4), dauDai = dbf.readUInt16LE(8), banDai = dbf.readUInt16LE(10);
const truongDbf: { ten: string; kieu: string; vt: number; dai: number }[] = [];
for (let o = 32, vt = 1; dbf[o] !== 0x0d; o += 32) {
  const ten = dbf.subarray(o, o + 11).toString("latin1").replace(/\0.*$/, "");
  const dai = dbf[o + 16]!;
  truongDbf.push({ ten, kieu: String.fromCharCode(dbf[o + 11]!), vt, dai });
  vt += dai;
}
const thieu = TRUONG_HTR.filter((t) => !truongDbf.some((f) => f.ten === t));
if (thieu.length) throw new Error(`.dbf thiếu trường: ${thieu.join(", ")}`);
const giu = truongDbf.filter((f) => TRUONG_HTR.includes(f.ten));
const docDong = (i: number): Record<string, string | number> => {
  const o = dauDai + i * banDai;
  const r: Record<string, string | number> = {};
  for (const f of giu) {
    const s = dbf.subarray(o + f.vt, o + f.vt + f.dai).toString("utf8").trim();
    if (!s || s === "*") {
      if (s === "*") r[f.ten] = s;
      continue;
    }
    if (f.kieu === "N" || f.kieu === "F") {
      const v = Number(s);
      r[f.ten] = Number.isFinite(v) ? v : s;
    } else r[f.ten] = s;
  }
  return r;
};

// ---- SHP (Polygon, kiểu 5)
const shp = readFileSync(tepShp);
if (shp.readInt32BE(0) !== 9994 || shp.readInt32LE(32) !== 5) throw new Error("Không phải shapefile Polygon (kiểu 5).");
const dienTichKy = (r: ToaDo[]) => {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[i]![0] - r[j]![0]) * (r[i]![1] + r[j]![1]);
  return s / 2; // Σ(x₂−x₁)(y₂+y₁) > 0: chiều kim đồng hồ (vành ngoài theo quy ước shapefile)
};
const trong = (x: number, y: number, r: ToaDo[]) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i]!, [xj, yj] = r[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
let loMoCoi = 0;
function docHinh(o: number, dai: number): ToaDo[][][] | null {
  const kieu = shp.readInt32LE(o);
  if (kieu === 0) return null;
  if (kieu !== 5) throw new Error(`Bản ghi kiểu ${kieu} (chỉ đọc Polygon).`);
  const np = shp.readInt32LE(o + 36), nd = shp.readInt32LE(o + 40);
  if (44 + 4 * np + 16 * nd > dai) throw new Error("Bản ghi shp bị cắt.");
  const vanh: ToaDo[][] = [];
  for (let k = 0; k < np; k++) {
    const a = shp.readInt32LE(o + 44 + 4 * k), b = k + 1 < np ? shp.readInt32LE(o + 44 + 4 * (k + 1)) : nd;
    const r: ToaDo[] = new Array(b - a);
    for (let q = a; q < b; q++) {
      const p = o + 44 + 4 * np + 16 * q;
      r[q - a] = [shp.readDoubleLE(p), shp.readDoubleLE(p + 8)];
    }
    vanh.push(r);
  }
  // vành ngoài (kim đồng hồ) + lỗ (ngược) → nhóm lỗ vào vành ngoài chứa điểm đầu của lỗ
  const phan: ToaDo[][][] = [];
  const lo: ToaDo[][] = [];
  for (const r of vanh) (dienTichKy(r) >= 0 ? phan.push([r]) : lo.push(r));
  for (const h of lo) {
    const [x, y] = h[0]!;
    const cha = phan.find((p) => trong(x, y, p[0]!));
    if (cha) cha.push(h);
    else {
      phan.push([h]); // lỗ không nằm trong vành ngoài nào → giữ như một phần riêng (không bỏ dữ liệu)
      loMoCoi++;
    }
  }
  return phan;
}

// ---- ranh 75 xã: tên → stt
const chuan = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const ranh = JSON.parse(readFileSync(tepRanh, "utf8")) as { features: { properties: { ten: string; stt: number } }[] };
const maTheoTen = new Map(ranh.features.map((f) => [chuan(f.properties.ten), { ma: String(f.properties.stt), ten: f.properties.ten }]));

const nhomHT = (m: unknown) => {
  const v = typeof m === "number" ? m : NaN;
  if (v >= 1 && v <= 61) return "B1";
  if (v >= 65 && v <= 76) return "B2";
  if (v >= 77 && v <= 98) return "CHUA_CO_RUNG";
  return "CHO_KIEM_TRA";
};

// Lượt 1 chỉ ghi vị trí bản ghi theo xã; lượt 2 dựng hình từng xã rồi bỏ (bộ nhớ chỉ cỡ một xã — chạy được trên máy CI 7 GB).
const theoXa = new Map<string, { ten: string; ban: [number, number, number][]; khongHinh: number; dt: number }>();
const maVsLdlr = new Map<number, Map<string, number>>();
let o = 100, i = 0, soKhongHinh = 0;
const truongGoi = ["nguon_stt", ...TRUONG_HTR, "nhom_hien_trang"];
while (o < shp.length) {
  const so = shp.readInt32BE(o), dai = shp.readInt32BE(o + 4) * 2;
  if (so !== i + 1) throw new Error(`Số bản ghi shp ${so} ≠ ${i + 1}.`);
  const tt = docDong(i);
  const x = maTheoTen.get(chuan(String(tt.XA ?? "")));
  if (!x) throw new Error(`Bản ghi ${i + 1}: tên xã "${tt.XA}" không có trong ranh 75 xã — dừng (không tự gán).`);
  const nhom = theoXa.get(x.ma) ?? theoXa.set(x.ma, { ten: x.ten, ban: [], khongHinh: 0, dt: 0 }).get(x.ma)!;
  nhom.dt += typeof tt.DTICH === "number" ? tt.DTICH : 0;
  if (typeof tt.MALDLR === "number") {
    const m = maVsLdlr.get(tt.MALDLR) ?? maVsLdlr.set(tt.MALDLR, new Map()).get(tt.MALDLR)!;
    m.set(String(tt.LDLR ?? ""), (m.get(String(tt.LDLR ?? "")) ?? 0) + 1);
  }
  if (shp.readInt32LE(o + 8) === 0) {
    nhom.khongHinh++;
    soKhongHinh++;
  } else nhom.ban.push([i, o + 8, dai]);
  o += 8 + dai;
  i++;
}
if (i !== soBan) throw new Error(`.shp có ${i} bản ghi, .dbf có ${soBan}.`);
console.log(`Đọc ${i} bản ghi (${soKhongHinh} không có hình) trong ${((Date.now() - t0) / 1000).toFixed(0)} s`);

// ---- mã hóa + kiểm lại
const saiSo = { max: 0 };
const khoi: Record<string, Uint8Array> = {};
const xa: XaTrongGoi[] = [];
let tongDiem = 0;
for (const [ma, n0] of [...theoXa].sort((a, b) => Number(a[0]) - Number(b[0]))) {
  const n = { ...n0, lo: n0.ban.map(([k, vt, dai]): LoRung => { const tt = docDong(k); return { phan: docHinh(vt, dai)!, thuocTinh: { nguon_stt: k + 1, ...tt, nhom_hien_trang: nhomHT(tt.MALDLR) } }; }) };
  const b = maHoaXa(n.lo, truongGoi, { luoi: LUOI, lamTron: true, saiSo });
  const lai = giaiMaXa(b);
  if (lai.length !== n.lo.length) throw new Error(`${n.ten}: số lô sau giải mã lệch.`);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  lai.forEach((l, k) => {
    const g = n.lo[k]!;
    for (const t of truongGoi) if ((l.thuocTinh[t] ?? null) !== (g.thuocTinh[t] ?? null)) throw new Error(`${n.ten} lô ${k}: thuộc tính ${t} lệch.`);
    if (l.phan.length !== g.phan.length) throw new Error(`${n.ten} lô ${k}: số phần lệch.`);
    l.phan.forEach((p, a) =>
      p.forEach((r, v) => {
        const rg = g.phan[a]![v]!;
        if (r.length !== rg.length) throw new Error(`${n.ten} lô ${k}: số điểm lệch.`);
        r.forEach(([x, y], q) => {
          if (Math.abs(x - rg[q]![0]) > 0.0005 + 1e-9 || Math.abs(y - rg[q]![1]) > 0.0005 + 1e-9) throw new Error(`${n.ten} lô ${k}: điểm lệch quá 0,5 mm.`);
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
          tongDiem++;
        });
      }),
    );
  });
  khoi[`xa/${ma}.bin`] = b;
  xa.push({ ma, ten: n.ten, soLo: n.lo.length, dienTich: Math.round(n.dt * 100) / 100, tep: `xa/${ma}.bin`, khung: [x0, y0, x1, y1] });
}

const banMa = [...maVsLdlr].sort((a, b) => a[0] - b[0]).map(([m, ld]) => `${m}=${[...ld].sort((a, b) => b[1] - a[1])[0]![0]}`);
const chiMuc: ChiMucGoiRung = {
  loai: "du-lieu-rung-theo-xa",
  phienBan: 2,
  chuDe: "htr-2025",
  tenChuDe: "Hiện trạng rừng 2025",
  ngayTao: new Date().toISOString(),
  nguon: { tep: goc.split(/[\\/]/).pop() + ".shp", soBanGhi: i },
  he: { loai: "VN2000", kinhTuyenTruc: 105, mui: 6 },
  moTaHe: "VN-2000 UTM múi 48 (KTT 105°, k = 0,9996) — theo tệp .prj của dữ liệu",
  luoi: LUOI,
  saiSoLuoi: saiSo.max,
  canCuPhanNhom:
    "Theo trường Maldlr, cùng quy ước mã người dùng đã xác nhận ngày 20/12/2026 cho bản đồ rừng (1–61 rừng tự nhiên, 65–76 rừng trồng, 77–98 đất chưa có rừng/đất khác); mã khác hoặc trống → chờ kiểm tra.",
  quyTacGan: "Theo trường XA (tên xã) của chính dữ liệu, đối chiếu tên với ranh 75 xã/phường",
  truong: truongGoi,
  lop: [{ ma: "ht", ten: "Hiện trạng rừng 2025", tenNgan: "HT rừng 2025", truongMau: "nhom_hien_trang", bang: NHOM_HIEN_TRANG, truongNhan: ["TK", "KHOANH", "LO"] }],
  xa,
  ghiChu: [
    `Từ ${goc.split(/[\\/]/).pop()}.shp: ${i.toLocaleString("vi-VN")} bản ghi; ${(i - soKhongHinh).toLocaleString("vi-VN")} lô có hình, ${tongDiem.toLocaleString("vi-VN")} điểm.`,
    `${soKhongHinh.toLocaleString("vi-VN")} bản ghi không có hình (chỉ có thuộc tính) — không vẽ được, không đưa vào lớp.`,
    `Tọa độ gốc là số thực không theo lưới; gói lưu theo lưới 1 mm, sai số lớn nhất ${(saiSo.max * 1000).toFixed(3)} mm. Hình không đơn giản hóa.`,
    ...(loMoCoi ? [`${loMoCoi} vành lỗ không nằm trong vành ngoài nào của lô → giữ như một phần riêng.`] : []),
    `Đối chiếu Maldlr → Ldlr (giá trị gặp nhiều nhất): ${banMa.join(", ")}.`,
    "Không chứa thông tin cá nhân (chủ rừng, người nhận khoán, người tranh chấp, ngày sinh…).",
  ],
};
const ra = dongGoi(chiMuc, khoi);
writeFileSync(tepRa, ra);
console.log(`Gói ${tepRa}: ${(ra.length / 1e6).toFixed(1)} MB, ${xa.length} xã, ${tongDiem} điểm, sai số lớn nhất ${(saiSo.max * 1000).toFixed(3)} mm, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log(chiMuc.ghiChu.join("\n"));
