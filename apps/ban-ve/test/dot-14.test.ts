import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as B from "../src/loi/bien-tap";
import { chieuDai, dienTichDoiTuong, type DoiTuong, type ToaDo } from "../src/loi/kieu";

const O: ToaDo = [500000, 2350000], t = (x: number, y: number): ToaDo => [O[0] + x, O[1] + y];
const dg = (id: string, ...p: [number, number][]): DoiTuong => ({ id, loai: "duong", toaDo: p.map((q) => t(...q)), thuocTinh: {} });
const vg = (id: string, ...p: [number, number][]): DoiTuong => ({ ...dg(id, ...p), loai: "vung", nhan: id });
const ve = (d: DoiTuong) => d.toaDo.map(([x, y]) => [Number((x - O[0]).toFixed(4)) + 0, Number((y - O[1]).toFixed(4)) + 0]);
const V = vg("A", [0, 0], [20, 0], [20, 10], [0, 10]);

describe("nhập bàn phím", () => {
  it("X Y là Bắc, Đông; tương đối; chiều dài<phương vị; số Việt Nam", () => {
    expect(B.docNhap("2356111,138 499481,14", null)).toEqual({ kieu: "diem", p: [499481.14, 2356111.138] });
    expect(B.docNhap("2.356.111,138; 499.481,14", null)).toEqual({ kieu: "diem", p: [499481.14, 2356111.138] });
    expect(B.docNhap("@5 -2.5", [10, 20])).toEqual({ kieu: "diem", p: [7.5, 25] });
    const r = B.docNhap("10<90", [1, 1]) as { p: ToaDo };
    expect(r.p[0]).toBeCloseTo(11, 9), expect(r.p[1]).toBeCloseTo(1, 9);
    expect(B.docGoc("45-30-36")).toBeCloseTo(45.51, 9);
    expect(B.docNhap("12,5", null)).toEqual({ kieu: "so", v: 12.5 });
    for (const s of ["abc", "1 2 3", "5<", "@5"]) expect(B.docNhap(s, [0, 0])).toHaveProperty("loi");
    expect(B.docNhap("@1 1", null)).toHaveProperty("loi");
  });
  it("khóa hướng theo trục hoặc cạnh trước", () => {
    expect(B.khoaHuong([0, 0], [10, 1], null)).toEqual([10, 0]);
    const p = B.khoaHuong([10, 10], [15, 4.9], [0, 0]);
    expect(p[0] - 10).toBeCloseTo(-(p[1] - 10), 9);
  });
});
describe("biến hình", () => {
  it("xoay theo chiều kim đồng hồ, thu phóng, đối xứng, dời", () => {
    expect(ve(B.bienHinh(V, { kieu: "xoay", tam: t(0, 0), goc: 90 }))).toEqual([[0, 0], [0, -20], [10, -20], [10, 0]]);
    expect(dienTichDoiTuong(B.bienHinh(V, { kieu: "ti-le", tam: t(5, 5), k: 2 }))).toBeCloseTo(800, 6);
    expect(ve(B.bienHinh(V, { kieu: "doi-xung", a: t(0, 0), b: t(1, 1) }))).toEqual([[0, 0], [0, 20], [10, 20], [10, 0]]);
    expect(ve(B.bienHinh(V, { kieu: "doi", d: [3, -1] }))[0]).toEqual([3, -1]);
    const chu: DoiTuong = { id: "c", loai: "chu", toaDo: [t(1, 0)], nhan: "x", thuocTinh: { chieuCao: 2, gocXoay: 30 } };
    expect(B.bienHinh(chu, { kieu: "xoay", tam: t(0, 0), goc: 90 }).thuocTinh.gocXoay).toBe(300);
    expect(B.bienHinh(chu, { kieu: "ti-le", tam: t(0, 0), k: 3 }).thuocTinh.chieuCao).toBe(6);
  });
});
describe("đường", () => {
  const L = dg("L", [0, 0], [30, 0]), b1: B.Doan = [t(10, -5), t(10, 5)], b2: B.Doan = [t(20, -5), t(20, 5)];
  it("cắt giữa hai giao điểm, cắt đầu, không giao thì báo", () => {
    expect(B.catDuong(L, t(15, 1), [b1, b2]).map(ve)).toEqual([[[0, 0], [10, 0]], [[20, 0], [30, 0]]]);
    expect(B.catDuong(L, t(2, 0), [b1, b2]).map(ve)).toEqual([[[10, 0], [30, 0]]]);
    expect(B.catDuong(L, t(2, 0), [b1])[0]!.id).toBe("L");
    expect(() => B.catDuong(L, t(2, 0), [])).toThrow(/không giao/);
    expect(() => B.catDuong(V, t(2, 0), [b1])).toThrow(/đường và vùng/);
  });
  it("cắt đường khép kín", () => {
    const k = B.phaHinh(V)[0]!, c: B.Doan = [t(5, -5), t(5, 15)];
    expect(B.catDuong(k, t(0, 5), [c]).map(ve)).toEqual([[[5, 0], [20, 0], [20, 10], [5, 10]]]);
    expect(B.catDuong(k, t(20, 5), [c]).map(ve)).toEqual([[[5, 10], [0, 10], [0, 0], [5, 0]]]);
  });
  it("kéo dài tới đường gần nhất, đúng đầu được bấm", () => {
    const n = dg("n", [12, 0], [15, 0]);
    expect(ve(B.keoDai(n, t(14.9, 0), [b1, b2]))).toEqual([[12, 0], [20, 0]]);
    expect(ve(B.keoDai(n, t(12.1, 0), [b1, b2]))).toEqual([[10, 0], [15, 0]]);
    expect(() => B.keoDai(n, t(14.9, 0), [b1])).toThrow(/không có đường/);
  });
  it("bẻ, nối lại, khép thành vùng, phá", () => {
    const [a, c] = B.beDuong(L, t(12, 0)) as [DoiTuong, DoiTuong];
    expect([ve(a), ve(c)]).toEqual([[[0, 0], [12, 0]], [[12, 0], [30, 0]]]);
    expect(ve(B.noiDuong([a, c], 0, true).them[0]!)).toEqual([[0, 0], [12, 0], [30, 0]]);
    const doan = B.phaHinh(B.phaHinh(V)[0]!);
    expect(doan).toHaveLength(4);
    doan[1]!.toaDo.reverse();
    const n = B.noiDuong([doan[2]!, doan[0]!, doan[3]!, doan[1]!], 0.01, true);
    expect(n.bo).toHaveLength(4), expect(n.them).toHaveLength(1), expect(n.them[0]!.loai).toBe("vung"), expect(dienTichDoiTuong(n.them[0]!)).toBeCloseTo(200, 6);
    expect(() => B.noiDuong([L, dg("x", [40, 0], [50, 0])], 1, true)).toThrow(/đầu mút/);
  });
  it("song song: đường gấp khúc hai phía, vùng trong và ngoài, quá xa thì báo", () => {
    const g = dg("g", [0, 0], [20, 0], [20, 20]);
    expect(ve(B.songSong(g, 2, t(10, 5)))).toEqual([[0, 2], [18, 2], [18, 20]]);
    expect(ve(B.songSong(g, 2, t(10, -5)))).toEqual([[0, -2], [22, -2], [22, 20]]);
    expect(dienTichDoiTuong(B.songSong(V, 1, t(5, 5)))).toBeCloseTo(18 * 8, 6);
    expect(dienTichDoiTuong(B.songSong(V, 1, t(50, 5)))).toBeCloseTo(22 * 12, 6);
    expect(() => B.songSong(V, 6, t(5, 5))).toThrow(/không còn/);
    expect(() => B.songSong(dg("u", [0, 0], [10, 0], [10, 1], [0, 1]), 3, t(5, 0.5))).toThrow(/quá lớn/);
  });
});
describe("góc, cung, kích thước, gộp", () => {
  it("bo góc: diện tích mất đúng (4−π)/4·r² sai dưới 1 cm²/m, vát, cạnh ngắn thì báo", () => {
    const r = B.boGoc(V, t(20, 10), 4, false);
    expect(200 - dienTichDoiTuong(r)).toBeCloseTo(16 - Math.PI * 4, 1);
    for (const p of r.toaDo.slice(2, -1)) expect(Math.abs(B.kc(p, t(16, 6)) - 4)).toBeLessThan(1e-6);
    expect(200 - dienTichDoiTuong(B.boGoc(V, t(0, 0), 3, true))).toBeCloseTo(4.5, 6);
    expect(() => B.boGoc(V, t(0, 0), 11, false)).toThrow(/không đủ/);
    expect(ve(B.boGoc(dg("d", [0, 0], [10, 0], [10, -10]), t(10, 0), 2, true))).toEqual([[0, 0], [8, 0], [10, -2], [10, -10]]);
  });
  it("cung qua ba điểm, hình tròn, chữ nhật", () => {
    for (const giua of [1, -1]) {
      const c = B.cungBaDiem(t(-5, 0), t(0, 5 * giua), t(5, 0));
      expect(chieuDai(c)).toBeCloseTo(5 * Math.PI, 1), expect(c[0]).toEqual(t(-5, 0)), expect(c[c.length - 1]).toEqual(t(5, 0));
      expect(c.every((p) => (p[1] - O[1]) * giua >= -1e-6)).toBe(true);
    }
    expect(dienTichDoiTuong({ ...V, toaDo: B.hinhTron(t(0, 0), 10) })).toBeCloseTo(100 * Math.PI, 0);
    expect(dienTichDoiTuong({ ...V, toaDo: B.chuNhat(t(0, 0), t(3, 4), t(-1, 5), 6) })).toBeCloseTo(30, 6);
    expect(() => B.cungBaDiem(t(0, 0), t(1, 1), t(2, 2))).toThrow(/thẳng hàng/);
  });
  it("kích thước: chữ chiều dài, đường kích thước đúng khoảng", () => {
    const k = B.kichThuoc(t(0, 0), t(12.345, 0), t(5, 3), 1), c = k.find((d) => d.loai === "chu")!;
    expect(c.nhan).toBe("12,35"), expect(ve(k[0]!)).toEqual([[0, 3], [12.345, 3]]);
  });
  it("gộp vùng: bỏ ranh chung, giữ đúng tọa độ gốc, thuộc tính vùng đầu", () => {
    const b = vg("B", [20, 0], [40, 0], [40, 10], [20, 10]), g = B.gopVung([{ ...V, thuocTinh: { thua: 5 } }, b]);
    expect(dienTichDoiTuong(g)).toBeCloseTo(400, 6), expect(g.thuocTinh).toMatchObject({ thua: 5, gop_tu: "A; B" });
    for (const p of g.toaDo) expect([...V.toaDo, ...b.toaDo]).toContainEqual(p);
    expect(B.soPhan(B.gopVung([V, vg("X", [90, 0], [99, 0], [99, 9])]))).toBe(2);
  });
});
/** Đối chiếu ngoài: ghi ca ngẫu nhiên ra tệp cho Shapely kiểm (đặt RA_BT). */
it.runIf(process.env.RA_BT)("ca ngẫu nhiên cho Shapely", () => {
  let s = 7;
  const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const ca: unknown[] = [], thu = (f: () => unknown) => { try { return f(); } catch (e) { return { loi: (e as Error).message }; } };
  const td = (d: DoiTuong) => [d.toaDo, ...(d.phanThem ?? []).map((p) => p.toaDo)], hinhSao = (cx: number, cy: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * (i + r() * 0.7)) / n, R = 8 + r() * 14; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
  for (let i = 0; i < 1500; i++) {
    const v = vg("v", ...hinhSao(0, 0, 4 + Math.floor(r() * 8))), w = vg("w", ...hinhSao(12, 3, 6)), k = 0.2 + r() * 3, trong = r() < 0.5;
    const l = dg("l", ...Array.from({ length: 3 + Math.floor(r() * 3) }, (_, j): [number, number] => [j * 12 + r() * 6, r() * 20 - 10])), m = r(), p = B.ganNhat(l.toaDo, t(m * 40, 0)).q;
    ca.push({ v: td(v), k, trong, ss: thu(() => td(B.songSong(v, k, trong ? t(0, 0) : t(500, 500)))), w: td(w), gop: thu(() => { const g = B.gopVung([v, w]); return { dt: dienTichDoiTuong(g) }; }), l: l.toaDo, p, cat: thu(() => B.catDuong(l, p, B.doanCua(v)).map((x) => x.toaDo)), sl: thu(() => B.songSong(l, k, t(20, 400)).toaDo) });
  }
  mkdirSync(process.env.RA_BT!, { recursive: true });
  writeFileSync(`${process.env.RA_BT}/ca.json`, JSON.stringify(ca));
});
