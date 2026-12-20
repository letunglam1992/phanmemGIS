/**
 * Ô ảnh nền dự phòng khi phóng to quá mức có ảnh.
 * Esri World Imagery có độ phân giải khác nhau theo vùng: ở mức zoom chưa có ảnh, máy chủ trả ô xám "Map data not yet
 * available". Cách xử lý: xin ô với `blankTile=false` (máy chủ trả 404 thay vì ô xám), nhận diện thêm ô xám nếu máy chủ
 * vẫn trả, rồi lấy ô cha (z-1, z-2…) và cắt đúng phần tư tương ứng, phóng lên — ảnh mờ dần nhưng không mất.
 */
export interface OCha {
  z: number;
  x: number;
  y: number;
  /** vị trí và cạnh phần cần cắt trong ô cha, tính theo tỷ lệ 0…1 */
  u: number;
  v: number;
  canh: number;
}

/** Ô cha ở mức lùi `k` của ô (z, x, y) — hệ ô XYZ (gốc trên-trái). */
export function oCha(z: number, x: number, y: number, k: number): OCha | null {
  if (k < 0 || z - k < 0) return null;
  const n = 2 ** k;
  const xx = Math.floor(x / n);
  const yy = Math.floor(y / n);
  return { z: z - k, x: xx, y: yy, u: (x - xx * n) / n, v: (y - yy * n) / n, canh: 1 / n };
}

export function urlO(mau: string, z: number, x: number, y: number): string {
  return mau.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)).replace("{-y}", String(2 ** z - 1 - y));
}

/** Thêm `blankTile=false` cho dịch vụ ArcGIS (máy chủ trả 404 cho ô chưa có ảnh). */
export function urlKhongOTrong(url: string): string {
  if (!/arcgis/i.test(url) || /blankTile=/i.test(url)) return url;
  return url + (url.includes("?") ? "&" : "?") + "blankTile=false";
}

/**
 * Ô xám báo "chưa có dữ liệu" của Esri: gần như toàn bộ điểm ảnh xám trung tính sáng (≈ #C8C8C8–#D4D4D4) và vài nét chữ trắng.
 * Ảnh vệ tinh thật hầu như không có > 85 % điểm xám trung tính trong khoảng hẹp này.
 * `rgba`: dữ liệu ImageData (RGBA); lấy mẫu thưa cho nhanh.
 */
export function laOTrongEsri(rgba: Uint8ClampedArray | Uint8Array, buoc = 7): boolean {
  let xam = 0;
  let tong = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4 * buoc) {
    const r = rgba[i]!, g = rgba[i + 1]!, b = rgba[i + 2]!;
    tong++;
    if (Math.max(r, g, b) - Math.min(r, g, b) <= 6 && r >= 190 && r <= 218) xam++;
  }
  return tong > 0 && xam / tong > 0.85;
}
