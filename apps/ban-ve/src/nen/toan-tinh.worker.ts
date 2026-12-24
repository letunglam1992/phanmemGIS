/** Luồng vẽ bản đồ toàn tỉnh: đọc khối xã trong máy (IndexedDB), vẽ ảnh thu nhỏ từng xã hoặc ô bản đồ khi phóng gần. */
import { docAnhXa, docKhoiXa, ghiAnhXa } from "../giao-dien/kho-rung";
import { giaiMaPhang } from "../loi/rung/goi-du-lieu";
import type { HeToaDo } from "../loi/he-toa-do";
import type { ToaDo } from "../loi/kieu";
import { dienTichLo, phanLo, ranhTrongHe, thongKeXa, type ThongKeXa } from "./thong-ke-xa";
import { dungXaVe, loTai, loaiTrongKhung, mauLo, RES_NHO, veXa, type LopVeTinh, type XaVe } from "./toan-tinh";

export interface GoiVe { chuDe: string; phien: string; he: HeToaDo }
export type ViecVe =
  | { viec: "nho"; goi: GoiVe; ma: string; lop: LopVeTinh[] }
  | { viec: "o"; goi: GoiVe; xa: string[]; lop: LopVeTinh; khung: [number, number, number, number]; res: number; co: number }
  /** lô tại một điểm (Web Mercator) */
  | { viec: "lo"; goi: GoiVe; xa: string[]; lop: LopVeTinh; diem: ToaDo; saiSo: number }
  /** các loại có mặt trong khung (chú giải bản in) */
  | { viec: "loai"; goi: GoiVe; ma: string; lop: LopVeTinh; /** null: cả xã nằm trong khung */ khung: [number, number, number, number] | null }
  | { viec: "thongKe"; goi: GoiVe; ma: string; lop: LopVeTinh[]; ranh: ToaDo[][][]; /** false: cộng nguyên lô, ranh chỉ để tính phần nằm trong xã */ cat: boolean };
/** `phan`: tọa độ gốc trong hệ của gói; `dienTich` m² trên mặt phẳng chiếu của hệ đó (0: điểm, đường). */
export interface LoTim { ma: string; lop: string; i: number; thuocTinh: Record<string, string | number>; phan: ToaDo[][][]; dienTich: number }
export type AnhNho = { lop: string; anh: ImageBitmap | null; x: number; y: number };

/** Xã đã giải mã, giữ tối đa ~10 triệu đỉnh, bỏ xã lâu không dùng. */
const nho = new Map<string, { x: XaVe | null; mau: Map<string, (string | null)[]> }>();
const TOI_DA = 20_000_000;
async function layXa(g: GoiVe, ma: string) {
  const k = `${g.chuDe}|${g.phien}|${ma}`;
  let v = nho.get(k);
  if (v) nho.delete(k);
  else v = { x: dungXaVe(giaiMaPhang(await docKhoiXa(g.chuDe, ma)), g.he), mau: new Map() };
  nho.set(k, v);
  let tong = 0;
  for (const y of nho.values()) tong += y.x?.toaDo.length ?? 0;
  for (const [kk, y] of nho) {
    if (tong <= TOI_DA || kk === k) break;
    tong -= y.x?.toaDo.length ?? 0;
    nho.delete(kk);
  }
  return v;
}
const mauCua = (v: { x: XaVe | null; mau: Map<string, (string | null)[]> }, l: LopVeTinh) => v.mau.get(l.ma) ?? v.mau.set(l.ma, mauLo(v.x!, l)).get(l.ma)!;

async function veNho(v: Extract<ViecVe, { viec: "nho" }>): Promise<AnhNho[]> {
  const ra: AnhNho[] = [];
  for (const l of v.lop) {
    const khoa = `${v.goi.phien}:${l.ma}:${v.ma}`;
    const co = await docAnhXa(v.goi.chuDe, khoa).catch(() => undefined);
    if (co) {
      ra.push({ lop: l.ma, x: co.x, y: co.y, anh: co.tep ? await createImageBitmap(co.tep) : null });
      continue;
    }
    const xa = await layXa(v.goi, v.ma), x = xa.x;
    let kq: { tep: Blob | null; x: number; y: number } = { tep: null, x: 0, y: 0 }, anh: ImageBitmap | null = null;
    const mau = x ? mauCua(xa, l) : [];
    if (x && mau.some((m) => m && m !== "none")) {
      // bám lưới điểm ảnh chung để các xã khớp nhau
      const c0 = Math.floor(x.khung[0] / RES_NHO) - 1, c1 = Math.ceil(x.khung[2] / RES_NHO) + 1, h0 = Math.floor(x.khung[1] / RES_NHO) - 1, h1 = Math.ceil(x.khung[3] / RES_NHO) + 1;
      const cv = new OffscreenCanvas(c1 - c0, h1 - h0);
      veXa(cv.getContext("2d")!, x, mau, [c0 * RES_NHO, h0 * RES_NHO, c1 * RES_NHO, h1 * RES_NHO], RES_NHO, false);
      kq = { tep: await cv.convertToBlob({ type: "image/png" }), x: c0, y: h1 };
      anh = await createImageBitmap(cv);
    }
    // ghi hỏng (hết chỗ đĩa) thì lần sau vẽ lại
    await ghiAnhXa(v.goi.chuDe, khoa, kq).catch(() => undefined);
    ra.push({ lop: l.ma, x: kq.x, y: kq.y, anh });
    // ghi luôn các loại có trong xã: chú giải bản in sau này không phải giải mã lại
    await loaiCo({ viec: "loai", goi: v.goi, ma: v.ma, lop: l, khung: null });
  }
  return ra;
}
async function veO(v: Extract<ViecVe, { viec: "o" }>): Promise<ImageBitmap> {
  const cv = new OffscreenCanvas(v.co, v.co), c = cv.getContext("2d")!;
  for (const ma of v.xa) {
    const xa = await layXa(v.goi, ma);
    if (xa.x) veXa(c, xa.x, mauCua(xa, v.lop), v.khung, v.res, v.res < 12, v.lop.veChamNho);
  }
  return cv.transferToImageBitmap();
}

async function timLo(v: Extract<ViecVe, { viec: "lo" }>): Promise<LoTim | null> {
  for (const ma of v.xa) {
    const xa = await layXa(v.goi, ma), i = xa.x ? loTai(xa.x, mauCua(xa, v.lop), v.diem, v.saiSo) : -1;
    if (i < 0) continue;
    const x = giaiMaPhang(await docKhoiXa(v.goi.chuDe, ma));
    return { ma, lop: v.lop.ma, i, thuocTinh: Object.fromEntries(Object.entries(x.cot).flatMap(([k, c]) => (c[i] === null || c[i] === undefined || c[i] === "" ? [] : [[k, c[i]!]]))), phan: phanLo(x, i), dienTich: dienTichLo(x, i) };
  }
  return null;
}
/** Kết quả tính sẵn theo xã: có trong máy thì dùng lại, không thì tính rồi ghi (ghi hỏng thì lần sau tính lại). */
async function nhoLai<T>(chuDe: string, khoa: string, tinh: () => Promise<T>): Promise<T> {
  const co = await docAnhXa(chuDe, khoa).catch(() => undefined);
  if (co && "kq" in co) return co.kq as T;
  const kq = await tinh();
  await ghiAnhXa(chuDe, khoa, { tep: null, x: 0, y: 0, kq }).catch(() => undefined);
  return kq;
}
/** Dấu của khai báo lớp: đổi bảng loại, điều kiện lọc thì kết quả cũ không dùng nữa. */
const dauLop = (l: LopVeTinh) => bam(JSON.stringify([l.truongMau, Object.keys(l.bang), l.loc ?? null]));
const bam = (s: string) => {
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) (a = Math.imul(a ^ s.charCodeAt(i), 0x01000193)), (b = Math.imul(b + s.charCodeAt(i), 0x5bd1e995) ^ (b >>> 13));
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
};
const VO_CUNG = [-Infinity, -Infinity, Infinity, Infinity];
async function loaiCo(v: Extract<ViecVe, { viec: "loai" }>): Promise<string[]> {
  const tinh = async () => {
    const xa = await layXa(v.goi, v.ma);
    return xa.x ? [...loaiTrongKhung(xa.x, mauCua(xa, v.lop), v.lop, v.khung ?? VO_CUNG)] : [];
  };
  return v.khung ? tinh() : nhoLai(v.goi.chuDe, `loai1:${v.goi.phien}:${v.lop.ma}:${dauLop(v.lop)}:${v.ma}`, tinh);
}
async function thongKe(v: Extract<ViecVe, { viec: "thongKe" }>): Promise<ThongKeXa[]> {
  // diện tích phụ thuộc hình trong gói, khai báo lớp và ranh dùng để cắt: cả ba nằm trong khóa
  const ranh = `${v.cat ? "cat" : "nguyen"}${bam(JSON.stringify(v.ranh))}`, khoa = (l: LopVeTinh) => `tk2:${v.goi.phien}:${l.ma}:${dauLop(l)}:${ranh}:${v.ma}`;
  const co = await Promise.all(v.lop.map((l) => docAnhXa(v.goi.chuDe, khoa(l)).catch(() => undefined)));
  if (co.every((c) => c && "kq" in c)) return co.map((c) => c!.kq as ThongKeXa);
  const kq = thongKeXa(v.ma, giaiMaPhang(await docKhoiXa(v.goi.chuDe, v.ma)), v.lop, ranhTrongHe(v.ranh, v.goi.he), v.cat);
  await Promise.all(kq.map((k, i) => ghiAnhXa(v.goi.chuDe, khoa(v.lop[i]!), { tep: null, x: 0, y: 0, kq: k }).catch(() => undefined)));
  return kq;
}

let chuoi: Promise<unknown> = Promise.resolve();
self.onmessage = (e: MessageEvent<{ id: number; v: ViecVe }>) => {
  const w = self as unknown as Worker, { id, v } = e.data;
  chuoi = chuoi.then(async () => {
    try {
      if (v.viec === "nho") {
        const kq = await veNho(v);
        w.postMessage({ id, kq }, kq.flatMap((a) => (a.anh ? [a.anh] : [])));
      } else if (v.viec === "lo") w.postMessage({ id, kq: await timLo(v) });
      else if (v.viec === "loai") w.postMessage({ id, kq: await loaiCo(v) });
      else if (v.viec === "thongKe") w.postMessage({ id, kq: await thongKe(v) });
      else {
        const kq = await veO(v);
        w.postMessage({ id, kq }, [kq]);
      }
    } catch (err) {
      w.postMessage({ id, loi: err instanceof Error ? err.message : String(err) });
    }
  });
};
