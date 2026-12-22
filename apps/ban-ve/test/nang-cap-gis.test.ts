/** Hồi quy cho đợt kiểm toán: vùng tự cắt, diện tích không trùng, nhận dạng datum, tệp cắt cụt, kiểm tra/sửa hình, xử lý không gian, bảng thuộc tính. */
import { describe, expect, it } from "vitest";
import { phanTichChongLan, TUY_CHON_MAC_DINH } from "../src/loi/phan-tich/chong-lan";
import { dungHinh, lamHopLe, loiHinh, vungHopLe } from "../src/loi/phan-tich/hinh-hoc";
import { kiemTraHinh, suaHinh } from "../src/loi/phan-tich/kiem-tra-hinh";
import { duongThanhVung, xuLyKhongGian } from "../src/loi/phan-tich/xu-ly";
import { docWkt, ghiWkt } from "../src/loi/wkt";
import { hamDoi, type HeToaDo } from "../src/loi/he-toa-do";
import { kiemTraCatCut } from "../src/loi/nhap/dwg";
import { docKml } from "../src/loi/nhap/kml";
import { tenTruongNgan, geojsonTam } from "../src/loi/xuat/gis";
import { lapBang, loc, sangSo, sapXep, thongKe, mauTheoTruong } from "../src/loi/bang-thuoc-tinh";
import { dienTichVanh, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { HAM } from "../src/nen/ham-nen";
import { taoLop, veDinhGoc } from "../src/loi/kieu";

const E = 480000, N = 2350000;
let dem = 0;
const vung = (td: ToaDo[], tt: DoiTuong["thuocTinh"] = {}, lo?: ToaDo[][]): DoiTuong => ({ id: `d${++dem}`, loai: "vung", toaDo: td.map(([x, y]) => [E + x, N + y]), ...(lo ? { lo: lo.map((v) => v.map(([x, y]): ToaDo => [E + x, N + y])) } : {}), thuocTinh: tt });
const vuong = (x: number, y: number, c: number, tt = {}) => vung([[x, y], [x + c, y], [x + c, y + c], [x, y + c]], tt);
const VN: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };

describe("vùng tự cắt", () => {
  it("hình nơ giữ đủ hai thùy (buffer 0 chỉ giữ một)", () => {
    const no = vung([[0, 0], [100, 100], [100, 0], [0, 100]]);
    expect(loiHinh(dungHinh(no)!)?.loai).toMatch(/intersection/i);
    expect(lamHopLe(no)!.getArea()).toBeCloseTo(5000, 6);
  });
  it("gai không làm mất vùng; lỗ vẫn là lỗ", () => {
    expect(vungHopLe(vung([[0, 0], [10, 0], [10, 10], [5, 10], [5, 12], [5, 10], [0, 10]])).g!.getArea()).toBeCloseTo(100, 6);
    expect(vungHopLe(vung([[0, 0], [100, 100], [100, 0], [0, 100]], {}, [[[90, 45], [95, 45], [95, 55], [90, 55]]])).g!.getArea()).toBeCloseTo(4950, 6);
  });
  it("chồng lấn: nêu tên đối tượng tự cắt, diện tích đủ", () => {
    const r = phanTichChongLan([{ id: "a", ten: "A", doiTuong: [vung([[0, 0], [100, 100], [100, 0], [0, 100]], { ten: "Thửa 5" })] }, { id: "b", ten: "B", doiTuong: [vuong(-10, -10, 200)] }] as never, { ...TUY_CHON_MAC_DINH, phamVi: null });
    expect(r.ketQua[0]!.dienTich).toBeCloseTo(5000, 4);
    expect(r.thongKe.canhBao.join()).toContain("Thửa 5");
  });
});

it("tổng diện tích chồng lấn: mỗi chỗ tính một lần", () => {
  const r = phanTichChongLan([{ id: "a", ten: "A", doiTuong: [vuong(0, 0, 10)] }, { id: "b", ten: "B", doiTuong: [vuong(0, 0, 10), vuong(5, 0, 10)] }] as never, { ...TUY_CHON_MAC_DINH, phamVi: null });
  expect(r.thongKe.tongDienTichChongLan).toBeCloseTo(150, 6);
  expect(r.thongKe.dienTichKhongTrung).toBeCloseTo(100, 6);
});

describe("hệ tọa độ trong WKT", () => {
  const cs = (d: string, lon: number, k: number, fe = 500000) => `PROJCRS["x",BASEGEOGCRS["g",DATUM["${d}",ELLIPSOID["WGS 84",6378137,298.257223563]]],CONVERSION["c",METHOD["Transverse Mercator"],PARAMETER["Latitude of natural origin",0],PARAMETER["Longitude of natural origin",${lon}],PARAMETER["Scale factor at natural origin",${k}],PARAMETER["False easting",${fe}],PARAMETER["False northing",0]]]`;
  it("EPSG:3405 là VN-2000, không phải WGS-84", () => expect(docWkt(cs("Vietnam 2000", 105, 0.9996))!.he).toEqual({ loai: "VN2000", kinhTuyenTruc: 105, mui: 6 }));
  it("WGS-84 giữ cách đọc cũ; datum lạ không tự nhận", () => {
    expect(docWkt(cs("World Geodetic System 1984", 105, 0.9996))).toBeNull();
    expect(docWkt(cs("Unknown based on WGS 84 ellipsoid", 104, 0.9999))!.he).toBeNull();
  });
  it("VN-2000 phép chiếu lạ → yêu cầu khai báo", () => expect(docWkt(cs("VN-2000", 104, 1))!.he).toBeNull());
  it("ghi rồi đọc lại đúng mọi kinh tuyến trục", () => {
    for (const he of [VN, { loai: "VN2000", kinhTuyenTruc: 107.75, mui: 3 }, { loai: "VN2000", kinhTuyenTruc: 105, mui: 6 }, { loai: "VN2000_DIA_LY" }] as HeToaDo[]) expect(docWkt(ghiWkt(he)!)!.he).toEqual(he);
  });
});

it("đổi kinh tuyến trục cùng datum: khứ hồi dưới 0,01 mm", () => {
  const he2: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 105, mui: 6 };
  const p: ToaDo = [E + 12345.678, N + 9876.543], q = hamDoi(he2, VN)(hamDoi(VN, he2)(p));
  expect(Math.hypot(q[0] - p[0], q[1] - p[1])).toBeLessThan(1e-5);
});

describe("tệp hỏng", () => {
  it("DWG 2000 có phần nằm ngoài tệp → báo, không đọc tiếp", () => {
    const u = new Uint8Array(200), v = new DataView(u.buffer);
    u.set(new TextEncoder().encode("AC1015"));
    v.setInt32(0x15, 3, true);
    for (let i = 0; i < 3; i++) (v.setInt32(0x19 + i * 9 + 1, 100, true), v.setInt32(0x19 + i * 9 + 5, i === 2 ? 5000 : 10, true));
    expect(() => kiemTraCatCut(u)).toThrow(/cắt cụt/);
    v.setInt32(0x19 + 2 * 9 + 5, 50, true);
    expect(() => kiemTraCatCut(u)).not.toThrow();
  });
  it("KML cắt cụt → lỗi hoặc cảnh báo tiếng Việt", () => {
    const k = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>a</name><Point><coordinates>104,21</coordinates></Point></Placemark>`;
    let s = "";
    try { s = docKml(k).canhBao.join(); } catch (e) { s = (e as Error).message; }
    expect(s).toMatch(/cắt cụt/);
    expect(docKml(`${k}</Document></kml>`).canhBao.join()).not.toMatch(/cắt cụt/);
  });
  it("DXF thiếu EOF → cảnh báo", async () => {
    const d = "0\nSECTION\n2\nENTITIES\n0\nPOINT\n8\nA\n10\n1.0\n20\n2.0\n0\nPOINT\n8\nA\n10\n3.0\n20\n4.0\n";
    const r = (await HAM.nhapTep("x.dxf", new TextEncoder().encode(d))) as { kq: { doiTuong: unknown[]; canhBao: string[] } };
    expect(r.kq.canhBao[0]).toMatch(/CẮT CỤT/);
    expect(r.kq.doiTuong).toHaveLength(1);
  });
  it("DXF: POINT (mốc, điểm đo) không bị bỏ âm thầm; DEFPOINTS bỏ", async () => {
    const pt = (l: string, x: number) => `0\nPOINT\n8\n${l}\n10\n${x}\n20\n2.5\n`;
    const r = (await HAM.nhapTep("x.dxf", new TextEncoder().encode(`0\nSECTION\n2\nENTITIES\n${pt("MOC", 1.25)}${pt("DEFPOINTS", 9)}0\nENDSEC\n0\nEOF\n`))) as { kq: { doiTuong: DoiTuong[] } };
    expect(r.kq.doiTuong.map((d) => [d.loai, d.toaDo[0]])).toEqual([["diem", [1.25, 2.5]]]);
  });
});

describe("kiểm tra và sửa hình", () => {
  const ds = () => [
    vuong(0, 0, 10, { so: 1 }),
    vung([[10, 10], [0, 10], [0, 0], [10, 0]]), // trùng thửa 1, khác đỉnh đầu và chiều
    vuong(9, 0, 10), // chồng 1 m
    vung([[100, 0], [200, 100], [200, 0], [100, 100]]),
    vung([[300, 0], [310, 0], [310, 0.0005], [310, 10], [300, 10]]),
    { id: "hong", loai: "diem", toaDo: [[NaN, 1]], thuocTinh: {} } as DoiTuong,
  ];
  it("phát hiện đúng từng loại", () => {
    const r = kiemTraHinh(ds(), {});
    expect(r.theoLoai).toEqual({ TRUNG_DOI_TUONG: 1, CHONG_TRONG_LOP: 1, TU_CAT: 1, DINH_TRUNG: 1, TOA_DO_HONG: 1 });
    expect(r.loi.find((l) => l.loai === "CHONG_TRONG_LOP")!.giaTri).toBeCloseTo(10, 6);
  });
  it("khe hở báo, lỗ có sẵn không báo", () => {
    const vanh = [vung([[0, 0], [30, 0], [30, 10], [0, 10]]), vung([[0, 20], [30, 20], [30, 30], [0, 30]]), vung([[0, 10], [14, 10], [14, 20], [0, 20]]), vung([[16, 10], [30, 10], [30, 20], [16, 20]])];
    expect(kiemTraHinh(vanh, {}).theoLoai).toEqual({ KHE_HO: 1 });
    expect(kiemTraHinh([vung([[0, 0], [30, 0], [30, 30], [0, 30]], {}, [[[5, 5], [8, 5], [8, 8], [5, 8]]]), vuong(30, 0, 30)], {}).loi).toEqual([]);
  });
  it("sửa ra lớp mới, đầu vào không đổi, kiểm lại hết lỗi sửa được", () => {
    const v = ds(), goc = JSON.stringify(v), r = suaHinh(v);
    expect(JSON.stringify(v)).toBe(goc);
    expect(Object.keys(kiemTraHinh(r.doiTuong, {}).theoLoai)).toEqual(["CHONG_TRONG_LOP"]);
    expect(r.doiTuong.filter((d) => d.phanThem?.length === 1)).toHaveLength(1); // hình nơ → một vùng hai phần
  });
  it("lớp kinh/vĩ độ: thửa cách nhau vài mét không bị coi là trùng", () => {
    const o = (x: number): DoiTuong => ({ id: `g${x}`, loai: "vung", toaDo: [[104 + x, 21], [104.00002 + x, 21], [104.00002 + x, 21.00002], [104 + x, 21.00002]], thuocTinh: {} });
    expect(suaHinh([o(0), o(0.00003)], 0.001, true).doiTuong).toHaveLength(2);
  });
});

describe("xử lý không gian", () => {
  const A = { ten: "A", doiTuong: [vuong(0, 0, 10, { so: "007", loai: "ODT" }), vuong(10, 0, 10, { so: "8", loai: "ODT" })] };
  const B = { ten: "B", doiTuong: [vuong(5, 0, 10, { loai: "RPH" })] };
  const dt = (r: { dienTichRa: number }) => r.dienTichRa;
  it("cắt + trừ = diện tích gốc; giao giữ thuộc tính hai lớp không ghi đè", () => {
    expect(dt(xuLyKhongGian(A, B, { phep: "cat", boManh: 0 }))).toBeCloseTo(100, 6);
    expect(dt(xuLyKhongGian(A, B, { phep: "tru", boManh: 0 }))).toBeCloseTo(100, 6);
    const g = xuLyKhongGian(A, B, { phep: "giao", boManh: 0 });
    expect(g.doiTuong[0]!.thuocTinh).toMatchObject({ so: "007", loai: "ODT", loai_2: "RPH" });
  });
  it("trừ: vùng tự cắt nằm ngoài lớp B vẫn đủ diện tích", () => {
    const r = xuLyKhongGian({ ten: "A", doiTuong: [vung([[100, 0], [200, 100], [200, 0], [100, 100]])] }, B, { phep: "tru", boManh: 0 });
    expect([r.dienTichVao, r.dienTichRa]).toEqual([5000, 5000]);
  });
  it("gộp theo trường; vùng đệm; báo khi lớp B không có vùng", () => {
    const g = xuLyKhongGian(A, null, { phep: "gop", truongGop: "loai", boManh: 0 });
    expect(g.doiTuong).toHaveLength(1);
    expect(g.doiTuong[0]!.thuocTinh.so_doi_tuong).toBe(2);
    expect(dt(xuLyKhongGian(B, null, { phep: "dem", banKinh: -1, boManh: 0 }))).toBeCloseTo(64, 6);
    expect(() => xuLyKhongGian(A, { ten: "D", doiTuong: [] }, { phep: "cat", boManh: 0 })).toThrow(/không có vùng/);
  });
  it("đường khép kín → vùng, đường hở giữ nguyên", () => {
    const k: DoiTuong = { id: "k", loai: "duong", toaDo: [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], thuocTinh: {} };
    const r = duongThanhVung([k, { ...k, toaDo: k.toaDo.slice(0, 4) }], 0.01);
    expect(r.soDoi).toBe(1);
    expect(dienTichVanh(r.doiTuong[0]!.toaDo)).toBe(100);
  });
  it("hai lớp cùng hệ: tính trên hệ đó dù hệ làm việc khác, tọa độ không đổi", () => {
    const r = HAM.xuLyLop(taoLop("A", "ve", VN, A.doiTuong), taoLop("B", "ve", VN, B.doiTuong), { loai: "UTM", mui: 48 }, { phep: "tru", boManh: 0, khepDuong: null });
    expect(r.he).toEqual(VN);
    expect(r.doiTuong[0]!.toaDo.some((p) => p[0] === E && p[1] === N)).toBe(true);
  });
});

describe("bảng thuộc tính, xuất GIS", () => {
  const ds = [vuong(0, 0, 10, { ma: "007", dt: 5 }), vuong(0, 0, 20, { ma: "7", dt: 12 }), vuong(0, 0, 5, { dt: "x" })];
  const { dong, cot } = lapBang(ds, VN, null);
  it("lọc, sắp xếp, thống kê", () => {
    expect(loc(dong, cot, "", { cot: "ma", phep: "=", gt: "7" })).toHaveLength(1);
    expect(loc(dong, cot, "", { cot: "ma", phep: "trong", gt: "" })).toHaveLength(1);
    expect(loc(dong, cot, "", { cot: "@dien-tich", phep: ">=", gt: "100" })).toHaveLength(2);
    expect(sapXep(dong, "ma", false).map((r) => r.d.thuocTinh.ma)).toEqual(["007", "7", undefined]);
    expect(thongKe(dong, "ma", "dt").reduce((s, n) => s + n.dienTich, 0)).toBeCloseTo(525, 6);
    expect(thongKe(dong, "ma", "dt").find((n) => n.gt === "")).toMatchObject({ tong: 0, thieu: 1 });
    expect(Object.keys(mauTheoTruong(dong, "ma").mauTheo.bang)).toHaveLength(3);
  });
  it("số kiểu Việt Nam", () => expect(["1.234,5", "1234.5", "1,234.5", "0,01", "abc", ""].map(sangSo)).toEqual([1234.5, 1234.5, 1234.5, 0.01, null, null]));
  it("tên trường rút gọn không trùng; mã dạng chữ không thành số; cột lẫn chữ–số ghi chữ", () => {
    const m = [...tenTruongNgan(["Tên chủ sử dụng", "Tên chủ sứ", "2023"]).values()];
    expect(m).toEqual(["Ten_chu_su", "Ten_chu__1", "F2023"]);
    const f = JSON.parse(geojsonTam(ds)).features;
    expect(f[0].properties).toEqual({ ma: "007", dt: "5" });
  });
});

it("bắt điểm: trả đúng tọa độ gốc của đỉnh, điểm xa giữ nguyên", () => {
  const l = taoLop("A", "ve", VN, [vuong(0.123456, 0, 10)]);
  expect(veDinhGoc([[E + 0.1245, N - 0.0005], [E + 5, N + 5]], [l], 0.01)).toEqual([l.doiTuong[0]!.toaDo[0], [E + 5, N + 5]]);
});

it("dò vùng tự cắt cho bảng dữ liệu: chỉ nêu vùng hình nơ, không nêu vùng đúng", () => {
  const no = vung([[0, 0], [10, 10], [10, 0], [0, 10]]), dung = vuong(50, 0, 10);
  expect(HAM.vungHong([no, dung])).toEqual([no.id]);
});

it("KML: đỉnh thiếu vĩ độ không thành vĩ độ 0; điểm hỏng được báo, không bỏ âm thầm", async () => {
  const pm = (x: string) => `<Placemark>${x}</Placemark>`;
  const r = (await HAM.nhapTep("a.kml", new TextEncoder().encode(`<kml><Document>${pm("<LineString><coordinates>104,21 104.1, 104.2,21.2</coordinates></LineString>")}${pm("<Point><coordinates>abc</coordinates></Point>")}</Document></kml>`))) as { kq: { doiTuong: DoiTuong[]; canhBao: string[] } };
  expect(r.kq.doiTuong.map((d) => d.toaDo)).toEqual([[[104, 21], [104.2, 21.2]]]);
  expect(r.kq.canhBao.join("\n")).toMatch(/2 đỉnh có tọa độ hỏng/);
});
