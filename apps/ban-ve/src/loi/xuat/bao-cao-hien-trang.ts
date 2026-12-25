/** Báo cáo hiện trạng dự án ra Excel và Word (theo mẫu báo cáo của Sở hoặc bố cục gọn), chỉ nêu số liệu đo và nguồn. */
import ExcelJS from "exceljs";
import { tenTrangExcel } from "./chung";
import type { KetQuaBienDong, KetQuaHienTrang, KetQuaNguon } from "../phan-tich/hien-trang";
import { tenHe, type HeToaDo } from "../he-toa-do";
import { ghiDocx, type Khoi } from "./docx";
import { tenCacCot } from "../ten-cot";
import { khoiDau, khoiKy, type MauBaoCao, MAU_GOC } from "./mau-so";

export interface ThongTinHT { he: HeToaDo; nguonRanh: string; luc: Date; /** mã tệp niêm phong đã lưu */ maNiem?: string }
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
    ...(tt.maNiem ? [`Số liệu vào, tham số và kết quả đã niêm phong trong tệp mã ${tt.maNiem}; mở tệp bằng GIS Sơn La để tính lại.`] : []),
  ];
}
const ghiChuNguon = (n: KetQuaNguon) => (n.chong > 0.05 ? `Các lô của bản đồ này chồng nhau ${m2(n.chong)} m² trong ranh, nên cộng các dòng lớn hơn phần diện tích có dữ liệu.` : "");

function soTinh() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "GIS Sơn La";
  const daDung = new Set<string>();
  const trang = (ten: string) => wb.addWorksheet(tenTrangExcel(ten, daDung));
  return { wb, trang };
}
const dauBang = (ws: ExcelJS.Worksheet, h: number, cot: string[]) => {
  cot.forEach((c, i) => Object.assign(ws.getCell(h, i + 1), { value: c, font: { bold: true }, border: VIEN, alignment: { horizontal: "center", vertical: "middle", wrapText: true }, fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF6" } } }));
};

/** Các loại của một bản đồ gặp trong mọi dự án, loại diện tích lớn đứng trước. */
export function loaiHangLoat(kq: KetQuaHienTrang[], ma: string): { khoa: string; nhan: string; mau: string; tong: number }[] {
  const m = new Map<string, { khoa: string; nhan: string; mau: string; tong: number }>();
  for (const k of kq) for (const g of k.nguon.find((n) => n.ma === ma)?.nhom ?? []) (m.get(g.khoa) ?? m.set(g.khoa, { khoa: g.khoa, nhan: g.nhan, mau: g.mau, tong: 0 }).get(g.khoa)!).tong += g.dienTich;
  return [...m.values()].sort((a, b) => b.tong - a.tong);
}

/** Nhiều dự án một lượt: một trang tổng hợp, mỗi bản đồ một trang dự án × loại, một trang danh sách dạng dòng để lọc. */
export async function xuatHangLoatExcel(kq: KetQuaHienTrang[], tt: ThongTinHT): Promise<Uint8Array> {
  const { wb, trang } = soTinh(), ok = kq.filter((k) => !k.loi), nguon = ok[0]?.nguon ?? [];
  const chuCot = (ws: ExcelJS.Worksheet, n: number) => ws.getColumn(n).letter;
  const tongDong = (ws: ExcelJS.Worksheet, dau: number, h: number, tuCot: number, denCot: number, gt: (c: number) => number) => {
    if (h === dau) return;
    ws.getCell(h, 2).value = "Cộng";
    for (let c = tuCot; c <= denCot; c++) ws.getCell(h, c).value = { formula: `SUM(${chuCot(ws, c)}${dau}:${chuCot(ws, c)}${h - 1})`, result: gt(c) };
    ws.getRow(h).font = { bold: true };
  };
  const ws = trang("Tổng hợp");
  ws.getCell("A1").value = `ĐỐI CHIẾU ${kq.length} DỰ ÁN VỚI ${nguon.length} BẢN ĐỒ`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value = `Ranh: ${tt.nguonRanh}. Hệ tọa độ tính toán: ${tenHe(tt.he)}. Lập ngày ${tt.luc.toLocaleString("vi-VN")}.`;
  dauBang(ws, 4, ["STT", "Dự án", "Diện tích ranh (ha)", "Xã, phường", ...nguon.map((n) => `Có dữ liệu ở "${n.ten}" (ha)`), "Ghi chú"]);
  const cuoi = 5 + nguon.length;
  kq.forEach((k, i) => {
    const ghi = [...(k.loi ? [`KHÔNG TÍNH ĐƯỢC: ${k.loi}`] : []), ...k.ghiChu, ...(k.chongRanh > 0.01 ? [`Các vùng của ranh chồng nhau ${m2(k.chongRanh)} m², tính một lần.`] : []), ...(k.ngoaiXa > 1 ? [`${m2(k.ngoaiXa)} m² ngoài ranh 75 xã, phường.`] : []), ...k.nguon.filter((n) => n.chong > 0.05).map((n) => `${n.ten}: các lô chồng nhau ${m2(n.chong)} m².`)];
    ws.getRow(5 + i).values = [i + 1, k.ten, k.loi ? null : k.dienTich / 1e4, k.xa.map((x) => `${x.ten} (${ha(x.dienTich)} ha)`).join("; "), ...(k.loi ? nguon.map(() => null) : k.nguon.map((n) => n.phu / 1e4)), ghi.join(" ")];
  });
  tongDong(ws, 5, 5 + kq.length, 3, 3, () => ok.reduce((s, k) => s + k.dienTich, 0) / 1e4);
  tongDong(ws, 5, 5 + kq.length, 5, cuoi - 1, (c) => ok.reduce((s, k) => s + k.nguon[c - 5]!.phu, 0) / 1e4);
  for (let h = 5; h <= 5 + kq.length; h++) for (let c = 1; c <= cuoi; c++) Object.assign(ws.getCell(h, c), { border: VIEN, alignment: { wrapText: true, vertical: "top" }, ...(c === 3 || (c > 4 && c < cuoi) ? { numFmt: "#,##0.0000" } : {}) });
  [6, 36, 16, 40, ...nguon.map(() => 20), 50].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.views = [{ state: "frozen", ySplit: 4, xSplit: 2 }];
  let h = 7 + kq.length;
  for (const n of nguon) ws.getCell(h++, 1).value = `Nguồn "${n.ten}": ${n.moTa}`;
  for (const s of luuY({ ...(ok[0] ?? kq[0]!), ghiChu: [], chongRanh: 0, ngoaiXa: 0 }, tt)) ws.getCell(h++, 1).value = `- ${s}`;

  nguon.forEach((n, iN) => {
    const w = trang(n.ten), loai = loaiHangLoat(ok, n.ma), k0 = 3 + loai.length;
    dauBang(w, 1, ["STT", "Dự án", ...loai.map((l) => `${l.nhan} (ha)`), "Không có dữ liệu (ha)", "Cộng (ha)", "Diện tích ranh (ha)"]);
    ok.forEach((k, i) => {
      const r = i + 2, x = k.nguon[iN]!, v = loai.map((l) => (x.nhom.find((g) => g.khoa === l.khoa)?.dienTich ?? 0) / 1e4), kh = (x.khong > 0.05 ? x.khong : 0) / 1e4;
      w.getRow(r).values = [i + 1, k.ten, ...v, kh, { formula: `SUM(C${r}:${chuCot(w, k0)}${r})`, result: v.reduce((a, b) => a + b, 0) + kh }, k.dienTich / 1e4];
    });
    const cot = (c: number) => ok.reduce((s, k) => { const x = k.nguon[iN]!; return s + (c < k0 ? (x.nhom.find((g) => g.khoa === loai[c - 3]!.khoa)?.dienTich ?? 0) : c === k0 ? (x.khong > 0.05 ? x.khong : 0) : c === k0 + 1 ? x.nhom.reduce((a, g) => a + g.dienTich, 0) + (x.khong > 0.05 ? x.khong : 0) : k.dienTich); }, 0) / 1e4;
    tongDong(w, 2, 2 + ok.length, 3, k0 + 2, cot);
    for (let r = 2; r <= 2 + ok.length; r++) for (let c = 1; c <= k0 + 2; c++) Object.assign(w.getCell(r, c), { border: VIEN, ...(c > 2 ? { numFmt: "#,##0.0000" } : {}) });
    w.columns.forEach((c, i) => (c.width = i === 0 ? 6 : i === 1 ? 36 : 18));
    w.views = [{ state: "frozen", ySplit: 1, xSplit: 2 }];
  });

  const wd = trang("Danh sách");
  dauBang(wd, 1, ["Dự án", "Bản đồ", "Loại", "Số lô", "Diện tích (m²)", "Diện tích (ha)", "Tỷ lệ so với ranh"]);
  let r = 2;
  for (const k of ok) for (const n of k.nguon) for (const g of [...n.nhom, ...(n.khong > 0.05 ? [{ nhan: "Không có dữ liệu trên bản đồ này", soLo: null, dienTich: n.khong }] : [])]) {
    wd.getRow(r).values = [k.ten, n.ten, g.nhan, g.soLo, g.dienTich, { formula: `E${r}/10000`, result: g.dienTich / 1e4 }, k.dienTich ? g.dienTich / k.dienTich : 0];
    wd.getCell(r, 5).numFmt = "#,##0.0";
    wd.getCell(r, 6).numFmt = "#,##0.0000";
    wd.getCell(r++, 7).numFmt = "0.00%";
  }
  [36, 34, 44, 10, 18, 16, 14].forEach((w, i) => (wd.getColumn(i + 1).width = w));
  wd.views = [{ state: "frozen", ySplit: 1 }];
  wd.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 7 } };
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Bảng chuyển đổi giữa hai bản đồ: hàng = loại ở bản đồ trước, cột = loại ở bản đồ sau; kèm danh sách khoảnh thay đổi. */
export async function xuatBienDongExcel(ten: string, kq: KetQuaBienDong, moTa: [string, string], dienTich: number, tt: ThongTinHT): Promise<Uint8Array> {
  const { wb, trang } = soTinh(), ws = trang("Bảng chuyển đổi"), n = kq.cot.length, dau = 8;
  ws.getCell("A1").value = `BIẾN ĐỘNG — ${ten}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value = `Bản đồ trước: ${kq.truoc}. Nguồn: ${moTa[0]}`;
  ws.getCell("A3").value = `Bản đồ sau: ${kq.sau}. Nguồn: ${moTa[1]}`;
  ws.getCell("A4").value = `Hệ tọa độ tính toán: ${tenHe(tt.he)}. Diện tích ranh ${ha(dienTich)} ha. Lập ngày ${tt.luc.toLocaleString("vi-VN")}.`;
  ws.getCell("A6").value = "Đơn vị: ha. Hàng là loại ở bản đồ trước, cột là loại ở bản đồ sau; ô tô màu là loại có cùng tên ở hai bản đồ.";
  dauBang(ws, dau - 1, ["Trước \\ Sau", ...kq.cot, "Cộng (trước)"]);
  const L = (c: number) => ws.getColumn(c).letter, gt = (a: string, b: string) => (kq.o[a]?.[b]?.dienTich ?? 0) / 1e4;
  kq.hang.forEach((a, i) => {
    const h = dau + i;
    ws.getRow(h).values = [a, ...kq.cot.map((b) => gt(a, b)), { formula: `SUM(B${h}:${L(n + 1)}${h})`, result: kq.cot.reduce((s, b) => s + gt(a, b), 0) }];
    const j = kq.cot.indexOf(a);
    if (j >= 0) ws.getCell(h, j + 2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDDEFE3" } };
  });
  const c = dau + kq.hang.length;
  ws.getRow(c).values = ["Cộng (sau)", ...[...kq.cot, null].map((b, i) => ({ formula: `SUM(${L(i + 2)}${dau}:${L(i + 2)}${c - 1})`, result: kq.hang.reduce((s, a) => s + (b === null ? kq.cot.reduce((q, x) => q + gt(a, x), 0) : gt(a, b)), 0) }))];
  ws.getRow(c).font = { bold: true };
  for (let h = dau; h <= c; h++) for (let k = 1; k <= n + 2; k++) Object.assign(ws.getCell(h, k), { border: VIEN, ...(k > 1 ? { numFmt: "#,##0.0000" } : { alignment: { wrapText: true } }) });
  ws.columns.forEach((x, i) => (x.width = i ? 18 : 36));
  let h = c + 2;
  for (const s of [`Cùng loại ở hai bản đồ: ${ha(kq.giu)} ha. Khác loại: ${ha(kq.doi)} ha. Chỉ một bản đồ có dữ liệu: ${ha(kq.lech)} ha.`, ...kq.ghiChu, ...LUU_Y_BIEN_DONG]) ws.getCell(h++, 1).value = `- ${s}`;
  const w = trang("Khoảnh thay đổi");
  dauBang(w, 1, ["STT", "Trước", "Sau", "Diện tích (m²)", "Diện tích (ha)"]);
  kq.manh.filter((d) => d.thuocTinh.loai_truoc !== d.thuocTinh.loai_sau).forEach((d, i) => {
    w.getRow(i + 2).values = [i + 1, d.thuocTinh.loai_truoc, d.thuocTinh.loai_sau, d.thuocTinh.dien_tich_m2, { formula: `D${i + 2}/10000`, result: Number(d.thuocTinh.dien_tich_m2) / 1e4 }];
    w.getCell(i + 2, 4).numFmt = "#,##0.0";
    w.getCell(i + 2, 5).numFmt = "#,##0.0000";
  });
  [6, 36, 36, 18, 16].forEach((x, i) => (w.getColumn(i + 1).width = x));
  w.views = [{ state: "frozen", ySplit: 1 }];
  w.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 5 } };
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
export const LUU_Y_BIEN_DONG = [
  "Khác loại giữa hai bản đồ có thể do thay đổi thật, do hai bản đồ phân loại khác nhau, hoặc do ranh lô vẽ lệch nhau; khoảnh nhỏ, hẹp dọc ranh lô cần kiểm tra lại.",
  "Chỉ nêu số liệu đo trên bản đồ, không kết luận nguyên nhân và không thay kết quả kiểm kê, theo dõi diễn biến.",
];

export async function xuatHienTrangExcel(kq: KetQuaHienTrang, tt: ThongTinHT): Promise<Uint8Array> {
  const { wb, trang } = soTinh();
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
    dauBang(w, 1, ["STT", "Lô / nhãn", "Loại", "Xã, phường", "Diện tích trong ranh (m²)", "Diện tích cả lô (m²)", "Tỷ lệ lô nằm trong ranh", ...tenCacCot(n.cot)]);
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

const TOI_DA_KHU = 50;
/** Bản đồ có mã và tên từng khu (mỏ khoáng sản): kê từng khu. */
function bangKhu(n: KetQuaNguon): Khoi[] {
  if (!n.lo.length || !n.cot.includes("MA") || !n.cot.includes("TEN")) return [];
  return [
    { loai: "doan", chu: "Các khu vực, điểm nằm trong ranh:", giuVoiSau: true },
    {
      loai: "bang", cot: [12, 21, 56, 29, 21, 21], dau: ["STT", "Mã", "Tên", "Loại", "Trong ranh (ha)", "Cả khu (ha)"],
      dong: n.lo.slice(0, TOI_DA_KHU).map((l, i) => [String(i + 1), String(l.thuocTinh.MA ?? ""), String(l.thuocTinh.TEN ?? l.nhan), l.nhom.replace(/ \(điểm, không có ranh\)$/, ""), l.ca ? { chu: ha(l.trong), phai: true } : "điểm", l.ca ? { chu: ha(l.ca), phai: true } : "chưa có ranh"]),
    },
    ...(n.lo.length > TOI_DA_KHU ? [{ loai: "doan", chu: `Bảng trên ghi ${TOI_DA_KHU}/${n.lo.length} khu vực; danh sách đủ ở bản Excel.` } as Khoi] : []),
  ];
}

/** Bản đồ vị trí trong xã (mã ảnh `VI_TRI`) và bản đồ từng nguồn (mã ảnh = mã nguồn). */
export const VI_TRI = "@vi-tri";
export function xuatHienTrangWord(kq: KetQuaHienTrang, tt: ThongTinHT, anh: { ma: string; png: Uint8Array; tyLeCao: number }[], mau: MauBaoCao | null = null): Uint8Array {
  let soHinh = 0;
  const hinh = (ma: string, moTa: string, cao0: number): Khoi[] => {
    const a = anh.find((x) => x.ma === ma);
    if (!a) return [];
    const cao = Math.min(160 * a.tyLeCao, cao0);
    return [{ loai: "anh", png: a.png, rongMm: cao / a.tyLeCao, caoMm: cao, moTa }, { loai: "doan", chu: `Hình ${++soHinh}. ${moTa}`, nghieng: true, giua: true, co: 12 }];
  };
  const xaChu = kq.xa.map((x) => x.ten.replace(/^(Phường|Xã|Thị trấn) /, (t) => t.toLowerCase())).join(", ");
  // tên cơ quan khác mẫu gốc thì dùng đúng chữ người dùng đã nhập
  const coQuan = !mau || mau.coQuan === MAU_GOC.coQuan ? "Sở Nông nghiệp và Môi trường" : mau.coQuan.split("\n").map((x) => x.trim()).filter(Boolean).join(" ");
  const k: Khoi[] = mau ? [
    ...khoiDau(mau, mau.trichYeu.trim() || `Hiện trạng khu vực ${kq.ten}`, tt.luc),
    ...(mau.canCu.trim() ? [{ loai: "doan", chu: `Thực hiện ${mau.canCu.trim().replace(/[.;,]+$/, "")}.` } as Khoi] : []),
    { loai: "doan", chu: `Căn cứ chức năng, nhiệm vụ được giao và kết quả đối chiếu trên bản đồ, ${coQuan} báo cáo hiện trạng khu vực ${kq.ten}${xaChu ? ` tại ${xaChu}` : ""} như sau:` },
    { loai: "doan", chu: "1. Vị trí, ranh giới và diện tích", de: 1, dam: true },
    { loai: "doan", chu: `Ranh giới lấy từ ${tt.nguonRanh}; gồm ${kq.soVung} vùng; hệ tọa độ tính toán ${tenHe(tt.he)}.` },
    { loai: "doan", chu: `Tổng diện tích theo ranh giới: ${m2(kq.dienTich)} m² (${ha(kq.dienTich)} ha).` },
  ] : [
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
  k.push(...hinh(VI_TRI, `Vị trí khu vực ${kq.ten} (màu đỏ)${xaChu ? ` trong địa giới ${xaChu}` : ""}`, mau ? 95 : 130));
  kq.nguon.forEach((n, i) => {
    k.push({ loai: "doan", chu: `${i + 2}. ${n.ten}`, de: 1, dam: true });
    if (!n.nhom.length) k.push({ loai: "doan", chu: "Bản đồ này không có dữ liệu trong ranh khu vực." });
    else if (n.nhom.every((x) => x.dienTich === 0) && n.lo.every((x) => !x.ca)) {
      // chỉ có điểm (mỏ chưa có ranh): không có diện tích để lập bảng
      k.push({ loai: "bang", cot: [8, 122, 30], dau: ["", "Loại", "Số điểm"], dong: n.nhom.map((x) => [{ chu: "", nen: x.mau === "none" ? "#FFFFFF" : x.mau }, x.nhan, { chu: f(x.soLo, 0), phai: true }]) }, ...bangKhu(n));
    } else {
      const cong = n.nhom.reduce((s, x) => s + x.dienTich, 0) + (n.khong > 0.05 ? n.khong : 0);
      k.push({
        loai: "bang", cot: [8, 74, 16, 32, 30], dau: ["", "Loại", n.cot.includes("MA") ? "Số khu" : "Số lô", "Diện tích (ha)", "Tỷ lệ"],
        dong: [...n.nhom.map((x) => [{ chu: "", nen: x.mau === "none" ? "#FFFFFF" : x.mau }, x.nhan, { chu: f(x.soLo, 0), phai: true }, { chu: ha(x.dienTich), phai: true }, { chu: pt(x.dienTich, kq.dienTich), phai: true }]), ...(n.khong > 0.05 ? [["", "Không có dữ liệu trên bản đồ này", "", { chu: ha(n.khong), phai: true }, { chu: pt(n.khong, kq.dienTich), phai: true }]] : [])],
        cuoi: ["", "Cộng", "", { chu: ha(cong), phai: true }, { chu: pt(cong, kq.dienTich), phai: true }],
      });
      if (kq.xa.length > 1)
        k.push(
          { loai: "doan", chu: "Chia theo xã, phường (ha):", giuVoiSau: true },
          { loai: "bang", cot: [46, 84, 30], dau: ["Xã, phường", "Loại", "Diện tích (ha)"], dong: kq.xa.flatMap((x) => n.nhom.filter((g) => (g.theoXa[x.ten] ?? 0) > 0.5).map((g) => [x.ten, g.nhan, { chu: ha(g.theoXa[x.ten]!), phai: true }])) },
        );
      if (ghiChuNguon(n)) k.push({ loai: "doan", chu: ghiChuNguon(n) });
      k.push(...bangKhu(n), ...hinh(n.ma, `${n.ten} trong ranh khu vực (đường đỏ là ranh; màu theo bảng trên)`, 190));
    }
    k.push({ loai: "doan", chu: `Nguồn: ${n.moTa}`, nghieng: true, co: mau ? 12 : 11 });
  });
  k.push({ loai: "doan", chu: `${kq.nguon.length + 2}. Cách tính và lưu ý`, de: 1, dam: true }, ...luuY(kq, tt).map((s): Khoi => ({ loai: "doan", chu: `- ${s}` })));
  if (mau) {
    const noi = mau.noiDeNghi.trim();
    k.push({ loai: "doan", chu: `Trên đây là báo cáo hiện trạng khu vực ${kq.ten}${noi ? `. Đề nghị ${noi} xem xét, tổng hợp` : ` của ${coQuan}`}./.` }, ...khoiKy(mau));
  }
  return ghiDocx(k, { tieuDe: `Báo cáo hiện trạng — ${kq.ten}`, taoLuc: tt.luc, hanhChinh: !!mau });
}
