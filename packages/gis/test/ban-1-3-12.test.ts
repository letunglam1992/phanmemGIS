/**
 * 1.3.12 — BĐ-24 (màu nét ranh theo PL 22), BĐ-25 (gợi ý chia tờ tổng tuyến), BĐ-9 (bề rộng tim tuyến theo đoạn lý trình).
 * Bản vẽ tổng hợp, số liệu giả.
 */
import { describe, expect, test } from "vitest";
import { docDgn, dungThua, goiYChiaTo, laMauDo, ranhTuTimTuyen, ranhTuTimTuyenTheoDoan, thongKeMauRanh, CAU_HINH_MAC_DINH } from "../src/index.js";
import { datMau, ptBangMau, ptChu, ptDuong, vietDgnV8 } from "./viet-dgn-v8.js";

const X0 = 500000, Y0 = 2350000;
const d = (x: number, y: number): [number, number] => [X0 + x, Y0 + y];

describe("BĐ-24: nét ranh màu đỏ (điểm d mục 3 PL 22, k4 Đ17 TT 26/2024)", () => {
  // 2 thửa 10 × 10 m; cạnh phải thửa 2 vẽ màu chỉ số 3
  const ve = (mauPhai: number) => [
    ptDuong(3, [d(0, 0), d(20, 0)], { lop: 10 }),
    ptDuong(3, [d(0, 10), d(20, 10)], { lop: 10 }),
    ptDuong(3, [d(0, 0), d(0, 10)], { lop: 10 }),
    ptDuong(3, [d(10, 0), d(10, 10)], { lop: 10 }),
    datMau(ptDuong(3, [d(20, 0), d(20, 10)], { lop: 10 }), mauPhai),
    ptDuong(3, [d(30, 0), d(40, 0)], { lop: 61 }),
    ptChu("1", X0 + 5, Y0 + 5.6, { lop: 13 }), ptChu("100.0", X0 + 5, Y0 + 4.4, { lop: 13 }),
    ptChu("2", X0 + 15, Y0 + 5.6, { lop: 13 }), ptChu("100.0", X0 + 15, Y0 + 4.4, { lop: 13 }),
  ];

  test("không có bảng màu: chỉ số 3 (đỏ mặc định MicroStation) → cờ RANH_DO cho thửa có cạnh đỏ", () => {
    const ban = docDgn(vietDgnV8([ve(3)]));
    const t = dungThua(ban, CAU_HINH_MAC_DINH).thua;
    expect(t.find((x) => x.soThua === "2")!.co).toContain("RANH_DO");
    expect(t.find((x) => x.soThua === "1")!.co).not.toContain("RANH_DO");
    expect(thongKeMauRanh(ban, CAU_HINH_MAC_DINH)).toEqual([{ lop: 10, do: 1, khac: 4 }, { lop: 61, do: 0, khac: 1 }]);
  });

  test("có bảng màu: so đúng RGB 255, 0, 0 — chỉ số 3 không đỏ thì không gắn cờ", () => {
    const bang: [number, number, number][] = Array.from({ length: 256 }, () => [0, 0, 0]);
    bang[3] = [0, 0, 255];
    bang[7] = [255, 0, 0];
    expect(laMauDo({ bangMau: bang.map(([r, g, b]) => `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}`) }, 7)).toBe(true);
    const banXanh = docDgn(vietDgnV8([ve(3)], [[ptBangMau(bang)]]));
    expect(dungThua(banXanh, CAU_HINH_MAC_DINH).thua.some((x) => x.co.includes("RANH_DO"))).toBe(false);
    const banDo = docDgn(vietDgnV8([ve(7)], [[ptBangMau(bang)]]));
    expect(dungThua(banDo, CAU_HINH_MAC_DINH).thua.find((x) => x.soThua === "2")!.co).toContain("RANH_DO");
  });
});

describe("BĐ-25: gợi ý chia tờ bản đồ tổng tuyến", () => {
  const tam = (x: number) => ({ x: X0 + x, y: Y0 });
  test("3 tờ liền nhau dọc tuyến, mỗi tờ đánh số lại từ 1 → 3 đoạn đúng ranh giới, không lặp số trong đoạn", () => {
    const to = [[3, 1, 2, 5, 4], [2, 1, 3, 4, 6, 5], [1, 2, 4, 3]];
    const ds: { soThua: string | null; tamNhan: { x: number; y: number } }[] = [];
    let x = 0;
    for (const t of to) for (const so of t) ds.push({ soThua: String(so), tamNhan: tam((x += 10)) });
    ds.push({ soThua: null, tamNhan: tam(5) }); // thửa chưa có số: bỏ qua
    const kq = goiYChiaTo(ds);
    expect(kq.map((k) => k.thua.length)).toEqual([5, 6, 4]);
    expect(kq.map((k) => [k.soNho, k.soLon])).toEqual([[1, 5], [1, 6], [1, 4]]);
    expect(kq[1]!.thua.every((i) => i >= 5 && i <= 10)).toBe(true);
  });
  test("không có số lặp → một đoạn", () => {
    expect(goiYChiaTo([1, 2, 3].map((s, i) => ({ soThua: String(s), tamNhan: tam(i * 10) })))).toHaveLength(1);
  });
});

describe("BĐ-9: ranh từ tim tuyến, bề rộng theo đoạn lý trình", () => {
  test("tuyến thẳng 100 m: 0–50 m rộng 5 + 5, 50 m–cuối rộng 10 + 10 → 1.500 m², một vùng", () => {
    const r = ranhTuTimTuyenTheoDoan([{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ tuM: 0, denM: 50, traiM: 5, phaiM: 5 }, { tuM: 50, denM: null, traiM: 10, phaiM: 10 }]);
    expect(r.loi).toBeNull();
    expect(r.vung).toHaveLength(1);
    expect(r.vung[0]!.dienTich).toBeCloseTo(1500, 3);
  });
  test("đổi đoạn đúng góc ngoặt, cùng bề rộng → bằng dựng một bề rộng (bù góc)", () => {
    const tim = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }];
    const a = ranhTuTimTuyenTheoDoan(tim, [{ tuM: 0, denM: 50, traiM: 5, phaiM: 5 }, { tuM: 50, denM: null, traiM: 5, phaiM: 5 }]);
    expect(a.vung[0]!.dienTich).toBeCloseTo(ranhTuTimTuyen(tim, 5, 5).vung[0]!.dienTich, 2);
  });
  test("đoạn hở, đoạn cuối không đến hết tuyến, bề rộng âm → báo lỗi, không dựng", () => {
    const tim = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    expect(ranhTuTimTuyenTheoDoan(tim, [{ tuM: 0, denM: 40, traiM: 5, phaiM: 5 }, { tuM: 50, denM: null, traiM: 5, phaiM: 5 }]).loi).toMatch(/không liền nhau/);
    expect(ranhTuTimTuyenTheoDoan(tim, [{ tuM: 0, denM: 40, traiM: 5, phaiM: 5 }, { tuM: 40, denM: 80, traiM: 5, phaiM: 5 }]).loi).toMatch(/cuối tuyến/);
    expect(ranhTuTimTuyenTheoDoan(tim, [{ tuM: 0, denM: 40, traiM: -1, phaiM: 5 }, { tuM: 40, denM: null, traiM: 5, phaiM: 5 }]).loi).toMatch(/không âm/);
  });
});
