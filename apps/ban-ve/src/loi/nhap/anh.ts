/**
 * Xác định tọa độ từ ảnh — bốn cách, tùy loại ảnh (người dùng chọn; phần mềm không tự đoán vị trí):
 * 1. GeoTIFF: đọc khóa địa lý (ModelTiepoint, ModelPixelScale / ModelTransformation, GeoKey EPSG) trong tệp.
 * 2. Ảnh chụp có EXIF GPS (điện thoại, máy ảnh, flycam): một điểm kinh/vĩ WGS-84 tại vị trí chụp.
 * 3. Ảnh quét bản đồ/bản vẽ không có tọa độ: người dùng đặt điểm khống chế (≥ 2 với Helmert 4 tham số, ≥ 3 với affine
 *    6 tham số), phần mềm giải bình sai bình phương nhỏ nhất, báo số dư từng điểm và sai số trung phương.
 * 4. Ảnh chụp bảng tọa độ (trích lục, biên bản): nhận dạng chữ (OCR, chạy trên máy) → bảng → người dùng soát từng dòng.
 * Ảnh thiếu thông tin nào thì báo rõ thiếu; không gán vị trí giả định.
 */
import type { HeToaDo } from "../he-toa-do";
import type { ToaDo } from "../kieu";
import type { O } from "./bang";

/** Affine pixel → thế giới: E = a·c + b·r + c0; N = d·c + e·r + f0 (c: cột, r: hàng, gốc góc trên-trái ảnh). */
export type Affine = [number, number, number, number, number, number];

export interface DiemKhongChe {
  id: string;
  /** Tọa độ ảnh (cột, hàng — pixel, có phần lẻ). */
  anh: [number, number];
  /** Tọa độ thực [Đông, Bắc] của điểm. */
  thuc: ToaDo;
  ten?: string;
}

export interface KetQuaNan {
  phuongPhap: "helmert" | "affine";
  affine: Affine;
  /** Số dư từng điểm (m): [dE, dN, tổng]. */
  soDu: { id: string; dE: number; dN: number; d: number }[];
  /** Sai số trung phương (RMSE) theo vị trí điểm, đơn vị của hệ thực. */
  rmse: number;
  /** Bậc tự do = 2n − số tham số (0 = vừa đủ điểm, không kiểm tra được). */
  bacTuDo: number;
}

export class LoiNan extends Error {}

/** Giải hệ tuyến tính nhỏ bằng khử Gauss có chọn trụ. */
function giai(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((h, i) => [...h, b[i]!]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i]![k]!) > Math.abs(M[p]![k]!)) p = i;
    if (Math.abs(M[p]![k]!) < 1e-12) throw new LoiNan("Các điểm khống chế thẳng hàng hoặc trùng nhau — không giải được phép nắn");
    [M[k], M[p]] = [M[p]!, M[k]!];
    for (let i = k + 1; i < n; i++) {
      const f = M[i]![k]! / M[k]![k]!;
      for (let j = k; j <= n; j++) M[i]![j]! -= f * M[k]![j]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i]![n]!;
    for (let j = i + 1; j < n; j++) s -= M[i]![j]! * x[j]!;
    x[i] = s / M[i]![i]!;
  }
  return x;
}

/** Bình phương nhỏ nhất: A·x ≈ b → (AᵀA) x = Aᵀb. */
function bpnn(A: number[][], b: number[]): number[] {
  const m = A[0]!.length;
  const N = Array.from({ length: m }, () => new Array<number>(m).fill(0));
  const t = new Array<number>(m).fill(0);
  A.forEach((h, i) => {
    for (let j = 0; j < m; j++) {
      t[j]! += h[j]! * b[i]!;
      for (let k = 0; k < m; k++) N[j]![k]! += h[j]! * h[k]!;
    }
  });
  return giai(N, t);
}

/**
 * Nắn ảnh theo điểm khống chế. Tọa độ được dời về trọng tâm trước khi giải (tránh mất độ chính xác với số VN-2000 lớn).
 * Helmert 4 tham số: giữ hình dạng (đồng dạng: tịnh tiến, xoay, một tỷ lệ) — hợp với ảnh quét phẳng; trục hàng ảnh
 * hướng xuống nên đổi dấu trước khi giải. Affine 6 tham số: bù cả co giãn khác nhau theo hai chiều, lệch trục.
 */
export function nanAnh(ds: DiemKhongChe[], phuongPhap: "helmert" | "affine"): KetQuaNan {
  const can = phuongPhap === "helmert" ? 2 : 3;
  if (ds.length < can) throw new LoiNan(`Cần ít nhất ${can} điểm khống chế cho phép nắn ${phuongPhap === "helmert" ? "Helmert" : "affine"} (có ${ds.length})`);
  const n = ds.length;
  const cc = ds.reduce((a, d) => a + d.anh[0], 0) / n, rc = ds.reduce((a, d) => a + d.anh[1], 0) / n;
  const ec = ds.reduce((a, d) => a + d.thuc[0], 0) / n, nc = ds.reduce((a, d) => a + d.thuc[1], 0) / n;
  let aff: Affine;
  if (phuongPhap === "helmert") {
    // E' = p·c' + q·(−r') ; N' = −q·c'·(−1)… viết gọn: với u = c', v = −r': E' = p·u − q·v, N' = q·u + p·v
    const A: number[][] = [], b: number[] = [];
    for (const d of ds) {
      const u = d.anh[0] - cc, v = -(d.anh[1] - rc);
      A.push([u, -v]);
      b.push(d.thuc[0] - ec);
      A.push([v, u]);
      b.push(d.thuc[1] - nc);
    }
    const [p, q] = bpnn(A, b) as [number, number];
    // E = p·u − q·v + ec = p(c−cc) + q(r−rc) + ec ; N = q·u + p·v + nc = q(c−cc) − p(r−rc) + nc
    aff = [p, q, ec - p * cc - q * rc, q, -p, nc - q * cc + p * rc];
  } else {
    const A = ds.map((d) => [d.anh[0] - cc, d.anh[1] - rc, 1]);
    const [a, b0, c0] = bpnn(A, ds.map((d) => d.thuc[0] - ec)) as [number, number, number];
    const [d0, e, f] = bpnn(A, ds.map((d) => d.thuc[1] - nc)) as [number, number, number];
    aff = [a, b0, ec + c0 - a * cc - b0 * rc, d0, e, nc + f - d0 * cc - e * rc];
  }
  const soDu = ds.map((d) => {
    const [E, N] = apDung(aff, d.anh);
    const dE = d.thuc[0] - E, dN = d.thuc[1] - N;
    return { id: d.id, dE, dN, d: Math.hypot(dE, dN) };
  });
  const bacTuDo = 2 * n - (phuongPhap === "helmert" ? 4 : 6);
  const rmse = Math.sqrt(soDu.reduce((s, x) => s + x.d * x.d, 0) / n);
  return { phuongPhap, affine: aff, soDu, rmse, bacTuDo };
}

export const apDung = (a: Affine, [c, r]: [number, number]): ToaDo => [a[0] * c + a[1] * r + a[2], a[3] * c + a[4] * r + a[5]];

export function nghichDao(a: Affine): (p: ToaDo) => [number, number] {
  const det = a[0] * a[4] - a[1] * a[3];
  if (Math.abs(det) < 1e-18) throw new LoiNan("Phép nắn suy biến");
  return ([E, N]) => {
    const x = E - a[2], y = N - a[5];
    return [(a[4] * x - a[1] * y) / det, (-a[3] * x + a[0] * y) / det];
  };
}

/** Tệp world file (.jgw/.pgw/.tfw): A, D, B, E, C, F — C, F là tâm điểm ảnh trên-trái (quy ước ESRI). */
export function worldFile(a: Affine): string {
  const [A, B, C, D, E, F] = a;
  const cx = A * 0.5 + B * 0.5 + C, cy = D * 0.5 + E * 0.5 + F;
  return [A, D, B, E, cx, cy].map((v) => v.toFixed(10)).join("\r\n") + "\r\n";
}

/** Đọc world file → affine (gốc góc ảnh). */
export function docWorldFile(vb: string): Affine | null {
  const s = vb.trim().split(/\s+/).map(Number);
  if (s.length < 6 || s.some((v) => !Number.isFinite(v))) return null;
  const [A, D, B, E, cx, cy] = s as [number, number, number, number, number, number];
  return [A, B, cx - A * 0.5 - B * 0.5, D, E, cy - D * 0.5 - E * 0.5];
}

/** Mã EPSG trong GeoTIFF → hệ tọa độ, chỉ các mã đã đối chiếu; mã khác trả null để người dùng khai báo. */
export function heTuEpsg(ma: number): HeToaDo | null {
  switch (ma) {
    case 4326:
      return { loai: "WGS84" };
    case 4756:
      return { loai: "VN2000_DIA_LY" };
    case 32648:
      return { loai: "UTM", mui: 48 };
    case 32649:
      return { loai: "UTM", mui: 49 };
    case 3405: // VN-2000 / UTM zone 48N
      return { loai: "VN2000", kinhTuyenTruc: 105, mui: 6 };
    case 3406: // VN-2000 / UTM zone 49N
      return { loai: "VN2000", kinhTuyenTruc: 111, mui: 6 };
    default:
      return null;
  }
}

export interface ThongTinGeoTiff {
  rong: number;
  cao: number;
  affine: Affine | null;
  epsg: number | null;
  he: HeToaDo | null;
  ghiChu: string[];
}

/** Đọc thông tin nắn của GeoTIFF bằng geotiff.js (không đọc điểm ảnh). */
export async function docGeoTiff(u8: Uint8Array): Promise<ThongTinGeoTiff> {
  const { fromArrayBuffer } = await import("geotiff");
  const tiff = await fromArrayBuffer(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer);
  const img = await tiff.getImage();
  const ghiChu: string[] = [];
  const rong = img.getWidth(), cao = img.getHeight();
  let affine: Affine | null = null;
  const fd = img.getFileDirectory() as unknown as Record<string, unknown>;
  const mt = fd.ModelTransformation as number[] | undefined;
  if (mt && mt.length >= 8) affine = [mt[0]!, mt[1]!, mt[3]!, mt[4]!, mt[5]!, mt[7]!];
  else if (fd.ModelTiepoint && fd.ModelPixelScale) {
    const [ox, oy] = img.getOrigin();
    const [rx, ry] = img.getResolution();
    affine = [rx!, 0, ox!, 0, ry!, oy!];
  } else ghiChu.push("Tệp TIFF không có khóa địa lý (ModelTiepoint/ModelTransformation) — dùng điểm khống chế để nắn");
  const gk = (img.getGeoKeys() ?? {}) as Record<string, number>;
  const epsg = gk.ProjectedCSTypeGeoKey ?? gk.GeographicTypeGeoKey ?? null;
  const he = epsg && epsg !== 32767 ? heTuEpsg(epsg) : null;
  if (epsg && !he) ghiChu.push(`GeoTIFF khai báo hệ EPSG:${epsg} — chưa có trong danh sách đối chiếu, cần khai báo hệ tọa độ`);
  if (!epsg) ghiChu.push("GeoTIFF không ghi mã hệ tọa độ — cần khai báo hệ tọa độ");
  if (gk.GTRasterTypeGeoKey === 2 && affine) {
    // PixelIsPoint: điểm nối là tâm điểm ảnh → dời về góc
    affine = [affine[0], affine[1], affine[2] - affine[0] * 0.5 - affine[1] * 0.5, affine[3], affine[4], affine[5] - affine[3] * 0.5 - affine[4] * 0.5];
  }
  return { rong, cao, affine, epsg, he, ghiChu };
}

/** Vị trí GPS trong EXIF (WGS-84). null nếu ảnh không có. */
export async function docGpsExif(u8: Uint8Array): Promise<{ lon: number; lat: number; doCao?: number; thoiGian?: string; huong?: number } | null> {
  const exifr = (await import("exifr")).default;
  try {
    // latitude/longitude do exifr tính ra, chỉ có khi lấy đủ bốn trường GPS gốc
    const t = await exifr.parse(u8, { gps: true, tiff: true, exif: true, pick: ["GPSLatitude", "GPSLongitude", "GPSLatitudeRef", "GPSLongitudeRef", "GPSAltitude", "GPSImgDirection", "DateTimeOriginal"] } as never);
    if (!t || typeof t.latitude !== "number" || typeof t.longitude !== "number") return null;
    return { lon: t.longitude, lat: t.latitude, doCao: typeof t.GPSAltitude === "number" ? t.GPSAltitude : undefined, thoiGian: t.DateTimeOriginal ? new Date(t.DateTimeOriginal).toISOString() : undefined, ...(typeof t.GPSImgDirection === "number" ? { huong: t.GPSImgDirection } : {}) };
  } catch {
    return null;
  }
}

/**
 * Tách văn bản OCR của bảng tọa độ thành bảng ô: mỗi dòng có ≥ 2 số dạng tọa độ (≥ 5 chữ số phần nguyên, hoặc kinh/vĩ độ
 * có phần lẻ) → một hàng [tên/STT…, X, Y]. Sửa lỗi OCR phổ biến trong số: O→0, l/I→1, khoảng trắng trong số.
 * Kết quả chỉ là bản nháp — người dùng phải soát với ảnh.
 */
export function bangTuOcr(vb: string): { bang: O[][]; soDongBoQua: number } {
  const bang: O[][] = [["Tên điểm", "X", "Y"]];
  let boQua = 0;
  for (const dongGoc of vb.split(/\r?\n/)) {
    const dong = dongGoc.trim();
    if (!dong) continue;
    const sua = dong.replace(/(?<=\d)[Oo](?=\d|[.,])|(?<=[.,])[Oo]/g, "0").replace(/(?<=\d)[lI|](?=\d)/g, "1");
    const so = [...sua.matchAll(/\d{1,3}(?:\.\d{3})+,\d+|\d+[.,]\d+|\d{5,}/g)].map((m) => ({ s: m[0], i: m.index! }));
    const toaDo = so.filter((x) => {
      const v = Number((/\.\d{3}.*,/.test(x.s) ? x.s.replace(/\./g, "") : x.s).replace(",", "."));
      return Number.isFinite(v) && (Math.abs(v) >= 10000 || (/[.,]\d{3,}/.test(x.s) && Math.abs(v) <= 180));
    });
    if (toaDo.length < 2) {
      boQua++;
      continue;
    }
    const [x, y] = toaDo.slice(-2);
    const ten = sua.slice(0, x!.i).replace(/[|]/g, " ").trim().split(/\s+/).filter(Boolean).pop() ?? "";
    bang.push([ten, x!.s.replace(/\s/g, ""), y!.s.replace(/\s/g, "")]);
  }
  return { bang, soDongBoQua: boQua };
}
