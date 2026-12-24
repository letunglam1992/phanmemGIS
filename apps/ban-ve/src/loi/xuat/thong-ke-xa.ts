/** Bảng diện tích theo loại × xã của bản đồ 75 xã ra Excel: mỗi lớp một trang, dòng cộng và cột tổng là công thức. */
import ExcelJS from "exceljs";
import { tenTrangExcel } from "./chung";

export interface BangThongKe {
  ten: string;
  nguon: string;
  cachTinh: string;
  loai: { khoa: string; nhan: string; mau: string; tong: number }[];
  /** m²; `xa`: diện tích xã theo ranh 75 xã */
  dong: { ma: string; ten: string; theo: Record<string, number>; so: number; xa: number; doi: number }[];
  /** Tên cột đối chiếu `doi` đứng cạnh cột Cộng: đã trừ phần chồng, hoặc phần nằm trong ranh xã. */
  cotDoi: string;
  ghiChu: string[];
}
const VIEN: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };

export async function xuatThongKeXa(ds: BangThongKe[], luc: Date): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook(), daDung = new Set<string>();
  wb.creator = "GIS Sơn La";
  for (const b of ds) {
    const ws = wb.addWorksheet(tenTrangExcel(b.ten, daDung)), n = b.loai.length, cT = 3 + n, h0 = 5, h1 = h0 + b.dong.length;
    const cot = (c: number) => ws.getColumn(c).letter;
    ws.getCell("A1").value = `DIỆN TÍCH THEO XÃ, PHƯỜNG: ${b.ten}`;
    ws.getCell("A1").font = { bold: true, size: 14 };
    ws.getCell("A2").value = `Đơn vị: ha. ${b.cachTinh} Lập ngày ${luc.toLocaleString("vi-VN")}.`;
    ws.getRow(4).values = ["STT", "Xã, phường", ...b.loai.map((l) => l.nhan), "Cộng", b.cotDoi, "Số đối tượng", "Diện tích xã theo ranh (ha)"];
    b.dong.forEach((d, i) => {
      const h = h0 + i;
      ws.getRow(h).values = [i + 1, d.ten, ...b.loai.map((l) => (d.theo[l.khoa] ?? 0) / 1e4), null, d.doi / 1e4, d.so, d.xa / 1e4];
      ws.getCell(h, cT).value = { formula: `SUM(${cot(3)}${h}:${cot(cT - 1)}${h})`, result: b.loai.reduce((s, l) => s + (d.theo[l.khoa] ?? 0), 0) / 1e4 };
    });
    ws.getCell(h1, 2).value = "Cộng";
    for (let c = 3; c <= cT + 3; c++) {
      const v = c < cT ? b.loai[c - 3]!.tong / 1e4 : c === cT ? b.loai.reduce((s, l) => s + l.tong, 0) / 1e4 : b.dong.reduce((s, d) => s + (c === cT + 1 ? d.doi / 1e4 : c === cT + 2 ? d.so : d.xa / 1e4), 0);
      ws.getCell(h1, c).value = b.dong.length ? { formula: `SUM(${cot(c)}${h0}:${cot(c)}${h1 - 1})`, result: v } : 0;
    }
    for (let h = 4; h <= h1; h++)
      for (let c = 1; c <= cT + 3; c++) {
        const o = ws.getCell(h, c);
        o.border = VIEN;
        if (h === 4) Object.assign(o, { font: { bold: true }, alignment: { horizontal: "center", vertical: "middle", wrapText: true }, fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F3E8" } } });
        else if (c > 2) o.numFmt = c === cT + 2 ? "#,##0" : "#,##0.00";
        if (h === h1) o.font = { bold: true };
      }
    [6, 24, ...b.loai.map(() => 15), 15, 18, 12, 16].forEach((w, i) => (ws.getColumn(i + 1).width = w));
    ws.views = [{ state: "frozen", ySplit: 4, xSplit: 2 }];
    [`Nguồn: ${b.nguon}`, ...b.ghiChu].forEach((s, i) => (ws.getCell(h1 + 2 + i, 1).value = s));
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
