import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { lapBang } from "../src/loi/bang-thuoc-tinh";
import { cotLaTrongMau, doiTenCot, ghiCot, noiExcel, xoaCot } from "../src/loi/cot-bang";
import { WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import { taoLop, type DoiTuong } from "../src/loi/kieu";
import { docGpx } from "../src/loi/nhap/gpx";
import { nhapTep } from "../src/loi/nhap/tep";
import { docToaDo, timDoiTuong } from "../src/loi/tim-kiem";
import { HAM } from "../src/nen/ham-nen";

const VN: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 } as HeToaDo;
const o = (id: string, x: number, canh: number, tt: DoiTuong["thuocTinh"], nhan?: string): DoiTuong => ({ id, loai: "vung", toaDo: [[x, 0], [x + canh, 0], [x + canh, canh], [x, canh]], thuocTinh: tt, nhan });
const ds = [o("a", 0, 100, { to: 4, thua: "12", chu: "Lò Văn Á" }), o("b", 200, 50, { to: 4, thua: "13", chu: "" }), o("c", 400, 10, { to: 5, thua: "12" })];
const lop = () => ({ ...taoLop("Thửa", "dxf", VN, ds), hien: true });
const bang = lapBang(ds, VN, null);

describe("tính cột", () => {
  it("diện tích, phép tính, ghép chữ; ô không tính được giữ nguyên và được đếm; dữ liệu vào không đổi", () => {
    const goc = JSON.stringify(ds);
    const r = ghiCot(ds, bang.dong, "ha", { kieu: "dt-ha", le: 4 }, bang.cot);
    expect(r.ds.map((d) => d.thuocTinh.ha)).toEqual([1, 0.25, 0.01]);
    const p = ghiCot(ds, bang.dong, "m2", { kieu: "phep", a: "@dien-tich", phep: "/", b: "to", le: 2 }, bang.cot);
    expect(p.ds.map((d) => d.thuocTinh.m2)).toEqual([2500, 625, 20]);
    const h = ghiCot(ds, bang.dong, "x", { kieu: "phep", a: "chu", phep: "+", b: "1", le: 0 }, bang.cot);
    expect([h.ghi, h.khong]).toEqual([0, 3]);
    expect(ghiCot(ds, bang.dong, "y", { kieu: "phep", a: "to", phep: "/", b: "0", le: 0 }, bang.cot).ghi).toBe(0);
    const g = ghiCot(ds, bang.dong.slice(0, 2), "@nhan", { kieu: "ghep", mau: "{to}/{thua}" }, bang.cot);
    expect(g.ds.map((d) => d.nhan)).toEqual(["4/12", "4/13", undefined]);
    expect(cotLaTrongMau("{to}/{so}", bang.cot)).toEqual(["so"]);
    expect(JSON.stringify(ds)).toBe(goc);
  });
  it("làm tròn đúng nửa đơn vị thập phân", () => {
    const d = [{ ...ds[0]!, thuocTinh: { v: 1.005 } }], b = lapBang(d, VN, null);
    expect(ghiCot(d, b.dong, "t", { kieu: "phep", a: "v", phep: "*", b: "1", le: 2 }, b.cot).ds[0]!.thuocTinh.t).toBe(1.01);
  });
  it("đổi tên, xóa cột kéo theo kiểu tô màu; giữ thứ tự cột", () => {
    const l = lop();
    l.kieu = { ...l.kieu, mauTheo: { truong: "thua", bang: {} } };
    const d = doiTenCot(l, "thua", "Số thửa");
    expect(Object.keys(d.doiTuong[0]!.thuocTinh)).toEqual(["to", "Số thửa", "chu"]);
    expect(d.kieu.mauTheo?.truong).toBe("Số thửa");
    const x = xoaCot(l, "thua");
    expect(x.kieu.mauTheo).toBeUndefined();
    expect("thua" in x.doiTuong[0]!.thuocTinh).toBe(false);
    expect("thua" in l.doiTuong[0]!.thuocTinh).toBe(true);
  });
});

describe("nối Excel", () => {
  const ex = [["BẢNG KÊ"], ["Tờ", "Thửa", "chu", "Loại đất"], [4, 12, "Lò A", "CLN"], ["4", " 13 ", "Cà B", "BHK"], [4, 99, "X", "ONT"], [5, "012", "Y", "RSX"]];
  it("khóa ghép tờ + thửa, số và chữ khớp nhau, 012 khác 12, không ghi đè cột cũ", () => {
    const r = noiExcel(ds, ["to", "thua", "chu"], ex, { dongTieuDe: 1, khoa: [{ lop: "to", ex: 0 }, { lop: "thua", ex: 1 }], lay: [2, 3] });
    expect([r.khop, r.thieu, r.trongKhoa]).toEqual([2, 1, 0]);
    expect(r.cotMoi).toEqual(["chu (Excel)", "Loại đất"]);
    expect(r.ds[0]!.thuocTinh).toMatchObject({ chu: "Lò Văn Á", "chu (Excel)": "Lò A", "Loại đất": "CLN" });
    expect(r.ds[2]).toBe(ds[2]);
    expect(r.du).toEqual(["4 / 99", "5 / 012"]);
  });
  it("khóa trùng nhiều dòng thì không ghép mà báo", () => {
    const r = noiExcel(ds, ["to"], ex, { dongTieuDe: 1, khoa: [{ lop: "to", ex: 0 }], lay: [3] });
    expect(r.trung).toEqual(["4"]);
    expect(r.khop).toBe(1);
    expect(r.ds[0]!.thuocTinh["Loại đất"]).toBeUndefined();
  });
});

describe("ô tìm", () => {
  it("phân biệt tọa độ với chữ", () => {
    expect(docToaDo("21.33, 103.91")).toEqual([21.33, 103.91]);
    expect(docToaDo("21,33 103,91")).toEqual([21.33, 103.91]);
    expect(docToaDo("21.33,103.91")).toEqual([21.33, 103.91]);
    expect(docToaDo("X=2361234,5 Y=512345,2")).toEqual([2361234.5, 512345.2]);
    for (const s of ["12", "4/12", "Mường La", "thửa 12 tờ 4", "1 2 3"]) expect(docToaDo(s), s).toBeNull();
  });
  it("không dấu, trùng đúng đứng trước, số khớp cả cụm, bỏ lớp ẩn", () => {
    const l = lop();
    l.doiTuong = [o("m", 0, 1, { so: "2012" }), o("n", 0, 1, { so: "thửa 12 cũ" }), ...ds];
    expect(timDoiTuong([l], "lo van a").ds.map((x) => x.dtId)).toEqual(["a"]);
    expect(timDoiTuong([l], "12").ds.map((x) => x.dtId)).toEqual(["a", "c", "n"]);
    expect(timDoiTuong([{ ...l, hien: false }], "12").tong).toBe(0);
  });
});

describe("GPX", () => {
  const g = (t: string) => `<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">${t}</gpx>`;
  it("điểm, tuyến, vết nhiều đoạn; điểm hỏng được báo", async () => {
    const x = g(`<metadata><name>Khảo sát</name></metadata><wpt lat="21.3" lon="103.9"><ele>610.5</ele><name>Mốc 1</name></wpt><wpt lat="" lon="103.9"/><rte><rtept lat="21" lon="103"/><rtept lat="21.1" lon="103"/></rte>
      <trk><name>Đi bộ</name><trkseg><trkpt lat="21" lon="104"><time>2026-12-01T01:00:00Z</time></trkpt><trkpt lat="21" lon="104.1"/></trkseg><trkseg><trkpt lat="22" lon="104"/></trkseg></trk>`);
    const r = await nhapTep("a.gpx", new TextEncoder().encode(x));
    if (r.dang !== "kml") throw new Error(r.dang);
    expect(r.nguon).toBe("gpx");
    expect(r.kq.ten).toBe("Khảo sát");
    expect(r.kq.doiTuong.map((d) => d.loai)).toEqual(["diem", "duong", "duong"]);
    expect(r.kq.doiTuong[0]).toMatchObject({ toaDo: [[103.9, 21.3]], nhan: "Mốc 1", thuocTinh: { do_cao_gps_m: 610.5 } });
    expect(r.kq.canhBao.join()).toMatch(/1 điểm thiếu.*1 tuyến\/vết dưới 2 điểm/s);
  });
  it("tệp rỗng hoặc cụt báo lỗi, không ra lớp trống", () => {
    expect(() => docGpx(g(""))).toThrow(/không có điểm/);
    expect(() => docGpx("<kml/>")).toThrow(/Không phải tệp GPX/);
  });
});

it("tên xã từng đối tượng: xã chiếm nhiều hơn đứng trước", async () => {
  const xa = (ma: string, x0: number, x1: number) => ({ ma, ten: `Xã ${ma}`, vung: [[[[x0, 21], [x1, 21], [x1, 22], [x0, 22]]]] as [number, number][][][] });
  const v = (id: string, x0: number, x1: number): DoiTuong => ({ id, loai: "vung", toaDo: [[x0, 21.4], [x1, 21.4], [x1, 21.5], [x0, 21.5]], thuocTinh: {} });
  const r = new Map(await HAM.xaTungDoiTuong([v("p", 103.9, 104.3), v("q", 103.2, 103.3), v("r", 110, 111)], WGS84, [xa("1", 103, 104), xa("2", 104, 105)]));
  expect([...r.values()]).toEqual(["Xã 2; Xã 1", "Xã 1", ""]);
});

it("hướng dẫn trong phần mềm: mọi mục đều có nội dung", async () => {
  const { tachMuc } = await import("../src/giao-dien/HopHuongDan");
  const m = tachMuc(readFileSync(new URL("../../../docs/02-huong-dan-su-dung.md", import.meta.url), "utf8"));
  expect(m.length).toBeGreaterThan(15);
  expect(m.every((x) => x.dong.some((d) => d.trim()))).toBe(true);
});
