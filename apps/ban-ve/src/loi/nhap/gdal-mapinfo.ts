/**
 * Đọc dữ liệu cần thư viện GDAL (gdal3.js — GDAL 3 biên dịch WebAssembly, LGPL-2.1+, chạy trên máy, không gửi tệp đi):
 * MapInfo TAB native (.TAB/.MAP/.DAT/.ID), ESRI Shapefile (.SHP/.SHX/.DBF/.PRJ), GeoPackage, GeoJSON.
 * Cách làm: GDAL chuyển nguồn sang MIF/MID trong bộ nhớ (ogr2ogr, không đổi hệ, không làm tròn), rồi bộ đọc MIF của
 * phần mềm đọc hình học + thuộc tính; hệ tọa độ đọc từ mệnh đề CoordSys GDAL ghi ra (lấy từ .MAP hoặc .PRJ).
 */
import { docWkt, type KetQuaWkt } from "../wkt";
import { docMif, giaiMa, goiYMaHoa, type KetQuaMif, type MaHoaMapInfo } from "./mapinfo";

/** Phần API gdal3.js được dùng (cùng giao diện trên trình duyệt và Node). */
export interface GdalJs {
  open(tep: unknown[] | unknown): Promise<{ datasets: unknown[]; errors: { message: string }[] }>;
  ogr2ogr(ds: unknown, args: string[], ten?: string): Promise<{ local: string; all: { local: string }[] }>;
  getFileBytes(p: string | { local: string }): Promise<Uint8Array>;
  close(ds: unknown): Promise<void> | void;
  ogrinfo?(ds: unknown, args: string[]): Promise<unknown>;
}

export interface LopGdal {
  tenLop: string;
  mif: Uint8Array;
  mid: Uint8Array | null;
  /** Hệ đọc từ WKT gốc khi MIF của GDAL không giữ được datum (xem loi/wkt.ts); có thì thay cho CoordSys trong MIF. */
  heGoc?: KetQuaWkt;
}

export const DUOI_GDAL = ["tab", "map", "dat", "id", "ind", "shp", "shx", "dbf", "prj", "cpg", "qix", "gpkg", "geojson", "json"];
/** Tệp "chính" của một bộ dữ liệu GDAL (các tệp còn lại đi kèm). */
export const DUOI_CHINH_GDAL = ["tab", "shp", "gpkg", "geojson"];

/** Thay tên cột tạm F_n trong phần đầu MIF bằng tên gốc (UTF-8, trong ngoặc kép). */
function traTenCot(mif: Uint8Array, cot: string[]): Uint8Array {
  const vb = new TextDecoder("latin1").decode(mif.subarray(0, Math.min(mif.length, 2000 + cot.length * 200)));
  const het = vb.search(/^\s*data\s*$/im);
  if (het < 0) return mif;
  const dau = new TextEncoder().encode(vb.slice(0, het).replace(/^(\s*)F_(\d+)(\s+)/gm, (_, a: string, n: string, b: string) => `${a}"${(cot[Number(n) - 1] ?? `F_${n}`).replace(/"/g, "'")}"${b}`));
  const kq = new Uint8Array(dau.length + mif.length - het);
  kq.set(dau);
  kq.set(mif.subarray(het), dau.length);
  return kq;
}

const heGoc = (w: string): Pick<LopGdal, "heGoc"> => {
  const h = w ? docWkt(w) : null;
  return h ? { heGoc: h } : {};
};

export async function chuyenSangMif(gdal: GdalJs, nguon: unknown[]): Promise<LopGdal[]> {
  const r = await gdal.open(nguon);
  const loi = r.errors.map((e) => e.message).filter(Boolean);
  if (!r.datasets.length) throw new Error(`GDAL không mở được bộ tệp${loi.length ? `: ${loi.join("; ")}` : ""} — kiểm tra đã chọn đủ các tệp đi kèm (.TAB cần .MAP, .DAT, .ID; .SHP cần .SHX, .DBF).`);
  const kq: LopGdal[] = [];
  for (const ds of r.datasets) {
    const wkt = new Map<string, string>();
    const truong = new Map<string, string[]>();
    try {
      const inf = (await gdal.ogrinfo?.(ds, ["-json", "-so", "-al"])) as { layers?: { name: string; geometryFields?: { coordinateSystem?: { wkt?: string } }[]; fields?: { name: string }[] }[] } | undefined;
      for (const l of inf?.layers ?? []) {
        wkt.set(l.name, l.geometryFields?.[0]?.coordinateSystem?.wkt ?? "");
        truong.set(l.name, (l.fields ?? []).map((f) => f.name));
      }
    } catch {
      /* không đọc được WKT: dùng CoordSys của MIF như trước */
    }
    // MIF không nhận tên trường có dấu, dấu cách hoặc dài quá 31 ký tự (GDAL báo lỗi, không đọc được tệp): xuất bằng tên tạm F_1… rồi
    // ghi lại tên gốc vào đầu MIF. Chỉ dùng khi cần — tệp có tên trường thường đi đường cũ.
    // Lớp không có cột nào (ranh vẽ tay, GeoJSON "properties": {}): MIF không cột thì GDAL không mở lại được, nên thêm cột số thứ tự "fid".
    const canDoi = [...truong.values()].some((c) => !c.length || c.some((t) => !/^[A-Za-z_][A-Za-z0-9_]{0,30}$/.test(t)));
    const lan: { args: string[]; ten?: string; lop?: string }[] = canDoi
      ? [...truong].map(([lop, cot], i) => ({ lop, ten: `doi-ten-${i}`, args: ["-dialect", "OGRSQL", "-sql", `SELECT ${cot.length ? cot.map((c, k) => `"${c.replace(/"/g, '\\"')}" AS F_${k + 1}`).join(", ") : "FID AS F_1"} FROM "${lop.replace(/"/g, '\\"')}"`, "-nln", `lop_${i}`] }))
      : [{ args: [] }];
    for (const l of lan) {
      const out = await gdal.ogr2ogr(ds, ["-f", "MapInfo File", "-dsco", "FORMAT=MIF", ...l.args], l.ten);
      const theoTen = new Map<string, { mif?: string; mid?: string }>();
      for (const f of out.all?.length ? out.all : [out]) {
        const m = /([^/]+)\.(mif|mid)$/i.exec(f.local);
        if (!m) continue;
        const o = theoTen.get(m[1]!) ?? {};
        o[m[2]!.toLowerCase() as "mif" | "mid"] = f.local;
        theoTen.set(m[1]!, o);
      }
      for (const [tenRa, f] of theoTen) {
        if (!f.mif) continue;
        const tenLop = l.lop ?? tenRa;
        const mif = await gdal.getFileBytes(f.mif);
        kq.push({ tenLop, mif: l.lop ? traTenCot(mif, truong.get(l.lop)!.length ? truong.get(l.lop)! : ["fid"]) : mif, mid: f.mid ? await gdal.getFileBytes(f.mid) : null, ...heGoc(wkt.get(tenLop) ?? (wkt.size === 1 ? [...wkt.values()][0]! : "")) });
      }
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

/** GDAL chạy trong luồng riêng, tệp nạp vào MEMFS theo khối (dùng cho bảng MapInfo hàng trăm MB — bản đồ rừng).
 *  Khác `layGdalTrinhDuyet`: không dùng WORKERFS (bị phình bộ nhớ trên Chromium với tệp .MAP lớn). */
export interface GdalMemfs extends GdalJs {
  ogrinfo(ds: unknown, a: string[]): Promise<unknown>;
  /** Ghi tệp vào /input/, trả về đường dẫn trong MEMFS. */
  ghi(tep: File[]): Promise<string[]>;
  xoa(duongDan: string[]): Promise<void>;
  /** Cho tệp kết quả `/output/<ten>` nằm trên đĩa thay vì bộ nhớ (chỉ luồng GDAL của trình duyệt); false = máy không hỗ trợ. */
  moDia?(ten: string): Promise<boolean>;
  /** Đóng tệp trên đĩa, trả về File đọc dần. */
  layDia?(): Promise<File>;
  /** Bỏ tệp tạm trên đĩa. */
  boDia?(): Promise<void>;
  docDoan?(p: string, tu: number, dai: number): Promise<Uint8Array>;
}

let gdalMemfs: GdalMemfs | null = null;
export function layGdalMemfs(): GdalMemfs {
  if (gdalMemfs) return gdalMemfs;
  const w = new Worker(new URL("./gdal-memfs.worker.js", document.baseURI).href);
  let so = 0;
  const cho = new Map<number, { ok: (v: unknown) => void; loi: (e: Error) => void }>();
  w.onmessage = (e: MessageEvent<{ id: number; kq?: unknown; loi?: string }>) => {
    const c = cho.get(e.data.id);
    if (!c) return;
    cho.delete(e.data.id);
    if (e.data.loi !== undefined) c.loi(new Error(e.data.loi));
    else c.ok(e.data.kq);
  };
  w.onerror = (e) => {
    for (const c of cho.values()) c.loi(new Error(`Luồng GDAL dừng: ${e.message || "thiếu bộ nhớ?"}`));
    cho.clear();
    w.terminate();
    gdalMemfs = null;
  };
  const goi = <T>(ham: string, ...args: unknown[]) =>
    new Promise<T>((ok, loi) => {
      const id = ++so;
      cho.set(id, { ok: ok as (v: unknown) => void, loi });
      w.postMessage({ id, ham, args });
    });
  gdalMemfs = {
    open: (t) => goi("open", t),
    ogr2ogr: (ds, a, ten) => goi("ogr2ogr", ds, a, ten),
    ogrinfo: (ds, a) => goi("ogrinfo", ds, a),
    getFileBytes: (p) => goi("getFileBytes", p),
    close: (ds) => goi("close", ds),
    ghi: (t) => goi("ghi", t),
    xoa: (d) => goi("xoa", d),
    moDia: (t) => goi("moDia", t),
    layDia: () => goi("layDia"),
    boDia: () => goi("boDia"),
    docDoan: (d, tu, dai) => goi("docDoan", d, tu, dai),
  };
  return gdalMemfs;
}
