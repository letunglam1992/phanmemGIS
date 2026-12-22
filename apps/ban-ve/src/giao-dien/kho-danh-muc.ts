/** Danh mục dự án lưu trong máy (IndexedDB, riêng từng tài khoản). */
import type { DuAnDanhMuc } from "../loi/danh-muc";
import { khoaRieng } from "../loi/tai-khoan";

export const CSDL_DANH_MUC = "ban-ve-danh-muc";
export const SU_KIEN_DANH_MUC = "bvtd-doi-danh-muc";
const KHO = "du-an";
/** `ten`: tên cơ sở dữ liệu khi khôi phục cho tài khoản khác. */
function lam<T>(che: IDBTransactionMode, f: (k: IDBObjectStore) => IDBRequest<T> | void, ten = khoaRieng(CSDL_DANH_MUC)): Promise<T | undefined> {
  return new Promise((ok, loi) => {
    const r = indexedDB.open(ten, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(KHO, { keyPath: "id" });
    r.onerror = () => loi(r.error);
    r.onsuccess = () => {
      const db = r.result, tx = db.transaction(KHO, che), q = f(tx.objectStore(KHO));
      tx.oncomplete = () => (db.close(), ok(q ? q.result : undefined));
      tx.onerror = tx.onabort = () => (db.close(), loi(tx.error ?? new Error("Không ghi được danh mục dự án (có thể hết dung lượng ổ đĩa).")));
    };
  });
}
export const docDanhMuc = async (): Promise<DuAnDanhMuc[]> => ((await lam<DuAnDanhMuc[]>("readonly", (k) => k.getAll() as IDBRequest<DuAnDanhMuc[]>)) ?? []).sort((a, b) => a.taoLuc.localeCompare(b.taoLuc) || a.ten.localeCompare(b.ten, "vi"));
const doi = <T>(p: Promise<T>) => p.then((x) => (window.dispatchEvent(new Event(SU_KIEN_DANH_MUC)), x));
export const ghiDanhMuc = (ds: DuAnDanhMuc[], ten?: string) => doi(lam("readwrite", (k) => ds.forEach((d) => k.put(d)), ten));
export const xoaDanhMuc = (ids: string[]) => doi(lam("readwrite", (k) => ids.forEach((i) => k.delete(i))));
