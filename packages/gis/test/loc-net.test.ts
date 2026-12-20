/** BĐ-11: lọc màu / kiểu nét trong lớp ranh thửa (bản đồ dồn nhiều loại đường vào một lớp). Dữ liệu tổng hợp. */
import { describe, expect, test } from "vitest";
import { CAU_HINH_MAC_DINH, docDgn, dungThua, hopLocNet } from "../src/index.js";
import { ptDuong, vietDgnV8 } from "./viet-dgn-v8.js";

const X0 = 500000, Y0 = 2350000;
const d = (x: number, y: number): [number, number] => [X0 + x, Y0 + y];

describe("BĐ-11 — lọc màu, kiểu nét", () => {
  test("hopLocNet: không điều kiện = thỏa; theo màu; theo kiểu nét", () => {
    expect(hopLocNet(null, { mau: 3, kieuNet: 0 })).toBe(true);
    expect(hopLocNet({ mau: [3] }, { mau: 3, kieuNet: 2 })).toBe(true);
    expect(hopLocNet({ mau: [3] }, { mau: 4, kieuNet: 0 })).toBe(false);
    expect(hopLocNet({ mau: [], kieuNet: [2] }, { mau: 9, kieuNet: 2 })).toBe(true);
    expect(hopLocNet({ kieuNet: [2] }, { mau: 9, kieuNet: 0 })).toBe(false);
  });
  test("đường màu khác cùng lớp (vd. đường giao thông vẽ chung lớp ranh) bị loại khi lọc màu", () => {
    const ban = docDgn(
      vietDgnV8([[
        ptDuong(6, [d(0, 0), d(20, 0), d(20, 10), d(0, 10), d(0, 0)], { lop: 10, mau: 3 }),
        ptDuong(3, [d(10, 0), d(10, 10)], { lop: 10, mau: 3 }),
        // đường màu 5 chia đôi thửa bên phải — không phải ranh thửa
        ptDuong(3, [d(10, 5), d(20, 5)], { lop: 10, mau: 5 }),
      ]]),
    );
    const ch = { ...CAU_HINH_MAC_DINH, ranhThua: [10], nhanThua: [], soThua: [], soTo: [], chuSuDung: [], ranhGpmb: [], dienTichToiThieu: 1 };
    expect(dungThua(ban, ch).thua.map((t) => Math.round(t.dienTichHinhHoc)).sort((a, b) => a - b)).toEqual([50, 50, 100]);
    expect(dungThua(ban, { ...ch, locRanhThua: { mau: [3] } }).thua.map((t) => Math.round(t.dienTichHinhHoc)).sort((a, b) => a - b)).toEqual([100, 100]);
  });
});
