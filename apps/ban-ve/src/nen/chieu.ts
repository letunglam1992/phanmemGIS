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
import { soVanhCua, viCua } from "../loi/hinh-gon";
import { vanhCua, type DoiTuong, type ToaDo } from "../loi/kieu";

export interface HinhPhang {
  toaDo: Float64Array;
  ketThuc: Uint32Array;
  vanhDau: Uint32Array;
}

const cacVanh = (d: DoiTuong): ToaDo[][] => (d.loai === "vung" ? vanhCua(d) : [d.loai === "duong" ? d.toaDo : d.toaDo.slice(0, 1)]);

/** Làm phẳng tọa độ gốc của các đối tượng (chưa chiếu). */
export function lamPhang(doiTuong: DoiTuong[]): HinhPhang {
  let soSo = 0, soVanh = 0;
  for (const d of doiTuong) {
    const vi = d.loai === "vung" ? viCua(d) : undefined;
    if (vi) {
      const n = soVanhCua(vi);
      soVanh += n;
      soSo += vi.k.dau[vi.v + n]! - vi.k.dau[vi.v]!;
      for (let q = 0; q < n; q++) if (vi.k.dau[vi.v + q + 1]! > vi.k.dau[vi.v + q]!) soSo += 2;
      continue;
    }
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
    const vi = d.loai === "vung" ? viCua(d) : undefined;
    if (vi) {
      const { so, dau, chia, gocX, gocY } = vi.k;
      for (let q = vi.v, het = vi.v + soVanhCua(vi); q < het; q++) {
        const a = dau[q]!, b = dau[q + 1]!;
        for (let p = a; p < b; p += 2) (toaDo[i++] = (so[p]! + gocX) / chia), (toaDo[i++] = (so[p + 1]! + gocY) / chia);
        if (b > a) (toaDo[i++] = (so[a]! + gocX) / chia), (toaDo[i++] = (so[a + 1]! + gocY) / chia);
        ketThuc[j++] = i;
      }
      return;
    }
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
