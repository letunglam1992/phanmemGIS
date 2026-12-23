import { mkdirSync, writeFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { strFromU8, unzipSync } from "fflate";
import { beforeEach, describe, expect, it } from "vitest";
import { docMucNen } from "../src/giao-dien/goi-tren-mang";
import { cheThongTin, dongGoiBaoLoi, docLoi, ghiLoi, noiDungBaoLoi } from "../src/loi/bao-loi";
import { taoLop, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import type { HeToaDo } from "../src/loi/he-toa-do";
import { chiaDoan, DAU_TEP, docDauGoiNen, khoangChup, type MucO } from "../src/loi/nen/goi-nen";
import { doChiTieu, doiChieu, dongTuBang, goiYCotTheoBang, goiYGhep, soVn, tachBangDan } from "../src/loi/phan-tich/chi-tieu";
import { HAM } from "../src/nen/ham-nen";

const nguon = (u8: Uint8Array) => ({ co: u8.length, doc: async (tu: number, dai: number) => u8.slice(tu, tu + dai) });
const goiNen = (o: MucO[], than: number, them = {}) => {
  const j = new TextEncoder().encode(JSON.stringify({ ten: "t", ngayTao: "2026-12-23T00:00:00Z", nguonAnh: "", nguonCao: "", ngayChup: [["2026-02-04", 60], ["2025-11-21", 40]], zAnh: [7, 14], zCao: [7, 12], o, ...them }));
  const u = new Uint8Array(12 + j.length + than);
  u.set(new TextEncoder().encode(DAU_TEP)), new DataView(u.buffer).setUint32(8, j.length, true), u.set(j, 12);
  return u;
};
describe("gói ảnh nền ngoại tuyến", () => {
  const o: MucO[] = [["anh", 7, 1, 2, 0, 5], ["anh", 8, 1, 2, 5, 6], ["cao", 7, 1, 2, 11, 4]];
  it("đọc phần đầu, từ chối tệp khác, tệp tải dở", async () => {
    const u = goiNen(o, 15), r = await docDauGoiNen(nguon(u));
    expect(r.dau.o).toEqual(o);
    expect(r.tu + 15).toBe(u.length);
    expect(khoangChup(r.dau)).toBe("ghép các ngày từ 21/11/2025 đến 04/02/2026");
    await expect(docDauGoiNen(nguon(u.slice(0, -1)))).rejects.toThrow(/tải chưa đủ/);
    await expect(docDauGoiNen(nguon(u.slice(0, 40)))).rejects.toThrow(/tải chưa đủ/);
    await expect(docDauGoiNen(nguon(new TextEncoder().encode("PK\x03\x04 khong phai goi nen")))).rejects.toThrow();
  });
  it("chia đoạn không vượt cỡ, không mất ô", () => {
    expect(chiaDoan(o, 11).map((d) => d.length)).toEqual([2, 1]);
    expect(chiaDoan(o, 1).flat()).toHaveLength(3);
  });
  it("danh mục trên mạng: đúng mới nhận", () => {
    const nen = { tep: "a.gisnen", ten: "x", ngayTao: "2026-12-23T00:00:00Z", co: 5, sha256: "a".repeat(64) };
    expect(docMucNen(JSON.stringify({ goi: [], nen }))).toEqual(nen);
    expect(docMucNen(JSON.stringify({ goi: [] }))).toBeNull();
    expect(docMucNen(JSON.stringify({ nen: { ...nen, sha256: "x" } }))).toBeNull();
  });
});

describe("tệp báo lỗi", () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  });
  it("che tên lớp, tên tệp, đường dẫn, tọa độ, liên hệ", () => {
    const s = cheThongTin('Lớp "Thửa ông Nguyễn Văn A" từ “Ranh dự án X”, tệp D:\\Ho so\\Khu do thi.dwg; ranh_du_an.dxf; điểm 2305123.45, 560123,7; gọi 0912345678, a.b@son.vn');
    expect(s).not.toMatch(/Nguyễn|Ranh dự án|Ho so|Khu do|ranh_du_an|2305123|560123|0912|@/);
    expect(cheThongTin("mở ranh_du_an.dxf")).toBe("mở (tệp .dxf)");
    expect(cheThongTin("at f (http://tauri.localhost/assets/index-Ab1.js:12:345)")).toContain("index-Ab1.js:12:345");
  });
  it("ghi lỗi chương trình, không lặp, đưa vào tệp kèm ảnh", () => {
    const e = new TypeError("không đọc được 'x'");
    ghiLoi(e, "1.0.12"), ghiLoi(e, "1.0.12");
    expect(docLoi()).toHaveLength(1);
    const nd = noiDungBaoLoi({ phienBan: "1.0.12", ngayDung: "n", heThong: "w", manHinh: "1×1", trangThai: ["Dự án: 2 lớp"] }, [{ thoiGian: "2026-12-23T01:00:00Z", muc: "loi", noiDung: 'Không mở được "Ông B.dwg"' }, { thoiGian: "2026-12-23T01:00:00Z", muc: "thong-tin", noiDung: "đã nhập" }] as never, docLoi(), new Date());
    expect(nd).toContain("TypeError");
    expect(nd).not.toMatch(/Ông B|đã nhập/);
    const z = unzipSync(dongGoiBaoLoi("bấm Mở thì đứng", nd, [{ duoi: "png", u8: new Uint8Array([1, 2]) }]));
    expect(Object.keys(z).sort()).toEqual(["anh-1.png", "bao-loi.txt"]);
    expect(strFromU8(z["bao-loi.txt"]!)).toContain("bấm Mở thì đứng");
  });
});

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, X = 560000, Y = 2305000;
const hcn = (x: number, y: number, r: number, c: number): ToaDo[] => [[X + x, Y + y], [X + x + r, Y + y], [X + x + r, Y + y + c], [X + x, Y + y + c], [X + x, Y + y]];
const lo = (i: number, loai: string, v: ToaDo[]): DoiTuong => ({ id: `d${i}`, loai: "vung", toaDo: v, thuocTinh: { kh: loai } }) as unknown as DoiTuong;
const DAN = "STT\tLoại đất\tKý hiệu\tDiện tích (m2)\tTỷ lệ (%)\nI\tĐất ở\t\t10.000,0\t50,00\n1\tĐất ở liền kề\tODT\t6.000,0\t30,00\n2\tĐất ở tái định cư\tTDC\t4.000,0\t20,00\nII\tĐất cây xanh\tCX\t3.000,0\t15,00\nIII\tĐất giao thông\tGT\t7.000,0\t36,00\n\tTổng cộng\t\t20.000,0\t100,00";
describe("bảng chỉ tiêu sử dụng đất", () => {
  it("số kiểu Việt Nam", () => {
    expect(["12.345", "12.345,6", "12,5", "0.125", "1.234.567", "50%", ""].map(soVn)).toEqual([12345, 12345.6, 12.5, 0.125, 1234567, 50, null]);
  });
  it("tách bảng dán, nhận dòng tổng, bỏ dòng nhóm để không cộng hai lần", () => {
    const b = tachBangDan(DAN);
    expect(b.cot).toEqual(["", "ten", "ma", "dienTich", "tyLe"]);
    const r = dongTuBang(b, "m2");
    expect(r.tong).toBe(20000);
    expect(r.dong.map((d) => [d.ma, d.tinh])).toEqual([["", false], ["ODT", true], ["TDC", true], ["CX", true], ["GT", true]]);
    expect(dongTuBang(tachBangDan("Loại đất\tDiện tích (ha)\nĐất ở\t1,25\nĐất rừng\t2"), "ha").dong.map((d) => d.dienTich)).toEqual([12500, 20000]);
  });
  // ranh 200 × 100 = 20.000; ODT 5.900 + TDC 4.000 + CX 3.000 (chồng TDC 100) + GT 6.000 (thêm 1.000 ngoài ranh) + MN 500
  const lop = taoLop("Quy hoạch", "tep" as never, HE, [lo(1, "ODT-01", hcn(0, 0, 59, 50)), lo(2, "ODT-02", hcn(0, 50, 59, 50)), lo(3, "TDC", hcn(60, 0, 40, 100)), lo(4, "CX", hcn(99, 0, 1, 100)), lo(5, "CX", hcn(100, 0, 29, 100)), lo(6, "GT", hcn(140, 0, 70, 100)), lo(7, "MN", hcn(130, 0, 5, 100))]);
  const ranh = taoLop("Ranh", "tep" as never, HE, [lo(9, "", hcn(0, 0, 200, 100))]);
  const hs = dongTuBang(tachBangDan(DAN), "m2");
  it("đo trên bản vẽ: cắt ranh, chồng, hở, ngoài ranh", async () => {
    const k = await HAM.chiTieu(lop, "kh", ranh, null, 1);
    expect(Object.fromEntries(k.loai.map((l) => [l.loai, l.dienTich]))).toEqual({ "ODT-01": 2950, "ODT-02": 2950, TDC: 4000, CX: 3000, GT: 6000, MN: 500 });
    expect([k.dtRanh, k.trong, k.ngoai, k.chong]).toEqual([20000, 700, 1000, 100]);
    expect(() => doChiTieu([], null, 1)).toThrow(/không có vùng/);
  });
  it("ghép, so, xuất Excel và Word", async () => {
    const k = await HAM.chiTieu(lop, "kh", ranh, null, 1), ghep = goiYGhep(k.loai.map((l) => l.loai), hs.dong), r = doiChieu(hs.dong, hs.tong, k, ghep, 1, 1);
    expect(ghep.MN).toBe("");
    expect(goiYCotTheoBang(lop.doiTuong, ["ten", "@nhan", "kh"], hs.dong)).toBe("kh");
    expect(r.dong.map((d) => [d.ma, d.banVe, d.lech, d.xem])).toEqual([["ODT", 5900, -100, true], ["TDC", 4000, 0, false], ["CX", 3000, 0, false], ["GT", 6000, -1000, true]]);
    expect(r.dong[3]!.ghiChu).toMatch(/36%, tính lại 35%/);
    expect([r.tongHoSo, r.tongBanVe, r.chuaGhep.map((l) => l.loai)]).toEqual([20000, 19400, ["MN"]]);
    expect(r.ghiChu.join("|")).toMatch(/700 m² chưa có.*1\.000 m².*ngoài ranh.*chồng lên nhau 100 m²/s);
    const tt = { duAn: "Khu thử", lopVe: "Quy hoạch", lopRanh: "Ranh", he: k.he, le: 1, nguong: 1, nguonHoSo: "Bảng 3.2", ngay: new Date(2026, 11, 23), ghep };
    const x = await HAM.chiTieuExcel(r, k, tt), w = await HAM.chiTieuWord(r, k, tt), wb = new ExcelJS.Workbook();
    await wb.xlsx.load(x.buffer as ArrayBuffer);
    expect(wb.getWorksheet("Đối chiếu")!.getCell("F5").result).toBe(5900);
    expect(strFromU8(unzipSync(w)["word/document.xml"]!)).toContain("Đất ở tái định cư");
    if (process.env.RA_CT) mkdirSync(process.env.RA_CT, { recursive: true }), writeFileSync(`${process.env.RA_CT}/ct.xlsx`, x), writeFileSync(`${process.env.RA_CT}/ct.docx`, w);
  });
});
