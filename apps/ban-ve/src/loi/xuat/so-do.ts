/**
 * Sơ đồ khu đất: mỗi thửa/khu đất một trang A4 gồm hình vẽ đúng tỷ lệ (số hiệu góc, chiều dài cạnh, thửa kề), diện tích,
 * bảng tọa độ góc. Tọa độ, chiều dài, diện tích đều tính trên mặt phẳng chiếu của hệ đã chọn, không chỉnh theo hồ sơ.
 * `hinhSoDo` trả nét và chữ theo mm giấy (gốc dưới trái khung), dùng chung cho PDF và ảnh trong Word.
 */
import { PDFDocument, clip, closePath, degrees, endPath, lineTo, moveTo, popGraphicsState, pushGraphicsState, rgb, setLineWidth, setStrokingRgbColor, setTextRenderingMode, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { cacPhanVung, chieuDai, dienTichDoiTuong, khungBao, moiToaDo, vanhCua, type DoiTuong, type ToaDo } from "../kieu";
import { tenHe, type HeToaDo } from "../he-toa-do";
import { diemTrongVung } from "../phan-tich/hinh-hoc";
import { MM, soTyLe, TY_LE_CHUAN } from "./ban-in";
import type { Khoi, O } from "./docx";

export interface TuyChonSoDo {
  he: HeToaDo;
  tieuDe: string;
  /** "tay-bac": đánh số từ góc Tây Bắc, theo chiều kim đồng hồ; "goc": đúng thứ tự đỉnh trong dữ liệu. */
  danhSo: "tay-bac" | "goc";
  /** null = tự chọn tỷ lệ chuẩn lớn nhất vừa khung. */
  tyLe: number | null;
  hienCanh: boolean;
  hienKe: boolean;
  /** Các cột đưa vào phần thông tin: [tên trường, tên hiển thị]. */
  cot: [string, string][];
  donVi: string;
  nguoiLap: string;
  nguoiKiem: string;
  ngay: string;
  ghiChu: string;
}
export interface Goc { so: number; p: ToaDo; den: number; dai: number }
/** Ảnh vệ tinh làm nền: `khung` [Đông, Bắc min, Đông, Bắc max] theo hệ của sơ đồ; `jpg` dùng cho PDF. */
export interface AnhNenKhu { khung: [number, number, number, number]; nguon: string; jpg?: Uint8Array }
export interface Khu { d: DoiTuong; ke: DoiTuong[]; tuCat: boolean; anh?: AnhNenKhu }

const TRUNG = 0.0005; // m: hai đỉnh liền nhau cách dưới 0,5 mm là một góc
const so = (v: number, le: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: le, maximumFractionDigits: le });
/** Tọa độ: không chấm phần nghìn, dấu phẩy thập phân. */
export const soToaDo = (v: number, le = 3) => v.toFixed(le).replace(".", ",");
export const chuDtSoDo = (m2: number) => `${so(m2, 1)} m² (${so(m2 / 1e4, 4)} ha)`;

/** Góc của từng vành, số hiệu chạy liên tục qua các vành. */
export function danhSoGoc(d: DoiTuong, kieu: TuyChonSoDo["danhSo"]): Goc[][] {
  let dem = 0;
  return vanhCua(d).map((vao) => {
    let v = vao.filter((p, i) => { const q = vao[(i + vao.length - 1) % vao.length]!; return vao.length < 2 || Math.hypot(p[0] - q[0], p[1] - q[1]) > TRUNG; });
    if (kieu === "tay-bac" && v.length > 2) {
      let s = 0;
      const [x0, y0] = v[0]!;
      v.forEach((p, i) => { const q = v[(i + 1) % v.length]!; s += (p[0] - x0) * (q[1] - y0) - (q[0] - x0) * (p[1] - y0); });
      if (s > 0) v = [...v].reverse();
      let dau = 0;
      v.forEach((p, i) => { if (p[1] - p[0] > v[dau]![1] - v[dau]![0] + 1e-6) dau = i; });
      v = [...v.slice(dau), ...v.slice(0, dau)];
    }
    const goc = dem;
    dem += v.length;
    return v.map((p, i) => { const j = (i + 1) % v.length, q = v[j]!; return { so: goc + i + 1, p, den: goc + j + 1, dai: Math.hypot(q[0] - p[0], q[1] - p[1]) }; });
  });
}

export interface NetVe { p: ToaDo[]; kin: boolean; day: number; mau: string; nen?: string }
export interface ChuVe { t: string; p: ToaDo; co: number; dam: boolean; mau: string; xoay: number }
export interface HinhSoDo { W: number; H: number; tyLe: number; /** tọa độ ở giữa khung */ tam: ToaDo; net: NetVe[]; vung: ToaDo[][]; cham: ToaDo[]; chu: ChuVe[]; gocBo: number; canhBo: number }

const LE = 13; // mm chừa quanh hình cho số hiệu góc, chiều dài cạnh
const caoChu = (co: number) => (co * 0.72) / MM;
/** Ước rộng chữ (mm) của phông có chân, đủ để tránh chữ đè nhau. */
const rongChu = (t: string, co: number) => ([...t].reduce((s, c) => s + (/[A-ZĐÀ-Ỹ]/.test(c) ? 0.68 : /[ .,:;il]/.test(c) ? 0.28 : 0.5), 0) * co) / MM;

const tyLeSoDo = (kb: readonly number[], W: number, H: number, dat: number | null) => {
  const can = Math.max((kb[2]! - kb[0]!) / (W - 2 * LE), (kb[3]! - kb[1]!) / (H - 2 * LE)) * 1000;
  return dat ?? TY_LE_CHUAN.find((t) => t >= can - 1e-9) ?? Math.ceil(can / 100_000) * 100_000;
};
/** Khung ảnh nền đủ phủ hình của cả PDF (rộng 178, cao 105 đến 150 mm) và Word. */
export function khungNenSoDo(d: DoiTuong, tyLe: number | null): AnhNenKhu["khung"] {
  const kb = khungBao(moiToaDo(d))!, m = Math.max(tyLeSoDo(kb, 178, 105, tyLe), tyLeSoDo(kb, KHUNG_WORD.W, KHUNG_WORD.H, tyLe)) / 1000, x = (kb[0] + kb[2]) / 2, y = (kb[1] + kb[3]) / 2;
  return [x - 89.5 * m, y - 75.5 * m, x + 89.5 * m, y + 75.5 * m];
}
/** Vị trí ảnh nền trong khung (mm, gốc dưới trái). */
export const choAnhNen = (h: HinhSoDo, k: AnhNenKhu["khung"]) => { const m = 1000 / h.tyLe; return { x: h.W / 2 + (k[0] - h.tam[0]) * m, y: h.H / 2 + (k[1] - h.tam[1]) * m, w: (k[2] - k[0]) * m, h: (k[3] - k[1]) * m }; };

export function hinhSoDo(k: Khu, tc: Pick<TuyChonSoDo, "danhSo" | "tyLe" | "hienCanh" | "hienKe">, W: number, H: number): HinhSoDo {
  const kb = khungBao(moiToaDo(k.d));
  if (!kb || k.d.loai !== "vung") throw new Error("Sơ đồ chỉ vẽ được cho vùng.");
  const tyLe = tyLeSoDo(kb, W, H, tc.tyLe);
  const m = 1000 / tyLe, tam: ToaDo = [(kb[0] + kb[2]) / 2, (kb[1] + kb[3]) / 2];
  const g = ([x, y]: ToaDo): ToaDo => [W / 2 + (x - tam[0]!) * m, H / 2 + (y - tam[1]!) * m];
  const net: NetVe[] = [], chu: ChuVe[] = [], cham: ToaDo[] = [];
  const hop: [number, number, number, number][] = [[W - 14, H - 22, W, H]]; // chỗ mũi tên Bắc
  const dat = (t: string, p: ToaDo, co: number, o: { dam?: boolean; mau?: string; xoay?: number } = {}): boolean => {
    const xoay = o.xoay ?? 0, w = rongChu(t, co), h = caoChu(co), c = Math.abs(Math.cos(xoay)), s = Math.abs(Math.sin(xoay));
    const bw = (w * c + h * s) / 2, bh = (w * s + h * c) / 2, b: [number, number, number, number] = [p[0] - bw, p[1] - bh, p[0] + bw, p[1] + bh];
    if (b[0] < 0.5 || b[1] < 0.5 || b[2] > W - 0.5 || b[3] > H - 0.5 || hop.some((q) => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1])) return false;
    hop.push(b);
    chu.push({ t, p, co, dam: !!o.dam, mau: o.mau ?? "#000000", xoay });
    return true;
  };
  if (k.anh) dat(k.anh.nguon, [Math.min(W / 2, rongChu(k.anh.nguon, 6.5) / 2 + 3), 3], 6.5);
  const goc = danhSoGoc(k.d, tc.danhSo), phan = cacPhanVung(k.d);
  const vung = goc.map((v) => v.map((x) => g(x.p)));
  if (tc.hienKe)
    for (const d of k.ke) for (const v of vanhCua(d)) net.push({ p: v.map(g), kin: d.loai === "vung", day: k.anh ? 0.7 : 0.35, mau: k.anh ? "#ffffff" : "#8a8a8a" });
  for (const v of vung) {
    net.push({ p: v, kin: true, day: k.anh ? 1.6 : 1.1, mau: k.anh ? "#ff1744" : "#c62828" });
    cham.push(...v);
  }
  // nhãn khu đất ở giữa, thu nhỏ dần khi thửa hẹp
  const giua = diemTrongVung(phan[0]!.toaDo.map(g), (phan[0]!.lo ?? []).map((v) => v.map(g)));
  const ten = (k.d.nhan ?? "").replace(/\s+/g, " ").trim(), dt = `${so(dienTichDoiTuong(k.d), 1)} m²`;
  if (giua) for (const co of [11, 9, 7.5]) {
    const cao = caoChu(co);
    if (!ten) { if (dat(dt, giua, co, { dam: true })) break; continue; }
    if (dat(ten, [giua[0], giua[1] + cao * 0.8], co, { dam: true })) { dat(dt, [giua[0], giua[1] - cao * 0.8], co); break; }
  }
  // số hiệu góc: phía ngoài, theo đường phân giác; kẹt thì thử các hướng còn lại
  let gocBo = 0, canhBo = 0;
  goc.forEach((v, iv) => {
    const q = vung[iv]!, n = q.length;
    v.forEach((x, i) => {
      const p = q[i]!, a = q[(i + n - 1) % n]!, b = q[(i + 1) % n]!;
      const dv = (t: ToaDo): ToaDo => { const l = Math.hypot(t[0] - p[0], t[1] - p[1]) || 1; return [(t[0] - p[0]) / l, (t[1] - p[1]) / l]; };
      const [u, w] = [dv(a), dv(b)];
      let h: ToaDo = [-(u[0] + w[0]), -(u[1] + w[1])];
      const l = Math.hypot(...h);
      h = l < 0.05 ? [u[1], -u[0]] : [h[0] / l, h[1] / l];
      const thu: ToaDo = [p[0] + h[0] * 0.3, p[1] + h[1] * 0.3];
      if (n > 2 && trongDaGiac(thu, q) !== iv > 0 && iv === 0) h = [-h[0], -h[1]];
      const goc0 = Math.atan2(h[1], h[0]), t = String(x.so);
      const xong = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI].some((dg) => dat(t, [p[0] + Math.cos(goc0 + dg) * 3, p[1] + Math.sin(goc0 + dg) * 3], 8, { dam: true, mau: "#1a3a8f" }));
      if (!xong) gocBo++;
    });
  });
  if (tc.hienCanh)
    goc.forEach((v, iv) => {
      const q = vung[iv]!, n = q.length;
      v.forEach((x, i) => {
        const a = q[i]!, b = q[(i + 1) % n]!, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), t = so(x.dai, 2);
        if (l < rongChu(t, 7.5) + 1.5) return void canhBo++;
        let xoay = Math.atan2(dy, dx);
        if (xoay > Math.PI / 2 + 1e-9) xoay -= Math.PI;
        if (xoay <= -Math.PI / 2 + 1e-9) xoay += Math.PI;
        const gi: ToaDo = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ph: ToaDo = [-dy / l, dx / l];
        // phía ngoài vành trước, không được thì phía trong
        const ngoai = trongDaGiac([gi[0] + ph[0] * 0.2, gi[1] + ph[1] * 0.2], q) ? -1 : 1;
        if (![ngoai, -ngoai].some((s) => dat(t, [gi[0] + ph[0] * 2.3 * s, gi[1] + ph[1] * 2.3 * s], 7.5, { xoay }))) canhBo++;
      });
    });
  if (tc.hienKe)
    for (const d of k.ke) {
      if (d.loai !== "vung" || !d.nhan) continue;
      const v = d.toaDo.map(g), p = diemTrongVung(v, (d.lo ?? []).map((x) => x.map(g)), [2, 2, W - 2, H - 2]);
      if (p) dat(d.nhan.replace(/\s+/g, " ").slice(0, 40), p, 7, { mau: "#6b6b6b" });
    }
  return { W, H, tyLe, tam, net, vung, cham, chu, gocBo, canhBo };
}
function trongDaGiac([x, y]: ToaDo, v: ToaDo[]): boolean {
  let t = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const [a, b] = [v[i]!, v[j]!];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) t = !t;
  }
  return t;
}

/** Đối tượng khác của lớp nằm quanh khu đất (trong khoảng 60% bề rộng mỗi phía). */
export function timKe(d: DoiTuong, ds: DoiTuong[], hop: Map<string, [number, number, number, number] | null>): DoiTuong[] {
  const k = hop.get(d.id);
  if (!k) return [];
  const r = Math.max(k[2] - k[0], k[3] - k[1], 5) * 0.6;
  return ds.filter((x) => { if (x === d || x.loai === "diem" || x.loai === "chu") return false; const b = hop.get(x.id); return !!b && b[0] <= k[2] + r && b[2] >= k[0] - r && b[1] <= k[3] + r && b[3] >= k[1] - r; });
}

const tenKhu = (d: DoiTuong) => (d.nhan ?? "").replace(/\s+/g, " ").trim();
function dongTin(k: Khu, tc: TuyChonSoDo): [string, string][] {
  const tt = tc.cot.map(([c, t]): [string, string] => [t, String(k.d.thuocTinh[c] ?? "").trim()]).filter(([, v]) => v);
  const cv = vanhCua(k.d).reduce((s, v) => s + chieuDai(v, true), 0);
  return [...tt, ["Diện tích", chuDtSoDo(dienTichDoiTuong(k.d))], ["Chu vi", `${so(cv, 2)} m`], ["Hệ tọa độ", tenHe(tc.he)]];
}
function ghiChuTrang(k: Khu, h: HinhSoDo, tc: TuyChonSoDo): string[] {
  const g: string[] = [];
  if (k.tuCat) g.push("CẢNH BÁO: ranh khu đất tự cắt, diện tích không dùng được. Kiểm tra lại hình trước khi sử dụng.");
  if (h.gocBo || h.canhBo) g.push(`${[h.gocBo && `${h.gocBo} số hiệu góc`, h.canhBo && tc.hienCanh && `${h.canhBo} chiều dài cạnh`].filter(Boolean).join(", ")} không đủ chỗ ghi trên hình, xem ở bảng.`);
  if (tc.ghiChu.trim()) g.push(tc.ghiChu.trim());
  return g.filter((s) => !s.startsWith(" không đủ"));
}
type DongTd = [string, string, string, string];
const dongBang = (k: Khu, tc: Pick<TuyChonSoDo, "danhSo">): DongTd[] => danhSoGoc(k.d, tc.danhSo).flatMap((v) => v.map((x): DongTd => [String(x.so), soToaDo(x.p[1]), soToaDo(x.p[0]), `${x.so}-${x.den}: ${so(x.dai, 2)}`]));

const hex = (m: string) => { const n = parseInt(m.slice(1), 16); return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

export async function xuatSoDoPdf(ds: Khu[], tc: TuyChonSoDo, phong: { thuong: Uint8Array; dam: Uint8Array }): Promise<{ pdf: Uint8Array; canhBao: string[] }> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const f = await pdf.embedFont(phong.thuong, { subset: true }), fb = await pdf.embedFont(phong.dam, { subset: true });
  pdf.setTitle(tc.tieuDe || "Sơ đồ khu đất");
  pdf.setCreator("GIS Sơn La");
  const W = 210, H = 297, X0 = 20, X1 = W - 12, RONG = X1 - X0, DAY = 14, den = rgb(0, 0, 0);
  const canhBao: string[] = [];
  let page!: PDFPage;
  const rong = (s: string, co: number, ph: PDFFont = f) => ph.widthOfTextAtSize(s, co) / MM;
  const chu = (s: string, x: number, y: number, co: number, o: { ph?: PDFFont; giua?: boolean; phai?: boolean } = {}) => {
    const w = o.giua || o.phai ? rong(s, co, o.ph) : 0;
    page.drawText(s, { x: (x - (o.giua ? w / 2 : o.phai ? w : 0)) * MM, y: y * MM, size: co, font: o.ph ?? f, color: den });
  };
  const ngat = (s: string, co: number, w: number, ph: PDFFont = f): string[] => {
    const ra: string[] = [];
    let cur = "";
    for (const t of s.split(/\s+/).filter(Boolean)) {
      const thu = cur ? `${cur} ${t}` : t;
      if (cur && rong(thu, co, ph) > w) ra.push(cur), (cur = t);
      else cur = thu;
    }
    return cur ? [...ra, cur] : ra;
  };
  const ke = (x1: number, y1: number, x2: number, y2: number, day = 0.4) => page.drawLine({ start: { x: x1 * MM, y: y1 * MM }, end: { x: x2 * MM, y: y2 * MM }, thickness: day, color: den });
  const CAO = 4.7;
  const COT = [13, 26, 25, 24], RB = COT.reduce((a, b) => a + b, 0), HO = RONG - 2 * RB;
  const veBang = (dong: DongTd[], y: number, cao: number) => {
    // hai khối cạnh nhau, chia đều
    const moi = Math.min(cao, Math.ceil(dong.length / 2)), khoi = dong.length <= Math.min(cao, 8) ? [dong] : [dong.slice(0, moi), dong.slice(moi)];
    khoi.forEach((b, i) => {
      if (!b.length) return;
      const x = X0 + i * (RB + HO);
      const hang = (o: readonly string[], yy: number, dam: boolean) => { let xx = x; o.forEach((s, j) => { chu(s, xx + COT[j]! / 2, yy + 1.3, 9, { ph: dam ? fb : f, giua: true }); xx += COT[j]!; }); };
      hang(["Góc", "X (m)", "Y (m)", "Cạnh (m)"], y - CAO, true);
      b.forEach((r, j) => hang(r, y - CAO * (j + 2), false));
      for (let j = 0; j <= b.length + 1; j++) ke(x, y - CAO * j, x + RB, y - CAO * j, 0.3);
      let xx = x;
      for (const c of [0, ...COT]) (xx += c), ke(xx, y, xx, y - CAO * (b.length + 1), 0.3);
    });
    return CAO * (Math.max(...khoi.map((b) => b.length)) + 1);
  };
  for (const k of ds) {
    page = pdf.addPage([W * MM, H * MM]);
    let y = H - 14;
    if (tc.donVi.trim()) for (const s of ngat(tc.donVi.trim(), 10, RONG, fb)) chu(s, X0, y, 10, { ph: fb }), (y -= 4.6);
    y -= 3;
    for (const s of ngat((tc.tieuDe || "SƠ ĐỒ KHU ĐẤT").trim(), 14, RONG, fb)) chu(s, W / 2, y, 14, { ph: fb, giua: true }), (y -= 6);
    if (tenKhu(k.d)) for (const s of ngat(tenKhu(k.d), 12, RONG, fb)) chu(s, W / 2, y, 12, { ph: fb, giua: true }), (y -= 5.4);
    y -= 1;
    // thông tin: hai cột
    const tin = dongTin(k, tc), nua = Math.ceil(tin.length / 2), rc = RONG / 2 - 3;
    let yMin = y;
    [tin.slice(0, nua), tin.slice(nua)].forEach((b, i) => {
      let yy = y;
      const x = X0 + i * (RONG / 2 + 3);
      for (const [t, v] of b) {
        const nh = `${t}: `, w = rong(nh, 10.5, fb), dg = ngat(v, 10.5, rc - w);
        chu(nh, x, yy, 10.5, { ph: fb });
        (dg.length ? dg : [v]).forEach((s, j) => chu(s, x + w, yy - j * 4.7, 10.5));
        yy -= 5.1 + (Math.max(1, dg.length) - 1) * 4.7;
      }
      yMin = Math.min(yMin, yy);
    });
    y = yMin + 2;
    const dong = dongBang(k, tc), soHang = dong.length <= 8 ? dong.length : Math.ceil(dong.length / 2);
    const KY = tc.nguoiLap.trim() || tc.nguoiKiem.trim() || tc.ngay.trim() ? 30 : 0, GC = 9;
    const con = y - DAY - KY - GC - 9; // 9: dòng tỷ lệ và khoảng trống
    const caoBang = CAO * (soHang + 1), hHinh = Math.min(150, Math.max(105, con - caoBang)), hangVua = Math.max(3, Math.floor((con - hHinh) / CAO + 1e-6) - 1);
    const h = hinhSoDo(k, tc, RONG, hHinh);
    // tỷ lệ người dùng đặt lớn quá: hình tràn khung
    if (h.vung.some((v) => v.some(([a, b]) => a < 0 || b < 0 || a > h.W || b > h.H))) canhBao.push(`"${tenKhu(k.d) || "Khu đất"}" lớn hơn khung ở tỷ lệ ${soTyLe(h.tyLe)}: phần ngoài khung không hiện. Chọn tỷ lệ nhỏ hơn hoặc để tự chọn.`);
    const oy = y - hHinh, P = ([a, b]: ToaDo) => [(X0 + a) * MM, (oy + b) * MM] as const;
    page.pushOperators(pushGraphicsState(), moveTo(X0 * MM, oy * MM), lineTo(X1 * MM, oy * MM), lineTo(X1 * MM, y * MM), lineTo(X0 * MM, y * MM), closePath(), clip(), endPath());
    if (k.anh?.jpg) {
      const c = choAnhNen(h, k.anh.khung);
      page.drawImage(await pdf.embedJpg(k.anh.jpg), { x: (X0 + c.x) * MM, y: (oy + c.y) * MM, width: c.w * MM, height: c.h * MM });
    }
    const duong = (vs: ToaDo[][], kin: boolean) => vs.map((v) => v.map((p, i) => { const [a, b] = P(p); return `${i ? "L" : "M"} ${a.toFixed(3)} ${(-b).toFixed(3)}`; }).join(" ") + (kin ? " Z" : "")).join(" ");
    for (const n of h.net) if (n.p.length > 1) page.drawSvgPath(duong([n.p], n.kin), { x: 0, y: 0, borderColor: hex(n.mau), borderWidth: n.day });
    for (const c of h.cham) { const [a, b] = P(c); page.drawCircle({ x: a, y: b, size: 1.5, color: rgb(1, 1, 1), borderColor: hex("#c62828"), borderWidth: 0.7 }); }
    for (const c of h.chu) {
      const ph = c.dam ? fb : f, w = rong(c.t, c.co, ph) / 2, ca = caoChu(c.co) / 2, [cs, sn] = [Math.cos(c.xoay), Math.sin(c.xoay)];
      const [a, b] = P([c.p[0] - w * cs + ca * sn, c.p[1] - w * sn - ca * cs]);
      const o = { x: a, y: b, size: c.co, font: ph, rotate: degrees((c.xoay * 180) / Math.PI) };
      page.pushOperators(pushGraphicsState(), setTextRenderingMode(1), setStrokingRgbColor(1, 1, 1), setLineWidth(1.6));
      page.drawText(c.t, { ...o, color: rgb(1, 1, 1) });
      page.pushOperators(popGraphicsState());
      page.drawText(c.t, { ...o, color: hex(c.mau) });
    }
    page.pushOperators(popGraphicsState());
    page.drawRectangle({ x: X0 * MM, y: oy * MM, width: RONG * MM, height: hHinh * MM, borderWidth: 0.8, borderColor: den });
    const bx = X1 - 7, by = y - 17;
    page.drawSvgPath(`M 0 ${-9 * MM} L ${2.2 * MM} 0 L 0 ${-1.8 * MM} Z`, { x: bx * MM, y: by * MM, color: den, borderColor: den, borderWidth: 0.4 });
    page.drawSvgPath(`M 0 ${-9 * MM} L ${-2.2 * MM} 0 L 0 ${-1.8 * MM} Z`, { x: bx * MM, y: by * MM, color: rgb(1, 1, 1), borderColor: den, borderWidth: 0.4 });
    chu("B", bx, by + 10.5, 10, { ph: fb, giua: true });
    y = oy - 5;
    chu(`Tỷ lệ ${soTyLe(h.tyLe)}`, X0 + RONG / 2, y, 11, { ph: fb, giua: true });
    chu(`1 cm trên bản vẽ bằng ${so(h.tyLe / 100, h.tyLe % 100 ? 1 : 0)} m trên thực địa`, X1, y, 8.5, { phai: true });
    chu("Bảng tọa độ góc", X0, y, 11, { ph: fb });
    y -= 2.5;
    const vuaHet = soHang <= hangVua, lay = dong.length <= 8 && vuaHet ? dong.length : Math.min(dong.length, hangVua * 2);
    y -= veBang(dong.slice(0, lay), y, hangVua) + 4;
    let het = lay;
    while (het < dong.length) {
      page = pdf.addPage([W * MM, H * MM]);
      y = H - 16;
      chu(`${tenKhu(k.d) || "Khu đất"}: bảng tọa độ góc (tiếp)`.slice(0, 100), X0, y, 11, { ph: fb });
      y -= 3;
      const n = Math.floor((y - DAY - KY - GC) / CAO) - 1;
      y -= veBang(dong.slice(het, het + n * 2), y, n) + 4;
      het += n * 2;
    }
    const gc = ghiChuTrang(k, h, tc).flatMap((s) => ngat(s, 9, RONG)).slice(0, 3);
    gc.forEach((s, i) => chu(s, X0, y - i * 3.8, 9));
    if (KY) {
      const yk = DAY + 24, x1 = X0 + RONG * 0.25, x2 = X0 + RONG * 0.75;
      if (tc.ngay.trim()) chu(tc.ngay.trim(), x2, yk, 10.5, { giua: true });
      if (tc.nguoiKiem.trim()) chu("Người kiểm tra", x1, yk - 5, 10.5, { ph: fb, giua: true }), chu(tc.nguoiKiem.trim(), x1, DAY, 10.5, { ph: fb, giua: true });
      if (tc.nguoiLap.trim()) chu("Người lập", x2, yk - 5, 10.5, { ph: fb, giua: true }), chu(tc.nguoiLap.trim(), x2, DAY, 10.5, { ph: fb, giua: true });
    }
    if (k.tuCat) canhBao.push(`"${tenKhu(k.d) || "Khu đất"}" có ranh tự cắt: diện tích trên sơ đồ không dùng được.`);
  }
  return { pdf: await pdf.save({ useObjectStreams: false }), canhBao };
}

/* ------------------------------------------------------------------ Word */
type NguCanh = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export function veSoDo(g: NguCanh, h: HinhSoDo, px: number, nen?: { anh: CanvasImageSource; khung: AnhNenKhu["khung"] } | null): void {
  const s = px / h.W, X = (x: number) => x * s, Y = (y: number) => (h.H - y) * s, pt = s / MM;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, px, h.H * s);
  if (nen) { const c = choAnhNen(h, nen.khung); g.drawImage(nen.anh, X(c.x), Y(c.y + c.h), c.w * s, c.h * s); }
  g.lineJoin = "round";
  for (const n of h.net) {
    g.beginPath();
    n.p.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
    if (n.kin) g.closePath();
    g.strokeStyle = n.mau;
    g.lineWidth = Math.max(0.8, n.day * pt);
    g.stroke();
  }
  for (const [x, y] of h.cham) {
    g.beginPath();
    g.arc(X(x), Y(y), 1.5 * pt, 0, 7);
    g.fillStyle = "#fff";
    g.fill();
    g.strokeStyle = "#c62828";
    g.lineWidth = 0.7 * pt;
    g.stroke();
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  const viet = (t: string, x: number, y: number, co: number, dam: boolean, mau: string, xoay: number) => {
    g.save();
    g.translate(X(x), Y(y));
    g.rotate(-xoay);
    g.font = `${dam ? "bold " : ""}${co * pt}px "Times New Roman", "Liberation Serif", serif`;
    g.strokeStyle = "#fff";
    g.lineWidth = 1.8 * pt;
    g.strokeText(t, 0, 0);
    g.fillStyle = mau;
    g.fillText(t, 0, 0);
    g.restore();
  };
  for (const c of h.chu) viet(c.t, c.p[0], c.p[1], c.co, c.dam, c.mau, c.xoay);
  const bx = h.W - 7, by = h.H - 17;
  for (const d of [1, -1]) {
    g.beginPath();
    g.moveTo(X(bx), Y(by + 9));
    g.lineTo(X(bx + 2.2 * d), Y(by));
    g.lineTo(X(bx), Y(by + 1.8));
    g.closePath();
    g.fillStyle = d > 0 ? "#000" : "#fff";
    g.fill();
    g.strokeStyle = "#000";
    g.lineWidth = 0.4 * pt;
    g.stroke();
  }
  viet("B", bx, by + 12, 10, true, "#000", 0);
  g.strokeStyle = "#000";
  g.lineWidth = 0.8 * pt;
  g.strokeRect(0.4 * pt, 0.4 * pt, px - 0.8 * pt, h.H * s - 0.8 * pt);
}
export const KHUNG_WORD = { W: 160, H: 110 };
/** Bảng số hiệu góc, tọa độ, chiều dài cạnh cho Word. */
export function bangGoc(d: DoiTuong, danhSo: TuyChonSoDo["danhSo"]): Khoi {
  const dong = dongBang({ d, ke: [], tuCat: false }, { danhSo }), dau = ["Góc", "X (m)", "Y (m)", "Cạnh (m)"], phai = (r: DongTd): O[] => [r[0], { chu: r[1], phai: true }, { chu: r[2], phai: true }, r[3]];
  if (dong.length <= 8) return { loai: "bang", cot: [24, 46, 46, 44], dau, dong: dong.map(phai) };
  const n = Math.ceil(dong.length / 2);
  return { loai: "bang", cot: [12, 25, 23, 20, 12, 25, 23, 20], dau: [...dau, ...dau], dong: dong.slice(0, n).map((r, i) => [...phai(r), ...(dong[i + n] ? phai(dong[i + n]!) : ["", "", "", ""])]) };
}
/** Nội dung Word của một khu đất; `png`: ảnh của hình vẽ `h` (khung KHUNG_WORD). */
export function khoiSoDo(k: Khu, h: HinhSoDo, png: Uint8Array, tc: TuyChonSoDo): Khoi[] {
  const ra: Khoi[] = [];
  if (tc.donVi.trim()) ra.push({ loai: "doan", chu: tc.donVi.trim(), dam: true });
  ra.push({ loai: "doan", chu: tc.tieuDe.trim() || "SƠ ĐỒ KHU ĐẤT", dam: true, giua: true, co: 14, giuVoiSau: true });
  if (tenKhu(k.d)) ra.push({ loai: "doan", chu: tenKhu(k.d), dam: true, giua: true, giuVoiSau: true });
  for (const [t, v] of dongTin(k, tc)) ra.push({ loai: "doan", chu: `${t}: ${v}` });
  ra.push({ loai: "anh", png, rongMm: h.W, caoMm: h.H, moTa: `Sơ đồ ${tenKhu(k.d) || "khu đất"}` }, { loai: "doan", chu: `Tỷ lệ ${soTyLe(h.tyLe)}`, dam: true, giua: true });
  ra.push(bangGoc(k.d, tc.danhSo));
  for (const s of ghiChuTrang(k, h, tc)) ra.push({ loai: "doan", chu: s, nghieng: true });
  const ky = (t: string, ten: string, ngay = "") => (ten.trim() ? [{ chu: ngay || " ", nghieng: !!ngay }, { chu: t, dam: true }, { chu: " " }, { chu: " " }, { chu: " " }, { chu: ten.trim(), dam: true }] : ngay ? [{ chu: ngay, nghieng: true }] : []);
  if (tc.nguoiLap.trim() || tc.nguoiKiem.trim() || tc.ngay.trim()) ra.push({ loai: "khung", cot: [80, 80], lui: 0, o: [ky("Người kiểm tra", tc.nguoiKiem), ky("Người lập", tc.nguoiLap, tc.ngay.trim())] });
  return ra;
}
