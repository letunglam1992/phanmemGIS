/** Excel: thống kê thu hồi (theo thửa, chủ, loại đất), so hai phiên bản ranh, tệp nhập cho phần mềm GPMB. Dòng tổng dùng công thức. */
import ExcelJS from "exceljs";
import { tenHe, type HeToaDo } from "../he-toa-do";
import { gomThuHoi, type DongThuHoi, type KetQuaSoRanh, type KetQuaThuHoi } from "../phan-tich/thu-hoi";

const VIEN: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
export interface ThongTinThu { duAn: string; lopThua: string; lopRanh: string; he: HeToaDo; boManh: number; le: number; ngay: string }
type Gt = string | number | null;
const dang = (le: number) => (le ? `#,##0.${"0".repeat(le)}` : "#,##0");

/** Bảng từ dòng 4; `tong`: cột (từ 0) có công thức SUM. `cong`: công thức từng dòng theo số hàng. */
function bang(wb: ExcelJS.Workbook, ten: string, tieuDe: string, phu: string, cot: [string, number, string?][], dong: Gt[][], tong: number[], cong: Record<number, (h: number) => string> = {}) {
  const ws = wb.addWorksheet(ten, { pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "4:4" } });
  ws.getCell("A1").value = tieuDe;
  ws.getCell("A1").font = { bold: true, size: 13 };
  ws.getCell("A2").value = phu;
  const chu = (i: number) => ws.getColumn(i + 1).letter, dau = ws.getRow(4), CUOI = 4 + dong.length;
  cot.forEach(([t, w, f], i) => {
    const c = dau.getCell(i + 1);
    c.value = t;
    c.font = { bold: true };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF6" } };
    ws.getColumn(i + 1).width = w;
    if (f) ws.getColumn(i + 1).numFmt = f;
  });
  dau.height = 34;
  dong.forEach((r, i) => {
    const h = 5 + i;
    ws.getRow(h).values = r.map((v, j) => (cong[j] && typeof v === "number" ? { formula: cong[j]!(h), result: v } : v)) as ExcelJS.CellValue[];
  });
  if (dong.length) {
    const t = ws.getRow(CUOI + 1);
    t.getCell(2).value = "Tổng";
    for (const j of tong) t.getCell(j + 1).value = { formula: `SUM(${chu(j)}5:${chu(j)}${CUOI})`, result: Number(dong.reduce((s, r) => s + (Number(r[j]) || 0), 0).toFixed(4)) };
    t.font = { bold: true };
  }
  for (let h = 4; h <= CUOI + (dong.length ? 1 : 0); h++) for (let i = 1; i <= cot.length; i++) ws.getRow(h).getCell(i).border = VIEN;
  ws.views = [{ state: "frozen", ySplit: 4 }];
  return ws;
}
function trangDau(wb: ExcelJS.Workbook, tieuDe: string, dong: [string, Gt, string?][]) {
  const ws = wb.addWorksheet("Tổng hợp");
  ws.getCell("A1").value = tieuDe;
  ws.getCell("A1").font = { bold: true, size: 14 };
  dong.forEach(([t, v, f], i) => {
    const r = ws.getRow(3 + i);
    r.getCell(1).value = t;
    r.getCell(2).value = v;
    r.getCell(2).alignment = { horizontal: "left", wrapText: true, vertical: "top" };
    r.getCell(1).alignment = { wrapText: true, vertical: "top" };
    if (f) r.getCell(2).numFmt = f;
  });
  ws.getColumn(1).width = 52;
  ws.getColumn(2).width = 70;
}
const LUU_Y = "Diện tích đo trên bản vẽ, làm tròn từng thửa rồi cộng. Không quy đổi theo diện tích hồ sơ.";

export async function xuatThuHoiExcel(kq: KetQuaThuHoi, tt: ThongTinThu): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook(), f = dang(tt.le), g = "#,##0.0000";
  wb.creator = "GIS Sơn La";
  const s = (k: "dtDo" | "thu" | "con") => Number(kq.dong.reduce((a, r) => a + r[k], 0).toFixed(tt.le));
  const phu = `Ranh: ${tt.lopRanh} · Hệ tọa độ: ${tenHe(tt.he)}`;
  trangDau(wb, "THỐNG KÊ DIỆN TÍCH THU HỒI", [
    ["Dự án", tt.duAn], ["Lớp thửa đất", tt.lopThua], ["Ranh dự án", tt.lopRanh], ["Hệ tọa độ tính diện tích", tenHe(tt.he)], ["Ngày lập", tt.ngay],
    ["Số thửa trong ranh / số thửa của lớp", `${kq.dong.length} / ${kq.soThua}`],
    ["Số thửa thu hồi toàn bộ", kq.dong.filter((r) => r.trang === "toan-bo").length],
    ["Số thửa thu hồi một phần", kq.dong.filter((r) => r.trang === "mot-phan").length],
    ["Tổng diện tích thu hồi (m²)", s("thu"), f], ["Tổng diện tích còn lại của các thửa đó (m²)", s("con"), f],
    ["Diện tích ranh dự án (m²)", Number(kq.dtRanh.toFixed(tt.le)), f],
    ["Phần ranh dự án chưa có thửa nào (m²)", Number(kq.ngoaiThua.toFixed(tt.le)), f],
    ["Phần tính trùng do thửa chồng nhau (m²)", Number(kq.chongThua.toFixed(tt.le)), f],
    ["Mảnh nhỏ đã bỏ qua", `${kq.vun.so} mảnh, tổng ${kq.vun.dt.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} m² (mỗi mảnh không quá ${tt.boManh.toLocaleString("vi-VN")} m²)`],
    ["Cách tính", LUU_Y], ...kq.ghiChu.map((c): [string, Gt] => ["Lưu ý", c]),
  ]);
  bang(wb, "Theo thửa", "DIỆN TÍCH THU HỒI THEO THỬA", phu,
    [["STT", 6], ["Tờ bản đồ", 10], ["Số thửa", 10], ["Nhãn trên bản vẽ", 20], ["Chủ sử dụng", 28], ["Loại đất", 10], ["Diện tích theo hồ sơ (m²)", 14, f], ["Diện tích đo (m²)", 14, f], ["Diện tích thu hồi (m²)", 14, f], ["Diện tích còn lại (m²)", 14, f], ["Tỷ lệ thu hồi (%)", 10, "0.00"], ["Số mảnh còn lại", 10], ["Thu hồi", 12]],
    kq.dong.map((r, i) => [i + 1, r.to, r.thua, r.nhan, r.chu, r.loai, r.dtHoSo, r.dtDo, r.thu, r.con, r.dtDo ? (r.thu / r.dtDo) * 100 : 0, r.manhCon || null, r.trang === "toan-bo" ? "Toàn bộ" : "Một phần"]),
    [7, 8, 9], { 9: (h) => `H${h}-I${h}`, 10: (h) => `IF(H${h}=0,0,I${h}/H${h}*100)` });
  for (const [k, ten, td, c] of [["chu", "Theo chủ sử dụng", "THEO CHỦ SỬ DỤNG", "E"], ["loai", "Theo loại đất", "THEO LOẠI ĐẤT", "F"]] as const) {
    const n = gomThuHoi(kq.dong, k, tt.le), cuoi = 4 + kq.dong.length, vung = (x: string) => `'Theo thửa'!$${x}$5:$${x}$${cuoi}`;
    // ô trống không so được bằng SUMIF theo ô: nhóm chưa có tên ghi số trực tiếp
    const tong = (x: string) => (h: number) => (n[h - 5]!.ten ? `SUMIF(${vung(c)},B${h},${vung(x)})` : `SUMIF(${vung(c)},"",${vung(x)})`);
    bang(wb, ten, `DIỆN TÍCH THU HỒI ${td}`, `${phu}. ${k === "chu" ? "Gộp theo tên ghi trên bản vẽ: hai người trùng tên bị gộp chung." : ""}`,
      [["STT", 6], [k === "chu" ? "Chủ sử dụng" : "Loại đất", 34], ["Số thửa", 10], ["Trong đó thu hồi toàn bộ", 12], ["Diện tích đo (m²)", 16, f], ["Diện tích thu hồi (m²)", 16, f], ["Diện tích thu hồi (ha)", 16, g], ["Diện tích còn lại (m²)", 16, f]],
      n.map((r, i) => [i + 1, r.ten || "(chưa ghi)", r.soThua, r.toanBo, r.dtDo, r.thu, r.thu / 1e4, r.con]), [2, 3, 4, 5, 6, 7],
      { 4: tong("H"), 5: tong("I"), 6: (h) => `F${h}/10000`, 7: tong("J") });
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export async function xuatSoRanhExcel(kq: KetQuaSoRanh, tt: ThongTinThu & { lopCu: string }): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook(), f = dang(tt.le), r = (v: number) => Number(v.toFixed(tt.le));
  wb.creator = "GIS Sơn La";
  const phu = `Ranh cũ: ${tt.lopCu} · Ranh mới: ${tt.lopRanh} · Hệ tọa độ: ${tenHe(tt.he)}`;
  trangDau(wb, "SO SÁNH HAI PHIÊN BẢN RANH DỰ ÁN", [
    ["Dự án", tt.duAn], ["Ranh cũ", tt.lopCu], ["Ranh mới", tt.lopRanh], ["Hệ tọa độ tính diện tích", tenHe(tt.he)], ["Ngày lập", tt.ngay],
    ["Diện tích ranh cũ (m²)", r(kq.dtCu), f], ["Diện tích ranh mới (m²)", r(kq.dtMoi), f], ["Giữ nguyên (m²)", r(kq.giu), f], ["Thêm vào (m²)", r(kq.them), f], ["Đưa ra ngoài (m²)", r(kq.bot), f],
    ["Tăng (+) / giảm (-) (m²)", r(kq.dtMoi - kq.dtCu), `+${f};-${f};0`],
    ["Mảnh nhỏ không đưa vào danh sách", `${kq.vun.so} mảnh, tổng ${kq.vun.dt.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} m² (vẫn nằm trong số diện tích ở trên)`],
    ...kq.ghiChu.map((c): [string, Gt] => ["Lưu ý", c]),
  ]);
  bang(wb, "Phần thêm, bớt", "CÁC PHẦN THÊM VÀO, ĐƯA RA NGOÀI", phu, [["STT", 6], ["Phần đất", 24], ["Biến động", 16], ["Diện tích (m²)", 18, f]],
    [...kq.lop.them, ...kq.lop.bot].map((d, i) => [i + 1, d.nhan ?? "", d.thuocTinh.bien_dong === "Thêm" ? "Thêm vào" : "Đưa ra ngoài", r(Number(d.thuocTinh.dien_tich_m2))]), [3]);
  if (kq.thua) bang(wb, "Thửa thay đổi", "THỬA ĐẤT CÓ DIỆN TÍCH TRONG RANH THAY ĐỔI", phu,
    [["STT", 6], ["Tờ bản đồ", 10], ["Số thửa", 10], ["Nhãn trên bản vẽ", 20], ["Chủ sử dụng", 28], ["Loại đất", 10], ["Trong ranh cũ (m²)", 15, f], ["Trong ranh mới (m²)", 15, f], ["Tăng (+) / giảm (-) (m²)", 15, `+${f};-${f};0`]],
    kq.thua.map((x, i) => [i + 1, x.to, x.thua, x.nhan, x.chu, x.loai, x.cu, x.moi, x.lech]), [6, 7, 8], { 8: (h) => `H${h}-G${h}` });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Tệp nhập hồ sơ của phần mềm GPMB Sơn La (trang Ho, Thua). Mã hộ đặt theo tên chủ; ô chưa có thì để trống cho cán bộ điền. */
export async function xuatNhapGpmb(dong: DongThuHoi[]): Promise<{ u8: Uint8Array; soHo: number; thieu: { chu: number; to: number; thua: number; loai: number } }> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "GIS Sơn La";
  const ma = new Map<string, string>();
  for (const r of dong) if (r.chu && !ma.has(r.chu)) ma.set(r.chu, `H${String(ma.size + 1).padStart(2, "0")}`);
  const ho = wb.addWorksheet("Ho"), th = wb.addWorksheet("Thua");
  ho.columns = [["Mã hộ *", 10], ["Họ tên / tên tổ chức *", 28], ["Loại đối tượng", 16], ["Địa chỉ", 30], ["Số định danh / CCCD", 18], ["Điện thoại", 14], ["Khấu trừ nghĩa vụ tài chính (đồng)", 18], ["Đợt thu hồi", 12]].map(([header, width]) => ({ header: header as string, width: width as number }));
  th.columns = [["Mã hộ *", 10], ["Tờ bản đồ *", 10], ["Số thửa *", 10], ["Loại đất (mã) *", 12], ["DT thửa (m²)", 12], ["DT thu hồi (m²) *", 14], ["Nguồn gốc sử dụng đất", 30], ["Tình trạng pháp lý", 20], ["Ghi chú", 24], ["Lý trình", 22], ["Tổ, thôn, bản nơi có thửa", 22]].map(([header, width]) => ({ header: header as string, width: width as number }));
  for (const [ten, m] of ma) ho.addRow([m, ten]);
  for (const r of dong) th.addRow([ma.get(r.chu) ?? null, r.to || null, r.thua || null, r.loai || null, r.dtHoSo ?? r.dtDo, r.thu, null, null, r.dtHoSo === null ? "DT thửa đo trên bản vẽ" : null]);
  for (const ws of [ho, th]) (ws.getRow(1).font = { bold: true }), (ws.getRow(1).alignment = { wrapText: true, vertical: "middle" }), (ws.views = [{ state: "frozen", ySplit: 1 }]);
  ho.getColumn(1).numFmt = "@";
  for (const i of [1, 2, 3]) th.getColumn(i).numFmt = "@";
  const thieu = (k: "chu" | "to" | "thua" | "loai") => dong.filter((r) => !r[k]).length;
  return { u8: new Uint8Array(await wb.xlsx.writeBuffer()), soHo: ma.size, thieu: { chu: thieu("chu"), to: thieu("to"), thua: thieu("thua"), loai: thieu("loai") } };
}
