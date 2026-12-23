/**
 * Dự trù tiền sử dụng đất, tiền thuê đất, lệ phí trước bạ, thuế thu nhập cá nhân, phí và lệ phí cấp Giấy chứng nhận (tham khảo).
 * Công thức theo dashboard tra cứu TTHC đất đai (app/js/nghia-vu.js). Mức thu, căn cứ, cảnh báo đọc từ tệp dữ liệu, không đặt trong mã.
 */
import type { HeToaDo } from "../he-toa-do";
import type { PhanVung } from "../kieu";
import { soVn } from "../phan-tich/chi-tieu";
import { phanLopCua, tron, tyLeLop, type BangGia, type DieuChinhGia, type DuLieuGia, type GiaTra, type LoaiGia, type LoaiPnn } from "./bang-gia";

export type MaKhoan = "giao-dat" | "chuyen-muc-dich" | "thue-hang-nam" | "thue-mot-lan" | "le-phi-truoc-ba" | "thue-tncn";
export interface TruongHop { id: string; nhom: string; nhan: string; cachTinh: "binh-thuong" | "theo-thoi-han" | "bang-0"; canCu: string }
export interface CauHinhThu { ghiChuChung: string; khoan: Record<MaKhoan, { ten: string; canCu: string; canhBao?: string[]; mucMacDinh?: number; canXacMinh?: boolean }>; truongHopChuyenMucDich: TruongHop[] }
interface MucLePhi { id: string; noiDung: string; mucThu: number }
export interface DuLieuPhi {
  vanBan: { ten: string; ngay: string; hieuLuc: string };
  thamDinh: { ten: string; viTri: string; mienNop: string; toChucLanDau: [number, number | null, number, string][]; caNhanLanDau: Record<"nha-o" | "kinh-doanh", Record<"do-thi" | "nong-thon", number>>; tyLeBienDong: number };
  lePhi: { viTri: string; caNhanPhuong: MucLePhi[]; toChuc: MucLePhi[]; tyLeCaNhanXa: number };
}
export interface TepGiaDat { nguon: string; giaDat: DuLieuGia; phi: DuLieuPhi; nghiaVu: CauHinhThu }

/** Giá đã chọn trong bảng (tuyến, vị trí) hoặc nhập tay (`tay`, ưu tiên nếu có). */
export interface ChonGia { loai: LoaiGia; tuyen: number | null; viTri: number | null; tay: string }
export interface TsPhi { doiTuong: "ca-nhan" | "to-chuc"; hoSo: "lan-dau" | "bien-dong"; hinhThuc: "cap-moi" | "xac-nhan"; mucDich: "nha-o" | "kinh-doanh"; chiQsdd: boolean; mien: boolean; soTrichLuc: string }
/** `mot-muc`: một tỷ lệ cho cả thửa; `han-muc`: 30/50/100% theo hạn mức giao đất ở (điểm c khoản 2 Điều 10 Nghị quyết 254/2025/QH15). */
export type KieuThu = "mot-muc" | "han-muc";
export interface CachTinh {
  ngay: string; khoan: MaKhoan; truongHop: string; thoiHanGoc: string; daSuDung: string;
  sau: ChonGia; truoc: ChonGia; dc: DieuChinhGia; xenKep: boolean; tmdvDatO: boolean;
  heSo: string; kieuThu: KieuThu; tyLeThu: string; hanMuc: string; canCuHanMuc: string; tyLe: string; giaChuyenNhuong: string; duocTru: string; mienGiam: string;
  coTruocBa: boolean; coPhi: boolean; phi: TsPhi;
}
export interface LopTinh { ten: string; dienTich: string; pSau: string; pTruoc: string }
export interface ThuaTien {
  id: string; ten: string; /** chỉ số xã trong bảng giá */ xa: number | null; /** diện tích đo trên bản vẽ */ dtVe: number | null; phan: PhanVung[]; /** hệ phẳng của `phan` */ he?: HeToaDo; /** có từ 2 dòng: tính theo từng lớp */ lop: LopTinh[]; /** lớp chia theo chiều sâu (khoản 6 Điều 4) */ chieuSau: boolean; cach: CachTinh;
  /** mặt tiền: chỉ số đỉnh đầu, đỉnh cuối (theo chiều vành) của phan[0] */ matTien?: [number, number];
  /** đường đã dùng khi nhận gợi ý vị trí */ giap?: { duong: string; vai: "duong" | "ngo" | "ngach" | "hem"; rong: number | null; viTri: number };
}
export const chonGiaMoi = (loai: LoaiGia): ChonGia => ({ loai, tuyen: null, viTri: null, tay: "" });
export const cachMoi = (ngay: string): CachTinh => ({
  ngay, khoan: "chuyen-muc-dich", truongHop: "nn-giao-khong-thu", thoiHanGoc: "", daSuDung: "", sau: chonGiaMoi("o"), truoc: chonGiaMoi("nn:HNK"), dc: {}, xenKep: false, tmdvDatO: false,
  heSo: "", kieuThu: "mot-muc", tyLeThu: "100", hanMuc: "", canCuHanMuc: "", tyLe: "", giaChuyenNhuong: "", duocTru: "", mienGiam: "", coTruocBa: false, coPhi: false,
  phi: { doiTuong: "ca-nhan", hoSo: "bien-dong", hinhThuc: "cap-moi", mucDich: "nha-o", chiQsdd: true, mien: false, soTrichLuc: "" },
});
export const lopMot = (dienTich: string): LopTinh[] => [{ ten: "", dienTich, pSau: "100", pTruoc: "100" }];

/** Một dòng tính: tiền sau = S × giá sau × hệ số; tiền trước = S × giá trước × hệ số × hệ số thời hạn; phần phải nộp nhân `tyLe` %. */
export interface DongTinh { ten: string; dienTich: number; giaSau: number; giaTruoc: number; heSo: number; heSoTruoc: number; tyLe: number }
export interface KetQuaKhoan { ma: MaKhoan | "phi-gcn"; ten: string; soTien: number; congThuc: string; canCu: string; canhBao: string[]; xacMinh: boolean; dong: DongTinh[]; mienGiam: number; duocTru: number; /** thuế TNCN: giá chuyển nhượng và thuế suất */ v?: number; tyLe?: number; chiTietPhi?: { ten: string; soTien: number; ghiChu: string }[]; truongHop?: TruongHop }
export interface KetQuaThua { thua: ThuaTien; dienTich: number; sau: GiaTra | null; truoc: GiaTra | null; giaSau: number | null; giaTruoc: number | null; khoan: KetQuaKhoan[]; tong: number; canhBao: string[] }

export const tien = (v: number) => `${Math.round(v).toLocaleString("vi-VN")} đồng`;
export const so = (v: number, le = 2) => v.toLocaleString("vi-VN", { maximumFractionDigits: le });
const soO = (s: string, macDinh: number) => { if (!s.trim()) return macDinh; const v = soVn(s); if (v === null || v < 0) throw new Error(`"${s}" không phải số không âm.`); return v; };
export const canGiaDat = (c: CachTinh) => c.khoan !== "thue-tncn" || c.coTruocBa;
/** Trước bạ tính riêng khi khoản chính không phải trước bạ. */
export const laCmd = (c: CachTinh) => c.khoan === "chuyen-muc-dich";

export function traGia(bg: BangGia, t: ThuaTien, phia: "sau" | "truoc"): GiaTra | null {
  const c = t.cach, g = c[phia];
  if (g.tay.trim()) { const v = soVn(g.tay); return v === null || v <= 0 ? null : { gia: v, goc: v, heSo: 1, buoc: [], moTa: "Nhập tay", canhBao: [] }; }
  if (g.loai.startsWith("nn:")) return bg.giaNN(t.xa, g.loai.slice(3), c.xenKep);
  if (g.tuyen === null || !g.viTri) return null;
  const datO = g.loai === "tmdv" && c.tmdvDatO && bg.coHieuLuc(1, c.ngay), r = datO ? bg.giaTmdvTuDatO(g.tuyen, g.viTri, c.dc, c.ngay) : bg.giaViTri(g.tuyen, g.viTri, c.dc, c.ngay), tu = bg.tuyen(g.tuyen)!;
  return r && (t.xa !== null && tu.xa !== t.xa ? { ...r, canhBao: [...r.canhBao, `Tuyến thuộc ${bg.D.xa[tu.xa]}, thửa ở ${bg.D.xa[t.xa]}`] } : r);
}

/** Dòng tính của thửa: lớp chiều sâu, có áp sàn "không thấp hơn giá vị trí thấp nhất của tuyến" (điểm d khoản 6 Điều 4). */
function lopCuaThua(t: ThuaTien, sau: GiaTra | null, truoc: GiaTra | null, canTruoc: boolean, ghiChu: string[]) {
  const nhieu = t.lop.length > 1, lop = t.lop.map((l, i) => ({ ten: l.ten || (nhieu ? `Lớp ${i + 1}` : ""), dienTich: soVn(l.dienTich), ps: soO(l.pSau, 100), pt: soO(l.pTruoc, 100) }));
  const thieu = lop.find((l) => l.dienTich === null || l.dienTich <= 0);
  if (thieu) throw new Error(nhieu ? `Nhập diện tích ${thieu.ten.toLowerCase()}.` : "Nhập diện tích thửa đất.");
  const S = lop.reduce((s, l) => s + l.dienTich!, 0);
  const gia = (g: GiaTra | null, p: "ps" | "pt", loai: LoaiGia, chu: string) => {
    if (!g) return lop.map(() => 0);
    const bq = lop.reduce((s, l) => s + l.dienTich! * l[p], 0) / S / 100;
    if (nhieu && t.chieuSau && phanLopCua(loai) && g.thapNhat && g.goc * bq < g.thapNhat - 1e-6 && bq < 1) {
      const san = tron(g.thapNhat * g.heSo);
      ghiChu.push(`Giá đất${chu && ` ${chu}`}: bình quân sau phân lớp thấp hơn giá vị trí thấp nhất của tuyến (${so(g.thapNhat, 0)} đồng/m²), áp bằng giá thấp nhất${g.heSo !== 1 ? `, sau điều chỉnh ${so(san, 0)} đồng/m²` : ""} cho cả thửa (điểm d khoản 6 Điều 4)`);
      return lop.map(() => san);
    }
    return lop.map((l) => tron((g.gia * l[p]) / 100));
  };
  const gs = gia(sau, "ps", t.cach.sau.loai, laCmd(t.cach) ? "sau" : ""), gt = canTruoc ? gia(truoc, "pt", t.cach.truoc.loai, "trước") : lop.map(() => 0);
  return { S, lop: lop.map((l, i) => ({ ten: l.ten, dienTich: l.dienTich!, giaSau: gs[i]!, giaTruoc: gt[i]! })) };
}
/** Chia các lớp theo hạn mức: 30% trong hạn mức, 50% phần vượt không quá 01 lần hạn mức, 100% phần còn lại. */
export function chiaHanMuc<T extends { ten: string; dienTich: number }>(lop: T[], hanMuc: number): (T & { tyLe: number })[] {
  const ra: (T & { tyLe: number })[] = [];
  let da = 0;
  for (const l of lop) {
    let con = l.dienTich;
    for (const [den, tyLe, chu] of [[hanMuc, 30, "trong hạn mức"], [2 * hanMuc, 50, "vượt không quá 01 lần hạn mức"], [Infinity, 100, "vượt quá 01 lần hạn mức"]] as const) {
      const s = Number(Math.min(con, Math.max(0, den - da)).toFixed(6));
      if (!(s > 0)) continue;
      ra.push({ ...l, ten: l.ten ? `${l.ten}, ${chu}` : chu[0]!.toUpperCase() + chu.slice(1), dienTich: s, tyLe });
      (da += s), (con = Number((con - s).toFixed(6)));
    }
  }
  return ra;
}
const cong = (ds: DongTinh[]) => ds.reduce((s, d) => s + (d.dienTich * d.giaSau * d.heSo - d.dienTich * d.giaTruoc * d.heSo * d.heSoTruoc) * (d.tyLe / 100), 0);

/** Lỗi thiếu số liệu ném ra dưới dạng Error để giao diện hiện đúng câu. */
export function tinhThua(bg: BangGia, ch: CauHinhThu, phi: DuLieuPhi, t: ThuaTien): KetQuaThua {
  const c = t.cach, canhBao: string[] = [], khoan: KetQuaKhoan[] = [], cmd = laCmd(c), th = cmd ? ch.truongHopChuyenMucDich.find((x) => x.id === c.truongHop) : undefined;
  const canTruoc = cmd && th?.cachTinh !== "bang-0", sau = canGiaDat(c) ? traGia(bg, t, "sau") : null, truoc = canTruoc ? traGia(bg, t, "truoc") : null;
  if (canGiaDat(c) && !sau) throw new Error(cmd ? "Chọn giá đất sau khi chuyển mục đích." : "Chọn giá đất.");
  if (canTruoc && !truoc) throw new Error(c.truoc.loai.startsWith("nn:") && t.xa === null ? "Chọn xã, phường để có giá đất nông nghiệp." : "Chọn giá đất trước khi chuyển mục đích.");
  const { S, lop } = canGiaDat(c) || soVn(t.lop[0]?.dienTich ?? "") ? lopCuaThua(t, sau, truoc, canTruoc, canhBao) : { S: 0, lop: [] };
  const heSo = soO(c.heSo, 1), mg = Math.min(100, soO(c.mienGiam, 0)), tru = soO(c.duocTru, 0), k = ch.khoan[c.khoan], cb = [...(k.canhBao ?? [])];
  const chuHeSo = heSo !== 1 ? ` × hệ số ${so(heSo, 4)}` : "", chuGia = (p: "giaSau" | "giaTruoc") => lop.map((l) => `${so(l.dienTich)} × ${so(l[p], 0)}`).join(" + ");
  let dong: DongTinh[] = [], congThuc = "", T = NaN, cn: { v?: number; tyLe?: number } = {};
  const don = (tyLe: number) => lop.map((l) => ({ ...l, giaTruoc: 0, heSo, heSoTruoc: 0, tyLe }));
  if (c.khoan === "thue-tncn") {
    const V = soVn(c.giaChuyenNhuong), r = soO(c.tyLe, k.mucMacDinh ?? NaN);
    if (!V || V < 0) throw new Error("Nhập giá chuyển nhượng.");
    T = (V * r) / 100;
    cn = { v: V, tyLe: r };
    congThuc = `${so(V, 0)} (giá chuyển nhượng) × ${so(r)}%`;
  } else if (cmd) {
    let heSoTruoc = 1, chuHan = "";
    if (th?.cachTinh === "bang-0") (heSoTruoc = 0), (chuHan = " (tiền đất trước bằng 0)");
    else if (th?.cachTinh === "theo-thoi-han") {
      const goc = soVn(c.thoiHanGoc), da = soVn(c.daSuDung);
      if (!goc || goc < 0 || da === null || da < 0) throw new Error("Nhập thời hạn giao, thuê đất và thời gian đã sử dụng (năm).");
      if (da > goc) cb.push("Thời gian đã sử dụng lớn hơn thời hạn giao, thuê: tiền đất trước tính bằng 0.");
      heSoTruoc = Math.max(0, goc - da) / goc;
      chuHan = ` × ${so(Math.max(0, goc - da), 4)}/${so(goc, 4)} năm còn lại`;
    }
    const chung = (l: (typeof lop)[number], tyLe: number) => ({ ...l, heSo, heSoTruoc, tyLe });
    if (c.kieuThu === "han-muc") {
      const h = soVn(c.hanMuc);
      if (!h || h < 0) throw new Error("Nhập hạn mức giao đất ở (m²) theo quy định của tỉnh.");
      dong = chiaHanMuc(lop, h).map(({ tyLe, ...l }) => chung(l, tyLe));
      cb.splice(0, cb.length, ...cb.filter((x) => !/^Tỷ lệ thu/.test(x)));
      cb.push("Mức 30%, 50%, 100% theo điểm c khoản 2 Điều 10 Nghị quyết số 254/2025/QH15, Điều 6 Nghị định số 50/2026/NĐ-CP: chỉ áp dụng cho đất vườn, ao, đất nông nghiệp trong cùng thửa có đất ở (hoặc có nguồn gốc gắn liền đất ở theo quy định), một lần cho một hộ gia đình, cá nhân, trên 01 thửa đất.");
      if (lop.length > 1) cb.push("Diện tích trong hạn mức được lấy lần lượt từ lớp 1. Văn bản không quy định thứ tự này, cần thống nhất với cơ quan thuế.");
      if (!c.canCuHanMuc.trim()) cb.push("Chưa ghi căn cứ của hạn mức giao đất ở đã nhập.");
      congThuc = `Tổng của từng phần: (tiền đất sau − tiền đất trước${chuHan})${chuHeSo} × tỷ lệ thu; ${[30, 50, 100].map((p) => [p, dong.filter((d) => d.tyLe === p).reduce((s, d) => s + d.dienTich, 0)] as const).filter(([, s]) => s).map(([p, s]) => `${so(s)} m² thu ${p}%`).join(", ")}`;
    } else {
      const r = soO(c.tyLeThu, 100);
      dong = lop.map((l) => chung(l, r));
      congThuc = lop.length === 1 ? `${so(S)} × (${so(lop[0]!.giaSau, 0)} − ${so(heSoTruoc ? lop[0]!.giaTruoc : 0, 0)}${chuHan})${chuHeSo}${r !== 100 ? ` × ${so(r)}%` : ""}` : `[(${chuGia("giaSau")}) − (${heSoTruoc ? chuGia("giaTruoc") : "0"})${chuHan}]${chuHeSo}${r !== 100 ? ` × ${so(r)}%` : ""}`;
    }
    T = cong(dong);
    if (T < 0) cb.push("Tiền đất sau thấp hơn tiền đất trước: chênh lệch âm, tính bằng 0.");
  } else {
    let r = 100;
    if (c.khoan === "thue-hang-nam") { if (!c.tyLe.trim()) throw new Error("Nhập tỷ lệ phần trăm (%) tính đơn giá thuê đất do UBND tỉnh quy định."); r = soO(c.tyLe, 0); }
    if (c.khoan === "le-phi-truoc-ba") r = soO(c.tyLe, k.mucMacDinh ?? NaN);
    dong = don(r);
    if (c.khoan === "le-phi-truoc-ba") dong = dong.map((d) => ({ ...d, heSo: 1 }));
    T = cong(dong);
    congThuc = `${lop.length > 1 ? `(${chuGia("giaSau")})` : chuGia("giaSau")}${c.khoan === "le-phi-truoc-ba" ? "" : chuHeSo}${r !== 100 ? ` × ${so(r, 3)}%` : ""}${c.khoan === "thue-hang-nam" ? " (mỗi năm)" : ""}`;
  }
  const coTru = c.khoan !== "le-phi-truoc-ba" && c.khoan !== "thue-tncn", coMg = coTru && mg > 0, truDung = coTru && c.khoan !== "thue-hang-nam" ? tru : 0;
  let nop = Math.max(0, T) * (coMg ? 1 - mg / 100 : 1);
  if (coMg) congThuc += `; miễn, giảm ${so(mg)}%`;
  if (truDung) { congThuc += `; trừ ${so(truDung, 0)} đồng được trừ`; if (truDung > nop) cb.push("Khoản được trừ lớn hơn số phải nộp: tính bằng 0, phần chênh lệch xử lý theo quy định."); nop = Math.max(0, nop - truDung); }
  khoan.push({ ma: c.khoan, ten: k.ten, soTien: tron(nop), congThuc, canCu: k.canCu, canhBao: cb, xacMinh: !!k.canXacMinh, dong, mienGiam: coMg ? mg : 0, duocTru: truDung, ...cn, ...(th ? { truongHop: th } : {}) });
  if (c.coTruocBa && c.khoan !== "le-phi-truoc-ba") {
    const b = ch.khoan["le-phi-truoc-ba"], r = b.mucMacDinh ?? NaN, ds = lop.map((l) => ({ ...l, giaTruoc: 0, heSo: 1, heSoTruoc: 0, tyLe: r }));
    khoan.push({ ma: "le-phi-truoc-ba", ten: b.ten, soTien: tron(cong(ds)), congThuc: `${lop.length > 1 ? `(${chuGia("giaSau")})` : chuGia("giaSau")} × ${so(r)}%`, canCu: b.canCu, canhBao: b.canhBao ?? [], xacMinh: !!b.canXacMinh, dong: ds, mienGiam: 0, duocTru: 0 });
  }
  if (c.coPhi) khoan.push(tinhPhi(phi, c.phi, t.xa === null ? null : bg.D.xa[t.xa]!.startsWith("Xã"), S));
  return { thua: t, dienTich: S, sau, truoc, giaSau: sau?.gia ?? null, giaTruoc: canTruoc ? (truoc?.gia ?? null) : null, khoan, tong: khoan.reduce((s, x) => s + x.soTien, 0), canhBao: [...canhBao, ...(sau?.canhBao ?? []), ...(truoc?.canhBao ?? [])].filter((x, i, a) => a.indexOf(x) === i) };
}

/** Phí thẩm định hồ sơ và lệ phí cấp Giấy chứng nhận (Nghị quyết 155/2025/NQ-HĐND). `xa`: thửa ở xã (true) hay phường (false). */
export function tinhPhi(P: DuLieuPhi, ts: TsPhi, xa: boolean | null, dienTich: number): KetQuaKhoan {
  const td = P.thamDinh, lp = P.lePhi, tc = ts.doiTuong === "to-chuc", bd = ts.hoSo === "bien-dong", ds: { ten: string; soTien: number; ghiChu: string }[] = [];
  if (xa === null) throw new Error("Chọn xã, phường để tính phí, lệ phí cấp Giấy chứng nhận.");
  if (ts.mien && !tc) ds.push({ ten: "Phí thẩm định và lệ phí cấp Giấy chứng nhận", soTien: 0, ghiChu: `Miễn nộp: ${td.mienNop}` });
  else {
    const b = tc ? td.toChucLanDau.find((x) => dienTich >= x[0] && (x[1] === null || dienTich < x[1])) : null;
    if (tc && !(b && dienTich > 0)) throw new Error("Nhập diện tích để xác định mức phí thẩm định đối với tổ chức.");
    const goc = b ? b[2] : td.caNhanLanDau[ts.mucDich][xa ? "nong-thon" : "do-thi"], chu = b ? b[3] : `${ts.mucDich === "kinh-doanh" ? "Sử dụng đất kinh doanh" : "Sử dụng đất làm nhà ở"}, khu vực ${xa ? "nông thôn" : "đô thị"}`;
    ds.push({ ten: td.ten, soTien: bd ? tron((goc * td.tyLeBienDong) / 100) : goc, ghiChu: `${chu}${bd ? `; cấp lại, cấp đổi, đăng ký biến động: ${td.tyLeBienDong}% × ${so(goc, 0)}` : "; cấp lần đầu"} (${td.viTri})` });
    const bang = tc ? lp.toChuc : lp.caNhanPhuong, giam = (v: number) => (!tc && xa ? tron((v * lp.tyLeCaNhanXa) / 100) : v);
    const m = bang.find((x) => x.id === (!bd ? (ts.chiQsdd ? "qsdd-lan-dau" : "lan-dau") : ts.hinhThuc === "xac-nhan" ? "chung-nhan-bien-dong" : ts.chiQsdd && !tc ? "qsdd-cap-moi-bien-dong" : "cap-moi-bien-dong"));
    if (m) ds.push({ ten: "Lệ phí cấp Giấy chứng nhận", soTien: giam(m.mucThu), ghiChu: `${m.noiDung}${!tc && xa ? `; cá nhân tại xã: ${lp.tyLeCaNhanXa}% × ${so(m.mucThu, 0)}` : tc ? "; tổ chức" : "; cá nhân tại phường"} (${lp.viTri})` });
    const n = Math.floor(soO(ts.soTrichLuc, 0)), tl = bang.find((x) => x.id === "trich-luc");
    if (n && tl) ds.push({ ten: "Lệ phí trích lục bản đồ, hồ sơ địa chính", soTien: giam(tl.mucThu) * n, ghiChu: `${n} lần × ${so(giam(tl.mucThu), 0)} đồng (${lp.viTri})` });
  }
  return { ma: "phi-gcn", ten: "Phí thẩm định hồ sơ, lệ phí cấp Giấy chứng nhận", soTien: ds.reduce((s, x) => s + x.soTien, 0), congThuc: ds.map((x) => so(x.soTien, 0)).join(" + "), canCu: `${P.vanBan.ten} ngày ${P.vanBan.ngay} (hiệu lực ${P.vanBan.hieuLuc})`, canhBao: [`Kiểm tra các trường hợp được miễn tại ${lp.viTri}.`, "Đô thị, nông thôn (phí thẩm định) lấy theo phường, xã."], xacMinh: false, dong: [], mienGiam: 0, duocTru: 0, chiTietPhi: ds };
}

/** Lớp theo chiều sâu từ diện tích đã chia; đất trước là đất nông nghiệp giữ 100%. */
export const lopChieuSau = (dt: number[], sau: LoaiPnn | LoaiGia, truoc: LoaiGia, ten: (i: number) => string): LopTinh[] =>
  dt.map((s, i) => ({ ten: ten(i), dienTich: so(s, 2), pSau: so(tyLeLop(sau, i + 1)), pTruoc: so(tyLeLop(truoc, i + 1)) }));

const CHU = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
function docBa(n: number, day: boolean): string {
  const tr = Math.floor(n / 100), ch = Math.floor((n % 100) / 10), dv = n % 10, ra: string[] = [];
  if (day || tr) ra.push(`${CHU[tr]} trăm`);
  if (!ch && dv && (day || tr)) ra.push("lẻ");
  if (ch === 1) ra.push("mười");
  else if (ch > 1) ra.push(`${CHU[ch]} mươi`);
  if (dv) ra.push(dv === 1 && ch > 1 ? "mốt" : dv === 5 && ch > 0 ? "lăm" : dv === 4 && ch > 1 ? "tư" : CHU[dv]!);
  return ra.join(" ");
}
/** Số tiền bằng chữ. */
export function docSo(v: number): string {
  let n = Math.round(Math.abs(v));
  if (!n) return "Không đồng";
  const nhom: number[] = [];
  while (n > 0) nhom.unshift(n % 1000), (n = Math.floor(n / 1000));
  const DV = ["", " nghìn", " triệu", " tỷ", " nghìn tỷ", " triệu tỷ"], s = nhom.map((x, j) => (x ? docBa(x, j > 0) + DV[nhom.length - 1 - j]! : "")).filter(Boolean).join(" ");
  return `${s[0]!.toUpperCase()}${s.slice(1)} đồng`;
}
