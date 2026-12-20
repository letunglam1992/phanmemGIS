/**
 * Lưu gói dữ liệu rừng theo xã trong máy (IndexedDB "ban-ve-rung"): nạp một lần, lần sau mở phần mềm đã có sẵn.
 * Khóa: "chi-muc" → ChiMucGoiRung; "xa:<ma>" → khối đã nén của xã (giải mã khi bật xã).
 */
import { giaiMaXa, moGoi, type ChiMucGoiRung, type LoRung } from "../loi/rung/goi-du-lieu";

const CSDL = "ban-ve-rung";
const KHO = "goi";

function moCsdl(): Promise<IDBDatabase> {
  return new Promise((ok, loi) => {
    const r = indexedDB.open(CSDL, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(KHO);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => loi(r.error);
  });
}

function giaoDich<T>(che: IDBTransactionMode, f: (k: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return moCsdl().then(
    (db) =>
      new Promise<T | undefined>((ok, loi) => {
        const tx = db.transaction(KHO, che);
        const r = f(tx.objectStore(KHO));
        tx.oncomplete = () => (db.close(), ok(r ? r.result : undefined));
        tx.onerror = () => (db.close(), loi(tx.error));
        tx.onabort = () => (db.close(), loi(tx.error ?? new Error("Ghi dữ liệu rừng bị hủy (có thể hết dung lượng ổ đĩa).")));
      }),
  );
}

export const docChiMucRung = () => giaoDich<ChiMucGoiRung>("readonly", (k) => k.get("chi-muc") as IDBRequest<ChiMucGoiRung>);

/** Nạp tệp .gpmbrung: kiểm gói, xóa dữ liệu cũ, ghi chỉ mục + khối từng xã. */
export async function napGoiRung(u8: Uint8Array): Promise<ChiMucGoiRung> {
  const { chiMuc, khoi } = moGoi(u8);
  await giaoDich("readwrite", (k) => {
    k.clear();
    for (const [ma, b] of Object.entries(khoi)) k.put(b.slice(), `xa:${ma}`);
    k.put(chiMuc, "chi-muc");
  });
  return chiMuc;
}

export async function docXaRung(ma: string): Promise<LoRung[]> {
  const b = await giaoDich<Uint8Array>("readonly", (k) => k.get(`xa:${ma}`) as IDBRequest<Uint8Array>);
  if (!b) throw new Error(`Không có dữ liệu xã mã ${ma} trong máy — nạp lại gói dữ liệu rừng.`);
  return giaiMaXa(b);
}

export const xoaDuLieuRung = () => giaoDich("readwrite", (k) => void k.clear());
