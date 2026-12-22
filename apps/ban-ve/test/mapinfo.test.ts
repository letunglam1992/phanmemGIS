import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { docCoordSys, docMif, docTabRaster, giaiMa, loaiTab, tachDongMid, vungTuRegion } from "../src/loi/nhap/mapinfo";
import { chuyenSangMif, docLopMif, type GdalJs } from "../src/loi/nhap/gdal-mapinfo";
import { dienTichDoiTuong } from "../src/loi/kieu";
import { nanAnh } from "../src/loi/nhap/anh";

const thu = join(__dirname, "mau/mapinfo");
const doc = (f: string) => new Uint8Array(readFileSync(join(thu, f)));

describe("CoordSys MapInfo", () => {
  it("VN-2000 KTT 104 múi 3 (Datum 9999 / ellipsoid 28) — đổi dấu góc xoay về quy ước PROJ", () => {
    const r = docCoordSys('CoordSys Earth Projection 8, 9999, 28, -191.90441429, -39.30318279, -111.45032835, -0.00928836, 0.01975479, -0.00427372, 0.252906278, 0, "m", 104, 0, 0.9999, 500000, 0 Bounds (-9500000, -10000000) (10500000, 10000000)');
    expect(r.he).toEqual({ loai: "VN2000", kinhTuyenTruc: 104, mui: 3, thamSo: { dx: -191.90441429, dy: -39.30318279, dz: -111.45032835, rx: 0.00928836, ry: -0.01975479, rz: 0.00427372, ppm: 0.252906278 } });
  });
  it("KTT 105,5 múi 6, WGS-84, UTM", () => {
    expect(docCoordSys('CoordSys Earth Projection 8, 9999, 28, -191.90441, -39.30318, -111.45032, -0.00928836, 0.01975479, -0.00427372, 0.252906278, 0, "m", 105.5, 0, 0.9996, 500000, 0').he).toMatchObject({ loai: "VN2000", kinhTuyenTruc: 105.5, mui: 6 });
    expect(docCoordSys("CoordSys Earth Projection 1, 104").he).toEqual({ loai: "WGS84" });
    expect(docCoordSys('CoordSys Earth Projection 8, 104, "m", 105, 0, 0.9996, 500000, 0').he).toEqual({ loai: "UTM", mui: 48 });
  });
  it("không đoán: NonEarth, datum lạ, Affine → null kèm lý do", () => {
    for (const s of ['CoordSys NonEarth Units "m" Bounds (0, 0) (1000000, 3000000)', 'CoordSys Earth Projection 8, 1000, "m", 104, 0, 0.9999, 500000, 0', 'CoordSys Earth Projection 8, 9999, 28, -191.9, -39.3, -111.45, 0,0,0,0, 0, "m", 104, 0, 0.9999, 500000, 0 Affine Units "m", 1, 0, 0, 0, 1, 0']) {
      const r = docCoordSys(s);
      expect(r.he).toBeNull();
      expect(r.ghiChu.join(" ")).toMatch(/cần khai báo/);
    }
  });
});

describe("MIF/MID", () => {
  it("đọc tệp MIF viết tay: Point, Pline Multiple, Text, Region có lỗ, Collection, None; MID TCVN3", () => {
    const r = docMif(giaiMa(doc("tcvn3.mif"), "tcvn3"), giaiMa(doc("tcvn3.mid"), "tcvn3"), "tcvn3.mif");
    expect(r.soBanGhi).toBe(6);
    expect(r.coordSys?.he).toMatchObject({ loai: "VN2000", kinhTuyenTruc: 104 });
    const [diem, d1, d2, chu, vung, ...con] = r.doiTuong;
    expect(diem).toMatchObject({ loai: "diem", toaDo: [[432010.5, 2356010.25]] });
    expect(diem!.thuocTinh.LDLR).toBe("Đất trống");
    expect(d1!.toaDo).toEqual([[432000, 2356000], [432100, 2356000]]);
    expect(d2!.toaDo).toHaveLength(3);
    expect(d2!.thuocTinh.LDLR).toBe("Rừng");
    expect(chu).toMatchObject({ loai: "chu", nhan: "Lo 1", toaDo: [[432001, 2356001]] });
    expect(chu!.thuocTinh.LDLR).toBe("a, b");
    expect(vung!.loai).toBe("vung");
    expect(vung!.lo).toHaveLength(1);
    expect(dienTichDoiTuong(vung!)).toBeCloseTo(10000 - 100, 6);
    expect(con.map((c) => c.loai)).toEqual(["diem", "diem", "duong"]);
    expect(con[0]!.thuocTinh.MALO).toBe(5);
  });
  it("tách dòng MID có ngoặc kép, dấu phân cách trong chuỗi", () => {
    expect(tachDongMid('"a, ""b""",1,,"c"', ",")).toEqual(['a, "b"', "1", "", "c"]);
  });
  it("Region: vành nằm trong vành khác là lỗ; hai vành rời là hai vùng", () => {
    const v = vungTuRegion([[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[2, 2], [4, 2], [4, 4], [2, 4]], [[20, 0], [30, 0], [30, 10]]]);
    expect(v).toHaveLength(2);
    expect(v[0]!.lo).toHaveLength(1);
  });
  it("MIF do GDAL ghi: tọa độ, thuộc tính UTF-8 giữ nguyên", () => {
    const r = docLopMif(doc("lo-rung-mif.mif"), doc("lo-rung-mif.mid"), "lo-rung-mif.mif");
    expect(r.maHoa).toBe("utf-8");
    expect(r.doiTuong.filter((d) => d.loai === "vung")).toHaveLength(3);
    expect(r.doiTuong.filter((d) => d.phanThem?.length === 1)).toHaveLength(1); // một region hai phần → một đối tượng
    expect(r.doiTuong[0]!.thuocTinh.LDLR).toBe("Rừng tự nhiên");
    expect(r.doiTuong[0]!.thuocTinh.DTICH).toBe(0.76);
    expect(r.doiTuong[0]!.toaDo[0]).toEqual([432000, 2356000]);
  });
});

describe("TAB", () => {
  it("TAB ảnh (RASTER): điểm khống chế + hệ → nắn affine khớp", () => {
    const vb = new TextDecoder().decode(doc("anh-quet.tab"));
    expect(loaiTab(vb)).toBe("raster");
    const r = docTabRaster(vb);
    expect(r.tepAnh).toBe("anh-quet.jpg");
    expect(r.diem).toHaveLength(4);
    expect(r.coordSys.he).toMatchObject({ loai: "VN2000", kinhTuyenTruc: 104 });
    const n = nanAnh(r.diem, "affine");
    expect(n.rmse).toBeLessThan(1e-6);
    expect(n.affine[0]).toBeCloseTo(0.1, 9);
    expect(n.affine[4]).toBeCloseTo(-0.1, 9);
  });

  it("TAB native qua GDAL WebAssembly: diện tích khớp GDAL (python) đọc cùng tệp, lấy được hệ VN-2000 từ .MAP", async () => {
    const req = createRequire(import.meta.url);
    const goc = join(req.resolve("gdal3.js/package.json"), "..");
    const init = req(join(goc, "node.js")) as (o: unknown) => Promise<GdalJs>;
    const cwd = process.cwd();
    process.chdir(join(goc, "../.."));
    const gdal = await init({});
    process.chdir(cwd);
    expect(new TextDecoder().decode(doc("lo-rung.tab"))).toMatch(/Type NATIVE/);
    const lop = await chuyenSangMif(gdal, ["tab", "map", "dat", "id"].map((d) => join(thu, `lo-rung.${d}`)));
    expect(lop).toHaveLength(1);
    const r = docLopMif(lop[0]!.mif, lop[0]!.mid, "lo-rung.tab");
    expect(r.coordSys?.he).toMatchObject({ loai: "VN2000", kinhTuyenTruc: 104, mui: 3 });
    const dapAn = JSON.parse(readFileSync(join(thu, "dap-an.json"), "utf8")) as { dienTich: number[] };
    const theoBanGhi = new Map<number, number>();
    for (const d of r.doiTuong) theoBanGhi.set(Number(d.thuocTinh.ban_ghi), (theoBanGhi.get(Number(d.thuocTinh.ban_ghi)) ?? 0) + dienTichDoiTuong(d));
    dapAn.dienTich.forEach((s, i) => expect(theoBanGhi.get(i + 1)).toBeCloseTo(s, 6));
    expect(r.doiTuong.map((d) => d.thuocTinh.LDLR)).toContain("Rừng trồng");
  }, 60000);
});

describe("Mở nhóm tệp", () => {
  it("gom bộ TAB, MIF+MID; báo thiếu tệp đi kèm; tệp lẻ đi qua bộ nhập thường", async () => {
    const { nhapNhomTep } = await import("../src/loi/nhap/nhom");
    const req = createRequire(import.meta.url);
    const goc = join(req.resolve("gdal3.js/package.json"), "..");
    const cwd = process.cwd();
    process.chdir(join(goc, "../.."));
    const gdal = await (req(join(goc, "node.js")) as (o: unknown) => Promise<GdalJs>)({});
    process.chdir(cwd);
    const tep = (f: string) => ({ ten: f, u8: doc(f), nguon: join(thu, f) });
    const r = await nhapNhomTep([..."tab map dat id".split(" ").map((d) => tep(`lo-rung.${d}`)), tep("tcvn3.mif"), tep("tcvn3.mid")], async () => gdal);
    expect(r.loi).toEqual([]);
    expect(r.ketQua.map((k) => [k.dang, k.tenTep])).toEqual([["mif", "lo-rung.tab"], ["mif", "tcvn3.mif"]]);
    const r2 = await nhapNhomTep([tep("lo-rung.tab"), tep("lo-rung.map")], async () => gdal);
    expect(r2.loi[0]!.loi).toMatch(/thiếu tệp \.dat, \.id/);
    const r3 = await nhapNhomTep([tep("tcvn3.mid")], async () => gdal);
    expect(r3.loi[0]!.loi).toMatch(/không thấy tệp chính/);
    // ranh vẽ tay, xuất GeoJSON không có thuộc tính nào
    const gj = join(mkdtempSync(join(tmpdir(), "gis-")), "ranh.geojson");
    writeFileSync(gj, JSON.stringify({ type: "FeatureCollection", crs: { type: "name", properties: { name: "EPSG:9206" } }, features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[490000, 2350000], [490100, 2350000], [490100, 2350050], [490000, 2350000]]] } }] }));
    const lop = await chuyenSangMif(gdal, [gj]), d = docLopMif(lop[0]!.mif, lop[0]!.mid, "ranh.geojson").doiTuong;
    expect(d).toHaveLength(1);
    expect(dienTichDoiTuong(d[0]!)).toBeCloseTo(2500, 3);
  }, 60000);
});
