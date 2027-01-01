/**
 * Hình ở dạng gọn: tọa độ của nhiều đối tượng nằm chung một mảng số thay vì mỗi đỉnh một mảng con [x, y] (~8 byte thay cho ~60 byte/đỉnh).
 * Đối tượng gọn vẫn là `DoiTuong` bình thường: đọc `toaDo`, `lo`, `phanThem` thì tọa độ được dựng lại ngay lúc đó, đúng từng số như
 * dữ liệu gốc (chỉ làm gọn khi giá trị nằm đúng lưới, không thì giữ số thực nguyên vẹn). Sao chép (`{...d}`), JSON, structuredClone
 * ra đối tượng thường. Dữ liệu bất biến: không sửa tại chỗ mảng lấy ra.
 */
import { doiToaDo, vanhCua, type DoiTuong, type LopDuLieu, type PhanVung, type ToaDo } from "./kieu";

export interface KhoHinh {
  /** x, y xen kẽ; giá trị thật = (so + gốc trục) / chia */
  so: Int32Array | Float64Array;
  chia: number;
  gocX: number;
  gocY: number;
  /** vành j chiếm so[dau[j] .. dau[j + 1]) */
  dau: Uint32Array;
}
/** Vị trí hình trong kho: các vành liền nhau từ `v`; mỗi phần: vành ngoài + `lo` vành lỗ. */
export interface ViHinh { k: KhoHinh; v: number; lo: number; phan?: number[] }

const VI = Symbol("hinh-gon");
type Gon = DoiTuong & { [VI]: ViHinh };
export const viCua = (d: DoiTuong): ViHinh | undefined => (d as Partial<Gon>)[VI];
export const soVanhCua = (v: ViHinh) => 1 + v.lo + (v.phan ? v.phan.reduce((s, n) => s + 1 + n, 0) : 0);

const giaiVanh = (k: KhoHinh, j: number): ToaDo[] => {
  const a = k.dau[j]!, n = (k.dau[j + 1]! - a) / 2, r = new Array<ToaDo>(n), { so, chia, gocX, gocY } = k;
  for (let i = 0, p = a; i < n; i++, p += 2) r[i] = [(so[p]! + gocX) / chia, (so[p + 1]! + gocY) / chia];
  return r;
};
interface Hinh { toaDo?: ToaDo[]; lo?: ToaDo[][]; phanThem?: PhanVung[] }
/** Hình vừa dựng lại, giữ một ít để vòng lặp đọc `d.toaDo[i]` không dựng lại mỗi lần. */
let nho = new Map<object, Hinh>(), nhoDinh = 0;
function layNho(d: Gon): Hinh {
  let h = nho.get(d);
  if (!h) {
    const v = d[VI];
    nhoDinh += (v.k.dau[v.v + soVanhCua(v)]! - v.k.dau[v.v]!) / 2;
    if (nho.size >= 512 || nhoDinh > 300_000) (nho = new Map()), (nhoDinh = 0);
    nho.set(d, (h = {}));
  }
  return h;
}
const cacLo = (k: KhoHinh, tu: number, n: number) => Array.from({ length: n }, (_, i) => giaiVanh(k, tu + i));
const MO_TA_TOA_DO: PropertyDescriptor = { enumerable: true, configurable: true, get(this: Gon) { return (layNho(this).toaDo ??= giaiVanh(this[VI].k, this[VI].v)); } };
const MO_TA_LO: PropertyDescriptor = { enumerable: true, configurable: true, get(this: Gon) { return (layNho(this).lo ??= cacLo(this[VI].k, this[VI].v + 1, this[VI].lo)); } };
const MO_TA_PHAN: PropertyDescriptor = {
  enumerable: true, configurable: true,
  get(this: Gon) {
    const v = this[VI];
    let j = v.v + 1 + v.lo;
    return (layNho(this).phanThem ??= v.phan!.map((n): PhanVung => {
      const p: PhanVung = { toaDo: giaiVanh(v.k, j), ...(n ? { lo: cacLo(v.k, j + 1, n) } : {}) };
      j += 1 + n;
      return p;
    }));
  },
};
export function taoGon(o: Pick<DoiTuong, "id" | "loai" | "thuocTinh" | "nhan">, vi: ViHinh): DoiTuong {
  const d = { id: o.id, loai: o.loai } as Gon;
  Object.defineProperty(d, VI, { value: vi });
  Object.defineProperty(d, "toaDo", MO_TA_TOA_DO);
  if (vi.lo) Object.defineProperty(d, "lo", MO_TA_LO);
  if (vi.phan?.length) Object.defineProperty(d, "phanThem", MO_TA_PHAN);
  d.thuocTinh = o.thuocTinh;
  if (o.nhan !== undefined) d.nhan = o.nhan;
  return d;
}

export function soDinhCua(d: DoiTuong): number {
  const v = viCua(d);
  if (v) return (v.k.dau[v.v + soVanhCua(v)]! - v.k.dau[v.v]!) / 2;
  let s = d.toaDo.length;
  if (d.lo) for (const x of d.lo) s += x.length;
  if (d.phanThem) for (const p of d.phanThem) (s += p.toaDo.length), p.lo?.forEach((x) => (s += x.length));
  return s;
}

const LUOI = [100, 1000, 10_000, 1e7];
/** Kho từ mảng số thực; chọn lưới nhỏ nhất mà mọi giá trị dựng lại đúng từng bit, không có thì giữ số thực. */
export function taoKho(so: Float64Array, dau: Uint32Array): KhoHinh {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (let i = 0; i < so.length; i += 2) (a = Math.min(a, so[i]!)), (c = Math.max(c, so[i]!)), (b = Math.min(b, so[i + 1]!)), (d = Math.max(d, so[i + 1]!));
  for (const chia of LUOI) {
    const gocX = Math.round(a * chia), gocY = Math.round(b * chia);
    if (!(c * chia - gocX < 2 ** 31 - 2 && d * chia - gocY < 2 ** 31 - 2 && Math.abs(gocX) < 2 ** 50 && Math.abs(gocY) < 2 ** 50)) continue;
    const ra = new Int32Array(so.length);
    let dung = true;
    for (let i = 0; i < so.length; i++) {
      const g = i & 1 ? gocY : gocX, n = Math.round(so[i]! * chia);
      if (n / chia !== so[i]) {
        dung = false;
        break;
      }
      ra[i] = n - g;
    }
    if (dung) return { so: ra, chia, gocX, gocY, dau };
  }
  return { so, chia: 1, gocX: 0, gocY: 0, dau };
}

/** Đưa các đối tượng thường trong `ds` về dạng gọn (đối tượng đã gọn giữ nguyên). */
export function gonDoiTuong(ds: DoiTuong[]): DoiTuong[] {
  let so = 0, vanh = 0;
  const can = ds.filter((d) => !viCua(d));
  if (!can.length) return ds;
  for (const d of can) for (const v of vanhCua(d)) (so += v.length * 2), vanh++;
  const mang = new Float64Array(so), dau = new Uint32Array(vanh + 1), vi: Omit<ViHinh, "k">[] = [];
  let p = 0, j = 0;
  for (const d of can) {
    vi.push({ v: j, lo: d.lo?.length ?? 0, ...(d.phanThem?.length ? { phan: d.phanThem.map((x) => x.lo?.length ?? 0) } : {}) });
    for (const v of vanhCua(d)) {
      for (const t of v) (mang[p++] = t[0]), (mang[p++] = t[1]);
      dau[++j] = p;
    }
  }
  const k = taoKho(mang, dau);
  let i = 0;
  return ds.map((d) => (viCua(d) ? d : taoGon(d, { ...vi[i++]!, k })));
}

/** Lớp từ ngưỡng này (số đỉnh) mới làm gọn: hình ít đỉnh mỗi đối tượng (thửa) thì dạng gọn không lợi gì. */
export const NGUONG_GON = 50_000;
const DINH_TB = 20;
export const laLopXa = (l: Pick<LopDuLieu, "tenTep">) => !!l.tenTep?.startsWith("rung-xa:");
/** Danh sách đối tượng với các hình nặng đã làm gọn; trả lại chính `ds` khi không có gì để làm. */
export function gonNeuNang(ds: DoiTuong[], ep = false): DoiTuong[] {
  let so = 0, dinh = 0;
  for (const d of ds) if (!viCua(d)) so++, (dinh += soDinhCua(d));
  return so && (ep || (dinh >= NGUONG_GON && dinh >= so * DINH_TB)) ? gonDoiTuong(ds) : ds;
}
const daXet = new WeakMap<DoiTuong[], DoiTuong[]>();
export function gonLop(l: LopDuLieu): LopDuLieu {
  let r = daXet.get(l.doiTuong);
  if (!r) {
    r = gonNeuNang(l.doiTuong, laLopXa(l));
    daXet.set(l.doiTuong, r);
    daXet.set(r, r);
  }
  return r === l.doiTuong ? l : { ...l, doiTuong: r };
}
export const gonDuAn = <T extends { lop: LopDuLieu[] }>(da: T): T => {
  const lop = da.lop.map(gonLop);
  return lop.every((l, i) => l === da.lop[i]) ? da : { ...da, lop };
};

/* ------------------------------------------------------------------ gửi giữa các luồng, ghi IndexedDB */
interface MucGoi { id: string; loai: DoiTuong["loai"]; thuocTinh: DoiTuong["thuocTinh"]; nhan?: string; k: number; v: number; lo: number; phan?: number[] }
interface GoiDt { __gon: 1; kho: KhoHinh[]; ds: (MucGoi | DoiTuong)[] }
const laGoi = (x: unknown): x is GoiDt => !!x && typeof x === "object" && (x as Partial<GoiDt>).__gon === 1;
const laDsDoiTuong = (x: unknown[]): x is DoiTuong[] => {
  const d = x[0] as Partial<DoiTuong> | undefined;
  return !!d && typeof d === "object" && "thuocTinh" in d && "loai" in d && "toaDo" in d && "id" in d;
};

function dongDs(ds: DoiTuong[], thuGon: Map<KhoHinh, KhoHinh | null>): GoiDt | DoiTuong[] {
  const kho: KhoHinh[] = [], chiSo = new Map<KhoHinh, number>(), ra: GoiDt["ds"] = [];
  let co = false;
  /** kho gom các vành còn dùng của những kho chỉ dùng một phần nhỏ */
  const rieng = new Map<KhoHinh, { vi: ViHinh; muc: MucGoi }[]>();
  for (const d of ds) {
    const vi = viCua(d);
    if (!vi) {
      ra.push(d);
      continue;
    }
    co = true;
    const muc: MucGoi = { id: d.id, loai: d.loai, thuocTinh: d.thuocTinh, k: 0, v: vi.v, lo: vi.lo };
    if (d.nhan !== undefined) muc.nhan = d.nhan;
    if (vi.phan) muc.phan = vi.phan;
    if (thuGon.get(vi.k) === null) (rieng.get(vi.k) ?? rieng.set(vi.k, []).get(vi.k)!).push({ vi, muc });
    else {
      let i = chiSo.get(vi.k);
      if (i === undefined) chiSo.set(vi.k, (i = kho.push(vi.k) - 1));
      muc.k = i;
    }
    ra.push(muc);
  }
  if (!co) return ds;
  for (const [k, cac] of rieng) {
    let so = 0, vanh = 0;
    for (const { vi } of cac) (vanh += soVanhCua(vi)), (so += k.dau[vi.v + soVanhCua(vi)]! - k.dau[vi.v]!);
    const m = k.so instanceof Int32Array ? new Int32Array(so) : new Float64Array(so), dau = new Uint32Array(vanh + 1), i = kho.push({ ...k, so: m, dau }) - 1;
    let p = 0, j = 0;
    for (const { vi, muc } of cac) {
      const n = soVanhCua(vi), a = k.dau[vi.v]!;
      m.set(k.so.subarray(a, k.dau[vi.v + n]!) as never, p);
      muc.k = i;
      muc.v = j;
      for (let q = 1; q <= n; q++) dau[++j] = p + k.dau[vi.v + q]! - a;
      p = dau[j]!;
    }
  }
  return { __gon: 1, kho, ds: ra };
}
/** Duyệt mảng đối tượng nằm trong tham số/kết quả (lớp, danh sách lớp, bản đồ lớp…); chỉ tạo bản sao ở nhánh có thay đổi. */
function duyet(x: unknown, f: (ds: DoiTuong[]) => unknown, sau = 0): unknown {
  if (!x || typeof x !== "object" || sau > 5 || ArrayBuffer.isView(x) || x instanceof ArrayBuffer) return x;
  if (Array.isArray(x)) {
    if (!x.length) return x;
    if (laDsDoiTuong(x)) return f(x);
    if (x.length > 500) return x;
    let doi = false;
    const r = x.map((v) => {
      const m = duyet(v, f, sau + 1);
      doi ||= m !== v;
      return m;
    });
    return doi ? r : x;
  }
  const lop = Object.getPrototypeOf(x) as unknown;
  if (lop !== Object.prototype && lop !== null) return x;
  if (viCua(x as DoiTuong)) return x;
  let ra: Record<string, unknown> | null = null;
  for (const [k, v] of Object.entries(x)) {
    if (k === "thuocTinh") continue;
    const m = duyet(v, f, sau + 1);
    if (m !== v) (ra ??= { ...x })[k] = m;
  }
  return ra ?? x;
}
/** Thay mọi danh sách đối tượng gọn trong `x` bằng gói số (sao chép giữa các luồng rất nhanh). `nang`: làm gọn luôn các danh sách nặng chưa gọn. */
export function dongGoi<T>(x: T, nang = false): T {
  const y = nang ? duyet(x, (ds) => gonNeuNang(ds)) : x, dung = new Map<KhoHinh, number>();
  duyet(y, (ds) => {
    for (const d of ds) {
      const v = viCua(d);
      if (v) dung.set(v.k, (dung.get(v.k) ?? 0) + v.k.dau[v.v + soVanhCua(v)]! - v.k.dau[v.v]!);
    }
    return ds;
  });
  if (!dung.size) return y as T;
  const thuGon = new Map<KhoHinh, KhoHinh | null>([...dung].map(([k, n]) => [k, n < k.so.length * 0.6 ? null : k]));
  return duyet(y, (ds) => dongDs(ds, thuGon)) as T;
}
export function moGoi<T>(x: T, sau = 0): T {
  if (!x || typeof x !== "object" || sau > 5 || ArrayBuffer.isView(x) || x instanceof ArrayBuffer) return x;
  if (laGoi(x)) return x.ds.map((m) => ("k" in m ? taoGon(m, { k: x.kho[m.k]!, v: m.v, lo: m.lo, ...(m.phan ? { phan: m.phan } : {}) }) : m)) as T;
  if (Array.isArray(x)) {
    if (!x.length || x.length > 500 || laDsDoiTuong(x)) return x;
    x.forEach((v, i) => {
      const m = moGoi(v as unknown, sau + 1);
      if (m !== v) x[i] = m;
    });
    return x;
  }
  const lop = Object.getPrototypeOf(x) as unknown;
  if (lop !== Object.prototype && lop !== null) return x;
  for (const [k, v] of Object.entries(x)) {
    if (k === "thuocTinh") continue;
    const m = moGoi(v as unknown, sau + 1);
    if (m !== v) (x as Record<string, unknown>)[k] = m;
  }
  return x;
}
/** Bộ đệm của các gói trong kết quả: chuyển giao thay vì sao chép. */
export function boDemGoi(x: unknown, ra: Set<ArrayBuffer> = new Set(), sau = 0): Set<ArrayBuffer> {
  if (!x || typeof x !== "object" || sau > 5 || ArrayBuffer.isView(x) || x instanceof ArrayBuffer) return ra;
  if (laGoi(x)) for (const k of x.kho) ra.add(k.so.buffer as ArrayBuffer).add(k.dau.buffer as ArrayBuffer);
  else if (Array.isArray(x)) {
    if (x.length <= 500 && !laDsDoiTuong(x)) for (const v of x) boDemGoi(v, ra, sau + 1);
  } else for (const [k, v] of Object.entries(x)) if (k !== "thuocTinh") boDemGoi(v, ra, sau + 1);
  return ra;
}

/** Khung bao [minX, minY, maxX, maxY] của đối tượng, không dựng lại từng đỉnh khi ở dạng gọn. */
export function khungCua(d: DoiTuong): [number, number, number, number] {
  const v = viCua(d);
  let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
  if (v) {
    const { so, dau, chia, gocX, gocY } = v.k;
    for (let i = dau[v.v]!, het = dau[v.v + soVanhCua(v)]!; i < het; i += 2) {
      const x = so[i]!, y = so[i + 1]!;
      if (x < a) a = x;
      if (x > c) c = x;
      if (y < b) b = y;
      if (y > e) e = y;
    }
    return [(a + gocX) / chia, (b + gocY) / chia, (c + gocX) / chia, (e + gocY) / chia];
  }
  for (const r of vanhCua(d)) for (const [x, y] of r) (a = Math.min(a, x)), (b = Math.min(b, y)), (c = Math.max(c, x)), (e = Math.max(e, y));
  return [a, b, c, e];
}

/** Đổi tọa độ cả danh sách qua `f`; đối tượng gọn cho ra đối tượng gọn (số thực, đúng giá trị `f` trả về). */
export function doiToaDoDs(ds: DoiTuong[], f: (p: ToaDo) => ToaDo): DoiTuong[] {
  const g = dongGoi(ds), moi = new Map<KhoHinh, KhoHinh>();
  const doiKho = (k: KhoHinh) => {
    let m = moi.get(k);
    if (!m) {
      const so = new Float64Array(k.so.length);
      for (let i = 0; i < so.length; i += 2) [so[i], so[i + 1]] = f([(k.so[i]! + k.gocX) / k.chia, (k.so[i + 1]! + k.gocY) / k.chia]) as [number, number];
      moi.set(k, (m = { so, chia: 1, gocX: 0, gocY: 0, dau: k.dau }));
    }
    return m;
  };
  return moGoi(g).map((d) => {
    const v = viCua(d);
    return v ? taoGon(d, { ...v, k: doiKho(v.k) }) : doiToaDo(d, f);
  });
}

let daUoc = { ds: new WeakSet<DoiTuong[]>(), so: 0, kho: new WeakSet<KhoHinh>(), tt: new WeakSet<object>(), tong: 0 };
/**
 * Bộ nhớ ước tính (byte) của các lớp khi mở trên bản đồ: khoảng 26 byte mỗi đỉnh dạng gọn (hình và bản để vẽ), 75 byte mỗi đỉnh dạng thường,
 * 1,5 KB thuộc tính mỗi đối tượng. Chỉ dùng để nhắc trước khi hết bộ nhớ. Thử ngày 24/12/2026: ước tính chạm 2 GB (mức nhắc của máy từ 8 GB RAM)
 * khi bật 56 xã, 761.667 đối tượng; lúc đó cả phần mềm dùng khoảng 4,7 GB.
 */
export function uocBoNho(lop: readonly Pick<LopDuLieu, "doiTuong">[]): number {
  // lần gọi trước chưa bớt lớp nào thì chỉ cộng thêm lớp mới: bật xã, ẩn hiện lớp gọi tới đây liên tục
  const co = new Set(lop.map((l) => l.doiTuong));
  let cu = 0;
  for (const ds of co) if (daUoc.ds.has(ds)) cu++;
  if (cu !== daUoc.so) daUoc = { ds: new WeakSet(), so: 0, kho: new WeakSet(), tt: new WeakSet(), tong: 0 };
  const { kho, tt } = daUoc;
  let s = daUoc.tong;
  for (const ds of co) {
    if (daUoc.ds.has(ds)) continue;
    daUoc.ds.add(ds);
    daUoc.so++;
    for (const d of ds) {
      const v = viCua(d);
      if (!v) s += soDinhCua(d) * 75;
      else if (!kho.has(v.k)) kho.add(v.k), (s += v.k.so.length * 13);
      if (!tt.has(d.thuocTinh)) tt.add(d.thuocTinh), (s += 1500);
    }
  }
  return (daUoc.tong = s);
}
/** Dung lượng cho phép trước khi nhắc: một phần tư RAM của máy (trình duyệt báo tối đa 8 GB). */
export const nguongBoNho = (ramGB: number | undefined) => (ramGB ?? 8) * 0.25 * 2 ** 30;
