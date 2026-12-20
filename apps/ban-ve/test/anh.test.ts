import { describe, expect, it } from "vitest";
import { apDung, bangTuOcr, docWorldFile, nanAnh, nghichDao, worldFile, type Affine, type DiemKhongChe } from "../src/loi/nhap/anh";
import { docDiemTuBang, goiYCot } from "../src/loi/nhap/bang";

// Ảnh quét giả định: 0,5 m/pixel, xoay 2°, gốc trên-trái (432000; 2356500), trục hàng hướng xuống.
const g = (2 * Math.PI) / 180, s = 0.5;
const that: Affine = [s * Math.cos(g), s * Math.sin(g), 432000, s * Math.sin(g), -s * Math.cos(g), 2356500];
const diem = (id: string, c: number, r: number, nhieu: [number, number] = [0, 0]): DiemKhongChe => {
  const [E, N] = apDung(that, [c, r]);
  return { id, anh: [c, r], thuc: [E + nhieu[0], N + nhieu[1]] };
};

describe("nắn ảnh theo điểm khống chế", () => {
  it("Helmert 2 điểm: khôi phục đúng phép đồng dạng", () => {
    const kq = nanAnh([diem("A", 100, 100), diem("B", 900, 700)], "helmert");
    const p = apDung(kq.affine, [500, 300]);
    const q = apDung(that, [500, 300]);
    expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(1e-6);
    expect(kq.bacTuDo).toBe(0);
  });
  it("affine 4 điểm có nhiễu: số dư và RMSE đúng thứ tự độ lớn", () => {
    const ds = [diem("A", 0, 0, [0.02, 0]), diem("B", 1000, 0, [0, -0.02]), diem("C", 1000, 800, [-0.02, 0]), diem("D", 0, 800, [0, 0.02])];
    const kq = nanAnh(ds, "affine");
    expect(kq.bacTuDo).toBe(2);
    expect(kq.rmse).toBeGreaterThan(0);
    expect(kq.rmse).toBeLessThan(0.03);
    const inv = nghichDao(kq.affine);
    const [c, r] = inv(apDung(kq.affine, [321.5, 654.25]));
    expect(c).toBeCloseTo(321.5, 6);
    expect(r).toBeCloseTo(654.25, 6);
  });
  it("thiếu điểm / thẳng hàng → báo lỗi, không đoán", () => {
    expect(() => nanAnh([diem("A", 0, 0), diem("B", 10, 10)], "affine")).toThrow(/ít nhất 3/);
    expect(() => nanAnh([diem("A", 0, 0), diem("B", 10, 10), diem("C", 20, 20)], "affine")).toThrow(/thẳng hàng/);
  });
  it("world file khứ hồi", () => {
    const a = docWorldFile(worldFile(that))!;
    a.forEach((v, i) => expect(v).toBeCloseTo(that[i]!, 8));
  });
});

describe("tách bảng tọa độ từ văn bản OCR", () => {
  it("nhận dòng có hai số tọa độ, sửa O→0, bỏ dòng tiêu đề", () => {
    const vb = "BẢNG TỌA ĐỘ ĐỈNH THỬA\nSố hiệu  X (m)  Y (m)\n1 2356200.50 432100.12\n2 2356210,75 432I80,25\n3 2.356.29O,125 432.170,500\nGhi chú: hệ VN-2000";
    const { bang, soDongBoQua } = bangTuOcr(vb);
    expect(bang.slice(1)).toEqual([
      ["1", "2356200.50", "432100.12"],
      ["2", "2356210,75", "432180,25"],
      ["3", "2.356.290,125", "432.170,500"],
    ]);
    expect(soDongBoQua).toBe(3);
    const kq = docDiemTuBang(bang, goiYCot(bang));
    expect(kq.diem[2]!.toaDo).toEqual([432170.5, 2356290.125]);
  });
});
