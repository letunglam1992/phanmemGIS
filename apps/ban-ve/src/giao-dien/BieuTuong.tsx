/**
 * Biểu tượng nét (SVG 24×24, nét 1.7, đầu tròn) — cùng phong cách bộ biểu tượng của phần mềm GPMB
 * (kho phanmemGPMB, apps/desktop/src/thanh-phan/BieuDo.tsx). Một số nét dùng lại nguyên mẫu GPMB (thư mục, lưu, hoàn tác, lớp,
 * cảnh báo, vị trí); các biểu tượng bản vẽ/bản đồ vẽ thêm theo cùng lưới.
 */
import type { ReactNode } from "react";

const P: Record<string, ReactNode> = {
  luuThanh: <><path d="M5 4h10l4 4v5" /><path d="M5 4v15a1 1 0 0 0 1 1h6" /><path d="M8 4v4h6V4" /><path d="M14.5 20.5l1-3.5 4.5-4.5 2.5 2.5-4.5 4.5z" /></>,
  dong: <><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M9 9l6 6M15 9l-6 6" /></>,
  anhAi: <><rect x="3" y="4" width="13" height="11" rx="1.5" /><path d="M6 8h7M6 11h4" /><path d="M18 13l.9 2.1L21 16l-2.1.9L18 19l-.9-2.1L15 16l2.1-.9z" /><path d="M8 19h5" /></>,
  bangToaDo: <><rect x="3.5" y="4" width="17" height="16" rx="1.5" /><path d="M3.5 9h17M3.5 14h17M9 4v16" /></>,
  caiDat: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></>,
  lichSu: <><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" /><path d="M3 4v4h4" /><path d="M12 7.5V12l3 2" /></>,
  moTep: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  banPhim: <><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6 13.5h.01M18 13.5h.01M9 14.5h6" /></>,
  cad: <><path d="M12 3v3M12 6l-6.5 15M12 6l6.5 15" /><circle cx="12" cy="6" r="1.6" /><path d="M7.2 16.5c3 1.4 6.6 1.4 9.6 0" /></>,
  quaCau: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.6 2.5 3.8 5.3 3.8 8.5s-1.2 6-3.8 8.5c-2.6-2.5-3.8-5.3-3.8-8.5s1.2-6 3.8-8.5z" /></>,
  traiDat: <><path d="M19.5 9.5A8.5 8.5 0 1 1 12 3.5" /><path d="M3.6 12h8M12 3.5c-2.4 2.4-3.6 5.3-3.6 8.5s1.2 6 3.6 8.5" /><path d="M18 2.5s-3 2.8-3 5a3 3 0 0 0 6 0c0-2.2-3-5-3-5z" /><circle cx="18" cy="7.5" r=".8" /></>,
  doiHe: <><path d="M4 8h14M14 4l4 4-4 4" /><path d="M20 16H6M10 12l-4 4 4 4" /></>,
  soSanh: <><rect x="3" y="3.5" width="11" height="11" rx="1.5" /><rect x="10" y="9.5" width="11" height="11" rx="1.5" /><path d="M10 9.5h4v5h-4z" fill="currentColor" fillOpacity=".22" stroke="none" /></>,
  canhBao: <><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17.2v.3" /></>,
  luu: <><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" /><path d="M8 3v5h7V3M8 21v-6h8v6" /></>,
  moi: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M12 11v6M9 14h6" /></>,
  hoanTac: <><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>,
  lamLai: <><path d="M15 14l5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></>,
  lop: <><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 12.5l9 5 9-5M3 16.5l9 5 9-5" /></>,
  viTri: <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></>,
  conTro: <path d="M5 3.5l13 6.2-5.6 1.6 3.6 6.4-2.6 1.5-3.6-6.4L6 17z" />,
  thuoc: <><path d="M3.5 15.5l12-12 5 5-12 12z" /><path d="M7 12l2 2M9.5 9.5l1.5 1.5M12 7l2 2M14.5 4.5l1.5 1.5" /></>,
  dienTich: <><path d="M4 18l2.5-11L15 4l5 8-6 8z" fill="currentColor" fillOpacity=".14" /><circle cx="4" cy="18" r="1.3" /><circle cx="15" cy="4" r="1.3" /><circle cx="20" cy="12" r="1.3" /></>,
  diem: <><circle cx="12" cy="12" r="3.2" fill="currentColor" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /></>,
  duong: <><path d="M3.5 18.5l5-7 5 3.5 7-10" /><circle cx="3.5" cy="18.5" r="1.3" /><circle cx="8.5" cy="11.5" r="1.3" /><circle cx="13.5" cy="15" r="1.3" /><circle cx="20.5" cy="5" r="1.3" /></>,
  suaDinh: <><path d="M4 17L9 6l11 4" /><circle cx="4" cy="17" r="1.6" /><circle cx="9" cy="6" r="1.6" fill="currentColor" /><path d="M13 13l7 3-3 1.2L15.8 20z" /></>,
  tachThua: <><path d="M4 6l15-2 1.5 14L5 20z" /><path d="M13.5 2.5L10 21.5" strokeDasharray="3 2.4" /></>,
  vung: <><path d="M12 3.5l8.5 6-3.2 10H6.7l-3.2-10z" /></>,
  khoanh: <><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><path d="M8.5 12h7M12 8.5v7" /></>,
  phongToan: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  chup: <><path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" /></>,
  traCuu: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.3-4.3" /></>,
  rung: <><path d="M12 3l5 6.5h-2.6L18 14h-3l3.5 4.5H5.5L9 14H6l3.6-4.5H7z" /><path d="M12 18.5V21" /></>,
  banDo: <><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  kiemTraHinh: <><path d="M5 4h9l5 6-4 9H6z" /><path d="M8.5 12l2.2 2.3L15 9.5" /></>,
  xuLyLop: <><circle cx="9" cy="9.5" r="5.5" /><circle cx="15" cy="14.5" r="5.5" /><path d="M9.6 15a5.5 5.5 0 0 1 4.8-6 5.5 5.5 0 0 1-4.8 6z" fill="currentColor" fillOpacity=".35" /></>,
  xuatGis: <><path d="M12 3l8 4.5-8 4.5-8-4.5z" /><path d="M4 12l8 4.5 3-1.7" /><path d="M18.5 13v7M15.8 17.3l2.7 2.7 2.7-2.7" /></>,
  batDiem: <><path d="M6 4v7a6 6 0 0 0 12 0V4h-4v7a2 2 0 0 1-4 0V4z" /><path d="M6 7.5h4M14 7.5h4" /></>,
  mayIn: <><path d="M7 9V3.5h10V9" /><rect x="3.5" y="9" width="17" height="8" rx="1.5" /><path d="M7 14h10v6.5H7z" /></>,
  baoCao: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /><path d="M9 17v-3M12 17v-6M15 17v-4" /></>,
  taiVe: <><path d="M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5" /><path d="M4.5 16.5v3a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-3" /></>,
  banhRang: <><circle cx="12" cy="12" r="3.1" /><path d="M19.4 14.6l1.3 1-1.9 3.3-1.6-.6a7.6 7.6 0 0 1-2.2 1.3l-.3 1.7h-3.8l-.3-1.7a7.6 7.6 0 0 1-2.2-1.3l-1.6.6-1.9-3.3 1.3-1a7.7 7.7 0 0 1 0-2.6l-1.3-1 1.9-3.3 1.6.6a7.6 7.6 0 0 1 2.2-1.3l.3-1.7h3.8l.3 1.7a7.6 7.6 0 0 1 2.2 1.3l1.6-.6 1.9 3.3-1.3 1a7.7 7.7 0 0 1 0 2.6z" /></>,
  huongDan: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.6a2.5 2.5 0 1 1 3.500 2.300c-.7.3-1.100.8-1.100 1.500v.4M12 16.600v.3" /></>,
  thongTin: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.6v.3" /></>,
  nguoi: <><circle cx="12" cy="8" r="3.8" /><path d="M4.8 20c.6-3.7 3.5-5.8 7.2-5.8s6.6 2.1 7.2 5.8" /></>,
  khoa: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" /></>,
  mat: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  matTat: <><path d="M4 4l16 16" /><path d="M9.8 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.6M6.4 7.6A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.500a9 9 0 0 0 4-.9" /><path d="M10 10.200a2.8 2.8 0 0 0 3.9 3.9" /></>,
  dangNhap: <><path d="M9.5 4H6a1.5 1.5 0 0 0-1.5 1.500v13A1.5 1.5 0 0 0 6 20h3.5" /><path d="M10 12h10M16 8l4 4-4 4" /></>,
  coSoDuLieu: <><ellipse cx="12" cy="6" rx="7" ry="2.8" /><path d="M5 6v12c0 1.5 3.1 2.8 7 2.800s7-1.3 7-2.800V6M5 12c0 1.5 3.1 2.8 7 2.800s7-1.3 7-2.8" /></>,
  toaNha: <><path d="M4 20.500h16M6 20.500V4.500h8v16M14 9.500h4v11" /><path d="M9 8h2M9 11.500h2M9 15h2" /></>,
  chiaKhoa: <><circle cx="8" cy="15.5" r="4" /><path d="M11 12.5l8.5-8.500M16.5 7l2.5 2.5M14 9.500l1.8 1.8" /></>,
  xuong: <path d="M6 9l6 6 6-6" />,
  lopDac: <><path d="M12 3l9.5 5-9.5 5-9.5-5z" fill="currentColor" /><path d="M2.5 12.300l9.500 5 9.500-5M2.500 16.300l9.500 5 9.500-5" /></>,
  cayDac: <path d="M12 2.500L6.500 9H9l-4.500 6H11v6h2v-6h6.500L15 9h2.500z" fill="currentColor" />,
  rungDac: <><path d="M8 4l-4.500 7H6l-3 5h4.500v4h1v-4H13l-3-5h2.500z" fill="currentColor" /><path d="M17 7l-2.500 4H16l-1.500 5h2.200v4h.8v-4H21l-2-5h1z" fill="currentColor" /></>,
  moDa: <><path d="M3 20L9.500 9l3.500 5 2.500-3L21 20z" fill="currentColor" fillOpacity=".3" /><path d="M13.500 3.500c3.200 0 5.800 1.400 7 4M17.500 5L11 11" /></>,
  luoiO: <><rect x="3.500" y="3.500" width="7" height="7" rx="1.500" fill="currentColor" /><rect x="13.500" y="3.500" width="7" height="7" rx="1.500" fill="currentColor" /><rect x="3.500" y="13.500" width="7" height="7" rx="1.500" fill="currentColor" /><rect x="13.500" y="13.500" width="7" height="7" rx="1.500" fill="currentColor" /></>,
  tienDat: <><path d="M3.5 19.5l3.5-10h10l3.5 10z" /><circle cx="12" cy="14.5" r="2.4" /><path d="M12 9.5V3.5M9.5 5.5h5" /></>,
  hoSo: <><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M7.500 11.500h9M7.500 15h6" /></>,
  len: <path d="M6 15l6-6 6 6" />,
};

export function BieuTuong({ ten, co = 20 }: { ten: keyof typeof P | string; co?: number }) {
  return (
    <svg width={co} height={co} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {P[ten]}
    </svg>
  );
}
