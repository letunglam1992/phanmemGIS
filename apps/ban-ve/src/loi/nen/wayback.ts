/**
 * Ảnh vệ tinh lịch sử — Esri World Imagery Wayback (miễn phí, không cần khóa; cùng nguồn với nền "Ảnh vệ tinh").
 * - Danh sách mốc: tệp cấu hình công khai `waybackconfig.json` (mỗi mốc = một lần Esri phát hành bộ ảnh).
 * - Mốc có thay đổi tại một vị trí: dịch vụ `tilemap` trả `select` = mốc gần nhất mà ô ảnh tại đó thực sự đổi;
 *   lùi dần từ mốc mới nhất (cách làm của ứng dụng Wayback của Esri) — chỉ vài chục yêu cầu.
 * - Ngày chụp thật, độ phân giải, nguồn ảnh: lớp metadata của từng mốc (truy vấn điểm).
 * Ngày phát hành ≠ ngày chụp: giao diện ghi rõ cả hai.
 */
export const URL_CAU_HINH_WAYBACK = "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json";
const URL_TILEMAP = "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tilemap";

export interface MocWayback {
  /** số hiệu phát hành (releaseNum) */
  so: number;
  /** ngày phát hành YYYY-MM-DD */
  ngay: string;
  ten: string;
  /** mẫu URL ô {z}/{y}/{x} */
  url: string;
  urlMetadata: string;
}

export interface ThongTinChup {
  /** ngày chụp YYYY-MM-DD (SRC_DATE2) */
  ngayChup: string | null;
  nguon: string | null;
  /** độ phân giải m/điểm ảnh */
  doPhanGiai: number | null;
  doChinhXac: number | null;
}

type LayJson = (url: string) => Promise<unknown>;
const layJsonMacDinh: LayJson = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} — ${url.split("?")[0]}`);
  return r.json();
};

/** Đọc cấu hình → danh sách mốc, MỚI NHẤT trước. */
export function docCauHinhWayback(json: unknown): MocWayback[] {
  if (!json || typeof json !== "object") throw new Error("Cấu hình Wayback không đúng dạng.");
  const ds: MocWayback[] = [];
  for (const [k, v] of Object.entries(json as Record<string, { itemTitle?: string; itemURL?: string; metadataLayerUrl?: string }>)) {
    const ngay = v?.itemTitle?.match(/(\d{4}-\d{2}-\d{2})/)?.[1];
    if (!ngay || !v.itemURL) continue;
    ds.push({ so: Number(k), ngay, ten: v.itemTitle!, url: v.itemURL.replace("{level}", "{z}").replace("{row}", "{y}").replace("{col}", "{x}"), urlMetadata: v.metadataLayerUrl ?? "" });
  }
  if (!ds.length) throw new Error("Cấu hình Wayback không có mốc nào.");
  return ds.sort((a, b) => b.ngay.localeCompare(a.ngay) || b.so - a.so);
}

export async function taiMocWayback(layJson: LayJson = layJsonMacDinh): Promise<MocWayback[]> {
  return docCauHinhWayback(await layJson(URL_CAU_HINH_WAYBACK));
}

/** Ô XYZ (Web Mercator) chứa điểm kinh độ/vĩ độ ở mức z. */
export function oTaiDiem(lon: number, lat: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return { x: Math.min(n - 1, Math.max(0, x)), y: Math.min(n - 1, Math.max(0, y)) };
}

/**
 * Các mốc có ảnh thay đổi tại điểm (lon, lat) ở mức z (mới nhất trước). `ds`: danh sách mốc mới nhất trước.
 * Dừng khi ô không còn ảnh (`data[0] = 0`) hoặc hết mốc. `toiDa`: chặn số yêu cầu.
 */
export async function mocCoThayDoi(ds: MocWayback[], lon: number, lat: number, z: number, layJson: LayJson = layJsonMacDinh, toiDa = 80): Promise<MocWayback[]> {
  const { x, y } = oTaiDiem(lon, lat, z);
  const viTri = new Map(ds.map((m, i) => [m.so, i]));
  const kq: MocWayback[] = [];
  let i = 0;
  for (let lan = 0; lan < toiDa && i < ds.length; lan++) {
    const m = ds[i]!;
    const tm = (await layJson(`${URL_TILEMAP}/${m.so}/${z}/${y}/${x}`)) as { data?: number[]; select?: number[] };
    if (!tm?.data?.[0]) break;
    const so = tm.select?.[0] ?? m.so;
    const j = viTri.get(so) ?? i;
    if (!kq.some((k) => k.so === ds[j]!.so)) kq.push(ds[j]!);
    i = Math.max(j, i) + 1;
  }
  return kq;
}

/** Lớp metadata theo mức zoom (lớp 0 = mức 23 … lớp 13 = mức 10), như ứng dụng Wayback. */
export function lopMetadata(z: number): number {
  return Math.min(Math.max(23 - Math.round(z), 0), 13);
}

export async function thongTinChup(m: MocWayback, lon: number, lat: number, z: number, layJson: LayJson = layJsonMacDinh): Promise<ThongTinChup> {
  if (!m.urlMetadata) return { ngayChup: null, nguon: null, doPhanGiai: null, doChinhXac: null };
  const q = new URLSearchParams({
    f: "json",
    where: "1=1",
    outFields: "SRC_DATE2,NICE_DESC,SRC_DESC,SAMP_RES,SRC_ACC",
    geometry: JSON.stringify({ spatialReference: { wkid: 4326 }, x: lon, y: lat }),
    geometryType: "esriGeometryPoint",
    spatialRel: "esriSpatialRelIntersects",
    returnGeometry: "false",
  });
  const r = (await layJson(`${m.urlMetadata}/${lopMetadata(z)}/query?${q}`)) as { features?: { attributes?: Record<string, unknown> }[] };
  const a = r?.features?.[0]?.attributes;
  if (!a) return { ngayChup: null, nguon: null, doPhanGiai: null, doChinhXac: null };
  const t = Number(a.SRC_DATE2);
  const so = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  return {
    ngayChup: Number.isFinite(t) && t > 0 ? new Date(t).toISOString().slice(0, 10) : null,
    nguon: String(a.NICE_DESC ?? a.SRC_DESC ?? "") || null,
    doPhanGiai: so(a.SAMP_RES),
    doChinhXac: so(a.SRC_ACC),
  };
}

export const ngayVn = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "chưa rõ");
