import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { docCauHinhWayback, lopMetadata, mocCoThayDoi, oTaiDiem, thongTinChup, type MocWayback } from "../src/loi/nen/wayback";

const cauHinh = {
  "10": { itemTitle: "World Imagery (Wayback 2014-02-20)", itemURL: "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/10/{level}/{row}/{col}", metadataLayerUrl: "https://m/2014" },
  "500": { itemTitle: "World Imagery (Wayback 2020-05-01)", itemURL: "https://w/tile/500/{level}/{row}/{col}", metadataLayerUrl: "https://m/2020" },
  "700": { itemTitle: "World Imagery (Wayback 2022-01-01)", itemURL: "https://w/tile/700/{level}/{row}/{col}", metadataLayerUrl: "https://m/2022" },
  "900": { itemTitle: "World Imagery (Wayback 2024-03-03)", itemURL: "https://w/tile/900/{level}/{row}/{col}", metadataLayerUrl: "https://m/2024" },
  "x": { itemTitle: "không ngày" },
};

describe("Esri Wayback", () => {
  it("đọc cấu hình, mới nhất trước, đổi mẫu URL", () => {
    const ds = docCauHinhWayback(cauHinh);
    expect(ds.map((m) => m.so)).toEqual([900, 700, 500, 10]);
    expect(ds[3]!.url).toMatch(/tile\/10\/\{z\}\/\{y\}\/\{x\}$/);
    expect(() => docCauHinhWayback({})).toThrow();
  });
  it("ô tại điểm (Sơn La, z 17) và lớp metadata", () => {
    expect(oTaiDiem(103.9, 21.3, 0)).toEqual({ x: 0, y: 0 });
    const o = oTaiDiem(103.9, 21.3, 17);
    expect(o.x).toBe(Math.floor(((103.9 + 180) / 360) * 2 ** 17));
    expect(lopMetadata(23)).toBe(0);
    expect(lopMetadata(17)).toBe(6);
    expect(lopMetadata(5)).toBe(13);
  });
  it("lùi theo tilemap.select: chỉ giữ mốc có thay đổi", async () => {
    const ds = docCauHinhWayback(cauHinh);
    const goi: string[] = [];
    // ô đổi ở 700 (900 trùng 700) và ở 10 (500 trùng 10); trước 10 hết ảnh
    const tl: Record<number, { data: number[]; select?: number[] }> = { 900: { data: [1], select: [700] }, 500: { data: [1], select: [10] } };
    const kq = await mocCoThayDoi(ds, 103.9, 21.3, 17, async (u) => (goi.push(u), tl[Number(u.split("/tilemap/")[1]!.split("/")[0])] ?? { data: [0] }));
    expect(kq.map((m) => m.so)).toEqual([700, 10]);
    expect(goi).toHaveLength(2);
  });
  it("thông tin ngày chụp", async () => {
    const m = docCauHinhWayback(cauHinh)[0] as MocWayback;
    let url = "";
    const t = await thongTinChup(m, 103.9, 21.3, 17, async (u) => ((url = u), { features: [{ attributes: { SRC_DATE2: Date.UTC(2023, 10, 5), NICE_DESC: "Maxar", SAMP_RES: 0.5, SRC_ACC: 5 } }] }));
    expect(url).toMatch(/^https:\/\/m\/2024\/6\/query\?/);
    expect(t).toEqual({ ngayChup: "2023-11-05", nguon: "Maxar", doPhanGiai: 0.5, doChinhXac: 5 });
  });
  const that = "/tmp/claude-0/s/311936888404/wayback.json";
  it.skipIf(!existsSync(that))("cấu hình thật (tải ngày 20/12/2026)", () => {
    const ds = docCauHinhWayback(JSON.parse(readFileSync(that, "utf8")));
    expect(ds.length).toBeGreaterThan(150);
    expect(ds[0]!.ngay >= "2026-01-01").toBe(true);
    expect(ds.every((m) => m.url.includes("{z}/{y}/{x}"))).toBe(true);
  });
});
