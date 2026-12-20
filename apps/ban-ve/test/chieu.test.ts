import { describe, expect, it } from "vitest";
import { fromLonLat } from "ol/proj";
import { chieuPhang, lamPhang } from "../src/nen/chieu";
import { sangWgs84 } from "../src/loi/he-toa-do";
import type { DoiTuong } from "../src/loi/kieu";

const he = { loai: "VN2000" as const, kinhTuyenTruc: 104, mui: 3 as const };

describe("làm phẳng + chiếu hình để vẽ", () => {
  const ds: DoiTuong[] = [
    { id: "a", loai: "diem", toaDo: [[2356000, 432000]], thuocTinh: {} },
    { id: "b", loai: "duong", toaDo: [[2356000, 432000], [2356100, 432050]], thuocTinh: {} },
    { id: "c", loai: "vung", toaDo: [[0, 0], [0, 10], [10, 10], [10, 0]].map(([x, y]) => [2356000 + x!, 432000 + y!] as [number, number]), lo: [[[2356002, 432002], [2356002, 432004], [2356004, 432004]]], thuocTinh: {} },
  ];
  it("bố cục vành, khép kín vành vùng, không đổi tọa độ gốc", () => {
    const h = lamPhang(ds);
    expect([...h.vanhDau]).toEqual([0, 1, 2, 4]);
    // điểm 1 đỉnh, đường 2 đỉnh, vùng: ngoài 4+1, lỗ 3+1 đỉnh
    expect([...h.ketThuc]).toEqual([2, 6, 16, 24]);
    expect([h.toaDo[14], h.toaDo[15]]).toEqual([2356000, 432000]);
    expect(ds[2]!.toaDo.length).toBe(4);
  });
  it("chiếu tại chỗ khớp sangWgs84 + fromLonLat", () => {
    const h = chieuPhang(he, lamPhang(ds));
    const m = fromLonLat(sangWgs84(he)([2356100, 432050]));
    expect(h.toaDo[4]).toBeCloseTo(m[0]!, 6);
    expect(h.toaDo[5]).toBeCloseTo(m[1]!, 6);
  });
});
