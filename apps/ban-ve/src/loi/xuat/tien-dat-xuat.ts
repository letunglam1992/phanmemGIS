/** Xuất bảng dự trù tiền đất: Excel (công thức) và phiếu Word từng thửa. */
import ExcelJS from "exceljs";
import { ngayVn } from "../gia-dat/bang-gia";
import { docSo, so, type DongTinh, type KetQuaThua } from "../gia-dat/tinh-tien";
import { ghiDocx, type Khoi, type O } from "./docx";

export interface ThongTinTien { duAn: string; ngayLap: Date; tenXa: string[]; bangGia: { ten: string; hieuLucTu: string }[]; ghiChuChung: string; dienTichTheo: string }
const VIEN: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
const xaCua = (k: KetQuaThua, tt: ThongTinTien) => (k.thua.xa === null ? "" : tt.tenXa[k.thua.xa]!);
const nguon = (g: KetQuaThua["sau"]) => (g ? [g.moTa, ...g.buoc.map((b) => `Điều chỉnh: ${b}`)].join(". ") : "");
const chuNguonBang = (tt: ThongTinTien) => tt.bangGia.map((v) => `${v.ten} (hiệu lực từ ${ngayVn(v.hieuLucTu)})`).join("; ");

export async function xuatTienDatExcel(ds: KetQuaThua[], tt: ThongTinTien): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook(), T = "#,##0", S = "#,##0.0#";
  wb.creator = "GIS Sơn La";
  const trang = (ten: string, tieuDe: string, cot: [string, number, string?][]) => {
    const ws = wb.addWorksheet(ten, { pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "4:4" }, views: [{ state: "frozen", ySplit: 4 }] });
    ws.getCell("A1").value = tieuDe, (ws.getCell("A1").font = { bold: true, size: 13 });
    ws.getCell("A2").value = `Dự án: ${tt.duAn}. Ngày lập: ${tt.ngayLap.toLocaleDateString("vi-VN")}. Số liệu dự trù, để tham khảo.`;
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
  const w1 = trang("Tổng hợp", "DỰ TRÙ TIỀN ĐẤT THEO THỬA", [["STT", 6], ["Thửa đất", 24], ["Xã, phường", 20], ["Diện tích (m²)", 13, S], ["Khoản chính", 30], ["Miễn, giảm (%)", 9, "0.##"], ["Được trừ (đồng)", 15, T], ["Khoản chính (đồng)", 18, T], ["Lệ phí trước bạ (đồng)", 15, T], ["Phí, lệ phí cấp GCN (đồng)", 14, T], ["Cộng (đồng)", 18, T], ["Ghi chú", 34]]);
  const w2 = trang("Chi tiết", "CHI TIẾT CÁCH TÍNH", [["Thửa số", 8], ["Thửa đất", 22], ["Khoản", 9], ["Phần diện tích", 30], ["Diện tích (m²)", 12, S], ["Giá đất, giá sau (đồng/m²)", 15, T], ["Giá trước (đồng/m²)", 14, T], ["Hệ số điều chỉnh", 10, "0.####"], ["Hệ số thời hạn còn lại", 11, "0.######"], ["Tiền sau (đồng)", 18, T], ["Tiền trước (đồng)", 17, T], ["Tỷ lệ thu (%)", 9, "0.####"], ["Thành tiền (đồng)", 18, T]]);
  const dong = ds.flatMap((k, i) => k.khoan.filter((x) => x.ma !== "phi-gcn").flatMap((x, j) => (x.dong.length ? x.dong : [{ ten: "Giá chuyển nhượng", dienTich: 1, giaSau: x.v ?? 0, giaTruoc: 0, heSo: 1, heSoTruoc: 0, tyLe: x.tyLe ?? 0 } as DongTinh]).map((d) => ({ i, ma: j ? "Trước bạ" : "Chính", k, d }))));
  const cuoi2 = 4 + dong.length;
  dong.forEach(({ i, ma, k, d }, n) => {
    const h = 5 + n, sau = d.dienTich * d.giaSau * d.heSo, truoc = d.dienTich * d.giaTruoc * d.heSo * d.heSoTruoc;
    w2.getRow(h).values = [i + 1, k.thua.ten, ma, d.ten || "Toàn bộ", d.dienTich, d.giaSau, d.giaTruoc, d.heSo, d.heSoTruoc, { formula: `E${h}*F${h}*H${h}`, result: sau }, { formula: `E${h}*G${h}*H${h}*I${h}`, result: truoc }, d.tyLe, { formula: `(J${h}-K${h})*L${h}/100`, result: ((sau - truoc) * d.tyLe) / 100 }] as ExcelJS.CellValue[];
  });
  ke(w2, cuoi2, 13);
  const cong = (h: number, ma: string) => `SUMIFS('Chi tiết'!$M$5:$M$${cuoi2},'Chi tiết'!$A$5:$A$${cuoi2},A${h},'Chi tiết'!$C$5:$C$${cuoi2},"${ma}")`, cuoi1 = 4 + ds.length;
  ds.forEach((k, i) => {
    const h = 5 + i, c = k.khoan[0]!, tb = k.khoan.slice(1).find((x) => x.ma === "le-phi-truoc-ba"), p = k.khoan.find((x) => x.ma === "phi-gcn");
    w1.getRow(h).values = [i + 1, k.thua.ten, xaCua(k, tt), k.dienTich || null, `${c.ten}${c.ma === "thue-hang-nam" ? " (mỗi năm)" : ""}`, c.mienGiam || null, c.duocTru || null, { formula: `ROUND(MAX(0,MAX(0,${cong(h, "Chính")})*(1-N(F${h})/100)-N(G${h})),0)`, result: c.soTien }, { formula: `ROUND(${cong(h, "Trước bạ")},0)`, result: tb?.soTien ?? 0 }, p?.soTien ?? 0, { formula: `SUM(H${h}:J${h})`, result: k.tong }, k.canhBao.join(". ")] as ExcelJS.CellValue[];
  });
  const t = cuoi1 + 1, tong = (f: (k: KetQuaThua) => number) => ds.reduce((s, k) => s + f(k), 0);
  w1.getRow(t).values = [null, "Tổng cộng", null, { formula: `SUM(D5:D${cuoi1})`, result: tong((k) => k.dienTich) }, null, null, null, { formula: `SUM(H5:H${cuoi1})`, result: tong((k) => k.khoan[0]!.soTien) }, { formula: `SUM(I5:I${cuoi1})`, result: tong((k) => k.khoan.slice(1).find((x) => x.ma === "le-phi-truoc-ba")?.soTien ?? 0) }, { formula: `SUM(J5:J${cuoi1})`, result: tong((k) => k.khoan.find((x) => x.ma === "phi-gcn")?.soTien ?? 0) }, { formula: `SUM(K5:K${cuoi1})`, result: tong((k) => k.tong) }] as ExcelJS.CellValue[];
  w1.getRow(t).font = { bold: true };
  ke(w1, t, 12);
  const w3 = trang("Giá và căn cứ", "NGUỒN GIÁ ĐẤT VÀ CĂN CỨ", [["Thửa số", 8], ["Thửa đất", 20], ["Ngày tính giá", 12], ["Giá đất, giá sau (đồng/m²)", 14, T], ["Nguồn giá, điều chỉnh", 58], ["Giá trước (đồng/m²)", 13, T], ["Nguồn giá trước, điều chỉnh", 46], ["Căn cứ các khoản", 58], ["Lưu ý", 58]]);
  ds.forEach((k, i) => { w3.getRow(5 + i).values = [i + 1, k.thua.ten, ngayVn(k.thua.cach.ngay), k.giaSau, nguon(k.sau), k.giaTruoc, nguon(k.truoc), k.khoan.map((x) => `${x.ten}: ${x.truongHop ? `${x.truongHop.nhan} (${x.truongHop.canCu}). ` : ""}${x.canCu}`).join("\n"), k.khoan.flatMap((x) => x.canhBao).join("\n")] as ExcelJS.CellValue[]; });
  const c3 = 5 + ds.length + 1;
  ke(w3, 4 + ds.length, 9);
  [`Bảng giá đất: ${chuNguonBang(tt)}.`, `Diện tích: ${tt.dienTichTheo}.`, tt.ghiChuChung].forEach((x, i) => { w3.getCell(`A${c3 + i}`).value = x; });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** `soDo`: sơ đồ, bảng tọa độ đã dựng sẵn theo mã thửa. */
export function xuatTienDatWord(ds: KetQuaThua[], tt: ThongTinTien, soDo: [string, Khoi[]][] = []): Uint8Array {
  const theoThua = new Map(soDo);
  const p = (chu: string, dam = false): O => ({ chu, phai: true, dam }), doan = (chu: string): Khoi => ({ loai: "doan", chu }), muc = (chu: string): Khoi => ({ loai: "doan", chu, dam: true, giuVoiSau: true });
  const phieu = (k: KetQuaThua): Khoi[] => {
    const c = k.khoan[0]!, cmd = c.ma === "chuyen-muc-dich", ct = k.thua.cach, dg: O[][] = [];
    if (k.giaSau !== null) dg.push([cmd ? "Giá đất sau khi chuyển mục đích" : "Giá đất", p(so(k.giaSau, 0)), nguon(k.sau)]);
    if (cmd) dg.push(["Giá đất trước khi chuyển mục đích", p(k.giaTruoc === null ? "0" : so(k.giaTruoc, 0)), k.truoc ? nguon(k.truoc) : "Tiền đất trước bằng 0 theo trường hợp đã chọn"]);
    const luuY = [...k.canhBao, ...k.khoan.flatMap((x) => x.canhBao)].filter((x, i, a) => a.indexOf(x) === i);
    return [
      { loai: "doan", chu: "PHIẾU DỰ TRÙ NGHĨA VỤ TÀI CHÍNH VỀ ĐẤT ĐAI", dam: true, giua: true, co: 14 }, { loai: "doan", chu: "(Số liệu tham khảo, không thay thế Thông báo nộp tiền của cơ quan thuế)", nghieng: true, giua: true },
      muc("1. Thửa đất"),
      doan(`${k.thua.ten}${xaCua(k, tt) ? `, ${xaCua(k, tt)}` : ""}. Diện tích tính: ${so(k.dienTich)} m² (${tt.dienTichTheo}${k.thua.dtVe !== null ? `; đo trên bản vẽ ${so(k.thua.dtVe, 1)} m²` : ""}). Thời điểm tính giá: ${ngayVn(ct.ngay)}. Dự án: ${tt.duAn}.`),
      ...(c.truongHop ? [doan(`Trường hợp đất trước khi chuyển mục đích: ${c.truongHop.nhan} (${c.truongHop.canCu}).`)] : []),
      ...(dg.length ? [muc("2. Giá đất áp dụng"), { loai: "bang", cot: [42, 28, 90], dau: ["Nội dung", "Giá (đồng/m²)", "Nguồn, điều chỉnh"], dong: dg } as Khoi] : []),
      ...(cmd ? [muc("3. Tiền đất theo từng phần diện tích"), { loai: "bang", cot: [38, 21, 23, 21, 25, 32], dau: ["Phần diện tích", "Diện tích (m²)", "Giá sau (đồng/m²)", "Giá trước (đồng/m²)", "Tỷ lệ thu (%)", "Thành tiền (đồng)"], dong: c.dong.map((d) => [d.ten || "Toàn bộ", p(so(d.dienTich)), p(so(d.giaSau, 0)), p(so(d.giaTruoc, 0)), p(so(d.tyLe)), p(so(((d.dienTich * d.giaSau - d.dienTich * d.giaTruoc * d.heSoTruoc) * d.heSo * d.tyLe) / 100, 0))]) } as Khoi] : []),
      muc(`${cmd ? 4 : dg.length ? 3 : 2}. Số tiền dự trù`),
      { loai: "bang", cot: [58, 66, 36], dau: ["Khoản", "Cách tính", "Số tiền (đồng)"], dong: k.khoan.map((x) => [`${x.ten}${x.ma === "thue-hang-nam" ? " (mỗi năm)" : ""}`, x.chiTietPhi ? x.chiTietPhi.map((f) => `${f.ten}: ${so(f.soTien, 0)}`).join("; ") : x.congThuc, p(so(x.soTien, 0))]), cuoi: ["Cộng", "", p(so(k.tong, 0))] },
      { loai: "doan", chu: `Bằng chữ: ${docSo(k.tong)}.`, nghieng: true },
      muc(`${cmd ? 5 : dg.length ? 4 : 3}. Căn cứ và lưu ý`),
      ...k.khoan.map((x) => doan(`- ${x.ten}: ${x.canCu}.`)), ...(k.sau || k.truoc ? [doan(`- Bảng giá đất: ${chuNguonBang(tt)}.`)] : []), ...(ct.kieuThu === "han-muc" && cmd ? [doan(`- Hạn mức giao đất ở đã nhập: ${ct.hanMuc} m²${ct.canCuHanMuc.trim() ? ` (${ct.canCuHanMuc.trim()})` : " (chưa ghi căn cứ)"}.`)] : []),
      ...luuY.map((x) => doan(`- ${x.replace(/[.;]$/, "")}.`)), doan(`- ${tt.ghiChuChung}`),
      ...(theoThua.has(k.thua.id) ? [muc(`${cmd ? 6 : dg.length ? 5 : 4}. Sơ đồ, tọa độ góc thửa`), ...theoThua.get(k.thua.id)!] : []),
      { loai: "doan", chu: `Ngày lập: ${tt.ngayLap.toLocaleDateString("vi-VN")}.`, nghieng: true },
    ];
  };
  const tongHop: Khoi[] = ds.length < 2 ? [] : [
    { loai: "doan", chu: "BẢNG TỔNG HỢP DỰ TRÙ TIỀN ĐẤT", dam: true, giua: true, co: 14 }, { loai: "doan", chu: tt.duAn, dam: true, giua: true },
    { loai: "bang", cot: [10, 42, 34, 26, 48], dau: ["TT", "Thửa đất", "Xã, phường", "Diện tích (m²)", "Cộng (đồng)"], dong: ds.map((k, i) => [String(i + 1), k.thua.ten, xaCua(k, tt), p(so(k.dienTich)), p(so(k.tong, 0))]), cuoi: ["", "Tổng cộng", "", p(so(ds.reduce((s, k) => s + k.dienTich, 0))), p(so(ds.reduce((s, k) => s + k.tong, 0), 0))] },
    { loai: "doan", chu: `Bằng chữ: ${docSo(ds.reduce((s, k) => s + k.tong, 0))}. Phiếu từng thửa ở các trang sau.`, nghieng: true },
  ];
  return ghiDocx([...tongHop, ...ds.flatMap((k, i): Khoi[] => [...(i || tongHop.length ? [{ loai: "sang-trang" } as Khoi] : []), ...phieu(k)])], { tieuDe: `Dự trù tiền đất: ${tt.duAn}`, taoLuc: tt.ngayLap });
}
