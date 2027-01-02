/**
 * Lớp nặng trên bản đồ 2D: vẽ thành ảnh ở luồng riêng (nen/ve-nang.worker.ts) nên kéo, phóng bản đồ không phải chờ.
 * Các lớp nặng nằm liền nhau trong danh sách lớp gộp thành một lớp ảnh của bản đồ, đúng thứ tự trên dưới.
 */
import type OlMap from "ol/Map";
import ImageLayer from "ol/layer/Image";
import ImageCanvasSource from "ol/source/ImageCanvas";
import VectorSource from "ol/source/Vector";
import type Feature from "ol/Feature";
import type { Geometry } from "ol/geom";
import { intersects, type Extent } from "ol/extent";
import { chuoiProj, hamDoi, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { gonDoiTuong, khungCua, laLopXa, NGUONG_GON, soDinhCua, soVanhCua, viCua, type KhoHinh } from "../loi/hinh-gon";
import type { DoiTuong, LopDuLieu, ToaDo } from "../loi/kieu";
import { docCaiDat } from "../loi/cai-dat";
import { fromLonLat } from "ol/proj";
import { docNet, TRAN_2D } from "./tran-do-hoa";
import { LOAI_VE, type KieuVe } from "../nen/ve-nang";
import type { AnhNang, ViecNang } from "../nen/ve-nang.worker";

const soGon = new WeakMap<DoiTuong[], { dinh: number; chu: boolean }>();
/** Lớp vẽ bằng ảnh: hình đang ở dạng gọn và đủ nặng (lớp của gói theo xã: luôn). Lớp có chữ của bản vẽ thì vẽ như thường. */
export function laLopNang(l: LopDuLieu): boolean {
  if (!l.he || !l.doiTuong.length || !viCua(l.doiTuong[l.doiTuong.length >> 1]!)) return false;
  let s = soGon.get(l.doiTuong);
  if (!s) {
    s = { dinh: 0, chu: false };
    for (const d of l.doiTuong) {
      if (d.loai === "chu") s.chu = true;
      if (viCua(d)) s.dinh += soDinhCua(d);
    }
    soGon.set(l.doiTuong, s);
  }
  return !s.chu && (laLopXa(l) || s.dinh >= NGUONG_GON);
}

/* ------------------------------------------------------------------ các luồng vẽ, dùng chung cho mọi bản đồ */
interface May {
  w: Worker;
  kho: Map<KhoHinh, Map<string, { id: number; n: number }>>;
  dinh: number;
  dang: number;
  cho: YeuCau[];
  /** việc chưa gửi sang luồng, đúng thứ tự */
  ra: (() => void)[];
}
interface YeuCau { v: Extract<ViecNang, { viec: "ve" }>; /** yêu cầu mới cùng khóa thay yêu cầu cũ còn chờ */ khoa: string; ok(a: AnhNang | null): void; loi(e: Error): void }
interface DangKy { id: number; m: May; n: number; kho: { k: KhoHinh; he: string }[]; dinh: number }
let may: May[] = [], dem = 0;
const lopDk = new Map<DoiTuong[], Map<string, DangKy>>(), cho = new Map<number, YeuCau>();
export const DA_BO = "Đã bỏ";

function sap(m: May, loi: Error) {
  m.w.terminate();
  m.ra = [];
  may = may.filter((x) => x !== m);
  for (const [ds, t] of lopDk) {
    for (const [he, d] of t) if (d.m === m) t.delete(he);
    if (!t.size) lopDk.delete(ds);
  }
  for (const [so, y] of cho) if (dangCua.get(so) === m) cho.delete(so), y.loi(loi);
  m.cho.splice(0).forEach((y) => y.loi(loi));
}
const dangCua = new Map<number, May>();
function taoMay(): May {
  const m: May = { w: new Worker(new URL("../nen/ve-nang.worker.ts", import.meta.url), { type: "module", name: "ban-ve-lop-nang" }), kho: new Map(), dinh: 0, dang: 0, cho: [], ra: [] };
  m.w.onmessage = (e: MessageEvent<{ so: number; kq?: AnhNang | null; loi?: string }>) => {
    const y = cho.get(e.data.so);
    cho.delete(e.data.so);
    dangCua.delete(e.data.so);
    if (!y) return;
    m.dang--;
    if (e.data.loi) y.loi(new Error(e.data.loi));
    else y.ok(e.data.kq ?? null);
    chay(m);
  };
  m.w.onerror = (e) => sap(m, new Error(`Luồng vẽ lớp dừng đột ngột${e.message ? ` (${e.message})` : ""}, thường do hết bộ nhớ. Tắt bớt lớp rồi thử lại.`));
  may.push(m);
  return m;
}
/**
 * Gửi kho hình là sao chép hàng chục MB: hiện cả trăm lớp một lúc sẽ khựng giao diện. Kho gửi từng phần 1 MB, mỗi đợt vài ms;
 * việc đến sau xếp hàng chờ để luồng vẽ nhận đúng thứ tự.
 */
const DOT_GUI = 5, PHAN_GUI = 1 << 18;
function gui(m: May, v: ViecNang) {
  const dau = !m.ra.length;
  if (v.viec !== "kho") {
    if (dau) return m.w.postMessage(v);
    return void m.ra.push(() => m.w.postMessage(v));
  }
  const { so } = v.k, kieu = so instanceof Int32Array ? "i32" : "f64", { chia, gocX, gocY, dau: moc } = v.k;
  m.ra.push(() => m.w.postMessage({ viec: "khoMo", id: v.id, kieu, so: so.length } satisfies ViecNang));
  for (let p = 0; p < so.length; p += PHAN_GUI)
    m.ra.push(() => {
      const q = so.slice(p, p + PHAN_GUI);
      m.w.postMessage({ viec: "khoPhan", id: v.id, p, q } satisfies ViecNang, [q.buffer as ArrayBuffer]);
    });
  m.ra.push(() => m.w.postMessage({ viec: "khoXong", id: v.id, k: { chia, gocX, gocY, dau: moc }, he: v.he } satisfies ViecNang));
  if (dau) setTimeout(() => guiDan(m), 0);
}
function guiDan(m: May) {
  for (const t = performance.now(); m.ra.length && performance.now() - t < DOT_GUI; ) m.ra.shift()!();
  if (m.ra.length) setTimeout(() => guiDan(m), 0);
}
function chay(m: May) {
  while (m.dang < 1 && m.cho.length) {
    const y = m.cho.shift()!;
    m.dang++;
    cho.set(y.v.so, y);
    dangCua.set(y.v.so, m);
    gui(m, y.v);
  }
}
function xepViec(m: May, v: YeuCau["v"], khoa: string): Promise<AnhNang | null> {
  return new Promise((ok, loi) => {
    const i = m.cho.findIndex((y) => y.khoa === khoa);
    if (i >= 0) m.cho.splice(i, 1)[0]!.loi(new Error(DA_BO));
    m.cho.push({ v, khoa, ok, loi });
    chay(m);
  });
}

interface MucLucLop { cac: KhoHinh[]; h: Uint16Array; v0: Uint32Array; v1: Uint32Array; loai: Uint8Array; dinh: number }
const mucLuc = new WeakMap<DoiTuong[], MucLucLop>();
/** Vị trí các vành của từng đối tượng trong kho hình; chỉ lập một lần cho mỗi danh sách đối tượng. */
function lapMucLuc(ds: DoiTuong[]): MucLucLop {
  const co = mucLuc.get(ds);
  if (co) return co;
  // vài đối tượng vừa sửa còn ở dạng thường: gom vào một kho nhỏ
  const g = gonDoiTuong(ds), dung = new Map<KhoHinh, number>(), n = g.length;
  const h = new Uint16Array(n), v0 = new Uint32Array(n), v1 = new Uint32Array(n), loai = new Uint8Array(n);
  let dinh = 0;
  g.forEach((d, i) => {
    const v = viCua(d)!;
    let k = dung.get(v.k);
    if (k === undefined) dung.set(v.k, (k = dung.size)), (dinh += v.k.so.length / 2);
    h[i] = k;
    v0[i] = v.v;
    v1[i] = v.v + soVanhCua(v);
    loai[i] = LOAI_VE[d.loai];
  });
  const r = { cac: [...dung.keys()], h, v0, v1, loai, dinh };
  mucLuc.set(ds, r);
  return r;
}
function dangKy(ds: DoiTuong[], he: HeToaDo): DangKy {
  const kh = chuoiProj(he), t = lopDk.get(ds) ?? lopDk.set(ds, new Map()).get(ds)!, co = t.get(kh);
  if (co) return co.n++, co;
  const { cac, h, v0, v1, loai, dinh } = lapMucLuc(ds), lon = cac.reduce((a, b) => (b.so.length > a.so.length ? b : a));
  const toiDa = docCaiDat().mayYeu ? 1 : Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - 2));
  let m = may.find((x) => x.kho.get(lon)?.has(kh));
  m ??= may.length < toiDa ? taoMay() : may.reduce((a, b) => (b.dinh < a.dinh ? b : a));
  const id = ++dem, so = cac.map((k) => {
    const theoHe = m.kho.get(k) ?? m.kho.set(k, new Map()).get(k)!;
    let x = theoHe.get(kh);
    if (!x) {
      theoHe.set(kh, (x = { id: ++dem, n: 0 }));
      gui(m, { viec: "kho", id: x.id, k, he });
      m.dinh += k.so.length / 2;
    }
    x.n++;
    return x.id;
  });
  gui(m, { viec: "lop", id, kho: so, h, v0, v1, loai });
  const d: DangKy = { id, m, n: 1, kho: cac.map((k) => ({ k, he: kh })), dinh };
  t.set(kh, d);
  return d;
}
function boDangKy(ds: DoiTuong[], he: HeToaDo) {
  const t = lopDk.get(ds), kh = chuoiProj(he), d = t?.get(kh);
  if (!t || !d || --d.n > 0) return;
  t.delete(kh);
  if (!t.size) lopDk.delete(ds);
  gui(d.m, { viec: "boLop", id: d.id });
  for (const { k, he: h } of d.kho) {
    const theoHe = d.m.kho.get(k)!, x = theoHe.get(h)!;
    if (--x.n > 0) continue;
    theoHe.delete(h);
    if (!theoHe.size) d.m.kho.delete(k);
    d.m.dinh -= k.so.length / 2;
    gui(d.m, { viec: "boKho", id: x.id });
  }
  // không còn lớp nặng nào: đóng luồng để trả bộ nhớ
  if (!d.m.kho.size) {
    may = may.filter((x) => x !== d.m);
    sap(d.m, new Error(DA_BO));
  }
}

/* ------------------------------------------------------------------ một bản đồ */
/** Ẩn, hiện lớp tạo bản ghi lớp mới nhưng đối tượng và kiểu giữ nguyên: nhớ theo hai thứ đó. */
const boKieu = new WeakMap<DoiTuong[], { kieu: LopDuLieu["kieu"]; r: KieuVe }>();
function kieuVe(l: LopDuLieu): KieuVe {
  const nho = boKieu.get(l.doiTuong);
  let r = nho?.kieu === l.kieu ? nho.r : null;
  if (!r) {
    const k = l.kieu, mt = k.mauTheo, bang: string[] = [], chiSo = new Map<string, number>(), mau = new Uint16Array(l.doiTuong.length);
    const so = (m: string) => chiSo.get(m) ?? (chiSo.set(m, bang.push(m) - 1), bang.length - 1);
    if (!mt) so(k.mau);
    else l.doiTuong.forEach((d, i) => (mau[i] = so(mt.bang[String(d.thuocTinh[mt.truong] ?? "")] ?? mt.khac ?? k.mau)));
    r = { mau, bang, doDuc: k.doDuc, doDucNen: k.doDucNen, netDay: k.netDay, kieuNet: k.kieuNet, coKyHieu: k.coKyHieu };
    boKieu.set(l.doiTuong, { kieu: k, r });
  }
  return r;
}
type Khung = [number, number, number, number];
interface Muc {
  lop: LopDuLieu;
  z: number;
  dk: DangKy;
  /** ảnh đang có, và khung đã yêu cầu khi vẽ nó */
  anh: { a: AnhNang | null; yc: YC } | null;
  dang: YC | null;
}
interface YC { khung: Khung; res: number; pr: number; /** phần độ nét của màn hình đã dùng */ net: number; lop: LopDuLieu }
const chua = (a: Khung, b: Khung) => a[0] <= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] >= b[3];
/** Phần vẽ rộng hơn khung nhìn: kéo nhẹ không phải vẽ lại. */
const RONG = 1.3;
/** Tổng số đỉnh của các lớp đang ẩn mà luồng vẽ còn giữ sẵn hình (8 byte mỗi đỉnh), để hiện lại không phải gửi và chiếu lại. */
const GIU_AN = ((globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory ?? 4) >= 8 ? 12_000_000 : 4_000_000;
let demBanDo = 0;

export class VeLopNang {
  private muc = new Map<string, Muc>();
  private nhom: { ids: string[]; layer: ImageLayer<ImageCanvasSource>; src: ImageCanvasSource }[] = [];
  private giu: { lop: LopDuLieu; dk: DangKy }[] = [];
  private hen = 0;
  /** dưới 1: tổng ảnh các lớp vượt trần bộ nhớ nên vẽ bớt nét */
  private net = 1;
  private ma = ++demBanDo;
  constructor(private map: OlMap, private onLoi: (s: string) => void) {}

  /** Các lớp nặng cần hiện, xếp nhóm sẵn theo thứ tự vẽ (mỗi nhóm là các lớp liền nhau). `an`: lớp nặng còn trong dự án nhưng đang ẩn. */
  dat(nhom: { lop: LopDuLieu; z: number }[][], an: LopDuLieu[] = []) {
    this.giuHinh(an);
    const can = new Map(nhom.flat().map((x) => [x.lop.id, x]));
    const cu = this.muc;
    this.muc = new Map();
    for (const [id, { lop, z }] of can) {
      const m = cu.get(id);
      if (m && m.lop.doiTuong === lop.doiTuong && chuoiProj(m.lop.he!) === chuoiProj(lop.he!)) this.muc.set(id, Object.assign(m, { lop, z }));
      else this.muc.set(id, { lop, z, dk: dangKy(lop.doiTuong, lop.he!), anh: m?.anh ?? null, dang: null });
    }
    // bỏ đăng ký sau khi đã đăng ký mới: hình dùng chung giữ nguyên trong luồng vẽ
    for (const [id, m] of cu) if (this.muc.get(id) !== m) boDangKy(m.lop.doiTuong, m.lop.he!), this.muc.has(id) || m.anh?.a?.anh.close();
    for (const g of this.choBo.splice(0)) if (may.includes(g.dk.m)) boDangKy(g.lop.doiTuong, g.lop.he!);
    while (this.nhom.length > nhom.length) this.map.removeLayer(this.nhom.pop()!.layer);
    nhom.forEach((g, i) => {
      let n = this.nhom[i];
      if (!n) {
        const src: ImageCanvasSource = new ImageCanvasSource({ ratio: RONG, canvasFunction: (e, res, pr, size) => this.ve(i, e as Khung, res, pr, size as [number, number]) });
        n = { ids: [], src, layer: new ImageLayer({ source: src }) };
        this.nhom[i] = n;
        this.map.addLayer(n.layer);
      }
      n.ids = g.map((x) => x.lop.id);
      n.layer.setZIndex(g[g.length - 1]!.z);
      n.src.changed();
    });
  }
  /** Giữ đăng ký của lớp vừa ẩn (lớp ẩn sau cùng trước) trong mức cho phép; gọi trước khi bỏ đăng ký của lớp thôi hiện. */
  private giuHinh(an: LopDuLieu[]) {
    const cu = this.giu, moi: typeof cu = [], co = new Map(cu.map((g) => [g.lop.doiTuong, g]));
    // các lớp của một xã dùng chung kho hình: mỗi kho chỉ tính một lần
    const kho = new Set<KhoHinh>();
    let dinh = 0;
    if (!docCaiDat().mayYeu)
      for (const l of an) {
        const m = this.muc.get(l.id), g = co.get(l.doiTuong);
        // chỉ giữ hình đã có sẵn: lớp chưa từng hiện thì không tốn bộ nhớ
        const dk = g && may.includes(g.dk.m) && chuoiProj(g.lop.he!) === chuoiProj(l.he!) ? g.dk : m?.lop.doiTuong === l.doiTuong && chuoiProj(m.lop.he!) === chuoiProj(l.he!) && may.includes(m.dk.m) ? dangKy(l.doiTuong, l.he!) : null;
        if (!dk) continue;
        const them = dk.kho.reduce((s, x) => s + (kho.has(x.k) ? 0 : x.k.so.length / 2), 0);
        if (dinh + them > GIU_AN) { if (dk !== g?.dk) boDangKy(l.doiTuong, l.he!); continue; }
        dinh += them;
        dk.kho.forEach((x) => kho.add(x.k));
        moi.push({ lop: l, dk });
      }
    this.giu = moi;
    const con = new Set(moi.map((g) => g.dk));
    this.choBo = cu.filter((g) => !con.has(g.dk));
  }
  private choBo: { lop: LopDuLieu; dk: DangKy }[] = [];
  private ve(i: number, e: Khung, res: number, prManHinh: number, size: [number, number]): HTMLCanvasElement {
    const pr = prManHinh * this.net;
    const c = document.createElement("canvas"), n = this.nhom[i]!;
    c.width = Math.round(size[0]);
    c.height = Math.round(size[1]);
    const g = c.getContext("2d")!, tl = c.width / (e[2] - e[0]);
    const gx = ((e[2] - e[0]) * (1 - 1 / RONG)) / 2, gy = ((e[3] - e[1]) * (1 - 1 / RONG)) / 2, nhin: Khung = [e[0] + gx, e[1] + gy, e[2] - gx, e[3] - gy];
    for (const id of n.ids) {
      const m = this.muc.get(id);
      if (!m) continue;
      const du = (y: YC | null | undefined) => !!y && y.lop.kieu === m.lop.kieu && y.lop.doiTuong === m.lop.doiTuong && y.pr === pr && Math.abs(y.res / res - 1) < 1e-6 && chua(y.khung, nhin);
      if (!du(m.anh?.yc) && !du(m.dang)) this.yeuCau(id, m, { khung: e, res, pr, net: this.net, lop: m.lop });
      const a = m.anh?.a;
      if (a) g.drawImage(a.anh, (a.khung[0] - e[0]) * tl, (e[3] - a.khung[3]) * tl, (a.khung[2] - a.khung[0]) * tl, (a.khung[3] - a.khung[1]) * tl);
    }
    this.baoDang();
    return c;
  }
  private yeuCau(id: string, m: Muc, yc: YC) {
    m.dang = yc;
    // luồng vẽ vừa sập: đăng ký lại ở luồng mới
    if (!may.includes(m.dk.m)) m.dk = dangKy(m.lop.doiTuong, m.lop.he!);
    xepViec(m.dk.m, { viec: "ve", so: ++dem, lop: m.dk.id, kieu: kieuVe(m.lop), khung: yc.khung, res: yc.res, pr: yc.pr }, `${this.ma}|${id}`)
      .then((a) => {
        if (this.muc.get(id) !== m) return void a?.anh.close();
        m.anh?.a?.anh.close();
        m.anh = { a, yc };
        this.xemTran();
        if (m.dang === yc) m.dang = null;
        this.hen ||= window.setTimeout(() => {
          this.hen = 0;
          this.baoDang();
          this.nhom.forEach((n) => n.src.changed());
        }, this.conDang() ? 80 : 0);
      })
      .catch((err: Error) => {
        if (m.dang === yc) m.dang = null;
        this.baoDang();
        this.map.render();
        if (err.message !== DA_BO) this.onLoi(`Không vẽ được lớp "${m.lop.ten}": ${err.message}`);
      });
  }
  /** Ảnh từng lớp giữ riêng để bật tắt, xếp lại không phải vẽ; nhiều lớp phủ kín màn hình thì tổng có thể tới hàng GB. */
  private xemTran() {
    let tong = 0;
    for (const m of this.muc.values()) if (m.anh?.a) tong += (m.anh.a.anh.width * m.anh.a.anh.height * 4) / (m.anh.yc.net * m.anh.yc.net);
    this.net = docNet(tong, TRAN_2D(docCaiDat().mayYeu));
  }
  private conDang = () => [...this.muc.values()].some((m) => m.dang);
  /** Bản đồ chỉ coi là vẽ xong (để chụp ảnh báo cáo) khi mọi lớp nặng đã có ảnh. */
  private baoDang() {
    for (const n of this.nhom) (n.src as unknown as { loading: boolean }).loading = n.ids.some((id) => this.muc.get(id)?.dang) || !!this.hen;
  }
  /** Thứ tự của lớp ảnh chứa lớp `id`: nhãn, đối tượng đang chọn phải nằm trên đó. */
  zNhom(id: string): number {
    return this.nhom.find((n) => n.ids.includes(id))?.layer.getZIndex() ?? 0;
  }
  go() {
    this.dat([]);
  }
}

/* ------------------------------------------------------------------ ô ảnh cho địa cầu 3D */
const NUA_VONG = 20037508.342789244;
/** Vẽ một lớp nặng thành từng ô ảnh Web Mercator, dùng chung hình đã chiếu với bản đồ 2D. */
export class OAnhNang {
  private dk: DangKy;
  private ma = ++demBanDo;
  private daGo = false;
  constructor(private lop: LopDuLieu) {
    this.dk = dangKy(lop.doiTuong, lop.he!);
  }
  /** Luồng vẽ đang nhiều việc chờ: bộ gọi nên hỏi lại sau. */
  get ban() {
    return this.dk.m.cho.length >= 8;
  }
  /** Hình của lớp trong một ô; trả hàm chép hình lên ô `co` điểm ảnh. */
  ve(z: number, x: number, y: number, co: number): Promise<(g: CanvasRenderingContext2D) => void> {
    const rong = (2 * NUA_VONG) / 2 ** z, k: Khung = [x * rong - NUA_VONG, NUA_VONG - (y + 1) * rong, (x + 1) * rong - NUA_VONG, NUA_VONG - y * rong], pr = co / 256;
    if (this.daGo) return Promise.resolve(() => undefined);
    // luồng vẽ vừa sập: đăng ký lại ở luồng mới
    if (!may.includes(this.dk.m)) this.dk = dangKy(this.lop.doiTuong, this.lop.he!);
    return xepViec(this.dk.m, { viec: "ve", so: ++dem, lop: this.dk.id, kieu: kieuVe(this.lop), khung: k, res: rong / 256, pr }, `${this.ma}|${z}/${x}/${y}`)
      .then((a) => {
        return (g: CanvasRenderingContext2D) => {
          if (!a) return;
          g.drawImage(a.anh, ((a.khung[0] - k[0]) / rong) * co, ((k[3] - a.khung[3]) / rong) * co, ((a.khung[2] - a.khung[0]) / rong) * co, ((a.khung[3] - a.khung[1]) / rong) * co);
          a.anh.close();
        };
      })
      .catch((e: Error) => {
        if (e.message === DA_BO) return () => undefined;
        throw e;
      });
  }
  go() {
    if (this.daGo) return;
    this.daGo = true;
    boDangKy(this.lop.doiTuong, this.lop.he!);
  }
}

/* ------------------------------------------------------------------ đối tượng của lớp nặng, chỉ dựng khi cần */
/**
 * Nguồn đối tượng cho bấm chọn, nhãn, bắt điểm, biên tập: hình OpenLayers chỉ dựng cho đối tượng được hỏi tới, còn lại chỉ giữ khung bao.
 */
export class NguonNang extends VectorSource {
  private khungTinh: Float64Array | null = null;
  private bao: Khung = [Infinity, Infinity, -Infinity, -Infinity];
  private nho = new Map<number, Feature<Geometry>>();
  private dinhNho = 0;
  private theoId: Map<string, number> | null = null;
  constructor(private lop: LopDuLieu, private dung: (ds: DoiTuong[]) => Feature<Geometry>[]) {
    super({ useSpatialIndex: false });
  }
  /** Khung của từng đối tượng, chỉ tính khi có chỗ hỏi tới (bấm chọn, nhãn, bắt điểm): bật nhiều lớp không phải chờ. */
  private get khungMoi(): Float64Array {
    if (this.khungTinh) return this.khungTinh;
    const { lop } = this, f = hamDoi(lop.he!, WGS84), q = (this.khungTinh = new Float64Array(lop.doiTuong.length * 4)), b = this.bao;
    lop.doiTuong.forEach((d, i) => {
      const k = khungCua(d), g = [[k[0], k[1]], [k[2], k[1]], [k[2], k[3]], [k[0], k[3]]].map((p) => fromLonLat(f(p as ToaDo)));
      // cạnh khung cong nhẹ khi đổi hệ: nới thêm 0,1 % để không sót
      const x0 = Math.min(g[0]![0]!, g[3]![0]!), x1 = Math.max(g[1]![0]!, g[2]![0]!), y0 = Math.min(g[0]![1]!, g[1]![1]!), y1 = Math.max(g[2]![1]!, g[3]![1]!), le = Math.max(x1 - x0, y1 - y0) * 1e-3;
      q.set([x0 - le, y0 - le, x1 + le, y1 + le], i * 4);
      if (x1 >= x0) (b[0] = Math.min(b[0], x0)), (b[1] = Math.min(b[1], y0)), (b[2] = Math.max(b[2], x1)), (b[3] = Math.max(b[3], y1));
    });
    return q;
  }
  private cham(k: readonly number[]): number[] {
    const q = this.khungMoi, ra: number[] = [];
    for (let i = 0, p = 0; p < q.length; i++, p += 4) if (q[p]! <= k[2]! && q[p + 2]! >= k[0]! && q[p + 1]! <= k[3]! && q[p + 3]! >= k[1]!) ra.push(i);
    return ra;
  }
  private lay(ds: number[]): Feature<Geometry>[] {
    const thieu = ds.filter((i) => !this.nho.has(i)), co = new Map(ds.flatMap((i) => (this.nho.has(i) ? [[i, this.nho.get(i)!] as const] : [])));
    if (thieu.length) {
      const dt = thieu.map((i) => this.lop.doiTuong[i]!), dinh = dt.reduce((s, d) => s + soDinhCua(d), 0);
      if ((this.dinhNho += dinh) > 400_000) this.nho.clear(), (this.dinhNho = dinh);
      const ft = new Map(this.dung(dt).map((f) => [String(f.getId()), f]));
      thieu.forEach((i, j) => {
        const f = ft.get(dt[j]!.id);
        if (f) co.set(i, f), dinh <= 400_000 && this.nho.set(i, f);
      });
    }
    return ds.flatMap((i) => co.get(i) ?? []);
  }
  /** Đối tượng có khung chạm `k`; null khi quá `toiDaDinh` đỉnh. */
  trongKhung(k: readonly number[], toiDaDinh: number): Feature<Geometry>[] | null {
    const ds = this.cham(k);
    let s = 0;
    for (const i of ds) if ((s += soDinhCua(this.lop.doiTuong[i]!)) > toiDaDinh) return null;
    return this.lay(ds);
  }
  override getFeaturesInExtent(k: Extent): Feature<Geometry>[] {
    return this.lay(this.cham(k)).filter((f) => intersects(f.getGeometry()!.getExtent(), k));
  }
  override forEachFeatureInExtent<T>(k: Extent, f: (x: Feature<Geometry>) => T): T | undefined {
    for (const x of this.getFeaturesInExtent(k)) {
      const r = f(x);
      if (r) return r;
    }
    return undefined;
  }
  override getFeatureById(id: string | number): Feature<Geometry> | null {
    this.theoId ??= new Map(this.lop.doiTuong.map((d, i) => [d.id, i]));
    const i = this.theoId.get(String(id));
    return i === undefined ? null : (this.lay([i])[0] ?? null);
  }
  override getExtent(): Extent {
    void this.khungMoi;
    return [...this.bao];
  }
}

export interface TrungDiem {
  /** nằm đúng dưới con trỏ; false = ở gần, trong 5 px */
  dung: boolean; lopId: string | undefined; id: string; /** mã kết quả phân tích */ kq?: string; z: number }
/**
 * Mọi đối tượng dưới điểm bấm (sai số 5 điểm ảnh): đối tượng nằm đúng điểm bấm trước, lớp trên trước. Lớp thường hỏi bản đồ;
 * lớp nặng (`nang`) xét trên hình thật với cùng quy ước: nền trong suốt thì chỉ tính nét viền.
 */
export function doiTuongTai(map: OlMap, pixel: number[], nang: { lop: LopDuLieu; source: VectorSource; z: number }[]): TrungDiem[] {
  const ra: TrungDiem[] = [], co = new Set<unknown>();
  for (const dung of [true, false])
    map.forEachFeatureAtPixel(pixel, (f, layer) => {
      if (co.has(f)) return;
      co.add(f);
      ra.push({ lopId: f.get("lopId") as string | undefined, id: String(f.getId()), kq: f.get("kq") as string | undefined, z: layer?.getZIndex() ?? 0, dung });
    }, { hitTolerance: dung ? 0 : 5 });
  const c = map.getCoordinateFromPixel(pixel), res = map.getView().getResolution() ?? 1;
  if (c)
    for (const { lop, source, z } of nang) {
      const k = lop.kieu, r = Math.max(5, k.coKyHieu + 5) * res, mt = k.mauTheo;
      for (const f of source.getFeaturesInExtent([c[0]! - r, c[1]! - r, c[0]! + r, c[1]! + r]).reverse()) {
        const g = f.getGeometry()!, loai = f.get("loaiDt") as string, mau = mt ? (mt.bang[f.get("nhomMau") as string] ?? mt.khac ?? k.mau) : k.mau;
        const p = g.getClosestPoint(c), d = Math.hypot(p[0]! - c[0]!, p[1]! - c[1]!) / res - (loai === "diem" ? k.coKyHieu : k.netDay / 2);
        const trong = loai === "vung" && mau !== "none" && k.doDucNen > 0 && g.intersectsCoordinate(c);
        if (trong || d <= 5) ra.push({ lopId: lop.id, id: String(f.getId()), z, dung: trong || d <= 0 });
      }
    }
  return ra.sort((a, b) => Number(b.dung) - Number(a.dung) || b.z - a.z);
}
