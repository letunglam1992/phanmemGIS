/**
 * Xuất bảng tọa độ và báo cáo kiểm tra chồng lấn ra Excel (exceljs) và PDF (pdf-lib + fontkit, phông Liberation Serif
 * nhúng — hiển thị đúng tiếng Việt). Số liệu ghi dạng số (không phải chữ) để tiếp tục tính trong Excel.
 */
import ExcelJS from "exceljs";
import { PDFDocument, rgb as mauPdf, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { MUC_DO, TEN_KET_QUA, TEN_MUC_TIN, type KetQuaChongLan, type KhoangSaiSo, type ThongKe, type ThamChieu } from "../phan-tich/chong-lan";
import { cacPhanVung, chieuDai, dienTichDoiTuong, vanhCua, type LopDuLieu } from "../kieu";
import { TEN_LOI, type KetQuaKiemTra } from "../phan-tich/kiem-tra-hinh";
import { giaTri, type DongBang, type NhomThongKe } from "../bang-thuoc-tinh";
import { laHeDiaLy, tenHe, type HeToaDo } from "../he-toa-do";
import { tenTrangExcel } from "./chung";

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
  wb.creator = "GIS Sơn La";
  const daDung = new Set<string>();
  for (const lop of dsLop) {
    const ws = wb.addWorksheet(tenTrangExcel(lop.ten, daDung));
    const diaLy = lop.he ? laHeDiaLy(lop.he) : false;
    ws.getCell("A1").value = `BẢNG TỌA ĐỘ — ${lop.ten}`;
    ws.getCell("A1").font = { bold: true, size: 13 };
    ws.getCell("A2").value = `Hệ tọa độ: ${tenHe(lop.he)}${lop.tenTep ? ` · Nguồn: ${lop.tenTep}` : ""}`;
    const cot = ["STT", "Đối tượng", "Loại", "Tên điểm / đỉnh", diaLy ? "Vĩ độ (°)" : "X (m) — Bắc", diaLy ? "Kinh độ (°)" : "Y (m) — Đông", "Thuộc tính"];
    tieuDeBang(ws, 4, cot);
    let h = 5, stt = 0;
    const dinhDang = diaLy ? "0.00000000" : `0.${"0".repeat(soThapPhan)}`;
    for (const d of lop.doiTuong) {
      const vanh = vanhCua(d), phan = cacPhanVung(d);
      const tenVanh = d.loai === "vung" ? phan.flatMap((p, i) => [`Vùng${phan.length > 1 ? ` (phần ${i + 1})` : ""}`, ...(p.lo ?? []).map(() => "Lỗ thủng")]) : [];
      vanh.forEach((v, iv) =>
        v.forEach(([e, n], i) => {
          const r = ws.getRow(h++);
          r.values = [
            ++stt,
            d.nhan ?? d.id,
            { diem: "Điểm", duong: "Đường", vung: tenVanh[iv]!, chu: "Chữ" }[d.loai],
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

/** Bảng thuộc tính của lớp (các dòng đang lọc, đúng thứ tự đang xem). */
export async function xuatBangThuocTinh(tenLop: string, he: string, dieuKien: string, cot: [string, string][], dong: DongBang[], ghiChu = ""): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Du lieu");
  ws.getCell("A1").value = `DỮ LIỆU LỚP — ${tenLop}`;
  ws.getCell("A1").font = { bold: true, size: 13 };
  ws.getCell("A2").value = `Hệ tọa độ: ${he}${dieuKien ? ` · Điều kiện: ${dieuKien}` : ""} · ${dong.length} đối tượng`;
  if (ghiChu) (ws.getCell("A3").value = ghiChu), (ws.getCell("A3").font = { bold: true, color: { argb: "FFC62828" } });
  tieuDeBang(ws, 4, ["STT", ...cot.map((c) => c[1])]);
  dong.forEach((r, i) => (ws.getRow(5 + i).values = [i + 1, ...cot.map(([k]) => { const v = giaTri(r, k); return v === "" ? null : v; })]));
  cot.forEach(([k], i) => {
    const c = ws.getColumn(i + 2);
    c.width = k === "@nhan" ? 22 : 18;
    if (k === "@dien-tich" || k === "@dai") c.numFmt = "#,##0.00";
  });
  ws.views = [{ state: "frozen", ySplit: 4 }];
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Thống kê theo trường, dòng tổng dùng công thức SUM. */
export async function xuatThongKe(tenLop: string, he: string, dieuKien: string, cot: string, cotTong: string | null, nhom: NhomThongKe[], ghiChu = ""): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Thong ke");
  ws.getCell("A1").value = `THỐNG KÊ LỚP ${tenLop} THEO "${cot}"`;
  ws.getCell("A1").font = { bold: true, size: 13 };
  ws.getCell("A2").value = `Diện tích đo trên: ${he}${dieuKien ? ` · Điều kiện: ${dieuKien}` : ""}`;
  if (ghiChu) (ws.getCell("A3").value = ghiChu), (ws.getCell("A3").font = { bold: true, color: { argb: "FFC62828" } });
  tieuDeBang(ws, 4, ["STT", cot, "Số đối tượng", "Diện tích (m²)", "Diện tích (ha)", "Chu vi / dài (m)", ...(cotTong ? [`Tổng "${cotTong}"`] : [])]);
  nhom.forEach((n, i) => {
    const h = 5 + i;
    ws.getRow(h).values = [i + 1, n.gt || "(trống)", n.so, n.dienTich, { formula: `D${h}/10000`, result: n.dienTich / 10000 }, n.dai, ...(cotTong ? [n.tong] : [])];
  });
  const cuoi = 4 + nhom.length, t = ws.getRow(cuoi + 1);
  const cong = (c: string, v: number) => ({ formula: `SUM(${c}5:${c}${cuoi})`, result: v });
  const s = (f: (n: NhomThongKe) => number) => nhom.reduce((a, n) => a + f(n), 0);
  t.values = ["", "Tổng", cong("C", s((n) => n.so)), cong("D", s((n) => n.dienTich)), cong("E", s((n) => n.dienTich) / 10000), cong("F", s((n) => n.dai)), ...(cotTong ? [cong("G", s((n) => n.tong))] : [])];
  t.font = { bold: true };
  ["", "", "#,##0", "#,##0.00", "#,##0.0000", "#,##0.00", "#,##0.0000"].forEach((f, i) => { const c = ws.getColumn(i + 1); c.width = [6, 34, 14, 18, 16, 18, 20][i]; if (f) c.numFmt = f; });
  for (let h = 5; h <= cuoi + 1; h++) ws.getRow(h).eachCell({ includeEmpty: true }, (c) => (c.border = VIEN));
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export interface ThongTinBaoCao {
  tenDuAn: string;
  he: HeToaDo;
  nguong: number;
  nguongDienTich: number;
  phamVi: string;
  dsLop: { ten: string; tenTep?: string; soDoiTuong: number; saiSo?: { m: number; canCu: string } }[];
  /** Mã của tệp niêm phong đã lưu cùng kết quả này. */
  maNiem?: string;
  ngay: string;
}

const so = (v: number | undefined, d = 2) => (v === undefined ? "" : v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }));
const chuSaiSo = (x: { m: number; canCu: string }) => `sai số ranh ± ${so(x.m)} m, ${x.canCu.trim() ? `căn cứ: ${x.canCu.trim()}` : "chưa ghi căn cứ"}`;
const GIAI_SAI_SO = "Khoảng sai số: số nhỏ là phần chồng còn lại khi cả hai vùng lùi vào hết sai số, số lớn là khi cả hai nới ra hết sai số. Số nhỏ lớn hơn ngưỡng diện tích thì chắc chắn chồng.";
const COT_SAI_SO = ["Chồng nhỏ nhất (m²)", "Chồng lớn nhất (m²)", "Kết luận theo sai số"];
const cotSaiSo = (x?: KhoangSaiSo) => (x ? [x.nho, x.lon, TEN_MUC_TIN[x.muc]] : [null, null, null]);
const tenDt = (t: ThamChieu) => `${t.nhan || t.doiTuongId}${t.nhom ? ` (${t.nhom})` : ""}`;
const MUC_TEN = { cao: "Cần xử lý", "trung-binh": "Cần xem xét", thap: "Thông tin" } as const;

export async function xuatBaoCaoExcel(kq: KetQuaChongLan[], tk: ThongKe, tt: ThongTinBaoCao): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "GIS Sơn La";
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
    ["Diện tích bị chồng lấn, mỗi chỗ tính một lần (m²)", tk.dienTichKhongTrung === null ? "Chưa tính (quá nhiều cặp)" : Number(tk.dienTichKhongTrung.toFixed(4))],
    ["Cộng diện tích giao theo từng cặp (m²) — chỗ nhiều vùng cùng chồng được cộng nhiều lần", Number(tk.tongDienTichChongLan.toFixed(4))],
    ["Trong đó dải hẹp dọc ranh, rộng không quá ngưỡng khoảng cách (cộng theo cặp, m²)", Number(tk.daiHep.dienTich.toFixed(4))],
    ["Số dải hẹp dọc ranh", tk.daiHep.so],
    ["Tổng chiều dài trùng ranh / trùng đường (m)", Number(tk.tongChieuDaiTrung.toFixed(3))],
    ...(tk.mucTin ? [["Số chỗ chắc chắn chồng (dù ranh lệch hết sai số)", tk.mucTin.chac], ["Số chỗ chồng trong phạm vi sai số bản đồ", tk.mucTin["trong-sai-so"]]] as [string, number][] : []),
    ...(tt.maNiem ? [["Mã niêm phong số liệu", tt.maNiem] as [string, string]] : []),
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
    ws.getCell(h++, 2).value = `${l.soDoiTuong} đối tượng${l.tenTep ? ` — ${l.tenTep}` : ""}${l.saiSo ? `; ${chuSaiSo(l.saiSo)}` : ""}`;
  }
  if (tk.mucTin) ws.getCell(++h, 1).value = GIAI_SAI_SO;
  for (const c of tk.canhBao) ws.getCell(++h, 1).value = `Lưu ý: ${c}`;
  ws.getColumn(1).width = 44;
  ws.getColumn(2).width = 60;

  if (tk.theoLop.length) {
    const tl = wb.addWorksheet("Theo lớp");
    tieuDeBang(tl, 1, ["STT", "Lớp A", "Lớp B", "Số chỗ chồng", "Số vùng A bị chồng", "Tổng số vùng A", "Tổng diện tích A (m²)", "Phần A bị chồng (m²)", "% A", "Phần A còn lại (m²)", "Số vùng B bị chồng", "Tổng số vùng B", "Tổng diện tích B (m²)", "Phần B bị chồng (m²)", "% B", "Phần B còn lại (m²)", "Mặt bằng bị chồng, mỗi chỗ tính một lần (m²)"]);
    tk.theoLop.forEach((x, i) => {
      const h = i + 2, r = tl.getRow(h);
      r.values = [i + 1, x.tenA, x.tenB, x.soCap, x.soA, x.tongSoA, x.tongA, x.chongA, { formula: `H${h}/G${h}`, result: x.chongA / x.tongA }, { formula: `G${h}-H${h}`, result: x.tongA - x.chongA },
        x.soB, x.tongSoB, x.tongB, x.chongB, { formula: `N${h}/M${h}`, result: x.chongB / x.tongB }, { formula: `M${h}-N${h}`, result: x.tongB - x.chongB }, x.chong ?? "Chưa tính (quá nhiều cặp)"];
      for (const c of [7, 8, 10, 13, 14, 16, 17]) r.getCell(c).numFmt = "#,##0.00";
      r.getCell(9).numFmt = r.getCell(15).numFmt = "0.00%";
      r.eachCell((c) => (c.border = VIEN));
    });
    tl.columns.forEach((c, i) => (c.width = [5, 28, 28, 10, 11, 10, 18, 18, 9, 18, 11, 10, 18, 18, 9, 18, 22][i]));
    tl.getRow(1).height = 48;
    tl.views = [{ state: "frozen", xSplit: 3, ySplit: 1 }];
    const dt = wb.addWorksheet("Theo đối tượng");
    tieuDeBang(dt, 1, ["STT", "Lớp", "Đối tượng", "Chồng với lớp", "Số vùng chồng lên", "Diện tích (m²)", "Bị chồng (m²)", "%", "Còn lại (m²)", ...(tk.mucTin ? COT_SAI_SO : [])]);
    tk.theoDoiTuong.forEach((x, i) => {
      const h = i + 2, r = dt.getRow(h);
      r.values = [i + 1, x.dt.tenLop, tenDt(x.dt), x.tenLopKhac, x.so, x.dt.doLon, x.dienTich, { formula: `G${h}/F${h}`, result: x.tyLe }, { formula: `F${h}-G${h}`, result: x.conLai }, ...(tk.mucTin ? cotSaiSo(x.saiSo) : [])];
      for (const c of [6, 7, 9, 10, 11]) r.getCell(c).numFmt = "#,##0.00";
      r.getCell(8).numFmt = "0.00%";
      r.eachCell((c) => (c.border = VIEN));
    });
    dt.columns.forEach((c, i) => (c.width = [6, 28, 22, 28, 11, 16, 16, 9, 16, 16, 16, 22][i]));
    dt.views = [{ state: "frozen", ySplit: 1 }];
    dt.autoFilter = tk.mucTin ? "A1:L1" : "A1:I1";
  }

  if (tk.theoNhom?.length) {
    const tn = wb.addWorksheet("Theo loại");
    tieuDeBang(tn, 1, ["STT", "Lớp", "Loại", "Tính là chồng lấn", "Số vùng", "Diện tích giao, mỗi chỗ một lần (m²)"]);
    tk.theoNhom.forEach((x, i) => {
      const r = tn.getRow(i + 2);
      r.values = [i + 1, x.tenLop, x.nhan, x.tinh ? "Có" : "Không", x.soVung, x.dienTich];
      r.getCell(6).numFmt = "#,##0.00";
      r.eachCell((c) => (c.border = VIEN));
    });
    tn.columns.forEach((c, i) => (c.width = [6, 32, 40, 14, 10, 24][i]));
  }

  const ct = wb.addWorksheet("Chi tiết");
  const cot = ["STT", "Mức", "Loại kết quả", "Lớp A", "Tệp A", "Đối tượng A", "Lớp B", "Tệp B", "Đối tượng B", "Diện tích giao (m²)", "% vùng A", "% vùng B", "Chiều dài (m)", "Khoảng cách (m)", "Số điểm giao", "Mô tả", ...(tk.mucTin ? COT_SAI_SO : [])];
  tieuDeBang(ct, 1, cot);
  kq.forEach((k, i) => {
    const r = ct.getRow(i + 2);
    r.values = [
      i + 1,
      MUC_TEN[MUC_DO[k.loai]],
      TEN_KET_QUA[k.loai],
      k.a.tenLop,
      k.a.tenTep,
      tenDt(k.a),
      k.b.tenLop,
      k.b.tenTep,
      tenDt(k.b),
      k.dienTich ?? null,
      k.tyLeA !== undefined && k.a.loai === "vung" ? k.tyLeA : null,
      k.tyLeB !== undefined ? k.tyLeB : null,
      k.chieuDai ?? null,
      k.khoangCach ?? null,
      k.soDiemGiao ?? null,
      k.moTa,
      ...(tk.mucTin ? cotSaiSo(k.saiSo) : []),
    ];
    r.getCell(10).numFmt = "#,##0.0000";
    r.getCell(11).numFmt = "0.00%";
    r.getCell(12).numFmt = "0.00%";
    r.getCell(13).numFmt = "#,##0.000";
    r.getCell(14).numFmt = "0.000";
    r.getCell(17).numFmt = r.getCell(18).numFmt = "#,##0.00";
    r.eachCell((c) => (c.border = VIEN));
  });
  ct.columns.forEach((c, i) => (c.width = [5, 12, 30, 16, 18, 16, 16, 18, 16, 14, 9, 9, 12, 12, 9, 60, 16, 16, 22][i]));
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
  pdf.setCreator("GIS Sơn La");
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
    ["Lớp tham gia", tt.dsLop.map((l) => `${l.ten} (${l.soDoiTuong})${l.saiSo ? `, ${chuSaiSo(l.saiSo)}` : ""}`).join("; ")],
    ...(tk.mucTin ? [["Theo sai số", `${tk.mucTin.chac} chỗ chắc chắn chồng; ${tk.mucTin["trong-sai-so"]} chỗ trong phạm vi sai số. ${GIAI_SAI_SO}`]] : []),
    ...(tt.maNiem ? [["Mã niêm phong", tt.maNiem]] : []),
    ["Kết quả", `${kq.length} trường hợp / ${tk.soCap} cặp đã xét; ${tk.soDoiTuongLienQuan} đối tượng liên quan; diện tích bị chồng lấn ${tk.dienTichKhongTrung === null ? "chưa tính" : `${so(tk.dienTichKhongTrung)} m²`} (mỗi chỗ tính một lần; cộng theo cặp ${so(tk.tongDienTichChongLan)} m²); tổng chiều dài trùng ${so(tk.tongChieuDaiTrung)} m`],
  ] as [string, string][]) {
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
  for (const x of tk.theoLop.slice(0, 12)) {
    const s = `"${x.tenA}" và "${x.tenB}": chồng nhau ${x.chong === null ? "(chưa tính mặt bằng)" : `${so(x.chong)} m²`}, tại ${x.soCap} chỗ. Lớp thứ nhất có ${x.soA}/${x.tongSoA} vùng bị chồng ${so(x.chongA)} m² (${so((x.chongA / x.tongA) * 100)}%), còn lại ${so(x.tongA - x.chongA)} m²; lớp thứ hai có ${x.soB}/${x.tongSoB} vùng bị chồng ${so(x.chongB)} m² (${so((x.chongB / x.tongB) * 100)}%), còn lại ${so(x.tongB - x.chongB)} m².`;
    for (const d of ngat(s, f, 10, W - L * 2)) {
      if (y < 40) trangMoi();
      viet(d, L, 10);
      y -= 14;
    }
  }
  if (tk.theoLop.length > 12) (viet(`Còn ${tk.theoLop.length - 12} cặp lớp khác, xem báo cáo Excel.`, L, 10), (y -= 14));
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
    const o = [String(i + 1), TEN_KET_QUA[k.loai], `${tenDt(k.a)} (${k.a.tenLop})`, `${tenDt(k.b)} (${k.b.tenLop})`, so(k.dienTich), so(k.chieuDai), k.saiSo ? `${k.moTa}. ${TEN_MUC_TIN[k.saiSo.muc]}: ${so(k.saiSo.nho)} đến ${so(k.saiSo.lon)} m²` : k.moTa];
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
  pdf.getPages().forEach((p, i, ds) => p.drawText(`Trang ${i + 1}/${ds.length} — GIS Sơn La`, { x: W - 230, y: 18, size: 8, font: f, color: mauPdf(0.4, 0.4, 0.4) }));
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
      dt += dienTichDoiTuong(d);
    }
  }
  return { diem, duong, vung, dienTich: dt, chieuDai: cd };
}

/** Danh sách lỗi hình học của một lớp. */
export async function xuatLoiHinh(tenLop: string, he: string, kq: KetQuaKiemTra): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Loi hinh hoc");
  ws.getCell("A1").value = `KIỂM TRA LỖI HÌNH HỌC — ${tenLop}`;
  ws.getCell("A1").font = { bold: true, size: 13 };
  ws.getCell("A2").value = `Hệ tọa độ: ${he} · ${kq.soDoiTuong} đối tượng · ${kq.loi.length} lỗi${kq.ghiChu.length ? ` · ${kq.ghiChu.join(" ")}` : ""}`;
  tieuDeBang(ws, 4, ["STT", "Loại lỗi", "Đối tượng", "Mô tả", "X (m) — Bắc", "Y (m) — Đông"]);
  kq.loi.forEach((l, i) => {
    const r = ws.getRow(5 + i);
    r.values = [i + 1, TEN_LOI[l.loai], l.nhan, l.moTa, l.taiDiem?.[1] ?? null, l.taiDiem?.[0] ?? null];
    r.getCell(5).numFmt = r.getCell(6).numFmt = "0.000";
    r.eachCell({ includeEmpty: true }, (c) => (c.border = VIEN));
  });
  ws.columns.forEach((c, i) => (c.width = [6, 30, 24, 70, 16, 16][i]));
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Bảng danh sách chung: tiêu đề, dòng mô tả, một bảng có STT; cột `cong` có dòng tổng bằng công thức SUM. */
export async function xuatDanhSach(tt: { tieuDe: string; moTa: string[]; trang: string; cot: { ten: string; rong: number; so?: string; cong?: boolean }[]; dong: (string | number | null)[][] }): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(tt.trang);
  ws.getCell("A1").value = tt.tieuDe;
  ws.getCell("A1").font = { bold: true, size: 13 };
  tt.moTa.forEach((s, i) => (ws.getCell(`A${i + 2}`).value = s));
  const h = tt.moTa.length + 3;
  tieuDeBang(ws, h, ["STT", ...tt.cot.map((c) => c.ten)]);
  ws.getColumn(1).width = 6;
  tt.cot.forEach((c, i) => (ws.getColumn(i + 2).width = c.rong));
  const keHang = (r: ExcelJS.Row) => {
    for (let c = 1; c <= tt.cot.length + 1; c++) {
      const o = r.getCell(c), k = tt.cot[c - 2];
      o.border = VIEN;
      o.alignment = { vertical: "top", wrapText: !k?.so };
      if (k?.so) o.numFmt = k.so;
    }
  };
  tt.dong.forEach((d, i) => {
    const r = ws.getRow(h + 1 + i);
    r.values = [i + 1, ...d.map((x) => (x === "" ? null : x))];
    keHang(r);
  });
  if (tt.dong.length && tt.cot.some((c) => c.cong)) {
    const r = ws.getRow(h + 1 + tt.dong.length);
    r.getCell(2).value = "Cộng";
    tt.cot.forEach((c, i) => {
      if (!c.cong) return;
      const L = ws.getColumn(i + 2).letter;
      r.getCell(i + 2).value = { formula: `SUM(${L}${h + 1}:${L}${h + tt.dong.length})`, result: tt.dong.reduce((s, d) => s + (typeof d[i] === "number" ? (d[i] as number) : 0), 0) };
    });
    keHang(r);
    r.font = { bold: true };
  }
  ws.views = [{ state: "frozen", ySplit: h }];
  ws.autoFilter = { from: { row: h, column: 1 }, to: { row: h + tt.dong.length, column: tt.cot.length + 1 } };
  ws.pageSetup = { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${h}:${h}` };
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
