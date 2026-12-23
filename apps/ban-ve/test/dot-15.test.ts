import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as R from "../src/loi/bien-tap-ranh";
import { doanCua, type Doan } from "../src/loi/bien-tap";
import { dienTichDoiTuong, moiToaDo, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { coNoiDung, docDuAn, duAnMoi, ghiDuAn } from "../src/loi/du-an";
import { taoBangGia } from "../src/loi/gia-dat/bang-gia";
import { nhanGiaDat } from "../src/loi/gia-dat/nhan-gia";
import { cachMoi, chonGiaMoi, lopMot, so, traGia, type TepGiaDat, type ThuaTien } from "../src/loi/gia-dat/tinh-tien";
import { goiYViTri, timDuongGan, type KhaiDuong } from "../src/loi/gia-dat/vi-tri";
import type { HeToaDo } from "../src/loi/he-toa-do";
import { KIEU_MAC_DINH, type LopDuLieu } from "../src/loi/kieu";
import { dungHinh, giaoHinh, loiHinh } from "../src/loi/phan-tich/hinh-hoc";

const O: ToaDo = [500000, 2350000], t = (x: number, y: number): ToaDo => [O[0] + x, O[1] + y];
const dg = (id: string, ...p: [number, number][]): DoiTuong => ({ id, loai: "duong", toaDo: p.map((q) => t(...q)), thuocTinh: {} });
const vg = (id: string, ...p: [number, number][]): DoiTuong => ({ ...dg(id, ...p), loai: "vung", nhan: id });
const ve = (d: DoiTuong) => d.toaDo.map(([x, y]) => [Number((x - O[0]).toFixed(4)) + 0, Number((y - O[1]).toFixed(4)) + 0]);
const S = (d: DoiTuong) => dienTichDoiTuong(d);
// ba thửa khít nhau; thửa C chung cạnh trên với A và B nhưng không có đỉnh ở (10,10)
const A = vg("A", [0, 0], [10, 0], [10, 10], [0, 10]), B = vg("B", [10, 0], [20, 0], [20, 10], [10, 10]), C = vg("C", [0, 10], [20, 10], [20, 20], [0, 20]);
const chong = (ds: DoiTuong[]) => { let s = 0; for (let i = 0; i < ds.length; i++) for (let j = 0; j < i; j++) s += giaoHinh(dungHinh(ds[i]!)!, dungHinh(ds[j]!)!).getArea(); return s; };

describe("giữ ranh chung", () => {
  it("dời thửa B: A co giãn theo, C nhận đỉnh, không hở không chồng", () => {
    const r = R.bienGiuRanh([A, B, C], new Set(["B"]), { kieu: "doi", d: [2, -3] });
    expect(ve(r.get("B")!)).toEqual([[12, -3], [22, -3], [22, 7], [12, 7]]);
    expect(ve(r.get("A")!)).toEqual([[0, 0], [12, -3], [12, 7], [0, 10]]);
    expect(ve(r.get("C")!)).toEqual([[0, 10], [12, 7], [22, 7], [20, 20], [0, 20]]);
    expect(chong([...r.values()])).toBeLessThan(1e-6);
    expect(r.get("A")!.toaDo[0]).toBe(A.toaDo[0]); // đỉnh không đụng tới giữ nguyên số
  });
  it("đỉnh thửa bên nằm giữa cạnh thửa được chọn cũng đi theo", () => {
    const r = R.bienGiuRanh([A, B, C], new Set(["C"]), { kieu: "doi", d: [0, 5] });
    expect(ve(r.get("A")!)).toEqual([[0, 0], [10, 0], [10, 15], [0, 15]]);
    expect(ve(r.get("B")!)).toEqual([[10, 0], [20, 0], [20, 15], [10, 15]]);
    expect(S(r.get("A")!) + S(r.get("B")!) + S(r.get("C")!)).toBeCloseTo(500, 6);
  });
  it("thửa bên của thửa bên vẫn khít khi cạnh chung bị kéo một đầu", () => {
    // D chung cạnh trái với A, có thêm đỉnh ở giữa cạnh mà A không có
    const D = vg("D", [-10, 0], [0, 0], [0, 5], [0, 10], [-10, 10]);
    const r = R.bienGiuRanh([A, B, C, D], new Set(["C"]), { kieu: "doi", d: [4, 0] });
    const sau = [A, B, C, D].map((d) => r.get(d.id) ?? d);
    expect(chong(sau)).toBeLessThan(1e-6);
    expect(ve(r.get("A")!)).toContainEqual([0, 5]);
  });
  it("thửa rời và đối tượng chữ không đổi", () => {
    const xa = vg("X", [50, 0], [60, 0], [60, 10]), chu: DoiTuong = { id: "c", loai: "chu", toaDo: [t(10, 10)], thuocTinh: {}, nhan: "1" };
    expect([...R.bienGiuRanh([A, B, xa, chu], new Set(["A"]), { kieu: "xoay", tam: t(0, 0), goc: 10 }).keys()].sort()).toEqual(["A", "B"]);
  });
});
describe("cắt, kéo dài vùng", () => {
  const V = vg("V", [0, 0], [30, 0], [30, 10], [0, 10]), d1 = dg("1", [10, -5], [10, 15]), d2 = dg("2", [20, -5], [20, 15]), bien = [d1, d2].flatMap(doanCua);
  it("cắt đầu, cắt giữa, giữ id và đỉnh gốc", () => {
    const a = R.catVung(V, t(29, 5), bien);
    expect(a.map((x) => [x.id, S(x)])).toEqual([["V", 200]]);
    expect(ve(a[0]!)).toHaveLength(4); // không để lại nút thừa ở x = 10
    expect(a[0]!.toaDo.some((p) => p[0] === V.toaDo[0]![0] && p[1] === V.toaDo[0]![1])).toBe(true);
    const b = R.catVung(V, t(15, 0.1), bien);
    expect(b.map(S)).toEqual([100, 100]), expect(b[0]!.id).toBe("V"), expect(b[1]!.id).not.toBe("V");
  });
  it("đường cắt chỉ vừa chạm ranh vẫn cắt được; không có đường cắt thì báo", () => {
    expect(R.catVung(V, t(1, 5), [[t(12, 0.0002), t(12, 9.9998)]]).map(S)[0]).toBeCloseTo(180, 1);
    expect(() => R.catVung(V, t(1, 5), [])).toThrow(/không có chỗ/);
    expect(() => R.catVung(V, t(1, 5), [[t(12, -1), t(12, 5)]])).toThrow(/không có chỗ/);
  });
  it("kéo dài tới đường chéo, tới góc gấp khúc, đỉnh cũ của cạnh được bỏ", () => {
    const x = R.keoDaiVung(V, t(30, 5), doanCua(dg("m", [40, -20], [50, 30])));
    expect(ve(x)).toHaveLength(4), expect(S(x)).toBeCloseTo(300 + (14 + 16) / 2 * 10, 6);
    const y = R.keoDaiVung(V, t(30.2, 5), doanCua(dg("g", [40, -20], [40, 5], [45, 5], [45, 30])));
    expect(S(y)).toBeCloseTo(300 + 50 + 75, 6);
    expect(ve(y)).toContainEqual([45, 5]);
    expect(() => R.keoDaiVung(V, t(30, 5), [])).toThrow(/không có đường/);
    expect(() => R.keoDaiVung(V, t(30, 5), [[t(40, -1), t(40, 4)], [t(41, 6), t(41, 11)]])).toThrow(/không nối liền/);
  });
  it("vùng có lỗ: cắt giữ lỗ ở phần còn lại", () => {
    const L: DoiTuong = { ...V, lo: [[t(2, 2), t(4, 2), t(4, 4), t(2, 4)]] }, r = R.catVung(L, t(29, 5), bien);
    expect(S(r[0]!)).toBeCloseTo(196, 6), expect(r[0]!.lo).toHaveLength(1);
  });
});
it("kéo dài 300 vùng ngẫu nhiên tới một đường: đúng bằng vùng gốc cộng tứ giác kéo thêm", () => {
  let h = 777, dung = 0;
  const rd = (a: number, b: number) => ((h = (h * 1103515245 + 12345) % 2147483648), a + (b - a) * (h / 2147483648));
  for (let i = 0; i < 300; i++) {
    // hình thang hở về phía Đông, đường chắn nghiêng phía trước
    const [y0, y1, s0, s1, x0, m] = [rd(-20, -5), rd(5, 20), rd(-0.4, 0.4), rd(-0.4, 0.4), rd(60, 90), rd(-0.5, 0.5)], V = vg("v", [0, y0], [30, y0 + 30 * s0], [30, y1 + 30 * s1], [0, y1]);
    if (y0 + 100 * s0 > y1 + 100 * s1 - 1 || y0 + 30 * s0 > y1 + 30 * s1 - 1) continue;
    const gx = (y: number, s: number) => (x0 + m * y) / (1 - m * s), xa = gx(y0, s0), xb = gx(y1, s1), r = R.keoDaiVung(V, t(30.1, (y0 + y1) / 2 + 15 * (s0 + s1)), [[t(x0 - 200 * m, -200), t(x0 + 200 * m, 200)]]);
    expect(S(r)).toBeCloseTo(S(vg("k", [0, y0], [xa, y0 + xa * s0], [xb, y1 + xb * s1], [0, y1])), 4);
    expect(ve(r)).toHaveLength(4), dung++;
  }
  expect(dung).toBeGreaterThan(150);
});
describe("kéo giãn, sao chép dãy, chép thuộc tính", () => {
  it("kéo giãn dời ranh chung của các thửa, đỉnh ngoài khung giữ nguyên", () => {
    const r = R.keoGian([A, B, C], t(8, -1), t(12, 11), [3, 0]);
    expect(ve(r.get("A")!)).toEqual([[0, 0], [13, 0], [13, 10], [0, 10]]);
    expect(ve(r.get("B")!)).toEqual([[13, 0], [20, 0], [20, 10], [13, 10]]);
    expect(chong([A, B, C].map((d) => r.get(d.id) ?? d))).toBeLessThan(1e-9);
    expect(() => R.keoGian([A], t(3, 3), t(4, 4), [1, 0])).toThrow(/không chứa đỉnh/);
  });
  it("dãy 3 cột 2 hàng, hàng về bên trái hướng cột", () => {
    const r = R.saoChepDay([A], [12, 0], 3, 2, 15);
    expect(r.map((d) => ve(d)[0])).toEqual([[12, 0], [24, 0], [0, 15], [12, 15], [24, 15]]);
    expect(new Set(r.map((d) => d.id)).size).toBe(5);
    expect(ve(R.saoChepDay([A], [12, 0], 1, 2, -15)[0]!)[0]).toEqual([0, -15]);
    for (const [c, h, k] of [[1, 1, 1], [0, 3, 1], [2, 2, 0], [2.5, 1, 1], [100, 100, 1]] as const) expect(() => R.saoChepDay([A], [12, 0], c, h, k)).toThrow();
  });
  it("chép đúng cột đã chọn, không đổi cột khác", () => {
    const n = { ...A, thuocTinh: { loai_dat: "ONT", ten_chu: "x", dien_tich_m2: 100, gocXoay: 0 } }, d = { ...B, thuocTinh: { dien_tich_m2: 77, ghi_chu: "k" } };
    expect(R.cotChepDuoc(n)).toEqual(["loai_dat", "ten_chu", "dien_tich_m2"]);
    expect(R.cotRieng("dien_tich_m2")).toBe(true), expect(R.cotRieng("loai_dat")).toBe(false);
    const r = R.chepThuocTinh([d, n], n, ["loai_dat"], false);
    expect([...r.values()]).toEqual([{ ...d, thuocTinh: { dien_tich_m2: 77, ghi_chu: "k", loai_dat: "ONT" } }]);
    expect(R.chepThuocTinh([d], n, [], true).get("B")!.nhan).toBe("A");
  });
});
describe("gợi ý vị trí (khoản 1 Điều 4 Nghị quyết 152/2025)", () => {
  const k = (vai: KhaiDuong["vai"], rong: number | null, cach = 0, loai: KhaiDuong["loai"] = "vung"): KhaiDuong => ({ ten: `${vai}${rong}`, loai, cach, vai, rong });
  it("đủ các mốc bề rộng của điểm a", () => {
    const bang: [KhaiDuong["vai"], number, number][] = [["duong", 1, 1], ["ngo", 6.5, 2], ["ngo", 6.49, 3], ["ngo", 5.5, 3], ["ngo", 5.49, 4], ["ngo", 2.5, 4], ["ngo", 2.49, 5], ["ngach", 6.5, 3], ["ngach", 6.49, 4], ["ngach", 5.5, 4], ["ngach", 5.49, 5], ["hem", 6.5, 4], ["hem", 6.49, 5]];
    for (const [v, r, vt] of bang) expect([v, r, goiYViTri([k(v, r)], true, 0.5).viTri]).toEqual([v, r, vt]);
  });
  it("không giáp thì vị trí 5; nhiều mặt lấy vị trí cao nhất và đếm mặt", () => {
    expect(goiYViTri([k("duong", null, 3)], true, 0.5).viTri).toBe(5);
    const r = goiYViTri([k("ngo", 3), k("duong", null), k("", null), k("ngo", 7)], true, 0.5);
    expect(r.viTri).toBe(1), expect(r.soMat).toEqual({ duong: 1, ngo: 2, ngach: 0, hem: 0 });
  });
  it("đường vẽ theo tim cộng nửa bề rộng, theo mép thì không; thiếu bề rộng thì đòi nhập", () => {
    expect(goiYViTri([k("duong", 10, 5.3, "duong")], true, 0.5).viTri).toBe(1);
    expect(goiYViTri([k("duong", 10, 5.6, "duong")], true, 0.5).viTri).toBe(5);
    expect(goiYViTri([k("duong", 10, 5.3, "duong")], false, 0.5).viTri).toBe(5);
    expect(() => goiYViTri([k("duong", null, 1, "duong")], true, 0.5)).toThrow(/bề rộng/);
    expect(() => goiYViTri([k("ngo", null)], true, 0.5)).toThrow(/bề rộng/);
    expect(() => goiYViTri([k("", 3)], true, 0.5)).toThrow(/vai trò/);
  });
  const he: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, lop = (id: string, doiTuong: DoiTuong[], x: Partial<LopDuLieu> = {}): LopDuLieu => ({ id, ten: id, nguon: "ve", he, doiTuong, hien: true, kieu: KIEU_MAC_DINH, canhBao: [], ...x });
  it("tìm đường gần thửa: đúng khoảng cách, bỏ lớp ẩn, bỏ chính thửa, đường xếp trước", () => {
    const d = { ...dg("QL6", [-50, -7], [80, -7]), nhan: "Quốc lộ 6", thuocTinh: { be_rong: "12,5" } }, xa = dg("xa", [0, -80], [10, -80]);
    const r = timDuongGan([{ toaDo: A.toaDo }], he, [lop("thửa", [A, B]), lop("giao thông", [d, xa]), lop("ẩn", [dg("an", [0, -1], [9, -1])], { hien: false })], "A");
    expect(r.map((x) => [x.id, Number(x.cach.toFixed(4)), x.laDuong, x.rong])).toEqual([["QL6", 7, true, 12.5], ["B", 0, false, null]]);
  });
  const tep = JSON.parse(readFileSync(new URL("../public/du-lieu/bang-gia-dat-son-la.json", import.meta.url), "utf8")) as TepGiaDat, bg = taoBangGia(tep.giaDat);
  const thua = (d: DoiTuong): ThuaTien => ({ id: d.id, ten: d.id, xa: bg.tuyen(0)!.xa, dtVe: 100, phan: [{ toaDo: d.toaDo }], he, lop: lopMot("100"), chieuSau: false, cach: { ...cachMoi("2026-12-01"), sau: { ...chonGiaMoi("o"), tuyen: 0, viTri: 2 } } });
  it("danh sách tính tiền lưu và mở lại đúng cùng dự án, cả hai định dạng tệp", async () => {
    const da = { ...duAnMoi("x"), tienDat: { thua: [thua(A)], theo: "đo trên bản vẽ", hien: "gia" as const } };
    expect(coNoiDung(da)).toBe(true), expect(coNoiDung(duAnMoi())).toBe(false);
    expect((await docDuAn(await ghiDuAn(da))).tienDat).toEqual(da.tienDat);
    expect((await docDuAn(await ghiDuAn({ ...da, lop: [lop("l", [A])] }, 1))).tienDat).toEqual(da.tienDat);
  });
  it("nhãn giá trên bản đồ khớp giá đã chọn, nằm trong thửa, bỏ thửa ở lớp ẩn", () => {
    const g = so(traGia(bg, thua(A), "sau")!.gia, 0), td = { thua: [thua(A), { ...thua(B), cach: cachMoi("2026-12-01") }], theo: "", hien: "gia" as const };
    const r = nhanGiaDat({ lop: [lop("l", [A, B, C])], tienDat: td }, bg, tep);
    expect(r.map((x) => x.chu)).toEqual([`${g} đ/m²`, "Chưa chọn giá"]);
    expect(nhanGiaDat({ lop: [lop("l", [A])], tienDat: { ...td, hien: "ca-hai" } }, bg, tep)[0]!.chu).toMatch(/đ\/m²\nDự trù [\d.]+ đ$/);
    expect(nhanGiaDat({ lop: [lop("l", [A], { hien: false })], tienDat: td }, bg, tep)).toEqual([]);
    expect(nhanGiaDat({ lop: [lop("l", [A])], tienDat: { ...td, hien: undefined } }, bg, tep)).toEqual([]);
  });
});
// Mẫu ngẫu nhiên để đối chiếu với Shapely: RA_BT=<thư mục>
it.skipIf(!process.env.RA_BT)("ghi mẫu ngẫu nhiên", () => {
  let h = 12345;
  const rd = (a: number, b: number) => ((h = (h * 1103515245 + 12345) % 2147483648), a + (b - a) * (h / 2147483648)), ra: unknown[] = [];
  const sao = (n: number, cx: number, cy: number, r: number): [number, number][] => Array.from({ length: n }, (_, i) => { const g = (2 * Math.PI * i) / n, k = r * rd(0.5, 1); return [cx + k * Math.cos(g), cy + k * Math.sin(g)]; });
  for (let i = 0; i < 400; i++) {
    const v = vg("v", ...sao(4 + Math.floor(rd(0, 8)), 0, 0, 50)), g = rd(0, 6.28), k = rd(-15, 15), g2 = g + rd(-0.4, 0.4), k2 = rd(-15, 15), dt = (g: number, k: number): Doan => [t(-200 * Math.cos(g) - k * Math.sin(g), -200 * Math.sin(g) + k * Math.cos(g)), t(200 * Math.cos(g) - k * Math.sin(g), 200 * Math.sin(g) + k * Math.cos(g))], bien = i % 2 ? [dt(g, k)] : [dt(g, k), dt(g2, k2)], p = v.toaDo[Math.floor(rd(0, v.toaDo.length))]!;
    let kq: DoiTuong[] | null = null, loi = "";
    try { kq = R.catVung(v, p, bien); } catch (e) { loi = (e as Error).message; }
    ra.push({ kieu: "cat", v: v.toaDo, bien, p, kq: kq?.map((d) => [d.toaDo, d.lo ?? []]), loi });
  }
  for (let i = 0; i < 400; i++) {
    // lưới thửa méo 5×5, dời một nhóm giữ ranh
    const nut = Array.from({ length: 6 }, (_, x) => Array.from({ length: 6 }, (_, y): [number, number] => [x * 20 + rd(-4, 4), y * 20 + rd(-4, 4)])), ds: DoiTuong[] = [];
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) ds.push(vg(`${x}${y}`, nut[x]![y]!, nut[x + 1]![y]!, nut[x + 1]![y + 1]!, nut[x]![y + 1]!));
    const chon = new Set([`${1 + Math.floor(rd(0, 3))}${1 + Math.floor(rd(0, 3))}`]), r = R.bienGiuRanh(ds, chon, i % 2 ? { kieu: "doi", d: [rd(-3, 3), rd(-3, 3)] } : { kieu: "xoay", tam: t(50, 50), goc: rd(-5, 5) }), sau = ds.map((d) => r.get(d.id) ?? d);
    ra.push({ kieu: "ranh", truoc: ds.map((d) => d.toaDo), sau: sau.map((d) => d.toaDo) });
  }
  expect(ra.length).toBe(800);
  mkdirSync(process.env.RA_BT!, { recursive: true });
  writeFileSync(`${process.env.RA_BT}/ranh.json`, JSON.stringify(ra));
  expect(loiHinh(dungHinh(A)!)).toBeNull(), expect([...moiToaDo(A)]).toHaveLength(4);
});
