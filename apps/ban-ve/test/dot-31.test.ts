/** Đợt 31: vùng biến động trên ảnh Sentinel-2, bản đồ cho điện thoại. */
import { readFileSync } from "node:fs";
import { gunzipSync, strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { ghepMoc, khoanhVung, KHONG, matNa, type Luot, type Moc } from "../src/loi/bien-dong/khoanh";
import { KhongCo, lechMua, manhPhu, theoNgay, timCanh, xepTheoMua, type Khung } from "../src/loi/bien-dong/sentinel";
import { HE_DO_TINH } from "../src/loi/danh-muc";
import { hamDoi, WGS84 } from "../src/loi/he-toa-do";
import { taoLop, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { khopDaThuc, lapHtml, lapKmz, tinhDaThuc, type VaoDienThoai } from "../src/loi/xuat/dien-thoai";

describe("tìm cảnh Sentinel-2", () => {
  it("tính đúng mảnh 100 km ở Sơn La", () => {
    const [x, y] = hamDoi(WGS84, { loai: "UTM", mui: 48 })([103.9, 21.3]);
    expect(manhPhu([x, y, x + 10, y + 10], 48, 21.3)).toEqual([{ dai: "Q", o: "UJ" }]);
  });
  it("lấy bản xử lý sau cùng, chỉ trừ 1000 khi kho chưa trừ, bỏ cảnh thiếu mô tả", async () => {
    const ma = ["S2A_48QUJ_20231102_0_L2A", "S2A_48QUJ_20231102_1_L2A", "S2B_48QUJ_20231107_0_L2A", "S2B_48QUJ_20231117_0_L2A"];
    const tt: Record<string, object> = {
      [ma[1]!]: { "eo:cloud_cover": 5, "s2:processing_baseline": "05.09", "earthsearch:boa_offset_applied": true },
      [ma[2]!]: { "eo:cloud_cover": 1, "s2:processing_baseline": "05.09", "earthsearch:boa_offset_applied": false },
    };
    const lay = async (u: string) => {
      if (u.includes("list-type")) return `<x>${ma.map((m) => `<Prefix>sentinel-s2-l2a-cogs/48/Q/UJ/2023/11/${m}/</Prefix>`).join("")}</x>`;
      const p = tt[u.split("/").pop()!.replace(".json", "")];
      if (!p) throw new KhongCo("404");
      return JSON.stringify({ properties: p });
    };
    const [x, y] = hamDoi(WGS84, { loai: "UTM", mui: 48 })([103.9, 21.3]);
    const ds = await timCanh([x, y, x + 10, y + 10], 48, 21.3, 2023, [11], lay);
    expect(ds.map((c) => [c.ma, c.ngay, c.tru])).toEqual([[ma[2], "2023-11-07", 1000], [ma[1], "2023-11-02", 0]]);
    // mạng lỗi khi đọc mô tả: báo lỗi, không lặng lẽ bỏ cảnh
    await expect(timCanh([x, y, x + 10, y + 10], 48, 21.3, 2023, [11], async (u) => { if (u.endsWith(".json")) throw new TypeError("Failed to fetch"); return lay(u); })).rejects.toThrow(/Failed to fetch/);
  });
  it("năm sau ưu tiên ngày gần cùng mùa với năm trước", () => {
    const c = (ngay: string, may: number) => ({ goc: "", ma: ngay, ngay, may, tru: 0 });
    const ds = theoNgay([c("2024-12-30", 1), c("2024-11-05", 3), c("2024-11-08", 60)]);
    expect(ds[0]!.ngay).toBe("2024-12-30");
    expect(xepTheoMua(ds, ["2023-11-05"]).map((x) => x.ngay)).toEqual(["2024-11-05", "2024-12-30", "2024-11-08"]);
    expect(xepTheoMua(ds, [])).toEqual(ds);
    expect(lechMua(["2023-11-05"], ["2025-11-15"])).toBe(10);
  });
});

describe("khoanh vùng biến động", () => {
  const luot = (ds: [number, number, number][]): Luot => ({ do: Uint16Array.from(ds.map((x) => x[0])), can: Uint16Array.from(ds.map((x) => x[1])), scl: Uint16Array.from(ds.map((x) => x[2])) });
  it("ghép mốc: lấy ngày đứng giữa, bỏ mây, chỗ không có ngày nào để trống", () => {
    const m = ghepMoc([luot([[100, 300, 4], [100, 300, 9]]), luot([[100, 900, 4], [100, 900, 9]]), luot([[300, 300, 4], [1, 1, 0]])], 2);
    expect([m.ndvi[0], m.so[0]]).toEqual([5000, 3]);
    expect([m.ndvi[1], m.so[1]]).toEqual([KHONG, 0]);
  });
  const n = 12, k: Khung = [0, 0, n * 10, n * 10];
  const moc = (f: (c: number, h: number) => number): Moc => ({ ndvi: Int16Array.from({ length: n * n }, (_, i) => f(i % n, (i / n) | 0) * 10000), do: new Uint16Array(n * n), can: new Uint16Array(n * n), nuoc: new Uint8Array(n * n), so: new Uint8Array(n * n).fill(2) });
  const dt = (r: ToaDo[]) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length]![1] - r[(i + 1) % r.length]![0] * p[1], 0) / 2);
  it("vùng có lỗ: diện tích đúng số điểm ảnh × 100 m², lỗ tách riêng", () => {
    const trongLo = (c: number, h: number) => c >= 5 && c <= 7 && h >= 5 && h <= 7, mat = (c: number, h: number) => c >= 2 && c <= 10 && h >= 2 && h <= 10 && !trongLo(c, h);
    const r = khoanhVung(moc(() => 0.8), moc((c, h) => (mat(c, h) ? 0.2 : 0.8)), new Uint8Array(n * n).fill(1), k, 0.25, 1);
    expect(r.vung).toHaveLength(1);
    const v = r.vung[0]!;
    expect(v.loai).toBe("giam");
    expect(v.phan.lo).toHaveLength(1);
    expect(dt(v.phan.ngoai) - dt(v.phan.lo[0]!)).toBeCloseTo(v.soO * 100, 6);
    // lọc 3×3 chỉ gọt góc, không nới vùng
    expect(v.soO).toBeLessThanOrEqual(72);
    expect(v.soO).toBeGreaterThan(64);
  });
  it("chênh dưới ngưỡng hoặc nhỏ hơn diện tích tối thiểu thì không khoanh", () => {
    const b = moc((c, h) => (c < 4 && h < 4 ? 0.5 : 0.8)), t = new Uint8Array(n * n).fill(1);
    expect(khoanhVung(moc(() => 0.8), b, t, k, 0.35, 1).vung).toHaveLength(0);
    expect(khoanhVung(moc(() => 0.8), b, t, k, 0.25, 50).vung).toHaveLength(0);
    expect(khoanhVung(moc(() => 0.8), b, t, k, 0.25, 1).vung).toHaveLength(1);
  });
  it("mặt nạ khu theo tâm điểm ảnh, trừ lỗ", () => {
    const o = (a: number, b: number): ToaDo[] => [[a, a], [b, a], [b, b], [a, b]];
    expect(matNa([[o(0, 100), o(20, 50)]], k).reduce((s, x) => s + x, 0)).toBe(100 - 9);
  });
});

describe("bản đồ cho điện thoại", () => {
  const E = 490000, N = 2356000, o = (x: number, y: number, r: number): ToaDo[] => [[x, y], [x + r, y], [x + r, y + r], [x, y + r]];
  const d = (id: string, toaDo: ToaDo[], them: Partial<DoiTuong> = {}): DoiTuong => ({ id, loai: "vung", toaDo, thuocTinh: { chu: "Ông $& </script>", so_thua: 7 }, ...them });
  const lop = taoLop("Thửa", "mapinfo", HE_DO_TINH, [d("a", o(E, N, 100), { lo: [o(E + 40, N + 40, 10)] }), d("ngoai", o(E + 5000, N, 50))]);
  const vao: VaoDienThoai = { ten: "Khu <A> $&", ma: "bd1", he: HE_DO_TINH, ranh: [d("r", o(E - 10, N - 10, 200), { thuocTinh: {} })], khung: [E - 20, N - 20, E + 200, N + 200], lop: [lop], thuocTinh: true, anh: [{ khung: [E - 20, N - 20, E + 200, N + 200], jpg: new Uint8Array([255, 216, 255, 217]) }], ghiChu: ["thử"] };
  const mau = { html: readFileSync(new URL("../src/dien-thoai/xem.html", import.meta.url), "utf8"), ma: readFileSync(new URL("../src/dien-thoai/xem.js", import.meta.url), "utf8") };
  const mo = (t: Uint8Array) => {
    const s = strFromU8(t);
    return { s, dl: JSON.parse(strFromU8(gunzipSync(new Uint8Array(Buffer.from(/<script id="dl"[^>]*>([^<]*)</.exec(s)![1]!, "base64"))))) };
  };
  it("đa thức đổi GPS lệch dưới 1 cm trên khu 60 km", () => {
    const f = hamDoi(WGS84, HE_DO_TINH), k: Khung = [103.6, 21, 104.2, 21.6], p = khopDaThuc(k, f);
    let sai = 0;
    for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) { const a = 103.6 + i * 0.03, b = 21 + j * 0.03, [x, y] = f([a, b]), [u, v] = tinhDaThuc(p, a, b); sai = Math.max(sai, Math.hypot(x - u, y - v)); }
    expect(sai).toBeLessThan(0.01);
  });
  it("HTML: chỉ lấy đối tượng chạm khu, giữ diện tích trừ lỗ, tọa độ đúng tới cm, chữ lạ không phá tệp", () => {
    const r = lapHtml(vao, mau), { s, dl } = mo(r.tep);
    expect(r.soDoiTuong).toBe(1);
    expect(r.saiGps).toBeLessThan(0.01);
    expect(s).toContain("Khu &lt;A&gt; $&amp;");
    expect(s).not.toMatch(/__(TEN|MA|DU_LIEU)__/);
    expect(s).toContain("default-src 'none'");
    const t = dl.lop[0].dt[0];
    expect(t.s).toBe(9900);
    expect(t.v).toHaveLength(2);
    expect(t.t).toContain("Ông $& </script>");
    expect([dl.goc[0] + t.v[0][0] / 100, dl.goc[1] - t.v[0][1] / 100]).toEqual([E, N]);
  });
  it("bỏ thuộc tính thì tệp không còn giá trị cột nào", () => {
    const { dl } = mo(lapHtml({ ...vao, thuocTinh: false }, mau).tep);
    expect(JSON.stringify(dl)).not.toContain("Ông");
    expect(strFromU8(unzipSync(lapKmz({ ...vao, thuocTinh: false }).tep)["doc.kml"]!)).not.toContain("Ông");
  });
  it("KMZ: kèm ảnh nền đặt theo kinh, vĩ độ", () => {
    const z = unzipSync(lapKmz({ ...vao, anh: [{ khung: [103.9, 21.3, 103.91, 21.31], jpg: vao.anh[0]!.jpg }] }).tep), kml = strFromU8(z["doc.kml"]!);
    expect(z["anh/1.jpg"]).toEqual(vao.anh[0]!.jpg);
    expect(kml).toMatch(/<GroundOverlay>[\s\S]*<href>anh\/1\.jpg<\/href>[\s\S]*<north>21\.31/);
    expect((kml.match(/<Polygon>/g) ?? []).length).toBe(1);
  });
});
