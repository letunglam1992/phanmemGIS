/**
 * 1.3.14 — kiểm thử chống chậm lại: bản vẽ tổng hợp 50 × 50 = 2.500 thửa (không phải dữ liệu thật). Đọc tệp, dò lớp, dựng thửa
 * phải xong trong ngưỡng rộng (máy CI chậm hơn máy phát triển vài lần) — bắt các thay đổi làm thuật toán chậm đi hàng chục lần
 * (vd. quay lại duyệt mọi nhãn cho mọi thửa, lưới nối đầu mút theo ô 1 m).
 */
import { expect, test } from "vitest";
import { docDgn, dungThua, goiYCauHinh, noiDauMut } from "../src/index.js";
import { VietDgn } from "./viet-dgn.js";

function banDoLon(n: number) {
  const v = new VietDgn(1000, 1, [0, 0]);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = 500000 + i * 20, y = 1350000 + j * 20;
      v.duongGap({ lop: 10 }, [[x, y], [x + 20, y], [x + 20, y + 20], [x, y + 20], [x, y]], 6)
        .chu({ lop: 4 }, [x + 5, y + 8], String(i * n + j + 1))
        .chu({ lop: 13 }, [x + 12, y + 12], "ONT");
    }
  return v.xuat();
}

test("bản vẽ 2.500 thửa: đọc + dò lớp + dựng thửa trong ngưỡng", { timeout: 120_000 }, () => {
  const t0 = performance.now();
  const ban = docDgn(banDoLon(50));
  const g = goiYCauHinh(ban);
  const kq = dungThua(ban, g.cauHinh);
  const ms = performance.now() - t0;
  expect(kq.thua.length).toBe(2500);
  expect(kq.thua.filter((t) => t.soThua).length).toBe(2500);
  // máy phát triển ~2–3 s; ngưỡng rộng cho CI Windows
  expect(ms, `mất ${Math.round(ms)} ms`).toBeLessThan(40_000);
});

test("nối đầu mút: đoạn chéo dài không làm lưới phình (10.000 đoạn chéo 60 m)", () => {
  const ds = Array.from({ length: 10_000 }, (_, i) => [{ x: 500000 + (i % 100) * 50, y: 1350000 + Math.floor(i / 100) * 50 }, { x: 500060 + (i % 100) * 50, y: 1350060 + Math.floor(i / 100) * 50 }]);
  const t0 = performance.now();
  noiDauMut(ds, 0.05);
  const ms = performance.now() - t0;
  expect(ms, `mất ${Math.round(ms)} ms`).toBeLessThan(3_000);
});
