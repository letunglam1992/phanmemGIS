/** Xuất bảng đối chiếu chỉ tiêu sử dụng đất: Excel (công thức) và Word. */
import ExcelJS from "exceljs";
import { tenHe, type HeToaDo } from "../he-toa-do";
import type { KetQuaBanVe, KetQuaDoiChieu } from "../phan-tich/chi-tieu";
import { ghiDocx, type Khoi, type O } from "./docx";

export interface ThongTinCt { duAn: string; lopVe: string; lopRanh: string | null; he: HeToaDo; le: number; nguong: number | null; nguonHoSo: string; ngay: Date; ghep: Record<string, string> }
const VIEN: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
const LUU_Y = "Diện tích bản vẽ đo trên hệ tọa độ phẳng của lớp. Bảng chỉ đối chiếu số liệu, không kết luận sự phù hợp với quy chuẩn, quy hoạch.";

export async function xuatChiTieuExcel(k: KetQuaDoiChieu, bv: KetQuaBanVe, tt: ThongTinCt): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook(), f = tt.le ? `#,##0.${"0".repeat(tt.le)}` : "#,##0", dauF = `+${f};-${f};0`;
  wb.creator = "GIS Sơn La";
  const trang = (ten: string, tieuDe: string, cot: [string, number, string?][]) => {
    const ws = wb.addWorksheet(ten, { pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "4:4" }, views: [{ state: "frozen", ySplit: 4 }] });
    ws.getCell("A1").value = tieuDe;
    ws.getCell("A1").font = { bold: true, size: 13 };
    ws.getCell("A2").value = `Dự án: ${tt.duAn}`;
    cot.forEach(([t, w, nf], i) => {
      const c = ws.getRow(4).getCell(i + 1);
      c.value = t, (c.font = { bold: true }), (c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }), (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF6" } });
      ws.getColumn(i + 1).width = w;
      if (nf) ws.getColumn(i + 1).numFmt = nf;
    });
    ws.getRow(4).height = 48;
    return ws;
  };
  const ke = (ws: ExcelJS.Worksheet, cuoi: number, soCot: number) => { for (let h = 4; h <= cuoi; h++) for (let i = 1; i <= soCot; i++) (ws.getRow(h).getCell(i).border = VIEN), (h > 4 && (ws.getRow(h).getCell(i).alignment = { vertical: "top", wrapText: true })); };
  const n = k.dong.length, cuoi = 4 + n, w1 = trang("Đối chiếu", "ĐỐI CHIẾU CHỈ TIÊU SỬ DỤNG ĐẤT GIỮA HỒ SƠ VÀ BẢN VẼ", [["STT", 6], ["Loại đất theo hồ sơ", 38], ["Ký hiệu", 11], ["Diện tích hồ sơ (m²)", 16, f], ["Tỷ lệ hồ sơ (%)", 10, "0.00"], ["Diện tích bản vẽ (m²)", 16, f], ["Tỷ lệ bản vẽ (%)", 10, "0.00"], ["Chênh lệch (m²)", 15, dauF], ["Chênh lệch (%)", 11, "+0.00;-0.00;0.00"], ["Ghi chú", 42]]);
  const chi = new Map(k.dong.map((d, i) => [d.id, i + 1])), m = bv.loai.length;
  k.dong.forEach((d, i) => {
    const h = 5 + i;
    w1.getRow(h).values = [i + 1, d.ten, d.ma, d.hoSo, { formula: `IF(OR(D${h}="",$D$${cuoi + 1}=0),"",D${h}/$D$${cuoi + 1}*100)`, result: d.tyLeHoSo ?? "" }, { formula: `SUMIF('Theo bản vẽ'!$E$5:$E$${4 + m},A${h},'Theo bản vẽ'!$D$5:$D$${4 + m})`, result: d.banVe },
      { formula: `IF($F$${cuoi + 1}=0,0,F${h}/$F$${cuoi + 1}*100)`, result: d.tyLeBanVe }, { formula: `IF(D${h}="","",F${h}-D${h})`, result: d.lech ?? "" }, { formula: `IF(N(D${h})=0,"",(F${h}-D${h})/D${h}*100)`, result: d.lechPt ?? "" }, [d.xem ? "Cần xem lại" : "", d.ghiChu].filter(Boolean).join(". ")] as ExcelJS.CellValue[];
    if (d.xem) for (let c = 1; c <= 10; c++) w1.getRow(h).getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };
  });
  const t = cuoi + 1, lechT = Number((k.tongBanVe - k.tongHoSo).toFixed(tt.le));
  w1.getRow(t).values = [null, "Tổng cộng", null, { formula: `SUM(D5:D${cuoi})`, result: k.tongHoSo }, { formula: `SUM(E5:E${cuoi})`, result: k.tongHoSo ? 100 : 0 }, { formula: `SUM('Theo bản vẽ'!D5:D${4 + m})`, result: k.tongBanVe }, { formula: `SUM(G5:G${cuoi})`, result: k.dong.reduce((s, d) => s + d.tyLeBanVe, 0) }, { formula: `F${t}-D${t}`, result: lechT }, { formula: `IF(D${t}=0,"",H${t}/D${t}*100)`, result: k.tongHoSo ? (lechT / k.tongHoSo) * 100 : "" }, k.chuaGhep.length ? "Tổng bản vẽ gồm cả các loại chưa ghép với hồ sơ" : null] as ExcelJS.CellValue[];
  w1.getRow(t).font = { bold: true };
  ke(w1, t, 10);
  const w2 = trang("Theo bản vẽ", "DIỆN TÍCH TỪNG LOẠI TRÊN BẢN VẼ", [["STT", 6], ["Loại đất trên bản vẽ", 40], ["Số vùng", 10], ["Diện tích (m²)", 18, f], ["Ghép với dòng số (trang Đối chiếu)", 18], ["Loại đất theo hồ sơ", 40]]);
  bv.loai.forEach((l, i) => {
    const d = k.dong.find((x) => x.id === tt.ghep[l.loai]), h = 5 + i;
    w2.getRow(h).values = [i + 1, l.loai || "(chưa ghi)", l.soVung, l.dienTich, d ? chi.get(d.id)! : null, { formula: `IF(E${h}="","Chưa ghép",INDEX('Đối chiếu'!$B$5:$B$${cuoi},E${h}))`, result: d ? d.ten : "Chưa ghép" }] as ExcelJS.CellValue[];
  });
  w2.getRow(5 + m).values = [null, "Tổng cộng", { formula: `SUM(C5:C${4 + m})`, result: bv.loai.reduce((s, l) => s + l.soVung, 0) }, { formula: `SUM(D5:D${4 + m})`, result: k.tongBanVe }] as ExcelJS.CellValue[];
  w2.getRow(5 + m).font = { bold: true };
  ke(w2, 5 + m, 6);
  const w3 = wb.addWorksheet("Thông tin", { pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const tin: [string, string | number, string?][] = [["Dự án", tt.duAn], ["Số liệu hồ sơ lấy từ", tt.nguonHoSo || "(chưa ghi)"], ["Lớp bản vẽ", tt.lopVe], ["Ranh dự án", tt.lopRanh ?? "Không dùng"], ["Hệ tọa độ tính diện tích", tenHe(tt.he)], ["Ngày lập", tt.ngay.toLocaleDateString("vi-VN")],
    ...(bv.dtRanh !== null ? ([["Diện tích ranh dự án (m²)", bv.dtRanh, f], ["Trong ranh chưa có loại đất (m²)", bv.trong, f]] as [string, number, string][]) : []), ["Loại đất khác nhau chồng nhau (m²)", bv.chong, f], ["Mức lệch cần xem lại (%)", tt.nguong ?? "Không đặt"], ["Cách tính", LUU_Y], ...k.ghiChu.map((g): [string, string] => ["Lưu ý", g])];
  tin.forEach(([a, b, nf], i) => { const r = w3.getRow(1 + i); r.values = [a, b]; r.getCell(2).alignment = { wrapText: true, horizontal: "left", vertical: "top" }; r.getCell(1).alignment = { vertical: "top" }; if (nf) r.getCell(2).numFmt = nf; });
  w3.getColumn(1).width = 38, (w3.getColumn(2).width = 90);
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export function xuatChiTieuWord(k: KetQuaDoiChieu, bv: KetQuaBanVe, tt: ThongTinCt): Uint8Array {
  const so = (v: number, le: number, dau = false) => `${dau && v > 0 ? "+" : ""}${v.toLocaleString("vi-VN", { minimumFractionDigits: le, maximumFractionDigits: le })}`, p = (chu: string, dam = false): O => ({ chu, phai: true, dam }), doan = (chu: string): Khoi => ({ loai: "doan", chu });
  const lech = Number((k.tongBanVe - k.tongHoSo).toFixed(tt.le)), xem = k.dong.filter((d) => d.xem);
  return ghiDocx([
    { loai: "doan", chu: "ĐỐI CHIẾU CHỈ TIÊU SỬ DỤNG ĐẤT", dam: true, giua: true, co: 14 }, { loai: "doan", chu: tt.duAn, dam: true, giua: true, co: 13 },
    doan(`Số liệu hồ sơ: ${tt.nguonHoSo || "(chưa ghi nguồn)"}. Bản vẽ: lớp "${tt.lopVe}"${tt.lopRanh ? `, tính trong ranh "${tt.lopRanh}" (${so(bv.dtRanh!, tt.le)} m²)` : ""}. Hệ tọa độ: ${tenHe(tt.he)}. Ngày lập: ${tt.ngay.toLocaleDateString("vi-VN")}.`),
    { loai: "bang", cot: [9, 36, 14, 24, 16, 24, 16, 21], dau: ["TT", "Loại đất", "Ký hiệu", "Hồ sơ (m²)", "Tỷ lệ (%)", "Bản vẽ (m²)", "Tỷ lệ (%)", "Chênh lệch (m²)"],
      dong: k.dong.map((d, i) => [String(i + 1), d.ten, d.ma, p(d.hoSo === null ? "" : so(d.hoSo, tt.le)), p(d.tyLeHoSo === null ? "" : so(d.tyLeHoSo, 2)), p(so(d.banVe, tt.le)), p(so(d.tyLeBanVe, 2)), p(d.lech === null ? "" : so(d.lech, tt.le, true))].map((o): O => (d.xem ? { ...(typeof o === "string" ? { chu: o } : o), nen: "#FFF2CC" } : o))),
      cuoi: ["", "Tổng cộng", "", p(so(k.tongHoSo, tt.le)), p(k.tongHoSo ? "100,00" : ""), p(so(k.tongBanVe, tt.le)), p(so(k.dong.reduce((s, d) => s + d.tyLeBanVe, 0), 2)), p(so(lech, tt.le, true))] },
    ...(tt.nguong !== null ? [doan(xem.length ? `Dòng tô màu: chênh lệch vượt ${tt.nguong.toLocaleString("vi-VN")}% (${xem.map((d) => d.ma || d.ten).join(", ")}).` : `Không có loại đất nào chênh lệch vượt ${tt.nguong.toLocaleString("vi-VN")}%.`)] : []),
    ...(k.chuaGhep.length ? [doan(`Loại trên bản vẽ chưa có trong hồ sơ: ${k.chuaGhep.map((l) => `${l.loai || "(chưa ghi)"} ${so(l.dienTich, tt.le)} m²`).join("; ")}. Tổng bản vẽ đã gồm các loại này.`)] : []),
    ...k.dong.filter((d) => d.ghiChu).map((d) => doan(`- ${d.ma || d.ten}: ${d.ghiChu}.`)), ...k.ghiChu.map((g) => doan(`- ${g}`)), { loai: "doan", chu: LUU_Y, nghieng: true },
  ], { tieuDe: `Đối chiếu chỉ tiêu sử dụng đất: ${tt.duAn}`, taoLuc: tt.ngay });
}
