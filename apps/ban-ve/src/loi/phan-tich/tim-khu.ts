/**
 * Tìm khu đất đáp ứng tiêu chí trên lưới ô vuông: tô từng điều kiện lên lưới, giữ ô thỏa mọi điều kiện, bỏ chỗ hẹp, gom ô liền nhau
 * thành khu rồi vẽ lại thành vùng. Ranh khu là gần đúng (sai khoảng một ô lưới), dùng để gợi ý vị trí, không thay cho đo vẽ.
 */
import { dienTichDoiTuong, type DoiTuong, type ToaDo } from "../kieu";
import { dungHinh, loiHinh } from "./hinh-hoc";

export interface Luoi { x0: number; y0: number; /** cạnh ô (m) */ o: number; nx: number; ny: number }
export const TOI_DA_O = 6_000_000;
/** Ô lưới đủ nhỏ so với diện tích cần tìm (khu nhỏ nhất chứa ít nhất 100 ô), trong giới hạn số ô. */
export function taoLuoi(k: readonly number[], dtToiThieu: number): Luoi {
  let o = Math.min(10, Math.max(2, Math.sqrt(dtToiThieu) / 10));
  const w = k[2]! - k[0]!, h = k[3]! - k[1]!;
  o = Math.max(o, Math.sqrt((w * h) / TOI_DA_O));
  return { x0: k[0]!, y0: k[1]!, o, nx: Math.max(1, Math.ceil(w / o)), ny: Math.max(1, Math.ceil(h / o)) };
}

/** Tô các ô có tâm nằm trong vùng [vành ngoài, ...lỗ] (quy tắc chẵn lẻ). */
export function toVung(l: Luoi, vanh: ToaDo[][], m: Uint8Array): void {
  let a = Infinity, b = -Infinity;
  for (const p of vanh[0] ?? []) (a = Math.min(a, p[1])), (b = Math.max(b, p[1]));
  const r0 = Math.max(0, Math.floor((a - l.y0) / l.o)), r1 = Math.min(l.ny - 1, Math.ceil((b - l.y0) / l.o));
  if (!(r1 >= r0)) return;
  const cat: number[][] = Array.from({ length: r1 - r0 + 1 }, () => []);
  for (const v of vanh)
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
      const [xa, ya] = v[j]!, [xb, yb] = v[i]!;
      if (ya === yb) continue;
      const d = Math.min(ya, yb), c = Math.max(ya, yb), k = (xb - xa) / (yb - ya);
      for (let r = Math.max(r0, Math.ceil((d - l.y0) / l.o - 0.5)); r <= r1; r++) {
        const y = l.y0 + (r + 0.5) * l.o;
        if (y >= c) break;
        if (y >= d) cat[r - r0]!.push(xa + (y - ya) * k);
      }
    }
  cat.forEach((x, i) => {
    x.sort((p, q) => p - q);
    const dong = (r0 + i) * l.nx;
    for (let k = 0; k + 1 < x.length; k += 2) {
      const c0 = Math.max(0, Math.ceil((x[k]! - l.x0) / l.o - 0.5)), c1 = Math.min(l.nx - 1, Math.ceil((x[k + 1]! - l.x0) / l.o - 0.5) - 1);
      if (c1 >= c0) m.fill(1, dong + c0, dong + c1 + 1);
    }
  });
}
/**
 * Ô nằm trong các vùng `ds`: mỗi ô lấy 3 × 3 điểm, đạt khi ít nhất 8 điểm nằm trong. Nhờ vậy dải hẹp nằm giữa các lô (đường, suối
 * rộng từ khoảng 1/3 ô) vẫn cắt khu ra, còn khe vài cm do số hóa lệch thì không.
 */
export function phuVung(l: Luoi, ds: Iterable<ToaDo[][]>): Uint8Array {
  const L: Luoi = { x0: l.x0, y0: l.y0, o: l.o / 3, nx: l.nx * 3, ny: l.ny * 3 }, m = new Uint8Array(L.nx * L.ny), ra = new Uint8Array(l.nx * l.ny);
  for (const v of ds) toVung(L, v, m);
  for (let r = 0; r < l.ny; r++) for (let c = 0; c < l.nx; c++) {
    let s = 0;
    for (let j = 0; j < 3; j++) { const k = (r * 3 + j) * L.nx + c * 3; s += m[k]! + m[k + 1]! + m[k + 2]!; }
    if (s >= 8) ra[r * l.nx + c] = 1;
  }
  return ra;
}
/** Tô mọi ô mà đường đi qua. */
export function toDuong(l: Luoi, d: ToaDo[], m: Uint8Array, kin = false): void {
  for (let i = kin ? 0 : 1; i < d.length; i++) {
    const a = d[(i - 1 + d.length) % d.length]!, b = d[i]!, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (l.o * 0.4)));
    for (let k = 0; k <= n; k++) {
      const c = Math.floor((a[0] + ((b[0] - a[0]) * k) / n - l.x0) / l.o), r = Math.floor((a[1] + ((b[1] - a[1]) * k) / n - l.y0) / l.o);
      if (c >= 0 && r >= 0 && c < l.nx && r < l.ny) m[r * l.nx + c] = 1;
    }
  }
}

const XA = 1e12;
/** Bình phương khoảng cách (số ô) từ tâm mỗi ô tới tâm ô nguồn gần nhất (`nguon` = 1). Felzenszwalb – Huttenlocher, chính xác. */
export function khoangCachO(nguon: Uint8Array, nx: number, ny: number): Float64Array {
  const f = new Float64Array(nx * ny);
  for (let i = 0; i < f.length; i++) f[i] = nguon[i] ? 0 : XA;
  const n = Math.max(nx, ny), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n), d = new Float64Array(n);
  const mot = (len: number) => {
    let k = 0;
    v[0] = 0, z[0] = -Infinity, z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s: number;
      while ((s = (g[q]! + q * q - (g[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)) <= z[k]!) k--;
      k++;
      v[k] = q, z[k] = s, z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1]! < q) k++;
      d[q] = (q - v[k]!) ** 2 + g[v[k]!]!;
    }
  };
  for (let c = 0; c < nx; c++) {
    for (let r = 0; r < ny; r++) g[r] = f[r * nx + c]!;
    mot(ny);
    for (let r = 0; r < ny; r++) f[r * nx + c] = d[r]!;
  }
  for (let r = 0; r < ny; r++) {
    for (let c = 0; c < nx; c++) g[c] = f[r * nx + c]!;
    mot(nx);
    for (let c = 0; c < nx; c++) f[r * nx + c] = d[c]!;
  }
  return f;
}

export interface DoCaoLuoi { x0: number; y0: number; o: number; nx: number; ny: number; z: Float32Array }
/** Độ dốc (độ) tại từng nút lưới độ cao, theo công thức Horn 3 × 3. */
export function doDoc(d: DoCaoLuoi): Float32Array {
  const ra = new Float32Array(d.z.length), z = (c: number, r: number) => d.z[Math.min(d.ny - 1, Math.max(0, r)) * d.nx + Math.min(d.nx - 1, Math.max(0, c))]!;
  for (let r = 0; r < d.ny; r++) for (let c = 0; c < d.nx; c++) {
    const gx = (z(c + 1, r - 1) + 2 * z(c + 1, r) + z(c + 1, r + 1) - z(c - 1, r - 1) - 2 * z(c - 1, r) - z(c - 1, r + 1)) / (8 * d.o), gy = (z(c - 1, r + 1) + 2 * z(c, r + 1) + z(c + 1, r + 1) - z(c - 1, r - 1) - 2 * z(c, r - 1) - z(c + 1, r - 1)) / (8 * d.o);
    ra[r * d.nx + c] = (Math.atan(Math.hypot(gx, gy)) * 180) / Math.PI;
  }
  return ra;
}

export interface KhuGoiY {
  dt: DoiTuong;
  /** m², theo vùng đã vẽ */
  dienTich: number;
  /** bán kính vòng tròn lớn nhất đặt vừa trong khu (m) và tâm của nó: chỗ rộng nhất */
  banKinh: number;
  tam: ToaDo;
  docTb: number | null;
  docMax: number | null;
}
/** `dat`: 1 = ô thỏa mọi điều kiện. `doc`: độ dốc từng ô (độ). */
export function gomKhu(l: Luoi, dat: Uint8Array, tc: { dtToiThieu: number; rongToiThieu: number; toiDa: number }, doc: Float32Array | null): { khu: KhuGoiY[]; tongSo: number; tongDt: number } {
  const { nx, ny, o } = l, n = nx * ny;
  // viền ngoài lưới coi như ô không đạt: thêm một vòng ô trống
  const W = nx + 2, H = ny + 2, trong = new Uint8Array(W * H).fill(1);
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) if (dat[r * nx + c]) trong[(r + 1) * W + c + 1] = 0;
  const kc = khoangCachO(trong, W, H), giu = new Uint8Array(n);
  // từ tâm ô tới mép vùng trống gần nhất khoảng (d − 0,5) ô
  const rk = tc.rongToiThieu / 2 / o;
  if (rk <= 0.5) giu.set(dat);
  else {
    const loi = new Uint8Array(W * H);
    for (let i = 0; i < loi.length; i++) if (!trong[i] && Math.sqrt(kc[i]!) - 0.5 >= rk) loi[i] = 1;
    const ra = khoangCachO(loi, W, H);
    for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) if (dat[r * nx + c] && Math.sqrt(ra[(r + 1) * W + c + 1]!) <= rk) giu[r * nx + c] = 1;
  }
  const nhan = new Int32Array(n), hang = new Int32Array(n), can = tc.dtToiThieu / (o * o), ds: { so: number; ma: number; k: [number, number, number, number]; sau: number; doc: number; docMax: number }[] = [];
  let ma = 0, tongDt = 0;
  for (let s = 0; s < n; s++) {
    if (!giu[s] || nhan[s]) continue;
    let dau = 0, cuoi = 1, sau = s, td = 0, mx = 0;
    const k: [number, number, number, number] = [nx, ny, 0, 0];
    nhan[s] = ++ma, hang[0] = s;
    while (dau < cuoi) {
      const i = hang[dau++]!, c = i % nx, r = (i - c) / nx;
      if (c < k[0]) k[0] = c; if (c > k[2]) k[2] = c; if (r < k[1]) k[1] = r; if (r > k[3]) k[3] = r;
      if (kc[(r + 1) * W + c + 1]! > kc[(Math.floor(sau / nx) + 1) * W + (sau % nx) + 1]!) sau = i;
      if (doc) (td += doc[i]!), (mx = Math.max(mx, doc[i]!));
      if (c > 0 && giu[i - 1] && !nhan[i - 1]) (nhan[i - 1] = ma), (hang[cuoi++] = i - 1);
      if (c < nx - 1 && giu[i + 1] && !nhan[i + 1]) (nhan[i + 1] = ma), (hang[cuoi++] = i + 1);
      if (r > 0 && giu[i - nx] && !nhan[i - nx]) (nhan[i - nx] = ma), (hang[cuoi++] = i - nx);
      if (r < ny - 1 && giu[i + nx] && !nhan[i + nx]) (nhan[i + nx] = ma), (hang[cuoi++] = i + nx);
    }
    if (cuoi >= can) ds.push({ so: cuoi, ma, k, sau, doc: td / cuoi, docMax: mx }), (tongDt += cuoi * o * o);
  }
  ds.sort((a, b) => b.so - a.so);
  const khu = ds.slice(0, tc.toiDa).map((x, i): KhuGoiY => {
    const dt = veVung(l, nhan, x.ma, x.k), c = x.sau % nx, r = (x.sau - c) / nx;
    dt.id = `khu-${i + 1}`, dt.nhan = `Khu ${i + 1}`;
    return { dt, dienTich: dienTichDoiTuong(dt), banKinh: (Math.sqrt(kc[(r + 1) * W + c + 1]!) - 0.5) * o, tam: [l.x0 + (c + 0.5) * o, l.y0 + (r + 0.5) * o], docTb: doc ? x.doc : null, docMax: doc ? x.docMax : null };
  });
  return { khu, tongSo: ds.length, tongDt };
}

/** Đường bao của khu (vành ngoài và lỗ) đi theo cạnh ô, rồi làm trơn bậc thang trong phạm vi một ô. */
function veVung(l: Luoi, nhan: Int32Array, ma: number, k: readonly number[]): DoiTuong {
  const { nx, ny } = l, W = nx + 1, la = (c: number, r: number) => c >= 0 && r >= 0 && c < nx && r < ny && nhan[r * nx + c] === ma;
  // cạnh có hướng, phần trong khu ở bên trái: 0 đông, 1 bắc, 2 tây, 3 nam
  const ra = new Map<number, number>();
  const them = (c: number, r: number, h: number) => ra.set(r * W + c, (ra.get(r * W + c) ?? 0) | (1 << h));
  for (let r = k[1]!; r <= k[3]!; r++) for (let c = k[0]!; c <= k[2]!; c++) {
    if (!la(c, r)) continue;
    if (!la(c, r - 1)) them(c, r, 0);
    if (!la(c + 1, r)) them(c + 1, r, 1);
    if (!la(c, r + 1)) them(c + 1, r + 1, 2);
    if (!la(c - 1, r)) them(c, r + 1, 3);
  }
  const buoc = [1, W, -1, -W], vong: [number, number][][] = [];
  for (const goc of ra.keys()) {
    while (ra.get(goc)) {
      let p = goc, h = [0, 1, 2, 3].find((i) => ra.get(p)! & (1 << i))!;
      const v: [number, number][] = [], h0 = h;
      do {
        ra.set(p, ra.get(p)! & ~(1 << h));
        p += buoc[h]!;
        const co = ra.get(p) ?? 0;
        // hai ô chỉ chạm góc: rẽ phải sang ô kia, khoảng trống bên trong thành lỗ riêng (vành không tự chạm)
        const s = p === goc && !co ? h0 : [(h + 3) % 4, h, (h + 1) % 4].find((x) => co & (1 << x));
        if (s === undefined) break;
        if (s !== h) v.push([p % W, Math.floor(p / W)]);
        h = s;
      } while (!(p === goc && !(ra.get(p)! & (1 << h))));
      vong.push(v);
    }
  }
  const dt = (v: [number, number][]) => v.reduce((s, [x, y], i) => { const [a, b] = v[(i + 1) % v.length]!; return s + x * b - a * y; }, 0) / 2;
  const doi = (v: [number, number][]): ToaDo[] => v.map(([c, r]) => [l.x0 + c * l.o, l.y0 + r * l.o]);
  const ngoai = vong.filter((v) => dt(v) > 0).sort((a, b) => dt(b) - dt(a)), lo = vong.filter((v) => dt(v) < 0);
  const dung = (f: (v: [number, number][]) => [number, number][]): DoiTuong => { const q = lo.map(f).filter((v) => v.length > 2); return { id: "", loai: "vung", toaDo: doi(f(ngoai[0]!)), ...(q.length ? { lo: q.map(doi) } : {}), thuocTinh: {} }; };
  const tron = dung((v) => rutBac(v, 0.75)), g = tron.toaDo.length > 2 ? dungHinh(tron) : null;
  return g && !loiHinh(g) ? tron : dung((v) => v);
}
/** Douglas – Peucker cho vành kín, đơn vị ô. */
function rutBac(v: [number, number][], e: number): [number, number][] {
  if (v.length < 5) return v;
  let xa = 0;
  v.forEach((p, i) => { if (Math.hypot(p[0] - v[0]![0], p[1] - v[0]![1]) > Math.hypot(v[xa]![0] - v[0]![0], v[xa]![1] - v[0]![1])) xa = i; });
  const doan = (a: [number, number][]) => {
    const giu = new Uint8Array(a.length), chong: [number, number][] = [[0, a.length - 1]];
    giu[0] = giu[a.length - 1] = 1;
    while (chong.length) {
      const [i, j] = chong.pop()!, [x1, y1] = a[i]!, [x2, y2] = a[j]!, d = Math.hypot(x2 - x1, y2 - y1) || 1;
      let m = 0, vt = -1;
      for (let k = i + 1; k < j; k++) { const c = Math.abs((x2 - x1) * (a[k]![1] - y1) - (y2 - y1) * (a[k]![0] - x1)) / d; if (c > m) (m = c), (vt = k); }
      if (vt > 0 && m > e) (giu[vt] = 1), chong.push([i, vt], [vt, j]);
    }
    return a.filter((_, i) => giu[i]);
  };
  return [...doan(v.slice(0, xa + 1)).slice(0, -1), ...doan([...v.slice(xa), v[0]!]).slice(0, -1)];
}
