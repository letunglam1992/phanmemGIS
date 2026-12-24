/**
 * Vẽ lớp nặng (hàng trăm nghìn đến hàng triệu đỉnh) thành ảnh ở luồng riêng: hình chỉ chiếu một lần, thu nhỏ thì dùng bản đã bỏ bớt đỉnh.
 * Chỉ để hiển thị; số liệu tính từ tọa độ gốc.
 */
import { fromLonLat } from "ol/proj";
import { laHeDiaLy, sangWgs84, type HeToaDo } from "../loi/he-toa-do";
import type { KhoHinh } from "../loi/hinh-gon";
import type { KieuHienThi } from "../loi/kieu";
import { luoiChieu } from "./toan-tinh";

/** Kho tọa độ đã chiếu sang Web Mercator, tính từ gốc cục bộ (ox, oy). */
export interface KhoVe {
  ox: number;
  oy: number;
  toaDo: Float32Array;
  /** vành j chiếm toaDo[dau[j] .. dau[j + 1]) */
  dau: Uint32Array;
  /** minX, minY, maxX, maxY từng vành */
  khung: Float32Array;
  thua: Map<number, { toaDo: Float32Array; dau: Uint32Array }>;
}
export function chieuKho(k: KhoHinh, he: HeToaDo): KhoVe {
  const { so, chia, gocX, gocY, dau } = k, n = so.length;
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (let i = 0; i < n; i += 2) {
    const x = so[i]!, y = so[i + 1]!;
    if (x < a) a = x;
    if (x > c) c = x;
    if (y < b) b = y;
    if (y > d) d = y;
  }
  const kh = [(a + gocX) / chia, (b + gocY) / chia, (c + gocX) / chia, (d + gocY) / chia], buoc = laHeDiaLy(he) ? 0.01 : 1000;
  const o = ((kh[2]! - kh[0]!) / buoc + 1) * ((kh[3]! - kh[1]!) / buoc + 1);
  const toaDo = new Float32Array(n), f1 = sangWgs84(he), f = o <= Math.max(2000, n / 4) ? luoiChieu(he, kh, buoc) : null;
  const goc = n ? fromLonLat(f1([kh[0]!, kh[1]!])) : [0, 0], ox = goc[0]!, oy = goc[1]!;
  for (let i = 0; i < n; i += 2) {
    const x = (so[i]! + gocX) / chia, y = (so[i + 1]! + gocY) / chia;
    if (f) f(x, y, toaDo, i, ox, oy);
    else {
      const m = fromLonLat(f1([x, y]));
      toaDo[i] = m[0]! - ox;
      toaDo[i + 1] = m[1]! - oy;
    }
  }
  const khung = new Float32Array((dau.length - 1) * 4);
  for (let j = 0; j < dau.length - 1; j++) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = dau[j]!; i < dau[j + 1]!; i += 2) {
      const x = toaDo[i]!, y = toaDo[i + 1]!;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    khung[j * 4] = x0;
    khung[j * 4 + 1] = y0;
    khung[j * 4 + 2] = x1;
    khung[j * 4 + 3] = y1;
  }
  return { ox, oy, toaDo, dau, khung, thua: new Map() };
}
/** Bỏ đỉnh cách đỉnh vừa giữ dưới `le` m; giữ đỉnh đầu và đỉnh cuối của mọi vành. */
export function boBotDinh(k: Pick<KhoVe, "toaDo" | "dau">, le: number): { toaDo: Float32Array; dau: Uint32Array } {
  const { toaDo: t, dau } = k, ra = new Float32Array(t.length), d = new Uint32Array(dau.length);
  let p = 0;
  for (let j = 0; j < dau.length - 1; j++) {
    let u = NaN, v = NaN;
    for (let i = dau[j]!, cuoi = dau[j + 1]! - 2; i <= cuoi; i += 2) {
      const x = t[i]!, y = t[i + 1]!;
      if (i !== cuoi && Math.abs(x - u) < le && Math.abs(y - v) < le) continue;
      ra[p++] = u = x;
      ra[p++] = v = y;
    }
    d[j + 1] = p;
  }
  return { toaDo: ra.slice(0, p), dau: d };
}
/** [m/điểm ảnh từ đó dùng, khoảng bỏ đỉnh (m)] */
const MUC_THUA: [number, number][] = [[60, 24], [15, 6], [4, 1.6]];
const theoMuc = (k: KhoVe, r: number) => {
  const m = MUC_THUA.find(([tu]) => r >= tu);
  if (!m) return k;
  return k.thua.get(m[1]) ?? k.thua.set(m[1], boBotDinh(k, m[1])).get(m[1])!;
};

export const LOAI_VE = { vung: 0, duong: 1, diem: 2, chu: 2 } as const;
export interface LopNang {
  kho: KhoVe[];
  /** đối tượng i: kho h[i], các vành v0[i] .. v1[i]-1 */
  h: Uint16Array;
  v0: Uint32Array;
  v1: Uint32Array;
  loai: Uint8Array;
  /** khung từng đối tượng, Web Mercator */
  khung: Float64Array;
  khungLop: [number, number, number, number];
}
export function taoLopNang(kho: KhoVe[], h: Uint16Array, v0: Uint32Array, v1: Uint32Array, loai: Uint8Array): LopNang {
  const khung = new Float64Array(h.length * 4), L: LopNang["khungLop"] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < h.length; i++) {
    const k = kho[h[i]!]!;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (let j = v0[i]!; j < v1[i]!; j++) (a = Math.min(a, k.khung[j * 4]!)), (b = Math.min(b, k.khung[j * 4 + 1]!)), (c = Math.max(c, k.khung[j * 4 + 2]!)), (d = Math.max(d, k.khung[j * 4 + 3]!));
    khung.set([a + k.ox, b + k.oy, c + k.ox, d + k.oy], i * 4);
    if (c >= a) (L[0] = Math.min(L[0], a + k.ox)), (L[1] = Math.min(L[1], b + k.oy)), (L[2] = Math.max(L[2], c + k.ox)), (L[3] = Math.max(L[3], d + k.oy));
  }
  return { kho, h, v0, v1, loai, khung, khungLop: L };
}

export interface KieuVe extends Pick<KieuHienThi, "doDuc" | "doDucNen" | "netDay" | "kieuNet" | "coKyHieu"> {
  /** chỉ số màu trong `bang` của từng đối tượng */
  mau: Uint16Array;
  bang: string[];
}
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const NET = { lien: [], dut: [10, 6], cham: [2, 5] };
type But = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Vẽ các đối tượng chạm `kh`; gốc ảnh = góc trên trái của `kh`. `res`: m trên một điểm ảnh màn hình; `pr`: số điểm ảnh thật trên một điểm ảnh màn hình. Kiểu nét, màu như lớp thường. */
export function veLopNang(c: But, l: LopNang, k: KieuVe, kh: readonly number[], res: number, pr: number) {
  const r = res / pr, le = (Math.max(k.netDay, k.coKyHieu) + 2) * res, { khung: q } = l;
  const vien = k.bang.map((m) => (m === "none" ? "rgba(255,255,255,0.45)" : rgba(m, k.doDuc))), nen = k.bang.map((m) => (m === "none" ? "" : rgba(m, k.doDucNen)));
  const dut = NET[k.kieuNet].map((v) => v * pr);
  const kho = l.kho.map((x) => ({ g: theoMuc(x, r), dx: x.ox - kh[0]!, dy: kh[3]! - x.oy }));
  c.lineJoin = c.lineCap = "round";
  c.setLineDash(dut);
  for (let i = 0; i < l.h.length; i++) {
    const p = i * 4;
    if (!(q[p]! - le <= kh[2]! && q[p + 2]! + le >= kh[0]! && q[p + 1]! - le <= kh[3]! && q[p + 3]! + le >= kh[1]!)) continue;
    const m = k.mau[i]!, trong = k.bang[m] === "none", loai = l.loai[i];
    if (loai === 2) {
      c.beginPath();
      c.arc(((q[p]! + q[p + 2]!) / 2 - kh[0]!) / r, (kh[3]! - (q[p + 1]! + q[p + 3]!) / 2) / r, k.coKyHieu * pr, 0, 2 * Math.PI);
      c.setLineDash([]);
      if (!trong) (c.fillStyle = vien[m]!), c.fill();
      c.strokeStyle = trong ? "rgba(255,255,255,0.8)" : "rgba(255,255,255,0.9)";
      c.lineWidth = (trong ? 1 : 1.5) * pr;
      c.stroke();
      c.setLineDash(dut);
      continue;
    }
    const w = (q[p + 2]! - q[p]!) / r, h = (q[p + 3]! - q[p + 1]!) / r;
    if (w < 1 && h < 1) {
      // nhỏ hơn một điểm ảnh: chấm bằng bề rộng nét
      const d = Math.max(1, (trong ? 0.8 : k.netDay) * pr);
      c.fillStyle = vien[m]!;
      c.fillRect((q[p]! - kh[0]!) / r - d / 2, (kh[3]! - q[p + 3]!) / r - d / 2, w + d, h + d);
      continue;
    }
    const { g, dx, dy } = kho[l.h[i]!]!, t = g.toaDo;
    c.beginPath();
    for (let j = l.v0[i]!; j < l.v1[i]!; j++) {
      const a = g.dau[j]!, b = g.dau[j + 1]!;
      if (b <= a) continue;
      let u = (t[a]! + dx) / r, v = (dy - t[a + 1]!) / r;
      c.moveTo(u, v);
      for (let e = a + 2; e < b; e += 2) {
        const X = (t[e]! + dx) / r, Y = (dy - t[e + 1]!) / r;
        if (e < b - 2 && Math.abs(X - u) < 0.4 && Math.abs(Y - v) < 0.4) continue;
        c.lineTo(X, Y);
        u = X;
        v = Y;
      }
      if (loai === 0) c.closePath();
    }
    if (loai === 0 && !trong && k.doDucNen > 0) (c.fillStyle = nen[m]!), c.fill("evenodd");
    c.strokeStyle = vien[m]!;
    c.lineWidth = (trong ? 0.8 : k.netDay) * pr;
    c.stroke();
  }
}
