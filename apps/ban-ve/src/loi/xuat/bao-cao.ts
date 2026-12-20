/**
 * Xuất bảng tọa độ và báo cáo kiểm tra chồng lấn ra Excel (exceljs) và PDF (pdf-lib + fontkit, phông Liberation Serif
 * nhúng — hiển thị đúng tiếng Việt). Số liệu ghi dạng số (không phải chữ) để tiếp tục tính trong Excel.
 */
import ExcelJS from "exceljs";
import { PDFDocument, rgb as mauPdf, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { MUC_DO, TEN_KET_QUA, type KetQuaChongLan, type ThongKe } from "../phan-tich/chong-lan";
import { dienTichVanh, chieuDai, type LopDuLieu } from "../kieu";
import { laHeDiaLy, tenHe, type HeToaDo } from "../he-toa-do";

const VIEN: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };

function tieuDeBang(ws: ExcelJS.Worksheet, hang: number, cot: string[]) {
  const r = ws.getRow(hang);
  cot.forEach((t, i) => {
    const c = r.getCell(i + 1);
    c.value = t;
    c.font = { bold: true };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF6" } };
    c.border = VIEN;
  });
  r.height = 32;
}

/** Bảng tọa độ các lớp: mỗi đỉnh một dòng; VN-2000 ghi X = Bắc, Y = Đông theo quy ước trắc địa. */
export async function xuatBangToaDo(dsLop: LopDuLieu[], soThapPhan = 3): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Bản vẽ – Tọa độ Sơn La";
  for (const lop of dsLop) {
    const ws = wb.addWorksheet(lop.ten.replace(/[\\/?*[\]:]/g, "_").slice(0, 31) || "Lop");
    const diaLy = lop.he ? laHeDiaLy(lop.he) : false;
    ws.getCell("A1").value = `BẢNG TỌA ĐỘ — ${lop.ten}`;
    ws.getCell("A1").font = { bold: true, size: 13 };
    ws.getCell("A2").value = `Hệ tọa độ: ${tenHe(lop.he)}${lop.tenTep ? ` · Nguồn: ${lop.tenTep}` : ""}`;
    const cot = ["STT", "Đối tượng", "Loại", "Tên điểm / đỉnh", diaLy ? "Vĩ độ (°)" : "X (m) — Bắc", diaLy ? "Kinh độ (°)" : "Y (m) — Đông", "Thuộc tính"];
    tieuDeBang(ws, 4, cot);
    let h = 5, stt = 0;
    const dinhDang = diaLy ? "0.00000000" : `0.${"0".repeat(soThapPhan)}`;
    for (const d of lop.doiTuong) {
      const vanh = [d.toaDo, ...(d.lo ?? [])];
      vanh.forEach((v, iv) =>
        v.forEach(([e, n], i) => {
          const r = ws.getRow(h++);
          r.values = [
            ++stt,
            d.nhan ?? d.id,
            { diem: "Điểm", duong: "Đường", vung: iv ? "Lỗ thủng" : "Vùng", chu: "Chữ" }[d.loai],
            d.loai === "diem" || d.loai === "chu" ? (d.nhan ?? "") : `${d.loai === "vung" ? "Đỉnh" : "Điểm"} ${i + 1}`,
            n,
            e,
            i === 0 && iv === 0 ? Object.entries(d.thuocTinh).filter(([k]) => k !== "dong").map(([k, v]) => `${k}: ${v}`).join("; ") : "",
          ];
          r.getCell(5).numFmt = dinhDang;
          r.getCell(6).numFmt = dinhDang;
          r.eachCell((c) => (c.border = VIEN));
        }),
      );
    }
    ws.columns.forEach((c, i) => (c.width = [6, 22, 10, 18, 16, 16, 50][i]));
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export interface ThongTinBaoCao {
  tenDuAn: string;
  he: HeToaDo;
  nguong: number;
  nguongDienTich: number;
  phamVi: string;
  dsLop: { ten: string; tenTep?: string; soDoiTuong: number }[];
  ngay: string;
}

const so = (v: number | undefined, d = 2) => (v === undefined ? "" : v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }));
const MUC_TEN = { cao: "Cần xử lý", "trung-binh": "Cần xem xét", thap: "Thông tin" } as const;

export async function xuatBaoCaoExcel(kq: KetQuaChongLan[], tk: ThongKe, tt: ThongTinBaoCao): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Bản vẽ – Tọa độ Sơn La";
  const ws = wb.addWorksheet("Tổng hợp");
  ws.getCell("A1").value = "BÁO CÁO KIỂM TRA CHỒNG LẤN, GIAO CẮT DỮ LIỆU KHÔNG GIAN";
  ws.getCell("A1").font = { bold: true, size: 14 };
  const dong: [string, string | number][] = [
    ["Dự án", tt.tenDuAn],
    ["Ngày kiểm tra", tt.ngay],
    ["Hệ tọa độ tính toán", tenHe(tt.he)],
    ["Ngưỡng sai số khoảng cách (m)", tt.nguong],
    ["Ngưỡng diện tích coi là sai số (m²)", tt.nguongDienTich],
    ["Phạm vi so sánh", tt.phamVi],
    ["Số cặp đối tượng đã xét", tk.soCap],
    ["Số kết quả", kq.length],
    ["Số đối tượng liên quan", tk.soDoiTuongLienQuan],
    ["Tổng diện tích giao theo cặp (m²)", Number(tk.tongDienTichChongLan.toFixed(4))],
    ["Tổng chiều dài trùng ranh / trùng đường (m)", Number(tk.tongChieuDaiTrung.toFixed(3))],
  ];
  dong.forEach(([k, v], i) => {
    ws.getCell(3 + i, 1).value = k;
    ws.getCell(3 + i, 1).font = { bold: true };
    ws.getCell(3 + i, 2).value = v;
  });
  let h = 4 + dong.length;
  ws.getCell(h, 1).value = "Thống kê theo loại";
  ws.getCell(h++, 1).font = { bold: true };
  for (const [k, v] of Object.entries(tk.theoLoai)) {
    ws.getCell(h, 1).value = TEN_KET_QUA[k as keyof typeof TEN_KET_QUA];
    ws.getCell(h++, 2).value = v;
  }
  h++;
  ws.getCell(h, 1).value = "Lớp dữ liệu tham gia";
  ws.getCell(h++, 1).font = { bold: true };
  for (const l of tt.dsLop) {
    ws.getCell(h, 1).value = l.ten;
    ws.getCell(h++, 2).value = `${l.soDoiTuong} đối tượng${l.tenTep ? ` — ${l.tenTep}` : ""}`;
  }
  for (const c of tk.canhBao) ws.getCell(++h, 1).value = `Lưu ý: ${c}`;
  ws.getColumn(1).width = 44;
  ws.getColumn(2).width = 60;

  const ct = wb.addWorksheet("Chi tiết");
  const cot = ["STT", "Mức", "Loại kết quả", "Lớp A", "Tệp A", "Đối tượng A", "Lớp B", "Tệp B", "Đối tượng B", "Diện tích giao (m²)", "% vùng A", "% vùng B", "Chiều dài (m)", "Khoảng cách (m)", "Số điểm giao", "Mô tả"];
  tieuDeBang(ct, 1, cot);
  kq.forEach((k, i) => {
    const r = ct.getRow(i + 2);
    r.values = [
      i + 1,
      MUC_TEN[MUC_DO[k.loai]],
      TEN_KET_QUA[k.loai],
      k.a.tenLop,
      k.a.tenTep,
      k.a.nhan || k.a.doiTuongId,
      k.b.tenLop,
      k.b.tenTep,
      k.b.nhan || k.b.doiTuongId,
      k.dienTich ?? null,
      k.tyLeA !== undefined && k.a.loai === "vung" ? k.tyLeA : null,
      k.tyLeB !== undefined ? k.tyLeB : null,
      k.chieuDai ?? null,
      k.khoangCach ?? null,
      k.soDiemGiao ?? null,
      k.moTa,
    ];
    r.getCell(10).numFmt = "#,##0.0000";
    r.getCell(11).numFmt = "0.00%";
    r.getCell(12).numFmt = "0.00%";
    r.getCell(13).numFmt = "#,##0.000";
    r.getCell(14).numFmt = "0.000";
    r.eachCell((c) => (c.border = VIEN));
  });
  ct.columns.forEach((c, i) => (c.width = [5, 12, 30, 16, 18, 16, 16, 18, 16, 14, 9, 9, 12, 12, 9, 60][i]));
  ct.views = [{ state: "frozen", ySplit: 1 }];

  const td = wb.addWorksheet("Tọa độ phần chồng lấn");
  tieuDeBang(td, 1, ["STT kết quả", "Phần", "Đỉnh", "X (m) — Bắc", "Y (m) — Đông"]);
  let r = 2;
  kq.forEach((k, i) => {
    if (!k.hinh || k.hinh.loai !== "vung") return;
    k.hinh.phan.forEach((p, j) =>
      p.ngoai.forEach(([e, n], m) => {
        td.getRow(r++).values = [i + 1, j + 1, m + 1, n, e];
        td.getRow(r - 1).getCell(4).numFmt = "0.000";
        td.getRow(r - 1).getCell(5).numFmt = "0.000";
      }),
    );
  });
  td.columns.forEach((c) => (c.width = 16));
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** PDF báo cáo khổ A4 ngang. `phong`: byte TTF thường và đậm (hỗ trợ tiếng Việt). `anhBanDo`: PNG ảnh bản đồ (tùy chọn). */
export async function xuatBaoCaoPdf(kq: KetQuaChongLan[], tk: ThongKe, tt: ThongTinBaoCao, phong: { thuong: Uint8Array; dam: Uint8Array }, anhBanDo?: Uint8Array): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const f = await pdf.embedFont(phong.thuong, { subset: true });
  const fb = await pdf.embedFont(phong.dam, { subset: true });
  pdf.setTitle(`Báo cáo kiểm tra chồng lấn — ${tt.tenDuAn}`);
  pdf.setCreator("Bản vẽ – Tọa độ Sơn La");
  const W = 841.89, H = 595.28, L = 36;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - 40;
  const viet = (s: string, x: number, size = 10, font: PDFFont = f, mau = mauPdf(0, 0, 0)) => page.drawText(s, { x, y, size, font, color: mau });
  const ngat = (s: string, font: PDFFont, size: number, rong: number): string[] => {
    const tu = s.split(/\s+/);
    const dong: string[] = [];
    let cur = "";
    for (const t of tu) {
      const thu = cur ? `${cur} ${t}` : t;
      if (font.widthOfTextAtSize(thu, size) > rong && cur) {
        dong.push(cur);
        cur = t;
      } else cur = thu;
    }
    if (cur) dong.push(cur);
    return dong.length ? dong : [""];
  };
  const trangMoi = () => {
    page = pdf.addPage([W, H]);
    y = H - 40;
  };
  viet("BÁO CÁO KIỂM TRA CHỒNG LẤN, GIAO CẮT DỮ LIỆU KHÔNG GIAN", L, 15, fb);
  y -= 22;
  for (const [k, v] of [
    ["Dự án", tt.tenDuAn],
    ["Ngày kiểm tra", tt.ngay],
    ["Hệ tọa độ tính toán", tenHe(tt.he)],
    ["Ngưỡng sai số", `${tt.nguong} m; diện tích ≤ ${tt.nguongDienTich} m² coi là sai số`],
    ["Phạm vi", tt.phamVi],
    ["Lớp tham gia", tt.dsLop.map((l) => `${l.ten} (${l.soDoiTuong})`).join("; ")],
    ["Kết quả", `${kq.length} trường hợp / ${tk.soCap} cặp đã xét; ${tk.soDoiTuongLienQuan} đối tượng liên quan; tổng diện tích giao ${so(tk.tongDienTichChongLan)} m²; tổng chiều dài trùng ${so(tk.tongChieuDaiTrung)} m`],
  ] as const) {
    viet(`${k}:`, L, 10, fb);
    for (const d of ngat(v, f, 10, W - L * 2 - 130)) {
      viet(d, L + 130, 10);
      y -= 14;
    }
  }
  y -= 4;
  const theoLoai = Object.entries(tk.theoLoai).map(([k, v]) => `${TEN_KET_QUA[k as keyof typeof TEN_KET_QUA]}: ${v}`).join(" · ");
  for (const d of ngat(theoLoai || "Không phát hiện trường hợp nào", f, 10, W - L * 2)) {
    viet(d, L, 10);
    y -= 14;
  }
  for (const c of tk.canhBao) {
    for (const d of ngat(`Lưu ý: ${c}`, f, 9, W - L * 2)) {
      viet(d, L, 9, f, mauPdf(0.6, 0.2, 0));
      y -= 12;
    }
  }
  if (anhBanDo) {
    const img = await pdf.embedPng(anhBanDo);
    const tl = Math.min((W - L * 2) / img.width, (y - 40) / img.height, 1);
    if (tl > 0.15) {
      const w = img.width * tl, h = img.height * tl;
      y -= h + 6;
      page.drawImage(img, { x: L, y, width: w, height: h });
      y -= 10;
    }
  }
  // bảng chi tiết
  const cot = [
    { t: "STT", w: 28 },
    { t: "Loại", w: 120 },
    { t: "Đối tượng A (lớp)", w: 150 },
    { t: "Đối tượng B (lớp)", w: 150 },
    { t: "Diện tích (m²)", w: 70 },
    { t: "Dài (m)", w: 55 },
    { t: "Mô tả", w: W - L * 2 - 573 },
  ];
  const veTieuDe = () => {
    if (y < 80) trangMoi();
    let x = L;
    page.drawRectangle({ x: L, y: y - 4, width: W - L * 2, height: 16, color: mauPdf(0.91, 0.93, 0.96) });
    for (const c of cot) {
      viet(c.t, x + 2, 9, fb);
      x += c.w;
    }
    y -= 18;
  };
  veTieuDe();
  kq.forEach((k, i) => {
    const o = [String(i + 1), TEN_KET_QUA[k.loai], `${k.a.nhan || k.a.doiTuongId} (${k.a.tenLop})`, `${k.b.nhan || k.b.doiTuongId} (${k.b.tenLop})`, so(k.dienTich), so(k.chieuDai), k.moTa];
    const dong = o.map((s, j) => ngat(s, f, 8, cot[j]!.w - 4));
    const cao = Math.max(...dong.map((d) => d.length)) * 10 + 4;
    if (y - cao < 30) {
      trangMoi();
      veTieuDe();
    }
    let x = L;
    const mau = MUC_DO[k.loai] === "cao" ? mauPdf(0.75, 0.1, 0.1) : mauPdf(0, 0, 0);
    dong.forEach((d, j) => {
      d.forEach((s, m) => page.drawText(s, { x: x + 2, y: y - m * 10, size: 8, font: f, color: j === 1 ? mau : mauPdf(0, 0, 0) }));
      x += cot[j]!.w;
    });
    y -= cao;
    page.drawLine({ start: { x: L, y: y + 6 }, end: { x: W - L, y: y + 6 }, thickness: 0.3, color: mauPdf(0.7, 0.7, 0.7) });
  });
  pdf.getPages().forEach((p, i, ds) => p.drawText(`Trang ${i + 1}/${ds.length} — Bản vẽ – Tọa độ Sơn La`, { x: W - 230, y: 18, size: 8, font: f, color: mauPdf(0.4, 0.4, 0.4) }));
  return pdf.save({ useObjectStreams: false });
}

/** Thống kê nhanh một lớp (số đối tượng, tổng diện tích, chiều dài) — chỉ có nghĩa với hệ phẳng. */
export function thongKeLop(lop: LopDuLieu): { diem: number; duong: number; vung: number; dienTich: number; chieuDai: number } {
  let diem = 0, duong = 0, vung = 0, dt = 0, cd = 0;
  for (const d of lop.doiTuong) {
    if (d.loai === "diem") diem++;
    else if (d.loai === "duong") {
      duong++;
      cd += chieuDai(d.toaDo);
    } else if (d.loai === "vung") {
      vung++;
      dt += dienTichVanh(d.toaDo) - (d.lo ?? []).reduce((a, v) => a + dienTichVanh(v), 0);
    }
  }
  return { diem, duong, vung, dienTich: dt, chieuDai: cd };
}
