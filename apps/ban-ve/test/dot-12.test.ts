import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { taoBangGia, tenLop, tyLeLop, tyLeMatTiepGiap } from "../src/loi/gia-dat/bang-gia";
import { chiaTheoChieuSau } from "../src/loi/gia-dat/chieu-sau";
import { cachMoi, chiaHanMuc, docSo, lopChieuSau, lopMot, tinhPhi, tinhThua, type CachTinh, type TepGiaDat, type ThuaTien } from "../src/loi/gia-dat/tinh-tien";
import type { HeToaDo } from "../src/loi/he-toa-do";
import { taoLop, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { HAM } from "../src/nen/ham-nen";

const tep = JSON.parse(readFileSync(new URL("../public/du-lieu/bang-gia-dat-son-la.json", import.meta.url), "utf8")) as TepGiaDat, bg = taoBangGia(tep.giaDat);
const ranh = (JSON.parse(readFileSync(new URL("../public/du-lieu/ranh-75-xa-phuong-son-la.geojson", import.meta.url), "utf8")) as { features: { properties: { ten: string; stt: number }; geometry: { type: string; coordinates: never } }[] }).features;
const xa = (t: string) => bg.D.xa.indexOf(t), DK = xa("Xã Đoàn Kết"), N = "2026-12-23";
const ql43 = bg.timTuyen({ loai: "o", xa: DK, q: "truong thcs hua pang", ngay: N }).ds[0]!;
const thua = (dt: string, c: Partial<CachTinh>, them: Partial<ThuaTien> = {}): ThuaTien => ({ id: "1", ten: "Thửa 1", xa: DK, dtVe: null, phan: [], lop: lopMot(dt), chieuSau: false, cach: { ...cachMoi(N), ...c }, ...them });
const tinh = (t: ThuaTien) => tinhThua(bg, tep.nghiaVu, tep.phi, t);
const tay = (loai: "o" | "nn:HNK", v: number) => ({ loai, tuyen: null, viTri: null, tay: String(v) });

describe("bảng giá đất", () => {
  it("đủ 75 xã trùng tên ranh xã, đủ 5 loại đất nông nghiệp mỗi xã", () => {
    expect(new Set(bg.D.xa)).toEqual(new Set(ranh.map((f) => f.properties.ten)));
    for (let i = 0; i < 75; i++) for (const m of ["LUC", "LUK", "HNK", "CLN", "NTS"]) expect(bg.giaNN(i, m)).toBeTruthy();
    expect(bg.giaNN(null, "RSX")!.gia).toBe(12000);
    expect(bg.giaNN(DK, "HNK", true)!.gia).toBe(102000);
    expect(bg.D.tuyen).toHaveLength(5781);
  });
  it("giá theo vị trí và điều chỉnh theo ngày", () => {
    expect([1, 2, 3, 4, 5].map((v) => bg.giaViTri(ql43.i, v, {}, N)!.gia)).toEqual([720000, 420000, 320000, 210000, 150000]);
    expect(bg.giaViTri(ql43.i, 1, { duongDat: true }, N)!.gia).toBe(720000);
    expect(bg.giaViTri(ql43.i, 2, { duongDat: true, chenhCao: true }, "2026-10-31")!.gia).toBe(205800);
    expect(bg.giaViTri(ql43.i, 2, { duongDat: true, chenhCao: true }, "2026-11-01")!.gia).toBe(294000);
    expect(bg.giaViTri(ql43.i, 1, { mat: { duong: 2 } }, N)!.gia).toBe(828000);
    const td = bg.cungTuyen(ql43.i, "tmdv")!;
    expect(bg.giaTmdvTuDatO(td.i, 1, {}, N)!.gia).toBe(648000);
  });
  it("tuyến bổ sung, đổi tên, bãi bỏ theo ngày", () => {
    const f = (ngay: string, stt: string) => bg.timTuyen({ loai: "o", xa: DK, ngay, toiDa: 999 }).ds.find((t) => t.vb === 0 && t.stt === stt)!;
    expect(f("2026-10-31", "1.4").daBaiBo).toBeNull();
    expect(f("2026-11-01", "1.4").daBaiBo!.can).toMatch(/Phụ lục V/);
    expect(f("2026-10-31", "1.5").tenCu).toBeNull();
    expect(f("2026-11-01", "1.5").tenCu).toMatch(/Thoan Bích/);
    expect(bg.timTuyen({ loai: "o", xa: DK, q: "km 45+590", ngay: "2026-10-31" }).ds.every((t) => t.chuaHieuLuc)).toBe(true);
  });
  it("mặt tiếp giáp, phân lớp", () => {
    const p = (m: object) => tyLeMatTiepGiap(m).phanTram;
    expect([p({}), p({ duong: 1 }), p({ duong: 2 }), p({ ngo: 2 }), p({ duong: 1, ngo: 1 }), p({ duong: 2, ngo: 1 }), p({ duong: 3 })]).toEqual([0, 0, 15, 8, 12, 19, 20]);
    expect([1, 2, 3, 4, 5, 6].map((l) => tyLeLop("o", l))).toEqual([100, 60, 36, 21.6, 12.96, 12.96]);
    expect([1, 2, 3, 4].map((l) => tyLeLop("skc", l))).toEqual([100, 50, 25, 12.5]);
    expect(tyLeLop("nn:CLN", 3)).toBe(100);
    expect([1, 2, 5].map((l) => tenLop("o", l))).toEqual(["Lớp 1 (đến 20 m)", "Lớp 2 (trên 20 m đến 40 m)", "Lớp 5 (trên 80 m)"]);
  });
});

describe("chia lớp theo chiều sâu", () => {
  const cn = (r: number, s: number, x = 490000, y = 2350000): ToaDo[] => [[x, y], [x + r, y], [x + r, y + s], [x, y + s]];
  it("thửa chữ nhật, xoay, đi ngược chiều, có lỗ", () => {
    expect(chiaTheoChieuSau([{ toaDo: cn(10, 50) }], [490000, 2350000], [490010, 2350000], [20, 40, 60, 80]).lop).toEqual([200, 200, 100]);
    const g = 0.7, x = cn(10, 50, 0, 0).map(([a, b]): ToaDo => [490000 + a * Math.cos(g) - b * Math.sin(g), 2350000 + a * Math.sin(g) + b * Math.cos(g)]);
    expect(chiaTheoChieuSau([{ toaDo: x }], x[1]!, x[0]!, [20, 40]).lop).toEqual([200, 200, 100]);
    expect(chiaTheoChieuSau([{ toaDo: cn(10, 50), lo: [cn(2, 5, 490004, 2350018)] }], [490000, 2350000], [490010, 2350000], [20, 40]).lop).toEqual([196, 194, 100]);
    expect(chiaTheoChieuSau([{ toaDo: cn(10, 20) }], [490000, 2350000], [490010, 2350000], [20, 40])).toEqual({ lop: [200], sauNhat: 20 });
  });
  it("thửa lõm chữ U: đáy ở phía mặt tiền", () => {
    const u: ToaDo[] = [[0, 0], [30, 0], [30, 50], [20, 50], [20, 10], [10, 10], [10, 50], [0, 50]];
    expect(chiaTheoChieuSau([{ toaDo: u }], [0, 0], [30, 0], [20, 40]).lop).toEqual([500, 400, 200]);
    expect(chiaTheoChieuSau([{ toaDo: u }], [30, 50], [0, 50], [20, 40]).lop).toEqual([400, 400, 300]);
    // mặt tiền là cạnh ở góc lõm: phía trong theo cạnh, không theo phía nhiều diện tích
    const l: ToaDo[] = [[0, 0], [10, 0], [10, 30], [100, 30], [100, 100], [0, 100]];
    for (const v of [l, [...l].reverse()]) expect(chiaTheoChieuSau([{ toaDo: v }], [100, 30], [10, 30], [20, 40, 60]).lop).toEqual([2300, 2000, 2000, 1000]);
    expect(chiaTheoChieuSau([{ toaDo: l }], [10, 0], [10, 30], [20]).lop).toEqual([7300]);
  });
});

describe("tính tiền", () => {
  it("khớp ví dụ của dashboard tra cứu TTHC đất đai", () => {
    const c = { sau: tay("o", 2000000), truoc: tay("nn:HNK", 300000) }, f = (x: Partial<CachTinh>) => tinh(thua("100", { ...c, ...x })).tong;
    expect(f({})).toBe(170000000);
    expect(f({ truongHop: "nn-thue-1-lan", thoiHanGoc: "50", daSuDung: "20" })).toBe(182000000);
    expect(f({ truongHop: "nn-thue-hang-nam", truoc: tay("nn:HNK", 0) })).toBe(200000000);
    expect(() => f({ truongHop: "pnn-co-thoi-han" })).toThrow(/thời hạn/);
    const o = { loai: "o" as const, tuyen: ql43.i, viTri: 1, tay: "" }, r = tinh(thua("", { sau: o }, { lop: lopChieuSau([100, 50], "o", "nn:HNK", (i) => `Lớp ${i + 1}`), chieuSau: true }));
    expect(r.tong).toBe(72000000 + 21600000 - 10200000);
  });
  it("điểm c khoản 2 Điều 10 Nghị quyết 254/2025: 30%, 50%, 100% theo hạn mức", () => {
    expect(chiaHanMuc([{ ten: "", dienTich: 1000 }], 400).map((x) => [x.dienTich, x.tyLe])).toEqual([[400, 30], [400, 50], [200, 100]]);
    expect(chiaHanMuc([{ ten: "A", dienTich: 300 }, { ten: "B", dienTich: 200 }], 400).map((x) => [x.ten[0], x.dienTich, x.tyLe])).toEqual([["A", 300, 30], ["B", 100, 30], ["B", 100, 50]]);
    const r = tinh(thua("1000", { sau: tay("o", 1000000), truoc: tay("nn:HNK", 100000), kieuThu: "han-muc", hanMuc: "400" }));
    expect(r.tong).toBe(900000 * (400 * 0.3 + 400 * 0.5 + 200));
    expect(r.khoan[0]!.canhBao.join()).toMatch(/Chưa ghi căn cứ/);
    expect(() => tinh(thua("1000", { sau: tay("o", 1000000), kieuThu: "han-muc" }))).toThrow(/hạn mức/);
  });
  it("sàn giá thấp nhất của tuyến sau phân lớp (điểm d khoản 6 Điều 4)", () => {
    const lop = lopChieuSau([10, 10, 10, 10, 900], "o", "nn:HNK", (i) => `L${i}`), o = { loai: "o" as const, tuyen: ql43.i, viTri: 1, tay: "" };
    const r = tinh(thua("", { khoan: "giao-dat", sau: o }, { lop, chieuSau: true }));
    expect(r.tong).toBe(940 * 150000);
    expect(r.canhBao.join()).toMatch(/điểm d khoản 6 Điều 4/);
    expect(tinh(thua("", { khoan: "giao-dat", sau: { ...o, tay: "720000" } }, { lop, chieuSau: true })).tong).toBeLessThan(940 * 150000);
  });
  it("trước bạ, thuế, thuê đất, miễn giảm, khoản được trừ, phí", () => {
    const g = { sau: tay("o", 1000000) };
    expect(tinh(thua("100", { ...g, khoan: "le-phi-truoc-ba" })).tong).toBe(500000);
    expect(tinh(thua("", { khoan: "thue-tncn", giaChuyenNhuong: "1.500.000.000" })).tong).toBe(30000000);
    expect(tinh(thua("100", { ...g, khoan: "thue-hang-nam", tyLe: "0,5" })).tong).toBe(500000);
    expect(() => tinh(thua("100", { ...g, khoan: "thue-hang-nam" }))).toThrow(/tỷ lệ/);
    expect(tinh(thua("100", { ...g, khoan: "giao-dat", mienGiam: "50", duocTru: "10.000.000" })).tong).toBe(40000000);
    const p = tinh(thua("100", { ...g, khoan: "giao-dat", coTruocBa: true, coPhi: true, phi: { ...cachMoi(N).phi, hoSo: "lan-dau" } }));
    expect(p.khoan.map((k) => k.soTien)).toEqual([100000000, 500000, 112500]);
    expect(tinhPhi(tep.phi, { ...cachMoi(N).phi, doiTuong: "to-chuc" }, true, 1000).soTien).toBe(1055000 + 40000);
    expect(docSo(83400005)).toBe("Tám mươi ba triệu bốn trăm nghìn không trăm lẻ năm đồng");
  });
});

describe("từ bản vẽ đến tệp xuất", () => {
  const he: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, v = (id: string, x: number, r: number, s: number, tt = {}): DoiTuong => ({ id, loai: "vung", toaDo: [[x, 2305000], [x + r, 2305000], [x + r, 2305000 + s], [x, 2305000 + s]], thuocTinh: tt });
  const lop = taoLop("Thửa", "ve", he, [v("a", 560000, 10, 50, { "Tờ": 5, "Thửa": 12, dt_gcn: "480,5" }), v("b", 560100, 20, 20, { "Tờ": 5, "Thửa": 13 }), { id: "c", loai: "vung", toaDo: [[0, 0], [10, 10], [10, 0], [0, 10]], thuocTinh: {} }]);
  const ma = ranh.map((f) => ({ ma: String(f.properties.stt), ten: f.properties.ten, vung: (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as ToaDo[][][] }));
  it("lấy tên, diện tích, xã; bỏ thửa tự cắt", async () => {
    const r = await HAM.thuaTinhTien(lop, null, null, { to: "Tờ", thua: "Thửa", dt: "dt_gcn" }, ma);
    expect(r.thua.map((x) => [x.id, x.ten, x.dtVe, x.dtCot])).toEqual([["a", "Thửa 12, tờ 5", 500, "480,5"], ["b", "Thửa 13, tờ 5", 400, ""]]);
    expect(bg.D.xa).toContain(r.thua[0]!.xa[0]);
    expect(r.hong).toEqual(["Thửa 3"]);
    expect((await HAM.thuaTinhTien(lop, ["b"], null, { to: "", thua: "", dt: "" }, ma)).thua).toHaveLength(1);
  });
  it("Excel: tổng hợp cộng từ chi tiết; Word: mỗi thửa một phiếu", async () => {
    const o = { loai: "o" as const, tuyen: ql43.i, viTri: 1, tay: "" };
    const ds = [
      tinh(thua("", { sau: o, dc: { mat: { duong: 2 } }, coTruocBa: true, coPhi: true, kieuThu: "han-muc", hanMuc: "250", mienGiam: "10", duocTru: "1000000" }, { lop: lopChieuSau([200, 200, 80.5], "o", "nn:HNK", (i) => tenLop("o", i + 1)), chieuSau: true })),
      tinh(thua("400,25", { khoan: "thue-hang-nam", sau: o, tyLe: "0,75", heSo: "1,1" }, { id: "2", ten: "Thửa 2" })), tinh(thua("", { khoan: "thue-tncn", giaChuyenNhuong: "987654321" }, { id: "3", ten: "Thửa 3", xa: null })),
      tinh(thua("123,4", { sau: tay("o", 50000), truoc: { ...tay("nn:HNK", 68000) } }, { id: "4", ten: "Thửa 4" })),
    ];
    const tt = { duAn: "Thử", ngayLap: new Date(2026, 11, 23), tenXa: bg.D.xa, bangGia: bg.D.vanBan, ghiChuChung: tep.nghiaVu.ghiChuChung, dienTichTheo: "đo trên bản vẽ" };
    const x = await HAM.tienDatExcel(ds, tt), w = await HAM.tienDatWord(ds, tt);
    const ra = process.env.RA_CT;
    if (ra) mkdirSync(ra, { recursive: true }), writeFileSync(`${ra}/tien-dat.xlsx`, x), writeFileSync(`${ra}/tien-dat.docx`, w);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(x as never);
    expect(wb.getWorksheet("Tổng hợp")!.getCell("K9").result).toBe(ds.reduce((s, k) => s + k.tong, 0));
    expect(ds[3]!.tong).toBe(0);
    const chu = strFromU8(unzipSync(w)["word/document.xml"]!);
    expect(chu.match(/PHIẾU DỰ TRÙ/g)).toHaveLength(4);
    expect(chu).not.toMatch(/undefined|NaN/);
  });
});
