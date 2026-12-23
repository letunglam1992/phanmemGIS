/**
 * Sửa đỉnh trực tiếp trên bản đồ 2D: kéo đỉnh để dời, kéo cạnh để thêm đỉnh, bấm chuột phải (hoặc Alt + bấm) vào đỉnh để xóa.
 * Chỉ báo thao tác ra ngoài bằng tọa độ GỐC của lớp; không dùng ol/interaction/Modify vì Modify trả cả hình đã đi vòng qua
 * Web Mercator — các đỉnh không sửa cũng sẽ lệch số lẻ.
 */
import type OlMap from "ol/Map";
import type { MapBrowserEvent } from "ol";
import PointerInteraction from "ol/interaction/Pointer";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Feature from "ol/Feature";
import { LineString, Point, type SimpleGeometry } from "ol/geom";
import { Circle as CircleStyle, Fill, Stroke, Style } from "ol/style";
import { toLonLat } from "ol/proj";
import { vanhCua, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { hamDoi, WGS84 } from "../loi/he-toa-do";

export type ThaoTacDinh = ({ kieu: "doi"; goc: ToaDo; moi: ToaDo } | { kieu: "them"; a: ToaDo; b: ToaDo; moi: ToaDo } | { kieu: "xoa"; goc: ToaDo }) & { lopId: string; dtIds: string[] };
/** Thao tác từ bảng tọa độ: thêm sau một đỉnh theo số thứ tự, hoặc xóa đỉnh. */
export type ThaoTacBang = { kieu: "them-sau"; vanh: number; dinh: number; moi: ToaDo; lopId: string; dtIds: string[] } | Extract<ThaoTacDinh, { kieu: "xoa" }>;

export interface LopHien {
  lop: LopDuLieu;
  source: VectorSource;
}
interface CauHinh {
  /** Lớp đang sửa (null: chưa có) */
  lopSua(): LopHien | null;
  /** Các lớp được bắt điểm khi thả; rỗng khi tắt bắt điểm */
  lopBat(): LopHien[];
  /** Giữ ranh chung: mọi đối tượng trùng đỉnh cùng đổi; không thì chỉ `uuTien` (đối tượng đang chọn) hoặc đối tượng dưới con trỏ. */
  giuRanh(): boolean;
  uuTien(): string | null;
  onSua(t: ThaoTacDinh): void;
}

type Xy = [number, number];
interface Vanh {
  dtId: string;
  goc: ToaDo[];
  phang: number[];
  dau: number;
  kin: boolean;
}
type Trung = { kieu: "dinh"; v: Vanh; i: number } | { kieu: "canh"; v: Vanh; i: number };

/** Các vành (tọa độ gốc + tọa độ hiển thị) của đối tượng có khung chạm vùng quanh con trỏ. */
export function vanhQuanh(l: LopHien, c: Xy, r: number): Vanh[] {
  const ra: Vanh[] = [];
  const ds = l.source.getFeaturesInExtent([c[0] - r, c[1] - r, c[0] + r, c[1] + r]);
  if (!ds.length) return ra;
  const theoId = tra(l.lop);
  for (const ft of ds) {
    const d = theoId.get(String(ft.getId())), g = ft.getGeometry() as SimpleGeometry | undefined;
    if (!d || !g || d.loai === "chu") continue;
    const phang = g.getFlatCoordinates();
    const vs = vanhCua(d);
    const ends = d.loai === "vung" ? ((g as unknown as { getEndss?: () => number[][] }).getEndss?.().flat() ?? (g as unknown as { getEnds(): number[] }).getEnds()) : [phang.length];
    let dau = 0;
    vs.forEach((goc, k) => {
      ra.push({ dtId: d.id, goc, phang, dau, kin: d.loai === "vung" });
      dau = ends[k]!;
    });
  }
  return ra;
}
const boTra = new WeakMap<LopDuLieu["doiTuong"], Map<string, LopDuLieu["doiTuong"][number]>>();
export function tra(l: LopDuLieu) {
  let m = boTra.get(l.doiTuong);
  if (!m) boTra.set(l.doiTuong, (m = new Map(l.doiTuong.map((d) => [d.id, d]))));
  return m;
}
const xy = (v: Vanh, i: number): Xy => {
  const k = v.dau + (i % v.goc.length) * 2;
  return [v.phang[k]!, v.phang[k + 1]!];
};
const kc = (a: Xy, b: Xy) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function tim(l: LopHien, c: Xy, rDinh: number, rCanh: number): Trung | null {
  const vs = vanhQuanh(l, c, Math.max(rDinh, rCanh));
  let tot: Trung | null = null, k0 = rDinh;
  for (const v of vs)
    for (let i = 0; i < v.goc.length; i++) {
      const d = kc(xy(v, i), c);
      if (d <= k0) (k0 = d), (tot = { kieu: "dinh", v, i });
    }
  if (tot) return tot;
  k0 = rCanh;
  for (const v of vs)
    for (let i = 0; i < (v.kin ? v.goc.length : v.goc.length - 1); i++) {
      const a = xy(v, i), b = xy(v, i + 1), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      if (!l2) continue;
      const t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / l2)), d = kc([a[0] + t * dx, a[1] + t * dy], c);
      if (d <= k0) (k0 = d), (tot = { kieu: "canh", v, i });
    }
  return tot;
}

export function ganSuaDinh(map: OlMap, ch: CauHinh): () => void {
  const src = new VectorSource();
  const ve = new VectorLayer({
    source: src,
    zIndex: 985,
    style: [
      new Style({ stroke: new Stroke({ color: "#00e5ff", width: 2.5, lineDash: [6, 5] }) }),
      new Style({ image: new CircleStyle({ radius: 7, fill: new Fill({ color: "rgba(0,229,255,.35)" }), stroke: new Stroke({ color: "#00e5ff", width: 2.5 }) }) }),
    ],
  });
  map.addLayer(ve);
  let dang: { t: Trung; lop: LopHien; tu: Xy; canh: [Xy, Xy][]; dtIds: string[] } | null = null;
  let cuoi: { c: Xy; moi: ToaDo | null } | null = null;
  const res = () => map.getView().getResolution() ?? 1;
  const con = (s: string) => (map.getTargetElement()!.style.cursor = s);
  const hien = (c: Xy | null, canh: [Xy, Xy][] = []) => {
    src.clear();
    for (const [a, b] of canh) src.addFeature(new Feature(new LineString([a, b])));
    if (c) src.addFeature(new Feature(new Point(c)));
  };
  /** Điểm bắt: đỉnh gần con trỏ nhất của các lớp cho bắt, trả đúng tọa độ gốc khi cùng hệ. */
  const bat = (c: Xy): { c: Xy; moi: ToaDo } | null => {
    let tot: { c: Xy; moi: ToaDo } | null = null, k0 = 10 * res();
    const he = dang!.lop.lop.he!;
    for (const l of ch.lopBat())
      for (const v of vanhQuanh(l, c, k0))
        for (let i = 0; i < v.goc.length; i++) {
          const p = xy(v, i), d = kc(p, c);
          if (d > k0 || (dang!.t.kieu === "dinh" && kc(p, xy(dang!.t.v, dang!.t.i)) < 1e-6)) continue;
          k0 = d;
          const g = v.goc[i]!;
          tot = { c: p, moi: JSON.stringify(l.lop.he) === JSON.stringify(he) ? [g[0], g[1]] : hamDoi(l.lop.he!, he)(g) };
        }
    return tot;
  };
  const xoa = (c: Xy): boolean => {
    const l = ch.lopSua(), t = l && tim(l, c, 9 * res(), 0);
    if (!l || !t || t.kieu !== "dinh") return false;
    ch.onSua({ kieu: "xoa", goc: t.v.goc[t.i]!, lopId: l.lop.id, dtIds: cungCho(l, t).map((x) => x.v.dtId) });
    return true;
  };
  /** Mọi vành có đỉnh trùng chỗ với đỉnh đang chọn (sai khác < 2 mm trên bản đồ hiển thị). */
  const cungCho = (l: LopHien, t: Trung): { v: Vanh; i: number }[] => {
    const p = xy(t.v, t.i), ra = [{ v: t.v, i: t.i }];
    for (const v of vanhQuanh(l, p, 0.002)) for (let i = 0; i < v.goc.length; i++) if ((v.goc !== t.v.goc || i !== t.i) && kc(xy(v, i), p) < 0.002) ra.push({ v, i });
    if (ch.giuRanh()) return ra;
    const mot = (ra.find((x) => x.v.dtId === ch.uuTien()) ?? ra[0]!).v.dtId;
    return ra.filter((x) => x.v.dtId === mot);
  };
  const tt = new PointerInteraction({
    handleDownEvent: (e: MapBrowserEvent) => {
      const oe = e.originalEvent as PointerEvent;
      if (oe.button !== 0) return false;
      const c = e.coordinate as Xy, l = ch.lopSua();
      if (oe.altKey) return xoa(c) && false;
      const t = l && tim(l, c, 9 * res(), 7 * res());
      if (!l || !t) return false;
      const cho = t.kieu === "dinh" ? cungCho(l, t) : [];
      const canh: [Xy, Xy][] = [];
      // canh = [đầu cố định, con trỏ]: chỉ giữ đầu cố định, đầu kia thay theo con trỏ
      if (t.kieu === "canh") for (const p of [xy(t.v, t.i), xy(t.v, t.i + 1)]) canh.push([p, p]);
      for (const { v, i } of cho) {
        if (v.kin || i > 0) canh.push([xy(v, (i - 1 + v.goc.length) % v.goc.length), [0, 0]]);
        if (v.kin || i < v.goc.length - 1) canh.push([xy(v, i + 1), [0, 0]]);
      }
      dang = { t, lop: l, tu: c, canh, dtIds: cho.length ? cho.map((x) => x.v.dtId) : [t.v.dtId] };
      cuoi = null;
      return true;
    },
    handleDragEvent: (e: MapBrowserEvent) => {
      if (!dang) return;
      const c = e.coordinate as Xy;
      if (!cuoi && kc(c, dang.tu) < 3 * res()) return; // bấm nhẹ không phải kéo
      const b = bat(c);
      cuoi = b ?? { c, moi: null };
      hien(cuoi.c, dang.canh.map(([a]) => [a, cuoi!.c]));
      con("grabbing");
    },
    handleUpEvent: () => {
      const d = dang, k = cuoi;
      dang = cuoi = null;
      hien(null);
      con("");
      if (!d || !k) return false;
      const he = d.lop.lop.he!, moi = k.moi ?? hamDoi(WGS84, he)(toLonLat(k.c) as ToaDo);
      const { v, i } = d.t, chung = { lopId: d.lop.lop.id, dtIds: d.dtIds };
      ch.onSua(d.t.kieu === "dinh" ? { kieu: "doi", goc: v.goc[i]!, moi, ...chung } : { kieu: "them", a: v.goc[i]!, b: v.goc[(i + 1) % v.goc.length]!, moi, ...chung });
      return false;
    },
    handleMoveEvent: (e: MapBrowserEvent) => {
      if (dang) return;
      const l = ch.lopSua(), t = l && tim(l, e.coordinate as Xy, 9 * res(), 7 * res());
      con(t ? (t.kieu === "dinh" ? "grab" : "copy") : "");
      if (!t) return hien(null);
      if (t.kieu === "dinh") hien(xy(t.v, t.i));
      else hien(null, [[xy(t.v, t.i), xy(t.v, t.i + 1)]]);
    },
    stopDown: (daXuLy: boolean) => daXuLy,
  });
  map.addInteraction(tt);
  const phai = (e: MouseEvent) => {
    e.preventDefault();
    if (!dang) xoa(map.getEventCoordinate(e) as Xy);
  };
  const vp = map.getViewport()!;
  vp.addEventListener("contextmenu", phai);
  return () => {
    vp.removeEventListener("contextmenu", phai);
    map.removeInteraction(tt);
    map.removeLayer(ve);
    con("");
  };
}
