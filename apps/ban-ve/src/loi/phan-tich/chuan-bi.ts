/**
 * Chuẩn bị dữ liệu cho phân tích chồng lấn: đưa mọi lớp về một hệ phẳng chung (mét).
 * Nguyên tắc: không đoán hệ tọa độ. Lớp chưa khai báo hệ → dừng và báo; hệ đích là hệ địa lý (độ) → dừng và báo.
 * Đổi hệ tạo BẢN SAO tọa độ; dữ liệu gốc của lớp không đổi.
 */
import { chuoiProj, hamDoi, laHeDiaLy, tenHe, type HeToaDo } from "../he-toa-do";
import type { DoiTuong, LopDuLieu } from "../kieu";
import type { LopPhanTich } from "./chong-lan";

export class LoiChuanBi extends Error {}

export function chonHePhanTich(dsLop: LopDuLieu[], heDuAn: HeToaDo | null): HeToaDo {
  const thieu = dsLop.filter((l) => !l.he);
  if (thieu.length) throw new LoiChuanBi(`Chưa khai báo hệ tọa độ cho lớp: ${thieu.map((l) => `"${l.ten}"`).join(", ")}. Khai báo hệ tọa độ (nút "Hệ tọa độ" của lớp) trước khi phân tích.`);
  if (heDuAn) {
    if (laHeDiaLy(heDuAn)) throw new LoiChuanBi(`Hệ làm việc của dự án (${tenHe(heDuAn)}) là hệ địa lý (độ) — chọn hệ phẳng (VN-2000 hoặc UTM) để tính diện tích, khoảng cách bằng mét.`);
    return heDuAn;
  }
  const cacHe = new Set(dsLop.map((l) => chuoiProj(l.he!)));
  if (cacHe.size === 1 && !laHeDiaLy(dsLop[0]!.he!)) return dsLop[0]!.he!;
  throw new LoiChuanBi("Các lớp khác hệ tọa độ (hoặc là hệ địa lý): chọn \"Hệ làm việc của dự án\" là hệ phẳng VN-2000/UTM để đưa các lớp về chung một hệ trước khi phân tích.");
}

export function doiHeDoiTuong(ds: DoiTuong[], tu: HeToaDo, den: HeToaDo): DoiTuong[] {
  const f = hamDoi(tu, den);
  return ds.map((d) => ({ ...d, toaDo: d.toaDo.map(f), ...(d.lo ? { lo: d.lo.map((v) => v.map(f)) } : {}) }));
}

export function chuanBiPhanTich(dsLop: LopDuLieu[], heDuAn: HeToaDo | null): { he: HeToaDo; lop: LopPhanTich[] } {
  const he = chonHePhanTich(dsLop, heDuAn);
  return {
    he,
    lop: dsLop.map((l) => ({ id: l.id, ten: l.ten, tenTep: l.tenTep, doiTuong: doiHeDoiTuong(l.doiTuong.filter((d) => d.loai !== "chu"), l.he!, he) })),
  };
}
