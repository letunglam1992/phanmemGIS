import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { docDauTab, docDauDatTu, duyetDat, giaTri } from "../src/loi/rung/dat";
import { cauHinhMau, docTapMa, kiemTraCanDoi, nhanDienTruong, phanLoaiRung, sqlTap, thongKeTruong } from "../src/loi/rung/phan-tich";
import { docWor } from "../src/loi/rung/wor";
import { kiemTraHinhHoc, lopHienThi, xuatGpkgRung } from "../src/loi/rung/gdal-rung";
import { chuoiProj, hamDoi, WGS84 } from "../src/loi/he-toa-do";
import { ChiMucRanh, docRanhGeoJson, docViTri, ganCuoi, ganSoBo, ranhSangGeoJson } from "../src/loi/rung/ranh-xa";
import { docLopMif, type GdalJs, type GdalMemfs } from "../src/loi/nhap/gdal-mapinfo";
import { cauLenhGoi, csvThuocTinh, ghepDonVi, datLaiBoLoc, dienTichGiaoRanh, khungDonVi, khungTheoTruong, laTruongSo, lietKeDonVi, nhomFid, viTriLo, xuatGpkgDonVi, type CotThem } from "../src/loi/rung/tach-xa";

const thu = join(__dirname, "../public/mau-rung");
const tab = docDauTab(readFileSync(join(thu, "rung_mau.TAB"), "latin1"));
const dat = new Uint8Array(readFileSync(join(thu, "rung_mau.DAT")));

async function layGdal(): Promise<GdalJs & { ogrinfo: (d: unknown, a: string[]) => Promise<unknown> }> {
  const req = createRequire(import.meta.url);
  const goc = join(req.resolve("gdal3.js/package.json"), "..");
  const cwd = process.cwd();
  process.chdir(join(goc, "../.."));
  const g = await (req(join(goc, "node.js")) as (o: unknown) => Promise<never>)({});
  process.chdir(cwd);
  return g;
}

describe("Bản đồ rừng MapInfo — bảng thuộc tính", () => {
  it("đọc .TAB/.DAT native: tên trường đủ dài lấy từ .TAB, kiểu nhị phân đúng", async () => {
    const dau = await docDauDatTu(dat, tab);
    expect(dau.soBanGhi).toBe(34);
    expect(dau.truong.map((t) => t.ten)).toContain("malr3_QD3248");
    const ds: unknown[][] = [];
    await duyetDat(dat, dau, (_s, _x, r, dv) => ds.push(["tk", "dtich", "MALR3_QD326", "LDLR_23"].map((n) => giaTri(r, dv, dau.truong.find((t) => t.ten === n)!, "windows-1252"))));
    expect(ds[0]).toEqual(["101", 3.2, 2, expect.any(String)]);
    expect(ds[9]![3]).toBe("txp");
  });

  it("nhận diện trường không theo tên cố định; phân loại không sót, không trùng; phát hiện bản ghi cần kiểm tra", async () => {
    const dau = await docDauDatTu(dat, tab);
    const tk = await thongKeTruong(dat, dau, "windows-1252");
    const nd = nhanDienTruong(tk.truong);
    expect(nd.quyHoach3LR.map((u) => u.truong)).toEqual(expect.arrayContaining(["MALR3_QD326", "malr3_QD3248"]));
    expect(nd.hienTrang[0]!.truong).toBe("LDLR_23");
    expect(nd.dienTich[0]!.truong).toBe("dtich");
    const ch = cauHinhMau(dau.truong.map((t) => t.ten))!;
    const kq = await phanLoaiRung(dat, dau, "windows-1252", ch);
    expect(kiemTraCanDoi(kq)).toMatchObject({ a: true, b: true });
    expect([kq.nhomA.A1.so, kq.nhomA.A2.so, kq.nhomA.A3.so, kq.nhomA.ngoaiQH.so, kq.nhomA.choKiemTra.so]).toEqual([11, 11, 9, 2, 1]);
    expect(kq.demVanDe).toMatchObject({ "ma-3lr-la": 1, "ma-ht-trong": 1, "ma-chu-thuong": 1, "dien-tich": 3, "trung-ma-lo": 1 }); // dt 0 cố ý + mảnh vụn 48 m² (0,00 ha) + hình nơ;
    expect(kq.nhomB.B1.so + kq.nhomB.B2.so + kq.nhomB.chuaCoRung.so + kq.nhomB.choKiemTra.so).toBe(34);
    expect(Object.values(kq.bienDong).reduce((s, d) => s + d.so, 0)).toBe(34);
  });

  it("khai báo mã và điều kiện SQL", () => {
    expect(docTapMa("1-61, 63; PH")).toEqual({ khoang: [[1, 61]], giaTri: [63, "PH"] });
    expect(sqlTap("MA", docTapMa("2, 65-76"))).toBe('("MA" IN (2) OR ("MA" >= 65 AND "MA" <= 76))');
  });

  it("đọc WOR: trường đang tô chuyên đề và màu", () => {
    const w = docWor(readFileSync(join(thu, "rung_mau.wor"), "latin1"));
    expect(w.chuyenDe[0]).toMatchObject({ bang: "rung_mau", truong: "MALR3_QD326" });
    expect(w.chuyenDe[0]!.giaTri.map((g) => g.v)).toEqual(["1", "2", "3"]);
    expect(w.coordSys).toMatch(/Projection 8, 104/);
  });
});

describe("Bản đồ rừng MapInfo — hình học qua GDAL", () => {
  it("GPKG nhiều lớp giữ thuộc tính + truy vết; lớp hiển thị; diện tích hình học và vùng lỗi; rowid = STT bản ghi", async () => {
    const gdal = await layGdal();
    const ds = (await gdal.open(["TAB", "MAP", "DAT", "ID"].map((d) => join(thu, `rung_mau.${d}`)))).datasets[0];
    const dau = await docDauDatTu(dat, tab);
    const ch = cauHinhMau(dau.truong.map((t) => t.ten))!;
    const gom: Uint8Array[] = [];
    const g = await xuatGpkgRung(gdal, ds, { tenBang: "rung_mau", tenTep: "rung_mau.TAB", cauHinh: ch, lop: ["A1", "A2", "A3", "A_cho", "LOI_HINH_HOC", "GOC"], projGan: chuoiProj({ loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }) }, async (b) => void gom.push(b));
    expect(gom.reduce((s, b) => s + b.length, 0)).toBe(g.co);
    expect(new TextDecoder().decode(gom[0]!.subarray(0, 15))).toBe("SQLite format 3");
    expect(g.soDoiTuong).toMatchObject({ A1_RUNG_DAC_DUNG: 11, A2_RUNG_PHONG_HO: 11, A3_RUNG_SAN_XUAT: 9, CHO_KIEM_TRA_QUY_HOACH: 1, LOI_HINH_HOC: 1, GOC_TONG_HOP: 34 });
    const hh = await kiemTraHinhHoc(gdal, ds, "rung_mau");
    expect(hh).toHaveLength(34);
    expect(hh.filter((x) => !x.hopLe).map((x) => x.stt)).toEqual([32]);
    expect(hh.find((x) => x.stt === 1)!.dienTichM2).toBeCloseTo(32000, 2); // .MAP lưu số nguyên theo khung BOUNDS;
    const l = await lopHienThi(gdal, ds, { tenBang: "rung_mau", tenTep: "rung_mau.TAB", cauHinh: ch, lop: "A1", donGianHoa: 0, truong: ["tk", "lo_rs"] });
    const r = docLopMif(l.mif, l.mid, "A1");
    expect(r.doiTuong).toHaveLength(11);
    expect(r.doiTuong.map((d) => Number(d.thuocTinh.nguon_stt))).toContain(33);
  }, 120000);
});

describe("Bản đồ rừng MapInfo — tách gói theo xã", () => {
  it("liệt kê đơn vị, ghép theo bảng, xuất .gpkg mỗi xã (hình gốc + thuộc tính UTF-8, nguon_stt) và đọc lại lớp theo nhóm", async () => {
    const g0 = await layGdal();
    const FS = (g0 as unknown as { Module: { FS: { writeFile(p: string, d: Uint8Array): void; unlink(p: string): void; mkdir(p: string): void } } }).Module.FS;
    for (const d of ["/input", "/output"]) try { FS.mkdir(d); } catch { /* có rồi */ }
    const gdal = { ...g0, ghi: async (t: File[]) => Promise.all(t.map(async (f) => (FS.writeFile(`/input/${f.name}`, new Uint8Array(await f.arrayBuffer())), `/input/${f.name}`))), xoa: async (d: string[]) => d.forEach((p) => { try { FS.unlink(p); } catch { /* bỏ qua */ } }) } as unknown as GdalMemfs;
    const dau = await docDauDatTu(dat, tab);
    const ch = cauHinhMau(dau.truong.map((t) => t.ten))!;
    const goc = await lietKeDonVi(dat, dau, "windows-1252", ch, "xa", null);
    expect(goc.map((x) => [x.ma, x.soLo])).toEqual([["Xa Mau A", 18], ["Xa Mau B", 16]]);
    const ghep = ghepDonVi(goc, "Xa Mau A ; Xã Mới 1\nXa Mau B ; Xã Mới 1\nXa Khac ; Xã Mới 2");
    expect(ghep.donVi).toHaveLength(1);
    expect(ghep.donVi[0]).toMatchObject({ ma: "Xã Mới 1", soLo: 34, tep: "xa-xa-moi-1.gpkg" });
    expect(ghep.canhBao.join(" ")).toMatch(/không có trong dữ liệu: Xa Khac/);
    const rieng = ghepDonVi(goc, null).donVi;
    const ds = (await gdal.open(["TAB", "MAP", "DAT", "ID"].map((d) => join(thu, `rung_mau.${d}`)))).datasets[0];
    const b = rieng[1]!;
    const csv = await csvThuocTinh(dat, dau, "windows-1252", ch, "xa", b.maGoc, [b.sttTu, b.sttDen], "rung_mau.TAB");
    expect(csv.so).toBe(16);
    const x = await xuatGpkgDonVi(gdal, ds, { tenBang: "rung_mau", truongMa: "xa", truongMaLaSo: false, maGoc: b.maGoc, truongSo: dau.truong.filter(laTruongSo).map((t) => t.ten), csv, projGan: chuoiProj({ loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }) });
    expect(x.soHinh).toBe(16);
    // có khung: nhanh qua chỉ mục không gian, đủ đối tượng, và không để lại bộ lọc cho lệnh sau
    const khung = await khungTheoTruong(gdal, ds, "rung_mau", "xa");
    expect([...khung.keys()].sort()).toEqual(["Xa Mau A", "Xa Mau B"]);
    const xk = await xuatGpkgDonVi(gdal, ds, { tenBang: "rung_mau", truongMa: "xa", truongMaLaSo: false, maGoc: b.maGoc, truongSo: [], csv, projGan: null, khung: khungDonVi(khung, b.maGoc) });
    expect(xk.soHinh).toBe(16);
    const truoc = await gdal.ogr2ogr(ds, ["-f", "CSV"], "truoc-dat-lai");
    expect(new TextDecoder().decode(await gdal.getFileBytes(truoc.local)).trim().split("\n").length).toBeLessThan(35); // bộ lọc còn dính
    await datLaiBoLoc(gdal, ds, "rung_mau");
    const sau = await gdal.ogr2ogr(ds, ["-f", "CSV"], "sau-khung");
    expect(new TextDecoder().decode(await gdal.getFileBytes(sau.local)).trim().split("\n")).toHaveLength(35);
    const [p] = await gdal.ghi([new File([x.bytes as Uint8Array<ArrayBuffer>], "xa-b.gpkg")]);
    const gp = (await gdal.open(p!)).datasets[0];
    const out = await gdal.ogr2ogr(gp, ["-f", "MapInfo File", "-dsco", "FORMAT=MIF", "-sql", cauLenhGoi(ch, "A2")], "doc-lai");
    const mif = out.all?.find((f) => /\.mif$/i.test(f.local)) ?? out, mid = out.all?.find((f) => /\.mid$/i.test(f.local));
    const r = docLopMif(await gdal.getFileBytes(mif.local), mid ? await gdal.getFileBytes(mid.local) : null, "A1", "utf-8");
    const soA2 = csv.csv.split("\n").filter((d) => d.includes('"A2"')).length;
    expect(soA2).toBeGreaterThan(0);
    expect(r.doiTuong).toHaveLength(soA2);
    expect(r.doiTuong.every((d) => d.thuocTinh.nhom_3lr === "A2" && d.thuocTinh.xa === "Xa Mau B")).toBe(true);
    expect(r.doiTuong.every((d) => Number(d.thuocTinh.nguon_stt) >= b.sttTu && Number(d.thuocTinh.nguon_stt) <= b.sttDen)).toBe(true);
    await gdal.close(gp);
    await gdal.xoa([p!]); // trong Node, /input là thư mục mẫu thật (NODEFS) — không để lại tệp
  }, 120000);
});

describe("Bản đồ rừng MapInfo — tách theo ranh giới (GeoJSON WGS-84)", () => {
  it("gán nguyên lô theo diện tích lớn nhất, lô cắt ranh có % ngoài, lô ngoài ranh tách riêng, gói theo nhóm FID", async () => {
    const g0 = await layGdal();
    const tam = mkdtempSync(join(tmpdir(), "rung-ranh-"));
    const gdal = { ...g0, ghi: async (t: File[]) => Promise.all(t.map(async (f) => (writeFileSync(join(tam, f.name), new Uint8Array(await f.arrayBuffer())), join(tam, f.name)))), xoa: async () => undefined } as unknown as GdalMemfs;
    const he = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 } as const;
    const ve = hamDoi(he, WGS84);
    const vung = (x0: number, x1: number) => [[[x0, 2359900], [x1, 2359900], [x1, 2360900], [x0, 2360900], [x0, 2359900]].map((d) => ve(d as [number, number]))];
    const gj = JSON.stringify({ type: "FeatureCollection", features: [
      { type: "Feature", properties: { ten: "Xã Tây", stt: 1 }, geometry: { type: "Polygon", coordinates: vung(469900, 470660) } },
      { type: "Feature", properties: { ten: "Xã Đông", stt: 2 }, geometry: { type: "Polygon", coordinates: vung(470660, 471250) } },
    ] });
    const r = docRanhGeoJson(gj, hamDoi(WGS84, he));
    expect(r.ds.map((d) => [d.ma, d.ten])).toEqual([["1", "Xã Tây"], ["2", "Xã Đông"]]);
    expect(r.ds[0]!.dienTichM2).toBeCloseTo(760 * 1000, -2);
    expect(() => docRanhGeoJson(JSON.stringify({ type: "FeatureCollection", crs: { properties: { name: "EPSG:3405" } }, features: [] }), (d) => d)).toThrow(/WGS-84/);
    const ds = (await gdal.open(["TAB", "MAP", "DAT", "ID"].map((d) => join(thu, `rung_mau.${d}`)))).datasets[0];
    const vt = docViTri(await viTriLo(gdal, ds, "rung_mau"));
    expect(vt).toHaveLength(34);
    const sb = ganSoBo(vt, new ChiMucRanh(r.ds));
    const khung = new Map(vt.map((l) => [l.stt, l.khung]));
    const giao = await dienTichGiaoRanh(gdal, ds, ranhSangGeoJson(r.ds), nhomFid(sb.canTinh, khung), () => undefined);
    await datLaiBoLoc(gdal, ds, "rung_mau");
    const kq = ganCuoi(sb, giao, new Map(vt.map((l) => [l.stt, l.dt])), "dien-tich-lon-nhat");
    expect(kq.size).toBe(34);
    // cột thứ 4 (x 470600–470800): 30 % bên Tây, 70 % bên Đông → gán Đông, 30 % ngoài
    const cot4 = vt.filter((l) => l.khung[0] === 470600 && l.khung[2] === 470800).map((l) => kq.get(l.stt)!);
    expect(cot4.length).toBeGreaterThan(0);
    for (const g of cot4) expect(g).toMatchObject({ i: 1, soDonVi: 2 }), expect(g.tyLeNgoai).toBeCloseTo(30, 1);
    const theoDiem = ganCuoi(sb, giao, new Map(vt.map((l) => [l.stt, l.dt])), "diem-dai-dien");
    expect([...theoDiem.values()].filter((g) => g.i === 0).length + [...theoDiem.values()].filter((g) => g.i === 1).length + [...theoDiem.values()].filter((g) => g.i < 0).length).toBe(34);
    // hình nơ (stt 32, x 471200–471320) thò ra ngoài ranh Đông
    expect(kq.get(32)!.i).toBe(1);
    expect(kq.get(32)!.tyLeNgoai).toBeGreaterThan(40); // đủ 2 thùy, không mất nửa hình do ST_Buffer(…,0)
    expect(kq.get(32)!.tyLeNgoai).toBeLessThan(60);
    // lô không giao đơn vị nào → ngoài ranh
    expect(ganCuoi({ theoDiem: new Map([[99, -1]]), canTinh: [99] }, new Map(), new Map([[99, 10]]), "dien-tich-lon-nhat").get(99)).toEqual({ i: -1, tyLeNgoai: 100, soDonVi: 0 });
    // gói Đông theo nhóm FID
    const dong = [...kq].filter(([, g]) => g.i === 1).map(([s]) => s);
    const dau = await docDauDatTu(dat, tab);
    const ch = cauHinhMau(dau.truong.map((t) => t.ten))!;
    const them: CotThem = { ten: ["don_vi_moi", "ty_le_ngoai_dv"], kieu: ["String", "Real"], giaTri: new Map(dong.map((s) => [s, ["Xã Đông", kq.get(s)!.tyLeNgoai]])) };
    const csv = await csvThuocTinh(dat, dau, "windows-1252", ch, "xa", [], [1, 34], "rung_mau.TAB", dong, them);
    expect(csv.so).toBe(dong.length);
    const x = await xuatGpkgDonVi(gdal, ds, { tenBang: "rung_mau", truongMa: "xa", truongMaLaSo: false, maGoc: [], truongSo: dau.truong.filter(laTruongSo).map((t) => t.ten), csv, projGan: null, nhom: nhomFid(dong.filter((s) => s % 2 === 0), khung, 2).concat(nhomFid(dong.filter((s) => s % 2 === 1), khung, 2)) });
    expect(x.bytes.length).toBeGreaterThan(0);
    expect(x.soHinh).toBe(dong.length);
    await datLaiBoLoc(gdal, ds, "rung_mau");
    const p = join(tam, "dong.gpkg");
    writeFileSync(p, x.bytes);
    const gp = (await gdal.open(p)).datasets[0];
    const out = await gdal.ogr2ogr(gp, ["-f", "CSV", "-sql", "SELECT nguon_stt, don_vi_moi, ty_le_ngoai_dv FROM thuoc_tinh WHERE ty_le_ngoai_dv > 0"], "doc-ranh");
    const dong2 = new TextDecoder().decode(await gdal.getFileBytes(out.local)).trim().split("\n");
    expect(dong2.length - 1).toBe(dong.filter((s) => kq.get(s)!.tyLeNgoai > 0).length);
    expect(dong2[1]).toMatch(/Xã Đông/);
    expect(nhomFid([1, 2, 3, 4, 5, 9], khung)[0]!.where).toBe("(FID BETWEEN 1 AND 5) OR FID IN (9)");
  }, 120000);
});
