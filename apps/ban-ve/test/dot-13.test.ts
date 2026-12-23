import { mkdirSync, writeFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { hamDoi, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import { dienTichDoiTuong, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { docKml } from "../src/loi/nhap/kml";
import { nhapTep } from "../src/loi/nhap/tep";
import { chuGoc, chuNguon, coChuGoiY, lapBangDo, phuongVi, tepDiem, type DangTep } from "../src/loi/xuat/toa-do-thua";
import { HAM } from "../src/nen/ham-nen";

const he: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, E = 500000, N = 2350000;
const v = (id: string, t: ToaDo[], them: Partial<DoiTuong> = {}): DoiTuong => ({ id, loai: "vung", toaDo: t.map(([x, y]) => [E + x, N + y]), thuocTinh: {}, ...them });
const A = v("a", [[0, 0], [20, 0], [20, 30], [0, 30]], { nhan: "Thửa 1" });
const B = v("b", [[20.001, 0], [50, 0], [50.1234, 30.5678], [20, 30.002]], { nhan: "Thửa 2, tờ 5" });
const C = v("c", [[100, 0], [140, 0], [140, 40], [100, 40]], { nhan: "Thửa 3", lo: [[[110, 10], [120, 10], [120, 20], [110, 20]].map(([x, y]): ToaDo => [E + x!, N + y!])] });
const D = v("d", [[200, 0], [210, 0], [210, 10], [200, 10]], { phanThem: [{ toaDo: [[220, 0], [230, 0], [230, 5], [220, 5]].map(([x, y]): ToaDo => [E + x!, N + y!]) }] });
const ds = [A, B, C, D], tc = { he, tienTo: "M", le: 3 as const, nguon: chuNguon("ve"), duAn: "Thử" }, b = lapBangDo(ds, tc);

describe("bảng tọa độ thửa", () => {
  it("mốc dùng chung giữa hai thửa liền kề, đánh số từ góc Tây Bắc theo chiều kim đồng hồ", () => {
    expect(b.moc).toHaveLength(4 + 2 + 8 + 8);
    expect(b.thua[0]!.vanh[0]!.canh.map((c) => b.moc[c.tu]!.p)).toEqual([[E, N + 30], [E + 20, N + 30], [E + 20, N], [E, N]]);
    expect(b.moc[1]!.thua).toEqual(["Thửa 1", "Thửa 2, tờ 5"]);
    expect(b.moc.map((m) => m.ten).slice(0, 3)).toEqual(["M1", "M2", "M3"]);
    expect(b.thua[0]!.vanh[0]!.canh.map((c) => Math.round(c.phuongVi))).toEqual([90, 180, 270, 0]);
  });
  it("diện tích trừ lỗ, cộng nhiều phần", () => expect(b.thua.map((t) => Number(t.dienTich.toFixed(1)))).toEqual([600, Number(dienTichDoiTuong(B).toFixed(1)), 1500, 150]));
  it("phương vị độ phút giây", () => {
    expect(chuGoc(phuongVi([0, 0], [1, 1]))).toBe("45°00′00″");
    expect(chuGoc(phuongVi([0, 0], [-1, 0]))).toBe("270°00′00″");
    expect(chuGoc(359.99999)).toBe("0°00′00″");
    expect(chuGoc(12.5125)).toBe("12°30′45″");
  });
  it("tệp điểm TXT, CSV", () => {
    expect(tepDiem(b, "txt").split("\r\n")[0]).toBe("M1\t2350030.000\t500000.000\tThửa 1");
    expect(tepDiem(b, "csv").split("\r\n")[2]).toBe('M2,2350030.000,500020.000,"Thửa 1; Thửa 2, tờ 5"');
  });
  it("nguồn vẽ trên ảnh luôn ghi không phải kết quả đo", () => expect(chuNguon("ve")).toMatch(/không phải kết quả đo đạc/));
});

describe("tệp xuất", () => {
  const co = coChuGoiY(b), ghi = async (k: DangTep) => { const u = await HAM.doThua(k, b, ds, co), r = process.env.RA_TDT; if (r) mkdirSync(r, { recursive: true }), writeFileSync(`${r}/thua.${k}`, u); return u; };
  it("Excel: tọa độ, công thức, ghi chú nguồn", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await ghi("xlsx")) as never);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Tọa độ thửa", "Danh sách mốc", "Tổng hợp"]);
    for (const w of wb.worksheets) expect(String(w.getCell("A3").value)).toMatch(/không phải kết quả đo đạc/);
    expect(wb.getWorksheet("Danh sách mốc")!.rowCount).toBe(5 + b.moc.length);
  });
  it.each(["dgn", "dxf", "dwg", "kml", "kmz"] as const)("%s: mở lại đủ thửa, đủ mốc, đúng tọa độ, có ghi chú nguồn", async (k) => {
    const r = await nhapTep(`thua.${k}`, await ghi(k)), dt = (r as unknown as { kq: { doiTuong?: DoiTuong[]; lop?: { doiTuong: DoiTuong[] }[] } }).kq;
    const tat = dt.doiTuong ?? dt.lop!.flatMap((l) => l.doiTuong), f = k.startsWith("km") ? hamDoi(WGS84, he) : (p: ToaDo) => p;
    const dinh = tat.filter((d) => d.loai !== "chu").flatMap((d) => [d.toaDo, ...(d.lo ?? []), ...(d.phanThem ?? []).map((p) => p.toaDo)].flat().map(f));
    for (const m of b.moc) expect(Math.min(...dinh.map((p) => Math.hypot(p[0] - m.p[0], p[1] - m.p[1])))).toBeLessThan(0.002);
    expect(JSON.stringify(tat)).toMatch(/không phải kết quả đo đạc/);
  });
  it("KML chỉ có liên kết mạng: báo cách xuất lại", () => expect(() => docKml('<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><NetworkLink><Link><href>https://x/</href></Link></NetworkLink></Document></kml>')).toThrow(/liên kết mạng/));
});
