import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { bienDong, dungNguon, KHONG_CO, type LoVao } from "../src/loi/phan-tich/hien-trang";
import { tinhHienTrang } from "../src/nen/hien-trang-nen";
import { loaiHangLoat, xuatBienDongExcel, xuatHangLoatExcel } from "../src/loi/xuat/bao-cao-hien-trang";
import { docDuAn, duAnMoi, ghiDuAn } from "../src/loi/du-an";
import { taoLop, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import type { HeToaDo } from "../src/loi/he-toa-do";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, E0 = 560000, N0 = 2310000;
const o = (x: number, y: number, r: number, c = r): ToaDo[] => [[E0 + x, N0 + y], [E0 + x + r, N0 + y], [E0 + x + r, N0 + y + c], [E0 + x, N0 + y + c]];
const v = (id: string, toaDo: ToaDo[], thuocTinh = {}, nhan?: string): DoiTuong => ({ id, loai: "vung", toaDo, thuocTinh, nhan });
const lo = (l: string, t: ToaDo[], ma: string): LoVao => ({ d: v(ma, t), khoa: l, nhan: l, mau: "#123456", maLo: ma });
const nguon = (ma: string, ds: LoVao[]) => ({ ma, ten: ma, moTa: ma, cot: [], lo: ds });
const doc = async (u8: Uint8Array) => { const w = new ExcelJS.Workbook(); await w.xlsx.load(u8 as never); return w; };

describe("biến động hai bản đồ", () => {
  // trước: A trái 60 m, B phải 40 m; sau: A 50 m trái, B 30 m tiếp, 20 m cuối không có dữ liệu
  const kq = dungNguon([nguon("cu", [lo("A", o(0, 0, 60, 100), "1"), lo("B", o(60, 0, 40, 100), "2")]), nguon("moi", [lo("A", o(-20, 0, 70, 100), "1"), lo("B", o(50, 0, 30, 100), "2")])], [])("D", [v("r", o(0, 0, 100))]);
  const bd = bienDong(kq.nguon[0]!, kq.nguon[1]!);
  it("bảng chuyển đổi đúng diện tích, tổng hàng bằng diện tích bản đồ trước", () => {
    expect(bd.o.A!.A!.dienTich).toBeCloseTo(5000, 6);
    expect(bd.o.A!.B!.dienTich).toBeCloseTo(1000, 6);
    expect(bd.o.B!.B!.dienTich).toBeCloseTo(2000, 6);
    expect(bd.o.B![KHONG_CO]!.dienTich).toBeCloseTo(2000, 6);
    expect([bd.giu, bd.doi, bd.lech].map((x) => Math.round(x))).toEqual([7000, 1000, 2000]);
    expect(bd.cot.at(-1)).toBe(KHONG_CO);
    expect(bd.manh.reduce((s, d) => s + Number(d.thuocTinh.dien_tich_m2), 0)).toBeCloseTo(10000, 1);
  });
  it("lô chồng nhau trong bản đồ sau: phần không có dữ liệu vẫn đúng và có ghi chú", () => {
    const k = dungNguon([nguon("cu", [lo("A", o(0, 0, 100), "1")]), nguon("moi", [lo("B", o(0, 0, 60, 100), "1"), lo("C", o(30, 0, 60, 100), "2")])], [])("D", [v("r", o(0, 0, 100))]);
    const b = bienDong(k.nguon[0]!, k.nguon[1]!);
    expect(b.o.A![KHONG_CO]!.dienTich).toBeCloseTo(1000, 6);
    expect(b.ghiChu).toHaveLength(1);
  });
  it("Excel: ma trận có công thức cộng, danh sách khoảnh chỉ gồm phần khác loại", async () => {
    const w = await doc(await xuatBienDongExcel("D", bd, ["n1", "n2"], kq.dienTich, { he: HE, nguonRanh: "r", luc: new Date() })), s = w.getWorksheet("Bảng chuyển đổi")!;
    expect(s.getCell("A7").value).toBe("Trước \\ Sau");
    expect(s.getCell("E8").value).toMatchObject({ formula: "SUM(B8:D8)", result: expect.closeTo(0.6, 9) });
    expect(s.getCell("E10").value).toMatchObject({ formula: "SUM(E8:E9)", result: expect.closeTo(1, 9) });
    expect(w.getWorksheet("Khoảnh thay đổi")!.rowCount).toBe(3);
  });
});

describe("đối chiếu hàng loạt", () => {
  const lop = taoLop("Đất", "ve" as never, HE, [v("a", o(0, 0, 1000), { loai: "LUC" }), v("b", o(1000, 0, 1000), { loai: "HNK" })]);
  const chon = [{ loai: "lop" as const, lop, truong: "loai" }], khong = { cacGoi: async () => [], xa: async () => [] };
  it("mỗi ranh một kết quả, ranh hỏng không làm mất ranh khác, tổng khớp", async () => {
    const kq = await tinhHienTrang([{ ten: "P1", doiTuong: [v("1", o(900, 0, 200, 100))] }, { ten: "Hỏng", doiTuong: [v("2", [[E0, N0], [E0 + 5, N0], [E0 + 9, N0]])] }, { ten: "P2", doiTuong: [v("3", o(1950, 0, 100, 100))] }], HE, HE, chon, [], khong);
    expect(kq.map((k) => !!k.loi)).toEqual([false, true, false]);
    expect(kq[0]!.nguon[0]!.nhom.map((g) => [g.nhan, Math.round(g.dienTich)]).sort()).toEqual([["HNK", 10000], ["LUC", 10000]]);
    expect(kq[2]!.nguon[0]!.khong).toBeCloseTo(5000, 6);
    expect(loaiHangLoat(kq, kq[0]!.nguon[0]!.ma).map((l) => [l.nhan, Math.round(l.tong)])).toEqual([["HNK", 15000], ["LUC", 10000]]);
    const w = await doc(await xuatHangLoatExcel(kq, { he: HE, nguonRanh: "r", luc: new Date() }));
    expect(w.getWorksheet("Tổng hợp")!.getCell("F6").value).toMatch(/KHÔNG TÍNH ĐƯỢC/);
    const s = w.getWorksheet("Đất")!;
    expect(s.getCell("C4").value).toMatchObject({ formula: "SUM(C2:C3)", result: expect.closeTo(1.5, 9) });
    expect(s.getCell("F4").value).toMatchObject({ result: expect.closeTo(3, 9) });
    expect(s.getCell("G4").value).toMatchObject({ result: expect.closeTo(3, 9) });
  });
  it("ranh khác hệ tọa độ được đổi về hệ tính", async () => {
    const he105: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 105, mui: 3 }, { hamDoi } = await import("../src/loi/he-toa-do"), f = hamDoi(HE, he105);
    const kq = await tinhHienTrang([{ ten: "1", doiTuong: [v("1", o(0, 0, 100))] }, { ten: "2", he: he105, doiTuong: [v("1", o(0, 0, 100).map(f))] }], HE, HE, chon, [], khong);
    expect(kq[1]!.dienTich).toBeCloseTo(kq[0]!.dienTich, 1);
    expect(kq[1]!.nguon[0]!.nhom[0]!.nhan).toBe("LUC");
  });
});

describe("dự án lớn ghi theo khối (BVTD2)", () => {
  const da = { ...duAnMoi("Lớn"), lop: [taoLop("1", "ve" as never, HE, Array.from({ length: 30_000 }, (_, i) => ({ ...v(`a${i}`, o(i + 0.1234567, 0, 1), { ten: `Thửa ${i}` }), ...(i % 7 ? {} : { lo: [o(i + 0.2, 0.2, 0.1)] }) }))), taoLop("Rỗng", "ve" as never, null, []), taoLop("2", "ve" as never, HE, [v("z", o(0, 0, 5))])] };
  it("đọc lại đúng từng đối tượng, nhiều khối", async () => {
    const u8 = await ghiDuAn(da, 1000);
    expect(new TextDecoder().decode(u8.subarray(0, 6))).toBe("BVTD2\n");
    const { suaLuc: _a, ...lai } = await docDuAn(u8), { suaLuc: _b, ...goc } = JSON.parse(JSON.stringify(da));
    expect(lai).toEqual(goc);
  });
  it("tệp cụt hoặc hỏng được báo, không trả dữ liệu thiếu", async () => {
    const u8 = await ghiDuAn(da, 1000), hong = u8.slice();
    hong[hong.length - 40]! ^= 0xff;
    await expect(docDuAn(u8.subarray(0, u8.length - 500))).rejects.toThrow(/hỏng/);
    await expect(docDuAn(hong)).rejects.toThrow(/hỏng/);
  });
  it("dự án nhỏ vẫn ghi BVTD1 để bản cũ mở được", async () => {
    expect(new TextDecoder().decode((await ghiDuAn(duAnMoi())).subarray(0, 6))).toBe("BVTD1\n");
  });
});
