/** Danh sách tệp phần mềm đã xuất gần đây (tên, nơi lưu, cỡ, giờ) — chỉ lưu trên máy này. */
import { khoaRieng } from "./tai-khoan";

export interface TepDaTai {
  id: string;
  ten: string;
  /** Đường dẫn đầy đủ (bản cài); trình duyệt không cho biết đường dẫn → null. */
  noi: string | null;
  co: number;
  luc: number;
  /** Ghi nhiều tệp vào một thư mục: số tệp. */
  soTep?: number;
}
const KHOA = "bvtd-tai-xuong", TOI_DA = 40;
export const SU_KIEN_TAI = "bvtd-tai-xuong";

export function docNhatKyTai(): TepDaTai[] {
  try {
    const d = JSON.parse(globalThis.localStorage?.getItem(khoaRieng(KHOA)) ?? "[]") as TepDaTai[];
    return Array.isArray(d) ? d.filter((t) => t && typeof t.ten === "string" && typeof t.luc === "number") : [];
  } catch {
    return [];
  }
}
export function luuNhatKyTai(ds: TepDaTai[], moi = false): void {
  try {
    localStorage.setItem(khoaRieng(KHOA), JSON.stringify(ds.slice(0, TOI_DA)));
  } catch {
    // hết chỗ lưu: bỏ qua, không ảnh hưởng tệp đã xuất
  }
  window.dispatchEvent(new CustomEvent(SU_KIEN_TAI, { detail: moi }));
}
/** Tệp lưu lại đúng chỗ cũ thì đưa lên đầu, không thêm dòng trùng. */
export function gopTepMoi(ds: TepDaTai[], t: Omit<TepDaTai, "id">): TepDaTai[] {
  return [{ ...t, id: `${t.luc}-${ds.length}` }, ...ds.filter((x) => !(t.noi && x.noi === t.noi) && !(t.soTep && x.soTep && !t.noi && !x.noi && x.ten === t.ten))].slice(0, TOI_DA);
}
export const ghiNhatKyTai = (t: Omit<TepDaTai, "id" | "luc">) => {
  if (typeof window !== "undefined") luuNhatKyTai(gopTepMoi(docNhatKyTai(), { ...t, luc: Date.now() }), true);
};
export function chuCo(b: number): string {
  return b < 1024 ? `${b} B` : b < 1024 ** 2 ? `${(b / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} KB` : `${(b / 1024 ** 2).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`;
}
export function chuLuc(luc: number, gio = Date.now()): string {
  const p = Math.floor((gio - luc) / 60_000);
  return p < 1 ? "vừa xong" : p < 60 ? `${p} phút trước` : p < 24 * 60 ? `${Math.floor(p / 60)} giờ trước` : new Date(luc).toLocaleDateString("vi-VN");
}
