/**
 * Báo cáo phân tích bản đồ rừng (Excel): cấu trúc dữ liệu, thống kê 03 loại rừng, hiện trạng, bảng chéo, biến động
 * quy hoạch, theo huyện, danh sách cần kiểm tra, đối chiếu hình học. Chỉ thống kê số liệu — KHÔNG kết luận vi phạm.
 */
import ExcelJS from "exceljs";
import { NHOM_A, NHOM_B, TEN_VAN_DE, moTaTap, type CauHinhRung, type DongThongKe, type KetQuaRung, type LoaiVanDe } from "./phan-tich";

export interface DoiChieuHinhHoc {
  /** Dung sai lệch diện tích (%) và ngưỡng mảnh nhỏ (m²) người dùng nhập — tham số lọc hiển thị, không phải tiêu chí pháp lý. */
  nguongLechPhanTram: number;
  nguongNhoM2: number;
  soDoiTuong: number;
  loi: { stt: number; lyDo: string }[];
  nho: { stt: number; dienTichM2: number }[];
  lech: { stt: number; thuocTinhHa: number; hinhHocHa: number }[];
  /** Tổng diện tích hình học (ha) theo nhóm A/B */
  theoNhom: Record<string, number>;
  /** Số đối tượng theo kiểu hình học (POLYGON, MULTIPOLYGON, LINESTRING…; "" = không có hình học) */
  kieuHinhHoc: Record<string, number>;
}

export interface ThongTinBaoCaoRung {
  tenTep: string;
  ngay: string;
  heKhaiTrongTep: string;
  heXacNhan: string;
  soTruong: number;
  kieuHinhHoc: string;
  tenTruong: { nguonGoc: string | null };
}

const VIEN: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
const GHI_CHU = "Báo cáo thống kê theo thuộc tính và hình học của dữ liệu bản đồ; không kết luận vi phạm pháp luật. Mã loại rừng theo cấu hình người dùng xác nhận (xem trang Cấu trúc dữ liệu).";

function bang(ws: ExcelJS.Worksheet, hang: number, cot: string[], dong: (string | number | null)[][], rong?: number[]) {
  const r = ws.getRow(hang);
  cot.forEach((t, i) => {
    const c = r.getCell(i + 1);
    c.value = t;
    c.font = { bold: true };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE3F0E4" } };
    c.border = VIEN;
  });
  r.height = 30;
  dong.forEach((d, i) => d.forEach((v, j) => {
    const c = ws.getCell(hang + 1 + i, j + 1);
    c.value = v;
    c.border = VIEN;
    if (typeof v === "number" && !Number.isInteger(v)) c.numFmt = "#,##0.00";
    else if (typeof v === "number") c.numFmt = "#,##0";
    c.alignment = { vertical: "top", wrapText: typeof v === "string" };
  }));
  rong?.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  return hang + 1 + dong.length;
}

function tieuDe(ws: ExcelJS.Worksheet, s: string) {
  ws.getCell("A1").value = s;
  ws.getCell("A1").font = { bold: true, size: 13 };
  ws.getCell("A2").value = GHI_CHU;
  ws.getCell("A2").font = { italic: true, size: 9 };
}

const ha = (x: number) => Math.round(x * 100) / 100;
const pt = (x: number, tong: number) => (tong > 0 ? Math.round((x / tong) * 10000) / 100 : 0);

export const xuatBaoCaoRung = async (...v: Parameters<typeof lapSoBaoCaoRung>): Promise<Uint8Array> => new Uint8Array(await lapSoBaoCaoRung(...v).xlsx.writeBuffer());

/** Các trang số liệu của báo cáo; bản Excel và bản PDF cùng lấy từ đây nên luôn cùng số. */
export function lapSoBaoCaoRung(kq: KetQuaRung, ch: CauHinhRung, tt: ThongTinBaoCaoRung, hh?: DoiChieuHinhHoc | null): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "GIS Sơn La";
  const tongLN = kq.nhomA.A1.dienTich + kq.nhomA.A2.dienTich + kq.nhomA.A3.dienTich;
  const vanDe = (Object.keys(kq.demVanDe) as LoaiVanDe[]).filter((k) => kq.demVanDe[k]);

  // 1. Cấu trúc dữ liệu (bảng phân tích ban đầu)
  let ws = wb.addWorksheet("Cấu trúc dữ liệu");
  tieuDe(ws, "BẢNG PHÂN TÍCH CẤU TRÚC DỮ LIỆU BẢN ĐỒ RỪNG");
  bang(ws, 4, ["TT", "Nội dung", "Kết quả"], [
    [1, "Tệp / bảng", `${tt.tenTep} — đọc ngày ${tt.ngay}`],
    [2, "Số bản ghi", `${kq.tongBanGhi.toLocaleString("vi-VN")} bản ghi trong .DAT; ${kq.soDaXoa.toLocaleString("vi-VN")} đã xóa (chưa Pack); ${kq.hopLe.so.toLocaleString("vi-VN")} hợp lệ`],
    [3, "Kiểu hình học", tt.kieuHinhHoc],
    [4, "Hệ tọa độ", `Khai trong tệp: ${tt.heKhaiTrongTep}. Dùng: ${tt.heXacNhan}`],
    [5, "Số trường thuộc tính", tt.soTruong],
    [6, "Trường quy hoạch 03 loại rừng", `${ch.truong3LR}: ${NHOM_A.map((n) => `${n.nhan} = ${moTaTap(ch.maA[n.ma])}`).join("; ")}; ngoài quy hoạch = ${moTaTap(ch.maNgoaiQH)}${ch.truongSoSanh ? `. So sánh với ${ch.truongSoSanh}` : ""}`],
    [7, "Trường hiện trạng", ch.truongHT ? `${ch.truongHT}: ${NHOM_B.map((n) => `${n.nhan} = ${moTaTap(ch.maB[n.ma])}`).join("; ")}; đất chưa có rừng/khác = ${moTaTap(ch.maChuaCoRung)}` : "Chưa khai báo"],
    [8, "Trường nguồn gốc rừng", tt.tenTruong.nguonGoc ?? "Không dùng để phân loại"],
    [9, "Trường diện tích thuộc tính", ch.truongDienTich ? `${ch.truongDienTich}: tổng ${ha(kq.hopLe.dienTich).toLocaleString("vi-VN")} ha` : "Không có"],
    [10, "Dữ liệu cần kiểm tra", vanDe.length ? vanDe.map((k) => `${TEN_VAN_DE[k]}: ${kq.demVanDe[k]}`).join("; ") : "Không phát hiện"],
    [11, "Căn cứ xác nhận mã", ch.canCu],
  ], [6, 32, 110]);

  // 2. 03 loại rừng
  ws = wb.addWorksheet("03 loại rừng");
  tieuDe(ws, "THỐNG KÊ DIỆN TÍCH THEO QUY HOẠCH 03 LOẠI RỪNG (theo diện tích thuộc tính)");
  const dA = (ten: string, d: DongThongKe, laLN: boolean): (string | number)[] => [ten, d.so, ha(d.dienTich), laLN ? pt(d.dienTich, tongLN) : "", pt(d.dienTich, kq.hopLe.dienTich), hh ? ha(hh.theoNhom[ten] ?? 0) : ""];
  let h = bang(ws, 4, ["Nhóm", "Số lô", "Diện tích (ha)", "% so với đất quy hoạch lâm nghiệp (A1+A2+A3)", "% so với tổng", "Diện tích hình học (ha)"], [
    ...NHOM_A.map((n) => dA(`${n.ma} – ${n.nhan}`, kq.nhomA[n.ma], true)),
    ["Cộng A1+A2+A3", kq.nhomA.A1.so + kq.nhomA.A2.so + kq.nhomA.A3.so, ha(tongLN), 100, pt(tongLN, kq.hopLe.dienTich), hh ? ha(NHOM_A.reduce((s, n) => s + (hh.theoNhom[`${n.ma} – ${n.nhan}`] ?? 0), 0)) : ""],
    dA("Ngoài quy hoạch 03 loại rừng", kq.nhomA.ngoaiQH, false),
    dA("Chưa xác định / chờ kiểm tra", kq.nhomA.choKiemTra, false),
    ["Tổng (bản ghi hợp lệ)", kq.hopLe.so, ha(kq.hopLe.dienTich), "", 100, ""],
  ], [36, 12, 18, 24, 14, 20]);
  ws.getCell(h + 1, 1).value = "Mỗi lô thuộc đúng một nhóm (không tính hai lần): tổng các dòng trên bằng tổng bản ghi hợp lệ.";

  // 3. Hiện trạng
  ws = wb.addWorksheet("Hiện trạng");
  tieuDe(ws, "THỐNG KÊ RỪNG TỰ NHIÊN, RỪNG TRỒNG");
  bang(ws, 4, ["Nhóm", "Số lô", "Diện tích (ha)", "% so với tổng", "Diện tích hình học (ha)"], [
    ...NHOM_B.map((n) => [`${n.ma} – ${n.nhan}`, kq.nhomB[n.ma].so, ha(kq.nhomB[n.ma].dienTich), pt(kq.nhomB[n.ma].dienTich, kq.hopLe.dienTich), hh ? ha(hh.theoNhom[`${n.ma} – ${n.nhan}`] ?? 0) : ""]),
    ["Đất chưa có rừng / đất khác", kq.nhomB.chuaCoRung.so, ha(kq.nhomB.chuaCoRung.dienTich), pt(kq.nhomB.chuaCoRung.dienTich, kq.hopLe.dienTich), ""],
    ["Chưa xác định / chờ kiểm tra", kq.nhomB.choKiemTra.so, ha(kq.nhomB.choKiemTra.dienTich), pt(kq.nhomB.choKiemTra.dienTich, kq.hopLe.dienTich), ""],
    ["Tổng", kq.hopLe.so, ha(kq.hopLe.dienTich), 100, ""],
  ], [36, 12, 18, 14, 20]);

  // 4. Bảng chéo
  ws = wb.addWorksheet("Chéo QH × hiện trạng");
  tieuDe(ws, "BẢNG CHÉO QUY HOẠCH 03 LOẠI RỪNG × HIỆN TRẠNG (diện tích ha / số lô)");
  const tenA: Record<string, string> = { A1: "A1 Đặc dụng", A2: "A2 Phòng hộ", A3: "A3 Sản xuất", ngoaiQH: "Ngoài QH", choKiemTra: "Chờ kiểm tra" };
  const tenB: Record<string, string> = { B1: "B1 Tự nhiên", B2: "B2 Trồng", chuaCoRung: "Chưa có rừng/khác", choKiemTra: "Chờ kiểm tra", "-": "—" };
  const cotB = Object.keys(tenB).filter((b) => Object.keys(kq.cheoAB).some((k) => k.endsWith(`|${b}`)));
  bang(ws, 4, ["Quy hoạch \\ Hiện trạng", ...cotB.map((b) => tenB[b]!)], Object.keys(tenA).map((a) => [tenA[a]!, ...cotB.map((b) => { const d = kq.cheoAB[`${a}|${b}`]; return d ? `${ha(d.dienTich).toLocaleString("vi-VN")} ha / ${d.so} lô` : ""; })]), [24, ...cotB.map(() => 24)]);

  // 5. Biến động quy hoạch
  if (ch.truongSoSanh) {
    ws = wb.addWorksheet("Biến động QH");
    tieuDe(ws, `BIẾN ĐỘNG GIÁ TRỊ ${ch.truongSoSanh} → ${ch.truong3LR}`);
    bang(ws, 4, [`${ch.truongSoSanh} (cũ)`, `${ch.truong3LR} (mới)`, "Số lô", "Diện tích (ha)", "Thay đổi"], Object.entries(kq.bienDong).sort(([a], [b]) => a.localeCompare(b)).map(([k, d]) => { const [cu, moi] = k.split("→"); return [cu!, moi!, d.so, ha(d.dienTich), cu === moi ? "Không đổi" : "Thay đổi"]; }), [18, 18, 12, 18, 14]);
  }

  // 6. Theo huyện
  const huyen = Object.keys(kq.theoHuyen);
  if (huyen.length) {
    ws = wb.addWorksheet("Theo huyện");
    tieuDe(ws, "DIỆN TÍCH 03 LOẠI RỪNG THEO HUYỆN (ha)");
    const cot = ["A1", "A2", "A3", "ngoaiQH", "choKiemTra"];
    bang(ws, 4, ["Huyện", ...cot.map((c) => tenA[c]!), "Cộng"], huyen.sort().map((t) => [t, ...cot.map((c) => ha(kq.theoHuyen[t]![c]?.dienTich ?? 0)), ha(cot.reduce((s, c) => s + (kq.theoHuyen[t]![c]?.dienTich ?? 0), 0))]), [22, 14, 14, 14, 14, 14, 14]);
  }

  // 7. Cần kiểm tra
  ws = wb.addWorksheet("Cần kiểm tra");
  tieuDe(ws, "DANH SÁCH BẢN GHI CẦN KIỂM TRA");
  const dsVD: (string | number)[][] = kq.vanDe.map((v) => [v.stt, TEN_VAN_DE[v.loai], v.chiTiet]);
  if (hh) for (const l of hh.loi) dsVD.push([l.stt, "Hình học không hợp lệ (GEOS)", l.lyDo]);
  if (hh) for (const n of hh.nho) dsVD.push([n.stt, `Vùng nhỏ hơn ${hh.nguongNhoM2} m² (có thể là mảnh vụn sát ranh)`, `${Math.round(n.dienTichM2 * 100) / 100} m²`]);
  bang(ws, 4, ["STT bản ghi (ROWID MapInfo)", "Vấn đề", "Chi tiết"], dsVD.slice(0, 100000), [16, 60, 60]);
  if (kq.vanDe.length < Object.values(kq.demVanDe).reduce((s, n) => s + n, 0) - kq.demVanDe["da-xoa"]) ws.getCell(3, 1).value = `Danh sách bị cắt ở ${kq.vanDe.length} dòng — xem số đếm đủ ở trang Cấu trúc dữ liệu.`;

  // 8. Đối chiếu diện tích
  if (hh) {
    ws = wb.addWorksheet("Đối chiếu diện tích");
    tieuDe(ws, `LÔ LỆCH DIỆN TÍCH THUỘC TÍNH SO VỚI HÌNH HỌC QUÁ ${hh.nguongLechPhanTram}% (ngưỡng lọc do người dùng nhập)`);
    bang(ws, 4, ["STT bản ghi", "Diện tích thuộc tính (ha)", "Diện tích hình học (ha)", "Chênh (ha)", "Chênh (%)"], hh.lech.slice(0, 100000).map((l) => [l.stt, l.thuocTinhHa, Math.round(l.hinhHocHa * 10000) / 10000, Math.round((l.hinhHocHa - l.thuocTinhHa) * 10000) / 10000, l.thuocTinhHa ? Math.round(((l.hinhHocHa - l.thuocTinhHa) / l.thuocTinhHa) * 10000) / 100 : ""]), [14, 22, 22, 14, 12]);
  }
  return wb;
}
