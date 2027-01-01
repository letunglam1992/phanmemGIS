/**
 * Phần 1 của bộ đối chiếu độc lập: sinh hình khó (tự tạo, không phải số liệu thật), tính bằng chính mã của phần mềm, xuất mọi định dạng.
 * Phần 2 (doi-chieu.py) tính lại bằng shapely, PROJ và đọc lại tệp bằng GDAL, ezdxf, openpyxl. Chạy cả hai: npm run doi-chieu
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dienTichDoiTuong, taoLop, type DoiTuong, type PhanVung, type ToaDo } from "../../src/loi/kieu";
import { chuoiProj, hamDoi, WGS84, type HeToaDo } from "../../src/loi/he-toa-do";
import { phanTichChongLan } from "../../src/loi/phan-tich/chong-lan";
import { vungHopLe } from "../../src/loi/phan-tich/hinh-hoc";
import { doiHeDoiTuong } from "../../src/loi/phan-tich/chuan-bi";
import { xuLyKhongGian } from "../../src/loi/phan-tich/xu-ly";
import { ghiDgn } from "../../src/loi/xuat/dgn";
import { ghiDxf } from "../../src/loi/xuat/dxf";
import { ghiDwg } from "../../src/loi/xuat/dwg";
import { ghiKml, ghiKmz } from "../../src/loi/xuat/kml";
import { xuatGis, type GdalGhi } from "../../src/loi/xuat/gis";
import { xuatBangToaDo } from "../../src/loi/xuat/bao-cao";
import { ghiDoThua, lapBangDo } from "../../src/loi/xuat/toa-do-thua";
import { docDwg } from "../../src/loi/nhap/dwg";

const ra = process.argv[2]!;
mkdirSync(ra, { recursive: true });
const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };

/* ---------- hình ---------- */
let hat = 20270101;
const r = () => ((hat = (Math.imul(hat, 1103515245) + 12345) >>> 0), hat / 4294967296); // cùng hạt giống → cùng hình ở mọi lần chạy
const tron = (v: number) => Math.round(v * 1000) / 1000;
/** Đa giác hình sao quanh tâm: nhiều đỉnh, lõm, không tự cắt. */
const sao = (x: number, y: number, bk: number, n: number): ToaDo[] => Array.from({ length: n }, (_, i) => { const g = ((i + 0.8 * r()) / n) * 2 * Math.PI, k = bk * (0.45 + 0.55 * r()); return [tron(x + k * Math.cos(g)), tron(y + k * Math.sin(g))]; });
const hcn = (x: number, y: number, w: number, h: number): ToaDo[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const LOAI = ["lõm nhiều đỉnh", "có lỗ", "nhiều phần", "tự cắt", "chung cạnh", "chạm góc", "nằm trong", "trùng khít", "mảnh hẹp dọc ranh", "lỗ chứa vùng kia"] as const;
function cap(k: number, x: number, y: number): [PhanVung[], PhanVung[]] {
  const B = () => [{ toaDo: sao(x + 30 * r(), y + 30 * r(), 60, 5 + Math.floor(40 * r())) }];
  switch (LOAI[k]) {
    case "lõm nhiều đỉnh": return [[{ toaDo: sao(x, y, 80, 8 + Math.floor(150 * r())) }], B()];
    case "có lỗ": return [[{ toaDo: hcn(x - 80, y - 80, 160, 160), lo: [sao(x - 35, y, 25, 9), sao(x + 35, y, 25, 7)] }], B()];
    case "nhiều phần": return [[{ toaDo: sao(x - 50, y, 40, 12) }, { toaDo: sao(x + 50, y, 40, 15), lo: [hcn(x + 48, y - 2, 4, 4)] }], B()];
    case "tự cắt": return [[{ toaDo: [[x - 60, y - 50], [x + 60, tron(y + 50 * r())], [x + 60, y - 50], [x - 60, y + 50]] }], B()];
    case "chung cạnh": return [[{ toaDo: hcn(x - 50, y, 50, tron(20 + 50 * r())) }], [{ toaDo: hcn(x, y - 10, 50, 60) }]];
    case "chạm góc": return [[{ toaDo: hcn(x - 50, y - 50, 50, 50) }], [{ toaDo: hcn(x, y, 50, 50) }]];
    case "nằm trong": return [[{ toaDo: hcn(x - 80, y - 80, 160, 160) }], B()];
    case "trùng khít": { const v = sao(x, y, 70, 20); return [[{ toaDo: v }], [{ toaDo: v.map(([a, b]) => [a, b] as ToaDo) }]]; }
    case "mảnh hẹp dọc ranh": return [[{ toaDo: hcn(x - 50, y, 50.05, 80) }], [{ toaDo: hcn(x, y, 50, 80) }]];
    default: return [[{ toaDo: hcn(x - 90, y - 90, 180, 180), lo: [hcn(x - 70, y - 70, 140, 140)] }], [{ toaDo: sao(x, y, 60, 15) }]];
  }
}
const vung = (id: string, p: PhanVung[], loai: string): DoiTuong => ({ id, loai: "vung", toaDo: p[0]!.toaDo, ...(p[0]!.lo ? { lo: p[0]!.lo } : {}), ...(p.length > 1 ? { phanThem: p.slice(1) } : {}), nhan: `Thửa ${id}`, thuocTinh: { ma: id, loai_hinh: loai, "Chủ sử dụng": "Nguyễn Văn Ước – Đặng Thị Ỷ", so_to: "007", he_so: 1.25 } });
const A: DoiTuong[] = [], B: DoiTuong[] = [];
for (let i = 0; i < 400; i++) {
  const k = i % LOAI.length, [a, b] = cap(k, 480_000 + (i % 20) * 250, 2_340_000 + Math.floor(i / 20) * 250);
  A.push(vung(`A${i}`, a, LOAI[k]!));
  B.push(vung(`B${i}`, b, LOAI[k]!));
}
const ghi = (ten: string, u: Uint8Array | string) => writeFileSync(join(ra, ten), u);
const phan = (d: DoiTuong) => [{ toaDo: d.toaDo, lo: d.lo ?? [] }, ...(d.phanThem ?? []).map((p) => ({ toaDo: p.toaDo, lo: p.lo ?? [] }))];

/* ---------- tính ---------- */
const kq = phanTichChongLan([{ id: "A", ten: "A", doiTuong: A }, { id: "B", ten: "B", doiTuong: B }], { nguongDienTich: 0 });
const chong = new Map<string, number>();
for (const k of kq.ketQua) if (k.dienTich) { const ma = (k.a.doiTuongId[0] === "A" ? k.a : k.b).doiTuongId.slice(1); chong.set(ma, (chong.get(ma) ?? 0) + k.dienTich); }
const phep = Object.fromEntries((["giao", "tru", "gop"] as const).map((f) => [f, xuLyKhongGian({ ten: "A", doiTuong: f === "gop" ? [...A, ...B] : A }, { ten: "B", doiTuong: B }, { phep: f, boManh: 0 }).dienTichRa]));
const cacHe: HeToaDo[] = [HE, { loai: "VN2000", kinhTuyenTruc: 105, mui: 6 }, { loai: "VN2000", kinhTuyenTruc: 103, mui: 3 }, { loai: "VN2000", kinhTuyenTruc: 105.75, mui: 3 }, { loai: "VN2000_DIA_LY" }, WGS84, { loai: "UTM", mui: 48 }];
const diem: ToaDo[] = Array.from({ length: 200 }, () => [103.2 + 1.9 * r(), 20.5 + 1.6 * r()]);
const doi = cacHe.flatMap((tu, i) => cacHe.flatMap((den, j) => (i === j ? [] : [{ tu: chuoiProj(tu), den: chuoiProj(den), vao: diem.map(hamDoi(WGS84, tu)), ra: diem.map(hamDoi(WGS84, tu)).map(hamDoi(tu, den)) }])));

/* ---------- xuất ---------- */
const them: DoiTuong[] = [
  { id: "m1", loai: "diem", toaDo: [[480_100.123, 2_339_800.456]], nhan: "Mốc số 1 – ranh Phiêng Ước", thuocTinh: { ma: "m1" } },
  { id: "t1", loai: "duong", toaDo: Array.from({ length: 230 }, (_, i) => [tron(480_000 + i * 7.3), tron(2_339_700 + 30 * Math.sin(i / 9))] as ToaDo), nhan: "Đường trục", thuocTinh: { ma: "t1" } },
];
const lopA = taoLop("Ranh thửa", "ve", HE, [...A, ...them]), mauTheo = { truong: "loai_hinh", bang: Object.fromEntries(LOAI.map((l, i) => [l, ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff", "#00ffff", "#804000", "#408000", "#c0c0c0", "#ff8000"][i]!])) };
const xuat = [{ ten: lopA.ten, mau: "#e53935", mauTheo, doiTuong: lopA.doiTuong }];
ghi("ra.dgn", ghiDgn(xuat, { hienNhan: true }));
ghi("ra.dxf", ghiDxf(xuat, { hienNhan: true }));
const dwg = ghiDwg(xuat, { hienNhan: true });
ghi("ra.dwg", dwg);
ghi("dwg-doc-lai.dxf", docDwg(dwg).dxf);
const wgs = doiHeDoiTuong(lopA.doiTuong, HE, WGS84), kml = [{ ten: lopA.ten, mau: "#e53935", mauTheo, doDuc: 1, doDucNen: 0.5, netDay: 2, doiTuong: wgs, goc: lopA.doiTuong, tenHeGoc: "VN-2000" }];
ghi("ra.kml", ghiKml("Đối chiếu", kml));
ghi("ra.kmz", ghiKmz("Đối chiếu", kml));
const req = createRequire(import.meta.url), goc = join(req.resolve("gdal3.js/package.json"), ".."), cwd = process.cwd();
process.chdir(join(goc, "../.."));
const gdal = await (req(join(goc, "node.js")) as (o: unknown) => Promise<GdalGhi>)({});
process.chdir(cwd);
const taoTep = (ten: string, u8: Uint8Array) => { const p = join(ra, ten); writeFileSync(p, u8); return p; };
for (const dd of ["gpkg", "shp", "tab", "geojson"] as const) {
  // mỗi loại hình một lớp như khi người dùng xuất; MapInfo, GeoJSON nhận lẫn loại
  const t = await xuatGis(gdal, taoTep, [{ ten: "Ranh thửa", he: dd === "geojson" ? WGS84 : HE, doiTuong: dd === "geojson" ? wgs : lopA.doiTuong }], dd, "ra");
  ghi(t.ten, t.bytes);
}
ghi("toa-do.xlsx", await xuatBangToaDo([lopA], 3));
const nho = A.filter((_, i) => i % 10 === 0), bang = lapBangDo(nho, { he: HE, tienTo: "M", le: 3, nguon: "tự tạo", duAn: "Đối chiếu" });
for (const d of ["csv", "txt", "xlsx"] as const) ghi(`thua.${d}`, await ghiDoThua(d, bang, nho, 2));

ghi("tinh.json", JSON.stringify({
  cap: A.map((a, i) => ({ loai: a.thuocTinh.loai_hinh, a: phan(a), b: phan(B[i]!), dtA: vungHopLe(a).g?.getArea() ?? 0, dtB: vungHopLe(B[i]!).g?.getArea() ?? 0, phang: dienTichDoiTuong(a), chong: chong.get(String(i)) ?? 0 })),
  phep, khongTrung: kq.thongKe.dienTichKhongTrung, doi,
  xuat: lopA.doiTuong.map((d) => ({ loai: d.loai, phan: phan(d), nhan: d.nhan, tt: d.thuocTinh, mau: mauTheo.bang[String(d.thuocTinh.loai_hinh)] ?? "#e53935" })), wgs: wgs.map(phan),
  bang: bang.thua.map((t) => ({ ten: t.ten, dienTich: t.dienTich })),
}));
console.log(`Đã tính ${A.length} cặp, ${doi.length} cặp hệ tọa độ, xuất xong các tệp vào ${ra}`);
