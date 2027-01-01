/** Luồng vẽ lớp nặng của dự án: giữ hình đã chiếu, vẽ phần lớp nằm trong khung nhìn. */
import type { HeToaDo } from "../loi/he-toa-do";
import type { KhoHinh } from "../loi/hinh-gon";
import { chieuKho, taoLopNang, veLopNang, type KhoVe, type KieuVe, type LopNang } from "./ve-nang";

export type ViecNang =
  | { viec: "kho"; id: number; k: KhoHinh; he: HeToaDo }
  /** kho lớn gửi từng phần: mở chỗ, chép từng đoạn, rồi chiếu */
  | { viec: "khoMo"; id: number; kieu: "i32" | "f64"; so: number }
  | { viec: "khoPhan"; id: number; p: number; q: KhoHinh["so"] }
  | { viec: "khoXong"; id: number; k: Omit<KhoHinh, "so">; he: HeToaDo }
  | { viec: "boKho"; id: number }
  | { viec: "lop"; id: number; kho: number[]; h: Uint16Array; v0: Uint32Array; v1: Uint32Array; loai: Uint8Array }
  | { viec: "boLop"; id: number }
  | { viec: "ve"; so: number; lop: number; kieu: KieuVe; khung: number[]; res: number; pr: number };
/** Ảnh phần lớp trong khung; `khung` là khung của chính ảnh đó. */
export interface AnhNang { anh: ImageBitmap; khung: [number, number, number, number] }

const dangNhan = new Map<number, KhoHinh["so"]>(), kho = new Map<number, KhoVe>(), lop = new Map<number, LopNang>();
function ve(v: Extract<ViecNang, { viec: "ve" }>): AnhNang | null {
  const l = lop.get(v.lop)!, r = v.res / v.pr, le = (Math.max(v.kieu.netDay, v.kieu.coKyHieu) + 2) * v.res, K = l.khungLop, k = v.khung;
  // cắt theo khung lớp, bám đúng lưới điểm ảnh của khung nhìn
  const x0 = Math.max(0, Math.floor((K[0] - le - k[0]!) / r)), x1 = Math.min(Math.round((k[2]! - k[0]!) / r), Math.ceil((K[2] + le - k[0]!) / r));
  const y0 = Math.max(0, Math.floor((k[3]! - K[3] - le) / r)), y1 = Math.min(Math.round((k[3]! - k[1]!) / r), Math.ceil((k[3]! - K[1] + le) / r));
  if (!(x1 > x0 && y1 > y0)) return null;
  const cv = new OffscreenCanvas(x1 - x0, y1 - y0), khung: AnhNang["khung"] = [k[0]! + x0 * r, k[3]! - y1 * r, k[0]! + x1 * r, k[3]! - y0 * r];
  veLopNang(cv.getContext("2d")!, l, v.kieu, khung, v.res, v.pr);
  return { anh: cv.transferToImageBitmap(), khung };
}
self.onmessage = (e: MessageEvent<ViecNang>) => {
  const v = e.data, w = self as unknown as Worker;
  try {
    if (v.viec === "kho") kho.set(v.id, chieuKho(v.k, v.he));
    else if (v.viec === "khoMo") dangNhan.set(v.id, v.kieu === "i32" ? new Int32Array(v.so) : new Float64Array(v.so));
    else if (v.viec === "khoPhan") dangNhan.get(v.id)!.set(v.q, v.p);
    else if (v.viec === "khoXong") {
      const so = dangNhan.get(v.id)!;
      dangNhan.delete(v.id);
      kho.set(v.id, chieuKho({ ...v.k, so }, v.he));
    } else if (v.viec === "boKho") kho.delete(v.id);
    else if (v.viec === "lop") lop.set(v.id, taoLopNang(v.kho.map((i) => kho.get(i)!), v.h, v.v0, v.v1, v.loai));
    else if (v.viec === "boLop") lop.delete(v.id);
    else {
      const kq = ve(v);
      w.postMessage({ so: v.so, kq }, kq ? [kq.anh] : []);
    }
  } catch (err) {
    w.postMessage({ so: "so" in v ? v.so : 0, loi: err instanceof Error ? err.message : String(err) });
  }
};
