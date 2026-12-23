/**
 * Vẽ bản đồ toàn tỉnh (75 xã) thành ảnh: hàng trăm nghìn lô không thể đưa hết lên bản đồ dạng đối tượng.
 * - thu nhỏ: mỗi xã một ảnh ~38 m/điểm ảnh, vẽ một lần;
 * - phóng gần: vẽ từng ô từ hình gốc của các xã chạm ô.
 * Tọa độ ở đây chỉ để vẽ và tìm lô dưới con trỏ; diện tích tính từ hình gốc (thong-ke-xa.ts).
 */
import { fromLonLat } from "ol/proj";
import { sangWgs84, type HeToaDo } from "../loi/he-toa-do";
import { COT_HINH, HINH_DUONG, type MoTaLopGoi, type XaPhang } from "../loi/rung/goi-du-lieu";

/** m/điểm ảnh (Web Mercator) của ảnh thu nhỏ = mức zoom 12. */
export const RES_NHO = 156543.03392804097 / 4096;

/** Đổi nhanh hệ của gói → Web Mercator: tính đúng ở nút lưới 1 km rồi nội suy song tuyến (sai < 5 cm, chỉ để vẽ). */
export function luoiChieu(he: HeToaDo, khung: readonly number[], buoc = 1000): (x: number, y: number, ra: Float64Array | Float32Array, i: number, ox: number, oy: number) => void {
  const f = sangWgs84(he), x0 = khung[0]!, y0 = khung[1]!;
  const nx = Math.max(1, Math.ceil((khung[2]! - x0) / buoc)), ny = Math.max(1, Math.ceil((khung[3]! - y0) / buoc));
  const g = new Float64Array((nx + 1) * (ny + 1) * 2);
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const m = fromLonLat(f([x0 + i * buoc, y0 + j * buoc]));
      g[(j * (nx + 1) + i) * 2] = m[0]!;
      g[(j * (nx + 1) + i) * 2 + 1] = m[1]!;
    }
  return (x, y, ra, k, ox, oy) => {
    const u = (x - x0) / buoc, v = (y - y0) / buoc;
    const i = Math.min(nx - 1, Math.max(0, Math.floor(u))), j = Math.min(ny - 1, Math.max(0, Math.floor(v)));
    const a = u - i, b = v - j, p = (j * (nx + 1) + i) * 2, q = p + (nx + 1) * 2;
    ra[k] = (g[p]! * (1 - a) + g[p + 2]! * a) * (1 - b) + (g[q]! * (1 - a) + g[q + 2]! * a) * b - ox;
    ra[k + 1] = (g[p + 1]! * (1 - a) + g[p + 3]! * a) * (1 - b) + (g[q + 1]! * (1 - a) + g[q + 3]! * a) * b - oy;
  };
}

export interface XaVe {
  /** gốc cục bộ (Web Mercator) */
  ox: number;
  oy: number;
  toaDo: Float32Array;
  ketThuc: Uint32Array;
  loDau: Uint32Array;
  /** khung từng lô: minX, minY, maxX, maxY (cục bộ) */
  khungLo: Float32Array;
  khung: [number, number, number, number];
  cot: XaPhang["cot"];
  soLo: number;
}
export function dungXaVe(x: XaPhang, he: HeToaDo): XaVe | null {
  const t = x.toaDo;
  if (!t.length) return null;
  const k = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i += 2) {
    if (t[i]! < k[0]!) k[0] = t[i]!;
    if (t[i]! > k[2]!) k[2] = t[i]!;
    if (t[i + 1]! < k[1]!) k[1] = t[i + 1]!;
    if (t[i + 1]! > k[3]!) k[3] = t[i + 1]!;
  }
  const f = luoiChieu(he, k), g = new Float64Array(2);
  f(k[0]!, k[1]!, g, 0, 0, 0);
  const ox = g[0]!, oy = g[1]!, ra = new Float32Array(t.length), kl = new Float32Array(x.soLo * 4);
  for (let i = 0; i < t.length; i += 2) f(t[i]!, t[i + 1]!, ra, i, ox, oy);
  const kh: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < x.soLo; i++) {
    const v0 = x.loDau[i]!, v1 = x.loDau[i + 1]!;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    if (v1 > v0)
      for (let j = v0 ? x.ketThuc[v0 - 1]! : 0; j < x.ketThuc[v1 - 1]!; j += 2) {
        const X = ra[j]!, Y = ra[j + 1]!;
        if (X < a) a = X;
        if (X > c) c = X;
        if (Y < b) b = Y;
        if (Y > d) d = Y;
      }
    kl.set([a, b, c, d], i * 4);
    kh[0] = Math.min(kh[0], a);
    kh[1] = Math.min(kh[1], b);
    kh[2] = Math.max(kh[2], c);
    kh[3] = Math.max(kh[3], d);
  }
  return { ox, oy, toaDo: ra, ketThuc: x.ketThuc, loDau: x.loDau, khungLo: kl, khung: [kh[0] + ox, kh[1] + oy, kh[2] + ox, kh[3] + oy], cot: x.cot, soLo: x.soLo };
}

export type LopVeTinh = Pick<MoTaLopGoi, "ma" | "truongMau" | "bang" | "mauKhac" | "loc" | "veChamNho">;
/** Màu từng lô theo lớp; null = lô không thuộc lớp. */
export function mauLo(x: Pick<XaVe, "cot" | "soLo">, l: LopVeTinh): (string | null)[] {
  const m = x.cot[l.truongMau], c = l.loc ? x.cot[l.loc.truong] : null;
  return Array.from({ length: x.soLo }, (_, i) => {
    if (l.loc && l.loc.giaTri.includes((c?.[i] ?? undefined) as string | number) === !!l.loc.nguoc) return null;
    return l.bang[String(m?.[i] ?? "")]?.mau ?? l.mauKhac ?? "#9e9e9e";
  });
}

/** Lô ở trên cùng tại điểm `d` (Web Mercator), kể cả đường, điểm cách không quá `saiSo` m; -1: không có. Lô vẽ sau nằm trên. */
export function loTai(x: XaVe, mau: (string | null)[], d: readonly number[], saiSo: number): number {
  const X = d[0]! - x.ox, Y = d[1]! - x.oy, k = x.khungLo, t = x.toaDo, hinh = x.cot[COT_HINH];
  let gan = -1, kcGan = saiSo, vung = -1;
  for (let i = x.soLo - 1; i >= 0; i--) {
    const p = i * 4;
    if (!mau[i] || !(k[p]! - saiSo <= X && k[p + 2]! + saiSo >= X && k[p + 1]! - saiSo <= Y && k[p + 3]! + saiSo >= Y)) continue;
    const duong = hinh?.[i] === HINH_DUONG, nho = k[p + 2]! - k[p]! < 2 * saiSo && k[p + 3]! - k[p + 1]! < 2 * saiSo;
    if (duong || nho) {
      // đường, điểm, hình nhỏ (đang vẽ thành chấm): lấy cái gần con trỏ nhất
      let kc = Infinity;
      if (!duong) kc = Math.hypot((k[p]! + k[p + 2]!) / 2 - X, (k[p + 1]! + k[p + 3]!) / 2 - Y);
      else
        for (let j = x.loDau[i]!; j < x.loDau[i + 1]!; j++)
          for (let q = (j ? x.ketThuc[j - 1]! : 0) + 2; q < x.ketThuc[j]!; q += 2) {
            const ax = t[q - 2]!, ay = t[q - 1]!, bx = t[q]! - ax, by = t[q + 1]! - ay, l2 = bx * bx + by * by, u = l2 ? Math.max(0, Math.min(1, ((X - ax) * bx + (Y - ay) * by) / l2)) : 0;
            kc = Math.min(kc, Math.hypot(ax + u * bx - X, ay + u * by - Y));
          }
      if (kc <= kcGan) (kcGan = kc), (gan = i);
      continue;
    }
    if (vung >= 0) continue;
    let c = false;
    for (let j = x.loDau[i]!; j < x.loDau[i + 1]!; j++) {
      const q0 = j ? x.ketThuc[j - 1]! : 0, q1 = x.ketThuc[j]!;
      for (let q = q0, r = q1 - 2; q < q1; r = q, q += 2) if (t[q + 1]! > Y !== t[r + 1]! > Y && X < ((t[r]! - t[q]!) * (Y - t[q + 1]!)) / (t[r + 1]! - t[q + 1]!) + t[q]!) c = !c;
    }
    if (c) vung = i;
  }
  return gan >= 0 ? gan : vung;
}
/** Các loại (khóa trong bảng màu, "\u0000khac" nếu ngoài bảng) có lô chạm khung. */
export function loaiTrongKhung(x: XaVe, mau: (string | null)[], l: LopVeTinh, kh: readonly number[]): Set<string> {
  const ra = new Set<string>(), k = x.khungLo, c = x.cot[l.truongMau];
  for (let i = 0; i < x.soLo; i++) {
    const p = i * 4;
    if (!mau[i] || !(k[p]! + x.ox <= kh[2]! && k[p + 2]! + x.ox >= kh[0]! && k[p + 1]! + x.oy <= kh[3]! && k[p + 3]! + x.oy >= kh[1]!)) continue;
    const v = String(c?.[i] ?? "");
    ra.add(v in l.bang ? v : "\u0000khac");
  }
  return ra;
}

/** Bán kính chấm (điểm ảnh) thay cho hình quá nhỏ. */
export const BK_CHAM = 4;
type But = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Vẽ các lô chạm `kh` (Web Mercator) lên ảnh; gốc ảnh = góc trên trái của `kh`, `res` m/điểm ảnh. `vien`: vẽ viền lô; `cham`: hình nhỏ hơn chấm và đối tượng điểm vẽ thành chấm tròn. */
export function veXa(c: But, x: XaVe, mau: (string | null)[], kh: readonly number[], res: number, vien: boolean, cham = false) {
  const dx = x.ox - kh[0]!, dy = kh[3]! - x.oy, t = x.toaDo, k = x.khungLo;
  const le = (cham ? BK_CHAM + 2 : 2) * res;
  const hinh = x.cot[COT_HINH];
  const a0 = kh[0]! - x.ox - le, b0 = kh[1]! - x.oy - le, a1 = kh[2]! - x.ox + le, b1 = kh[3]! - x.oy + le;
  c.lineJoin = "round";
  for (let i = 0; i < x.soLo; i++) {
    const m = mau[i];
    if (!m || (m === "none" && !vien)) continue;
    const p = i * 4;
    if (!(k[p]! <= a1 && k[p + 2]! >= a0 && k[p + 1]! <= b1 && k[p + 3]! >= b0)) continue;
    const w = (k[p + 2]! - k[p]!) / res, h = (k[p + 3]! - k[p + 1]!) / res;
    const duong = hinh?.[i] === HINH_DUONG;
    if (!duong && cham && m !== "none" && w < 2 * BK_CHAM && h < 2 * BK_CHAM) {
      c.beginPath();
      c.arc(((k[p]! + k[p + 2]!) / 2 + dx) / res, (dy - (k[p + 1]! + k[p + 3]!) / 2) / res, BK_CHAM, 0, 2 * Math.PI);
      c.fillStyle = m;
      c.fill();
      c.strokeStyle = "#ffffff";
      c.lineWidth = 1.2;
      c.stroke();
      continue;
    }
    if (!duong && w < 1 && h < 1) {
      if (m === "none") continue;
      c.fillStyle = m;
      c.fillRect((k[p]! + dx) / res, (dy - k[p + 3]!) / res, w, h);
      continue;
    }
    c.beginPath();
    for (let j = x.loDau[i]!; j < x.loDau[i + 1]!; j++) {
      let u = NaN, v = NaN;
      for (let q = j ? x.ketThuc[j - 1]! : 0, het = x.ketThuc[j]!, dau = true; q < het; q += 2) {
        const X = (t[q]! + dx) / res, Y = (dy - t[q + 1]!) / res;
        if (dau) c.moveTo(X, Y);
        // bỏ đỉnh cách đỉnh vừa vẽ dưới 0,4 điểm ảnh
        else if (Math.abs(X - u) < 0.4 && Math.abs(Y - v) < 0.4) continue;
        else c.lineTo(X, Y);
        dau = false;
        u = X;
        v = Y;
      }
      if (!duong) c.closePath();
    }
    if (duong) {
      c.strokeStyle = m === "none" ? "rgba(255,255,255,0.75)" : m;
      c.lineWidth = 2.2;
      c.stroke();
      continue;
    }
    if (m === "none") {
      c.strokeStyle = "rgba(255,255,255,0.75)";
      c.lineWidth = 0.8;
      c.stroke();
      continue;
    }
    c.fillStyle = m;
    c.fill("evenodd");
    // nét cùng màu lấp khe răng cưa giữa hai lô kề; phóng gần thì viền sẫm để thấy ranh lô
    c.strokeStyle = vien ? "rgba(0,0,0,0.45)" : m;
    c.lineWidth = vien ? 0.8 : 0.7;
    c.stroke();
  }
}
