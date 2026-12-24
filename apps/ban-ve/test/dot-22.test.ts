/** Bản 1.1.1: ghi GeoPackage thẳng bằng SQLite phải ra đúng nội dung như GDAL ghi. */
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import sqlite3InitModule, { type Database, type Sqlite3Static } from "@sqlite.org/sqlite-wasm";
import { xuatGis, type GdalGhi, type LopGis } from "../src/loi/xuat/gis";
import { gpkgPhien } from "../src/loi/xuat/gpkg";
import { gonDoiTuong } from "../src/loi/hinh-gon";
import { timLopNang } from "../src/giao-dien/lop-dan-dat";
import { khungWgs84 } from "../src/loi/phan-tich/vi-tri-xa";
import { ranhTrongHe, thongKeXa } from "../src/nen/thong-ke-xa";
import { giaiMaPhang, maHoaXa } from "../src/loi/rung/goi-du-lieu";
import { hamDoi, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import type { DoiTuong, ToaDo } from "../src/loi/kieu";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const o = (x: number, y: number, c: number): ToaDo[] => [[x, y], [x + c, y], [x + c, y + c], [x, y + c]];
const vung = (id: string, x: number, thuocTinh: DoiTuong["thuocTinh"], them: Partial<DoiTuong> = {}): DoiTuong => ({ id, loai: "vung", toaDo: o(x, 2300000.123, 50.5), thuocTinh, ...them });

let gdal: GdalGhi, sq: Sqlite3Static;
const thu = mkdtempSync(join(tmpdir(), "gpkg-"));
const taoTep = (ten: string, u8: Uint8Array) => { const p = join(thu, ten); writeFileSync(p, u8); return p; };
beforeAll(async () => {
  const req = createRequire(import.meta.url), goc = join(req.resolve("gdal3.js/package.json"), ".."), cwd = process.cwd();
  process.chdir(join(goc, "../.."));
  gdal = await (req(join(goc, "node.js")) as (o: unknown) => Promise<GdalGhi>)({});
  process.chdir(cwd);
  sq = await sqlite3InitModule();
}, 60_000);

function mo(u8: Uint8Array): Database {
  const db = new sq.oo1.DB(":memory:"), p = sq.wasm.allocFromTypedArray(u8);
  db.checkRc(sq.capi.sqlite3_deserialize(db.pointer!, "main", p, u8.length, u8.length, sq.capi.SQLITE_DESERIALIZE_FREEONCLOSE));
  return db;
}
/** Nội dung tệp để so: bảng, kiểu cột, dòng (hình ở dạng byte), hệ tọa độ. */
function noiDung(u8: Uint8Array) {
  const db = mo(u8);
  try {
    expect(db.selectValue("PRAGMA integrity_check")).toBe("ok");
    const bang = db.selectValues("SELECT table_name FROM gpkg_contents ORDER BY 1") as string[];
    return {
      bang: Object.fromEntries(bang.map((t) => [t, {
        cot: (db.selectArrays(`PRAGMA table_info("${t}")`) as unknown[][]).filter((c) => c[1] !== "geom").map((c) => [c[1], c[2]]),
        dong: (db.selectArrays(`SELECT * FROM "${t}" ORDER BY fid`) as unknown[][]).map((r) => r.map((v) => (v instanceof Uint8Array ? Buffer.from(v).toString("hex") : v))),
        chiMuc: db.selectValue(`SELECT count(*) FROM "rtree_${t}_geom"`),
        srs: db.selectValue(`SELECT definition FROM gpkg_spatial_ref_sys JOIN gpkg_contents USING (srs_id) WHERE table_name='${t}'`),
      }])),
      kieuHinh: Object.fromEntries(db.selectArrays("SELECT table_name, geometry_type_name FROM gpkg_geometry_columns") as [string, string][]),
      kichHoat: db.selectValues("SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY 1"),
      moRong: db.selectArrays("SELECT * FROM gpkg_extensions ORDER BY 1"),
    };
  } finally {
    db.close();
  }
}
async function haiCach(lop: LopGis[], ten: string) {
  let bo = 0;
  const dem = { ...gpkgPhien, bo: async (p: number) => (bo++, gpkgPhien.bo(p)) };
  const cu = await xuatGis(gdal, taoTep, lop, "gpkg", `${ten} cu`), moi = await xuatGis(gdal, taoTep, lop, "gpkg", `${ten} moi`, undefined, dem);
  return { cu: noiDung(cu.bytes), moi: noiDung(moi.bytes), bo };
}

describe("GeoPackage ghi thẳng", () => {
  it("giống GDAL: vùng có lỗ, nhiều phần, đường, điểm, chữ, nhiều hệ tọa độ, kiểu cột, cột trống", async () => {
    const chinh: DoiTuong[] = [
      vung("a", 500000.25, { "Số tờ": 12, ma: "007", dt: 1.5, lon: 3e9, trong: "", ngay: "2025-01-31", Chủ: "Nguyễn 'A' \"B\"" }, { nhan: "12/3", lo: [o(500010, 2300010, 5)] }),
      vung("b", 500100, { "Số tờ": 13, ma: 8, dt: 2, lon: 5, ngay: "2024-02-29" }, { phanThem: [{ toaDo: o(500300, 2300000, 9), lo: [o(500302, 2300002, 1)] }] }),
      vung("c", 500200, { them: -7, ma: "x" }, { nhan: "" }),
      { id: "d", loai: "duong", toaDo: [[500000, 2300000], [500001.125, 2300003]], thuocTinh: { rong: 7 } },
      { id: "e", loai: "diem", toaDo: [[500005, 2300006]], thuocTinh: { z: 640.25 } },
      { id: "g", loai: "chu", toaDo: [[500007, 2300008]], thuocTinh: {}, nhan: "Suối" },
    ];
    const dia: DoiTuong[] = [vung("r", 0, { ten: "Xã" }, { toaDo: o(104.1, 21.1, 0.05) })];
    const lop: LopGis[] = [
      { ten: "Thửa đất", he: HE, doiTuong: chinh }, { ten: "Thửa đất", he: HE, doiTuong: gonDoiTuong(chinh.slice(0, 3)) },
      { ten: "Ranh", he: WGS84, doiTuong: dia }, { ten: "Mui 6", he: { loai: "VN2000", kinhTuyenTruc: 105, mui: 6 }, doiTuong: [vung("m", 400000, { n: 1 })] },
    ];
    const { cu, moi, bo } = await haiCach(lop, "hon hop");
    expect(bo).toBe(0);
    expect(Object.keys(moi.bang)).toHaveLength(6);
    expect(moi.bang).toEqual(cu.bang);
    expect(moi.kichHoat).toEqual(cu.kichHoat);
    expect(moi.moRong).toEqual(cu.moRong);
    // GDAL ghi "GEOMETRY" cho lớp có hình nhiều phần dù mọi hình đều là MultiPolygon; ghi thẳng khai đúng loại
    for (const [t, k] of Object.entries(cu.kieuHinh)) expect(moi.kieuHinh[t]).toBe(k === "GEOMETRY" ? "MULTIPOLYGON" : k);
  }, 60_000);

  it("dữ liệu phải để GDAL xử lý (tên cột trùng cột quản lý, cột ngày giờ) thì vẫn xuất đủ bằng GDAL", async () => {
    for (const tt of [{ FID: 5, a: "x" }, { a: "x", A: "y" }, { luc: "2025-01-31 08:30:00" }] as DoiTuong["thuocTinh"][]) {
      const { cu, moi, bo } = await haiCach([{ ten: "L", he: HE, doiTuong: [vung("a", 500000, tt)] }], `rieng ${Object.keys(tt).join("")}`);
      expect(bo).toBe(1);
      expect(moi.bang).toEqual(cu.bang);
    }
  }, 60_000);

  it("không nạp được SQLite thì xuất bằng GDAL", async () => {
    const hong = { ...gpkgPhien, mo: async () => { throw new Error("hỏng"); } };
    const r = await xuatGis(gdal, taoTep, [{ ten: "L", he: HE, doiTuong: [vung("a", 500000, { a: 1 })] }], "gpkg", "du phong", undefined, hong);
    expect(noiDung(r.bytes).bang.L!.dong).toHaveLength(1);
  }, 60_000);
});

describe("Lớp nặng trên địa cầu 3D", () => {
  const ds = gonDoiTuong([
    vung("nen", 500000, {}), vung("tren", 500010, {}, { toaDo: o(500010, 2300010, 20), lo: [o(500015, 2300015, 5)] }),
    vung("roi", 500100, {}, { phanThem: [{ toaDo: o(500300, 2300000, 9) }] }),
    { id: "duong", loai: "duong", toaDo: [[500000, 2300100], [500050, 2300100]], thuocTinh: {} },
  ]);
  const ve = hamDoi(HE, WGS84), bam = (x: number, y: number, s = 3) => timLopNang({ he: HE, doiTuong: ds }, ve([x, y]), s);
  it("bấm trúng đúng đối tượng: lớp trên trước, lỗ không tính, phần rời, đường trong sai số", () => {
    expect(bam(500002, 2300002)).toBe("nen");
    expect(bam(500012, 2300012)).toBe("tren");
    expect(bam(500017, 2300017)).toBe("nen");
    expect(bam(500305, 2300005)).toBe("roi");
    expect(bam(500020, 2300102)).toBe("duong");
    expect(bam(500020, 2300104)).toBeNull();
    expect(bam(500020, 2300104, 6)).toBe("duong");
  });
  it("khung kinh vĩ độ của lớp bao hết mọi đỉnh", () => {
    const k = khungWgs84(ds, HE, 0)!;
    for (const d of ds) for (const p of d.toaDo) {
      const [lon, lat] = ve(p);
      expect(lon).toBeGreaterThanOrEqual(k[0] - 1e-9), expect(lon).toBeLessThanOrEqual(k[2] + 1e-9), expect(lat).toBeGreaterThanOrEqual(k[1] - 1e-9), expect(lat).toBeLessThanOrEqual(k[3] + 1e-9);
    }
    expect(khungWgs84([], HE)).toBeNull();
  });
});

describe("Thống kê theo xã: chỉ dựng lại lô có lỗi hình", () => {
  it("lô hợp lệ, lô hình nơ, lô có lỗ bị ranh cắt: diện tích đúng", () => {
    const X = 500000, Y = 2300000, lo = (phan: ToaDo[][][]) => ({ phan, thuocTinh: { l: "A" } });
    const no: ToaDo[] = [[X - 10, Y + 100], [X + 30, Y + 120], [X + 30, Y + 90], [X - 10, Y + 110]];
    const khoi = maHoaXa([lo([[o(X - 10, Y, 20)]]), lo([[no]]), lo([[no]]), lo([[o(X - 20, Y + 200, 40), o(X - 10, Y + 210, 20)]])] as never, ["l"]);
    const ranh = ranhTrongHe([[[[X, Y - 500], [X + 1000, Y - 500], [X + 1000, Y + 1000], [X, Y + 1000]].map((p) => ve2(p as ToaDo))]], HE);
    const r = thongKeXa("1", giaiMaPhang(khoi), [{ ma: "q", bang: { A: "#fff" }, truongMau: "l" } as never], ranh)[0]!;
    // 20×10; hình nơ: thùy phải 30×30/2 nằm trong ranh (hai lần); vành khuyên (1600 − 400) / 2
    expect(r.loai.A![0]).toBe(4);
    expect(r.loai.A![1]).toBeCloseTo(200 + 450 * 2 + 600, 1);
    expect(r.soLoi).toBe(0);
  });
});
const ve2 = hamDoi(HE, WGS84);
