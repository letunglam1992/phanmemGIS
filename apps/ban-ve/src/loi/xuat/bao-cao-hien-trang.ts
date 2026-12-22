/** Báo cáo hiện trạng dự án ra Excel và Word. Bố cục trung tính (chưa có mẫu của Sở), chỉ nêu số liệu đo và nguồn. */
import ExcelJS from "exceljs";
import type { KetQuaHienTrang, KetQuaNguon } from "../phan-tich/hien-trang";
import { tenHe, type HeToaDo } from "../he-toa-do";
import { ghiDocx, type Khoi } from "./docx";

export interface ThongTinHT { he: HeToaDo; nguonRanh: string; luc: Date }
const VIEN: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
const f = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const ha = (v: number) => f(v / 10_000, 4), m2 = (v: number) => f(v, 1), pt = (v: number, t: number) => (t > 0 ? `${f((v / t) * 100, 2)}%` : "");

/** Cách đọc số liệu — in trong cả hai loại báo cáo. */
export function luuY(kq: KetQuaHienTrang, tt: ThongTinHT): string[] {
  return [
    `Diện tích tính trên mặt phẳng chiếu của hệ ${tenHe(tt.he)}, từ hình học của ranh và của bản đồ nguồn; không phải diện tích đo đạc thực địa hay diện tích trên giấy tờ.`,
    "Bản đồ nguồn có thời điểm lập, tỷ lệ và độ chính xác riêng; ranh giữa các bản đồ có thể lệch nhau nên các mảnh nhỏ dọc ranh cần kiểm tra lại.",
    "Báo cáo chỉ nêu số liệu đối chiếu trên bản đồ, không kết luận về việc phù hợp hay không phù hợp quy hoạch, pháp luật.",
    ...(kq.chongRanh > 0.01 ? [`Các vùng của ranh chồng nhau ${m2(kq.chongRanh)} m²; phần chồng chỉ tính một lần.`] : []),
    ...(kq.ngoaiXa > 1 ? [`${m2(kq.ngoaiXa)} m² của ranh nằm ngoài ranh giới 75 xã, phường dùng để đối chiếu.`] : []),
    ...kq.ghiChu,
  ];
}
const ghiChuNguon = (n: KetQuaNguon) => (n.chong > 0.01 ? `Các lô của bản đồ này chồng nhau ${m2(n.chong)} m² trong ranh, nên cộng các dòng lớn hơn phần diện tích có dữ liệu.` : "");

export async function xuatHienTrangExcel(kq: KetQuaHienTrang, tt: ThongTinHT): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Bản vẽ – Tọa độ Sơn La";
  const daDung = new Set<string>();
  const trang = (ten: string) => {
    const goc = ten.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 28);
    let t = goc;
    for (let i = 2; daDung.has(t.toLowerCase()); i++) t = `${goc} ${i}`;
    daDung.add(t.toLowerCase());
    return wb.addWorksheet(t);
  };
  const dauBang = (ws: ExcelJS.Worksheet, h: number, cot: string[]) => {
    cot.forEach((c, i) => Object.assign(ws.getCell(h, i + 1), { value: c, font: { bold: true }, border: VIEN, alignment: { horizontal: "center", vertical: "middle", wrapText: true }, fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF6" } } }));
  };
  const ws = trang("Tổng hợp");
  ws.getCell("A1").value = `BÁO CÁO HIỆN TRẠNG — ${kq.ten}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  let h = 3;
  for (const [k, v] of [["Nguồn ranh", tt.nguonRanh], ["Hệ tọa độ tính toán", tenHe(tt.he)], ["Ngày lập", tt.luc.toLocaleString("vi-VN")], ["Số vùng của ranh", kq.soVung], ["Diện tích ranh (m²)", kq.dienTich], ["Diện tích ranh (ha)", { formula: "B7/10000", result: kq.dienTich / 10_000 }]] as [string, ExcelJS.CellValue][]) {
    ws.getCell(h, 1).value = k;
    ws.getCell(h, 1).font = { bold: true };
    ws.getCell(h, 2).value = v;
    ws.getCell(h, 2).alignment = { horizontal: "left" };
    h++;
  }
  ws.getCell("B7").numFmt = "#,##0.0";
  ws.getCell("B8").numFmt = "#,##0.0000";
  const DT = "$B$7";
  h++;
  const bang = (tieuDe: string, dong: { nhan: string; mau?: string; so: number | null; v: number }[], tong: "cong" | "khong") => {
    ws.getCell(h, 1).value = tieuDe;
    ws.getCell(h++, 1).font = { bold: true, size: 12 };
    dauBang(ws, h++, ["Loại", "Diện tích (m²)", "Diện tích (ha)", "Tỷ lệ so với ranh", "Số lô"]);
    const dau = h;
    for (const d of dong) {
      ws.getRow(h).values = [d.nhan, d.v, { formula: `B${h}/10000`, result: d.v / 10_000 }, { formula: `B${h}/${DT}`, result: d.v / kq.dienTich }, d.so];
      if (d.mau && d.mau !== "none") ws.getCell(h, 6).fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${d.mau.slice(1).toUpperCase()}` } };
      h++;
    }
    if (tong === "cong" && dong.length) {
      const s = dong.reduce((a, d) => a + d.v, 0);
      ws.getRow(h).values = ["Cộng", { formula: `SUM(B${dau}:B${h - 1})`, result: s }, { formula: `B${h}/10000`, result: s / 10_000 }, { formula: `B${h}/${DT}`, result: s / kq.dienTich }];
      ws.getRow(h).font = { bold: true };
      h++;
    }
    for (let i = dau; i < h; i++) {
      for (let c = 1; c <= 5; c++) ws.getCell(i, c).border = VIEN;
      ws.getCell(i, 1).alignment = { wrapText: true, vertical: "top" };
      ws.getCell(i, 2).numFmt = "#,##0.0";
      ws.getCell(i, 3).numFmt = "#,##0.0000";
      ws.getCell(i, 4).numFmt = "0.00%";
    }
  };
  if (kq.xa.length) bang("Theo xã, phường", [...kq.xa.map((x) => ({ nhan: x.ten, so: null, v: x.dienTich })), ...(kq.ngoaiXa > 1 ? [{ nhan: "Ngoài ranh giới 75 xã, phường", so: null, v: kq.ngoaiXa }] : [])], "cong"), h++;
  for (const n of kq.nguon) {
    bang(n.ten, [...n.nhom.map((x) => ({ nhan: x.nhan, mau: x.mau, so: x.soLo, v: x.dienTich })), ...(n.khong > 0.05 ? [{ nhan: "Không có dữ liệu trên bản đồ này", so: null, v: n.khong }] : [])], "cong");
    if (ghiChuNguon(n)) ws.getCell(h++, 1).value = ghiChuNguon(n);
    ws.getCell(h, 1).value = `Nguồn: ${n.moTa}`;
    ws.getCell(h++, 1).font = { italic: true, size: 10 };
    h++;
  }
  ws.getCell(h++, 1).value = "Lưu ý";
  ws.getCell(h - 1, 1).font = { bold: true };
  for (const s of luuY(kq, tt)) ws.getCell(h++, 1).value = `- ${s}`;
  [52, 20, 18, 18, 10, 4].forEach((w, i) => (ws.getColumn(i + 1).width = w));

  if (kq.xa.length > 1) {
    const wx = trang("Loại theo xã"), xa = kq.xa.map((x) => x.ten);
    dauBang(wx, 1, ["Bản đồ", "Loại", ...xa.map((x) => `${x} (m²)`), "Cộng (m²)"]);
    let i = 2;
    const cot = (n: number) => wx.getColumn(n).letter;
    for (const n of kq.nguon)
      for (const g of n.nhom) {
        const v = xa.map((x) => g.theoXa[x] ?? 0);
        wx.getRow(i).values = [n.ten, g.nhan, ...v, { formula: `SUM(C${i}:${cot(2 + xa.length)}${i})`, result: v.reduce((a, b) => a + b, 0) }];
        wx.getRow(i++).eachCell((c, k) => ((c.border = VIEN), k > 2 && (c.numFmt = "#,##0.0")));
      }
    wx.columns.forEach((c, k) => (c.width = k < 2 ? 34 : 20));
    wx.views = [{ state: "frozen", ySplit: 1, xSplit: 2 }];
  }
  for (const n of kq.nguon) {
    if (!n.lo.length) continue;
    const w = trang(`Lô ${n.ten}`);
    dauBang(w, 1, ["STT", "Lô / nhãn", "Loại", "Xã, phường", "Diện tích trong ranh (m²)", "Diện tích cả lô (m²)", "Tỷ lệ lô nằm trong ranh", ...n.cot]);
    n.lo.forEach((l, i) => {
      const r = i + 2;
      w.getRow(r).values = [i + 1, l.nhan, l.nhom, l.xa, l.trong, l.ca, { formula: `IF(F${r}>0,E${r}/F${r},0)`, result: l.ca ? l.trong / l.ca : 0 }, ...n.cot.map((c) => l.thuocTinh[c] ?? null)];
      w.getCell(r, 5).numFmt = w.getCell(r, 6).numFmt = "#,##0.0";
      w.getCell(r, 7).numFmt = "0.0%";
    });
    [6, 18, 34, 24, 18, 18, 14, ...n.cot.map(() => 14)].forEach((x, i) => (w.getColumn(i + 1).width = x));
    w.views = [{ state: "frozen", ySplit: 1 }];
    w.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 7 + n.cot.length } };
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export function xuatHienTrangWord(kq: KetQuaHienTrang, tt: ThongTinHT, anh: { ma: string; png: Uint8Array; tyLeCao: number }[]): Uint8Array {
  const k: Khoi[] = [
    { loai: "doan", chu: "BÁO CÁO HIỆN TRẠNG KHU VỰC DỰ ÁN", dam: true, giua: true, co: 14 },
    { loai: "doan", chu: kq.ten, dam: true, giua: true, co: 14 },
    { loai: "doan", chu: `Lập ngày ${tt.luc.toLocaleDateString("vi-VN")}`, nghieng: true, giua: true },
    { loai: "doan", chu: "1. Ranh giới khu vực", de: 1 },
    { loai: "doan", chu: `Ranh lấy từ ${tt.nguonRanh}; gồm ${kq.soVung} vùng; hệ tọa độ tính toán ${tenHe(tt.he)}.` },
    { loai: "doan", chu: `Tổng diện tích theo ranh: ${m2(kq.dienTich)} m² (${ha(kq.dienTich)} ha).` },
  ];
  if (kq.xa.length)
    k.push(
      { loai: "doan", chu: "Diện tích theo xã, phường:", giuVoiSau: true },
      { loai: "bang", cot: [12, 73, 37, 38], dau: ["STT", "Xã, phường", "Diện tích (ha)", "Tỷ lệ"], dong: [...kq.xa.map((x) => ({ t: x.ten, v: x.dienTich })), ...(kq.ngoaiXa > 1 ? [{ t: "Ngoài ranh giới 75 xã, phường", v: kq.ngoaiXa }] : [])].map((x, i) => [{ chu: String(i + 1) }, x.t, { chu: ha(x.v), phai: true }, { chu: pt(x.v, kq.dienTich), phai: true }]) },
    );
  kq.nguon.forEach((n, i) => {
    k.push({ loai: "doan", chu: `${i + 2}. ${n.ten}`, de: 1 });
    if (!n.nhom.length) k.push({ loai: "doan", chu: "Bản đồ này không có dữ liệu trong ranh khu vực." });
    else {
      const cong = n.nhom.reduce((s, x) => s + x.dienTich, 0) + (n.khong > 0.05 ? n.khong : 0);
      k.push({
        loai: "bang", cot: [8, 74, 16, 32, 30], dau: ["", "Loại", "Số lô", "Diện tích (ha)", "Tỷ lệ"],
        dong: [...n.nhom.map((x) => [{ chu: "", nen: x.mau === "none" ? "#FFFFFF" : x.mau }, x.nhan, { chu: f(x.soLo, 0), phai: true }, { chu: ha(x.dienTich), phai: true }, { chu: pt(x.dienTich, kq.dienTich), phai: true }]), ...(n.khong > 0.05 ? [["", "Không có dữ liệu trên bản đồ này", "", { chu: ha(n.khong), phai: true }, { chu: pt(n.khong, kq.dienTich), phai: true }]] : [])],
        cuoi: ["", "Cộng", "", { chu: ha(cong), phai: true }, { chu: pt(cong, kq.dienTich), phai: true }],
      });
      if (kq.xa.length > 1)
        k.push(
          { loai: "doan", chu: "Chia theo xã, phường (ha):", giuVoiSau: true },
          { loai: "bang", cot: [46, 84, 30], dau: ["Xã, phường", "Loại", "Diện tích (ha)"], dong: kq.xa.flatMap((x) => n.nhom.filter((g) => (g.theoXa[x.ten] ?? 0) > 0.5).map((g) => [x.ten, g.nhan, { chu: ha(g.theoXa[x.ten]!), phai: true }])) },
        );
      if (ghiChuNguon(n)) k.push({ loai: "doan", chu: ghiChuNguon(n) });
      const a = anh.find((x) => x.ma === n.ma);
      if (a) {
        const cao = Math.min(160 * a.tyLeCao, 190);
        k.push({ loai: "anh", png: a.png, rongMm: cao / a.tyLeCao, caoMm: cao, moTa: n.ten }, { loai: "doan", chu: `Hình ${anh.indexOf(a) + 1}. ${n.ten} trong ranh khu vực (đường đỏ là ranh; màu theo bảng trên)`, nghieng: true, giua: true, co: 12 });
      }
    }
    k.push({ loai: "doan", chu: `Nguồn: ${n.moTa}`, nghieng: true, co: 11 });
  });
  k.push({ loai: "doan", chu: `${kq.nguon.length + 2}. Cách tính và lưu ý`, de: 1 }, ...luuY(kq, tt).map((s): Khoi => ({ loai: "doan", chu: `- ${s}` })));
  return ghiDocx(k, { tieuDe: `Báo cáo hiện trạng — ${kq.ten}`, taoLuc: tt.luc });
}
