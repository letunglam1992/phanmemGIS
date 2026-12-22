import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import type { HeToaDo } from "../src/loi/he-toa-do";
import { khungBao, moiToaDo, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { gomThuHoi, soHaiRanh, thongKeThuHoi, type TuyChonThuHoi } from "../src/loi/phan-tich/thu-hoi";
import { danhSoGoc, hinhSoDo, khoiSoDo, soToaDo, timKe, xuatSoDoPdf, type TuyChonSoDo } from "../src/loi/xuat/so-do";
import { goiYCot } from "../src/loi/chon-cot";
import { khoiPhuLucAnh, themAnh, boAnh } from "../src/loi/anh-hien-truong";
import { docGpsExif } from "../src/loi/nhap/anh";
import { ghiDocx } from "../src/loi/xuat/docx";
import { hamDoi, WGS84 } from "../src/loi/he-toa-do";
import { docDuAn, duAnMoi, ghiDuAn } from "../src/loi/du-an";
import { unzipSync, strFromU8 } from "fflate";
import { xuatNhapGpmb, xuatSoRanhExcel, xuatThuHoiExcel } from "../src/loi/xuat/thu-hoi-excel";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const RA = process.env.GIS_GHI_MAU; // thư mục ghi tệp để mở xem bằng mắt
const ghi = (ten: string, u8: Uint8Array) => { if (RA) writeFileSync(`${RA}/${ten}`, u8); };
const X = 480000, Y = 2350000;
const v = (id: string, x: number, y: number, w: number, h: number, tt: DoiTuong["thuocTinh"] = {}, them: Partial<DoiTuong> = {}): DoiTuong => ({ id, loai: "vung", toaDo: [[X + x, Y + y], [X + x + w, Y + y], [X + x + w, Y + y + h], [X + x, Y + y + h]], thuocTinh: tt, ...them });
const thua = [
  v("a", 0, 0, 40, 50, { to: 4, thua: 2, chu: "Lò Văn A", loai: "CLN", gcn: "1.990,5" }, { nhan: "4/2" }),
  v("b", 40, 0, 60, 50, { to: 4, thua: 10, chu: "Cà Thị B", loai: "BHK" }, { nhan: "4/10" }),
  v("c", 100, 0, 30, 50, { to: 5, thua: 1, chu: "lò văn a", loai: "BHK" }, { nhan: "5/1" }),
  v("d", 300, 0, 30, 50, { to: 5, thua: 9, chu: "Không liên quan", loai: "BHK" }),
];
const tc: TuyChonThuHoi = { cot: { to: "to", thua: "thua", chu: "chu", loai: "loai", dtHoSo: "gcn" }, boManh: 0.5, le: 1 };
const ranh = [v("r", -10, 10, 120, 20)]; // dải 20 m cắt ngang ba thửa

describe("thống kê thu hồi", () => {
  const goc = JSON.stringify([thua, ranh]), k = thongKeThuHoi(thua, ranh, tc);
  it("diện tích thu hồi, còn lại từng thửa; ranh cắt thửa làm đôi thì còn hai mảnh; dữ liệu vào không đổi", () => {
    expect(k.dong.map((r) => [r.thua, r.dtDo, r.thu, r.con, r.manhCon, r.trang])).toEqual([["2", 2000, 800, 1200, 2, "mot-phan"], ["10", 3000, 1200, 1800, 2, "mot-phan"], ["1", 1500, 200, 1300, 1, "mot-phan"]]);
    expect([k.dong[0]!.dtHoSo, k.dong[1]!.dtHoSo]).toEqual([1990.5, null]);
    expect([k.dtRanh, k.ngoaiThua, k.chongThua].map((x) => Number(x.toFixed(6)))).toEqual([2400, 200, 0]);
    expect(JSON.stringify([thua, ranh])).toBe(goc);
  });
  it("mảnh dưới ngưỡng không tính; phần còn lại vụn thì coi là thu hồi toàn bộ", () => {
    const r = thongKeThuHoi([v("a", 0, 0, 10, 10), v("b", 10, 0, 10, 10)], [v("r", 0, 0, 10.02, 9.98)], tc);
    expect(r.dong).toHaveLength(1);
    expect(r.dong[0]).toMatchObject({ id: "a", dtDo: 100, thu: 100, con: 0, trang: "toan-bo" });
    expect(r.vun.so).toBe(2);
  });
  it("thửa chồng nhau được nêu là phần tính trùng; ranh không phải vùng thì báo rõ", () => {
    expect(thongKeThuHoi([v("a", 0, 0, 10, 10), v("b", 5, 0, 10, 10)], [v("r", 0, 0, 20, 10)], tc).chongThua).toBeCloseTo(50, 6);
    expect(() => thongKeThuHoi(thua, [{ ...ranh[0]!, loai: "duong" }], tc)).toThrow(/đường khép kín/);
  });
  it("gộp theo chủ không phân biệt hoa thường; tổng nhóm bằng tổng thửa; Excel có công thức, tệp GPMB đúng tiêu đề", async () => {
    const g = gomThuHoi(k.dong, "chu", 1);
    expect(g.map((n) => [n.ten, n.soThua, n.thu])).toEqual([["Cà Thị B", 1, 1200], ["Lò Văn A", 2, 1000]]);
    const tt = { duAn: "Dự án thử", lopThua: "Thửa", lopRanh: "Ranh", he: HE, boManh: 0.5, le: 1, ngay: "22/12/2026" };
    const u8 = await xuatThuHoiExcel(k, tt), wb = new ExcelJS.Workbook();
    ghi("thu-hoi.xlsx", u8);
    await wb.xlsx.load(u8.buffer as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Tổng hợp", "Theo thửa", "Theo chủ sử dụng", "Theo loại đất"]);
    expect(wb.getWorksheet("Theo thửa")!.getCell("I8").value).toEqual({ formula: "SUM(I5:I7)", result: 2200 });
    const gp = await xuatNhapGpmb(k.dong), w2 = new ExcelJS.Workbook();
    ghi("gpmb.xlsx", gp.u8);
    await w2.xlsx.load(gp.u8.buffer as ArrayBuffer);
    expect((w2.getWorksheet("Thua")!.getRow(1).values as string[]).slice(1, 7)).toEqual(["Mã hộ *", "Tờ bản đồ *", "Số thửa *", "Loại đất (mã) *", "DT thửa (m²)", "DT thu hồi (m²) *"]);
    expect((w2.getWorksheet("Thua")!.getRow(2).values as unknown[]).slice(1, 7)).toEqual(["H01", "4", "2", "CLN", 1990.5, 800]);
    expect(gp.thieu).toEqual({ chu: 0, to: 0, thua: 0, loai: 0 });
  });
});

describe("so hai phiên bản ranh", () => {
  it("giữ + bớt = cũ, giữ + thêm = mới; thửa vừa thêm vừa bớt vẫn được nêu", async () => {
    const k = soHaiRanh([v("c", 0, 0, 100, 20)], [v("m", 0, 10, 130, 20)], thua, tc);
    expect([k.dtCu, k.dtMoi, k.giu, k.them, k.bot].map((x) => Number(x.toFixed(6)))).toEqual([2000, 2600, 1000, 1600, 1000]);
    expect(k.thua!.map((t) => [t.thua, t.cu, t.moi, t.lech])).toEqual([["2", 800, 800, 0], ["10", 1200, 1200, 0], ["1", 0, 600, 600]]);
    ghi("so-ranh.xlsx", await xuatSoRanhExcel(k, { duAn: "Dự án thử", lopThua: "Thửa", lopRanh: "Ranh mới", lopCu: "Ranh cũ", he: HE, boManh: 0.5, le: 1, ngay: "22/12/2026" }));
  });
  it("hai ranh rời nhau: không có phần giữ nguyên", () => {
    const k = soHaiRanh([v("c", 0, 0, 10, 10)], [v("m", 50, 0, 10, 10)], null, tc);
    expect([k.giu, k.them, k.bot, k.thua]).toEqual([0, 100, 100, null]);
  });
});

const tcs = (them: Partial<TuyChonSoDo> = {}): TuyChonSoDo => ({ he: HE, tieuDe: "SƠ ĐỒ KHU ĐẤT", danhSo: "tay-bac", tyLe: null, hienCanh: true, hienKe: true, cot: [["to", "Số tờ bản đồ"], ["thua", "Số thửa"], ["chu", "Chủ sử dụng"], ["loai", "Loại đất"]], donVi: "Đơn vị thử", nguoiLap: "Người Lập", nguoiKiem: "", ngay: "Sơn La, ngày 22 tháng 12 năm 2026", ghiChu: "", ...them });
const PHONG = { thuong: new Uint8Array(readFileSync(new URL("../tai-nguyen/phong/LiberationSerif-Regular.ttf", import.meta.url))), dam: new Uint8Array(readFileSync(new URL("../tai-nguyen/phong/LiberationSerif-Bold.ttf", import.meta.url))) };

describe("sơ đồ khu đất", () => {
  it("đánh số từ góc Tây Bắc theo chiều kim đồng hồ, bỏ đỉnh trùng, chiều dài cạnh đúng, nối tiếp qua lỗ thủng", () => {
    const d = v("a", 0, 0, 40, 50, {}, { lo: [[[X + 10, Y + 10], [X + 20, Y + 10], [X + 20, Y + 20], [X + 10, Y + 20]]] });
    d.toaDo.push([...d.toaDo[0]!] as ToaDo);
    const g = danhSoGoc(d, "tay-bac");
    expect(g[0]!.map((x) => [x.so, x.p[0] - X, x.p[1] - Y, x.den, x.dai])).toEqual([[1, 0, 50, 2, 40], [2, 40, 50, 3, 50], [3, 40, 0, 4, 40], [4, 0, 0, 1, 50]]);
    expect(g[1]!.map((x) => x.so)).toEqual([5, 6, 7, 8]);
    expect(danhSoGoc(thua[0]!, "goc")[0]!.map((x) => x.p)).toEqual(thua[0]!.toaDo);
    expect(soToaDo(2350000.1234)).toBe("2350000,123");
  });
  it("hình đúng tỷ lệ trên giấy, chữ không đè nhau, nằm trong khung", () => {
    const h = hinhSoDo({ d: thua[0]!, ke: [thua[1]!], tuCat: false }, tcs(), 178, 120);
    expect(h.tyLe).toBe(1000);
    const c = h.vung[0]!;
    expect(Math.hypot(c[1]![0] - c[0]![0], c[1]![1] - c[0]![1])).toBeCloseTo(40, 6); // 40 m ở 1:1000
    expect(h.chu.map((x) => x.t)).toEqual(expect.arrayContaining(["1", "2", "3", "4", "40,00", "50,00", "4/2", "2.000,0 m²", "4/10"]));
    expect(h.chu.every((x) => x.p[0] > 0 && x.p[0] < 178 && x.p[1] > 0 && x.p[1] < 120)).toBe(true);
  });
  it("Word: ô ký để trống vẫn có đoạn văn (thiếu thì Word báo tệp hỏng)", () => {
    const k = { d: thua[0]!, ke: [], tuCat: false }, h = hinhSoDo(k, tcs(), 160, 110);
    const x = strFromU8(unzipSync(ghiDocx(khoiSoDo(k, h, new Uint8Array(8), tcs()), { tieuDe: "x", taoLuc: new Date(0) }))["word/document.xml"]!);
    expect(x).toContain("2350050,000");
    expect(x.match(/<w:tc>.*?<\/w:tc>/g)!.every((c) => c.endsWith("</w:p></w:tc>"))).toBe(true);
  });
  it("PDF: mỗi khu một trang, thửa nhiều góc sang trang tiếp, tỷ lệ quá lớn thì cảnh báo", async () => {
    const hop = new Map(thua.map((d) => [d.id, khungBao(moiToaDo(d))]));
    const tron: DoiTuong = { id: "t", loai: "vung", nhan: "Khu nhiều góc", thuocTinh: {}, toaDo: Array.from({ length: 90 }, (_, i): ToaDo => [X + (60 + 8 * Math.sin(i)) * Math.cos((i * Math.PI) / 45), Y + (60 + 8 * Math.sin(i)) * Math.sin((i * Math.PI) / 45)]) };
    const L: DoiTuong = { id: "l", loai: "vung", nhan: "Khu chữ L", thuocTinh: { to: 7, thua: 15, chu: "Công ty TNHH một thành viên có tên dài để thử ngắt dòng trong ô thông tin" }, toaDo: ([[0, 0], [80, 5], [78, 40], [35, 42], [33, 90], [-4, 88]] as ToaDo[]).map(([a, b]) => [X + a, Y + b]) };
    const ds = [...thua.slice(0, 3).map((d) => ({ d, ke: timKe(d, thua, hop), tuCat: false })), { d: L, ke: thua, tuCat: false }, { d: tron, ke: [], tuCat: true }];
    expect(ds[0]!.ke.map((d) => d.id)).toEqual(["b"]);
    const { pdf, canhBao } = await xuatSoDoPdf(ds, tcs(), PHONG);
    ghi("so-do.pdf", pdf);
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(6);
    expect(canhBao).toHaveLength(1);
    expect((await xuatSoDoPdf([ds[0]!], tcs({ tyLe: 100 }), PHONG)).canhBao[0]).toMatch(/lớn hơn khung/);
  });
});

/** Ảnh 8×8 tự tạo, EXIF: 21°19'48"N 103°54'36"E, cao 650,5 m, hướng 135°, chụp 21/12/2026 08:30. */
const ANH = Uint8Array.from(atob("/9j/4AAQSkZJRgABAQAAAQABAAD/4QDiRXhpZgAATU0AKgAAAAgAAodpAAQAAAABAAAAJoglAAQAAAABAAAATAAAAAAAAZADAAIAAAAUAAAAOAAAAAAyMDI2OjEyOjIxIDA4OjMwOjAwAAAGAAEAAgAAAAJOAAAAAAIABQAAAAMAAACaAAMAAgAAAAJFAAAAAAQABQAAAAMAAACyAAYABQAAAAEAAADKABEABQAAAAEAAADSAAAAAAAAABUAAAABAAAAEwAAAAEAAAAwAAAAAQAAAGcAAAABAAAANgAAAAEAAAAkAAAAAQAABRUAAAACAAAAhwAAAAH/2wBDACgcHiMeGSgjISMtKygwPGRBPDc3PHtYXUlkkYCZlo+AjIqgtObDoKrarYqMyP/L2u71////m8H////6/+b9//j/2wBDASstLTw1PHZBQXb4pYyl+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AIoAP//Z"), (c) => c.charCodeAt(0));
it("tệp dự án giữ nguyên ảnh hiện trường khi lưu và mở lại", async () => {
  const l = themAnh(null, [{ ten: "a.jpg", lon: 103.91, lat: 21.33, url: "data:image/jpeg;base64,AAAA" }]);
  const da = { ...duAnMoi("Thử"), lop: [l] };
  expect((await docDuAn(await ghiDuAn(da))).lop[0]!.anhChup).toEqual({ "a.jpg": "data:image/jpeg;base64,AAAA" });
});
describe("ảnh hiện trường", () => {
  it("đọc GPS, độ cao, hướng, giờ chụp trong ảnh; ảnh hỏng thì trả null", async () => {
    const g = (await docGpsExif(ANH))!;
    expect(g.lat).toBeCloseTo(21.33, 9);
    expect(g.lon).toBeCloseTo(103.91, 9);
    expect(g).toMatchObject({ doCao: 650.5, huong: 135 });
    expect(new Date(g.thoiGian!).getHours()).toBe(8);
    expect(await docGpsExif(new Uint8Array(20))).toBeNull();
  });
  it("sắp theo giờ chụp, đánh số tiếp, tên trùng không đè ảnh cũ; bỏ ảnh; phụ lục Word nhúng JPEG và ghi tọa độ VN-2000", () => {
    const a = (ten: string, gio: string) => ({ ten, lon: 103.91, lat: 21.33, thoiGian: `2026-12-21T0${gio}:00:00.000Z`, url: `data:${ten}${gio}` });
    let l = themAnh(null, [a("b.jpg", "5"), a("a.jpg", "4")]);
    expect(l.doiTuong.map((d) => [d.nhan, d.thuocTinh.anh])).toEqual([["Ảnh 1", "a.jpg"], ["Ảnh 2", "b.jpg"]]);
    l = themAnh(l, [a("a.jpg", "6")]);
    expect([l.doiTuong[2]!.nhan, l.doiTuong[2]!.thuocTinh.anh, Object.keys(l.anhChup!).length]).toEqual(["Ảnh 3", "a (2).jpg", 3]);
    const [e, n] = hamDoi(WGS84, HE)([103.91, 21.33]);
    const z = unzipSync(ghiDocx(khoiPhuLucAnh(l.doiTuong.map((d) => ({ d, jpg: ANH, rong: 1200, cao: 900, xa: "Phường Chiềng Cơi" })), WGS84, HE, { tieuDe: "PHỤ LỤC ẢNH", duAn: "", donVi: "" }), { tieuDe: "x", taoLuc: new Date(0) }));
    expect(Object.keys(z).filter((k) => k.startsWith("word/media/"))).toEqual(["word/media/anh1.jpg", "word/media/anh2.jpg", "word/media/anh3.jpg"]);
    expect(strFromU8(z["[Content_Types].xml"]!)).toContain("image/jpeg");
    expect(strFromU8(z["word/document.xml"]!)).toContain(`X ${soToaDo(n, 1)}, Y ${soToaDo(e, 1)}; Phường Chiềng Cơi`);
    expect(boAnh(l, l.doiTuong[0]!.id)).toMatchObject({ doiTuong: [{ nhan: "Ảnh 2" }, { nhan: "Ảnh 3" }] });
  });
});
it("gợi ý cột tờ, thửa, chủ, loại đất theo tên thường gặp; cột lạ thì để trống", () => {
  const c = ["SHBANDO", "so_thua", "Tên chủ", "MDSD", "Diện tích (m²)", "dt_gcn"];
  expect((["thua", "chu", "loai", "dtHoSo"] as const).map((v) => goiYCot(c, v))).toEqual(["so_thua", "Tên chủ", "MDSD", "dt_gcn"]);
  expect(goiYCot(["Số tờ", "x"], "to")).toBe("Số tờ");
  expect(goiYCot(["abc", "ghi_chu"], "chu")).toBe("");
});
