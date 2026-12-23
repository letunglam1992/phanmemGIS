/** Mặt tiền tự tìm, bản đồ tô màu theo giá, phiếu tính tiền kèm sơ đồ. */
import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { CHUA_GIA, lopGiaDat, nhomGia } from "../src/loi/gia-dat/ban-do-gia";
import { taoBangGia } from "../src/loi/gia-dat/bang-gia";
import { chiaTheoChieuSau } from "../src/loi/gia-dat/chieu-sau";
import { cachMoi, chonGiaMoi, lopMot, tinhThua, traGia, type TepGiaDat, type ThuaTien } from "../src/loi/gia-dat/tinh-tien";
import { goiYViTri, timDuongGan, timMatTien } from "../src/loi/gia-dat/vi-tri";
import { WGS84, hamDoi, type HeToaDo } from "../src/loi/he-toa-do";
import { taoLop, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { chuanBiIn, mucChuGiai } from "../src/loi/xuat/ban-in";
import { bangGoc } from "../src/loi/xuat/so-do";
import { xuatTienDatWord } from "../src/loi/xuat/tien-dat-xuat";

const he: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, E = 490000, N = 2350000, d = (ds: number[][]) => ds.map(([x, y]): ToaDo => [E + x!, N + y!]);
const duong = (id: string, ds: number[][]): DoiTuong => ({ id, loai: "duong", toaDo: d(ds), thuocTinh: {}, nhan: id }), vung = (id: string, ds: number[][]): DoiTuong => ({ id, loai: "vung", toaDo: d(ds), thuocTinh: {}, nhan: id });
const O = [[0, 0], [20, 0], [20, 50], [0, 50]];

describe("mặt tiền", () => {
  it("tim đường và mép đường, chiều vành nào cũng ra đúng cạnh giáp đường", () => {
    const tim = duong("t", [[-50, -5], [70, -5]]), mep = vung("m", [[-50, -10], [70, -10], [70, 0], [-50, 0]]);
    expect(timMatTien(d(O), tim, 5.5)).toEqual({ moc: [0, 1], dai: 20 });
    expect(timMatTien(d(O), mep, 0.5)).toEqual({ moc: [0, 1], dai: 20 });
    expect(timMatTien(d([...O].reverse()), mep, 0.5)!.moc).toEqual([2, 3]);
  });
  it("mặt tiền nhiều cạnh gộp làm một, kể cả khi vắt qua đỉnh đầu; cạnh bên không bị lấy", () => {
    const v = d([[10, 0.2], [20, 0], [20, 50], [0, 50], [0, 0]]), m = timMatTien(v, duong("t", [[-50, -4], [70, -4]]), 4.5)!;
    expect(m.moc).toEqual([4, 1]), expect(m.dai).toBeCloseTo(20.004, 2);
    // thửa hẹp 3 m nằm trong nửa bề rộng: cạnh bên đâm vào đường vẫn bị loại
    expect(timMatTien(d([[0, 0], [20, 0], [20, 3], [0, 3]]), duong("t", [[-50, -4], [70, -4]]), 7.5)!.moc).not.toEqual([1, 2]);
  });
  it("thửa góc: mỗi đường ra một mặt; đường xa thì không có", () => {
    expect(timMatTien(d(O), duong("b", [[25, -30], [25, 90]]), 5.5)!.moc).toEqual([1, 2]);
    expect(timMatTien(d(O), duong("x", [[-50, -20], [70, -20]]), 5.5)).toBeNull();
  });
  it("nối với gợi ý vị trí rồi chia lớp: đúng diện tích theo chiều sâu", () => {
    const thua = vung("A", O), lop = taoLop("ve", "ve", he, [thua, duong("Quốc lộ 6", [[-50, -5], [70, -5]])]);
    const ds = timDuongGan([{ toaDo: thua.toaDo }], he, [lop], "A"), r = goiYViTri([{ ten: "QL6", loai: "duong", cach: ds[0]!.cach, vai: "duong", rong: 10 }], true, 0.5);
    expect(r.viTri).toBe(1), expect(r.giap).toEqual([{ i: 0, nguong: 5.5 }]);
    const m = timMatTien(thua.toaDo, ds[0]!.hinh, r.giap[0]!.nguong)!.moc;
    expect(chiaTheoChieuSau([{ toaDo: thua.toaDo }], thua.toaDo[m[0]]!, thua.toaDo[m[1]]!, [20, 40]).lop).toEqual([400, 400, 200]);
  });
});

const tep = JSON.parse(readFileSync(new URL("../public/du-lieu/bang-gia-dat-son-la.json", import.meta.url), "utf8")) as TepGiaDat, bg = taoBangGia(tep.giaDat);
const tt = (x: DoiTuong, tay: string): ThuaTien => ({ id: x.id, ten: `Thửa ${x.id}`, xa: 0, dtVe: 1000, phan: [{ toaDo: x.toaDo }], he, lop: lopMot("1000"), chieuSau: false, cach: { ...cachMoi("2026-12-01"), sau: { ...chonGiaMoi("o"), tay } } });
describe("bản đồ tô màu theo giá", () => {
  it("nhóm giá phủ hết, không chồng nhau, tối đa 6 nhóm", () => {
    for (const n of [1, 2, 5, 6, 7, 13, 40]) {
      const g = Array.from({ length: n }, (_, i) => 100000 * (i + 1)), k = nhomGia([...g, ...g]);
      expect(k.length).toBe(Math.min(6, n)), expect(new Set(k.map((x) => x.mau)).size).toBe(k.length);
      for (const v of g) expect(k.filter((x) => v >= x.min && v <= x.max)).toHaveLength(1);
    }
    expect(nhomGia([])).toEqual([]);
  });
  const A = vung("A", O), B = vung("B", [[20, 0], [40, 0], [40, 50], [20, 50]]), C = vung("C", [[40, 0], [60, 0], [60, 50], [40, 50]]);
  it("lớp mới đúng hình, đúng giá, có chú giải khi in; cập nhật giữ mã lớp", () => {
    const l = taoLop("ve", "ve", he, [A, B, C]), da = { lop: [l], heLamViec: he, tienDat: { thua: [tt(A, "500000"), tt(B, "900000"), tt(C, "")], theo: "" } };
    const g = lopGiaDat(da, bg, tep), bang = g.kieu.mauTheo!.bang;
    expect(g.doiTuong.map((x) => [x.toaDo, x.thuocTinh.gia_dat, x.thuocTinh.muc_gia])).toEqual([[A.toaDo, 500000, "500.000 đ/m²"], [B.toaDo, 900000, "900.000 đ/m²"], [C.toaDo, "", CHUA_GIA]]);
    expect(g.doiTuong[0]!.thuocTinh.tien_du_tru).toBe(tinhThua(bg, tep.nghiaVu, tep.phi, da.tienDat.thua[0]!).tong);
    expect(new Set(g.doiTuong.map((x) => bang[x.thuocTinh.muc_gia as string])).size).toBe(3);
    const moi = lopGiaDat({ ...da, lop: [l, g] }, bg, tep, { ...g, kieu: { ...g.kieu, doDucNen: 0.3 } });
    expect([moi.id, moi.kieu.doDucNen, moi.doiTuong.length]).toEqual([g.id, 0.3, 3]);
    expect(traGia(bg, da.tienDat.thua[0]!, "sau")!.gia).toBe(500000);
    // chú giải bản in xếp theo giá tăng dần dù thứ tự thửa khác
    const nguoc = lopGiaDat({ ...da, lop: [{ ...l, doiTuong: [C, B, A] }] }, bg, tep);
    const cg = mucChuGiai(chuanBiIn([nguoc], { kho: "A4", ngang: false, tyLe: 1000, tam: [E + 30, N + 25], he, tieuDe: "", luoi: null, nhan: true, chuGiai: true, khungTen: {} } as never).lop);
    expect(cg[0]!.muc.map((x) => x.ten)).toEqual(["500.000 đ/m²", "900.000 đ/m²", CHUA_GIA]);
  });
  it("lớp kinh vĩ độ đổi về hệ phẳng đang làm việc; không có thửa trên bản vẽ thì báo", () => {
    const f = hamDoi(he, WGS84), l = taoLop("k", "kml", WGS84, [{ ...A, toaDo: A.toaDo.map((p) => f(p)) }]), da = { lop: [l], heLamViec: he, tienDat: { thua: [tt(A, "500000")], theo: "" } };
    const g = lopGiaDat(da, bg, tep);
    expect(g.he).toEqual(he);
    g.doiTuong[0]!.toaDo.forEach((p, i) => (expect(p[0]).toBeCloseTo(A.toaDo[i]![0], 2), expect(p[1]).toBeCloseTo(A.toaDo[i]![1], 2)));
    expect(() => lopGiaDat({ ...da, lop: [] }, bg, tep)).toThrow(/bản vẽ/);
  });
});

describe("phiếu Word", () => {
  it("có mục sơ đồ, bảng tọa độ cho đúng thửa; không truyền thì như cũ", () => {
    const A = vung("A", O), k = tinhThua(bg, tep.nghiaVu, tep.phi, tt(A, "500000")), t = { duAn: "x", ngayLap: new Date(2026, 11, 23), tenXa: bg.D.xa, bangGia: bg.D.vanBan, ghiChuChung: "gc", dienTichTheo: "đo" };
    const chu = (u: Uint8Array) => strFromU8(unzipSync(u)["word/document.xml"]!).replace(/<[^>]+>/g, "|");
    const co = chu(xuatTienDatWord([k], t, [["A", [bangGoc(A, "goc")]]])), khong = chu(xuatTienDatWord([k], t));
    expect(co).toContain("6. Sơ đồ, tọa độ góc thửa"), expect(co).toContain("2350050,000"), expect(co).toContain("490020,000");
    expect(khong).not.toContain("Sơ đồ, tọa độ");
  });
});
