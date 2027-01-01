/** Mẫu người dùng tự lưu trên máy (kiểu hiển thị lớp, khung in…): danh sách {tên, giá trị} theo tài khoản. */
import { khoaRieng } from "./tai-khoan";

export interface MauLuu<T> { ten: string; gt: T }
export const KHOA_MAU = { kieu: "bvtd-mau-kieu", banIn: "bvtd-mau-ban-in", soDo: "bvtd-mau-so-do", hoSo: "bvtd-mau-ho-so", timKhu: "bvtd-mau-tim-khu" } as const;
export type LoaiMau = keyof typeof KHOA_MAU;
const TOI_DA = 60;

export function docMau<T>(loai: LoaiMau): MauLuu<T>[] {
  try {
    const x = JSON.parse(globalThis.localStorage?.getItem(khoaRieng(KHOA_MAU[loai])) ?? "[]") as MauLuu<T>[];
    return Array.isArray(x) ? x.filter((m) => m && typeof m.ten === "string" && m.gt && typeof m.gt === "object") : [];
  } catch {
    return [];
  }
}
const ghi = <T,>(loai: LoaiMau, ds: MauLuu<T>[]) => (localStorage.setItem(khoaRieng(KHOA_MAU[loai]), JSON.stringify(ds)), ds);
/** Trùng tên thì thay mẫu cũ. */
export function luuMau<T>(loai: LoaiMau, ten: string, gt: T): MauLuu<T>[] {
  const ds = docMau<T>(loai).filter((m) => m.ten !== ten);
  if (ds.length >= TOI_DA) throw new Error(`Đã có ${TOI_DA} mẫu: xóa bớt mẫu không dùng.`);
  return ghi(loai, [...ds, { ten, gt }].sort((a, b) => a.ten.localeCompare(b.ten, "vi")));
}
export const xoaMau = <T,>(loai: LoaiMau, ten: string): MauLuu<T>[] => ghi(loai, docMau<T>(loai).filter((m) => m.ten !== ten));

/* ---- dự án mở gần đây (bản cài: có đường dẫn đầy đủ) */
export interface DuAnGanDay { ten: string; noi: string; luc: string }
export const KHOA_GAN_DAY = "bvtd-du-an-gan-day";
export function docGanDay(): DuAnGanDay[] {
  try {
    const x = JSON.parse(globalThis.localStorage?.getItem(khoaRieng(KHOA_GAN_DAY)) ?? "[]") as DuAnGanDay[];
    return Array.isArray(x) ? x.filter((d) => d && typeof d.noi === "string" && typeof d.ten === "string") : [];
  } catch {
    return [];
  }
}
const ghiGanDay = (ds: DuAnGanDay[]) => (localStorage.setItem(khoaRieng(KHOA_GAN_DAY), JSON.stringify(ds)), ds);
export const themGanDay = (ten: string, noi: string): DuAnGanDay[] => ghiGanDay([{ ten, noi, luc: new Date().toISOString() }, ...docGanDay().filter((d) => d.noi !== noi)].slice(0, 8));
export const boGanDay = (noi: string): DuAnGanDay[] => ghiGanDay(docGanDay().filter((d) => d.noi !== noi));
