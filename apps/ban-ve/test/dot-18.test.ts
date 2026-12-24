/** Chồng lấn ra diện tích: tổng hợp theo lớp, theo đối tượng, dải hẹp, vùng khoanh; phần chồng thành lớp. Số liệu tự lập, tính tay. */
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { phanTichChongLan, type LopPhanTich } from "../src/loi/phan-tich/chong-lan";
import { lopPhanChong, TEP_PHAN_CHONG } from "../src/loi/phan-tich/lop-phan-chong";
import { dienTichDoiTuong, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { xuatBaoCaoExcel } from "../src/loi/xuat/bao-cao";
import { tabLanTruoc } from "../src/giao-dien/kho-du-an";
import type { HeToaDo } from "../src/loi/he-toa-do";

const X0 = 432000, Y0 = 2356000;
const cn = (x: number, y: number, w: number, h = w): ToaDo[] => [[X0 + x, Y0 + y], [X0 + x + w, Y0 + y], [X0 + x + w, Y0 + y + h], [X0 + x, Y0 + y + h]];
const v = (id: string, td: ToaDo[], lo?: ToaDo[][]): DoiTuong => ({ id, loai: "vung", toaDo: td, nhan: id, thuocTinh: {}, ...(lo ? { lo } : {}) });
const lop = (id: string, ds: DoiTuong[]): LopPhanTich => ({ id, ten: `Lớp ${id}`, doiTuong: ds });
const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 } as HeToaDo;

describe("tổng hợp diện tích chồng lấn", () => {
  // A: a1 100 m², a2 100 m² (không chồng). B: b1, b2 chồng lên a1 và chồng nhau: b1 = [5,15]×[0,10], b2 = [8,18]×[0,10]
  const A = lop("A", [v("a1", cn(0, 0, 10)), v("a2", cn(100, 0, 10))]), B = lop("B", [v("b1", cn(5, 0, 10)), v("b2", cn(8, 0, 10))]);
  const { ketQua, thongKe: tk } = phanTichChongLan([A, B]);
  it("vùng bị hai vùng cùng chồng chỉ tính một lần", () => {
    expect(ketQua.map((k) => k.dienTich!).reduce((s, x) => s + x, 0)).toBeCloseTo(70, 6); // 50 + 20
    const a1 = tk.theoDoiTuong.find((x) => x.dt.nhan === "a1")!;
    expect([a1.so, a1.dt.doLon, a1.dienTich, a1.conLai].map((x) => Number(x.toFixed(6)))).toEqual([2, 100, 50, 50]);
    expect(tk.theoDoiTuong.some((x) => x.dt.nhan === "a2")).toBe(false);
  });
  it("theo lớp: tổng diện tích gồm cả vùng không bị chồng; phần của A khác phần của B", () => {
    expect(tk.theoLop).toHaveLength(1);
    const t = tk.theoLop[0]!;
    expect([t.lopA, t.soA, t.tongSoA, t.soB, t.tongSoB, t.soCap]).toEqual(["A", 1, 2, 2, 2, 2]);
    expect([t.tongA, t.chongA, t.tongB, t.chongB, t.chong!].map((x) => Number(x.toFixed(6)))).toEqual([200, 50, 200, 70, 50]);
  });
  it("lớp A trong kết quả là lớp đưa vào trước", () => {
    const r = phanTichChongLan([B, A]);
    expect(r.ketQua.every((k) => k.a.lopId === "B" && k.b.lopId === "A")).toBe(true);
    expect(r.thongKe.theoLop[0]!.lopA).toBe("B");
  });
  it("chung ranh, chạm góc không vào tổng diện tích", () => {
    const r = phanTichChongLan([lop("A", [v("a", cn(0, 0, 10))]), lop("B", [v("b", cn(10, 0, 10)), v("c", cn(10, 10, 5))])]).thongKe;
    expect(r.theoLop).toEqual([]);
    expect(r.dienTichKhongTrung).toBe(0);
  });
  it("so trong cùng một lớp", () => {
    const t = phanTichChongLan([lop("A", [v("a", cn(0, 0, 10)), v("b", cn(8, 0, 10))])], { trongCungLop: true }).thongKe.theoLop[0]!;
    expect([t.lopA, t.lopB, t.soA]).toEqual(["A", "A", 2]);
    expect(t.chong).toBeCloseTo(20, 6);
    expect(t.chongA).toBeCloseTo(40, 6);
  });
  it("bỏ qua một loại có diện tích thì có dòng nhắc", () => {
    const r = phanTichChongLan([A, B], { boQua: ["CHONG_LAN_MOT_PHAN"] }).thongKe;
    expect(r.theoLop).toEqual([]);
    expect(r.canhBao.some((c) => c.includes("không gồm phần này"))).toBe(true);
  });
});

describe("dải hẹp dọc ranh", () => {
  const chay = (d: number, nguong = 0.05) => phanTichChongLan([lop("A", [v("a", cn(0, 0, 10))]), lop("B", [v("b", cn(10 - d, 0, 10))])], { nguong });
  it("lệch 2 cm, ngưỡng 5 cm: đánh dấu dải hẹp, vẫn cộng vào tổng", () => {
    const r = chay(0.02);
    expect(r.ketQua[0]!.loai).toBe("CHONG_LAN_MOT_PHAN");
    expect(r.ketQua[0]!.daiHep).toBe(true);
    expect(r.thongKe.daiHep.so).toBe(1);
    expect(r.thongKe.daiHep.dienTich).toBeCloseTo(0.2, 6);
    expect(r.thongKe.dienTichKhongTrung).toBeCloseTo(0.2, 6);
  });
  it("rộng hơn ngưỡng, hoặc ngưỡng 0: không đánh dấu", () => {
    expect(chay(0.06).ketQua[0]!.daiHep).toBeUndefined();
    expect(chay(0.02, 0).ketQua[0]!.daiHep).toBeUndefined();
  });
  it("dải hẹp nhưng có một chỗ phình rộng thì không phải sai số dọc ranh", () => {
    const b: ToaDo[] = [[X0 + 9.98, Y0], [X0 + 20, Y0], [X0 + 20, Y0 + 10], [X0 + 9.98, Y0 + 10], [X0 + 9.98, Y0 + 6], [X0 + 9, Y0 + 5], [X0 + 9.98, Y0 + 4]];
    expect(phanTichChongLan([lop("A", [v("a", cn(0, 0, 10))]), lop("B", [v("b", b)])]).ketQua[0]!.daiHep).toBeUndefined();
  });
});

describe("trong vùng khoanh", () => {
  it("vùng ló ra ngoài vùng khoanh không bị kết luận nằm trọn", () => {
    // a = [0,20]×[0,10], b = [0,10]×[0,10]; khoanh [-5,8]: phần trong khoanh của hai vùng trùng nhau, nhưng thực ra b nằm trong a
    const r = phanTichChongLan([lop("A", [v("a", cn(0, 0, 20, 10))]), lop("B", [v("b", cn(0, 0, 10))])], { phamVi: cn(-5, -5, 13, 30) });
    expect(r.ketQua[0]!.loai).toBe("NAM_TRONG");
    expect(r.ketQua[0]!.moTa).toContain("Vùng B nằm trọn trong vùng A");
    expect(r.ketQua[0]!.moTa).toContain("trong vùng khoanh");
    expect(r.ketQua[0]!.dienTich).toBeCloseTo(80, 6);
    expect(r.thongKe.theoLop[0]!.tongA).toBeCloseTo(80, 6);
    // c ló ra ngoài a ở phía ngoài vùng khoanh
    const c = phanTichChongLan([lop("A", [v("a", cn(0, 0, 10))]), lop("B", [v("c", cn(2, 2, 20, 5))])], { phamVi: cn(-5, -5, 13, 30) });
    expect(c.ketQua[0]!.loai).toBe("CHONG_LAN_MOT_PHAN");
  });
});

describe("phần chồng lấn thành lớp, báo cáo", () => {
  const r = phanTichChongLan([lop("A", [v("a", cn(0, 0, 20), [cn(8, 8, 4)])]), lop("B", [v("b", cn(5, 5, 20))])]);
  it("lớp mới đúng diện tích, giữ lỗ thủng, có thuộc tính", () => {
    const l = lopPhanChong(r.ketQua, HE, 0);
    expect(l.tenTep).toBe(TEP_PHAN_CHONG);
    expect(l.doiTuong).toHaveLength(1);
    expect(l.doiTuong[0]!.lo).toHaveLength(1);
    expect(dienTichDoiTuong(l.doiTuong[0]!)).toBeCloseTo(225 - 16, 6);
    expect(l.doiTuong[0]!.thuocTinh).toMatchObject({ lop_a: "Lớp A", doi_tuong_b: "b", dien_tich_m2: 209 });
  });
  it("Excel có trang theo lớp, theo đối tượng, tỷ lệ là công thức", async () => {
    const u8 = await xuatBaoCaoExcel(r.ketQua, r.thongKe, { tenDuAn: "Thử", he: HE, nguong: 0.05, nguongDienTich: 0.01, phamVi: "", dsLop: [], ngay: "" });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(u8 as never);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Tổng hợp", "Theo lớp", "Theo đối tượng", "Chi tiết", "Tọa độ phần chồng lấn"]);
    const w = wb.getWorksheet("Theo lớp")!;
    expect(w.getCell("H2").value).toBeCloseTo(209, 6);
    expect(w.getCell("J2").formula).toBe("G2-H2");
    expect(w.getCell("J2").result).toBeCloseTo(384 - 209, 6);
  });
});

it("mở lại tab theo thứ tự trên dải tab; bản cũ không ghi thứ tự thì theo lúc mở", () => {
  const m = (khoa: string, thuTu?: number, dong = false) => ({ khoa, thuTu, dong, duAn: {} as never, luc: "" });
  expect(tabLanTruoc([m("tab:a", 2), m("tab:b", 0), m("tab:c", 1), m("tab:d", 3, true)]).map((x) => x.khoa)).toEqual(["tab:b", "tab:c", "tab:a"]);
  expect(tabLanTruoc([m("tab:b"), m("tab:a")]).map((x) => x.khoa)).toEqual(["tab:a", "tab:b"]);
});
