/**
 * Tệp báo lỗi: phiên bản, máy, lỗi chương trình, cảnh báo gần đây. Che tên lớp, tên tệp, đường dẫn, tọa độ, số điện thoại, thư điện tử;
 * người dùng xem, sửa lại toàn bộ rồi tự lưu và tự gửi. Phần mềm không gửi gì đi.
 */
import { zipSync, strToU8 } from "fflate";
import type { DongNhatKy } from "./du-an";

export interface LoiChuongTrinh { luc: string; phienBan: string; noiDung: string }
const KHOA = "bvtd-loi-chuong-trinh", TOI_DA = 30;
export function docLoi(): LoiChuongTrinh[] {
  try {
    const d = JSON.parse(globalThis.localStorage?.getItem(KHOA) ?? "[]") as LoiChuongTrinh[];
    return Array.isArray(d) ? d.filter((x) => typeof x?.noiDung === "string") : [];
  } catch {
    return [];
  }
}
export function ghiLoi(e: unknown, phienBan: string): void {
  const s = e instanceof Error ? `${e.name}: ${e.message}\n${(e.stack ?? "").split("\n").filter((d) => /^\s*at /.test(d)).slice(0, 8).join("\n")}` : String(e);
  const noiDung = cheThongTin(s).slice(0, 2000), cu = docLoi();
  if (cu[0]?.noiDung === noiDung) return; // lỗi lặp lại liên tục chỉ ghi một lần
  try {
    localStorage.setItem(KHOA, JSON.stringify([{ luc: new Date().toISOString(), phienBan, noiDung }, ...cu].slice(0, TOI_DA)));
  } catch {
    /* hết chỗ lưu */
  }
}
export const xoaLoi = () => localStorage.removeItem(KHOA);

/** Che phần có thể là dữ liệu hồ sơ. Che thừa còn hơn sót: người dùng vẫn viết thêm được ở ô mô tả. */
export function cheThongTin(s: string): string {
  return s
    .replace(/(?:https?|tauri|ipc|file|blob):\/\/\S*?\/(assets\/)?([\w.-]+\.js)/g, "$2") // tệp mã của phần mềm
    .replace(/https?:\/\/([\w.-]+)[^\s)"”]*/g, "$1")
    .replace(/[A-Za-z]:\\[^\n"”:*?<>|]*|\\\\[^\n"”:*?<>|]+/g, "(đường dẫn)")
    .replace(/"[^"\n]*"|“[^”\n]*”|«[^»\n]*»/g, "(tên)")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "(thư điện tử)")
    .replace(/[^\s:;,()]+\.(dgn|dxf|dwg|km[lz]|gpx|tab|mif|shp|gpkg|geojson|xlsx?|xlsm|csv|txt|png|jpe?g|tiff?|bvtd|docx|pdf|zip|gisluu|gpmbrung)\b/gi, "(tệp .$1)")
    .replace(/\d[\d.,]{6,}\d|\d{6,}/g, "(số)");
}
export interface MayBao { phienBan: string; ngayDung: string; heThong: string; manHinh: string; trangThai: string[] }
export function noiDungBaoLoi(m: MayBao, nhatKy: DongNhatKy[], loi: LoiChuongTrinh[], luc: Date, /** nhật ký máy của bản cài, đã không có tên, tọa độ */ may = ""): string {
  const g = (t: string) => new Date(t).toLocaleString("vi-VN"), nk = nhatKy.filter((n) => n.muc !== "thong-tin").slice(0, 40);
  return [
    `Phần mềm: GIS Sơn La ${m.phienBan} (dựng ngày ${m.ngayDung})`, `Lập lúc: ${luc.toLocaleString("vi-VN")}`, `Máy: ${m.heThong}`, `Màn hình: ${m.manHinh}`, ...m.trangThai,
    "", `LỖI CHƯƠNG TRÌNH (${loi.length})`, ...(loi.length ? loi.map((l) => `- ${g(l.luc)}, bản ${l.phienBan}: ${l.noiDung}`) : ["Không có"]),
    "", `CẢNH BÁO, LỖI TRONG PHIÊN NÀY (${nk.length})`, ...(nk.length ? nk.map((n) => `- ${g(n.thoiGian)}, ${n.muc === "loi" ? "lỗi" : "cảnh báo"}: ${cheThongTin(n.noiDung)}`) : ["Không có"]),
    ...(may ? ["", "NHẬT KÝ MÁY (các dòng cuối)", ...may.split("\n")] : []),
  ].join("\r\n");
}
export function dongGoiBaoLoi(moTa: string, noiDung: string, anh: { duoi: string; u8: Uint8Array }[]): Uint8Array {
  const chu = `MÔ TẢ CỦA NGƯỜI DÙNG\r\n${moTa.trim() || "(chưa ghi)"}\r\n\r\n${noiDung}\r\n`;
  return zipSync({ "bao-loi.txt": strToU8("\ufeff" + chu), ...Object.fromEntries(anh.map((a, i) => [`anh-${i + 1}.${a.duoi}`, a.u8])) }, { level: 6 });
}
