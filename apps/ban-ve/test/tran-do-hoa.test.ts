import { describe, expect, it } from "vitest";
import { chiaNhom, CHI_TIET_THO_NHAT, docNet, giamChiTiet } from "../src/giao-dien/tran-do-hoa";
import { khungAnh, rongAnhNen } from "../src/loi/xuat/anh-thua";

const ten = (n: number) => Array.from({ length: n }, (_, i) => `l${i}`);
describe("trần đồ họa", () => {
  it("ít lớp thì mỗi lớp một ảnh, nhiều lớp thì tối đa 3 nhóm, giữ đúng thứ tự và không sót lớp", () => {
    expect(chiaNhom(ten(3), new Set(ten(3)))).toEqual([["l0"], ["l1"], ["l2"]]);
    for (const n of [4, 10, 97]) {
      const g = chiaNhom(ten(n), new Set(ten(n)));
      expect(g.length).toBe(3);
      expect(g.flat()).toEqual(ten(n));
    }
    expect(chiaNhom(ten(5), new Set())).toEqual([]);
  });
  it("tắt một lớp chỉ đổi nhóm của lớp đó", () => {
    const ds = ten(12), a = chiaNhom(ds, new Set(ds)), b = chiaNhom(ds, new Set(ds.filter((x) => x !== "l5")));
    expect(a.filter((g, i) => g.join() !== b[i]!.join()).length).toBe(1);
  });
  it("3D: dưới trần giữ nguyên độ chi tiết, vượt trần thì thô dần tới mức chặn", () => {
    expect(giamChiTiet(1100, 1200, 2)).toBe(2);
    let m = 2;
    for (let i = 0; i < 20; i++) m = giamChiTiet(5000, 1200, m);
    expect(m).toBe(CHI_TIET_THO_NHAT);
  });
  it("2D: tổng ảnh sau khi giảm nét không vượt trần", () => {
    const MB = 2 ** 20;
    expect(docNet(500 * MB, 600 * MB)).toBe(1);
    for (const tong of [700, 1400, 3000, 4800]) { const n = docNet(tong * MB, 600 * MB); expect(tong * n * n).toBeLessThanOrEqual(600); }
  });
  it("ảnh thửa: thửa hẹp cao hay hẹp ngang đều ra khung 4:3, tối đa 4000 × 3000 điểm", () => {
    for (const [w, h] of [[5, 3000], [3000, 5], [40, 40]] as const) {
      const moc = [[0, 0], [w, 0], [w, h], [0, h]].map((p, i) => ({ ten: `${i}`, p }));
      const k = khungAnh({ moc, thua: [{ vanh: [{ dau: 1, canh: moc.map((_, tu) => ({ tu })) }] }] } as never);
      const W = rongAnhNen(k), H = (W * (k[3] - k[1])) / (k[2] - k[0]);
      expect(W).toBeLessThanOrEqual(4000);
      expect(H).toBeCloseTo(W * 0.75, 6);
    }
  });
});
