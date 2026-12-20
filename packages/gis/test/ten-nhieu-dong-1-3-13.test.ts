/**
 * 1.3.13 (B4) — tên tổ chức viết thành nhiều dòng trên bản đồ không bị hiểu thành hai chủ sử dụng; hai họ tên riêng xếp chồng
 * (vợ chồng, đồng sử dụng) vẫn giữ là hai người. Bản vẽ tổng hợp, tên giả.
 */
import { describe, expect, test } from "vitest";
import { docDgn, dungThua, nhanDangNutThuocTinh, laTenToChuc, CAU_HINH_CU, CAU_HINH_MAC_DINH } from "../src/index.js";
import { ptChu, ptDuong, ptNutChu, vietDgnV8 } from "./viet-dgn-v8.js";

const X0 = 500000, Y0 = 2350000;
const d = (x: number, y: number): [number, number] => [X0 + x, Y0 + y];
/** 3 thửa 10 × 10 m liền nhau, số thửa lớp 4 tại góc dưới trái. */
const luoi = () => [
  ptDuong(6, [d(0, 0), d(30, 0), d(30, 10), d(0, 10), d(0, 0)], { lop: 10 }),
  ptDuong(3, [d(10, 0), d(10, 10)], { lop: 10 }),
  ptDuong(3, [d(20, 0), d(20, 10)], { lop: 10 }),
  ...[0, 1, 2].map((i) => ptChu(String(i + 1), X0 + i * 10 + 1, Y0 + 1, { lop: 4, unicode: true })),
];
const ten = (s: string, x: number, y: number, caoM = 1) => ptChu(s, X0 + x, Y0 + y, { lop: 6, unicode: true, caoM });

describe("Tên chủ sử dụng nhiều dòng (B4)", () => {
  test("nhận biết tên tổ chức", () => {
    expect(laTenToChuc("Công ty TNHH Thử")).toBe(true);
    expect(laTenToChuc("UBND xã Mẫu")).toBe(true);
    expect(laTenToChuc("Hợp tác xã Thử")).toBe(true);
    expect(laTenToChuc("Lò Văn Thử")).toBe(false);
    expect(laTenToChuc("Trường")).toBe(true);
  });

  test("nhãn rời: tên tổ chức hai dòng ghép thành một chủ; hai họ tên xếp chồng vẫn là hai người; dòng xa không ghép", () => {
    const ban = docDgn(vietDgnV8([[
      ...luoi(),
      // thửa 1: tổ chức hai dòng (cỡ chữ 1 m, dòng sau thấp hơn 1,3 m)
      ten("Công ty TNHH", 1, 7), ten("Xây dựng Thử", 1, 5.7),
      // thửa 2: vợ chồng xếp chồng
      ten("Lò Văn Giả", 11, 7), ten("Lò Thị Thử", 11, 5.7),
      // thửa 3: tên tổ chức, dòng thứ hai cách 4 m (không phải dòng tiếp)
      ten("Hợp tác xã Mẫu", 21, 8), ten("Quàng Văn Thử", 21, 4),
    ]]));
    const ch = { ...CAU_HINH_CU, chuSuDung: [6] };
    const t = (so: string) => dungThua(ban, ch).thua.find((x) => x.soThua === so)!;
    expect(t("1").chuSuDung?.toLowerCase()).toBe("công ty tnhh xây dựng thử");
    expect(t("1").co).not.toContain("NHIEU_CHU");
    expect(t("1").dongSuDung).toBeUndefined();
    expect(t("2").co).toContain("NHIEU_CHU");
    expect([t("2").chuSuDung, t("2").dongSuDung].sort()).toEqual(["Lò Thị Thử", "Lò Văn Giả"]);
    expect(t("3").co).toContain("NHIEU_CHU");
  });

  test("chữ không ghi chiều cao: giữ như cũ (không ghép)", () => {
    const ban = docDgn(vietDgnV8([[...luoi(), ptChu("Công ty TNHH", X0 + 1, Y0 + 7, { lop: 6, unicode: true }), ptChu("Xây dựng Thử", X0 + 1, Y0 + 5.7, { lop: 6, unicode: true })]]));
    expect(dungThua(ban, { ...CAU_HINH_CU, chuSuDung: [6] }).thua.find((x) => x.soThua === "1")!.co).toContain("NHIEU_CHU");
  });

  test("nút thuộc tính: dòng chủ thứ hai là phần tiếp của tên tổ chức → ghép; họ tên người thứ hai vẫn là đồng sử dụng", () => {
    const nut = (dong: string[], x: number, y: number) => [ptNutChu({ lop: 12 }), ...dong.map((c, k) => ptChu(c, X0 + x, Y0 + y - k * 0.8, { lop: 12, thanhPhan: true, unicode: true }))];
    const khung = [
      ptDuong(6, [d(0, 0), d(30, 0), d(30, 20), d(0, 20), d(0, 0)], { lop: 10 }),
      ptDuong(3, [d(0, 10), d(30, 10)], { lop: 10 }),
      ptDuong(3, [d(10, 0), d(10, 20)], { lop: 10 }),
      ptDuong(3, [d(20, 0), d(20, 20)], { lop: 10 }),
    ];
    const o = (i: number) => ({ x: (i % 3) * 10 + 3, y: Math.floor(i / 3) * 10 + 8 });
    const chu: Uint8Array[] = [];
    for (let i = 0; i < 6; i++) {
      const [c1, c2] = i === 0 ? ["Công ty CP Thử", "Nông nghiệp Mẫu"] : [`Đinh Văn Giả ${"ABCDEF"[i]}`, `Trần Thị Thử ${"ABCDEF"[i]}`];
      chu.push(...nut(["137", String(i + 1), "ODT+CLN", c1, c2, "Tiểu khu Mẫu"], o(i).x, o(i).y));
    }
    const ban = docDgn(vietDgnV8([[...khung, ...chu]]));
    const n = nhanDangNutThuocTinh(ban)!;
    expect(n.dong).toMatchObject({ chuSuDung: 3, chuSuDung2: 4 });
    const ds = dungThua(ban, { ...CAU_HINH_MAC_DINH, nutThuocTinh: n }).thua;
    const t1 = ds.find((x) => x.soThua === "1")!;
    expect(t1.chuSuDung?.toLowerCase()).toBe("công ty cp thử nông nghiệp mẫu");
    expect(t1.dongSuDung).toBeUndefined();
    const t2 = ds.find((x) => x.soThua === "2")!;
    expect(t2.chuSuDung).toBe("Đinh Văn Giả B");
    expect(t2.dongSuDung).toBe("Trần Thị Thử B");
  });
});
