/**
 * Hiện bản đồ của cả 75 xã trên bản đồ 2D (chỉ để xem): thu nhỏ dùng ảnh từng xã, phóng gần dùng ô vẽ từ hình gốc.
 * Việc nặng chạy ở 1–3 luồng riêng (nen/toan-tinh.worker.ts), không chung với luồng tính toán.
 */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import type OlMap from "ol/Map";
import ImageLayer from "ol/layer/Image";
import TileLayer from "ol/layer/Tile";
import VectorLayer from "ol/layer/Vector";
import ImageCanvasSource from "ol/source/ImageCanvas";
import ImageTileSource from "ol/source/ImageTile";
import VectorSource from "ol/source/Vector";
import Feature from "ol/Feature";
import { MultiPolygon } from "ol/geom";
import { fromLonLat } from "ol/proj";
import { createXYZ } from "ol/tilegrid";
import { Fill, Stroke, Style, Text } from "ol/style";
import { chuDeCua, type ChiMucGoiRung, type MoTaLopGoi } from "../loi/rung/goi-du-lieu";
import { BK_CHAM, luoiChieu, RES_NHO } from "../nen/toan-tinh";
import type { AnhNho, GoiVe, LoTim, ViecVe } from "../nen/toan-tinh.worker";
import type { Ranh } from "./ranh-xa";
import type { ToaDo } from "../loi/kieu";
import { docCaiDat } from "../loi/cai-dat";
import { O_TOAN_TINH } from "./tran-do-hoa";
import { canCatRanh, type ThongKeXa } from "../nen/thong-ke-xa";

export interface LopToanTinh { g: ChiMucGoiRung; l: MoTaLopGoi }
export interface ChonToanTinh { lop: LopToanTinh[]; ranh: boolean }
export interface TienDoToanTinh { xong: number; tong: number; loi: string | null }

const ZOOM_GAN = 12.6;
type Viec = { v: ViecVe; ok(x: unknown): void; loi(e: Error): void; huy?: AbortSignal };

class DoiVe {
  private may: { w: Worker; dang: Map<number, Viec>; cho: Viec[] }[] = [];
  private nho: Viec[] = [];
  private dem = 0;
  /** `chuaLai`: số nhân máy để lại cho giao diện. */
  constructor(chuaLai = 2) {
    const n = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - chuaLai));
    for (let i = 0; i < n; i++) this.may.push(this.tao());
  }
  private tao() {
    const m = { w: new Worker(new URL("../nen/toan-tinh.worker.ts", import.meta.url), { type: "module", name: "ban-ve-toan-tinh" }), dang: new Map<number, Viec>(), cho: [] as Viec[] };
    m.w.onmessage = (e: MessageEvent<{ id: number; kq?: unknown; loi?: string }>) => {
      const v = m.dang.get(e.data.id);
      m.dang.delete(e.data.id);
      if (e.data.loi) v?.loi(new Error(e.data.loi));
      else v?.ok(e.data.kq);
      this.chay();
    };
    m.w.onerror = (e) => {
      const loi = new Error(`Luồng vẽ bản đồ toàn tỉnh dừng đột ngột${e.message ? ` (${e.message})` : ""}, thường do hết bộ nhớ.`);
      for (const v of m.dang.values()) v.loi(loi);
      m.dang.clear();
    };
    return m;
  }
  /** Ô phóng gần chạy trước ảnh thu nhỏ; ô cùng khu vực về cùng một luồng để dùng lại xã đã giải mã. */
  private chay() {
    for (const m of this.may) {
      while (m.dang.size < 1) {
        const v = m.cho.shift() ?? this.nho.shift();
        if (!v) break;
        if (v.huy?.aborted) {
          v.loi(new Error("Đã bỏ"));
          continue;
        }
        const id = ++this.dem;
        m.dang.set(id, v);
        m.w.postMessage({ id, v: v.v });
      }
    }
  }
  giao<T>(v: ViecVe, vung?: number, huy?: AbortSignal): Promise<T> {
    return new Promise<T>((ok, loi) => {
      const x: Viec = { v, ok: ok as (x: unknown) => void, loi, huy };
      if (vung === undefined) this.nho.push(x);
      else this.may[Math.abs(vung) % this.may.length]!.cho.push(x);
      this.chay();
    });
  }
  boNho() {
    this.nho.splice(0).forEach((v) => v.loi(new Error("Đã bỏ")));
  }
  dong() {
    this.boNho();
    for (const m of this.may) {
      m.w.terminate();
      for (const v of [...m.cho, ...m.dang.values()]) v.loi(new Error("Đã bỏ"));
    }
    this.may = [];
  }
}

const khoaCua = (x: LopToanTinh) => `${chuDeCua(x.g)}|${x.g.ngayTao}|${x.l.ma}`;
type AnhLop = Map<string, { anh: ImageBitmap; x: number; y: number }>;

/** Khung từng xã trong Web Mercator (nới 30 m) để biết ô nào chạm xã nào. */
const khungXa = new WeakMap<ChiMucGoiRung, { ma: string; k: number[] }[]>();
export function xaCua(g: ChiMucGoiRung) {
  let r = khungXa.get(g);
  if (!r) {
    r = g.xa.filter((x) => x.soLo && x.khung.every(Number.isFinite)).map((x) => {
      const f = luoiChieu(g.he, x.khung, Math.max(1000, (x.khung[2] - x.khung[0]) / 8)), a = new Float64Array(2), k = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i <= 8; i++)
        for (const [px, py] of [[i / 8, 0], [i / 8, 1], [0, i / 8], [1, i / 8]] as const) {
          f(x.khung[0] + (x.khung[2] - x.khung[0]) * px, x.khung[1] + (x.khung[3] - x.khung[1]) * py, a, 0, 0, 0);
          k[0] = Math.min(k[0]!, a[0]! - 30);
          k[1] = Math.min(k[1]!, a[1]! - 30);
          k[2] = Math.max(k[2]!, a[0]! + 30);
          k[3] = Math.max(k[3]!, a[1]! + 30);
        }
      return { ma: x.ma, k };
    });
    khungXa.set(g, r);
  }
  return r;
}
const goiVe = (g: ChiMucGoiRung): GoiVe => ({ chuDe: chuDeCua(g), phien: g.ngayTao, he: g.he });
/** Xã có khung chạm `e`, nới `le` m. */
const xaCham = (g: ChiMucGoiRung, e: readonly number[], le = 0) => xaCua(g).filter(({ k }) => k[0]! - le <= e[2]! && k[2]! + le >= e[0]! && k[1]! - le <= e[3]! && k[3]! + le >= e[1]!).map((v) => v.ma);
/** Độ đục khi vẽ lớp ở bản đồ 75 xã. */
export const doDucLop = (l: MoTaLopGoi) => (l.veChamNho ? 0.9 : l.doDucNen ?? 0.5);

export interface LoChon { x: LopToanTinh; lo: LoTim; tenXa: string }

export class BanDoToanTinh {
  private doi: DoiVe | null = null;
  private lop = new Map<string, { x: LopToanTinh; anh: AnhLop; nho: ImageLayer<ImageCanvasSource>; gan: TileLayer<ImageTileSource> }>();
  private ranh: VectorLayer<VectorSource> | null = null;
  private phien = 0;
  constructor(private map: OlMap, private bao: (t: TienDoToanTinh | null) => void, private taiRanh: () => Promise<Ranh[]>) {}

  dat(c: ChonToanTinh | null) {
    const phien = ++this.phien;
    if (!c) {
      for (const k of [...this.lop.keys()]) this.go(k);
      this.goRanh();
      this.doi?.dong();
      this.doi = null;
      this.daCo.clear();
      return this.bao(null);
    }
    this.doi ??= new DoiVe();
    this.doi.boNho();
    const can = new Set(c.lop.map(khoaCua));
    for (const k of [...this.lop.keys()]) if (!can.has(k)) this.go(k);
    c.lop.forEach((x, i) => {
      const k = khoaCua(x);
      const m = this.lop.get(k) ?? this.them(k, x);
      m.nho.setZIndex(10 + i);
      m.gan.setZIndex(10 + i);
    });
    if (c.ranh) void this.hienRanh();
    else this.goRanh();
    void this.taiNho(phien);
  }

  private them(k: string, x: LopToanTinh) {
    const anh: AnhLop = new Map();
    const nguon = new ImageCanvasSource({
      ratio: 1.2,
      canvasFunction: (e, res, _pr, size) => {
        const c = document.createElement("canvas");
        c.width = size[0]!;
        c.height = size[1]!;
        const ctx = c.getContext("2d")!, tl = size[0]! / (e[2]! - e[0]!), s = tl * RES_NHO;
        ctx.imageSmoothingQuality = "high";
        void res;
        for (const a of anh.values()) ctx.drawImage(a.anh, (a.x * RES_NHO - e[0]!) * tl, (e[3]! - a.y * RES_NHO) * tl, a.anh.width * s, a.anh.height * s);
        return c;
      },
    });
    const luoi = createXYZ({ tileSize: 512, maxZoom: 20 });
    const gan = new ImageTileSource({
      tileGrid: luoi,
      tileSize: 512,
      wrapX: false,
      transition: 0,
      loader: async (z, tx, ty, o) => {
        const e = luoi.getTileCoordExtent([z, tx, ty]) as [number, number, number, number];
        // chấm thay hình nhỏ có thể lấn sang ô bên
        const le = x.l.veChamNho ? (BK_CHAM + 2) * luoi.getResolution(z) : 0;
        const xa = xaCham(x.g, e, le);
        if (!xa.length || !this.doi) return Object.assign(document.createElement("canvas"), { width: 512, height: 512 });
        const vung = Math.floor(e[0] / 20_000) + 3 * Math.floor(e[1] / 20_000);
        return this.doi.giao<ImageBitmap>({ viec: "o", goi: goiVe(x.g), xa, lop: x.l, khung: e, res: luoi.getResolution(z), co: 512 }, vung, o.signal).catch((err: Error) => {
          if (err.message !== "Đã bỏ") this.bao({ xong: 0, tong: 0, loi: err.message });
          throw err;
        });
      },
    });
    const mo = doDucLop(x.l);
    const m = {
      x, anh,
      nho: new ImageLayer({ source: nguon, opacity: mo, maxZoom: ZOOM_GAN }),
      gan: new TileLayer({ source: gan, opacity: mo, cacheSize: O_TOAN_TINH(docCaiDat().mayYeu), ...(x.l.veChamNho ? {} : { minZoom: ZOOM_GAN }) }),
    };
    this.map.addLayer(m.nho);
    this.map.addLayer(m.gan);
    this.lop.set(k, m);
    return m;
  }
  /** Lô tại điểm bấm (Web Mercator) của từng lớp đang bật, lớp trên cùng trước. */
  async loTai(d: number[], res: number): Promise<LoChon[]> {
    const doi = this.doi, saiSo = 6 * res;
    if (!doi) return [];
    const kq = await Promise.all([...this.lop.values()].reverse().map(async ({ x }) => {
      const xa = xaCham(x.g, [d[0]!, d[1]!, d[0]!, d[1]!], saiSo);
      const lo = xa.length ? await doi.giao<LoTim | null>({ viec: "lo", goi: goiVe(x.g), xa, lop: x.l, diem: [d[0]!, d[1]!], saiSo }, Math.floor(d[0]! / 20_000) + 3 * Math.floor(d[1]! / 20_000)) : null;
      return lo ? [{ x, lo, tenXa: x.g.xa.find((v) => v.ma === lo.ma)?.ten ?? "" }] : [];
    }));
    return kq.flat();
  }
  private go(k: string) {
    const m = this.lop.get(k)!;
    this.map.removeLayer(m.nho);
    this.map.removeLayer(m.gan);
    m.anh.forEach((a) => a.anh.close());
    this.lop.delete(k);
  }

  /** Lấy ảnh thu nhỏ còn thiếu, xã đang nhìn thấy trước; vẽ dần khi từng xã xong. */
  private daCo = new Set<string>();
  private async taiNho(phien: number) {
    const theoGoi = new Map<ChiMucGoiRung, MoTaLopGoi[]>();
    for (const { x } of this.lop.values()) if (!x.l.veChamNho) (theoGoi.get(x.g) ?? theoGoi.set(x.g, []).get(x.g)!).push(x.l);
    for (const k of this.daCo) if (!this.lop.has(k.slice(0, k.lastIndexOf("|")))) this.daCo.delete(k);
    const tam = this.map.getView().getCenter() ?? [0, 0];
    const viec = [...theoGoi].flatMap(([g, ls]) =>
      xaCua(g).flatMap(({ ma, k }) => {
        const lop = ls.filter((l) => !this.daCo.has(`${khoaCua({ g, l })}|${ma}`));
        return lop.length ? [{ g, ma, lop, xa: Math.hypot((k[0]! + k[2]!) / 2 - tam[0]!, (k[1]! + k[3]!) / 2 - tam[1]!) }] : [];
      }),
    ).sort((a, b) => a.xa - b.xa);
    let xong = 0, loi: string | null = null, hen = 0;
    const veLai = () => {
      hen ||= window.setTimeout(() => {
        hen = 0;
        if (phien === this.phien) this.lop.forEach((m) => m.nho.getSource()!.changed());
      }, 400);
    };
    this.bao({ xong, tong: viec.length, loi });
    await Promise.all(viec.map(async (v) => {
      try {
        const kq = await this.doi!.giao<AnhNho[]>({ viec: "nho", goi: goiVe(v.g), ma: v.ma, lop: v.lop });
        for (const a of kq) {
          const k = `${chuDeCua(v.g)}|${v.g.ngayTao}|${a.lop}`, m = this.lop.get(k);
          if (!m) {
            a.anh?.close();
            continue;
          }
          this.daCo.add(`${k}|${v.ma}`);
          if (a.anh) m.anh.set(v.ma, { anh: a.anh, x: a.x, y: a.y });
        }
        veLai();
      } catch (e) {
        if ((e as Error).message === "Đã bỏ") return;
        loi = `${v.g.xa.find((x) => x.ma === v.ma)?.ten ?? v.ma}: ${thongDiepLoi(e)}`;
      }
      xong++;
      if (phien === this.phien) this.bao({ xong, tong: viec.length, loi });
    }));
  }

  private async hienRanh() {
    if (this.ranh) return;
    const phien = this.phien;
    try {
      const ds = await this.taiRanh();
      if (this.ranh || phien !== this.phien) return;
      const src = new VectorSource({
        features: ds.map((r) => {
          const f = new Feature(new MultiPolygon(r.vung.map((v) => v.map((q) => q.map((p) => fromLonLat(p))))));
          f.set("ten", r.ten);
          return f;
        }),
      });
      const net = [new Style({ stroke: new Stroke({ color: "rgba(255,255,255,0.85)", width: 3.5 }) }), new Style({ stroke: new Stroke({ color: "#ff6f00", width: 1.6 }) })];
      this.ranh = new VectorLayer({
        source: src, zIndex: 60, declutter: true,
        style: (f, res) => (res > 320 ? net : [...net, new Style({ text: new Text({ text: f.get("ten") as string, font: "600 12px 'Be Vietnam Pro', sans-serif", fill: new Fill({ color: "#fff" }), stroke: new Stroke({ color: "rgba(0,0,0,0.85)", width: 3 }), overflow: true }) })]),
      });
      this.map.addLayer(this.ranh);
    } catch (e) {
      this.bao({ xong: 0, tong: 0, loi: `Không đọc được ranh 75 xã: ${thongDiepLoi(e)}` });
    }
  }
  private goRanh() {
    if (this.ranh) this.map.removeLayer(this.ranh);
    this.ranh = null;
  }
}

type O4 = [number, number, number, number];
/**
 * Vẽ các lớp của bản đồ 75 xã cho trang in: `ve(ô)` gọi cho từng ô Web Mercator 512 điểm ảnh, lớp dưới trước.
 * Tỷ lệ nhỏ (mỗi điểm ảnh từ ~38 m) ghép từ ảnh từng xã đã vẽ sẵn trong máy; tỷ lệ lớn hơn vẽ từ hình gốc.
 * Trả thêm các loại có trong khung để làm chú giải.
 */
export async function veToanTinhIn(lop: LopToanTinh[], khung: O4, res: number, ve: (anh: CanvasImageSource, e: O4, doDuc: number) => void, tienDo?: (s: string) => void): Promise<{ l: MoTaLopGoi; loai: string[] }[]> {
  const doi = new DoiVe(), canh = 512 * res, anhXa = new Map<LopToanTinh, AnhNho[]>();
  try {
    const o: O4[] = [];
    for (let x = khung[0]; x < khung[2]; x += canh) for (let y = khung[1]; y < khung[3]; y += canh) o.push([x, y, x + canh, y + canh]);
    if (o.length > 600) throw new Error("Phạm vi in quá lớn so với độ nét đã chọn. Giảm độ nét hoặc khổ giấy.");
    const theoGoi = new Map<ChiMucGoiRung, LopToanTinh[]>();
    for (const x of lop) (theoGoi.get(x.g) ?? theoGoi.set(x.g, []).get(x.g)!).push(x);
    const dungAnh = (x: LopToanTinh) => res >= RES_NHO * 0.98 && !x.l.veChamNho;
    const viecXa = [...theoGoi].flatMap(([g, ls]) => { const l = ls.filter(dungAnh); return l.length ? xaCham(g, khung).map((ma) => ({ g, l, ma })) : []; });
    const canVe = lop.filter((x) => !dungAnh(x)).length * o.length, tong = viecXa.length + canVe;
    let xong = 0;
    const bao = () => tienDo?.(`Đang vẽ bản đồ 75 xã ${++xong}/${tong}…`);
    for (const x of lop) anhXa.set(x, []);
    await Promise.all(viecXa.map(async ({ g, l, ma }) => {
      (await doi.giao<AnhNho[]>({ viec: "nho", goi: goiVe(g), ma, lop: l.map((x) => x.l) })).forEach((a, i) => anhXa.get(l[i]!)!.push(a));
      bao();
    }));
    const nx = Math.ceil((khung[2] - khung[0]) / canh);
    await Promise.all(o.map(async (e, i) => {
      // các lớp của một ô giao cùng lúc cho một luồng: xã đã giải mã dùng lại cho mọi lớp; vẽ lên giấy đúng thứ tự lớp
      const cac = lop.map((x): Promise<CanvasImageSource | null> => {
        if (dungAnh(x)) {
          const co = anhXa.get(x)!.filter((a) => a.anh && a.x * RES_NHO < e[2] && (a.x + a.anh.width) * RES_NHO > e[0] && a.y * RES_NHO > e[1] && (a.y - a.anh.height) * RES_NHO < e[3]);
          if (!co.length) return Promise.resolve(null);
          const cv = Object.assign(document.createElement("canvas"), { width: 512, height: 512 }), c = cv.getContext("2d")!, s = RES_NHO / res;
          c.imageSmoothingQuality = "high";
          for (const a of co) c.drawImage(a.anh!, (a.x * RES_NHO - e[0]) / res, (e[3] - a.y * RES_NHO) / res, a.anh!.width * s, a.anh!.height * s);
          return Promise.resolve(cv);
        }
        const xa = xaCham(x.g, e, x.l.veChamNho ? (BK_CHAM + 2) * res : 0);
        return (xa.length ? doi.giao<ImageBitmap>({ viec: "o", goi: goiVe(x.g), xa, lop: x.l, khung: e, res, co: 512 }, Math.floor(i / Math.max(1, Math.ceil(nx / 3)))) : Promise.resolve(null)).then((a) => (bao(), a));
      });
      for (const [j, a] of (await Promise.all(cac)).entries()) {
        if (!a) continue;
        ve(a, e, doDucLop(lop[j]!.l));
        if (a instanceof ImageBitmap) a.close();
      }
    }));
    tienDo?.("Đang lập chú giải…");
    return await Promise.all(lop.map(async (x) => {
      const cham = xaCua(x.g).filter(({ k }) => k[0]! <= khung[2] && k[2]! >= khung[0] && k[1]! <= khung[3] && k[3]! >= khung[1]);
      const tron = (k: number[]) => k[0]! >= khung[0] && k[1]! >= khung[1] && k[2]! <= khung[2] && k[3]! <= khung[3];
      const kq = await Promise.all(cham.map(({ ma, k }) => doi.giao<string[]>({ viec: "loai", goi: goiVe(x.g), ma, lop: x.l, khung: tron(k) ? null : khung })));
      return { l: x.l, loai: [...new Set(kq.flat())] };
    }));
  } finally {
    for (const ds of anhXa.values()) for (const a of ds) a.anh?.close();
    doi.dong();
  }
}
/** Diện tích theo loại của từng xã; `ranh`: ranh xã theo mã (WGS-84), để cắt lô theo ranh hoặc tính phần lô nằm trong xã. */
export async function thongKeToanTinh(lop: LopToanTinh[], chiXa: Set<string> | null, ranh: Map<string, ToaDo[][][]>, tienDo: (xong: number, tong: number) => void, huy: AbortSignal): Promise<Map<LopToanTinh, ThongKeXa[]>> {
  const doi = new DoiVe(1), dung = () => doi.dong();
  huy.addEventListener("abort", dung);
  try {
    const theoGoi = new Map<ChiMucGoiRung, LopToanTinh[]>();
    for (const x of lop) (theoGoi.get(x.g) ?? theoGoi.set(x.g, []).get(x.g)!).push(x);
    const viec = [...theoGoi].flatMap(([g, ls]) => g.xa.filter((x) => x.soLo && ranh.has(x.ma) && (!chiXa || chiXa.has(x.ma))).map((x) => ({ g, ls, ma: x.ma }))), ra = new Map<LopToanTinh, ThongKeXa[]>(lop.map((x) => [x, []]));
    let xong = 0;
    tienDo(0, viec.length);
    await Promise.all(viec.map(async ({ g, ls, ma }) => {
      const kq = await doi.giao<ThongKeXa[]>({ viec: "thongKe", goi: goiVe(g), ma, lop: ls.map((x) => x.l), ranh: ranh.get(ma)!, cat: canCatRanh(g.quyTacGan) });
      kq.forEach((k, i) => ra.get(ls[i]!)!.push(k));
      tienDo(++xong, viec.length);
    }));
    return ra;
  } finally {
    huy.removeEventListener("abort", dung);
    doi.dong();
  }
}
