import { describe, expect, it } from "vitest";
import { caoHopLe, thaVach } from "../src/giao-dien/cao-bang";

describe("Chiều cao bảng dưới", () => {
  it("kéo sát đáy thì thu, kéo quá cao thì dừng ở 70% cửa sổ", () => {
    expect(thaVach(60, 1000)).toBeNull();
    expect(thaVach(-20, 1000)).toBeNull();
    expect(thaVach(350.4, 1000)).toBe(350);
    expect(thaVach(990, 1000)).toBe(700);
  });
  it("chiều cao nhớ từ màn hình lớn được thu theo cửa sổ nhỏ; giá trị hỏng thì bỏ", () => {
    expect(caoHopLe(900, 768)).toBe(538);
    expect(caoHopLe(Number("abc"), 768)).toBeNull();
    expect(caoHopLe(0, 768)).toBeNull();
  });
});
