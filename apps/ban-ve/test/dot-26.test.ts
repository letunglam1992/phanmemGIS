/** Đợt 26: chồng lấn chỉ tính loại được chọn (hiện trạng rừng: rừng tự nhiên, rừng trồng). */
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { phanTichChongLan } from "../src/loi/phan-tich/chong-lan";
import { cacLoai, capCanSo, locCua, locMacDinh } from "../src/loi/phan-tich/loai-tinh";
import { taoLop, type DoiTuong, type LopDuLieu } from "../src/loi/kieu";
import { NHOM_HIEN_TRANG, NHOM_QUY_HOACH } from "../src/loi/rung/goi-du-lieu";
import { xuatBaoCaoExcel, xuatBaoCaoPdf } from "../src/loi/xuat/bao-cao";
import { kiemNiem, niemChongLan } from "../src/nen/niem-phong-nen";
import { HAM } from "../src/nen/ham-nen";
import type { HeToaDo } from "../src/loi/he-toa-do";
import { readFileSync } from "node:fs";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, X = 500_000, Y = 2_350_000;
const o = (id: string, x: number, y: number, w: number, h: number, thuocTinh: DoiTuong["thuocTinh"] = {}): DoiTuong => ({ id, loai: "vung", nhan: id, toaDo: [[X + x, Y + y], [X + x + w, Y + y], [X + x + w, Y + y + h], [X + x, Y + y + h]], thuocTinh });
const net = (id: string, nhom: string): DoiTuong => { const v = o(id, 10, 10, 30, 30, { nhom_hien_trang: nhom }); return { ...v, loai: "duong", toaDo: [...v.toaDo, v.toaDo[0]!] }; };
const lop = (ten: string, ds: DoiTuong[], truong?: string, bang?: Record<string, { nhan: string; mau: string }>): LopDuLieu => {
  const l = { ...taoLop(ten, "mapinfo", HE, ds, 0), id: ten };
  if (truong && bang) l.kieu = { ...l.kieu, mauTheo: { truong, bang: Object.fromEntries(Object.entries(bang).map(([k, v]) => [k, v.mau])), nhan: Object.fromEntries(Object.entries(bang).map(([k, v]) => [k, v.nhan])) } };
  return l;
};
// ranh 100 × 100; tự nhiên 20 m, trồng 10 m, chưa có rừng 60 m, chờ kiểm tra 10 m theo chiều ngang
const RANH = lop("Ranh", [o("R", 0, 0, 100, 100)]);
const LO = [o("tn", 0, -50, 20, 200, { nhom_hien_trang: "B1" }), o("rt", 20, -50, 10, 200, { nhom_hien_trang: "B2" }), o("dt", 30, -50, 60, 200, { nhom_hien_trang: "CHUA_CO_RUNG" }), o("ck", 90, -50, 10, 200, { nhom_hien_trang: "CHO_KIEM_TRA" }), net("net", "CHUA_CO_RUNG")];
const RUNG = lop("Hiện trạng rừng", LO, "nhom_hien_trang", NHOM_HIEN_TRANG);
const chay = (ds: LopDuLieu[], loc = Object.fromEntries(ds.flatMap((l) => { const f = locCua(l); return f ? [[l.id, f]] : []; }))) => phanTichChongLan(ds, { loaiTinh: loc });

describe("Loại được tính là chồng lấn", () => {
  it("hiện trạng rừng: chỉ rừng tự nhiên, rừng trồng; lô chỉ vẽ viền và nét khép kín không tính", () => {
    const { ketQua, thongKe: t } = chay([RANH, RUNG]);
    expect(ketQua.map((k) => [k.b.doiTuongId, k.b.nhom, k.dienTich])).toEqual([["tn", "Rừng tự nhiên", 2000], ["rt", "Rừng trồng", 1000]]);
    expect(t.dienTichKhongTrung).toBeCloseTo(3000, 6);
    expect(t.theoLop[0]).toMatchObject({ chongA: 3000, soB: 2, tongSoB: 2 });
    expect(t.theoNhom!.map((x) => [x.nhan, x.tinh, x.soVung, Math.round(x.dienTich)])).toEqual([["Rừng tự nhiên", true, 1, 2000], ["Rừng trồng", true, 1, 1000], ["Chưa có rừng / đất khác", false, 1, 6000], ["Chưa xác định (chờ kiểm tra)", false, 1, 1000]]);
    expect(t.canhBao.join()).toContain("Không tính là chồng lấn: Chưa có rừng / đất khác 6.000,00 m²");
  });
  it("ranh chỉ đè lên đất chưa có rừng: không có chồng lấn nào, cũng không báo chung ranh, gần kề", () => {
    const { ketQua, thongKe: t } = chay([lop("Ranh", [o("R", 40, 0, 40, 100)]), RUNG]);
    expect(ketQua).toEqual([]);
    expect(t.dienTichKhongTrung).toBe(0);
    expect(t.theoNhom!.every((x) => !x.tinh)).toBe(true);
  });
  it("không có bộ lọc: như trước", () => {
    const r = phanTichChongLan([RANH, RUNG], {});
    expect(r.thongKe.dienTichKhongTrung).toBeCloseTo(10_000, 6);
    expect(r.thongKe.theoNhom).toBeUndefined();
  });
  it("mặc định theo loại bản đồ, lựa chọn đã lưu ở lớp được ưu tiên", () => {
    const qh = lop("QH", [o("a", 0, 0, 1, 1, { nhom_3lr: "A2", nhom_hien_trang: "CHUA_CO_RUNG" }), o("b", 1, 0, 1, 1, { nhom_3lr: "NGOAI_QH", nhom_hien_trang: "B1" })], "nhom_3lr", NHOM_QUY_HOACH);
    expect(locMacDinh(qh)).toMatchObject({ truong: "nhom_3lr", giu: ["A2"] });
    expect(locMacDinh(lop("Thô", [1, 61, 62, 65, 76, 77, 98, ""].map((m, i) => o(`l${i}`, i, 0, 1, 1, { MALDLR: m }))))!.giu.sort()).toEqual(["1", "61", "65", "76"]);
    expect(locMacDinh(RANH)).toBeNull();
    expect(locMacDinh(lop("Màu tự đặt", [o("a", 0, 0, 1, 1, { loai: "x" })], "loai", { x: { nhan: "x", mau: "#ff0000" } }))).toBeNull();
    expect(locCua({ ...RUNG, loaiTinh: null })).toBeNull();
    expect(cacLoai(RUNG, "nhom_hien_trang").find((x) => x.gt === "CHUA_CO_RUNG")).toMatchObject({ mau: "none", so: 2 });
  });
  it("quy hoạch 3 loại rừng: chỉ đặc dụng, phòng hộ, sản xuất; mã MALR3_QD326 cũng vậy", () => {
    const lo = ["A1", "A2", "A3", "NGOAI_QH", "CHO_KIEM_TRA"].map((n, i) => o(n, i * 20, -50, 20, 200, { nhom_3lr: n, nhom_hien_trang: "B1" }));
    const { ketQua, thongKe: t } = chay([RANH, lop("QH", lo, "nhom_3lr", NHOM_QUY_HOACH)]);
    expect(ketQua.map((k) => k.b.doiTuongId).sort()).toEqual(["A1", "A2", "A3"]);
    expect(t.dienTichKhongTrung).toBeCloseTo(6000, 6);
    expect(t.theoNhom!.filter((x) => !x.tinh).map((x) => x.nhan).sort()).toEqual(["Chưa xác định (chờ kiểm tra)", "Ngoài quy hoạch 3 loại rừng"]);
    const tho = lop("Thô", [0, 1, 2, 3, 9].map((m, i) => o(`l${i}`, i, 0, 1, 1, { MALR3_QD326: m })));
    expect(locMacDinh(tho)!.giu.sort()).toEqual(["1", "2", "3"]);
    expect(cacLoai(tho, "MALR3_QD326").map((x) => x.nhan)).toContain("1: Rừng phòng hộ");
  });
  it("so ranh với hiện trạng và quy hoạch một lượt: hai bản đồ rừng không so với nhau", () => {
    const ht = { ...RUNG, tenTep: "rung-xa:1:rung:ht" }, qh = { ...lop("QH", [o("q", 0, -500, 100, 1000, { nhom_3lr: "A3" })], "nhom_3lr", NHOM_QUY_HOACH), tenTep: "rung-xa:1:rung:qh" };
    expect(capCanSo([RANH, ht, qh], false)).toEqual([["Ranh", RUNG.id], ["Ranh", "QH"]]);
    expect(capCanSo([RANH, ht], false)).toBeNull();
    expect(capCanSo([ht, qh], false)).toBeNull();
    const r = phanTichChongLan([RANH, ht, qh], { capLop: capCanSo([RANH, ht, qh], false), loaiTinh: { [ht.id]: locCua(ht)!, [qh.id]: locCua(qh)! } });
    expect(r.thongKe.theoLop).toHaveLength(2);
    expect(r.thongKe.dienTichKhongTrung).toBeCloseTo(10_000, 6);
    expect(r.thongKe.theoNhom!.filter((x) => x.tinh).map((x) => [x.nhan, Math.round(x.dienTich)])).toEqual([["Rừng sản xuất", 10_000], ["Rừng tự nhiên", 2000], ["Rừng trồng", 1000]]);
  });
  it("khai sai số: khoảng diện tích theo đối tượng không lấy loại đã bỏ", () => {
    const { thongKe: t } = phanTichChongLan([RANH, RUNG], { loaiTinh: { [RUNG.id]: locCua(RUNG)! }, saiSo: { [RANH.id]: 1, [RUNG.id]: 1 } });
    expect(t.theoDoiTuong.find((x) => x.dt.doiTuongId === "R")!.saiSo!.lon).toBeLessThan(102 * 33);
  });
  it("niêm phong tính lại đúng; Excel, PDF có bảng và ghi chú theo loại", async () => {
    const loaiTinh = { [RUNG.id]: locCua(RUNG)! }, tuyChon = { nguong: 0.05, nguongDienTich: 0.01, trongCungLop: false, capLop: null, boQua: [], loaiTinh };
    const r = HAM.phanTichLop([RANH, RUNG], HE, tuyChon, null);
    const n = await niemChongLan({ dsLop: [RANH, RUNG], heDuAn: HE, tuyChon, phamViLonLat: null }, r.thongKe, { ten: "x", he: HE, moTa: "", phanMem: "" });
    const k = await kiemNiem(n.u8);
    expect(k.so.every((x) => x.khop)).toBe(true);
    expect(k.so.some((x) => x.nhan.includes("Chưa có rừng / đất khác (không tính là chồng lấn)"))).toBe(true);
    const tt = { tenDuAn: "x", he: HE, nguong: 0.05, nguongDienTich: 0.01, phamVi: "", ngay: "", dsLop: [] };
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await xuatBaoCaoExcel(r.ketQua, r.thongKe, tt)).buffer as ArrayBuffer);
    expect(wb.getWorksheet("Theo loại")!.getCell("F2").value).toBeCloseTo(2000, 6);
    expect(JSON.stringify(wb.getWorksheet("Chi tiết")!.getSheetValues())).toContain("tn (Rừng tự nhiên)");
    const p = (t: string) => new Uint8Array(readFileSync(new URL(`../tai-nguyen/phong/${t}`, import.meta.url)));
    expect((await xuatBaoCaoPdf(r.ketQua, r.thongKe, tt, { thuong: p("LiberationSerif-Regular.ttf"), dam: p("LiberationSerif-Bold.ttf") })).length).toBeGreaterThan(1000);
  });
});
