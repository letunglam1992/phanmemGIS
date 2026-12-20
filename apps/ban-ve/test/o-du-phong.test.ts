import { describe, expect, it } from "vitest";
import { laOTrongEsri, oCha, urlKhongOTrong, urlO } from "../src/loi/nen/o-du-phong";

describe("ô ảnh nền dự phòng", () => {
  it("ô cha và phần cắt", () => {
    expect(oCha(18, 205001, 114003, 0)).toEqual({ z: 18, x: 205001, y: 114003, u: 0, v: 0, canh: 1 });
    expect(oCha(18, 205001, 114003, 1)).toEqual({ z: 17, x: 102500, y: 57001, u: 0.5, v: 0.5, canh: 0.5 });
    expect(oCha(18, 205001, 114003, 2)).toEqual({ z: 16, x: 51250, y: 28500, u: 0.25, v: 0.75, canh: 0.25 });
    expect(oCha(1, 0, 0, 2)).toBeNull();
  });
  it("URL", () => {
    const m = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
    expect(urlKhongOTrong(urlO(m, 17, 3, 5))).toBe("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/17/5/3?blankTile=false");
    expect(urlKhongOTrong("https://tile.openstreetmap.org/1/2/3.png")).toBe("https://tile.openstreetmap.org/1/2/3.png");
  });
  it("nhận diện ô xám Esri", () => {
    const xam = new Uint8ClampedArray(64 * 64 * 4).map((_, i) => (i % 4 === 3 ? 255 : 204));
    for (let i = 0; i < 300; i++) xam.set([255, 255, 255, 255], (i * 13) * 4); // vài nét chữ trắng
    expect(laOTrongEsri(xam)).toBe(true);
    const anh = new Uint8ClampedArray(64 * 64 * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 37) % 200));
    expect(laOTrongEsri(anh)).toBe(false);
  });
});
