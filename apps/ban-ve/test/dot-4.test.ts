import { readFileSync } from "node:fs";
import { fromLonLat } from "ol/proj";
import { beforeAll, describe, expect, it } from "vitest";
import { CAI_DAT_GOC, chuDienTich, lamSachCaiDat } from "../src/loi/cai-dat";
import { chuCo, chuLuc, gopTepMoi, type TepDaTai } from "../src/loi/nhat-ky-tai";
import { hamDoi, sangWgs84, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import type { DoiTuong, ToaDo } from "../src/loi/kieu";
import { khungWgs84, layMau, viTriXa, xaGanKhung, type RanhMa } from "../src/loi/phan-tich/vi-tri-xa";
import { giaiMaPhang, giaiMaXa, maHoaXa, type LoRung } from "../src/loi/rung/goi-du-lieu";
import { dungXaVe, luoiChieu, mauLo } from "../src/nen/toan-tinh";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
let ranh: RanhMa[] = [];
beforeAll(() => {
  const g = JSON.parse(readFileSync(new URL("../public/du-lieu/ranh-75-xa-phuong-son-la.geojson", import.meta.url), "utf8")) as { features: { properties: { ten: string; stt: number }; geometry: { type: string; coordinates: never } }[] };
  ranh = g.features.map((f) => ({ ma: String(f.properties.stt), ten: f.properties.ten, vung: (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as ToaDo[][][] }));
});
const vung = (id: string, toaDo: ToaDo[]): DoiTuong => ({ id, loai: "vung", toaDo, thuocTinh: {} });
const tim = (ds: DoiTuong[], he: HeToaDo) => viTriXa(ds, he, xaGanKhung(ranh, khungWgs84(ds, he)!));
/** Đỉnh ranh chung đầu tiên giữa hai xã → điểm chắc chắn nằm trên ranh. */
const dinhChung = () => {
  const m = new Map<string, string>();
  for (const x of ranh) for (const v of x.vung) for (const p of v[0]!.slice(0, -1)) {
    const k = `${p[0].toFixed(7)},${p[1].toFixed(7)}`, c = m.get(k);
    if (c && c !== x.ma) return { p, a: c, b: x.ma };
    m.set(k, x.ma);
  }
  throw new Error("không có đỉnh chung");
};

describe("dữ liệu nằm ở xã nào", () => {
  it("ranh xã thu nhỏ quanh chính nó: đúng tên xã, 100 %", () => {
    expect(ranh).toHaveLength(75);
    for (const x of ranh.slice(0, 12)) {
      const f = hamDoi(WGS84, HE), r = x.vung[0]![0]!.slice(0, -1).map(f);
      const k = tim([vung("a", r)], HE);
      expect(k.xa[0]!.ma).toBe(x.ma);
      expect(k.xa[0]!.tyLe).toBeGreaterThan(0.99);
    }
  });
  it("vùng vắt qua ranh hai xã: có cả hai, cộng lại bằng 1", () => {
    const { p, a, b } = dinhChung(), [e, n] = hamDoi(WGS84, HE)(p);
    const k = tim([vung("a", [[e - 200, n - 200], [e + 200, n - 200], [e + 200, n + 200], [e - 200, n + 200]])], HE);
    expect(k.xa.map((x) => x.ma)).toEqual(expect.arrayContaining([a, b]));
    expect(k.xa.reduce((s, x) => s + x.tyLe, 0) + k.ngoai).toBeCloseTo(1, 6);
  });
  it("điểm và đường khép kín cũng nhận được; đường khép kín tính theo diện tích", () => {
    const f = hamDoi(WGS84, HE), x = ranh[5]!, r = x.vung[0]![0]!.map(f);
    expect(tim([{ id: "d", loai: "duong", toaDo: r, thuocTinh: {} }], HE).xa[0]!.ma).toBe(x.ma);
  });
  it("sai kinh tuyến trục (đẩy ra khỏi tỉnh) → không có xã nào", () => {
    const f = hamDoi(WGS84, HE), r = ranh[5]!.vung[0]![0]!.slice(0, -1).map(f);
    expect(tim([vung("a", r)], { ...HE, kinhTuyenTruc: 107 } as HeToaDo)).toMatchObject({ xa: [], ngoai: 1 });
  });
  it("lớp lớn chỉ lấy mẫu", () => {
    const ds = Array.from({ length: 9000 }, (_, i) => vung(`${i}`, [[i, 0], [i + 1, 0], [i, 1]]));
    const m = layMau(ds);
    expect(m.gan).toBe(true);
    expect(m.ds.length).toBeLessThanOrEqual(4000);
    expect(layMau(ds.slice(0, 1500))).toMatchObject({ gan: false });
  });
});

describe("bản đồ toàn tỉnh", () => {
  const E = 560000, N = 2310000;
  const lo: LoRung[] = [
    { phan: [[[[E, N], [E + 100, N], [E + 100, N + 100.25], [E, N]], [[E + 10, N + 5], [E + 20, N + 5], [E + 20, N + 9], [E + 10, N + 5]]], [[[E + 300, N], [E + 400, N], [E + 300, N + 50], [E + 300, N]]]], thuocTinh: { nhom_3lr: "A3" } },
    { phan: [[[[E - 5000, N - 9000], [E + 9000, N], [E, N + 9000], [E - 5000, N - 9000]]]], thuocTinh: { nhom_3lr: "NGOAI_QH" } },
  ];
  const khoi = maHoaXa(lo, ["nhom_3lr"]);
  it("giải mã mảng phẳng cho đúng tọa độ của giaiMaXa", () => {
    const p = giaiMaPhang(khoi), g = giaiMaXa(khoi);
    expect([...p.toaDo]).toEqual(g.flatMap((l) => l.phan.flat(3)));
    expect([...p.loDau]).toEqual([0, 3, 4]);
    expect(p.cot.nhom_3lr).toEqual(["A3", "NGOAI_QH"]);
  });
  it("nội suy lưới chiếu lệch dưới 5 cm so với chiếu từng điểm", () => {
    const kh = [440000, 2270000, 480000, 2310000], f = luoiChieu(HE, kh), a = new Float64Array(2), g = sangWgs84(HE);
    let max = 0;
    for (let i = 0; i < 2000; i++) {
      const x = kh[0]! + ((i * 7919) % 40000), y = kh[1]! + ((i * 104729) % 40000);
      f(x, y, a, 0, 0, 0);
      const d = fromLonLat(g([x, y]));
      max = Math.max(max, Math.hypot(d[0]! - a[0]!, d[1]! - a[1]!));
    }
    expect(max).toBeLessThan(0.05);
  });
  it("màu lô theo bảng, lọc, màu khác", () => {
    const x = dungXaVe(giaiMaPhang(khoi), HE)!, l = { ma: "qh", truongMau: "nhom_3lr", bang: { A3: { nhan: "", mau: "#9ccc65" } }, mauKhac: "#111111" };
    expect(mauLo(x, l)).toEqual(["#9ccc65", "#111111"]);
    expect(mauLo(x, { ...l, loc: { truong: "nhom_3lr", giaTri: ["A3"] } })).toEqual(["#9ccc65", null]);
    expect(mauLo(x, { ...l, loc: { truong: "nhom_3lr", giaTri: ["A3"], nguoc: true } })).toEqual([null, "#111111"]);
  });
});

describe("cài đặt, danh sách tải xuống", () => {
  it("diện tích theo đơn vị đã chọn", () => {
    expect(chuDienTich(336406.2, CAI_DAT_GOC)).toBe("336.406,20 m² (33,6406 ha)");
    expect(chuDienTich(336406.2, { ...CAI_DAT_GOC, donViDt: "ha", soLeHa: 2 })).toBe("33,64 ha");
    expect(chuDienTich(336406.2, { ...CAI_DAT_GOC, donViDt: "m2", soLeM2: 0 })).toBe("336.406 m²");
  });
  it("bỏ giá trị lạ, không tự đặt hệ tọa độ", () => {
    expect(lamSachCaiDat(null)).toEqual(CAI_DAT_GOC);
    expect(CAI_DAT_GOC.heMacDinh).toBeNull();
    expect(lamSachCaiDat({ donViDt: "mau", soLeM2: 99, nen: "x", heMacDinh: 5 })).toEqual(CAI_DAT_GOC);
    expect(lamSachCaiDat({ heMacDinh: HE }).heMacDinh).toEqual(HE);
  });
  it("lưu lại cùng nơi thì không lặp dòng, tối đa 40 dòng", () => {
    let ds: TepDaTai[] = [];
    for (let i = 0; i < 50; i++) ds = gopTepMoi(ds, { ten: `t${i}.xlsx`, noi: `C:\\a\\t${i}.xlsx`, co: 1, luc: i });
    expect(ds).toHaveLength(40);
    ds = gopTepMoi(ds, { ten: "t49.xlsx", noi: "C:\\a\\t49.xlsx", co: 9, luc: 99 });
    expect(ds.filter((x) => x.ten === "t49.xlsx")).toHaveLength(1);
    expect(ds[0]!.co).toBe(9);
    expect(new Set(ds.map((x) => x.id)).size).toBe(ds.length);
    expect(chuCo(2_202_010)).toBe("2,1 MB");
    expect(chuLuc(0, 5 * 60_000)).toBe("5 phút trước");
  });
});
