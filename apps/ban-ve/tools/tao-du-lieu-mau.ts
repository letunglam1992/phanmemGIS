/**
 * Sinh bộ dữ liệu MẪU TỔNG HỢP (không phải số liệu thật) để thử phần mềm — chạy: npx vite-node tools/tao-du-lieu-mau.ts
 * Hệ: VN-2000 KTT 104° múi 3° (dữ liệu CAD/MIF/CSV), WGS-84 (KMZ). Các tình huống: không chồng lấn, chồng một phần,
 * nằm trọn, chạm một điểm, chung ranh, đường cắt qua vùng, điểm trùng/gần trùng, dữ liệu khác hệ.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ghiDgn } from "../src/loi/xuat/dgn";
import { ghiDxf } from "../src/loi/xuat/dxf";
import { ghiKmz } from "../src/loi/xuat/kml";
import { doiHeDoiTuong } from "../src/loi/phan-tich/chuan-bi";
import { WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import type { DoiTuong, ToaDo } from "../src/loi/kieu";

const RA = join(__dirname, "../mau");
mkdirSync(RA, { recursive: true });
const VN104: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const [E0, N0] = [432000, 2356000];
let n = 0;
const dt = (loai: DoiTuong["loai"], td: ToaDo[], nhan?: string, tt: Record<string, string | number> = {}): DoiTuong => ({ id: `m${++n}`, loai, toaDo: td, nhan, thuocTinh: { ...(nhan ? { ten: nhan } : {}), ...tt } });
const hcn = (e: number, nn: number, w: number, h: number): ToaDo[] => [[E0 + e, N0 + nn], [E0 + e + w, N0 + nn], [E0 + e + w, N0 + nn + h], [E0 + e, N0 + nn + h]];

// 1. Ranh dự án (DGN): ranh 200×150 m, tuyến đường, mốc ranh.
const ranh = hcn(0, 0, 200, 150);
const lopRanh = [
  { ten: "Ranh du an", mau: "#e53935", level: 10, doiTuong: [dt("vung", ranh, "Ranh dự án")] },
  { ten: "Tuyen duong", mau: "#fdd835", level: 20, doiTuong: [dt("duong", [[E0 - 50, N0 + 75], [E0 + 100, N0 + 80], [E0 + 260, N0 + 70]], "Tuyến D1")] },
  { ten: "Moc ranh", mau: "#ffffff", level: 30, doiTuong: ranh.map((p, i) => dt("diem", [p], `M${i + 1}`)) },
];
writeFileSync(join(RA, "ranh-du-an.dgn"), ghiDgn(lopRanh, { hienNhan: true, chieuCaoChu: 2.5, coKyHieu: 1 }));

// 2. Thửa đất (DXF): chồng một phần, nằm trọn, chung ranh, chạm điểm, ngoài phạm vi.
const thua = [
  dt("vung", hcn(150, 100, 100, 100), "Thửa 12", { so_thua: 12, tinh_huong: "chồng một phần ranh dự án" }),
  dt("vung", hcn(40, 40, 40, 30), "Thửa 13", { so_thua: 13, tinh_huong: "nằm trọn trong ranh" }),
  dt("vung", hcn(-80, 0, 80, 60), "Thửa 14", { so_thua: 14, tinh_huong: "chung ranh (cạnh tây)" }),
  dt("vung", hcn(-60, -60, 60, 60), "Thửa 15", { so_thua: 15, tinh_huong: "chạm một điểm (góc tây nam)" }),
  dt("vung", hcn(400, 400, 50, 50), "Thửa 16", { so_thua: 16, tinh_huong: "không chồng lấn" }),
];
writeFileSync(join(RA, "thua-dat.dxf"), ghiDxf([{ ten: "Thua dat", mau: "#1e88e5", doiTuong: thua }], { hienNhan: true, chieuCaoChu: 2 }));

// 3. Bản đồ rừng (MapInfo MIF/MID, VN-2000 KTT 104° có CoordSys).
const lo = [
  { td: hcn(100, -40, 150, 90), ldlr: "Rừng trồng", malo: "L01" },
  { td: hcn(-200, 200, 100, 100), ldlr: "Rừng tự nhiên", malo: "L02" },
];
const mif = [
  "Version 300", 'Charset "WindowsLatin1"', 'Delimiter ","',
  'CoordSys Earth Projection 8, 9999, 28, -191.90441, -39.30318, -111.45032, -0.00928836, 0.01975479, -0.00427372, 0.252906278, 0, "m", 104, 0, 0.9999, 500000, 0',
  "Columns 2", "  LDLR Char(40)", "  MALO Char(10)", "Data", "",
  ...lo.flatMap((l) => ["Region 1", `  ${l.td.length + 1}`, ...[...l.td, l.td[0]!].map((p) => `${p[0]} ${p[1]}`), "    Pen (1,2,32768)", "    Brush (2,16777215,16777215)"]),
].join("\r\n");
writeFileSync(join(RA, "rung.mif"), mif);
// MID theo bảng mã Windows-1258? Dùng chữ không dấu để tệp mẫu đọc đúng với mọi bảng mã.
writeFileSync(join(RA, "rung.mid"), lo.map((l) => `"${l.ldlr.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d")}","${l.malo}"`).join("\r\n") + "\r\n");

// 4. Điểm GPS (KMZ, WGS-84): một điểm trùng mốc M1 (sai ~2 cm), một điểm xa.
const gps = doiHeDoiTuong([dt("diem", [[E0 + 0.02, N0 + 0.01]], "GPS-01", { ghi_chu: "gần trùng mốc M1" }), dt("diem", [[E0 + 300, N0 + 300]], "GPS-02")], VN104, WGS84);
writeFileSync(join(RA, "diem-gps.kmz"), ghiKmz("Điểm GPS mẫu", [{ ten: "Diem GPS", mau: "#43a047", doDuc: 1, doDucNen: 0.3, netDay: 2, doiTuong: gps }]));

// 5. Bảng tọa độ (CSV, VN-2000: X = Bắc, Y = Đông, dấu thập phân phẩy, phân cách chấm phẩy).
const so = (v: number) => v.toFixed(3).replace(".", ",");
writeFileSync(join(RA, "toa-do-moc.csv"), "STT;Tên điểm;X (m);Y (m)\r\n" + ranh.map((p, i) => `${i + 1};M${i + 1};${so(p[1])};${so(p[0])}`).join("\r\n") + "\r\n");
console.log("Đã ghi dữ liệu mẫu vào", RA);
