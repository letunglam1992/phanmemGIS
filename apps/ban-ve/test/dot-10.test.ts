import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { giaiDoCao, layMauO } from "../src/giao-dien/do-cao";
import { chuanHoa, dungLopDan, timLopDan, veODan } from "../src/giao-dien/lop-dan-dat";
import { docDanhMucGoi, soSanhGoi, type GoiMang } from "../src/giao-dien/goi-tren-mang";
import { lopKhacGoi } from "../src/giao-dien/BangRungXa";
import { hamDoi, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import { taoLop, type ToaDo } from "../src/loi/kieu";
import { docDwg } from "../src/loi/nhap/dwg";
import { COT_HINH, giaiMaPhang, HINH_DUONG, kiemPhienBanGoi, loSangDoiTuong, maHoaXa, giaiMaXa, type ChiMucGoiRung, type LoRung } from "../src/loi/rung/goi-du-lieu";
import { ghiDwg } from "../src/loi/xuat/dwg";
import { xuatThongKeXa } from "../src/loi/xuat/thong-ke-xa";
import { canCatRanh, dienTichLo, ranhTrongHe, thongKeXa } from "../src/nen/thong-ke-xa";
import { dungXaVe, loTai, mauLo } from "../src/nen/toan-tinh";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const o = (x: number, y: number, c: number): ToaDo[] => [[x, y], [x + c, y], [x + c, y + c], [x, y + c], [x, y]];
const X = 560000, Y = 2305000;
const lo: LoRung[] = [
  { phan: [[o(X, Y, 100), o(X + 10, Y + 10, 20).reverse()]], thuocTinh: { nhom: "A" } },
  { phan: [[o(X + 200, Y, 100)]], thuocTinh: { nhom: "B" } },
  { phan: [[[[X, Y + 300], [X + 100, Y + 300], [X + 100, Y + 340]]]], thuocTinh: { nhom: "A", [COT_HINH]: HINH_DUONG } },
];
const lop = { ma: "l", truongMau: "nhom", bang: { A: { nhan: "Loại A", mau: "#f00" }, B: { nhan: "Loại B", mau: "#00f" } } };
const phang = () => giaiMaPhang(maHoaXa(lo, ["nhom", COT_HINH]));

describe("lô dạng đường trong gói bản đồ", () => {
  it("mã hóa, giải mã giữ nguyên; thành đối tượng đường, không khép lại", () => {
    const g = giaiMaXa(maHoaXa(lo, ["nhom", COT_HINH]));
    expect(g).toEqual(lo);
    const d = loSangDoiTuong([g[2]!], "x");
    expect(d.map((v) => [v.loai, v.toaDo.length])).toEqual([["duong", 3]]);
  });
  it("gói phiên bản mới hơn phần mềm thì báo, không đọc sai", () => {
    expect(() => kiemPhienBanGoi({ phienBan: 4 } as unknown as ChiMucGoiRung)).toThrow(/bản phần mềm mới hơn/);
    expect(() => kiemPhienBanGoi({ phienBan: 3 } as unknown as ChiMucGoiRung)).not.toThrow();
  });
});

describe("bản đồ 75 xã: bấm xem lô, diện tích theo xã", () => {
  it("bấm đúng lô, trong lỗ là không có, gần đường thì bắt vào đường", () => {
    const x = dungXaVe(phang(), HE)!, mau = mauLo(x, lop), f = hamDoi(HE, WGS84), R = 6378137;
    const m = (a: number, b: number) => { const [lon, lat] = f([a, b]); return [(lon * Math.PI / 180) * R, R * Math.asinh(Math.tan(lat * Math.PI / 180))]; };
    expect(loTai(x, mau, m(X + 50, Y + 50), 2)).toBe(0);
    expect(loTai(x, mau, m(X + 20, Y + 20), 2)).toBe(-1);
    expect(loTai(x, mau, m(X + 250, Y + 50), 2)).toBe(1);
    expect(loTai(x, mau, m(X + 50, Y + 303), 5)).toBe(2);
    expect(loTai(x, mau, m(X + 50, Y + 320), 5)).toBe(-1);
  });
  it("trừ lỗ, đường không có diện tích, cắt theo ranh xã", () => {
    const p = phang();
    expect([0, 1, 2].map((i) => dienTichLo(p, i))).toEqual([9600, 10000, 0]);
    const ca = thongKeXa("1", p, [lop], null)[0]!;
    expect(ca.loai).toEqual({ A: [1, 9600], B: [1, 10000] });
    const g = hamDoi(HE, WGS84), ranh = ranhTrongHe([[o(X - 50, Y - 50, 300).map(g)]], HE);
    const cat = thongKeXa("1", p, [lop], ranh)[0]!;
    expect(cat.loai["A"]![1]).toBeCloseTo(9600, 2);
    expect(cat.loai["B"]![1]).toBeCloseTo(5000, 0); // đổi hệ hai chiều lệch dưới 1 mm; ranh cắt đôi lô B
    expect(canCatRanh("Hình giao ranh xã nào thì có trong xã đó, giữ nguyên hình (không cắt theo ranh)")).toBe(true);
  });
  it("Excel: dòng cộng và cột cộng là công thức, đúng số", async () => {
    const u8 = await xuatThongKeXa([{ ten: "Lớp thử", nguon: "tệp thử", cachTinh: "", cotDoi: "Đã trừ phần chồng", ghiChu: [], loai: [{ khoa: "A", nhan: "Loại A", mau: "#f00", tong: 30000 }, { khoa: "B", nhan: "Loại B", mau: "#00f", tong: 5000 }], dong: [{ ma: "1", ten: "Xã Một", theo: { A: 10000, B: 5000 }, so: 2, xa: 20000, doi: 12000 }, { ma: "2", ten: "Xã Hai", theo: { A: 20000 }, so: 1, xa: 40000, doi: 18000 }] }], new Date(0));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(u8.slice().buffer);
    const ws = wb.worksheets[0]!;
    expect(ws.getCell("E5").value).toEqual({ formula: "SUM(C5:D5)", result: 1.5 });
    expect(ws.getCell("C7").value).toEqual({ formula: "SUM(C5:C6)", result: 3 });
    expect(ws.getCell("E7").value).toEqual({ formula: "SUM(E5:E6)", result: 3.5 });
    expect(ws.getCell("F4").value).toBe("Đã trừ phần chồng");
    expect(ws.getCell("F7").value).toEqual({ formula: "SUM(F5:F6)", result: 3 });
    expect(ws.getCell("G7").value).toEqual({ formula: "SUM(G5:G6)", result: 3 });
    expect(ws.getCell("H7").value).toEqual({ formula: "SUM(H5:H6)", result: 6 });
  });
});

describe("báo gói bản đồ cũ", () => {
  const m = (chuDe: string, ngayTao: string): GoiMang => ({ tep: `${chuDe}.gpmbrung`, chuDe, ten: chuDe, ngayTao, co: 1, sha256: "a".repeat(64), soXa: 1 });
  const t = (chuDe: string, ngayTao: string) => ({ chuDe, tenChuDe: chuDe, ngayTao }) as unknown as ChiMucGoiRung;
  it("so ngày từng gói", () => {
    const k = soSanhGoi([t("a", "2026-12-22T00:00:00Z"), t("b", "2026-12-23T00:00:00Z"), t("c", "2026-12-24T00:00:00Z"), t("d", "2026-12-24T00:00:00Z")], [m("a", "2026-12-23T00:00:00Z"), m("b", "2026-12-23T00:00:00Z"), m("c", "2026-12-23T00:00:00Z"), m("e", "2026-12-23T00:00:00Z")]);
    expect(Object.fromEntries(k.map((x) => [x.chuDe, x.tt]))).toEqual({ a: "moi-hon", b: "moi-nhat", c: "may-moi-hon", d: "khong-co-tren-mang", e: "chua-co" });
  });
  it("danh mục: bỏ dòng thiếu mã kiểm tra; sai định dạng thì báo", () => {
    expect(docDanhMucGoi(JSON.stringify({ goi: [m("a", "2026-12-23T00:00:00Z"), { ...m("b", "2026-12-23T00:00:00Z"), sha256: "x" }] })).map((x) => x.chuDe)).toEqual(["a"]);
    expect(() => docDanhMucGoi("{}")).toThrow(/định dạng/);
  });
  it("lớp đang bật lấy từ gói khác ngày thì nhận ra, kể cả lớp lưu từ bản cũ", () => {
    expect(lopKhacGoi({ ngayGoi: "2026-12-22T00:00:00Z", canhBao: [] }, "2026-12-23T00:00:00Z")).toBe(true);
    expect(lopKhacGoi({ ngayGoi: "2026-12-23T00:00:00Z", canhBao: [] }, "2026-12-23T00:00:00Z")).toBe(false);
    expect(lopKhacGoi({ canhBao: ["Nguồn X; gói tạo 2026-12-21"] }, "2026-12-23T00:00:00Z")).toBe(true);
    expect(lopKhacGoi({ canhBao: [] }, "2026-12-23T00:00:00Z")).toBe(false);
  });
});

describe("lớp lớn trải trên địa hình", () => {
  const f = (d: ToaDo): ToaDo => [104 + d[0] / 1e5, 21 + d[1] / 1e5];
  const l = dungLopDan([
    { id: "a", loai: "vung", toaDo: o(0, 0, 100).slice(0, 4), lo: [o(40, 40, 20).slice(0, 4)], thuocTinh: {} },
    { id: "b", loai: "vung", toaDo: o(50, 0, 100).slice(0, 4), thuocTinh: {} },
    { id: "c", loai: "duong", toaDo: [[0, 200], [100, 200]], thuocTinh: {} },
    { id: "d", loai: "diem", toaDo: [[5, 5]], thuocTinh: {} },
  ], f, () => "#ff0000", { mau: "#0000ff", doDuc: 1, doDucNen: 0.5, netDay: 2 });
  const q = (x: number, y: number) => timLopDan(l, chuanHoa(f([x, y])), 5 / 1e5 / 360);
  it("bấm đúng đối tượng, trong lỗ là không có, đối tượng sau nằm trên", () => {
    expect([q(10, 10), q(45, 50), q(80, 50), q(30, 203), q(30, 150)]).toEqual(["a", null, "b", "c", null]);
    expect(l.so).toBe(3); // điểm vẽ riêng
  });
  it("chỉ vẽ đối tượng chạm ô", () => {
    let so = 0;
    const g = new Proxy({}, { get: (_, k) => (k === "stroke" ? () => so++ : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
    const [x, y] = chuanHoa(f([10, 10])), z = 19, n = 2 ** z; // ô 19 rộng khoảng 69 đơn vị
    veODan(g, l, z, Math.floor(x * n), Math.floor(y * n), 256);
    expect(so).toBeGreaterThan(0);
    so = 0;
    veODan(g, l, z, Math.floor(x * n) + 50, Math.floor(y * n), 256);
    expect(so).toBe(0);
  });
});

describe("độ cao, DWG", () => {
  it("giải ô terrarium và nội suy", () => {
    expect(giaiDoCao(128, 0, 0)).toBe(0);
    expect(giaiDoCao(131, 132, 128)).toBe(900.5);
    const a = new Float32Array(65536).map((_, i) => (i % 256) * 2 + Math.floor(i / 256));
    expect(layMauO(a, 100.5 / 256, 50.5 / 256)).toBeCloseTo(250, 3);
    expect(layMauO(a, 101 / 256, 51 / 256)).toBeCloseTo(251.5, 3);
  });
  it("đọc DWG không ghi phần OBJECTS (bản vẽ có xref từng làm dừng), hình vẫn đủ", () => {
    const l = taoLop("t", "ve", HE, [{ id: "1", loai: "vung", toaDo: o(X, Y, 100).slice(0, 4), thuocTinh: {} }], 0);
    const dxf = new TextDecoder().decode(docDwg(ghiDwg([{ ...l, mau: "#ff0000" }], {}, "2018")).dxf);
    expect(dxf).not.toMatch(/\nOBJECTS\r?\n/);
    expect(dxf).toMatch(/\nENTITIES\r?\n/);
    expect(dxf).toContain("LWPOLYLINE");
  });
});
