/**
 * Sinh bộ bản đồ rừng MapInfo MẪU TỰ TẠO (không phải số liệu thật, không có tên người) cho module "Quản lý bản đồ rừng
 * MapInfo" — cùng cấu trúc trường với lớp SONLA_RUNG (bộ "Ban do 3 loai rung" tỉnh Sơn La) để thử ngay trong phần mềm.
 * Chạy: npx tsx tools/tao-mau-rung.mts → public/mau-rung/rung_mau.{TAB,MAP,DAT,ID}, rung_mau.wor
 * Tình huống cố ý: lô tự cắt (hình nơ), mã quy hoạch lạ (5), mã hiện trạng 0, mã chữ viết thường, diện tích 0,
 * trùng tiểu khu–khoảnh–lô, hai lô chồng nhau, mảnh vụn rất nhỏ sát ranh, lệch diện tích thuộc tính/hình học.
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const RA = join(import.meta.dirname, "../public/mau-rung");
const [E0, N0] = [470000, 2360000];

type Lo = { vung: [number, number][]; tk: string; khoanh: string; lo: string; xa: string; huyen: string; qh: number; qhCu: number; ma: number; ldlr: string; ngg: number; dt?: number };
const LDLR: Record<number, string> = { 16: "TXN", 17: "TXK", 18: "TXP", 60: "HG2", 53: "TLU", 65: "RTG", 70: "RTTN", 83: "DT2", 87: "DT1", 93: "DNN", 98: "DKH" };
const ds: Lo[] = [];
const vuong = (e: number, n: number, w: number, h: number): [number, number][] => [[E0 + e, N0 + n], [E0 + e + w, N0 + n], [E0 + e + w, N0 + n + h], [E0 + e, N0 + n + h]];

// Lưới 6 × 5 lô 200 × 160 m: 2 tiểu khu, mỗi tiểu khu 3 khoảnh.
const maHT = [16, 17, 18, 60, 53, 65, 70, 83, 87, 93, 98];
let k = 0;
for (let r = 0; r < 5; r++)
  for (let c = 0; c < 6; c++, k++) {
    const qh = c < 2 ? 2 : c < 4 ? 1 : r === 4 ? 0 : 3;
    const ma = maHT[(r * 7 + c * 3) % maHT.length]!;
    ds.push({ vung: vuong(c * 200, r * 160, 200, 160), tk: c < 3 ? "101" : "102", khoanh: String((r % 3) + 1), lo: String(k + 1), xa: c < 3 ? "Xa Mau A" : "Xa Mau B", huyen: "Huyen Mau", qh, qhCu: k % 7 === 0 ? 3 : qh, ma, ldlr: LDLR[ma]!, ngg: ma >= 65 && ma <= 76 ? 2 : ma <= 61 ? 1 : 3 });
  }
// Các tình huống cần kiểm tra
ds[3]!.qh = 5; // mã quy hoạch không khai báo
ds[8]!.ma = 0; ds[8]!.ldlr = ""; // mã hiện trạng trống
ds[9]!.ldlr = "txp"; ds[9]!.ma = 18; // mã chữ viết thường
ds[10]!.dt = 0; // diện tích thuộc tính 0
ds[12]!.dt = 2.9; // lệch diện tích thuộc tính (hình học 3,20 ha)
ds.push({ ...ds[14]!, vung: vuong(1200, 0, 120, 160), lo: ds[14]!.lo }); // trùng TK–khoảnh–lô với lô 15, nằm ngoài lưới
ds.push({ vung: [[E0 + 1200, N0 + 200], [E0 + 1320, N0 + 360], [E0 + 1320, N0 + 200], [E0 + 1200, N0 + 360]], tk: "102", khoanh: "9", lo: "90", xa: "Xa Mau B", huyen: "Huyen Mau", qh: 3, qhCu: 3, ma: 65, ldlr: "RTG", ngg: 2 }); // tự cắt (hình nơ)
ds.push({ vung: vuong(300, 80, 200, 160), tk: "101", khoanh: "8", lo: "80", xa: "Xa Mau A", huyen: "Huyen Mau", qh: 2, qhCu: 2, ma: 16, ldlr: "TXN", ngg: 1 }); // chồng lên các lô lưới
ds.push({ vung: [[E0 + 400, N0 + 800], [E0 + 400.3, N0 + 800], [E0 + 400.3, N0 + 640], [E0 + 400, N0 + 640]], tk: "101", khoanh: "3", lo: "99", xa: "Xa Mau A", huyen: "Huyen Mau", qh: 1, qhCu: 1, ma: 60, ldlr: "HG2", ngg: 1 }); // mảnh vụn 0,3 m sát ranh

const dienTich = (v: [number, number][]) => Math.abs(v.reduce((s, p, i) => { const q = v[(i + 1) % v.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2) / 1e4;
const mif = [
  'Version 300', 'Charset "WindowsLatin1"', 'Delimiter ","',
  'CoordSys Earth Projection 8, 104, "m", 104, 0, 0.9999, 500000, 0',
  `Columns 13`, "  id Integer", "  xa Char(20)", "  tk Char(10)", "  khoanh Char(5)", "  lo_rs Char(5)", "  dtich Decimal(9,2)", "  nggocr Integer", "  MALDLR_23 Integer", "  LDLR_23 Char(8)", "  malr3_QD3248 Integer", "  MALR3_QD326 Integer", "  huyen Char(30)", "  ghichu Char(60)", "Data",
];
const mid: string[] = [];
const ghiChu = ["", "", "", "Ma quy hoach 5 (khong khai bao)", "", "", "", "", "Ma hien trang trong", "Ma chu viet thuong", "Dien tich thuoc tinh 0", "", "Lech dien tich thuoc tinh"];
ds.forEach((l, i) => {
  // vùng tự cắt: giữ nguyên thứ tự đỉnh (không sửa) — đóng vòng bằng điểm đầu
  const v = [...l.vung, l.vung[0]!];
  mif.push("Region 1", `  ${v.length}`, ...v.map(([e, n]) => `${e} ${n}`), "    Pen (1,2,0)", "    Brush (2,16777215,16777215)");
  const g = i === 30 ? "Trung TK-khoanh-lo voi lo 15" : i === 31 ? "Vung tu cat (hinh no)" : i === 32 ? "Chong len lo khac" : i === 33 ? "Manh vun 0,3 m" : ghiChu[i] ?? "";
  mid.push([i + 1, `"${l.xa}"`, `"${l.tk}"`, `"${l.khoanh}"`, `"${l.lo}"`, (l.dt ?? Math.round(dienTich(l.vung) * 100) / 100).toFixed(2), l.ngg, l.ma, `"${l.ldlr}"`, l.qhCu, l.qh, `"${l.huyen}"`, `"${g}"`].join(","));
});

const tam = join(import.meta.dirname, "../.tam-mau-rung");
mkdirSync(tam, { recursive: true });
writeFileSync(join(tam, "rung_mau.mif"), mif.join("\r\n") + "\r\n");
writeFileSync(join(tam, "rung_mau.mid"), mid.join("\r\n") + "\r\n");

const req = createRequire(import.meta.url);
const goc = join(req.resolve("gdal3.js/package.json"), "..");
const cwd = process.cwd();
process.chdir(join(goc, "../.."));
const gdal = await (req(join(goc, "node.js")) as (o: unknown) => Promise<any>)({});
process.chdir(cwd);
const r = await gdal.open([join(tam, "rung_mau.mif"), join(tam, "rung_mau.mid")]);
const out = await gdal.ogr2ogr(r.datasets[0], ["-f", "MapInfo File", "-nln", "rung_mau", "-lco", "BOUNDS=469000,2359000,472000,2362000"], "rung_mau");
mkdirSync(RA, { recursive: true });
for (const f of out.all?.length ? out.all : [out]) {
  const ten = String(f.local).split("/").pop()!.replace(/\.(tab|map|dat|id)$/i, (m: string) => m.toUpperCase());
  writeFileSync(join(RA, ten), await gdal.getFileBytes(f.local));
}
writeFileSync(join(RA, "rung_mau.wor"), [
  "!Workspace", "!Version 1500", '!Charset WindowsLatin1',
  'Open Table "rung_mau" As rung_mau Interactive',
  "Map From rung_mau",
  '  CoordSys Earth Projection 8, 104, "m", 104, 0, 0.9999, 500000, 0',
  "shade 1 with MALR3_QD326 ignore 0 values ",
  "  1 Brush (2,1402304,16777215) Pen (1,1,0) ,", "  2 Brush (2,1793568,16777215) Pen (1,1,0) ,", "  3 Brush (2,10276197,16777215) Pen (1,1,0) ",
  "  default Brush (2,0,16777215)",
  "Set Map Layer 0 Selectable", "",
].join("\r\n"));
writeFileSync(join(RA, "DOC-TOI.txt"), [
  "BO BAN DO RUNG MAU TU TAO - KHONG PHAI SO LIEU THAT",
  "Cung cau truc truong voi lop SONLA_RUNG. Ma: MALR3_QD326 1 phong ho, 2 dac dung, 3 san xuat, 0 ngoai quy hoach;",
  "MALDLR_23 1-61 rung tu nhien, 65-76 rung trong, 77-98 dat chua co rung/dat khac.",
  `${ds.length} lo; co cac tinh huong loi co y de kiem tra phan mem (xem truong ghichu).`, "",
].join("\r\n"));
if (existsSync(tam)) rmSync(tam, { recursive: true });
console.log(`Đã ghi ${ds.length} lô vào ${RA}`);
