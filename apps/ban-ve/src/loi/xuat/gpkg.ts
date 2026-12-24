/**
 * Ghi GeoPackage thẳng bằng SQLite (sqlite-wasm), trong bộ nhớ. Khai báo hệ tọa độ, các bảng quản lý và bộ kích hoạt (trigger) chép
 * nguyên từ tệp mẫu do GDAL tạo, nên tệp ra có cấu trúc như GDAL ghi; tọa độ, thuộc tính giữ đủ chữ số.
 */
import sqlite3InitModule, { type Database, type Sqlite3Static } from "@sqlite.org/sqlite-wasm";
import { soVanhCua, viCua } from "../hinh-gon";
import { cacPhanVung, type DoiTuong, type ToaDo } from "../kieu";
import { cotXuat } from "./gis";

let may: Promise<Sqlite3Static> | null = null;
const layMay = () => (may ??= sqlite3InitModule().catch((e) => ((may = null), Promise.reject(e))));

const dn = (s: string) => `"${s.replace(/"/g, '""')}"`;
const NGAY = /^(\d{4})[-/](\d{2})[-/](\d{2})$/;
const laNgay = (s: string) => {
  const m = NGAY.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  return d.getUTCMonth() === +m[2]! - 1 && d.getUTCDate() === +m[3]!;
};
const GIO = /^(\d{4}[-/]\d{2}[-/]\d{2}[T ])?\d{1,2}:\d{2}/;
type Kieu = "MEDIUMINT" | "INTEGER" | "REAL" | "DATE" | "TEXT";
interface Cot { ten: string; k: string; kieu: Kieu; so: boolean }

/** Cột và kiểu cột như GDAL suy ra từ GeoJSON; null khi có tên cột, giá trị phải để GDAL xử lý. */
function lapCot(ds: DoiTuong[]): Cot[] | null {
  const cot = cotXuat(ds), coNhan = ds.some((d) => d.nhan), ra: Cot[] = [];
  if (coNhan && cot.get("nhan") !== undefined) cot.set("nhan", false);
  else if (coNhan) cot.set("nhan", false);
  const dung = new Set(["fid", "geom", "ogc_fid", "rowid"]);
  for (const [k, so] of cot) {
    if (!k || dung.has(k.toLowerCase())) return null;
    dung.add(k.toLowerCase());
    let nguyen = true, nho = true, co = false, ngay = true, gio = true;
    for (const d of ds) {
      const v = k === "nhan" && d.nhan ? d.nhan : d.thuocTinh[k];
      if (v === undefined || v === "") continue;
      co = true;
      if (so) {
        const n = v as number;
        nguyen &&= Number.isInteger(n) && Math.abs(n) < 2 ** 53;
        nho &&= Math.abs(n) <= 2147483647;
      } else if (ngay || gio) {
        const s = String(v);
        ngay &&= laNgay(s);
        gio &&= GIO.test(s);
      }
    }
    if (co && !so && gio) return null;
    ra.push({ ten: k, k, so, kieu: !co ? "TEXT" : so ? (nguyen ? (nho ? "MEDIUMINT" : "INTEGER") : "REAL") : ngay ? "DATE" : "TEXT" });
  }
  return ra;
}

/** Ghi hình của đối tượng thành khối nhị phân GeoPackage (đầu "GP" + khung bao + WKB). null: tọa độ không dùng được. */
class HinhGp {
  private bo = new ArrayBuffer(1 << 16);
  private dv = new DataView(this.bo);
  khung = [0, 0, 0, 0];
  private p = 0;
  private cho(n: number) {
    if (this.p + n <= this.bo.byteLength) return;
    const moi = new ArrayBuffer(Math.max(this.bo.byteLength * 2, this.p + n));
    new Uint8Array(moi).set(new Uint8Array(this.bo));
    this.bo = moi;
    this.dv = new DataView(moi);
  }
  private u32(v: number) { this.dv.setUint32(this.p, v, true); this.p += 4; }
  private wkb(loai: number) { this.cho(16); this.dv.setUint8(this.p++, 1); this.u32(loai); }
  private x0 = 0; private y0 = 0; private x1 = 0; private y1 = 0; private hong = false;
  private diem(x: number, y: number) {
    if (x < this.x0) this.x0 = x;
    if (x > this.x1) this.x1 = x;
    if (y < this.y0) this.y0 = y;
    if (y > this.y1) this.y1 = y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) this.hong = true;
    this.dv.setFloat64(this.p, x, true);
    this.dv.setFloat64(this.p + 8, y, true);
    this.p += 16;
  }
  private vanh(v: ToaDo[], khep: boolean) {
    if (!v.length) return void (this.hong = true);
    this.cho(20 + v.length * 16);
    this.u32(v.length + (khep ? 1 : 0));
    for (const [x, y] of v) this.diem(x, y);
    if (khep) this.diem(v[0]![0], v[0]![1]);
  }
  ghi(d: DoiTuong, srs: number, nhieu: boolean): Uint8Array | null {
    const diem = d.loai === "diem" || d.loai === "chu";
    this.p = 0;
    this.x0 = this.y0 = Infinity;
    this.x1 = this.y1 = -Infinity;
    this.hong = false;
    this.cho(64);
    this.dv.setUint32(0, 0x00005047, true);
    this.dv.setUint8(3, diem ? 1 : 3);
    this.dv.setInt32(4, srs, true);
    this.p = diem ? 8 : 40;
    if (diem) {
      if (!d.toaDo[0]) return null;
      this.wkb(1);
      this.diem(d.toaDo[0][0], d.toaDo[0][1]);
    } else if (d.loai === "duong") {
      this.wkb(2);
      this.vanh(d.toaDo, false);
    } else {
      const v = viCua(d);
      const phan: number[] = v ? [v.lo, ...(v.phan ?? [])] : cacPhanVung(d).map((p) => p.lo?.length ?? 0);
      if (nhieu) this.wkb(6), this.u32(phan.length);
      if (v) {
        // hình dạng gọn: đọc thẳng kho số, không dựng lại từng đỉnh
        const { so, chia, gocX, gocY, dau } = v.k;
        let j = v.v;
        for (const lo of phan) {
          this.wkb(3);
          this.u32(1 + lo);
          for (let i = 0; i <= lo; i++, j++) {
            const a = dau[j]!, b = dau[j + 1]!;
            if (a === b) return null;
            this.cho(20 + (b - a) * 8 + 16);
            this.u32((b - a) / 2 + 1);
            for (let q = a; q < b; q += 2) this.diem((so[q]! + gocX) / chia, (so[q + 1]! + gocY) / chia);
            this.diem((so[a]! + gocX) / chia, (so[a + 1]! + gocY) / chia);
          }
        }
        if (j !== v.v + soVanhCua(v)) return null;
      } else
        for (const p of cacPhanVung(d)) {
          this.wkb(3);
          this.u32(1 + (p.lo?.length ?? 0));
          this.vanh(p.toaDo, true);
          for (const l of p.lo ?? []) this.vanh(l, true);
        }
    }
    if (this.hong) return null;
    if (!diem) [this.x0, this.x1, this.y0, this.y1].forEach((x, i) => this.dv.setFloat64(8 + i * 8, x, true));
    this.khung = [this.x0, this.y0, this.x1, this.y1];
    return new Uint8Array(this.bo, 0, this.p);
  }
}

export class TepGpkg {
  private hinh = new HinhGp();
  private constructor(private sq: Sqlite3Static, private db: Database, private srsCua: Map<string, number>, private lenhMau: string[]) {}

  /** `mau`: GeoPackage do GDAL tạo, mỗi hệ tọa độ một bảng `bangmau<i>`. */
  static async mo(mau: Uint8Array): Promise<TepGpkg> {
    const sq = await layMay(), cu = new sq.oo1.DB(":memory:");
    try {
      const p = sq.wasm.allocFromTypedArray(mau), c = sq.capi;
      cu.checkRc(c.sqlite3_deserialize(cu.pointer!, "main", p, mau.length, mau.length, c.SQLITE_DESERIALIZE_FREEONCLOSE | c.SQLITE_DESERIALIZE_RESIZEABLE));
      const db = new sq.oo1.DB(":memory:");
      try {
        db.exec(`PRAGMA page_size=4096; PRAGMA encoding='UTF-8'; PRAGMA journal_mode=OFF; PRAGMA application_id=${cu.selectValue("PRAGMA application_id")}; PRAGMA user_version=${cu.selectValue("PRAGMA user_version")};`);
        for (const [sql] of cu.selectArrays("SELECT sql FROM sqlite_master WHERE type='table' AND name LIKE 'gpkg\\_%' ESCAPE '\\' ORDER BY rowid")) db.exec(sql as string);
        for (const [sql] of cu.selectArrays("SELECT sql FROM sqlite_master WHERE type='trigger' AND tbl_name LIKE 'gpkg\\_%' ESCAPE '\\' ORDER BY rowid")) db.exec(sql as string);
        for (const r of cu.selectArrays("SELECT srs_name, srs_id, organization, organization_coordsys_id, definition, description FROM gpkg_spatial_ref_sys")) db.exec({ sql: "INSERT INTO gpkg_spatial_ref_sys VALUES (?,?,?,?,?,?)", bind: r });
        const srs = new Map(cu.selectArrays("SELECT table_name, srs_id FROM gpkg_geometry_columns").map(([t, s]) => [String(t), Number(s)]));
        const lenh = cu.selectArrays("SELECT sql FROM sqlite_master WHERE type='trigger' AND tbl_name='bangmau0' ORDER BY rowid").map(([s]) => String(s));
        const moRong = cu.selectArrays("SELECT extension_name, definition, scope FROM gpkg_extensions WHERE table_name='bangmau0'");
        if (!srs.size || !lenh.length || moRong.length !== 1) throw new Error("Tệp mẫu GeoPackage không đúng cấu trúc.");
        db.exec("CREATE TEMP TABLE mo_rong(a,b,c)");
        db.exec({ sql: "INSERT INTO mo_rong VALUES (?,?,?)", bind: moRong[0]! });
        return new TepGpkg(sq, db, srs, lenh);
      } catch (e) {
        db.close();
        throw e;
      }
    } finally {
      cu.close();
    }
  }

  /** Thêm một bảng; false khi dữ liệu có chỗ phải để GDAL ghi (trùng tên cột, tọa độ hỏng, cột ngày giờ). */
  them(ten: string, bangMau: string, ds: DoiTuong[]): boolean {
    const cot = lapCot(ds), srs = this.srsCua.get(bangMau);
    if (!cot || srs === undefined || cot.length > 1900) return false;
    const { db } = this, c = this.sq.capi, T = dn(ten), R = dn(`rtree_${ten}_geom`);
    const nhieu = ds.some((d) => d.phanThem?.length), loai = ds[0]!.loai === "vung" ? (nhieu ? "MULTIPOLYGON" : "POLYGON") : ds[0]!.loai === "duong" ? "LINESTRING" : "POINT";
    const L = [Infinity, Infinity, -Infinity, -Infinity];
    db.exec("BEGIN");
    db.exec(`CREATE TABLE ${T} ( "fid" INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, "geom" ${loai}${cot.map((x) => `, ${dn(x.ten)} ${x.kieu}`).join("")})`);
    db.exec(`CREATE VIRTUAL TABLE ${R} USING rtree("id", "minx", "maxx", "miny", "maxy")`);
    const st = db.prepare(`INSERT INTO ${T} VALUES (?,?${",?".repeat(cot.length)})`), rt = db.prepare(`INSERT INTO ${R} VALUES (?,?,?,?,?)`);
    try {
      const s = st.pointer!, r = rt.pointer!;
      for (let i = 0; i < ds.length; i++) {
        const d = ds[i]!, g = this.hinh.ghi(d, srs, nhieu);
        if (!g) return false;
        c.sqlite3_bind_int(s, 1, i + 1);
        st.bindAsBlob(2, g);
        for (let j = 0; j < cot.length; j++) {
          const x = cot[j]!, v = x.k === "nhan" && d.nhan ? d.nhan : d.thuocTinh[x.k], n = j + 3;
          if (v === undefined || v === "") c.sqlite3_bind_null(s, n);
          else if (x.kieu === "MEDIUMINT") c.sqlite3_bind_int(s, n, v as number);
          else if (x.kieu === "INTEGER") c.sqlite3_bind_int64(s, n, BigInt(v as number));
          else if (x.kieu === "REAL") c.sqlite3_bind_double(s, n, v as number);
          else st.bind(n, x.kieu === "DATE" ? String(v).replace(/\//g, "-") : String(v));
        }
        st.stepReset();
        const [a, b, e, f] = this.hinh.khung as [number, number, number, number];
        c.sqlite3_bind_int(r, 1, i + 1);
        [a, e, b, f].forEach((v, q) => c.sqlite3_bind_double(r, q + 2, v));
        rt.stepReset();
        if (a < L[0]!) L[0] = a;
        if (b < L[1]!) L[1] = b;
        if (e > L[2]!) L[2] = e;
        if (f > L[3]!) L[3] = f;
      }
    } finally {
      st.finalize();
      rt.finalize();
    }
    db.exec({ sql: "INSERT INTO gpkg_contents (table_name, data_type, identifier, min_x, min_y, max_x, max_y, srs_id) VALUES (?,'features',?,?,?,?,?,?)", bind: [ten, ten, ...L, srs] });
    db.exec({ sql: "INSERT INTO gpkg_geometry_columns VALUES (?,'geom',?,?,0,0)", bind: [ten, loai, srs] });
    db.exec({ sql: "INSERT INTO gpkg_ogr_contents VALUES (?,?)", bind: [ten, ds.length] });
    db.exec({ sql: "INSERT INTO gpkg_extensions SELECT ?,'geom',a,b,c FROM mo_rong", bind: [ten] });
    for (const l of this.lenhMau) db.exec(l.replaceAll("bangmau0", ten));
    db.exec("COMMIT");
    return true;
  }

  xong(): Uint8Array {
    try {
      return this.sq.capi.sqlite3_js_db_export(this.db.pointer!);
    } finally {
      this.dong();
    }
  }
  dong() {
    this.db.close();
  }
}

/* ------------------------------------------------------------------ các phiên đang ghi (luồng nền gọi từng bước) */
const phien = new Map<number, TepGpkg>();
let dem = 0;
const lay = (p: number) => {
  const t = phien.get(p);
  if (!t) throw new Error("Luồng ghi GeoPackage đã dừng giữa chừng. Bấm xuất lại.");
  return t;
};
export const gpkgPhien = {
  async mo(mau: Uint8Array) {
    phien.set(++dem, await TepGpkg.mo(mau));
    return dem;
  },
  async them(p: number, ten: string, bangMau: string, ds: DoiTuong[]) {
    return lay(p).them(ten, bangMau, ds);
  },
  async xong(p: number) {
    const t = lay(p);
    phien.delete(p);
    return t.xong();
  },
  async bo(p: number) {
    phien.get(p)?.dong();
    phien.delete(p);
  },
};
