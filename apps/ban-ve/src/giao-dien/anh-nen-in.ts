/**
 * Ảnh nền cho trang in / ảnh báo cáo: ghép các ô ảnh trực tuyến và lớp ảnh đã nắn, đặt đúng vào hệ phẳng của trang in.
 * Mỗi ô (Web Mercator) được đặt bằng phép affine qua 3 góc đã đổi sang hệ in — ô nhỏ nên sai số hình dưới 1 điểm ảnh.
 */
import type { LopDuLieu, ToaDo } from "../loi/kieu";
import { hamDoi, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { apDung } from "../loi/nhap/anh";
import { oCha, urlKhongOTrong, urlO } from "../loi/nen/o-du-phong";
import { docO } from "./tai-o-nen";

type Khung = [number, number, number, number];
/** Lớp vẽ thêm lên trên ảnh nền: nhận khung (Web Mercator), m/điểm ảnh và hàm đặt từng ô vào trang in. */
export type VeThem = (khung: Khung, res: number, dat: (anh: CanvasImageSource, e: Khung, doDuc: number) => void) => Promise<void>;
export interface KetQuaNen { canvas: HTMLCanvasElement; soO: number; oLoi: number; /** m/điểm ảnh của ảnh nền thực dùng */ doPhanGiai: number | null }

const R2D = 180 / Math.PI;
const lonO = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const latO = (y: number, z: number) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * R2D;
const TOI_DA_O = 300;

/** Chọn mức phóng: ảnh nền nét ít nhất bằng độ phân giải cần, không quá mức có ảnh và không quá `TOI_DA_O` ô. */
export function chonMucO(pvLL: [number, number, number, number], mCan: number, toiDa: number): { z: number; x0: number; x1: number; y0: number; y1: number } {
  const lat = (pvLL[1] + pvLL[3]) / 2;
  let z = Math.min(toiDa, Math.max(1, Math.ceil(Math.log2((156543.03392 * Math.cos(lat / R2D)) / mCan) - 0.3)));
  for (; ; z--) {
    const n = 2 ** z, x = (lon: number) => Math.floor(((lon + 180) / 360) * n), y = (la: number) => Math.floor(((1 - Math.asinh(Math.tan(la / R2D)) / Math.PI) / 2) * n);
    const r = { z, x0: x(pvLL[0]), x1: x(pvLL[2]), y0: y(pvLL[3]), y1: y(pvLL[1]) };
    if (z <= 1 || (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1) <= TOI_DA_O) return r;
  }
}

export async function dungAnhNen(o: { nen: { url: string; toiDa: number } | null; lopAnh: LopDuLieu[]; he: HeToaDo; khung: [number, number, number, number]; px: number; veThem?: VeThem; tienDo?(s: string): void }): Promise<KetQuaNen> {
  const [e0, n0, e1, n1] = o.khung, s = o.px / (e1 - e0);
  const c = document.createElement("canvas");
  c.width = Math.round(o.px);
  c.height = Math.round((n1 - n0) * s);
  const g = c.getContext("2d")!;
  if (!g) throw new Error("Không tạo được ảnh nền (khổ ảnh quá lớn).");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = "high";
  const den = hamDoi(WGS84, o.he), ve = hamDoi(o.he, WGS84);
  const P = (ll: ToaDo): ToaDo => {
    const [e, n] = den(ll);
    return [(e - e0) * s, (n1 - n) * s];
  };
  const dat = (a: ToaDo, b: ToaDo, d: ToaDo, w: number, h: number) => g.setTransform((b[0] - a[0]) / w, (b[1] - a[1]) / w, (d[0] - a[0]) / h, (d[1] - a[1]) / h, a[0], a[1]);
  let soO = 0, oLoi = 0, doPhanGiai: number | null = null;
  if (o.nen || o.veThem) {
    const goc = [[e0, n0], [e1, n0], [e1, n1], [e0, n1], [(e0 + e1) / 2, n0], [(e0 + e1) / 2, n1]].map((t) => ve(t as ToaDo));
    const ll: [number, number, number, number] = [Math.min(...goc.map((t) => t[0])), Math.min(...goc.map((t) => t[1])), Math.max(...goc.map((t) => t[0])), Math.max(...goc.map((t) => t[1]))];
    if (o.nen) await veNen(ll, o.nen);
    if (o.veThem) {
      const R = 6378137, X = (lon: number) => (lon / R2D) * R, Y = (lat: number) => R * Math.asinh(Math.tan(lat / R2D)), L = (x: number) => (x / R) * R2D, A = (y: number) => Math.atan(Math.sinh(y / R)) * R2D;
      // 1 điểm ảnh của trang = 1/s m thực địa; trên Web Mercator dài gấp 1/cos(vĩ độ)
      const res = 1 / s / Math.cos((ll[1] + ll[3]) / 2 / R2D);
      await o.veThem([X(ll[0]), Y(ll[1]), X(ll[2]), Y(ll[3])], res, (a, e, doDuc) => {
        const n = 512;
        dat(P([L(e[0]), A(e[3])]), P([L(e[2]), A(e[3])]), P([L(e[0]), A(e[1])]), n, n);
        g.globalAlpha = doDuc;
        g.drawImage(a, 0, 0, n, n);
        g.globalAlpha = 1;
      });
    }
  }
  async function veNen(ll: Khung, nen: { url: string; toiDa: number }) {
    const m = chonMucO(ll, 1 / s, nen.toiDa), viec: [number, number][] = [];
    for (let x = m.x0; x <= m.x1; x++) for (let y = m.y0; y <= m.y1; y++) viec.push([x, y]);
    doPhanGiai = (156543.03392 * Math.cos((ll[1] + ll[3]) / 2 / R2D)) / 2 ** m.z;
    const tong = viec.length;
    const lam = async () => {
      for (let v = viec.pop(); v; v = viec.pop()) {
        const [x, y] = v;
        let xong = false;
        for (let k = 0; k <= 6 && !xong; k++) {
          const cha = oCha(m.z, x, y, k);
          if (!cha) break;
          const bm = await docO(urlKhongOTrong(urlO(nen.url, cha.z, cha.x, cha.y)), /arcgis/i.test(nen.url));
          if (!bm) continue;
          const [l, r, t, b] = [lonO(x, m.z), lonO(x + 1, m.z), latO(y, m.z), latO(y + 1, m.z)];
          dat(P([l, t]), P([r, t]), P([l, b]), 256, 256);
          // nới 0,6 điểm ảnh để không hở mép giữa các ô
          g.drawImage(bm, cha.u * bm.width, cha.v * bm.height, cha.canh * bm.width, cha.canh * bm.height, 0, 0, 256.6, 256.6);
          bm.close();
          xong = true;
        }
        soO++;
        if (!xong) oLoi++;
        o.tienDo?.(`Đang tải ảnh nền ${soO}/${tong} ô…`);
      }
    };
    await Promise.all(Array.from({ length: 8 }, lam));
  }
  for (const l of o.lopAnh) {
    if (!l.anh || !l.he || !l.hien) continue;
    const a = l.anh, f = hamDoi(l.he, WGS84), img = new Image();
    img.src = a.dataUrl;
    await img.decode();
    const Q = (x: number, y: number) => P(f(apDung(a.affine, [x, y])));
    dat(Q(0, 0), Q(a.rong, 0), Q(0, a.cao), a.rong, a.cao);
    g.globalAlpha = l.kieu.doDuc;
    g.drawImage(img, 0, 0);
    g.globalAlpha = 1;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return { canvas: c, soO, oLoi, doPhanGiai };
}

export const canvasSangTep = (c: HTMLCanvasElement, loai: "image/jpeg" | "image/png"): Promise<Uint8Array> =>
  new Promise((ok, loi) => {
    try {
      c.toBlob(async (b) => (b ? ok(new Uint8Array(await b.arrayBuffer())) : loi(new Error("Không tạo được ảnh"))), loai, 0.88);
    } catch (e) {
      loi(e as Error);
    }
  });

/** Ảnh chụp khi đang so bằng thanh trượt: bên trái vạch lấy ảnh thứ nhất, bên phải lấy ảnh thứ hai. */
export async function ghepHaiAnh(trai: Uint8Array, phai: { anh: Uint8Array; vach: number }): Promise<Uint8Array> {
  const [a, b] = await Promise.all([trai, phai.anh].map((u) => createImageBitmap(new Blob([u as Uint8Array<ArrayBuffer>], { type: "image/png" })))), c = document.createElement("canvas"), x = Math.round(a!.width * phai.vach);
  (c.width = a!.width), (c.height = a!.height);
  const g = c.getContext("2d")!;
  g.drawImage(a!, 0, 0);
  g.drawImage(b!, x, 0, c.width - x, c.height, x, 0, c.width - x, c.height);
  g.fillStyle = "#fff";
  g.fillRect(x - 1, 0, 3, c.height);
  return canvasSangTep(c, "image/png");
}
