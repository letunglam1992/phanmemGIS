/**
 * Lưu gói dữ liệu rừng theo xã trong máy (IndexedDB "ban-ve-rung"): nạp một lần, lần sau mở phần mềm đã có sẵn.
 * Khóa: "chi-muc:<chủ đề>" → ChiMucGoiRung; "<chủ đề>:xa:<ma>" → khối đã nén của xã (giải mã khi bật xã).
 */
import { chuDeCua, giaiMaXa, moGoi, type ChiMucGoiRung, type LoRung, type XaTrongGoi } from "../loi/rung/goi-du-lieu";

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

/**
 * Nhiều gói cùng lúc, mỗi chủ đề một bộ khóa: "chi-muc:<chủ đề>", "<chủ đề>:xa:<mã>".
 * Bản trước chỉ có một gói ("chi-muc", "xa:<mã>") → tự chuyển sang khóa mới khi đọc lần đầu.
 */
async function chuyenKhoaCu(): Promise<void> {
  const cu = await giaoDich<ChiMucGoiRung>("readonly", (k) => k.get("chi-muc") as IDBRequest<ChiMucGoiRung>);
  if (!cu) return;
  const cd = chuDeCua(cu);
  const khoi: Record<string, Uint8Array> = {};
  for (const x of cu.xa) {
    const b = await giaoDich<Uint8Array>("readonly", (k) => k.get(`xa:${x.ma}`) as IDBRequest<Uint8Array>);
    if (b) khoi[x.ma] = b;
  }
  await giaoDich("readwrite", (k) => {
    for (const [ma, b] of Object.entries(khoi)) {
      k.put(b, `${cd}:xa:${ma}`);
      k.delete(`xa:${ma}`);
    }
    k.put(cu, `chi-muc:${cd}`);
    k.delete("chi-muc");
  });
}

/** Mọi gói đã nạp (theo thứ tự chủ đề). */
export async function docCacGoiRung(): Promise<ChiMucGoiRung[]> {
  await chuyenKhoaCu();
  const ds = await giaoDich<ChiMucGoiRung[]>("readonly", (k) => k.getAll(IDBKeyRange.bound("chi-muc:", "chi-muc:\uffff")) as IDBRequest<ChiMucGoiRung[]>);
  return ds ?? [];
}

/** Nạp tệp .gpmbrung: kiểm gói, xóa gói cũ CÙNG chủ đề (gói chủ đề khác giữ nguyên), ghi chỉ mục + khối từng xã. */
export async function napGoiRung(u8: Uint8Array): Promise<ChiMucGoiRung> {
  const g = moGoi(u8);
  await ghiGoiDaMo(g);
  return g.chiMuc;
}
/** Ghi gói đã mở, kiểm xong (tách riêng để quét số liệu cũ trước khi gói cũ bị thay). */
export async function ghiGoiDaMo({ chiMuc, khoi }: ReturnType<typeof moGoi>): Promise<void> {
  const cd = chuDeCua(chiMuc);
  await xoaGoiRung(cd);
  await giaoDich("readwrite", (k) => {
    for (const [ma, b] of Object.entries(khoi)) k.put(b.slice(), `${cd}:xa:${ma}`);
    k.put(chiMuc, `chi-muc:${cd}`);
  });
}

export const SU_KIEN_GOI = "bvtd-doi-goi";
/**
 * Nạp gói mà không giữ cả gói trong bộ nhớ: ghi từng xã vào khóa tạm, đủ hết mới thay gói cũ trong MỘT giao dịch.
 * Đọc nguồn lỗi giữa chừng (mất mạng Drive…) thì gói cũ còn nguyên.
 */
export async function ghiGoiTheoXa(chiMuc: ChiMucGoiRung, layKhoi: (x: XaTrongGoi) => Promise<Uint8Array>, tienDo?: (xong: number, tong: number) => void): Promise<void> {
  const cd = chuDeCua(chiMuc), tam = `tam:${cd}:`, donTam = () => giaoDich("readwrite", (k) => void k.delete(IDBKeyRange.bound(tam, `${tam}\uffff`)));
  await donTam();
  try {
    for (const [i, x] of chiMuc.xa.entries()) {
      const b = await layKhoi(x);
      await giaoDich("readwrite", (k) => void k.put(b.slice(), tam + x.ma));
      tienDo?.(i + 1, chiMuc.xa.length);
    }
    await giaoDich("readwrite", (k) => {
      k.delete(IDBKeyRange.bound(`${cd}:xa:`, `${cd}:xa:\uffff`));
      k.delete(IDBKeyRange.bound(`anh:${cd}:`, `anh:${cd}:\uffff`));
      for (const x of chiMuc.xa) {
        const r = k.get(tam + x.ma);
        r.onsuccess = () => (k.put(r.result, `${cd}:xa:${x.ma}`), k.delete(tam + x.ma));
      }
      k.put(chiMuc, `chi-muc:${cd}`);
    });
  } catch (e) {
    await donTam().catch(() => {});
    throw e;
  }
  window.dispatchEvent(new Event(SU_KIEN_GOI));
}

export async function docKhoiXa(chuDe: string, ma: string): Promise<Uint8Array> {
  const b = await giaoDich<Uint8Array>("readonly", (k) => k.get(`${chuDe}:xa:${ma}`) as IDBRequest<Uint8Array>);
  if (!b) throw new Error(`Không có dữ liệu xã mã ${ma} (${chuDe}) trong máy — nạp lại gói.`);
  return b;
}
export const docXaRung = async (chuDe: string, ma: string): Promise<LoRung[]> => giaiMaXa(await docKhoiXa(chuDe, ma));

/** Ảnh thu nhỏ của từng xã (chế độ "Toàn bộ 75 xã"), vẽ một lần rồi giữ lại; xóa cùng gói. `tep` null: xã không có gì để vẽ. */
/** Ảnh thu nhỏ từng xã và các kết quả tính sẵn theo xã; xóa cùng gói. */
export interface AnhXaLuu { tep: Blob | null; x: number; y: number; /** kết quả tính sẵn (loại có trong xã, diện tích theo loại) */ kq?: unknown }
export const docAnhXa = (chuDe: string, khoa: string) => giaoDich<AnhXaLuu>("readonly", (k) => k.get(`anh:${chuDe}:${khoa}`) as IDBRequest<AnhXaLuu>);
export const ghiAnhXa = (chuDe: string, khoa: string, a: AnhXaLuu) => giaoDich("readwrite", (k) => void k.put(a, `anh:${chuDe}:${khoa}`));

/** Xóa một gói (theo chủ đề) khỏi máy. */
export const xoaGoiRung = (chuDe: string) =>
  giaoDich("readwrite", (k) => {
    k.delete(`chi-muc:${chuDe}`);
    k.delete(IDBKeyRange.bound(`${chuDe}:xa:`, `${chuDe}:xa:\uffff`));
    k.delete(IDBKeyRange.bound(`anh:${chuDe}:`, `anh:${chuDe}:\uffff`));
  });
