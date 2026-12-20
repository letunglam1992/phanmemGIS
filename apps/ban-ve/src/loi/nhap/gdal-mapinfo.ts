/**
 * Đọc dữ liệu cần thư viện GDAL (gdal3.js — GDAL 3 biên dịch WebAssembly, LGPL-2.1+, chạy trên máy, không gửi tệp đi):
 * MapInfo TAB native (.TAB/.MAP/.DAT/.ID), ESRI Shapefile (.SHP/.SHX/.DBF/.PRJ), GeoPackage, GeoJSON.
 * Cách làm: GDAL chuyển nguồn sang MIF/MID trong bộ nhớ (ogr2ogr, không đổi hệ, không làm tròn), rồi bộ đọc MIF của
 * phần mềm đọc hình học + thuộc tính; hệ tọa độ đọc từ mệnh đề CoordSys GDAL ghi ra (lấy từ .MAP hoặc .PRJ).
 */
import { docMif, giaiMa, goiYMaHoa, type KetQuaMif, type MaHoaMapInfo } from "./mapinfo";

/** Phần API gdal3.js được dùng (cùng giao diện trên trình duyệt và Node). */
export interface GdalJs {
  open(tep: unknown[] | unknown): Promise<{ datasets: unknown[]; errors: { message: string }[] }>;
  ogr2ogr(ds: unknown, args: string[], ten?: string): Promise<{ local: string; all: { local: string }[] }>;
  getFileBytes(p: string | { local: string }): Promise<Uint8Array>;
  close(ds: unknown): Promise<void> | void;
}

export interface LopGdal {
  tenLop: string;
  mif: Uint8Array;
  mid: Uint8Array | null;
}

export const DUOI_GDAL = ["tab", "map", "dat", "id", "ind", "shp", "shx", "dbf", "prj", "cpg", "qix", "gpkg", "geojson", "json"];
/** Tệp "chính" của một bộ dữ liệu GDAL (các tệp còn lại đi kèm). */
export const DUOI_CHINH_GDAL = ["tab", "shp", "gpkg", "geojson"];

export async function chuyenSangMif(gdal: GdalJs, nguon: unknown[]): Promise<LopGdal[]> {
  const r = await gdal.open(nguon);
  const loi = r.errors.map((e) => e.message).filter(Boolean);
  if (!r.datasets.length) throw new Error(`GDAL không mở được bộ tệp${loi.length ? `: ${loi.join("; ")}` : ""} — kiểm tra đã chọn đủ các tệp đi kèm (.TAB cần .MAP, .DAT, .ID; .SHP cần .SHX, .DBF).`);
  const kq: LopGdal[] = [];
  for (const ds of r.datasets) {
    const out = await gdal.ogr2ogr(ds, ["-f", "MapInfo File", "-dsco", "FORMAT=MIF"]);
    const ds2 = out.all?.length ? out.all : [out];
    const theoTen = new Map<string, { mif?: string; mid?: string }>();
    for (const f of ds2) {
      const m = /([^/]+)\.(mif|mid)$/i.exec(f.local);
      if (!m) continue;
      const o = theoTen.get(m[1]!) ?? {};
      o[m[2]!.toLowerCase() as "mif" | "mid"] = f.local;
      theoTen.set(m[1]!, o);
    }
    for (const [tenLop, f] of theoTen) {
      if (!f.mif) continue;
      kq.push({ tenLop, mif: await gdal.getFileBytes(f.mif), mid: f.mid ? await gdal.getFileBytes(f.mid) : null });
    }
    await gdal.close(ds);
  }
  return kq;
}

/** Đọc một lớp MIF/MID (từ GDAL hoặc tệp người dùng chọn) theo bảng mã; trả kèm gợi ý bảng mã. */
export function docLopMif(mif: Uint8Array, mid: Uint8Array | null, tenTep: string, ma?: MaHoaMapInfo): KetQuaMif & { maHoa: MaHoaMapInfo; goiY: ReturnType<typeof goiYMaHoa> } {
  const charset = /charset\s+"([^"]*)"/i.exec(new TextDecoder("latin1").decode(mif.subarray(0, 2000)))?.[1] ?? null;
  const mau = new Uint8Array([...mif.subarray(0, 200000), ...(mid ? mid.subarray(0, 200000) : [])]);
  const goiY = goiYMaHoa(charset, mau);
  const maHoa = ma ?? goiY.ma;
  return { ...docMif(giaiMa(mif, maHoa), mid ? giaiMa(mid, maHoa) : null, tenTep), maHoa, goiY };
}

let gdalTrinhDuyet: Promise<GdalJs> | null = null;

/** Khởi tạo GDAL trên trình duyệt (tải ~40 MB WebAssembly từ thư mục /gdal/ của chính ứng dụng — lần đầu mất vài giây). */
export function layGdalTrinhDuyet(): Promise<GdalJs> {
  if (!gdalTrinhDuyet) {
    gdalTrinhDuyet = import("gdal3.js").then((m) => {
      const goc = new URL("./gdal/", document.baseURI).href;
      const init = (m as unknown as { default: (o: unknown) => Promise<GdalJs> }).default;
      return init({ paths: { wasm: `${goc}gdal3WebAssembly.wasm`, data: `${goc}gdal3WebAssembly.data`, js: `${goc}gdal3.js` }, useWorker: true });
    });
    gdalTrinhDuyet.catch(() => (gdalTrinhDuyet = null));
  }
  return gdalTrinhDuyet;
}
