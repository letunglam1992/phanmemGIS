/**
 * Bảng tọa độ thửa trình bày như số liệu đo: mốc đánh số chung (thửa liền kề dùng chung mốc), cạnh, phương vị, diện tích.
 * Mọi tệp (Excel, TXT, CSV, CAD, KML) lấy từ cùng một bộ tọa độ đã làm tròn nên số liệu các tệp khớp nhau.
 * Chỉ trình bày lại tọa độ có sẵn: `nguon` ghi rõ số liệu vẽ trên ảnh, không có thông tin máy đo, sai số đo.
 */
import ExcelJS from "exceljs";
import { hamDoi, tenHe, WGS84, type HeToaDo } from "../he-toa-do";
import { cacPhanVung, dienTichVanh, khungBao, type DoiTuong, type NguonLop, type ToaDo } from "../kieu";
import { ghiDgn } from "./dgn";
import { ghiDwg } from "./dwg";
import { ghiDxf } from "./dxf";
import { ghiKml, ghiKmz, type LopKml } from "./kml";
import { danhSoGoc, soToaDo } from "./so-do";
import type { LopXuat } from "./chung";
import type { AnhExcel } from "./anh-thua";

export type DangTep = "xlsx" | "txt" | "csv" | "dgn" | "dwg" | "dxf" | "kml" | "kmz";
/** `p`: [Đông, Bắc]. */
export interface Moc { ten: string; p: ToaDo; thua: string[] }
export interface Canh { tu: number; den: number; dai: number; phuongVi: number }
export interface ThuaDo { ten: string; vanh: { canh: Canh[]; dau: 1 | -1 }[]; dienTich: number; chuVi: number }
export interface BangDo { he: HeToaDo; le: number; moc: Moc[]; thua: ThuaDo[]; nguon: string; duAn: string }
export interface TuyChonDo { he: HeToaDo; tienTo: string; le: 2 | 3; nguon: string; duAn: string }

const GOP = 0.005; // m: đỉnh hai thửa cách nhau không quá 5 mm là một mốc
/** Ghi chú nguồn gốc in trên mọi tệp. */
export const chuNguon = (n: NguonLop, tenTep?: string): string =>
  n === "ve" ? "Tọa độ vẽ trên ảnh vệ tinh, không phải kết quả đo đạc thực địa"
  : n === "kml" || n === "kmz" ? `Tọa độ lấy từ tệp ${tenTep || "KML"} (vẽ trên Google Earth, Google Maps hoặc nguồn khác), chưa kiểm chứng bằng đo đạc thực địa`
  : `Tọa độ lấy từ ${tenTep ? `tệp ${tenTep}` : "lớp dữ liệu trong phần mềm"}`;

/** Phương vị (độ, từ hướng Bắc theo chiều kim đồng hồ, 0 ≤ a < 360). */
export const phuongVi = (a: ToaDo, b: ToaDo) => { const v = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI; return v < 0 ? v + 360 : v; };
export function chuGoc(d: number): string {
  const g = Math.round(d * 3600) % 1296000, h = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(g / 3600)}°${h(Math.floor(g / 60) % 60)}′${h(g % 60)}″`;
}

/** `ds`: vùng ở hệ phẳng `tc.he`. */
export function lapBangDo(ds: DoiTuong[], tc: TuyChonDo): BangDo {
  const moc: Moc[] = [], o = new Map<string, number[]>(), k = (v: number) => Math.floor(v / GOP), lam = (v: number) => Number(v.toFixed(tc.le));
  const timMoc = (p: ToaDo): number => {
    const [i, j] = [k(p[0]), k(p[1])];
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const m of o.get(`${a},${b}`) ?? []) if (Math.hypot(moc[m]!.p[0] - p[0], moc[m]!.p[1] - p[1]) <= GOP) return m;
    moc.push({ ten: `${tc.tienTo}${moc.length + 1}`, p, thua: [] });
    o.set(`${i},${j}`, [...(o.get(`${i},${j}`) ?? []), moc.length - 1]);
    return moc.length - 1;
  };
  const vanh = ds.map((d) => {
    const lo = cacPhanVung(d).flatMap((p) => [1 as const, ...(p.lo ?? []).map(() => -1 as const)]);
    return danhSoGoc(d, "tay-bac").map((v, i) => ({ dau: lo[i]!, m: v.map((g) => timMoc(g.p)).filter((m, n, a) => m !== a[(n + a.length - 1) % a.length]) }));
  });
  for (const m of moc) m.p = [lam(m.p[0]), lam(m.p[1])];
  const thua = ds.map((d, i): ThuaDo => {
    const ten = d.nhan?.trim() || `Thửa ${i + 1}`;
    let dt = 0, cv = 0;
    const vs = vanh[i]!.map(({ dau, m }) => {
      m.forEach((x) => { if (!moc[x]!.thua.includes(ten)) moc[x]!.thua.push(ten); });
      dt += dau * dienTichVanh(m.map((x) => moc[x]!.p));
      return { dau, canh: m.map((x, n): Canh => { const y = m[(n + 1) % m.length]!, a = moc[x]!.p, b = moc[y]!.p, dai = Math.hypot(b[0] - a[0], b[1] - a[1]); cv += dai; return { tu: x, den: y, dai, phuongVi: phuongVi(a, b) }; }) };
    });
    return { ten, vanh: vs, dienTich: dt, chuVi: cv };
  });
  return { he: tc.he, le: tc.le, moc, thua, nguon: tc.nguon, duAn: tc.duAn };
}

const sach = (s: string) => s.replace(/[\t\r\n]+/g, " ").trim();
/** Tệp điểm: TXT cách nhau bằng tab, không tiêu đề (để nạp vào phần mềm đo vẽ); CSV có tiêu đề. Dấu chấm thập phân. */
export function tepDiem(b: BangDo, dang: "txt" | "csv"): string {
  const o = (s: string) => (dang === "txt" ? sach(s) : /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s), ngan = dang === "txt" ? "\t" : ",";
  const dong = b.moc.map((m) => [o(m.ten), m.p[1].toFixed(b.le), m.p[0].toFixed(b.le), o(m.thua.join("; "))].join(ngan));
  return (dang === "csv" ? "\ufeffTên điểm,X (Bắc),Y (Đông),Thửa\r\n" : "") + dong.join("\r\n") + "\r\n";
}

/** Cỡ chữ (m) vừa với cạnh thửa. */
export function coChuGoiY(b: BangDo): number {
  const d = b.thua.flatMap((t) => t.vanh.flatMap((v) => v.canh.map((c) => c.dai))).sort((x, y) => x - y);
  return Number(Math.min(5, Math.max(0.3, (d[Math.floor(d.length / 2)] ?? 20) / 12)).toFixed(1));
}

/** Các lớp bản vẽ: ranh, mốc, chiều dài cạnh, tên thửa và diện tích, ghi chú nguồn. */
export function lopBanVe(b: BangDo, ds: DoiTuong[], coChu: number): LopXuat[] {
  const chu = (id: string, p: ToaDo, nhan: string, cao: number, gocXoay = 0): DoiTuong => ({ id, loai: "chu", toaDo: [p], nhan, thuocTinh: { chieuCao: cao, gocXoay } });
  const vanhMoc = (t: ThuaDo) => t.vanh.map((v) => v.canh.map((c) => b.moc[c.tu]!.p));
  const canh = new Map<string, DoiTuong>(), ten: DoiTuong[] = [];
  const ranh = b.thua.map((t, i): DoiTuong => {
    const v = vanhMoc(t), dau = t.vanh.map((x) => x.dau), phan: { toaDo: ToaDo[]; lo: ToaDo[][] }[] = [];
    v.forEach((r, n) => (dau[n] === 1 ? phan.push({ toaDo: r, lo: [] }) : phan[phan.length - 1]!.lo.push(r)));
    t.vanh.forEach((x) => x.canh.forEach((c) => {
      const kh = c.tu < c.den ? `${c.tu}-${c.den}` : `${c.den}-${c.tu}`, A = b.moc[c.tu]!.p, B = b.moc[c.den]!.p, s = soToaDo(c.dai, 2);
      if (canh.has(kh) || c.dai < s.length * coChu * 0.45) return;
      // chữ dọc cạnh, đọc từ trái sang; đặt lệch khỏi nét
      let g = (Math.atan2(B[1] - A[1], B[0] - A[0]) * 180) / Math.PI;
      if (g > 90.001 || g <= -89.999) g += g > 0 ? -180 : 180;
      const r = (g * Math.PI) / 180, w = s.length * coChu * 0.4, h = coChu * 0.35;
      canh.set(kh, chu(`c${kh}`, [(A[0] + B[0]) / 2 - w * Math.cos(r) - h * Math.sin(r), (A[1] + B[1]) / 2 - w * Math.sin(r) + h * Math.cos(r)], s, coChu * 0.8, g));
    }));
    const kb = khungBao(v[0]!)!, x = (kb[0] + kb[2]) / 2, y = (kb[1] + kb[3]) / 2, dt = `S = ${soToaDo(t.dienTich, 1)} m2`;
    ten.push(chu(`t${i}`, [x - t.ten.length * coChu * 0.4, y + coChu * 0.4], t.ten, coChu), chu(`s${i}`, [x - dt.length * coChu * 0.4, y - coChu * 1.2], dt, coChu));
    return { id: ds[i]!.id, loai: "vung", toaDo: phan[0]!.toaDo, ...(phan[0]!.lo.length ? { lo: phan[0]!.lo } : {}), ...(phan.length > 1 ? { phanThem: phan.slice(1) } : {}), thuocTinh: { dienTich_m2: Number(t.dienTich.toFixed(1)) } };
  });
  const kb = khungBao(b.moc.map((m) => m.p))!, ghi = [`Hệ tọa độ: ${tenHe(b.he)}`, b.nguon];
  return [
    { ten: "Ranh thửa", mau: "#e53935", level: 1, netDay: 2, doiTuong: ranh },
    { ten: "Mốc ranh", mau: "#1e88e5", level: 2, doiTuong: b.moc.map((m, i): DoiTuong => ({ id: `m${i}`, loai: "diem", toaDo: [m.p], nhan: m.ten, thuocTinh: { X: m.p[1], Y: m.p[0] } })) },
    { ten: "Chiều dài cạnh", mau: "#43a047", level: 3, doiTuong: [...canh.values()] },
    { ten: "Tên thửa, diện tích", mau: "#8e24aa", level: 4, doiTuong: ten },
    { ten: "Ghi chú", mau: "#6d4c41", level: 5, doiTuong: ghi.map((s, i) => chu(`g${i}`, [kb[0], kb[1] - coChu * (4 + 2 * i)], s, coChu)) },
  ];
}

const VIEN: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
export async function excelDoThua(b: BangDo, anh: AnhExcel[] = []): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook(), fTd = `0.${"0".repeat(b.le)}`;
  wb.creator = "GIS Sơn La";
  const trang = (ten: string, tieuDe: string, rong: number[]) => {
    const ws = wb.addWorksheet(ten, { pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    rong.forEach((w, i) => (ws.getColumn(i + 1).width = w));
    [tieuDe, `Dự án: ${b.duAn}. Hệ tọa độ: ${tenHe(b.he)}. X hướng Bắc, Y hướng Đông, đơn vị mét.`, `${b.nguon}.`].forEach((s, i) => {
      ws.mergeCells(i + 1, 1, i + 1, rong.length);
      const c = ws.getCell(i + 1, 1);
      c.value = s;
      c.font = i ? { italic: true } : { bold: true, size: 13 };
      c.alignment = { wrapText: true, vertical: "top", horizontal: i ? "left" : "center" };
      if (i) ws.getRow(i + 1).height = 15 * Math.ceil(s.length / (rong.reduce((x, y) => x + y, 0) * 0.95));
    });
    return ws;
  };
  const dong = (ws: ExcelJS.Worksheet, h: number, v: ExcelJS.CellValue[], fmt: (string | undefined)[] = [], dam = false) => v.forEach((x, i) => {
    const c = ws.getCell(h, i + 1);
    c.value = x;
    c.border = VIEN;
    if (fmt[i]) c.numFmt = fmt[i]!;
    c.alignment = { vertical: "middle", wrapText: true, ...(dam || (typeof x === "string" && x.length < 24) ? { horizontal: "center" } : {}) };
    if (dam) c.font = { bold: true }, (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF6" } });
  });
  // Bảng theo thửa: mỗi vành khép về mốc đầu để công thức cạnh, diện tích dùng được
  const ws = trang("Tọa độ thửa", "BẢNG TỌA ĐỘ, KÍCH THƯỚC CẠNH THỬA ĐẤT", [12, 17, 17, 14, 16, 14]);
  const tong: { h: number; soMoc: number }[] = [];
  let h = 5;
  for (const t of b.thua) {
    ws.mergeCells(h, 1, h, 6);
    ws.getCell(h, 1).value = t.ten;
    ws.getCell(h++, 1).font = { bold: true };
    dong(ws, h++, ["Số hiệu mốc", "X (m)", "Y (m)", "Cạnh", "Phương vị", "Chiều dài (m)"], [], true);
    const dt: string[] = [], dai: string[] = [];
    for (const { canh, dau } of t.vanh) {
      const d = h, c = h + canh.length; // c: dòng khép
      for (const x of canh) {
        const p = b.moc[x.tu]!.p;
        dong(ws, h, [b.moc[x.tu]!.ten, p[1], p[0], `${b.moc[x.tu]!.ten} - ${b.moc[x.den]!.ten}`, chuGoc(x.phuongVi), { formula: `ROUND(SQRT((B${h + 1}-B${h})^2+(C${h + 1}-C${h})^2),2)`, result: Number(x.dai.toFixed(2)) }], [undefined, fTd, fTd, undefined, undefined, "0.00"]);
        h++;
      }
      const p = b.moc[canh[0]!.tu]!.p;
      dong(ws, h++, [b.moc[canh[0]!.tu]!.ten, p[1], p[0], "", "", ""], [undefined, fTd, fTd]);
      dt.push(`${dau < 0 ? "-" : dt.length ? "+" : ""}ABS(SUMPRODUCT((B${d}:B${c - 1}-B${d})*(C${d + 1}:C${c}-C${d})-(B${d + 1}:B${c}-B${d})*(C${d}:C${c - 1}-C${d})))/2`);
      dai.push(`SUM(F${d}:F${c - 1})`);
    }
    dong(ws, h, ["Chu vi (m)", "", "", "", "", { formula: dai.join("+"), result: Number(t.vanh.reduce((s, v) => s + v.canh.reduce((a, x) => a + Number(x.dai.toFixed(2)), 0), 0).toFixed(2)) }], [, , , , , "#,##0.00"]);
    dong(ws, h + 1, ["Diện tích (m²)", "", "", "", "", { formula: `ROUND(${dt.join("")},1)`, result: Number(t.dienTich.toFixed(1)) }], [, , , , , "#,##0.0"]);
    [h, h + 1].forEach((r) => { ws.mergeCells(r, 1, r, 5); ws.getCell(r, 1).font = ws.getCell(r, 6).font = { bold: true }; });
    tong.push({ h, soMoc: t.vanh.reduce((s, v) => s + v.canh.length, 0) });
    h += 3;
  }
  const wm = trang("Danh sách mốc", "DANH SÁCH TỌA ĐỘ MỐC RANH", [8, 14, 18, 18, 44]);
  dong(wm, 5, ["STT", "Tên mốc", "X (m)", "Y (m)", "Thuộc thửa"], [], true);
  b.moc.forEach((m, i) => dong(wm, 6 + i, [i + 1, m.ten, m.p[1], m.p[0], m.thua.join("; ")], [undefined, undefined, fTd, fTd]));
  const wt = trang("Tổng hợp", "TỔNG HỢP DIỆN TÍCH THỬA ĐẤT", [8, 40, 12, 16, 18]);
  dong(wt, 5, ["STT", "Thửa đất", "Số mốc", "Chu vi (m)", "Diện tích (m²)"], [], true);
  b.thua.forEach((t, i) => dong(wt, 6 + i, [i + 1, t.ten, tong[i]!.soMoc, { formula: `'Tọa độ thửa'!F${tong[i]!.h}`, result: ws.getCell(tong[i]!.h, 6).result as number }, { formula: `'Tọa độ thửa'!F${tong[i]!.h + 1}`, result: Number(t.dienTich.toFixed(1)) }], [, , , "#,##0.00", "#,##0.0"]));
  const cuoi = 6 + b.thua.length;
  dong(wt, cuoi, ["", "Cộng", "", "", { formula: `SUM(E6:E${cuoi - 1})`, result: Number(b.thua.reduce((s, t) => s + Number(t.dienTich.toFixed(1)), 0).toFixed(1)) }], [, , , , "#,##0.0"]);
  wt.getRow(cuoi).font = { bold: true };
  wm.views = [{ state: "frozen", ySplit: 5 }];
  if (anh.length) {
    const wa = trang("Ảnh vệ tinh", "ẢNH VỆ TINH KHU ĐẤT", [15, 15, 15, 15, 15, 15]), R = 640;
    let r = 5;
    anh.forEach((a, i) => {
      if (i) wa.getRow(r - 1).addPageBreak();
      wa.mergeCells(r, 1, r, 6);
      wa.getCell(r, 1).value = a.ten;
      wa.getCell(r, 1).font = { bold: true };
      const cao = (R * a.cao) / a.rong;
      wa.addImage(wb.addImage({ buffer: a.jpg as unknown as ExcelJS.Buffer, extension: "jpeg" }), { tl: { col: 0, row: r }, ext: { width: R, height: cao } });
      r += Math.ceil(cao / 20) + 2;
      wa.mergeCells(r, 1, r, 6);
      wa.getCell(r, 1).value = a.ghiChu;
      wa.getCell(r, 1).font = { italic: true };
      wa.getCell(r, 1).alignment = { wrapText: true, vertical: "top" };
      wa.getRow(r).height = 15 * Math.ceil(a.ghiChu.length / 85);
      r += 3;
    });
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Ghi một định dạng. `ds` là vùng ở hệ phẳng của `b`, cùng thứ tự với `b.thua`. */
export async function ghiDoThua(dang: DangTep, b: BangDo, ds: DoiTuong[], coChu: number, anh?: AnhExcel[]): Promise<Uint8Array> {
  const utf = (s: string) => new TextEncoder().encode(s);
  if (dang === "xlsx") return excelDoThua(b, anh);
  if (dang === "txt" || dang === "csv") return utf(tepDiem(b, dang));
  const lop = lopBanVe(b, ds, coChu);
  if (dang === "kml" || dang === "kmz") {
    const f = hamDoi(b.he, WGS84), doi = (d: DoiTuong): DoiTuong => ({ ...d, toaDo: d.toaDo.map(f), ...(d.lo ? { lo: d.lo.map((v) => v.map(f)) } : {}), ...(d.phanThem ? { phanThem: d.phanThem.map((p) => ({ toaDo: p.toaDo.map(f), ...(p.lo ? { lo: p.lo.map((v) => v.map(f)) } : {}) })) } : {}) });
    const l = lop.slice(0, 2).map((x, i): LopKml => { const goc = x.doiTuong.map((d, n) => ({ ...d, nhan: i ? d.nhan : b.thua[n]!.ten, thuocTinh: { ...d.thuocTinh, nguon: b.nguon } })); return { ten: x.ten, mau: x.mau, doDuc: 1, doDucNen: i ? 0 : 0.25, netDay: 2, doiTuong: goc.map(doi), goc, tenHeGoc: tenHe(b.he) }; });
    return dang === "kml" ? utf(ghiKml(b.duAn, l)) : ghiKmz(b.duAn, l);
  }
  const tc = { chieuCaoChu: coChu, coKyHieu: coChu * 0.25, hienNhan: true, nhanToaDo: false, soThapPhan: 4 };
  return dang === "dgn" ? ghiDgn(lop, tc) : dang === "dxf" ? utf(ghiDxf(lop, tc)) : ghiDwg(lop, tc);
}
