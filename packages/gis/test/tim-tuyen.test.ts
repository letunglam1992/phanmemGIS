import { describe, expect, it } from "vitest";
import { ranhTuTimTuyen } from "../src/ranh.js";

describe("BĐ-9: ranh từ tim tuyến + bề rộng", () => {
  it("tuyến thẳng: DT = chiều dài × (trái + phải), lệch đúng bên", () => {
    const k = ranhTuTimTuyen([{ x: 0, y: 0 }, { x: 100, y: 0 }], 6, 4);
    expect(k.loi).toBeNull();
    expect(k.chieuDai).toBeCloseTo(100, 9);
    expect(k.vung).toHaveLength(1);
    expect(k.vung[0]!.dienTich).toBeCloseTo(1000, 6);
    const ys = k.vung[0]!.vong[0]!.map((d) => d.y);
    expect(Math.max(...ys)).toBeCloseTo(6, 9); // trái theo chiều đi (Đông) là phía Bắc
    expect(Math.min(...ys)).toBeCloseTo(-4, 9);
    const xs = k.vung[0]!.vong[0]!.map((d) => d.x);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, 100]); // hai đầu cắt vuông, không kéo dài
  });
  it("chỉ một bên", () => {
    const k = ranhTuTimTuyen([{ x: 0, y: 0 }, { x: 0, y: 50 }], 0, 10);
    expect(k.vung[0]!.dienTich).toBeCloseTo(500, 6);
    expect(Math.max(...k.vung[0]!.vong[0]!.map((d) => d.x))).toBeCloseTo(10, 9); // đi lên phía Bắc, bên phải là phía Đông
  });
  it("góc ngoặt 90°: bo tròn ngoài = DT hai đoạn + 1/4 hình tròn; vát nhọn = + hình vuông", () => {
    const tim = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]; // rẽ trái: ngoài là bên phải
    const tron = ranhTuTimTuyen(tim, 0, 10, "TRON").vung[0]!.dienTich;
    const vat = ranhTuTimTuyen(tim, 0, 10, "VAT").vung[0]!.dienTich;
    expect(tron).toBeCloseTo(2000 + (Math.PI * 100) / 4, 0);
    expect(vat).toBeCloseTo(2100, 6);
    // phía trong góc: hai dải chồng nhau không tính hai lần
    expect(ranhTuTimTuyen(tim, 10, 0).vung[0]!.dienTich).toBeCloseTo(2000 - 100, 6);
  });
  it("báo lỗi dữ liệu", () => {
    expect(ranhTuTimTuyen([{ x: 0, y: 0 }], 5, 5).loi).toMatch(/ít nhất 2 điểm/);
    expect(ranhTuTimTuyen([{ x: 0, y: 0 }, { x: 1, y: 0 }], 0, 0).loi).toMatch(/ít nhất một bên/);
    expect(ranhTuTimTuyen([{ x: 0, y: 0 }, { x: 1, y: 0 }], -1, 2).loi).toMatch(/không âm/);
  });
});
