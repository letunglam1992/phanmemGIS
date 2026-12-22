/**
 * Xuất dữ liệu GIS bằng GDAL (gdal3.js, chạy trên máy): Shapefile, GeoPackage, GeoJSON, MapInfo TAB.
 * Tọa độ đưa vào GDAL dạng số thực đủ chữ số (không làm tròn). Các phần cùng bản ghi vẫn là đối tượng riêng như trong phần mềm.
 * - Shapefile: mỗi tệp một loại hình → tách _vung/_duong/_diem; tên trường tối đa 10 ký tự ASCII → đổi tên, kèm bảng đối chiếu.
 * - GeoJSON: theo RFC 7946 chỉ dùng WGS-84 → bộ gọi phải đổi hệ trước.
 */
import { strToU8, zipSync } from "fflate";
import { chuoiProj, type HeToaDo } from "../he-toa-do";
import { ghiWkt } from "../wkt";
import { cacPhanVung, moiToaDo, type DoiTuong, type PhanVung, type ToaDo } from "../kieu";

export type DinhDangGis = "shp" | "gpkg" | "geojson" | "tab";
/** Phần API GDAL dùng khi ghi. */
export interface GdalGhi {
  open(tep: unknown): Promise<{ datasets: unknown[]; errors: { message: string }[] }>;
  ogr2ogr(ds: unknown, args: string[], ten?: string): Promise<{ local: string; all: { local: string }[] }>;
  getFileBytes(p: string | { local: string }): Promise<Uint8Array>;
  close(ds: unknown): Promise<void> | void;
}
export interface LopGis {
  ten: string;
  he: HeToaDo;
  doiTuong: DoiTuong[];
}

const boDau = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
export const tenAnToan = (s: string, dai = 60) => boDau(s).replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, dai) || "lop";

/** Tên trường ASCII ≤ `dai` ký tự (Shapefile 10, MapInfo 31), không trùng (không phân biệt hoa thường). */
export function tenTruongNgan(cot: string[], dai = 10): Map<string, string> {
  const dung = new Set<string>(), m = new Map<string, string>();
  for (const c of cot) {
    const goc = boDau(c).replace(/[^A-Za-z0-9_]+/g, "_").replace(/^(\d)/, "F$1").slice(0, dai) || "TRUONG";
    let t = goc;
    for (let i = 1; dung.has(t.toUpperCase()); i++) t = `${goc.slice(0, dai - 1 - String(i).length)}_${i}`;
    dung.add(t.toUpperCase());
    m.set(c, t);
  }
  return m;
}

const NHOM = { vung: "vung", duong: "duong", diem: "diem", chu: "diem" } as const;
const kin = (v: ToaDo[]) => [...v, v[0]!];
const vungGj = (p: PhanVung) => [kin(p.toaDo), ...(p.lo ?? []).map(kin)];

/** GeoJSON (tọa độ giữ nguyên hệ của lớp) làm cầu nối vào GDAL. Cột chỉ là số khi MỌI giá trị là số — tránh mất số 0 đầu ("007"). */
export function geojsonTam(ds: DoiTuong[], doiTen?: Map<string, string>): string {
  const cot = new Map<string, boolean>();
  for (const d of ds) for (const [k, v] of Object.entries(d.thuocTinh)) if (v !== "" && v !== undefined) cot.set(k, (cot.get(k) ?? true) && typeof v === "number" && Number.isFinite(v));
  for (const d of ds) for (const k of Object.keys(d.thuocTinh)) if (!cot.has(k)) cot.set(k, false);
  const f = ds.map((d) => {
    const p: Record<string, string | number | null> = {};
    for (const [k, laSo] of cot) {
      const v = d.thuocTinh[k];
      p[doiTen?.get(k) ?? k] = v === undefined || v === "" ? null : laSo ? v : String(v);
    }
    if (d.nhan) p[doiTen?.get("nhan") ?? "nhan"] = d.nhan;
    const g = d.loai === "vung" ? (d.phanThem?.length ? { type: "MultiPolygon", coordinates: cacPhanVung(d).map(vungGj) } : { type: "Polygon", coordinates: vungGj(d) }) : d.loai === "duong" ? { type: "LineString", coordinates: d.toaDo } : { type: "Point", coordinates: d.toaDo[0] };
    return JSON.stringify({ type: "Feature", properties: p, geometry: g });
  });
  return `{"type":"FeatureCollection","features":[\n${f.join(",\n")}\n]}`;
}

/** TAB lưu tọa độ số nguyên 32 bit trong khung đã khai: khung mặc định của GDAL làm sai tới ~1 cm. Khai khung sát dữ liệu (nới 10% + 100 đơn vị). */
function khungTab(ds: DoiTuong[]): string {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const d of ds) for (const [x, y] of moiToaDo(d)) b[0] = Math.min(b[0]!, x), b[1] = Math.min(b[1]!, y), b[2] = Math.max(b[2]!, x), b[3] = Math.max(b[3]!, y);
  const n = Math.max(b[2]! - b[0]!, b[3]! - b[1]!) * 0.1 + (Math.abs(b[2]!) > 360 ? 100 : 0.001);
  return [Math.floor((b[0]! - n) * 1000) / 1000, Math.floor((b[1]! - n) * 1000) / 1000, Math.ceil((b[2]! + n) * 1000) / 1000, Math.ceil((b[3]! + n) * 1000) / 1000].join(",");
}

const cotCua = (ds: DoiTuong[]) => [...new Set([...ds.flatMap((d) => Object.keys(d.thuocTinh)), ...(ds.some((d) => d.nhan) ? ["nhan"] : [])])];

/** `taoTep`: đưa tệp trong bộ nhớ thành đối tượng GDAL mở được (File trên trình duyệt, đường dẫn trên Node). */
export async function xuatGis(gdal: GdalGhi, taoTep: (ten: string, u8: Uint8Array) => unknown, dsLop: LopGis[], dd: DinhDangGis, tenGoc: string): Promise<{ bytes: Uint8Array; ten: string; mime: string; ghiChu: string[] }> {
  const ghiChu: string[] = [];
  const ra: Record<string, Uint8Array> = {};
  const doiChieu: string[] = [];
  const tenDung = new Set<string>();
  const srs = (h: HeToaDo) => ghiWkt(h) ?? chuoiProj(h);
  let i = 0;
  let coGpkg = false;
  for (const l of dsLop) {
    const nhom = new Map<string, DoiTuong[]>();
    for (const d of l.doiTuong) {
      const n = nhom.get(NHOM[d.loai]);
      if (n) n.push(d);
      else nhom.set(NHOM[d.loai], [d]);
    }
    for (const [n, ds] of dd === "geojson" || dd === "tab" ? [["", l.doiTuong] as const] : nhom) {
      if (!ds.length) continue;
      const goc = `${tenAnToan(l.ten, 40)}${nhom.size > 1 && n ? `_${n}` : ""}`;
      let ten = goc;
      for (let k = 2; tenDung.has(ten.toLowerCase()); k++) ten = `${goc}_${k}`;
      tenDung.add(ten.toLowerCase());
      const doiTen = dd === "shp" ? tenTruongNgan(cotCua(ds), 10) : dd === "tab" ? tenTruongNgan(cotCua(ds), 31) : undefined;
      doiTen?.forEach((moi, cu) => moi !== cu && doiChieu.push(`${ten}.${dd}\t${moi}\t${cu}`));
      const mo = await gdal.open(taoTep(`xg-${Date.now()}-${++i}.geojson`, strToU8(geojsonTam(ds, doiTen))));
      if (!mo.datasets.length) throw new Error(`GDAL không nhận dữ liệu lớp "${l.ten}": ${mo.errors.map((e) => e.message).join("; ")}`);
      const chung = ["-a_srs", srs(l.he), "-nln", ten, ...(dd === "gpkg" && ds.some((d) => d.phanThem?.length) ? ["-nlt", "PROMOTE_TO_MULTI"] : [])];
      const args = {
        shp: ["-f", "ESRI Shapefile", "-lco", "ENCODING=UTF-8"],
        gpkg: ["-f", "GPKG", ...(coGpkg ? ["-update"] : []), "-lco", "GEOMETRY_NAME=geom"],
        geojson: ["-f", "GeoJSON", "-lco", "COORDINATE_PRECISION=9", "-lco", "RFC7946=NO"],
        tab: ["-f", "MapInfo File", "-lco", "ENCODING=UTF-8", "-lco", `BOUNDS=${khungTab(ds)}`],
      }[dd];
      const out = await gdal.ogr2ogr(mo.datasets[0], [...args, ...(dd === "geojson" ? ["-a_srs", "EPSG:4326", "-nln", ten] : chung)], dd === "gpkg" ? tenAnToan(tenGoc) : `${ten}-${i}`);
      coGpkg = true;
      await gdal.close(mo.datasets[0]);
      for (const t of out.all?.length ? out.all : [out]) {
        const duoi = /\.([a-z0-9]+)$/i.exec(t.local)?.[1];
        if (duoi) ra[`${dd === "gpkg" ? "du-lieu" : ten}.${duoi.toLowerCase()}`] = await gdal.getFileBytes(t.local);
      }
    }
  }
  const tep = Object.keys(ra);
  if (!tep.length) throw new Error("Không có đối tượng nào để xuất.");
  if (doiChieu.length) {
    ra["ten-truong.txt"] = strToU8(`\ufeffTệp\tTên trong tệp\tTên gốc\r\n${doiChieu.join("\r\n")}\r\n`);
    ghiChu.push(`${doiChieu.length} tên trường phải đổi (bỏ dấu/rút gọn) theo giới hạn của ${dd === "shp" ? "Shapefile" : "MapInfo"} — xem ten-truong.txt trong tệp nén.`);
  }
  if (tep.length === 1 && !doiChieu.length) {
    const d = tep[0]!.split(".").pop()!;
    return { bytes: ra[tep[0]!]!, ten: `${tenGoc}.${d}`, mime: d === "gpkg" ? "application/geopackage+sqlite3" : "application/geo+json", ghiChu };
  }
  return { bytes: zipSync(ra, { level: 6 }), ten: `${tenGoc}_${dd}.zip`, mime: "application/zip", ghiChu };
}
