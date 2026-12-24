/**
 * Xuất dữ liệu GIS bằng GDAL (gdal3.js, chạy trên máy): Shapefile, GeoPackage, GeoJSON, MapInfo TAB.
 * Tọa độ đưa vào GDAL dạng số thực đủ chữ số (không làm tròn). Các phần cùng bản ghi vẫn là đối tượng riêng như trong phần mềm.
 * - Shapefile: mỗi tệp một loại hình → tách _vung/_duong/_diem; tên trường tối đa 10 ký tự ASCII → đổi tên, kèm bảng đối chiếu.
 * - GeoJSON: theo RFC 7946 chỉ dùng WGS-84 → bộ gọi phải đổi hệ trước.
 */
import { strFromU8, strToU8, zipSync } from "fflate";
import { khungCua } from "../hinh-gon";
import { chuoiProj, type HeToaDo } from "../he-toa-do";
import { ghiWkt } from "../wkt";
import { cacPhanVung, type DoiTuong, type PhanVung, type ToaDo } from "../kieu";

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

/** Các cột thuộc tính theo thứ tự gặp; true = cột số (mọi giá trị có mặt đều là số). */
export function cotXuat(ds: DoiTuong[]): Map<string, boolean> {
  const cot = new Map<string, boolean>();
  for (const d of ds) for (const [k, v] of Object.entries(d.thuocTinh)) if (v !== "" && v !== undefined) cot.set(k, (cot.get(k) ?? true) && typeof v === "number" && Number.isFinite(v));
  for (const d of ds) for (const k of Object.keys(d.thuocTinh)) if (!cot.has(k)) cot.set(k, false);
  return cot;
}
/** GeoJSON (tọa độ giữ nguyên hệ của lớp) làm cầu nối vào GDAL. Cột chỉ là số khi MỌI giá trị là số — tránh mất số 0 đầu ("007"). */
export function geojsonTam(ds: DoiTuong[], doiTen?: Map<string, string>): string {
  return strFromU8(geojsonByte(ds, doiTen));
}
/** Như `geojsonTam`, ghi thẳng ra byte từng phần: bản đồ vài triệu đỉnh không phải ghép thành một chuỗi quá dài. */
export function geojsonByte(ds: DoiTuong[], doiTen?: Map<string, string>): Uint8Array {
  const cot = cotXuat(ds);
  const f = (d: DoiTuong) => {
    const p: Record<string, string | number | null> = {};
    for (const [k, laSo] of cot) {
      const v = d.thuocTinh[k];
      p[doiTen?.get(k) ?? k] = v === undefined || v === "" ? null : laSo ? v : String(v);
    }
    if (d.nhan) p[doiTen?.get("nhan") ?? "nhan"] = d.nhan;
    const g = d.loai === "vung" ? (d.phanThem?.length ? { type: "MultiPolygon", coordinates: cacPhanVung(d).map(vungGj) } : { type: "Polygon", coordinates: vungGj(d) }) : d.loai === "duong" ? { type: "LineString", coordinates: d.toaDo } : { type: "Point", coordinates: d.toaDo[0] };
    return JSON.stringify({ type: "Feature", properties: p, geometry: g });
  };
  const manh: Uint8Array[] = [strToU8('{"type":"FeatureCollection","features":[\n')];
  let gom: string[] = [], dai = 0;
  const xa = (het: boolean) => {
    if (gom.length) manh.push(strToU8(gom.join(",\n") + (het ? "" : ",\n")));
    gom = [];
    dai = 0;
  };
  ds.forEach((d, k) => {
    const t = f(d);
    gom.push(t);
    dai += t.length;
    if (dai > 4_000_000 && k < ds.length - 1) xa(false);
  });
  xa(true);
  manh.push(strToU8("\n]}"));
  const kq = new Uint8Array(manh.reduce((s, m) => s + m.length, 0));
  let p = 0;
  for (const m of manh) kq.set(m, p), (p += m.length);
  return kq;
}

/** TAB lưu tọa độ số nguyên 32 bit trong khung đã khai: khung mặc định của GDAL làm sai tới ~1 cm. Khai khung sát dữ liệu (nới 10% + 100 đơn vị). */
function khungTab(ds: DoiTuong[]): string {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const k of ds.map(khungCua)) b[0] = Math.min(b[0]!, k[0]), b[1] = Math.min(b[1]!, k[1]), b[2] = Math.max(b[2]!, k[2]), b[3] = Math.max(b[3]!, k[3]);
  const n = Math.max(b[2]! - b[0]!, b[3]! - b[1]!) * 0.1 + (Math.abs(b[2]!) > 360 ? 100 : 0.001);
  return [Math.floor((b[0]! - n) * 1000) / 1000, Math.floor((b[1]! - n) * 1000) / 1000, Math.ceil((b[2]! + n) * 1000) / 1000, Math.ceil((b[3]! + n) * 1000) / 1000].join(",");
}

const cotCua = (ds: DoiTuong[]) => [...new Set([...ds.flatMap((d) => Object.keys(d.thuocTinh)), ...(ds.some((d) => d.nhan) ? ["nhan"] : [])])];

/** Ghi GeoPackage thẳng bằng SQLite (`gpkg.ts`): `mo` nhận tệp mẫu do GDAL tạo, trả về số phiên; `them` trả false khi dữ liệu có chỗ phải để GDAL ghi. */
export interface GhiGpkg {
  mo(mau: Uint8Array): Promise<number>;
  them(phien: number, ten: string, bangMau: string, ds: DoiTuong[]): Promise<boolean>;
  xong(phien: number): Promise<Uint8Array>;
  bo(phien: number): Promise<void>;
}
type BangXuat = { ten: string; srs: string; ds: DoiTuong[] };
/** GDAL chỉ tạo tệp mẫu (mỗi hệ tọa độ một bảng có một hình) để giữ đúng khai báo hệ tọa độ, cấu trúc bảng; dữ liệu ghi thẳng, nhanh hơn nhiều lần. null: để GDAL ghi cả. */
async function gpkgThang(gdal: GdalGhi, taoTep: (ten: string, u8: Uint8Array) => unknown, bang: BangXuat[], g: GhiGpkg): Promise<Uint8Array | null> {
  const he = [...new Set(bang.map((b) => b.srs))];
  const hinh = strToU8('{"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1],[0,0]]]}}]}');
  let tep: string | null = null;
  for (const [i, h] of he.entries()) {
    const mo = await gdal.open(taoTep(`xm-${Date.now()}-${i}.geojson`, hinh));
    if (!mo.datasets.length) return null;
    const out = await gdal.ogr2ogr(mo.datasets[0], ["-f", "GPKG", ...(i ? ["-update"] : []), "-lco", "GEOMETRY_NAME=geom", "-a_srs", h, "-nln", `bangmau${i}`], `xm-${bang.length}-${he.length}-${phienMau}`);
    await gdal.close(mo.datasets[0]);
    tep = (out.all?.length ? out.all : [out]).find((t) => /\.gpkg$/i.test(t.local))?.local ?? tep;
  }
  phienMau++;
  if (!tep) return null;
  // không nạp được SQLite thì vẫn xuất được bằng GDAL
  const p = await g.mo(await gdal.getFileBytes(tep)).catch(() => null);
  if (p === null) return null;
  let xong = false;
  try {
    for (const b of bang) if (!(await g.them(p, b.ten, `bangmau${he.indexOf(b.srs)}`, b.ds))) return null;
    const u8 = await g.xong(p);
    xong = true;
    return u8;
  } finally {
    if (!xong) await g.bo(p).catch(() => undefined);
  }
}
let phienMau = 0;

/** `taoTep`: đưa tệp trong bộ nhớ thành đối tượng GDAL mở được (File trên trình duyệt, đường dẫn trên Node). */
export async function xuatGis(gdal: GdalGhi, taoTep: (ten: string, u8: Uint8Array) => unknown, dsLop: LopGis[], dd: DinhDangGis, tenGoc: string, tam: (ds: DoiTuong[], doiTen?: Map<string, string>) => Uint8Array | Promise<Uint8Array> = geojsonByte, gpkg: GhiGpkg | null = null): Promise<{ bytes: Uint8Array; ten: string; mime: string; ghiChu: string[] }> {
  const ghiChu: string[] = [];
  const ra: Record<string, Uint8Array> = {};
  const doiChieu: string[] = [];
  const tenDung = new Set<string>();
  const srs = (h: HeToaDo) => ghiWkt(h) ?? chuoiProj(h);
  let i = 0;
  let coGpkg = false, tepGpkg: string | null = null;
  const bang: (BangXuat & { l: LopGis })[] = [];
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
      bang.push({ ten, srs: srs(l.he), ds, l });
    }
  }
  const thang = dd === "gpkg" && gpkg && bang.length ? await gpkgThang(gdal, taoTep, bang, gpkg) : null;
  if (thang) ra["du-lieu.gpkg"] = thang;
  else {
    for (const { ten, ds, l } of bang) {
      const doiTen = dd === "shp" ? tenTruongNgan(cotCua(ds), 10) : dd === "tab" ? tenTruongNgan(cotCua(ds), 31) : undefined;
      doiTen?.forEach((moi, cu) => moi !== cu && doiChieu.push(`${ten}.${dd}\t${moi}\t${cu}`));
      const mo = await gdal.open(taoTep(`xg-${Date.now()}-${++i}.geojson`, await tam(ds, doiTen)));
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
        // GeoPackage gộp mọi lớp vào một tệp: chỉ lấy ra một lần khi đã ghi xong lớp cuối
        if (dd === "gpkg") tepGpkg = duoi?.toLowerCase() === "gpkg" ? t.local : tepGpkg;
        else if (duoi) ra[`${ten}.${duoi.toLowerCase()}`] = await gdal.getFileBytes(t.local);
      }
    }
  }
  if (tepGpkg) ra["du-lieu.gpkg"] = await gdal.getFileBytes(tepGpkg);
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
