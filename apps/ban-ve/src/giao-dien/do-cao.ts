/**
 * Độ cao mặt đất cho bản đồ 3D: ô "Terrain Tiles" (Tilezen/Mapzen, AWS Open Data, miễn phí, không cần khóa), dạng terrarium:
 * độ cao (m) = R × 256 + G + B / 256 − 32768. Ở Sơn La nguồn chính là SRTM, lưới khoảng 30 m, độ cao so với mực nước biển.
 * Chỉ để xem địa hình, không dùng tính khối lượng, cao độ thiết kế.
 */
import { docONen } from "./kho-nen";

export const URL_DO_CAO = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
export const NGUON_DO_CAO = "Độ cao: Terrain Tiles (Tilezen, AWS Open Data), nguồn SRTM lưới khoảng 30 m";
/** Mức ô chi tiết nhất dùng tới (khoảng 18 m/điểm ảnh ở vĩ độ 21), đã mịn hơn dữ liệu gốc. */
export const MUC_TOI_DA = 13;
const CANH = 256;
export const giaiDoCao = (r: number, g: number, b: number) => r * 256 + g + b / 256 - 32768;

type O = Float32Array | null;
const nho = new Map<string, Promise<O>>();
const NHO_TOI_DA = 120;
async function taiO(z: number, x: number, y: number): Promise<O> {
  // có gói ngoại tuyến thì lấy trong máy trước: cùng nguồn dữ liệu, không cần mạng
  const san = await docONen("cao", z, x, y);
  let tep: Blob;
  if (san) tep = new Blob([san as Uint8Array<ArrayBuffer>], { type: "image/png" });
  else {
    const r = await fetch(`${URL_DO_CAO}/${z}/${x}/${y}.png`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    tep = await r.blob();
  }
  const bm = await createImageBitmap(tep, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const c = document.createElement("canvas");
  c.width = c.height = CANH;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(bm, 0, 0);
  bm.close();
  const d = g.getImageData(0, 0, CANH, CANH).data, ra = new Float32Array(CANH * CANH);
  for (let i = 0; i < ra.length; i++) ra[i] = giaiDoCao(d[i * 4]!, d[i * 4 + 1]!, d[i * 4 + 2]!);
  return ra;
}
function layO(z: number, x: number, y: number): Promise<O> {
  const k = `${z}/${x}/${y}`;
  let p = nho.get(k);
  if (p) nho.delete(k);
  else
    p = taiO(z, x, y).catch(() => {
      setTimeout(() => nho.delete(k), 15_000); // mất mạng: 15 giây sau mới hỏi lại
      return null;
    });
  nho.set(k, p);
  for (const kk of nho.keys()) {
    if (nho.size <= NHO_TOI_DA) break;
    nho.delete(kk);
  }
  return p;
}
/** Nội suy song tuyến tại (u, v) trong ô, 0–1 từ góc trên trái. */
export function layMauO(o: Float32Array, u: number, v: number): number {
  const n = CANH - 1, x = Math.min(n, Math.max(0, u * CANH - 0.5)), y = Math.min(n, Math.max(0, v * CANH - 0.5));
  const i = Math.min(n - 1, Math.floor(x)), j = Math.min(n - 1, Math.floor(y)), a = x - i, b = y - j;
  return (o[j * CANH + i]! * (1 - a) + o[j * CANH + i + 1]! * a) * (1 - b) + (o[(j + 1) * CANH + i]! * (1 - a) + o[(j + 1) * CANH + i + 1]! * a) * b;
}
/** Ô nằm ngoài phần gói ngoại tuyến phủ: ô quá rộng (gói bắt đầu ở mức 7) hoặc không chạm khung tỉnh Sơn La. */
export function coGoiMaXaTinh(z: number, x: number, y: number): boolean {
  if (z - 3 < 7) return true;
  const n = 2 ** z, kd = (i: number) => (i / n) * 360 - 180, vd = (j: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * j) / n))) * 180) / Math.PI;
  return kd(x + 1) < 103.1 || kd(x) > 105.1 || vd(y) < 20.5 || vd(y + 1) > 22.1;
}
/** Lưới độ cao n × n (từ bắc xuống nam) của ô Web Mercator z/x/y; null = không tải được. */
export async function luoiDoCao(z: number, x: number, y: number, n: number): Promise<Float32Array | null> {
  // một ô nguồn 256 điểm đủ cho 8 × 8 ô hiển thị 33 điểm; không tải được thì lấy ô thô hơn đã có
  for (let s = Math.max(0, Math.min(MUC_TOI_DA, z - 3)), lan = 0; s >= 0 && lan < 4; s--, lan++) {
    const k = 2 ** (z - s), o = await layO(s, Math.floor(x / k), Math.floor(y / k));
    if (!o) continue;
    const u0 = (x % k) / k, v0 = (y % k) / k, ra = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) ra[j * n + i] = layMauO(o, u0 + i / (n - 1) / k, v0 + j / (n - 1) / k);
    return ra;
  }
  return null;
}
/** Độ cao tại từng điểm [kinh độ, vĩ độ] ở mức ô chi tiết nhất; báo lỗi nếu thiếu bất cứ ô nào (không thay bằng ô thô hay số 0). */
export async function doCaoTai(ds: readonly (readonly [number, number])[]): Promise<Float32Array> {
  const n = 2 ** MUC_TOI_DA, o = ds.map(([k, v]) => { const r = (v * Math.PI) / 180; return [((k + 180) / 360) * n, ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n] as const; });
  const can = [...new Set(o.map(([x, y]) => `${Math.floor(x)}/${Math.floor(y)}`))], co = new Map<string, Float32Array>();
  if (can.length > NHO_TOI_DA) throw new Error("Khu vực quá rộng để đọc độ cao.");
  for (let i = 0; i < can.length; i += 8)
    await Promise.all(can.slice(i, i + 8).map(async (k) => {
      const [x, y] = k.split("/").map(Number), t = await layO(MUC_TOI_DA, x!, y!);
      if (!t) throw new Error("Chưa tải được dữ liệu độ cao nên không xét được độ dốc. Kiểm tra mạng hoặc nạp nền ngoại tuyến, hoặc để trống ô độ dốc.");
      co.set(k, t);
    }));
  return Float32Array.from(o, ([x, y]) => layMauO(co.get(`${Math.floor(x)}/${Math.floor(y)}`)!, x % 1, y % 1));
}
