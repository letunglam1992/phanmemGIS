/**
 * Ảnh hiện trường: ảnh chụp có GPS thành một lớp điểm WGS-84. Ảnh thu nhỏ nằm trong lớp (`anhChup`, theo tên ở trường "anh"),
 * đi theo tệp dự án; tệp ảnh gốc không bị đụng tới. Phụ lục Word: mỗi trang hai ảnh kèm vị trí, thời gian, ghi chú.
 */
import { hamDoi, tenHe, WGS84, type HeToaDo } from "./he-toa-do";
import { taoId, taoLop, type DoiTuong, type LopDuLieu, type ToaDo } from "./kieu";
import type { Khoi } from "./xuat/docx";
import { soToaDo } from "./xuat/so-do";

export interface AnhVao { ten: string; lon: number; lat: number; doCao?: number; thoiGian?: string; huong?: number; url: string }
export const TRUONG_ANH = "anh";
export const laLopAnhChup = (l: LopDuLieu) => !!l.anhChup;
const hai = (n: number) => String(n).padStart(2, "0");
/** ISO → "22/12/2026 09:30" theo giờ máy (EXIF ghi giờ địa phương lúc chụp). */
export const chuLuc = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : `${hai(d.getDate())}/${hai(d.getMonth() + 1)}/${d.getFullYear()} ${hai(d.getHours())}:${hai(d.getMinutes())}`; };

/** Thêm ảnh vào lớp (hoặc tạo lớp mới), đánh số tiếp, sắp theo thời gian chụp. Tên trùng được thêm số. */
export function themAnh(lop: LopDuLieu | null, ds: AnhVao[], thuTu = 0): LopDuLieu {
  const l = lop ?? { ...taoLop("Ảnh hiện trường", "anh", WGS84, [], thuTu), anhChup: {} };
  const anhChup = { ...l.anhChup }, f = l.he && l.he.loai !== "WGS84" ? hamDoi(WGS84, l.he) : (p: ToaDo) => p;
  let stt = l.doiTuong.reduce((m, d) => Math.max(m, Number(d.thuocTinh.stt) || 0), 0);
  const moi = [...ds].sort((a, b) => (a.thoiGian ?? "9").localeCompare(b.thoiGian ?? "9") || a.ten.localeCompare(b.ten, "vi", { numeric: true })).map((a): DoiTuong => {
    let ten = a.ten;
    for (let i = 2; ten in anhChup; i++) ten = a.ten.replace(/(\.[^.]*)?$/, ` (${i})$1`);
    anhChup[ten] = a.url;
    stt++;
    return {
      id: taoId(), loai: "diem", toaDo: [f([a.lon, a.lat])], nhan: `Ảnh ${stt}`,
      thuocTinh: { stt, [TRUONG_ANH]: ten, ...(a.thoiGian ? { thoi_gian: chuLuc(a.thoiGian) } : {}), ...(a.doCao !== undefined ? { do_cao_gps_m: Math.round(a.doCao * 10) / 10 } : {}), ...(a.huong !== undefined ? { huong_chup: Math.round(a.huong) } : {}), ghi_chu: "" },
    };
  });
  return { ...l, doiTuong: [...l.doiTuong, ...moi], anhChup };
}
/** Bỏ ảnh khỏi lớp (điểm và ảnh thu nhỏ). */
export function boAnh(l: LopDuLieu, id: string): LopDuLieu {
  const d = l.doiTuong.find((x) => x.id === id), anhChup = { ...l.anhChup };
  if (d) delete anhChup[String(d.thuocTinh[TRUONG_ANH])];
  return { ...l, doiTuong: l.doiTuong.filter((x) => x.id !== id), anhChup };
}

export interface AnhIn { d: DoiTuong; jpg: Uint8Array; rong: number; cao: number; xa: string }
const HUONG = ["Bắc", "Đông Bắc", "Đông", "Đông Nam", "Nam", "Tây Nam", "Tây", "Tây Bắc"];
export function khoiPhuLucAnh(ds: AnhIn[], heLop: HeToaDo, he: HeToaDo, tt: { tieuDe: string; duAn: string; donVi: string }): Khoi[] {
  const phang = he.loai !== "WGS84", f = hamDoi(heLop, he), ll = hamDoi(heLop, WGS84);
  const ra: Khoi[] = [];
  if (tt.donVi.trim()) ra.push({ loai: "doan", chu: tt.donVi.trim(), dam: true });
  ra.push({ loai: "doan", chu: tt.tieuDe.trim() || "PHỤ LỤC ẢNH HIỆN TRƯỜNG", dam: true, giua: true, co: 14 });
  if (tt.duAn.trim()) ra.push({ loai: "doan", chu: tt.duAn.trim(), giua: true, dam: true });
  ra.push({ loai: "doan", chu: `Vị trí lấy từ GPS của máy chụp, sai số thường từ vài mét đến vài chục mét. Tọa độ: ${phang ? `${tenHe(he)}, X là Bắc, Y là Đông` : "WGS-84"}.`, nghieng: true, giua: true });
  ds.forEach((a, i) => {
    if (i && i % 2 === 0) ra.push({ loai: "sang-trang" });
    const t = a.d.thuocTinh, W = 150, H = 88, k = Math.min(W / a.rong, H / a.cao), [e, n] = f(a.d.toaDo[0]!), [lon, lat] = ll(a.d.toaDo[0]!);
    const huong = typeof t.huong_chup === "number" ? `hướng chụp ${HUONG[Math.round(t.huong_chup / 45) % 8]} (${t.huong_chup}°)` : "";
    const gc = String(t.ghi_chu ?? "").trim();
    ra.push({ loai: "anh", png: a.jpg, rongMm: a.rong * k, caoMm: a.cao * k, moTa: a.d.nhan ?? "Ảnh hiện trường" });
    ra.push({ loai: "doan", chu: `${a.d.nhan ?? `Ảnh ${i + 1}`}${gc ? `. ${gc}` : ""}`, dam: true, giua: true, giuVoiSau: true });
    ra.push({ loai: "doan", chu: [phang ? `X ${soToaDo(n, 1)}, Y ${soToaDo(e, 1)}` : `Vĩ độ ${soToaDo(lat, 6)}, kinh độ ${soToaDo(lon, 6)}`, a.xa, t.thoi_gian ? `chụp ${t.thoi_gian}` : "", huong].filter(Boolean).join("; "), giua: true, co: 11 });
  });
  return ra;
}
