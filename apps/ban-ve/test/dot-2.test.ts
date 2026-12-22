import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DwgWriter, DxfReader } from "@node-projects/acad-ts";
import { nhapCad } from "../src/loi/nhap/cad";
import { dwgSangDxf } from "../src/loi/nhap/dwg";
import { docKml } from "../src/loi/nhap/kml";
import { cacPhanVung, dienTichDoiTuong, khungBao, moiToaDo, vanhCua, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { chenDinhTrenCanh, doiDinh, themDinh, xoaDinh } from "../src/loi/sua-dinh";
import { LoiTachThua, tachTheoDienTich, tachTheoDuong, thayBangThuaCon } from "../src/loi/phan-tich/tach-thua";
import { tachPhan, xuLyKhongGian } from "../src/loi/phan-tich/xu-ly";
import { kiemTraHinh, suaHinh } from "../src/loi/phan-tich/kiem-tra-hinh";
import { phanTichChongLan } from "../src/loi/phan-tich/chong-lan";

let n = 0;
const G: ToaDo = [490000.123, 2350000.456];
const v = (toaDo: ToaDo[], them: Partial<DoiTuong> = {}): DoiTuong => ({ id: `d${++n}`, loai: "vung", toaDo, thuocTinh: {}, ...them });
const o = (x: number, y: number, w: number, h = w): ToaDo[] => ([[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as ToaDo[]).map(([a, b]) => [a + G[0], b + G[1]]);
const p = (x: number, y: number): ToaDo => [x + G[0], y + G[1]];
const TC = { saiSo: 0.001, chi: null };

describe("đọc HATCH, SPLINE, DIMENSION (tệp do ezdxf ghi)", () => {
  const thu = join(__dirname, "mau/dxf-hatch");
  const dapAn = JSON.parse(readFileSync(join(thu, "dap-an.json"), "utf8")) as { hatch: { dt: number; khung: number[] }[] };
  const soat = (ds: DoiTuong[]) => {
    const h = ds.filter((d) => d.thuocTinh.lop === "NEN (nền tô)");
    expect(h).toHaveLength(6);
    h.forEach((d, i) => {
      expect(Math.abs(dienTichDoiTuong(d) / dapAn.hatch[i]!.dt - 1)).toBeLessThan(5e-4);
      khungBao(moiToaDo(d))!.forEach((x, k) => expect(Math.abs(x - (k % 2 ? 2350000 : 490000) - dapAn.hatch[i]!.khung[k]!)).toBeLessThan(0.02));
    });
    expect(h[0]!.lo).toHaveLength(1);
    expect(h[1]!.phanThem).toHaveLength(1);
    // số thửa vẫn gán được dù có chữ kích thước nằm trong thửa
    expect(ds.find((d) => d.loai === "vung" && d.nhan === "12")).toBeTruthy();
    expect(ds.filter((d) => d.thuocTinh.lop === "KT (kích thước)" && d.loai === "chu").map((d) => d.nhan)).toEqual(["5000"]);
    const sp = ds.filter((d) => d.thuocTinh.lop === "CONG");
    expect(sp.map((d) => d.loai)).toEqual(["duong", "duong", "vung"]);
    expect(Math.abs(dienTichDoiTuong(sp[2]!) - 4012.5)).toBeLessThan(1); // ezdxf tính trong miền nút: 4012,4999
  };
  for (const f of ["R2000", "R2010", "R2018"]) it(`DXF ${f}`, () => soat(nhapCad(new Uint8Array(readFileSync(join(thu, `hatch-spline-${f}.dxf`))), f).doiTuong));
  it("DWG 2000", () => {
    const u = readFileSync(join(thu, "hatch-spline-R2000.dxf"));
    const doc = DxfReader.readFromStream(u.buffer.slice(u.byteOffset, u.byteOffset + u.length) as unknown as Uint8Array);
    // bộ đọc DXF của acad-ts (chỉ dùng để tạo tệp thử) đọc sai trục elip: trả lại đúng số trong tệp
    const e = [...(([...doc.entities!] as unknown as { constructor: { name: string }; paths: { edges: { majorAxisEndPoint: { x: number } }[] }[] }[]).filter((x) => x.constructor.name === "Hatch")[3]!.paths)][0]!.edges[0]!;
    e.majorAxisEndPoint = { ...e.majorAxisEndPoint, x: 40 };
    soat(nhapCad(dwgSangDxf(new Uint8Array(DwgWriter.writeToBuffer(doc) as unknown as ArrayBuffer)), "x").doiTuong);
  });
});

describe("vùng nhiều phần", () => {
  const hai = () => v(o(0, 0, 10), { phanThem: [{ toaDo: o(20, 0, 10), lo: [o(22, 2, 2)] }], nhan: "7" });
  it("KML MultiGeometry → một đối tượng", () => {
    const pg = (x: number) => `<Polygon><outerBoundaryIs><LinearRing><coordinates>${x},21 ${x + 0.001},21 ${x + 0.001},21.001 ${x},21</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
    const r = docKml(`<kml><Document><Placemark><name>A</name><MultiGeometry>${pg(104)}${pg(104.01)}</MultiGeometry></Placemark></Document></kml>`);
    expect(r.doiTuong).toHaveLength(1);
    expect(r.doiTuong[0]!.phanThem).toHaveLength(1);
  });
  it("diện tích, chồng lấn, cắt tính đủ mọi phần", () => {
    expect(dienTichDoiTuong(hai())).toBeCloseTo(196, 6);
    const kq = phanTichChongLan([{ id: "a", ten: "A", doiTuong: [hai()] }, { id: "b", ten: "B", doiTuong: [v(o(5, 5, 20, 5))] }]).ketQua;
    expect(kq).toHaveLength(1);
    expect(kq[0]!.dienTich).toBeCloseTo(50, 6);
    const c = xuLyKhongGian({ ten: "A", doiTuong: [hai()] }, { ten: "B", doiTuong: [v(o(5, 5, 20, 5))] }, { phep: "cat", truongGop: "", banKinh: 0, gopDem: true, boManh: 0.01 });
    expect(c.doiTuong).toHaveLength(1);
    expect(cacPhanVung(c.doiTuong[0]!)).toHaveLength(2);
    expect(c.doiTuong[0]!.thuocTinh.dien_tich_m2).toBeCloseTo(50, 4);
  });
  it("kiểm tra, sửa hình giữ nguyên số phần; tách phần ra từng đối tượng", () => {
    expect(kiemTraHinh([hai()]).loi).toEqual([]);
    const s = suaHinh([hai()]);
    expect(s.doiTuong[0]!.phanThem).toHaveLength(1);
    const t = tachPhan([hai(), v(o(50, 0, 5))]);
    expect([t.soDoi, t.doiTuong.length]).toEqual([1, 3]);
    expect(t.doiTuong[1]!.lo).toHaveLength(1);
    expect(t.doiTuong.reduce((a, d) => a + dienTichDoiTuong(d), 0)).toBeCloseTo(221, 6);
  });
});

describe("sửa đỉnh giữ ranh chung", () => {
  // A | B chung cạnh x = 10; C nằm trên, cạnh dưới thẳng suốt y = 10 (không có đỉnh tại x = 10)
  const lop = () => [v(o(0, 0, 10)), v(o(10, 0, 10)), v(o(0, 10, 20, 10)), v(o(100, 100, 5))];
  const tong = (ds: DoiTuong[]) => ds.reduce((s, d) => s + dienTichDoiTuong(d), 0);
  it("dời đỉnh chung: ba thửa cùng đổi, tổng diện tích giữ nguyên, không hở, không chồng", () => {
    const goc = lop(), r = doiDinh(goc, p(10, 10), p(11, 12), TC);
    expect(r.doi).toEqual(goc.slice(0, 3).map((d) => d.id));
    expect(r.doiTuong[3]).toBe(goc[3]);
    expect(tong(r.doiTuong)).toBeCloseTo(tong(goc), 6);
    expect(kiemTraHinh(r.doiTuong).loi).toEqual([]);
    expect(r.doiTuong[0]!.toaDo[2]).toEqual(p(11, 12));
    expect(r.doiTuong[0]!.toaDo[1]).toBe(goc[0]!.toaDo[1]); // đỉnh khác giữ đúng số cũ
  });
  it("chỉ sửa một thửa khi bỏ giữ ranh chung", () => {
    const goc = lop(), r = doiDinh(goc, p(10, 10), p(9, 9), { saiSo: 0.001, chi: goc[0]!.id });
    expect(r.doi).toEqual([goc[0]!.id]);
  });
  it("thêm đỉnh vào cạnh chung lệch độ dài", () => {
    const goc = lop(), r = themDinh(goc, p(0, 10), p(10, 10), p(5, 12), TC);
    expect(r.doi).toEqual([goc[0]!.id, goc[2]!.id]);
    expect(tong(r.doiTuong)).toBeCloseTo(tong(goc), 6);
    expect(kiemTraHinh(r.doiTuong).loi).toEqual([]);
  });
  it("xóa đỉnh; từ chối khi còn dưới 3 đỉnh", () => {
    const goc = [v([...o(0, 0, 10), p(-3, 5)])];
    expect(xoaDinh(goc, p(-3, 5), TC).doiTuong[0]!.toaDo).toHaveLength(4);
    const tg = [v([p(0, 0), p(5, 0), p(0, 5)])], r = xoaDinh(tg, p(0, 0), TC);
    expect(r.loi).toMatch(/Không xóa được/);
    expect(r.doiTuong).toBe(tg);
  });
  it("đỉnh ở lỗ và ở phần thứ hai cũng dời được", () => {
    const goc = [v(o(0, 0, 10), { phanThem: [{ toaDo: o(20, 0, 10), lo: [o(22, 2, 2)] }] })];
    const r = doiDinh(goc, p(22, 2), p(21, 1), TC);
    expect(vanhCua(r.doiTuong[0]!)[2]![0]).toEqual(p(21, 1));
  });
  it("chèn điểm trên cạnh không đổi diện tích", () => {
    const goc = [v(o(0, 0, 10))], r = chenDinhTrenCanh(goc, [p(3, 0), p(7, 0), p(5, 5)], TC);
    expect(r.doiTuong[0]!.toaDo.slice(0, 4)).toEqual([p(0, 0), p(3, 0), p(7, 0), p(10, 0)]);
  });
});

describe("tách thửa", () => {
  const L = () => v([p(0, 0), p(40, 0), p(40, 10), p(15, 10), p(15, 30), p(0, 30)], { nhan: "25", thuocTinh: { chu_dat: "x", loai: "LUK" } });
  it("theo đường vẽ: tổng diện tích đúng thửa gốc, đỉnh cũ giữ đúng số, thửa bên có đỉnh mới", () => {
    const d = L(), ben = v(o(0, -20, 40, 20)), r = tachTheoDuong(d, [p(20, -1), p(20, 11)]);
    expect(r.map((x) => dienTichDoiTuong(x)).sort((a, b) => a - b)).toEqual([expect.closeTo(200, 6), expect.closeTo(500, 6)]);
    expect(r.map((x) => x.nhan)).toEqual(["25 (1)", "25 (2)"]);
    expect(r[0]!.thuocTinh).toMatchObject({ chu_dat: "x", loai: "LUK", tach_tu: "25", dien_tich_m2: 500 });
    for (const g of d.toaDo) expect(r.some((x) => x.toaDo.some((q) => q[0] === g[0] && q[1] === g[1]))).toBe(true);
    const t = thayBangThuaCon([ben, d], d.id, r, 0.001);
    expect(t.soThuaBen).toBe(1);
    expect(t.doiTuong).toHaveLength(3);
    expect(t.doiTuong[0]!.toaDo).toHaveLength(5);
    expect(kiemTraHinh(t.doiTuong).loi).toEqual([]);
  });
  it("đường bắt đúng vào ranh vẫn cắt được; đường không đi hết thửa thì báo", () => {
    expect(tachTheoDuong(L(), [p(0, 20), p(15, 20)])).toHaveLength(2);
    expect(() => tachTheoDuong(L(), [p(5, 5), p(20, 5)])).toThrow(LoiTachThua);
  });
  it("điểm bắt lệch 1 mm vào trong cạnh không sinh đỉnh thừa; cắt qua hai đỉnh có sẵn giữ đúng số", () => {
    const r = tachTheoDuong(v(o(0, 0, 60)), [p(0.001, 20), p(30, 30), p(59.999, 45)]);
    expect(r.map((x) => x.toaDo.length)).toEqual([5, 5]);
    const c = tachTheoDuong(v(o(0, 0, 60)), [p(0, 0), p(60, 60)]);
    expect(c.map((x) => x.toaDo.length)).toEqual([3, 3]);
  });
  it("đường gấp khúc cắt thành ba phần", () => {
    const r = tachTheoDuong(v(o(0, 0, 10)), [p(-1, 5), p(5, 5), p(5, 11)].concat([]));
    expect(r).toHaveLength(2);
    expect(tachTheoDuong(v(o(0, 0, 10)), [p(3, -1), p(3, 11), p(6, 11), p(6, -1)])).toHaveLength(3);
  });
  it("thửa có lỗ và thửa nhiều phần", () => {
    const r = tachTheoDuong(v(o(0, 0, 10), { lo: [o(4, 4, 2)], phanThem: [{ toaDo: o(30, 0, 10) }] }), [p(5, -1), p(5, 11)]);
    expect(r.map((x) => dienTichDoiTuong(x).toFixed(4)).sort()).toEqual(["100.0000", "48.0000", "48.0000"]);
  });
  it("theo diện tích: ba hướng đều đúng số cần tách", () => {
    for (const huong of ["song-song", "vuong-goc-dau", "vuong-goc-cuoi"] as const) for (const canh of [0, 2, 5]) for (const F of [123.45, 400, 699.5]) {
      const d = L(), r = tachTheoDienTich(d, { dienTich: F, canh, huong });
      expect(Math.abs(r.saiSo)).toBeLessThan(0.001);
      expect(dienTichDoiTuong(r.doiTuong[0]!)).toBeCloseTo(F, 2);
      expect(r.doiTuong.reduce((s, x) => s + dienTichDoiTuong(x), 0)).toBeCloseTo(700, 4);
    }
    const r = tachTheoDienTich(L(), { dienTich: 200, canh: 0, huong: "vuong-goc-dau" }).doiTuong[0]!; // từ x = 0: bề cao 30 → đường tách x = 6,667
    expect(Math.max(...r.toaDo.map((q) => q[0])) - G[0]).toBeCloseTo(200 / 30, 5);
    expect(() => tachTheoDienTich(L(), { dienTich: 700, canh: 0, huong: "song-song" })).toThrow(/nhỏ hơn diện tích thửa/);
  });
});
