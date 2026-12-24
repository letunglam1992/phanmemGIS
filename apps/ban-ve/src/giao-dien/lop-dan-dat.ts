/**
 * Lớp lớn trên địa hình 3D: vẽ thành ô ảnh rồi trải lên mặt đất như ảnh nền. Dựng hình khối bám đất cho hàng chục nghìn thửa làm đứng máy.
 * Tọa độ trong tệp này: Web Mercator chuẩn hóa 0–1, gốc góc tây bắc.
 */
import RBush from "ol/structs/RBush";
import { hamDoi, WGS84 } from "../loi/he-toa-do";
import { khungCua } from "../loi/hinh-gon";
import { cacPhanVung, type DoiTuong, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { trongVanhKin } from "../loi/phan-tich/hinh-hoc";

export interface HinhDan { id: string; vung: boolean; vanh: Float64Array[]; nen: string | null; /** cạnh dài của khung bao */ co: number }
export interface LopDan { muc: RBush<HinhDan>; net: string; doDuc: number; doDucNen: number; netDay: number; so: number }
export const chuanHoa = ([lon, lat]: ToaDo): ToaDo => [lon / 360 + 0.5, 0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)];

/** Điểm, chữ không vào đây (vẫn là ký hiệu riêng). `f`: hệ của lớp → WGS-84. */
export function dungLopDan(ds: DoiTuong[], f: (d: ToaDo) => ToaDo, mauNen: (d: DoiTuong) => string, k: { mau: string; doDuc: number; doDucNen: number; netDay: number }): LopDan {
  const khung: number[][] = [], hinh: HinhDan[] = [];
  const them = (id: string, vung: boolean, vanh: ToaDo[][], nen: string | null) => {
    const kh = [Infinity, Infinity, -Infinity, -Infinity];
    const v = vanh.map((r) => {
      const ra = new Float64Array(r.length * 2);
      r.forEach((d, i) => {
        const [x, y] = chuanHoa(f(d));
        ra[i * 2] = x;
        ra[i * 2 + 1] = y;
        kh[0] = Math.min(kh[0]!, x), kh[1] = Math.min(kh[1]!, y), kh[2] = Math.max(kh[2]!, x), kh[3] = Math.max(kh[3]!, y);
      });
      return ra;
    });
    khung.push(kh);
    hinh.push({ id, vung, vanh: v, nen, co: Math.max(kh[2]! - kh[0]!, kh[3]! - kh[1]!) });
  };
  for (const d of ds) {
    if (d.loai === "diem" || d.loai === "chu") continue;
    const m = mauNen(d);
    if (d.loai === "duong") d.toaDo.length > 1 && them(d.id, false, [d.toaDo], m === "none" ? null : m);
    else for (const p of cacPhanVung(d)) p.toaDo.length > 2 && them(d.id, true, [p.toaDo, ...(p.lo ?? [])], m === "none" ? null : m);
  }
  const muc = new RBush<HinhDan>();
  muc.load(khung, hinh);
  return { muc, net: k.mau, doDuc: k.doDuc, doDucNen: k.doDucNen, netDay: k.netDay, so: hinh.length };
}

type But = CanvasRenderingContext2D;
/** Vẽ ô x/y mức z lên ảnh vuông `co` điểm. */
export function veODan(g: But, l: LopDan, z: number, x: number, y: number, co: number) {
  const n = 2 ** z, le = (l.netDay + 1) / co / n, s = co * n, ox = x / n, oy = y / n;
  g.lineJoin = "round";
  g.lineWidth = l.netDay * (co / 256);
  for (const h of l.muc.getInExtent([ox - le, oy - le, ox + 1 / n + le, oy + 1 / n + le])) {
    g.beginPath();
    for (const v of h.vanh) {
      for (let i = 0; i < v.length; i += 2) i ? g.lineTo((v[i]! - ox) * s, (v[i + 1]! - oy) * s) : g.moveTo((v[0]! - ox) * s, (v[1]! - oy) * s);
      if (h.vung) g.closePath();
    }
    if (h.vung && h.nen) (g.globalAlpha = l.doDucNen), (g.fillStyle = h.nen), g.fill("evenodd");
    // thửa chỉ còn vài điểm ảnh: bỏ viền, nếu không cả lớp thành một mảng đặc
    if (h.vung && h.nen && h.co * s < 4 * g.lineWidth) continue;
    g.globalAlpha = l.doDuc;
    g.strokeStyle = h.vung ? l.net : (h.nen ?? l.net);
    g.stroke();
  }
}
/** Id đối tượng tại điểm (đã chuẩn hóa); đường tính trong khoảng `saiSo`. Đối tượng vẽ sau nằm trên. */
export function timLopDan(l: LopDan, [x, y]: ToaDo, saiSo: number): string | null {
  let kq: string | null = null, gan = saiSo, coDuong = false;
  for (const h of l.muc.getInExtent([x - saiSo, y - saiSo, x + saiSo, y + saiSo])) {
    let trong = false, kc = Infinity;
    for (const v of h.vanh)
      for (let i = h.vung ? 0 : 2, j = h.vung ? v.length - 2 : 0; i < v.length; j = i, i += 2) {
        const ax = v[j]!, ay = v[j + 1]!, bx = v[i]!, by = v[i + 1]!;
        if (h.vung) {
          if (ay > y !== by > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx) trong = !trong;
        } else {
          const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, u = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
          kc = Math.min(kc, Math.hypot(ax + u * dx - x, ay + u * dy - y));
        }
      }
    if (kc <= gan) (gan = kc), (kq = h.id), (coDuong = true);
    else if (trong && !coDuong) kq = h.id;
  }
  return kq;
}
/**
 * Như `timLopDan` cho lớp nặng (vẽ ở luồng riêng, không có mục lục hình ở đây): xét thẳng trên hình gốc trong hệ của lớp.
 * `lonLat`: điểm bấm WGS-84; `saiSo`: sai số cho đường, điểm (m). Đối tượng vẽ sau nằm trên.
 */
export function timLopNang(lop: Pick<LopDuLieu, "he" | "doiTuong">, lonLat: ToaDo, saiSo: number): string | null {
  const f = hamDoi(WGS84, lop.he!), [x, y] = f(lonLat), [x1] = f([lonLat[0] + 1e-4, lonLat[1]]);
  // số đơn vị của hệ trên một mét (hệ kinh vĩ độ tính bằng độ)
  const s = (saiSo * Math.abs(x1 - x)) / (1e-4 * 111_320 * Math.cos((lonLat[1] * Math.PI) / 180));
  let kq: string | null = null, gan = s, coDuong = false;
  for (const d of lop.doiTuong) {
    const k = khungCua(d);
    if (!(k[0] - s <= x && k[2] + s >= x && k[1] - s <= y && k[3] + s >= y)) continue;
    if (d.loai === "vung") {
      if (!coDuong && cacPhanVung(d).some((p) => trongVanhKin([x, y], p.toaDo) && !(p.lo ?? []).some((l) => trongVanhKin([x, y], l)))) kq = d.id;
      continue;
    }
    let kc = Math.hypot(d.toaDo[0]![0] - x, d.toaDo[0]![1] - y);
    for (let i = 1; i < d.toaDo.length; i++) {
      const [ax, ay] = d.toaDo[i - 1]!, dx = d.toaDo[i]![0] - ax, dy = d.toaDo[i]![1] - ay, l2 = dx * dx + dy * dy, u = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
      kc = Math.min(kc, Math.hypot(ax + u * dx - x, ay + u * dy - y));
    }
    if (kc <= gan) (gan = kc), (kq = d.id), (coDuong = true);
  }
  return kq;
}
