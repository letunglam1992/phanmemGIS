/**
 * Hình học một lớp ở dạng mảng phẳng (Float64Array) để vẽ: làm phẳng ở luồng giao diện (vòng lặp nhanh),
 * chiếu sang Web Mercator ở luồng nền (proj4 tốn thời gian nhất), chuyển giao hai chiều không sao chép.
 * CHỈ dùng để hiển thị — tọa độ gốc trong lớp không đổi.
 *
 * Bố cục: đối tượng i có các vành vanhDau[i] .. vanhDau[i+1]-1 (chỉ số trong `ketThuc`);
 * vành j chiếm toaDo[(j ? ketThuc[j-1] : 0) .. ketThuc[j]) — tính theo số thực, 2 số/đỉnh. Vành vùng đã khép kín.
 */
import { fromLonLat } from "ol/proj";
import { sangWgs84, type HeToaDo } from "../loi/he-toa-do";
import type { DoiTuong, ToaDo } from "../loi/kieu";

export interface HinhPhang {
  toaDo: Float64Array;
  ketThuc: Uint32Array;
  vanhDau: Uint32Array;
}

const cacVanh = (d: DoiTuong): ToaDo[][] => (d.loai === "vung" ? [d.toaDo, ...(d.lo ?? [])] : [d.loai === "duong" ? d.toaDo : d.toaDo.slice(0, 1)]);

/** Làm phẳng tọa độ gốc của các đối tượng (chưa chiếu). */
export function lamPhang(doiTuong: DoiTuong[]): HinhPhang {
  let soSo = 0, soVanh = 0;
  for (const d of doiTuong) {
    const ds = cacVanh(d);
    soVanh += ds.length;
    for (const v of ds) soSo += (v.length + (d.loai === "vung" && v.length ? 1 : 0)) * 2;
  }
  const toaDo = new Float64Array(soSo);
  const ketThuc = new Uint32Array(soVanh);
  const vanhDau = new Uint32Array(doiTuong.length + 1);
  let i = 0, j = 0;
  doiTuong.forEach((d, k) => {
    vanhDau[k] = j;
    for (const v of cacVanh(d)) {
      for (const t of v) (toaDo[i++] = t[0]), (toaDo[i++] = t[1]);
      if (d.loai === "vung" && v.length) (toaDo[i++] = v[0]![0]), (toaDo[i++] = v[0]![1]);
      ketThuc[j++] = i;
    }
  });
  vanhDau[doiTuong.length] = j;
  return { toaDo, ketThuc, vanhDau };
}

/** Chiếu tại chỗ từ hệ của lớp sang Web Mercator (EPSG:3857). */
export function chieuPhang(he: HeToaDo, h: HinhPhang): HinhPhang {
  const f = sangWgs84(he);
  const a = h.toaDo;
  for (let i = 0; i < a.length; i += 2) {
    const m = fromLonLat(f([a[i]!, a[i + 1]!]));
    a[i] = m[0]!;
    a[i + 1] = m[1]!;
  }
  return h;
}
