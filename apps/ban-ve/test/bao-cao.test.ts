import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import { phanTichChongLan } from "../src/loi/phan-tich/chong-lan";
import { xuatBangToaDo, xuatBaoCaoExcel, xuatBaoCaoPdf, type ThongTinBaoCao } from "../src/loi/xuat/bao-cao";
import { taoLop, type ToaDo } from "../src/loi/kieu";

const phong = (t: string) => new Uint8Array(readFileSync(new URL(`../tai-nguyen/phong/${t}`, import.meta.url)));
const vuong = (x: number, y: number, w: number): ToaDo[] => [[x, y], [x + w, y], [x + w, y + w], [x, y + w]];
const lopA = { id: "A", ten: "Ranh dự án", tenTep: "ranh.dgn", doiTuong: [{ id: "a", loai: "vung" as const, toaDo: vuong(432000, 2356000, 10), nhan: "Khu 1", thuocTinh: {} }] };
const lopB = { id: "B", ten: "Thửa đất", tenTep: "thua.xlsx", doiTuong: [{ id: "b", loai: "vung" as const, toaDo: vuong(432005, 2356005, 10), nhan: "Thửa 25", thuocTinh: {} }] };
const { ketQua, thongKe } = phanTichChongLan([lopA, lopB]);
const tt: ThongTinBaoCao = { tenDuAn: "Dự án mẫu", he: { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, nguong: 0.05, nguongDienTich: 0.01, phamVi: "Toàn bộ", dsLop: [{ ten: "Ranh dự án", soDoiTuong: 1 }, { ten: "Thửa đất", soDoiTuong: 1 }], ngay: "20/12/2026" };

describe("báo cáo", () => {
  it("Excel: 5 trang, số liệu dạng số", async () => {
    const u8 = await xuatBaoCaoExcel(ketQua, thongKe, tt);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(u8.buffer as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Tổng hợp", "Theo lớp", "Theo đối tượng", "Chi tiết", "Tọa độ phần chồng lấn"]);
    const ct = wb.getWorksheet("Chi tiết")!;
    expect(ct.getRow(2).getCell(10).value).toBeCloseTo(25, 6);
    expect(ct.getRow(2).getCell(6).value).toBe("Khu 1");
    expect(wb.getWorksheet("Tọa độ phần chồng lấn")!.rowCount).toBeGreaterThanOrEqual(5);
  });
  it("PDF: mở lại được, có trang, nhúng phông", async () => {
    const u8 = await xuatBaoCaoPdf(ketQua, thongKe, tt, { thuong: phong("LiberationSerif-Regular.ttf"), dam: phong("LiberationSerif-Bold.ttf") });
    const doc = await PDFDocument.load(u8);
    expect(doc.getPageCount()).toBe(1);
    expect(new TextDecoder("latin1").decode(u8)).toContain("FontFile2");
  });
  it("Bảng tọa độ Excel: X = Bắc, Y = Đông", async () => {
    const lop = taoLop("Mốc", "bang", { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, [{ id: "m", loai: "diem", toaDo: [[432100.125, 2356200.5]], nhan: "M1", thuocTinh: {} }]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await xuatBangToaDo([lop])).buffer as ArrayBuffer);
    const r = wb.worksheets[0]!.getRow(5);
    expect([r.getCell(4).value, r.getCell(5).value, r.getCell(6).value]).toEqual(["M1", 2356200.5, 432100.125]);
  });
});
