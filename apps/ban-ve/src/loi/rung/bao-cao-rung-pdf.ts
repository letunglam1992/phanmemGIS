/** Báo cáo bản đồ rừng ra PDF A4 ngang: trang bản đồ, rồi các bảng lấy nguyên từ sổ số liệu của bản Excel (cùng một nguồn số). */
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { lapSoBaoCaoRung, type DoiChieuHinhHoc, type ThongTinBaoCaoRung } from "./bao-cao-rung";
import type { CauHinhRung, KetQuaRung } from "./phan-tich";

export interface BanDoPdf { tieuDe: string; png: Uint8Array; /** cao / rộng của ảnh */ tyLeCao: number; chuGiai: { ten: string; mau: string }[] }
/** Danh sách dài (bản ghi cần kiểm tra) chỉ in chừng này dòng mỗi bảng; bản Excel có đủ. */
export const DONG_TOI_DA = 300;
const W = 841.89, H = 595.28, L = 36, DUOI = 40;

export async function xuatBaoCaoRungPdf(kq: KetQuaRung, ch: CauHinhRung, tt: ThongTinBaoCaoRung, hh: DoiChieuHinhHoc | null, banDo: BanDoPdf[], phong: { thuong: Uint8Array; dam: Uint8Array }): Promise<Uint8Array> {
  const so = lapSoBaoCaoRung(kq, ch, tt, hh), pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const f = await pdf.embedFont(phong.thuong, { subset: true }), fb = await pdf.embedFont(phong.dam, { subset: true });
  pdf.setTitle(`Báo cáo bản đồ rừng ${tt.tenTep}`);
  pdf.setCreator("GIS Sơn La");
  const den = rgb(0, 0, 0), vien = rgb(0.45, 0.45, 0.45);
  let page: PDFPage = pdf.addPage([W, H]), y = H - 44;
  const viet = (s: string, x: number, yy: number, co: number, font: PDFFont = f) => page.drawText(s, { x, y: yy, size: co, font, color: den });
  /** Ngắt dòng; từ dài hơn ô (mã, tên tệp) thì cắt giữa từ. */
  const ngat = (s: string, font: PDFFont, co: number, rong: number): string[] => {
    const ra: string[] = [];
    let cur = "";
    for (let t of s.replace(/\s+/g, " ").trim().split(" ")) {
      if (font.widthOfTextAtSize(cur ? `${cur} ${t}` : t, co) <= rong) { cur = cur ? `${cur} ${t}` : t; continue; }
      if (cur) ra.push(cur);
      while (font.widthOfTextAtSize(t, co) > rong && t.length > 1) {
        let n = t.length - 1;
        while (n > 1 && font.widthOfTextAtSize(t.slice(0, n), co) > rong) n--;
        ra.push(t.slice(0, n));
        t = t.slice(n);
      }
      cur = t;
    }
    return ra.push(cur), ra;
  };
  const doan = (s: string, co: number, font: PDFFont = f) => {
    for (const d of ngat(s, font, co, W - L * 2)) viet(d, L, y, co, font), (y -= co * 1.3);
  };
  const trangMoi = () => ((page = pdf.addPage([W, H])), (y = H - 44));

  // ----- bản đồ
  for (const [i, b] of banDo.entries()) {
    if (i) trangMoi();
    viet(b.tieuDe, (W - fb.widthOfTextAtSize(b.tieuDe, 14)) / 2, y, 14, fb);
    y -= 16;
    const phu = `${tt.tenTep}, lập ngày ${tt.ngay}. Hệ tọa độ: ${tt.heXacNhan}.`;
    for (const d of ngat(phu, f, 9, W - L * 2)) viet(d, (W - f.widthOfTextAtSize(d, 9)) / 2, y, 9), (y -= 12);
    const caoCho = y - DUOI - 24, rong = Math.min(W - L * 2, caoCho / b.tyLeCao), cao = rong * b.tyLeCao;
    page.drawImage(await pdf.embedPng(b.png), { x: (W - rong) / 2, y: y - cao, width: rong, height: cao });
    y -= cao + 18;
    const muc = b.chuGiai.map((m) => ({ ...m, w: 26 + f.widthOfTextAtSize(m.ten, 10) + 18 }));
    let x = (W - muc.reduce((s, m) => s + m.w, 0)) / 2;
    for (const m of muc) {
      const [r, g, bl] = [1, 3, 5].map((k) => 1 - (1 - parseInt(m.mau.slice(k, k + 2), 16) / 255) * 0.85) as [number, number, number];
      page.drawRectangle({ x, y: y - 1, width: 20, height: 10, color: rgb(r, g, bl), borderColor: den, borderWidth: 0.5 });
      viet(m.ten, x + 26, y, 10);
      x += m.w;
    }
  }

  // ----- bảng
  let dau = !banDo.length;
  for (const ws of so.worksheets) {
    const hang = ws.getRow(4), cot = (hang.values as unknown[]).slice(1).map(String), n = cot.length, CO = 9, DC = 11.5;
    const dong: { o: unknown[]; ghi: boolean }[] = [];
    let tong = 0;
    for (let r = 5; r <= ws.rowCount; r++) {
      const o = Array.from({ length: n }, (_, j) => ws.getCell(r, j + 1).value), ghi = !ws.getCell(r, 1).border;
      if (o.every((v) => v === null || v === undefined || v === "")) continue;
      if (!ghi) tong++;
      if (ghi || tong <= DONG_TOI_DA) dong.push({ o, ghi });
    }
    if (!tong) continue;
    const rongGoc = cot.map((_, j) => ws.getColumn(j + 1).width ?? 14), ty = (W - L * 2) / rongGoc.reduce((a, b) => a + b, 0), rong = rongGoc.map((r) => r * ty);
    const chu = (v: unknown): string => (v === null || v === undefined ? "" : typeof v === "number" ? v.toLocaleString("vi-VN", Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(v));
    const ve = (o: unknown[], dam: boolean) => {
      const font = dam ? fb : f, ds = o.map((v, j) => ngat(chu(v), font, CO, rong[j]! - 8)), cao = Math.max(...ds.map((d) => d.length)) * DC + 5;
      if (y - cao < DUOI) return false;
      let x = L;
      ds.forEach((d, j) => {
        page.drawRectangle({ x, y: y - cao, width: rong[j]!, height: cao, borderColor: vien, borderWidth: 0.5, ...(dam ? { color: rgb(0.89, 0.94, 0.89) } : {}) });
        d.forEach((s, k) => {
          const w = font.widthOfTextAtSize(s, CO);
          viet(s, dam ? x + (rong[j]! - w) / 2 : typeof o[j] === "number" ? x + rong[j]! - 4 - w : x + 4, y - 11 - k * DC, CO, font);
        });
        x += rong[j]!;
      });
      y -= cao;
      return true;
    };
    // bảng ngắn nối tiếp cùng trang nếu còn quá nửa trang
    if (!dau && y > H / 2 + 20 && pdf.getPageCount() > banDo.length) y -= 22;
    else if (!dau) trangMoi();
    dau = false;
    doan(String(ws.getCell("A1").value), 12, fb);
    if (ws.getCell("A3").value) doan(String(ws.getCell("A3").value), 9);
    y -= 2;
    ve(cot, true);
    for (const d of dong) {
      if (d.ghi) { y -= 14; if (y < DUOI + 12) trangMoi(); doan(chu(d.o[0]), 9); continue; }
      if (!ve(d.o, false)) trangMoi(), ve(cot, true), ve(d.o, false);
    }
    if (tong > DONG_TOI_DA) {
      y -= 14;
      if (y < DUOI + 12) trangMoi();
      doan(`In ${DONG_TOI_DA} trong ${tong.toLocaleString("vi-VN")} dòng; bản Excel có đủ.`, 9);
    }
  }
  const ghiChu = "Báo cáo thống kê theo thuộc tính và hình học của dữ liệu bản đồ, không kết luận vi phạm pháp luật.", trang = pdf.getPages();
  trang.forEach((p, i) => {
    p.drawText(ghiChu, { x: L, y: 20, size: 8, font: f, color: den });
    const s = `Trang ${i + 1}/${trang.length}`;
    p.drawText(s, { x: W - L - f.widthOfTextAtSize(s, 8), y: 20, size: 8, font: f, color: den });
  });
  return pdf.save();
}
