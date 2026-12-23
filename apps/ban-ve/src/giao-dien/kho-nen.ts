/**
 * Gói nền ngoại tuyến đã nạp trong máy (IndexedDB "gis-nen"). Khóa ô: "<ngày lập>|<loại>/<z>/<x>/<y>", "dang-dung" → phần đầu gói.
 * Ghi đủ mọi ô rồi mới chuyển sang gói mới; nạp dở thì gói cũ vẫn dùng được.
 */
import { chiaDoan, docDauGoiNen, khoaO, type DauGoiNen, type LoaiO } from "../loi/nen/goi-nen";
import type { NguonDoan } from "../loi/zip-doan";

export type TtNen = Omit<DauGoiNen, "o"> & { soO: number; co: number };
export const SU_KIEN_NEN = "gis-doi-nen";
const KHO = "o", DANG = "dang-dung";
let moSan: Promise<IDBDatabase> | null = null;
const mo = () =>
  (moSan ??= new Promise<IDBDatabase>((ok, loi) => {
    const r = indexedDB.open("gis-nen", 1);
    r.onupgradeneeded = () => r.result.createObjectStore(KHO);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => loi(r.error);
  }).catch((e) => ((moSan = null), Promise.reject(e))));
async function gd<T>(che: IDBTransactionMode, f: (k: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await mo();
  return new Promise((ok, loi) => {
    const tx = db.transaction(KHO, che), r = f(tx.objectStore(KHO));
    tx.oncomplete = () => ok(r ? r.result : undefined);
    tx.onerror = tx.onabort = () => loi(tx.error ?? new Error("Không ghi được ảnh nền (có thể hết dung lượng ổ đĩa)."));
  });
}
const xoaTheo = (tien: string) => gd("readwrite", (k) => void k.delete(IDBKeyRange.bound(`${tien}|`, `${tien}|\uffff`)));

let nho: Promise<TtNen | null> | null = null;
export const docTtNen = (): Promise<TtNen | null> => (nho ??= gd<TtNen>("readonly", (k) => k.get(DANG) as IDBRequest<TtNen>).then((x) => x ?? null).catch(() => ((nho = null), null)));
const doi = () => ((nho = null), void window.dispatchEvent(new Event(SU_KIEN_NEN)));

export async function napGoiNen(n: NguonDoan, tienDo?: (xong: number, tong: number) => void): Promise<TtNen> {
  const { dau, tu } = await docDauGoiNen(n), { o, ...tt } = dau, cu = await docTtNen();
  // khóa riêng cho từng lần nạp: nạp lại đúng gói đang dùng cũng không đụng tới gói đó
  const tien = `${dau.ngayTao}#${Date.now()}`;
  let xong = 0;
  try {
    for (const nhom of chiaDoan(o)) {
      const goc = nhom[0]![4], cuoi = nhom[nhom.length - 1]!, b = await n.doc(tu + goc, cuoi[4] + cuoi[5] - goc);
      if (b.length < cuoi[4] + cuoi[5] - goc) throw new Error("Tệp ảnh nền bị thiếu dữ liệu, cần tải lại.");
      await gd("readwrite", (k) => { for (const [l, z, x, y, v, d] of nhom) k.put(b.slice(v - goc, v - goc + d), `${tien}|${khoaO(l, z, x, y)}`); });
      tienDo?.((xong += nhom.length), o.length);
    }
  } catch (e) {
    await xoaTheo(tien).catch(() => {});
    throw e;
  }
  const moi = { ...tt, soO: o.length, co: n.co, tien };
  await gd("readwrite", (k) => void k.put(moi, DANG));
  doi();
  if (cu) await xoaTheo((cu as TtNen & { tien: string }).tien).catch(() => {});
  return moi;
}
export async function xoaNen(): Promise<void> {
  const t = (await docTtNen()) as (TtNen & { tien: string }) | null;
  await gd("readwrite", (k) => void k.delete(DANG));
  doi();
  if (t) await xoaTheo(t.tien);
}
/** Byte của một ô trong gói; null: chưa có gói, hoặc ô ngoài phạm vi. */
export async function docONen(l: LoaiO, z: number, x: number, y: number): Promise<Uint8Array | null> {
  const t = (await docTtNen()) as (TtNen & { tien: string }) | null;
  if (!t) return null;
  return (await gd<Uint8Array>("readonly", (k) => k.get(`${t.tien}|${khoaO(l, z, x, y)}`) as IDBRequest<Uint8Array>).catch(() => undefined)) ?? null;
}
