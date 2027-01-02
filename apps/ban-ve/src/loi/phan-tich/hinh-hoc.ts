/**
 * Phép hình học phẳng dùng chung (JSTS — cùng thuật toán với GEOS/Shapely): dựng hình, làm hợp lệ, hợp, giao, trừ, đệm.
 * Mọi tọa độ vào phải ở cùng một hệ phẳng tính bằng mét; hàm không sửa đối tượng đầu vào.
 *
 * Làm hợp lệ (lamHopLe): KHÔNG dùng buffer(0) — với vùng hình nơ (cạnh cắt nhau) buffer(0) chỉ giữ một thùy, với vùng có
 * "gai" có thể mất cả vùng. Cách làm: chia nút toàn bộ cạnh → dựng lại mọi ô kín (polygonize) → giữ ô nằm trong vành
 * ngoài theo quy tắc chẵn–lẻ và không nằm trong lỗ nào. Vùng bị cạnh quấn hai lần (số lần bao chẵn) coi là ngoài vùng,
 * như cách tô của MapInfo/QGIS.
 */
import GeometryFactory from "jsts/org/locationtech/jts/geom/GeometryFactory.js";
import Coordinate from "jsts/org/locationtech/jts/geom/Coordinate.js";
import OverlayOp from "jsts/org/locationtech/jts/operation/overlay/OverlayOp.js";
import SnapIfNeededOverlayOp from "jsts/org/locationtech/jts/operation/overlay/snap/SnapIfNeededOverlayOp.js";
import BufferOp from "jsts/org/locationtech/jts/operation/buffer/BufferOp.js";
import UnaryUnionOp from "jsts/org/locationtech/jts/operation/union/UnaryUnionOp.js";
import Polygonizer from "jsts/org/locationtech/jts/operation/polygonize/Polygonizer.js";
import InteriorPointArea from "jsts/org/locationtech/jts/algorithm/InteriorPointArea.js";
import RelateOp from "jsts/org/locationtech/jts/operation/relate/RelateOp.js";
import DistanceOp from "jsts/org/locationtech/jts/operation/distance/DistanceOp.js";
import IsValidOp from "jsts/org/locationtech/jts/operation/valid/IsValidOp.js";
import { cacPhanVung, vanhCua, type DoiTuong, type ToaDo } from "../kieu";

/** Kiểu tối thiểu của hình JSTS (khai báo kiểu của jsts không đủ phương thức). */
export interface Hinh {
  isEmpty(): boolean;
  getArea(): number;
  getLength(): number;
  getGeometryType(): string;
  getNumGeometries(): number;
  getGeometryN(i: number): Hinh;
  getCoordinates(): { x: number; y: number }[];
  getCoordinate(): { x: number; y: number } | null;
  getEnvelopeInternal(): { copy(): { expandBy(d: number): void }; intersects(e: unknown): boolean; getMinX(): number; getMinY(): number; getMaxX(): number; getMaxY(): number };
}
type HamHai = (a: Hinh, b: Hinh, op: number) => Hinh;
const chuan = OverlayOp.overlayOp as unknown as HamHai;
const bat = SnapIfNeededOverlayOp.overlayOp as unknown as HamHai;
const gf = new GeometryFactory();
const rong = () => gf.createGeometryCollection([]) as unknown as Hinh;

/** Các phần của một hình theo loại ("Polygon" | "LineString" | "Point"). */
export function cacPhan(g: Hinh, loai: "Polygon" | "LineString" | "Point"): Hinh[] {
  const kq: Hinh[] = [];
  const duyet = (x: Hinh) => {
    const t = x.getGeometryType();
    if (t === loai || (loai === "LineString" && t === "LinearRing")) kq.push(x);
    else if (t !== "Polygon" && t !== "LineString" && t !== "LinearRing" && t !== "Point") for (let i = 0; i < x.getNumGeometries(); i++) duyet(x.getGeometryN(i));
  };
  duyet(g);
  return kq;
}
/** Bỏ các phần không cùng loại (vd. giao hai vùng còn sót cạnh/điểm chung) để làm phép tính tiếp theo. */
export function chiLay(g: Hinh, loai: "Polygon" | "LineString" | "Point"): Hinh {
  const ds = cacPhan(g, loai);
  if (ds.length === 1) return ds[0]!;
  if (!ds.length) return rong();
  const f = gf as unknown as { createMultiPolygon(a: Hinh[]): Hinh; createMultiLineString(a: Hinh[]): Hinh; createMultiPoint(a: Hinh[]): Hinh };
  return loai === "Polygon" ? f.createMultiPolygon(ds) : loai === "LineString" ? f.createMultiLineString(ds) : f.createMultiPoint(ds);
}

function phep(a: Hinh, b: Hinh, op: number): Hinh {
  try {
    return chuan(a, b, op);
  } catch {
    try {
      return bat(a, b, op); // lỗi topo do số thực: thử lại có bắt điểm (snap)
    } catch (e) {
      // các đỉnh gần như trùng nhau (lệch dưới phần tỷ mét, sinh ra từ phép hợp trước): đưa cả hai hình về lưới 0,1 mm, còn vướng thì 1 mm rồi 1 cm
      for (const o of [1e4, 1e3, 1e2]) {
        try {
          const [x, y] = [veLuoi(a, o), veLuoi(b, o)];
          if (x && y) return chuan(x, y, op);
        } catch { /* thử lưới thưa hơn */ }
      }
      throw e;
    }
  }
}
/** Hình vùng với tọa độ tròn 1/`o` mét, dựng lại cho hợp lệ; null nếu không phải hình vùng. */
function veLuoi(g: Hinh, o: number): Hinh | null {
  const p = cacPhan(g, "Polygon").map((x) => tachVung(x)).filter((x) => !!x);
  if (!p.length) return null;
  const t = (v: ToaDo[]) => v.map(([x, y]): ToaDo => [Math.round(x * o) / o, Math.round(y * o) / o]);
  const ra = p.flatMap((x) => lamHopLe({ id: "luoi", loai: "vung", toaDo: t(x.ngoai), ...(x.lo.length ? { lo: x.lo.map(t) } : {}), thuocTinh: {} }) ?? []);
  return ra.length ? chiLay(ra.length === 1 ? ra[0]! : ra.reduce((m, h) => chuan(m, h, OverlayOp.UNION as number)), "Polygon") : null;
}
/** Điểm nằm trong hoặc trên biên vùng. */
export const diemThuocVung = ([x, y]: ToaDo, g: Hinh): boolean => (RelateOp as unknown as { intersects(a: unknown, b: unknown): boolean }).intersects(g, gf.createPoint(new Coordinate(x, y)));
export const giaoHinh = (a: Hinh, b: Hinh) => phep(a, b, OverlayOp.INTERSECTION as number);
/** Khoảng cách ngắn nhất giữa hai hình; 0 khi chạm hoặc chồng nhau. */
export const khoangCachHinh = (a: Hinh, b: Hinh): number => (DistanceOp as unknown as { distance(a: Hinh, b: Hinh): number }).distance(a, b);
export const truHinh = (a: Hinh, b: Hinh) => phep(a, b, OverlayOp.DIFFERENCE as number);
export const demHinh = (g: Hinh, d: number) => (BufferOp.bufferOp as unknown as (g: Hinh, d: number) => Hinh)(g, d);

/** Hợp nhiều hình cùng loại (gộp ranh chung). */
export function hopHinh(ds: Hinh[]): Hinh {
  if (!ds.length) return rong();
  if (ds.length === 1) return ds[0]!;
  const gom = gf.createGeometryCollection(ds as never) as unknown as Hinh;
  try {
    return (UnaryUnionOp.union as unknown as (g: Hinh) => Hinh)(gom) ?? rong();
  } catch {
    // Lỗi topo do số thực ở một chỗ: hợp dần từng nửa để chỗ lỗi được thử lại có bắt điểm. Hợp lần lượt từng hình thì
    // hình tích lũy lớn dần, vài nghìn hình mất nhiều phút.
    const g = ds.length >> 1;
    return phep(hopHinh(ds.slice(0, g)), hopHinh(ds.slice(g)), OverlayOp.UNION as number);
  }
}

const c2 = ([x, y]: ToaDo) => new Coordinate(x, y);
/** Vành khép kín, bỏ đỉnh trùng liên tiếp. */
function vanh(v: ToaDo[]) {
  const c: ToaDo[] = [];
  for (const p of v) if (!c.length || c[c.length - 1]![0] !== p[0] || c[c.length - 1]![1] !== p[1]) c.push(p);
  if (c.length && (c[0]![0] !== c[c.length - 1]![0] || c[0]![1] !== c[c.length - 1]![1])) c.push(c[0]!);
  return c.map(c2);
}
const huuHan = (d: DoiTuong) => vanhCua(d).every((v) => v.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])));

/** Đối tượng → hình JSTS (chưa kiểm hợp lệ); null khi thiếu đỉnh, tọa độ không phải số. */
export function dungHinh(d: DoiTuong): Hinh | null {
  if (!huuHan(d)) return null;
  try {
    if (d.loai === "diem" || d.loai === "chu") return d.toaDo[0] ? (gf.createPoint(c2(d.toaDo[0])) as unknown as Hinh) : null;
    if (d.loai === "duong") return d.toaDo.length >= 2 ? (gf.createLineString(d.toaDo.map(c2)) as unknown as Hinh) : null;
    const phan = cacPhanVung(d).flatMap((p) => {
      const ngoai = vanh(p.toaDo);
      if (ngoai.length < 4) return [];
      const lo = (p.lo ?? []).map(vanh).filter((v) => v.length >= 4);
      return [gf.createPolygon(gf.createLinearRing(ngoai as never), lo.map((v) => gf.createLinearRing(v as never)) as never) as unknown as Hinh];
    });
    return phan.length > 1 ? (gf.createMultiPolygon(phan as never) as unknown as Hinh) : (phan[0] ?? null);
  } catch {
    return null;
  }
}

/** Lý do vùng không hợp lệ + vị trí; null = hợp lệ. */
export function loiHinh(g: Hinh): { loai: string; taiDiem: ToaDo | null } | null {
  const op = new IsValidOp(g as never) as unknown as { getValidationError(): { getMessage(): string; getCoordinate(): { x: number; y: number } | null } | null };
  const e = op.getValidationError();
  if (!e) return null;
  const c = e.getCoordinate();
  return { loai: e.getMessage(), taiDiem: c ? [c.x, c.y] : null };
}

export function trongVanhKin(p: ToaDo, v: ToaDo[]): boolean {
  let tr = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const [xi, yi] = v[i]!, [xj, yj] = v[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) tr = !tr;
  }
  return tr;
}

/**
 * Số chỗ cạnh của các vành cắt nhau, đếm tới `toiDa` thì dừng. Chỉ tính chỗ cắt ở giữa hai cạnh.
 */
export function demCatNhau(vs: ToaDo[][], toiDa: number): number {
  const n = vs.reduce((t, v) => t + v.length, 0), x1 = new Float64Array(n), y1 = new Float64Array(n), x2 = new Float64Array(n), y2 = new Float64Array(n);
  let k = 0, dem = 0;
  for (const v of vs) for (let i = 0; i < v.length; i++) {
    const a = v[i]!, b = v[(i + 1) % v.length]!, doi = a[0] > b[0];
    x1[k] = (doi ? b : a)[0], y1[k] = (doi ? b : a)[1], x2[k] = (doi ? a : b)[0], y2[k] = (doi ? a : b)[1], k++;
  }
  const t = Array.from({ length: n }, (_, i) => i).sort((a, b) => x1[a]! - x1[b]!);
  for (let i = 0; i < n; i++) {
    const a = t[i]!, ax = x1[a]!, ay = y1[a]!, dx = x2[a]! - ax, dy = y2[a]! - ay, duoi = Math.min(ay, ay + dy), tren = Math.max(ay, ay + dy);
    for (let j = i + 1; j < n; j++) {
      const b = t[j]!, bx = x1[b]!, by = y1[b]!, cx = x2[b]!, cy = y2[b]!;
      if (bx > ax + dx) break;
      if ((by < duoi && cy < duoi) || (by > tren && cy > tren)) continue;
      if ((dx * (by - ay) - dy * (bx - ax)) * (dx * (cy - ay) - dy * (cx - ax)) < 0 && ((cx - bx) * (ay - by) - (cy - by) * (ax - bx)) * ((cx - bx) * (ay + dy - by) - (cy - by) * (ax + dx - bx)) < 0 && ++dem >= toiDa) return dem;
    }
  }
  return dem;
}

/**
 * Vùng tự cắt quá số chỗ này là hình hỏng trong tệp gốc (cung tròn quấn hàng chục vòng, nét tô dày), không phải ranh đất: diện tích
 * không có nghĩa, mà dựng lại thì tốn hàng GB bộ nhớ tới treo máy. Vùng lỗi thường gặp trên bản đồ của tỉnh chỉ có vài chục chỗ.
 */
export const GIOI_HAN_TU_CAT = 20_000;
export const quaRoi = (d: DoiTuong): boolean => d.loai === "vung" && cacPhanVung(d).some((p) => {
  const vs = [p.toaDo, ...(p.lo ?? [])];
  return vs.reduce((t, v) => t + v.length, 0) > 200 && demCatNhau(vs, GIOI_HAN_TU_CAT) >= GIOI_HAN_TU_CAT;
});
/** Câu báo khi bỏ các vùng quá rối; "" nếu không có. */
export const loiQuaRoi = (ten: string, so: number) => so ? `${ten}: ${so} vùng trong dữ liệu gốc bị hỏng nặng (đường ranh tự cắt hàng chục nghìn chỗ), không tính được diện tích nên KHÔNG có trong kết quả.` : "";

/** Ranh dùng để đo mà hỏng nặng thì dừng hẳn: bỏ bớt một vùng của ranh là sai số liệu. */
export const LOI_RANH_ROI = "Ranh có vùng bị hỏng nặng (đường ranh tự cắt hàng chục nghìn chỗ) nên không đo được. Xóa hoặc vẽ lại vùng đó rồi chạy lại; \"Kiểm tra lỗi hình\" chỉ ra vùng nào.";

/** Vùng không hợp lệ → vùng hợp lệ (có thể nhiều phần); xem ghi chú đầu tệp. null = không còn phần diện tích nào, hoặc hình quá rối (`quaRoi`). */
export function lamHopLe(d: DoiTuong): Hinh | null {
  if (d.loai !== "vung" || !huuHan(d)) return null;
  if (d.phanThem?.length) {
    // nhiều phần: dựng lại từng phần rồi hợp (phần chồng nhau chỉ tính một lần)
    const ds = cacPhanVung(d).map((p) => lamHopLe({ ...d, toaDo: p.toaDo, lo: p.lo, phanThem: undefined })).filter((g): g is Hinh => !!g);
    return ds.length ? chiLay(hopHinh(ds), "Polygon") : null;
  }
  // Tính quanh gốc cục bộ: giữ thêm chữ số có nghĩa khi chia nút trên tọa độ cỡ 10⁶ m.
  const [ox, oy] = d.toaDo[0]!;
  const dich = (v: ToaDo[]): ToaDo[] => v.map(([x, y]) => [x - ox, y - oy]);
  const ngoai = dich(d.toaDo), lo = (d.lo ?? []).map(dich).filter((v) => v.length >= 3);
  if (quaRoi({ ...d, toaDo: ngoai, lo })) return null;
  const canh = [ngoai, ...lo].map(vanh).filter((v) => v.length >= 3).map((v) => gf.createLineString(v as never) as unknown as Hinh);
  if (!canh.length) return null;
  const nut = hopHinh(canh.length === 1 ? [canh[0]!, canh[0]!] : canh);
  const p = new Polygonizer() as unknown as { add(g: Hinh): void; getPolygons(): { toArray(): Hinh[] } };
  p.add(nut);
  const giu = p.getPolygons().toArray().filter((o) => {
    const c = (InteriorPointArea.getInteriorPoint as unknown as (g: Hinh) => { x: number; y: number } | null)(o);
    if (!c) return false;
    const t: ToaDo = [c.x, c.y];
    return trongVanhKin(t, ngoai) && !lo.some((v) => trongVanhKin(t, v));
  });
  if (!giu.length) return null;
  const h = chiLay(hopHinh(giu), "Polygon");
  if (h.isEmpty()) return null;
  const ve = (o: Hinh): Hinh => {
    const v = tachVung(o)!;
    const r = (q: ToaDo[]) => gf.createLinearRing([...q, q[0]!].map(([x, y]) => new Coordinate(x + ox, y + oy)) as never);
    return gf.createPolygon(r(v.ngoai), v.lo.map(r) as never) as unknown as Hinh;
  };
  const ds = cacPhan(h, "Polygon").map(ve);
  return ds.length === 1 ? ds[0]! : (gf.createMultiPolygon(ds as never) as unknown as Hinh);
}

/** Dựng vùng hợp lệ để phân tích: hợp lệ sẵn → giữ nguyên; không → lamHopLe. */
export function vungHopLe(d: DoiTuong): { g: Hinh | null; daSua: boolean; quaRoi?: boolean } {
  const g = dungHinh(d);
  if (g && !loiHinh(g)) return { g, daSua: false };
  const h = lamHopLe(d);
  return { g: h, daSua: true, ...(!h && quaRoi(d) ? { quaRoi: true } : {}) };
}

/**
 * Phần của vùng nằm quanh khung `k` [x0, y0, x1, y1]: cắt từng vành theo bốn cạnh (Sutherland–Hodgman). Bên trong khung giữ nguyên
 * quy tắc chẵn–lẻ nên diện tích phần trong khung không đổi; dùng để không phải dựng lại cả vùng hàng chục nghìn đỉnh vì một góc nhỏ.
 */
export function catTheoKhung(d: DoiTuong, k: readonly [number, number, number, number]): DoiTuong | null {
  const cat = (v: ToaDo[]): ToaDo[] => {
    for (let c = 0; c < 4 && v.length; c++) {
      const t = (c & 1) as 0 | 1, m = k[c]!, trong = (p: ToaDo) => (c < 2 ? p[t] >= m : p[t] <= m), ra: ToaDo[] = [];
      for (let i = 0; i < v.length; i++) {
        const a = v[(i || v.length) - 1]!, b = v[i]!, ta = trong(a), tb = trong(b);
        if (ta !== tb) { const s = (m - a[t]) / (b[t] - a[t]); ra.push(t ? [a[0] + s * (b[0] - a[0]), m] : [m, a[1] + s * (b[1] - a[1])]); }
        if (tb) ra.push(b);
      }
      v = ra;
    }
    return v.length >= 3 ? v : [];
  };
  const phan = cacPhanVung(d).map((p) => ({ toaDo: cat(p.toaDo), lo: (p.lo ?? []).map(cat).filter((v) => v.length) })).filter((p) => p.toaDo.length);
  if (!phan.length) return null;
  const [dau, ...them] = phan;
  return { ...d, toaDo: dau!.toaDo, lo: dau!.lo.length ? dau!.lo : undefined, phanThem: them.length ? them : undefined };
}

/**
 * Giao của một ranh với nhiều hình nhỏ, kết quả như `giaoHinh(ranh, h)`. Hình mà khung của nó không bị cạnh nào của ranh đi qua thì nằm
 * trọn trong hoặc trọn ngoài, không phải cắt; hình ở mép chỉ cắt với đoạn ranh quanh nó. Ranh cả xã vài nghìn đỉnh với hàng nghìn lô
 * nhanh hơn hàng chục lần.
 */
export interface GiaoRanh {
  (h: Hinh): Hinh;
  /** khung [x0, y0, x1, y1] so với ranh: 1 trọn trong, -1 trọn ngoài, 0 có thể bị ranh cắt */
  viTri(k: readonly number[]): 1 | 0 | -1;
}
export function giaoVoiRanh(ranh: Hinh): GiaoRanh {
  const phan = cacPhan(ranh, "Polygon").map((p) => tachVung(p)!).filter(Boolean), vs = phan.flatMap((p) => [p.ngoai, ...p.lo]), n = vs.reduce((t, v) => t + v.length, 0);
  const canh = new Float64Array(n * 4);
  let k = 0;
  for (const v of vs) for (let i = 0; i < v.length; i++) {
    const a = v[i]!, b = v[(i + 1) % v.length]!;
    canh[k++] = Math.min(a[0], b[0]), canh[k++] = Math.min(a[1], b[1]), canh[k++] = Math.max(a[0], b[0]), canh[k++] = Math.max(a[1], b[1]);
  }
  const [dau, ...them] = phan.map((p) => ({ toaDo: p.ngoai, lo: p.lo }));
  const goc: DoiTuong = { id: "", loai: "vung", ...dau!, phanThem: them.length ? them : undefined, thuocTinh: {} };
  const demGan = (x0: number, y0: number, x1: number, y1: number) => {
    let gan = 0;
    for (let i = 0; i < canh.length; i += 4) if (canh[i]! <= x1 && canh[i + 2]! >= x0 && canh[i + 1]! <= y1 && canh[i + 3]! >= y0) gan++;
    return gan;
  };
  const trong = (x: number, y: number) => vs.reduce((c, v) => c !== trongVanhKin([x, y], v), false);
  const f = (h: Hinh): Hinh => {
    const e = h.getEnvelopeInternal(), x0 = e.getMinX() - 1, y0 = e.getMinY() - 1, x1 = e.getMaxX() + 1, y1 = e.getMaxY() + 1, gan = demGan(x0, y0, x1, y1);
    if (!gan) return trong((x0 + x1) / 2, (y0 + y1) / 2) ? h : rong();
    if (n < 60 || gan > n / 2) return giaoHinh(ranh, h);
    const d = catTheoKhung(goc, [x0, y0, x1, y1]), g = d && vungHopLe(d).g;
    return g ? giaoHinh(g, h) : rong();
  };
  return Object.assign(f, { viTri: ([a, b, c, e]: readonly number[]): 1 | 0 | -1 => (demGan(a! - 1, b! - 1, c! + 1, e! + 1) ? 0 : trong((a! + c!) / 2, (b! + e!) / 2) ? 1 : -1) });
}

/** Polygon JSTS → vành ngoài + lỗ, không lặp điểm đầu ở cuối. */
export function tachVung(p: Hinh): { ngoai: ToaDo[]; lo: ToaDo[][] } | null {
  if (p.isEmpty() || p.getGeometryType() !== "Polygon") return null;
  const q = p as unknown as { getExteriorRing(): Hinh; getNumInteriorRing(): number; getInteriorRingN(i: number): Hinh };
  const td = (r: Hinh) => r.getCoordinates().slice(0, -1).map((c) => [c.x, c.y] as ToaDo);
  return { ngoai: td(q.getExteriorRing()), lo: Array.from({ length: q.getNumInteriorRing() }, (_, i) => td(q.getInteriorRingN(i))) };
}

/** Điểm nằm trong vùng để đặt nhãn; `khung` [x0, y0, x1, y1]: vùng lòi ra ngoài thì lấy điểm trong phần còn thấy. */
export function diemTrongVung(ngoai: ToaDo[], lo: ToaDo[][], khung?: [number, number, number, number]): ToaDo | null {
  const d: DoiTuong = { id: "", loai: "vung", toaDo: ngoai, lo, thuocTinh: {} };
  try {
    let g = dungHinh(d);
    if (!g) return null;
    const loi = khung && ngoai.some(([x, y]) => x < khung[0] || y < khung[1] || x > khung[2] || y > khung[3]);
    if (loi) {
      const v = vungHopLe(d).g;
      if (!v) return null;
      const [a, b, c, e] = khung!;
      g = chiLay(giaoHinh(v, dungHinh({ ...d, toaDo: [[a, b], [c, b], [c, e], [a, e]], lo: [] })!), "Polygon");
      if (g.isEmpty()) return null;
    }
    const p = (InteriorPointArea.getInteriorPoint as unknown as (g: Hinh) => { x: number; y: number } | null)(g);
    return p ? [p.x, p.y] : null;
  } catch {
    return null;
  }
}

/** Một điểm chắc chắn nằm trong vùng (dùng làm vị trí đại diện). */
export function diemTrong(g: Hinh): ToaDo | null {
  const p = (InteriorPointArea.getInteriorPoint as unknown as (g: Hinh) => { x: number; y: number } | null)(g);
  return p ? [p.x, p.y] : null;
}
