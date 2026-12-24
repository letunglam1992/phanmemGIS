/** Dữ liệu nằm ở xã, phường nào (đối chiếu ranh 75 xã, WGS-84). */
import { hamDoi, WGS84, type HeToaDo } from "../he-toa-do";
import { khungCua } from "../hinh-gon";
import { doiToaDo, khungBao, moiToaDo, type DoiTuong, type ToaDo } from "../kieu";
import { giaoHinh, lamHopLe, trongVanhKin, type Hinh } from "./hinh-hoc";

export interface RanhMa { ma: string; ten: string; vung: ToaDo[][][] }
export interface KetQuaViTri {
  /** tỷ lệ 0–1 theo diện tích (có vùng) hoặc theo số điểm */
  xa: { ma: string; ten: string; tyLe: number }[];
  ngoai: number;
}
const TOI_DA_DIEM = 4000;
/** Lớp nhiều hơn số đối tượng này: chỉ lấy mẫu mỗi đối tượng một điểm (kết quả ghi "≈"). */
export const TOI_DA_DT = 1500;
/** Rút lớp lớn còn tối đa ~4.000 điểm mẫu để không phải chép cả lớp sang luồng nền. */
export function layMau(ds: DoiTuong[]): { ds: DoiTuong[]; gan: boolean } {
  if (ds.length <= TOI_DA_DT) return { ds, gan: false };
  const b = Math.ceil(ds.length / TOI_DA_DIEM), ra: DoiTuong[] = [];
  for (let i = 0; i < ds.length; i += b) if (ds[i]!.toaDo[0]) ra.push({ id: `${i}`, loai: "diem", toaDo: [ds[i]!.toaDo[0]!], thuocTinh: {} });
  return { ds: ra, gan: true };
}

/** Khung bao WGS-84 của lớp (nới `noi` độ, mặc định đủ để không sót ranh xã có thể chạm). */
export function khungWgs84(ds: DoiTuong[], he: HeToaDo, noi = 0.002): [number, number, number, number] | null {
  const f = hamDoi(he, WGS84), k = khungBao(ds.flatMap((d): ToaDo[] => ((q) => (q[0] === Infinity ? [] : [[q[0], q[1]], [q[2], q[3]]]))(khungCua(d))));
  if (!k || !k.every(Number.isFinite)) return null;
  const n = khungBao([[k[0], k[1]], [k[2], k[1]], [k[2], k[3]], [k[0], k[3]], [(k[0] + k[2]) / 2, k[1]], [(k[0] + k[2]) / 2, k[3]]].map((p) => f(p as ToaDo)))!;
  return n.every(Number.isFinite) ? [n[0] - noi, n[1] - noi, n[2] + noi, n[3] + noi] : null;
}
const cham = (a: readonly number[], b: readonly number[]) => a[0]! <= b[2]! && a[2]! >= b[0]! && a[1]! <= b[3]! && a[3]! >= b[1]!;
const khungXa = new WeakMap<RanhMa, [number, number, number, number]>();
export function xaGanKhung(ranh: RanhMa[], k: readonly number[]): RanhMa[] {
  return ranh.filter((x) => {
    let b = khungXa.get(x);
    if (!b) khungXa.set(x, (b = khungBao(x.vung.flatMap((v) => v[0] ?? []))!));
    return cham(b, k);
  });
}
/** Có cạnh ranh nào chạm khung không (xét khung của cạnh — chỉ thừa, không thiếu). */
const catKhung = (x: RanhMa, k: readonly number[]) =>
  x.vung.some((v) => v.some((r) => {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [a, b] = r[i]!, [c, d] = r[j]!;
      if (Math.min(a, c) <= k[2]! && Math.max(a, c) >= k[0]! && Math.min(b, d) <= k[3]! && Math.max(b, d) >= k[1]!) return true;
    }
    return false;
  }));
export const trongXa = (p: ToaDo, x: RanhMa) => x.vung.some((v) => v[0] && trongVanhKin(p, v[0]) && !v.slice(1).some((l) => trongVanhKin(p, l)));

/** `ranh`: các xã có thể chạm (đã lọc bằng `xaGanKhung`). Đường khép kín (ranh vẽ bằng Polyline) tính như vùng. */
export function viTriXa(ds: DoiTuong[], he: HeToaDo, ranh: RanhMa[]): KetQuaViTri {
  const f = hamDoi(he, WGS84), dem = new Map<string, number>();
  const kin = (d: DoiTuong) => d.loai === "duong" && d.toaDo.length > 3 && Math.hypot(d.toaDo[0]![0] - d.toaDo.at(-1)![0], d.toaDo[0]![1] - d.toaDo.at(-1)![1]) < (he.loai === "WGS84" || he.loai === "VN2000_DIA_LY" ? 1e-7 : 0.01);
  const vung = ds.filter((d) => d.loai === "vung" || kin(d));
  let tong = 0;
  if (vung.length) {
    const hx = ranh.map((x) => ({ x, k: khungBao(x.vung.flatMap((v) => v[0] ?? []))!, g: null as Hinh[] | null }));
    for (const d of vung) {
      const w = doiToaDo({ ...d, loai: "vung" as const }, f), g = lamHopLe(w), k = khungBao(w.toaDo);
      const s = g?.getArea() ?? 0;
      if (!g || !k || !(s > 0)) continue;
      tong += s;
      for (const h of hx) {
        if (!cham(h.k, k)) continue;
        // không cạnh ranh nào vào khung của vùng → vùng nằm trọn trong hoặc trọn ngoài xã
        if (!catKhung(h.x, k)) {
          if (trongXa(w.toaDo[0]!, h.x)) dem.set(h.x.ma, (dem.get(h.x.ma) ?? 0) + s);
          continue;
        }
        h.g ??= h.x.vung.map((v, i) => lamHopLe({ id: `${i}`, loai: "vung", toaDo: v[0]!, lo: v.slice(1), thuocTinh: {} })).filter((x): x is Hinh => !!x);
        for (const r of h.g) {
          const a = giaoHinh(g, r)?.getArea() ?? 0;
          if (a > 0) dem.set(h.x.ma, (dem.get(h.x.ma) ?? 0) + a);
        }
      }
    }
  }
  if (!tong) {
    const td = ds.flatMap((d) => [...moiToaDo(d)]), buoc = Math.max(1, Math.ceil(td.length / TOI_DA_DIEM));
    for (let i = 0; i < td.length; i += buoc) {
      const p = f(td[i]!), x = ranh.find((r) => trongXa(p, r));
      tong++;
      if (x) dem.set(x.ma, (dem.get(x.ma) ?? 0) + 1);
    }
  }
  const xa = ranh.filter((x) => dem.has(x.ma)).map((x) => ({ ma: x.ma, ten: x.ten, tyLe: dem.get(x.ma)! / tong })).filter((x) => x.tyLe >= 1e-6).sort((a, b) => b.tyLe - a.tyLe);
  return { xa, ngoai: Math.max(0, 1 - xa.reduce((s, x) => s + x.tyLe, 0)) };
}
