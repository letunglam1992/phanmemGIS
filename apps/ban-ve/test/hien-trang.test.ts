import ExcelJS from "exceljs";
import { strFromU8, unzipSync } from "fflate";
import { DOMParser } from "@xmldom/xmldom";
import { describe, expect, it } from "vitest";
import { dungNguon, type LoVao, type NguonVao } from "../src/loi/phan-tich/hien-trang";
import { nhomLo, tinhHienTrang, type KhoGoi } from "../src/nen/hien-trang-nen";
import { xuatHienTrangExcel, xuatHienTrangWord } from "../src/loi/xuat/bao-cao-hien-trang";
import { doiHeDoiTuong } from "../src/loi/phan-tich/chuan-bi";
import { WGS84, hamDoi, type HeToaDo } from "../src/loi/he-toa-do";
import type { ChiMucGoiRung, LoRung } from "../src/loi/rung/goi-du-lieu";
import { taoLop, type DoiTuong, type ToaDo } from "../src/loi/kieu";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, HE6: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 105, mui: 6 };
const E0 = 480000, N0 = 2350000;
const o = (e: number, n: number, w: number, h = w): ToaDo[] => [[E0 + e, N0 + n], [E0 + e + w, N0 + n], [E0 + e + w, N0 + n + h], [E0 + e, N0 + n + h]];
const v = (id: string, t: ToaDo[], tt: Record<string, string | number> = {}): DoiTuong => ({ id, loai: "vung", toaDo: t, thuocTinh: tt });
const lo = (id: string, t: ToaDo[], khoa: string, maLo = id): LoVao => ({ d: v(id, t, { ten: id }), khoa, nhan: `Loại ${khoa}`, mau: "#336699", maLo });
const nguon = (ds: LoVao[]): NguonVao => ({ ma: "n", ten: "Nguồn", moTa: "thử", lo: ds, cot: ["ten"] });

describe("báo cáo hiện trạng", () => {
  it("chia loại, xã, phần không có dữ liệu, phần chồng; cộng khớp diện tích ranh", () => {
    // ranh 100×100; xã trái 0–60, xã phải 60–200; lô A 0–50 (nửa trái), lô B hai phần, lô C chồng lên A 10×100
    const kq = dungNguon([nguon([lo("A", o(-50, 0, 100, 100), "1"), lo("B1", o(50, 0, 30, 50), "2", "B"), lo("B2", o(50, 50, 30, 50), "2", "B"), lo("C", o(40, 0, 10, 100), "3"), lo("xa", o(500, 500, 10), "9")])], [
      { ten: "Xã Trái", doiTuong: [v("x", o(-1000, -1000, 1060, 3000))] },
      { ten: "Xã Phải", doiTuong: [v("y", o(60, -1000, 140, 3000))] },
    ])("Dự án", [v("r", o(0, 0, 100))]);
    expect(kq.dienTich).toBeCloseTo(10000, 6);
    expect(kq.xa.map((x) => [x.ten, Math.round(x.dienTich)])).toEqual([["Xã Trái", 6000], ["Xã Phải", 4000]]);
    const n = kq.nguon[0]!;
    expect(n.nhom.map((x) => [x.khoa, Math.round(x.dienTich), x.soLo])).toEqual([["1", 5000, 1], ["2", 3000, 1], ["3", 1000, 1]]);
    expect(n.nhom[1]!.theoXa).toEqual({ "Xã Trái": expect.closeTo(1000, 6), "Xã Phải": expect.closeTo(2000, 6) });
    expect([n.phu, n.khong, n.chong].map((x) => Math.round(x))).toEqual([8000, 2000, 1000]);
    expect(n.lo.find((x) => x.thuocTinh.ten === "A")).toMatchObject({ trong: expect.closeTo(5000, 6), ca: expect.closeTo(10000, 6), xa: "Xã Trái" });
  });
  it("điểm mỏ không có ranh: đếm điểm trong ranh, ghi xã, không cộng diện tích; điểm ngoài ranh bỏ qua", () => {
    const diem = (id: string, e: number, n: number): LoVao => ({ d: { id, loai: "diem", toaDo: [[E0 + e, N0 + n]], thuocTinh: { ten: id }, nhan: id }, khoa: "vang", nhan: "Vàng", mau: "#ffb300", maLo: id });
    const kq = dungNguon([nguon([diem("trong", 20, 20), diem("ngoai", 120, 20), lo("A", o(0, 0, 50, 100), "1")])], [{ ten: "Xã", doiTuong: [v("x", o(-100, -100, 400))] }])("D", [v("r", o(0, 0, 100))]);
    const n = kq.nguon[0]!;
    expect(n.nhom.map((x) => [x.nhan, x.soLo, Math.round(x.dienTich)])).toEqual([["Loại 1", 1, 5000], ["Vàng (điểm, không có ranh)", 1, 0]]);
    expect(n.lo.find((x) => x.nhan === "trong")).toMatchObject({ xa: "Xã", trong: 0, ca: 0 });
    expect([n.phu, n.khong].map(Math.round)).toEqual([5000, 5000]);
    expect(dungNguon([nguon([diem("trong", 20, 20)])], [])("D", [v("r", o(0, 0, 100))]).nguon[0]!.khong).toBe(0);
    expect(kq.ghiChu.join()).toMatch(/có 1 điểm nằm trong ranh/);
  });
  it("ranh chồng nhau tính một lần; ranh tự cắt được sửa và báo; ngoài 75 xã được nêu", () => {
    const kq = dungNguon([nguon([])], [{ ten: "Xã", doiTuong: [v("x", o(0, 0, 50, 100))] }])("D", [v("a", o(0, 0, 100)), v("b", o(50, 0, 100)), v("no", [[E0, N0 + 200], [E0 + 100, N0 + 300], [E0 + 100, N0 + 200], [E0, N0 + 300]])]);
    expect(kq.dienTich).toBeCloseTo(15000 + 5000, 5);
    expect(kq.chongRanh).toBeCloseTo(5000, 5);
    expect(kq.soVungSua).toBe(1);
    expect(kq.ngoaiXa).toBeCloseTo(15000, 5);
  });

  const f6 = hamDoi(HE, HE6);
  const chiMuc = (them: Partial<ChiMucGoiRung>): ChiMucGoiRung => ({ loai: "du-lieu-rung-theo-xa", phienBan: 2, chuDe: "thu", tenChuDe: "Thử", ngayTao: "2026-12-21T00:00:00Z", nguon: { tep: "thu.shp", soBanGhi: 2 }, he: HE6, moTaHe: "VN-2000 múi 6°", canCuPhanNhom: "thử", quyTacGan: "thử", truong: ["nguon_stt", "nhom", "TK"], xa: [], ghiChu: [], lop: [{ ma: "ht", ten: "Hiện trạng thử", tenNgan: "HT", truongMau: "nhom", bang: { B1: { nhan: "Rừng tự nhiên", mau: "#2e7d32" } } }], ...them });
  const khung = (t: ToaDo[]): [number, number, number, number] => [Math.min(...t.map((p) => p[0])), Math.min(...t.map((p) => p[1])), Math.max(...t.map((p) => p[0])), Math.max(...t.map((p) => p[1]))];
  it("đọc gói khác hệ, chỉ mở xã có khung chạm ranh, vùng lặp ở hai xã tính một lần", async () => {
    const a = o(0, 0, 60, 100).map(f6), loA: LoRung = { phan: [[a]], thuocTinh: { nguon_stt: 7, nhom: "B1", TK: "12" } };
    const mo: string[] = [];
    const kho: KhoGoi = {
      cacGoi: async () => [chiMuc({ xa: [{ ma: "1", ten: "Xã 1", soLo: 1, dienTich: 0, tep: "", khung: khung(a) }, { ma: "2", ten: "Xã 2", soLo: 1, dienTich: 0, tep: "", khung: khung(a) }, { ma: "3", ten: "Xa", soLo: 1, dienTich: 0, tep: "", khung: khung(o(9000, 9000, 10).map(f6)) }] })],
      xa: async (_c, ma) => (mo.push(ma), [loA]),
    };
    const ranh = doiHeDoiTuong([v("r", o(0, 0, 100))], HE, WGS84);
    const [kq] = await tinhHienTrang([{ ten: "D", doiTuong: ranh }], WGS84, HE, [{ loai: "goi", chuDe: "thu", ma: "ht" }], [], kho);
    expect(mo).toEqual(["1", "2"]);
    expect(kq!.dienTich).toBeCloseTo(10000, 2);
    expect(kq!.nguon[0]!.nhom).toHaveLength(1);
    expect(kq!.nguon[0]!.nhom[0]).toMatchObject({ nhan: "Rừng tự nhiên", soLo: 1, dienTich: expect.closeTo(6000, 0) });
    expect(kq!.nguon[0]!.chong).toBeLessThan(1e-6);
  });
  it("bản đồ CAD tô theo màu: nhóm theo ký hiệu chữ và màu, không tự diễn giải loại đất", () => {
    const l = { ma: "sdd", ten: "", tenNgan: "", truongMau: "mau", bang: {} };
    expect(nhomLo(l, { mau: "#ff0000", nhan: "RSX" }).nhan).toBe('ký hiệu "RSX", màu #ff0000');
    expect(nhomLo(l, { mau: "#ff0000", nhan: "" }).nhan).toBe("không có ký hiệu chữ, màu #ff0000");
  });

  it("Excel: công thức và số khớp; Word: XML hợp lệ, có bảng, ảnh, tiếng Việt", async () => {
    const lop = taoLop("Quy hoạch", "gpkg" as never, HE, [v("q", o(0, 0, 100, 40), { loai: "RSX" })]);
    const [kq] = await tinhHienTrang([{ ten: "Dự án <Thử> & kiểm", doiTuong: [v("r", o(0, 0, 100))] }], HE, HE, [{ loai: "lop", lop, truong: "loai" }], [{ ten: "Xã Mường Bú", vung: [[o(-10, -10, 200).map(hamDoi(HE, WGS84))]] }], { cacGoi: async () => [], xa: async () => [] });
    const tt = { he: HE, nguonRanh: 'lớp "Ranh"', luc: new Date(2026, 11, 22) };
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await xuatHienTrangExcel(kq!, tt)).buffer as ArrayBuffer);
    const ws = wb.getWorksheet("Tổng hợp")!;
    expect(ws.getCell("B7").value).toBeCloseTo(10000, 3);
    const hang = ws.getColumn(1).values.indexOf("RSX");
    expect(ws.getCell(hang, 2).value).toBeCloseTo(4000, 3);
    expect(ws.getCell(hang + 1, 1).value).toBe("Không có dữ liệu trên bản đồ này");
    expect((ws.getCell(hang + 2, 2).value as ExcelJS.CellFormulaValue).result).toBeCloseTo(10000, 3);
    expect(wb.getWorksheet("Lô Quy hoạch")!.getCell("E2").value).toBeCloseTo(4000, 3);
    const z = unzipSync(xuatHienTrangWord(kq!, tt, [{ ma: kq!.nguon[0]!.ma, png: new Uint8Array([1, 2, 3]), tyLeCao: 0.7 }]));
    for (const [t, u] of Object.entries(z)) if (/\.(xml|rels)$/.test(t)) {
      const loi: string[] = [];
      new DOMParser({ errorHandler: (m: string, s: string) => void loi.push(m + s) } as never).parseFromString(strFromU8(u), "text/xml");
      expect(loi, t).toEqual([]);
    }
    const d = strFromU8(z["word/document.xml"]!);
    expect(d).toContain("Dự án &lt;Thử&gt; &amp; kiểm");
    expect(d).toContain("0,4000");
    expect(z["word/media/anh1.png"]).toBeTruthy();
    expect(d).toMatch(/không kết luận/);
  });
});
