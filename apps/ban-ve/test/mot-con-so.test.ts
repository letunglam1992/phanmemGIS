/** Cùng một khu đất (có lỗ, nhiều phần) thì mọi nơi trong phần mềm phải ra cùng một diện tích, và tệp xuất ghi cùng cách làm tròn. */
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { strFromU8, unzipSync } from "fflate";
import { chuKhacHe, doDoiTuong, heDo } from "../src/loi/bang-thuoc-tinh";
import { CAI_DAT_GOC, chuDienTich } from "../src/loi/cai-dat";
import type { HeToaDo } from "../src/loi/he-toa-do";
import { taoLop, type DoiTuong, type LopDuLieu, type ToaDo } from "../src/loi/kieu";
import { doChiTieu } from "../src/loi/phan-tich/chi-tieu";
import { phanTichChongLan } from "../src/loi/phan-tich/chong-lan";
import { voiKichThuoc } from "../src/loi/phan-tich/xu-ly";
import { chuDtSoDo } from "../src/loi/xuat/so-do";
import { xuatPhieuWord } from "../src/loi/xuat/phieu";
import { xuatThongKe, xuatBangThuocTinh } from "../src/loi/xuat/bao-cao";
import { xuatHienTrangWord, xuatHienTrangExcel } from "../src/loi/xuat/bao-cao-hien-trang";
import { lapBangDo } from "../src/loi/xuat/toa-do-thua";
import { HAM } from "../src/nen/ham-nen";
import { soLieuRanh, tinhPhieu } from "../src/nen/phieu-nen";
import { quetGoi } from "../src/nen/quet-nen";
import { tinhHienTrang } from "../src/nen/hien-trang-nen";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, HE6: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 105, mui: 6 };
const X = 480_123.457, Y = 2_350_321.123, tron = (v: number) => Math.round(v * 1000) / 1000;
const da = (x: number, y: number, r: number, n: number): ToaDo[] => Array.from({ length: n }, (_, i) => { const g = (i / n) * 2 * Math.PI, k = r * (1 + 0.2 * Math.sin(5 * g)); return [tron(X + x + k * Math.cos(g)), tron(Y + y + k * Math.sin(g))]; });
const KHU: DoiTuong = { id: "k", loai: "vung", nhan: "Khu", toaDo: da(0, 0, 150, 37), lo: [da(20, 10, 30, 11)], phanThem: [{ toaDo: da(600, 0, 70, 23), lo: [] }], thuocTinh: { loai: "ONT" } };
const LOP: LopDuLieu = { ...taoLop("Khu", "ve", HE, [KHU], 0), id: "L" }, KHO = { cacGoi: async () => [], xa: async () => [] };
const shoelace = (v: ToaDo[]) => Math.abs(v.reduce((s, p, i) => { const q = v[(i + 1) % v.length]!; return s + (p[0] - X) * (q[1] - Y) - (q[0] - X) * (p[1] - Y); }, 0)) / 2;
const DUNG = shoelace(KHU.toaDo) - shoelace(KHU.lo![0]!) + shoelace(KHU.phanThem![0]!.toaDo);
const chuCua = (u: Uint8Array) => strFromU8(unzipSync(u)["word/document.xml"]!).replace(/<[^>]+>/g, "");
const oCua = async (u: Uint8Array) => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(u.buffer as ArrayBuffer); const r: number[] = []; wb.eachSheet((s) => s.eachRow((d) => d.eachCell((c) => { const v = typeof c.value === "object" && c.value && "result" in c.value ? c.value.result : c.value; if (typeof v === "number") r.push(v); }))); return r; };

describe("một khu đất, một con số", () => {
  it("mọi chức năng đo ra cùng diện tích", async () => {
    const ds: Record<string, number> = {
      "bảng thuộc tính, sơ đồ": doDoiTuong(KHU, HE, heDo(HE, HE))!.dienTich!,
      "phiếu vị trí": (await tinhPhieu({ ten: "K", doiTuong: [KHU], heVao: HE, he: HE, banKinh: 10 }, [], [], KHO)).dienTich,
      "danh mục dự án": soLieuRanh([KHU], HE, HE).dienTich,
      "quét mọi bản đồ": (await quetGoi([{ id: "k", ten: "K", doiTuong: [KHU], he: HE }], HE, {}, KHO))[0]!.dienTich,
      "hiện trạng dự án": (await tinhHienTrang([{ ten: "K", doiTuong: [KHU] }], HE, HE, [], [], KHO))[0]!.dienTich,
      "thống kê thu hồi": (await HAM.thuHoi(LOP, LOP, HE, { cot: { to: "", thua: "", chu: "", loai: "", dtHoSo: "" }, boManh: 0, le: 3 })).dtRanh,
      "chỉ tiêu sử dụng đất": doChiTieu([{ loai: "ONT", d: KHU }], [KHU], 4).dtRanh!,
      "chồng lấn": phanTichChongLan([{ id: "a", ten: "A", doiTuong: [KHU] }, { id: "b", ten: "B", doiTuong: [{ ...KHU, id: "k2" }] }]).thongKe.dienTichKhongTrung!,
      "xử lý không gian": voiKichThuoc(KHU).thuocTinh.dien_tich_m2 as number,
      "bảng tọa độ thửa": lapBangDo([KHU], { he: HE, tienTo: "M", le: 3, nguon: "", duAn: "" }).thua[0]!.dienTich,
    };
    for (const [ten, v] of Object.entries(ds)) expect(Math.abs(v - DUNG), `${ten}: ${v} / ${DUNG}`).toBeLessThan(1e-3);
  });
  it("Word, Excel ghi cùng số, cùng cách làm tròn", async () => {
    const p = await tinhPhieu({ ten: "K", doiTuong: [KHU], heVao: HE, he: HE, banKinh: 10 }, [], [], KHO), [h] = await tinhHienTrang([{ ten: "K", doiTuong: [KHU] }], HE, HE, [], [], KHO);
    const tt = { he: HE, nguonRanh: "thử", luc: new Date(0) };
    expect(chuCua(xuatPhieuWord(p, { nguon: "thử", luc: new Date(0), xet: null }, null))).toContain(chuDtSoDo(DUNG));
    expect(chuCua(xuatHienTrangWord(h!, tt, []))).toContain(chuDtSoDo(DUNG));
    const gan = (r: number[], v: number) => r.some((x) => Math.abs(x - v) < 1e-3);
    const dong = { i: 0, d: KHU, ...doDoiTuong(KHU, HE, HE) };
    expect(gan(await oCua(await xuatHienTrangExcel(h!, tt)), DUNG)).toBe(true);
    expect(gan(await oCua(await xuatBangThuocTinh("K", "he", "", [["@dien-tich", "Diện tích"]], [dong] as never)), DUNG)).toBe(true);
    expect(gan(await oCua(await xuatThongKe("K", "he", "", "loai", null, [{ gt: "ONT", so: 1, dienTich: DUNG, dai: 0, tong: 0 }] as never)), DUNG)).toBe(true);
    expect(chuDienTich(DUNG, { ...CAI_DAT_GOC, soLeM2: 1 })).toBe(chuDtSoDo(DUNG));
  });
  it("lớp khác Hệ làm việc: nói rõ vì sao lệch, không im lặng", () => {
    const a = doDoiTuong(KHU, HE, HE).dienTich!, b = doDoiTuong(KHU, HE, HE6).dienTich!;
    expect(Math.abs(a - b) / a).toBeGreaterThan(1e-4);
    expect(chuKhacHe([LOP], HE6)).toContain('"Khu"');
    expect(chuKhacHe([LOP], HE)).toBe("");
    expect(chuKhacHe([{ ten: "x", he: null }], HE)).toBe("");
  });
});
