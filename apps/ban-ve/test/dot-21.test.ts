/** 1.1: hình dạng gọn, gửi giữa các luồng, tệp dự án BVTD3. */
import { describe, expect, it } from "vitest";
import { boDemGoi, dongGoi, doiToaDoDs, gonDoiTuong, gonLop, gonNeuNang, khungCua, moGoi, soDinhCua, viCua } from "../src/loi/hinh-gon";
import { dienTichDoiTuong, khungBao, moiToaDo, taoLop, vanhCua, type DoiTuong, type DuAn, type ToaDo } from "../src/loi/kieu";
import { locLo, loSangDoiTuong, giaiMaXa, lopXaGon, maHoaXa, type LoRung, type MoTaLopGoi } from "../src/loi/rung/goi-du-lieu";
import { docDuAn, duAnMoi, ghiDuAn } from "../src/loi/du-an";
import { lamPhang } from "../src/nen/chieu";
import { WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import { theoMauCad, theoMauMif, type DocMif } from "../src/loi/nhap/lop-tu-tep";
import type { KetQuaNhapCad } from "../src/loi/nhap/cad";

let hat = 7;
const ngau = () => ((hat = (hat * 16807) % 2147483647) / 2147483647);
const tron = (x: number, y: number, r: number, n: number, k: number, kin = false): ToaDo[] => {
  const v = Array.from({ length: n }, (_, i): ToaDo => [Math.round((x + r * Math.cos((i / n) * 6.283)) * k) / k, Math.round((y + r * Math.sin((i / n) * 6.283)) * k) / k]);
  return kin ? [...v, [...v[0]!] as ToaDo] : v;
};
const dsMau = (k: number, x0 = 500_000, y0 = 2_350_000, r = 200): DoiTuong[] => [
  { id: "a", loai: "vung", toaDo: tron(x0, y0, r, 40, k), thuocTinh: { ten: "A", so: 1 }, nhan: "A" },
  { id: "b", loai: "vung", toaDo: tron(x0 + 3 * r, y0, r, 30, k), lo: [tron(x0 + 3 * r, y0, r / 4, 9, k), tron(x0 + 3.5 * r, y0, r / 8, 5, k)], phanThem: [{ toaDo: tron(x0, y0 + 3 * r, r / 2, 12, k), lo: [tron(x0, y0 + 3 * r, r / 6, 6, k)] }, { toaDo: tron(x0, y0 - 3 * r, r / 3, 7, k) }], thuocTinh: {} },
  { id: "c", loai: "duong", toaDo: tron(x0, y0, r, 5, k), thuocTinh: { t: "x" } },
  { id: "d", loai: "diem", toaDo: [[x0, y0]], thuocTinh: { t: "x" }, nhan: "1" },
];

describe("hình gọn", () => {
  it.each([["cm", 100], ["mm", 1000], ["0,1 mm", 10_000]])("đọc lại đúng từng số, lưới %s", (_t, k) => {
    const ds = dsMau(k), g = gonDoiTuong(ds);
    expect(viCua(g[1]!)!.k.so).toBeInstanceOf(Int32Array);
    expect(g).toEqual(ds);
    expect(JSON.stringify(g)).toBe(JSON.stringify(ds.map(({ id, loai, toaDo, lo, phanThem, thuocTinh, nhan }) => ({ id, loai, toaDo, lo, phanThem, thuocTinh, nhan }))));
    expect(structuredClone(g)).toEqual(ds);
    expect(viCua({ ...g[0]! })).toBeUndefined();
    expect("lo" in g[0]!).toBe(false);
    expect(g.map(soDinhCua)).toEqual(ds.map((d) => vanhCua(d).flat().length));
    expect(g.map(khungCua)).toEqual(ds.map((d) => khungBao(moiToaDo(d))));
    expect(g.map(dienTichDoiTuong)).toEqual(ds.map(dienTichDoiTuong));
    expect(lamPhang(g)).toEqual(lamPhang(ds));
  });
  it("số lẻ bất kỳ giữ nguyên từng bit (số thực)", () => {
    const ds = dsMau(100).map((d) => ({ ...d, toaDo: d.toaDo.map(([x, y]): ToaDo => [x + ngau(), y - ngau() / 7]) })), g = gonDoiTuong(ds);
    expect(viCua(g[0]!)!.k.so).toBeInstanceOf(Float64Array);
    expect(g).toEqual(ds);
  });
  it("kinh, vĩ độ 7 số lẻ và tọa độ âm", () => {
    for (const ds of [dsMau(1e7, 103.9, 21.3, 0.01), dsMau(1000, -500, -20, 7)]) expect(gonDoiTuong(ds)).toEqual(ds);
  });
  it("chỉ làm gọn lớp nặng, và lớp của xã", () => {
    const ds = dsMau(100), l = taoLop("x", "ve", WGS84, ds);
    expect(gonNeuNang(ds)).toBe(ds);
    expect(gonLop(l)).toBe(l);
    const x = { ...l, tenTep: "rung-xa:1:ranh" }, ds2 = [...ds];
    expect(viCua(gonLop({ ...x, doiTuong: ds2 }).doiTuong[0]!)).toBeTruthy();
    const nang = Array.from({ length: 60 }, (_, i): DoiTuong => ({ id: `n${i}`, loai: "vung", toaDo: tron(i * 1000, 0, 400, 1000, 100), thuocTinh: {} })), g = gonNeuNang(nang);
    expect(viCua(g[3]!)).toBeTruthy();
    // sửa một đối tượng: các đối tượng khác không đổi tham chiếu
    const sua = g.map((d, i) => (i === 3 ? { ...d, nhan: "moi" } : d));
    expect(gonNeuNang(sua)).toBe(sua);
  });
  it("gói gửi giữa các luồng: kết quả như dữ liệu gốc, kho dùng chung chỉ gửi một lần", () => {
    const ds = dsMau(100), g = gonDoiTuong(ds), goi = dongGoi([{ lop: { doiTuong: g, ten: "l" } }, [{ doiTuong: g }]] as unknown[]);
    expect(boDemGoi(goi).size).toBe(2);
    const lai = moGoi(structuredClone(goi)) as [{ lop: { doiTuong: DoiTuong[] } }, { doiTuong: DoiTuong[] }[]];
    expect(lai[0].lop.doiTuong).toEqual(ds);
    expect(viCua(lai[0].lop.doiTuong[0]!)!.k).toBe(viCua(lai[1][0]!.doiTuong[1]!)!.k);
    // chỉ một phần nhỏ của kho: gửi phần đó thôi
    const it = structuredClone(dongGoi([g[3]!, { id: "p", loai: "diem", toaDo: [[1, 2]], thuocTinh: {} } as DoiTuong]));
    const m = moGoi(it);
    expect(m[0]).toEqual(ds[3]);
    expect(viCua(m[0]!)!.k.so.length).toBe(2);
    expect(m[1]!.toaDo).toEqual([[1, 2]]);
  });
  it("tham số đầu là chữ vẫn gói được (xuất bản vẽ, bảng tọa độ)", () => {
    const ds = dsMau(100), goi = dongGoi(["dgn", "ten", [{ doiTuong: gonDoiTuong(ds) }], null] as unknown[]);
    expect(boDemGoi(goi).size).toBe(2);
    expect(JSON.stringify(goi)).toContain("__gon");
    expect((moGoi(structuredClone(goi)) as [string, string, { doiTuong: DoiTuong[] }[]])[2][0]!.doiTuong).toEqual(ds);
  });
  it("đổi hệ trên hình gọn cho đúng số như đổi từng đỉnh", () => {
    const f = ([x, y]: ToaDo): ToaDo => [x * 1.000001 + y / 3, y - x / 7], ds = dsMau(100), a = doiToaDoDs(ds, f), b = doiToaDoDs(gonDoiTuong(ds), f);
    expect(b).toEqual(a);
    expect(viCua(b[0]!)).toBeTruthy();
  });
});

describe("lớp của xã ở dạng gọn", () => {
  it("cùng nội dung với cách dựng cũ: đa phần, lỗ, điểm, đường, lọc, nhãn", () => {
    const kin = (x: number, y: number, r: number, n: number) => tron(x, y, r, n, 100, true);
    const lo: LoRung[] = [
      { phan: [[kin(0, 0, 10, 9)], [kin(100, 0, 50, 20), kin(100, 0, 8, 6)]], thuocTinh: { nhom: 1, tk: "12", khoanh: "3" } },
      { phan: [[[[5, 5]]]], thuocTinh: { nhom: 2, ten: "điểm" } },
      { phan: [[[[0, 0], [10, 0], [10, 20]]], [[[3, 3], [4, 4]]], [[[9, 9]]]], thuocTinh: { nhom: 1, hinh: "duong" } },
      { phan: [[[[0, 0], [1, 1]]]], thuocTinh: { nhom: 1 } },
      { phan: [[tron(300, 300, 20, 12, 100)]], thuocTinh: { nhom: 3, tk: "", lo_rs: "a" } },
    ];
    const khoi = maHoaXa(lo, ["nhom", "tk", "khoanh", "lo_rs", "ten", "hinh"]);
    const L = (ma: string, them: Partial<MoTaLopGoi> = {}): MoTaLopGoi => ({ ma, ten: ma, tenNgan: ma, truongMau: "nhom", bang: {}, ...them });
    const lop = [L("tat"), L("loc", { loc: { truong: "nhom", giaTri: [1] } }), L("nguoc", { loc: { truong: "nhom", giaTri: [1], nguoc: true }, truongNhan: ["ten"] })];
    const moi = lopXaGon(khoi, lop.map((l) => ({ l, tienTo: `x${l.ma}` })));
    lop.forEach((l, i) => expect(moi[i]).toEqual(loSangDoiTuong(locLo(giaiMaXa(khoi), l), `x${l.ma}`, l.truongNhan)));
    expect(viCua(moi[0]![0]!)!.k).toBe(viCua(moi[1]![0]!)!.k);
  });
});

describe("tệp dự án BVTD3", () => {
  it("ghi, đọc lại đúng; đối tượng lệch lưới vẫn đúng từng bit; tệp hỏng thì báo", async () => {
    const le: DoiTuong = { id: "le", loai: "vung", toaDo: [[1 / 3, 2 / 7], [5.123456789, 0.1], [7, 9]], thuocTinh: { s: "x" } };
    const da = { ...duAnMoi("A"), lop: [taoLop("1", "ve", WGS84, [...gonDoiTuong(dsMau(100)), le]), taoLop("2", "ve", null, dsMau(1000)), taoLop("3", "ve", WGS84, dsMau(1e7, 103.9, 21.3, 0.01)), taoLop("4", "ve", WGS84, [])] };
    const u8 = await ghiDuAn(da, 1);
    expect(new TextDecoder().decode(u8.subarray(0, 5))).toBe("BVTD3");
    const { suaLuc: _a, ...lai } = await docDuAn(u8), { suaLuc: _b, ...goc } = da;
    expect(lai).toEqual(goc);
    await expect(docDuAn(u8.subarray(0, u8.length - 40))).rejects.toThrow(/hỏng/);
    const doi = u8.slice();
    doi[doi.length - 30]! ^= 0x55;
    await expect(docDuAn(doi)).rejects.toThrow(/hỏng/);
    await expect(docDuAn(new TextEncoder().encode("BVTD9\nxxxxxxxx"))).rejects.toThrow(/mới hơn/);
  });
  it("đọc tệp BVTD2 do bản 1.0 ghi", async () => {
    const u8 = Uint8Array.from(atob("QlZURDIK8gAAAMXH1bFvUdFeGvfWtPJarryBVu25SAtU6shWMOKNUZaSH4sIABzwLGsAA7VQS27CMBC9CppuTTQ2UYW8jLprllEXrVhYYBKrwY4a3C6inKRLbgGn4SY8AxKCPZKl0Xt6n/EM1DXO+sJ40lLQ1mJScdzv/ERmTIIaW5rNh7NL0j62LSQmlBGIFKvXqVRTlhWzPr+MmT9h6qO516i8kqyl0nmezWbzpGlDR/prILeCToK4dJfHw383SdjXMSTm157XID3AYxyYv7qf5zQKWgVXQVQjaAENPkJ6+xOtoG9nY3JsDAa9rNfYjJNlaXxTmJAco7i2q4f2hJ/fDk8f3puATFy+D2+3OCV4MZ4AYb0+IpsBAAAdAQAAVuwf6ki+qlzh2aDUuSkaYP6l1nGH/CvrS0547ebEPFUfiwgAHPAsawADXZBNTsMwEIWvgmZtRuOJf+IsEUforvIikIpEKg6LlE3lI3ECTsNNGCcOVPVq5rP93tO7whk6UjAs0B2vMA3QQQ8KznM/yfh5SW+yLXP/PMuDoyUiS4qbMlBUK2CPxBszjOQFmxCCD6hDxRaNq9gS2iog/3bqPDZFQ2bHqAsuL7RB3W7YirSt2LRIesOtQ2piLIlLwPWadoM9ITH6igyyrp7BY6i5BdsivmIrRrsAeh2L+sfYp8N4el9b+qvDKJZPjI6VCJT5kZCtLL4pi8Ygvmg4xiwiy3iZXw9TGqETkVOSgpfx5/urf9CQs6r1v/zXP0zieFM/YXN3FKG7OyXurVNWkCS9yD1BjvkXz+Tpc/IBAAA="), (c) => c.charCodeAt(0));
    const { suaLuc: _a, ...lai } = await docDuAn(u8), { suaLuc: _b, ...goc } = JSON.parse('{"phienBan":1,"ten":"Bản 1.0","heLamViec":null,"taoLuc":"2026-12-01T00:00:00.000Z","suaLuc":"x","lop":[{"id":"1","ten":"Lớp 1","nguon":"ve","he":{"loai":"wgs84"},"doiTuong":[{"id":"a","loai":"vung","toaDo":[[500050,2350000],[500027.02,2350042.07],[499979.19,2350045.46],[499950.5,2350007.06],[499967.32,2349962.16],[500014.18,2349952.05],[500048.01,2349986.03]],"lo":[[[500005,2350000],[500002.7,2350004.21],[499997.92,2350004.55],[499995.05,2350000.71]]],"phanThem":[{"toaDo":[[4,2],[2.62,4.52],[-0.25,4.73],[-1.97,2.42]]}],"thuocTinh":{"ten":"thửa 1"}},{"id":"b","loai":"diem","toaDo":[[0.3333333333333333,0.6666666666666666]],"thuocTinh":{},"nhan":"B"}],"hien":true,"kieu":{"mau":"#ff0000"},"canhBao":[]},{"id":"2","ten":"Lớp 2","nguon":"ve","he":{"loai":"wgs84"},"doiTuong":[],"hien":true,"kieu":{"mau":"#ff0000"},"canhBao":[]}]}') as DuAn;
    expect(new TextDecoder().decode(u8.subarray(0, 5))).toBe("BVTD2");
    expect(lai).toEqual(goc);
  });
});

describe("áp dụng khai báo cho các tệp còn lại", () => {
  const he: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 } as HeToaDo;
  const kq = (x: number, y: number) => ({ doiTuong: dsMau(100, x, y).map((d) => ({ ...d, lop: "L" })), canhBao: [], thongTin: { donVi: "m", soPhanTu: 4 } }) as unknown as KetQuaNhapCad;
  const mif = (heGoc: HeToaDo | null, goc?: string, ds = dsMau(100)) => ({ l: { tenLop: "x" }, r: { doiTuong: ds, cot: [{ ten: "so" }], soBanGhi: 4, maHoa: "utf-8", canhBao: [], ...(heGoc || goc ? { coordSys: { he: heGoc, goc, ghiChu: [] } } : {}) } }) as unknown as DocMif;
  it("bản vẽ: tọa độ hợp thì mở, lệch hệ thì trả null để hỏi riêng", () => {
    const m = { he, tach: false, boChu: false };
    const l = theoMauCad("a.dgn", "dgn" as never, kq(500_000, 2_350_000), m, 0)!;
    expect(l).toHaveLength(1);
    expect(l[0]!.he).toEqual(he);
    expect(theoMauCad("a.dgn", "dgn" as never, kq(103.9, 21.3), m, 0)).toBeNull();
  });
  it("bản đồ: hệ ghi trong tệp được giữ; hệ ghi mà không đọc được thì hỏi, không lấy hệ của tệp khác", () => {
    const m = { he: WGS84, cotNhan: "so" };
    expect(theoMauMif("a.mif", [mif(he)], m, false, 0)![0]!.he).toEqual(he);
    expect(theoMauMif("a.mif", [mif(null, "CoordSys lạ")], m, false, 0)).toBeNull();
    expect(theoMauMif("a.mif", [mif(he), mif(WGS84)], m, false, 0)).toBeNull();
    const l = theoMauMif("a.mif", [mif(null)], { he, cotNhan: "so" }, false, 0)!;
    expect(l[0]!.he).toEqual(he);
    expect(l[0]!.doiTuong[0]!.nhan).toBe("1");
  });
});
