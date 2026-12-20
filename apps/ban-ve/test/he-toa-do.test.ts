import { describe, expect, it } from "vitest";
import { vn2000SangWgs84, wgs84SangVn2000 } from "@gpmb/gis";
import { docDoPhutGiay, docKinhTuyen, hamDoi, kiemTraBatThuong, kiemTraChuoiProj, tenHe, type HeToaDo } from "../src/loi/he-toa-do";

const vn: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const wgs: HeToaDo = { loai: "WGS84" };

describe("chuyển đổi VN-2000 ↔ WGS-84", () => {
  it("khớp bộ chuyển đổi đã kiểm thử của packages/gis (< 0,1 mm)", () => {
    const f = hamDoi(vn, wgs);
    for (const [e, n] of [[432050, 2356050], [520000, 2400000], [380000, 2300000]] as const) {
      const a = f([e, n]);
      const b = vn2000SangWgs84({ x: e, y: n });
      expect(Math.abs(a[0] - b.lon) * 1.04e5).toBeLessThan(1e-4);
      expect(Math.abs(a[1] - b.lat) * 1.11e5).toBeLessThan(1e-4);
      const c = wgs84SangVn2000(b);
      expect(Math.abs(c.x - e)).toBeLessThan(0.002);
    }
  });
  it("khứ hồi VN-2000 → WGS-84 → VN-2000 sai số ≤ 2 mm", () => {
    const di = hamDoi(vn, wgs), ve = hamDoi(wgs, vn);
    const p: [number, number] = [432100.125, 2356200.5];
    const q = ve(di(p));
    expect(Math.hypot(q[0] - p[0], q[1] - p[1])).toBeLessThan(0.002);
  });
  it("cùng hệ: giữ nguyên số liệu, không qua phép chiếu", () => {
    const f = hamDoi(vn, { ...vn });
    expect(f([432100.123456789, 2356200.987654321])).toEqual([432100.123456789, 2356200.987654321]);
  });
  it("hai kinh tuyến trục khác nhau cho kết quả khác nhau (không mặc định chung một KTT)", () => {
    const a = hamDoi(vn, wgs)([450000, 2350000]);
    const b = hamDoi({ loai: "VN2000", kinhTuyenTruc: 105, mui: 3 }, wgs)([450000, 2350000]);
    expect(Math.abs(a[0] - b[0])).toBeGreaterThan(0.9);
  });
  // Giá trị đối chiếu tính bằng PROJ 9 (pyproj, EPSG:4326 → EPSG:32648 và chuỗi +towgs84 QĐ 05/2007) ngày 20/12/2026.
  it("UTM 48N: khớp PROJ (105°E, 21°N → 500 000; 2 322 147,638)", () => {
    const [e, n] = hamDoi(wgs, { loai: "UTM", mui: 48 })([105, 21]);
    expect(e).toBeCloseTo(500000, 3);
    expect(n).toBeCloseTo(2322147.638, 3);
  });
  it("VN-2000 KTT 104° múi 3°: khớp PROJ (432 050; 2 356 050 → 103,3469725671°E; 21,2977066833°N)", () => {
    const [lon, lat] = hamDoi(vn, wgs)([432050, 2356050]);
    expect(lon).toBeCloseTo(103.3469725671, 9);
    expect(lat).toBeCloseTo(21.2977066833, 9);
  });
});

describe("đọc, kiểm tra tham số", () => {
  it("đọc kinh tuyến trục", () => {
    expect(docKinhTuyen("104")).toBe(104);
    expect(docKinhTuyen("105°45'")).toBeCloseTo(105.75, 9);
    expect(docKinhTuyen("105 30")).toBeCloseTo(105.5, 9);
    expect(docKinhTuyen("abc")).toBeNull();
  });
  it("đọc độ phút giây", () => {
    expect(docDoPhutGiay("21°18'30\"N")).toBeCloseTo(21.308333, 5);
    expect(docDoPhutGiay("104°30′15.5″ E")).toBeCloseTo(104.504306, 5);
    expect(docDoPhutGiay("21.5")).toBe(21.5);
  });
  it("phát hiện tọa độ bất thường (đảo X/Y, ngoài lãnh thổ)", () => {
    expect(kiemTraBatThuong([432100, 2356200], vn)).toEqual([]);
    expect(kiemTraBatThuong([2356200, 432100], vn).length).toBeGreaterThan(0);
    expect(kiemTraBatThuong([103.5, 21.3], wgs)).toEqual([]);
    expect(kiemTraBatThuong([21.3, 103.5], wgs).length).toBeGreaterThan(0);
  });
  it("kiểm tra chuỗi PROJ tự khai báo", () => {
    expect(kiemTraChuoiProj("+proj=utm +zone=48 +datum=WGS84")).toBeNull();
    expect(kiemTraChuoiProj("abc")).not.toBeNull();
    expect(tenHe(null)).toMatch(/Chưa khai báo/);
  });
});
