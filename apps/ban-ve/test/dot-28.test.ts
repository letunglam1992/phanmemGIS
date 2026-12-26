/** Đợt 28: chọn nhanh hệ tọa độ, hệ làm việc lấy theo dữ liệu đã khai. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { hamDoi, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import { dsHeNhanh, HE_SON_LA, heChungCuaLop, nhanHeTuLop, thuHe } from "../src/loi/he-nhanh";
import type { LopDuLieu, ToaDo } from "../src/loi/kieu";

const H105: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 105, mui: 3 };
const lop = (he: HeToaDo | null, tenTep = "a.dxf") => ({ id: Math.random() + "", ten: "l", he, tenTep, doiTuong: [] }) as unknown as LopDuLieu;
const ranh = (JSON.parse(readFileSync("public/du-lieu/ranh-75-xa-phuong-son-la.geojson", "utf8")) as { features: { properties: { ten: string }; geometry: { type: string; coordinates: never } }[] }).features.map((f) => ({
  ten: f.properties.ten, vung: (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as ToaDo[][][],
}));

describe("hệ làm việc lấy theo dữ liệu", () => {
  it("chỉ lấy khi dự án chưa có hệ và các lớp riêng cùng một hệ phẳng", () => {
    expect(nhanHeTuLop({ lop: [lop(HE_SON_LA)], heLamViec: null }).heLamViec).toEqual(HE_SON_LA);
    expect(nhanHeTuLop({ lop: [lop(HE_SON_LA)], heLamViec: H105 }).heLamViec).toEqual(H105);
    expect(heChungCuaLop([lop(HE_SON_LA), lop(H105)])).toBeNull();
    expect(heChungCuaLop([lop(WGS84), lop(null), lop(H105)])).toEqual(H105);
    expect(heChungCuaLop([lop(HE_SON_LA, "rung-xa:1:ht")])).toBeNull();
    expect(heChungCuaLop([lop(null), lop(WGS84)])).toBeNull();
  });
  it("danh sách nhanh không trùng, hệ ưu tiên đứng đầu", () => {
    expect(dsHeNhanh([null, H105, H105], [HE_SON_LA, H105])).toEqual([H105, HE_SON_LA]);
    expect(dsHeNhanh([], [])).toEqual([HE_SON_LA]);
  });
  it("thử hệ: đúng kinh tuyến trục rơi đúng xã, sai thì ra xã khác hoặc ngoài tỉnh, sai loại thì không khớp", () => {
    const d = hamDoi(WGS84, HE_SON_LA)([104.6441, 21.2377]) as ToaDo;
    expect(thuHe(HE_SON_LA, d, ranh)).toEqual({ hop: true, xa: "Xã Phù Yên" });
    const sai = thuHe(H105, d, ranh);
    expect(sai.hop && sai.xa).not.toBe("Xã Phù Yên");
    expect(thuHe(WGS84, d, ranh)).toEqual({ hop: false });
    expect(thuHe(WGS84, [104.6441, 21.2377], ranh)).toEqual({ hop: true, xa: "Xã Phù Yên" });
  });
});
