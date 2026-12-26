/** Đợt 27: menu chuột phải trên bản đồ — chép tọa độ. */
import { describe, expect, it } from "vitest";
import { hamDoi, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import { chuViKinh, chuXY } from "../src/giao-dien/MenuBanDo";
import { docDiemTuBang, goiYCot, tachVanBan } from "../src/loi/nhap/bang";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 } as HeToaDo;
describe("chép tọa độ từ bản đồ", () => {
  it("X là Bắc, Y là Đông, cách nhau bằng Tab", () => {
    const ll = hamDoi(HE, WGS84)([500123.456, 2345678.912]) as [number, number];
    const [x, y] = chuXY(ll, HE)!.split("\t").map(Number);
    expect(x).toBeCloseTo(2345678.912, 2);
    expect(y).toBeCloseTo(500123.456, 2);
  });
  it("chưa chọn hệ hoặc hệ kinh, vĩ độ thì không có X, Y", () => {
    expect(chuXY([104, 21], null)).toBeNull();
    expect(chuXY([104, 21], WGS84)).toBeNull();
  });
  it("chuỗi vĩ độ, kinh độ đọc lại được ở Kiểm tra vị trí", () => {
    const { bang } = tachVanBan(chuViKinh([103.9123456, 21.3234567]));
    const kq = docDiemTuBang(bang, { ...goiYCot(bang)!, thuTu: "VI_KINH" });
    expect(kq.diem).toHaveLength(1);
    expect(kq.diem[0]!.toaDo[0]).toBeCloseTo(103.9123456, 7);
    expect(kq.diem[0]!.toaDo[1]).toBeCloseTo(21.3234567, 7);
  });
});
