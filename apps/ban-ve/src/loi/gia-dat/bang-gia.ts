/**
 * Tra Bảng giá đất tỉnh Sơn La (Quy định kèm theo Nghị quyết 152/2025/NQ-HĐND, sửa đổi tại Nghị quyết 28/2026/NQ-HĐND).
 * Cùng cách hiểu với dashboard tra cứu TTHC đất đai (app/js/gia-dat.js) và phần mềm GPMB; đối chiếu ở test/dot-12.test.ts.
 */
import { khongDau } from "../nhap/bang";

export type LoaiPnn = "o" | "tmdv" | "skc";
/** `nn:LUC`… là đất nông nghiệp. */
export type LoaiGia = LoaiPnn | `nn:${string}`;
type Moc = { tu: string; can: string };
export interface ThayDoi { doiTen?: Moc & { ten: string }; doiNhom?: Moc & { ten: string }; baiBo?: Moc }
type TuyenTho = [number, number, number, string, string, number, string, (number | null)[], string[]?, ThayDoi?];
export interface DuLieuGia { phienBan: string; donVi: number; vanBan: { ten: string; hieuLucTu: string }[]; xa: string[]; nhom: string[]; tenNN: Record<string, string>; nn: [number, string, number, string][]; nnToanTinh: [string, number, string][]; kcn: [string, number, number, string][]; tuyen: TuyenTho[] }
export interface Tuyen { i: number; loai: LoaiPnn; xa: number; vb: number; bang: string; stt: string; nhom: string; ten: string; vt: (number | null)[]; canhBao: string[]; thayDoi: ThayDoi; tim: string }
export interface TuyenTim extends Tuyen { chuaHieuLuc: boolean; daBaiBo: Moc | null; tenCu: string | null }
export type LoaiMat = "duong" | "ngo" | "ngach" | "hem";
export type SoMat = Partial<Record<LoaiMat, number>>;
export interface DieuChinhGia { mat?: SoMat; chenhCao?: boolean; duongDat?: boolean }
export interface GiaTra { /** đồng/m² */ gia: number; /** giá trong bảng, đồng/m² */ goc: number; /** hệ số các điều chỉnh, chưa làm tròn */ heSo: number; buoc: string[]; moTa: string; canhBao: string[]; tuyen?: number; /** giá vị trí thấp nhất của tuyến (đồng/m²), để áp sàn sau phân lớp */ thapNhat?: number }

const PNN: LoaiPnn[] = ["o", "tmdv", "skc"];
export const TEN_LOAI: Record<LoaiPnn, string> = { o: "Đất ở", tmdv: "Đất thương mại, dịch vụ", skc: "Đất cơ sở sản xuất phi nông nghiệp" };
export const MAT: [LoaiMat, string, number, number][] = [["duong", "đường (phố)", 8, 15], ["ngo", "ngõ", 4, 8], ["ngach", "ngách", 2, 4], ["hem", "hẻm", 1, 2]];
const TRAN_MAT = 20;
/** Bỏ sai số nhị phân trước khi làm tròn (0,5 đồng làm tròn lên). */
export const tron = (v: number) => Math.round(Number(v.toPrecision(14)));
const chuan = (s: string) => khongDau(s).replace(/\s+/g, " ");
const boSo = (s: string) => s.replace(/^\d+\.\s*/, "");

/**
 * Khoản 5 Điều 4: tăng giá khi thửa có từ 02 mặt tiếp giáp. Số mặt kể cả mặt dùng để xác định vị trí.
 * Có từ 02 mặt đường thì cặp mặt đường tính 15% thay cho 2 × 8%; tổng tối đa 20% (điểm d).
 */
export function tyLeMatTiepGiap(mat: SoMat | undefined) {
  const n = Object.fromEntries(MAT.map(([k]) => [k, Math.max(0, Math.floor(mat?.[k] || 0))])) as Record<LoaiMat, number>, soMat = MAT.reduce((s, [k]) => s + n[k], 0);
  let tong = 0, capA = false;
  const chiTiet: string[] = [];
  if (soMat < 2) return { soMat, phanTram: 0, tong, vuotTran: false, chiTiet, moTa: "" };
  const cung = MAT.filter(([k]) => n[k]).length === 1;
  for (const [k, ten, moi, hai] of MAT) {
    let x = n[k];
    if (x >= 2 && !capA && (k === "duong" || cung)) (capA = true), (tong += hai), (x -= 2), chiTiet.push(`02 mặt ${ten} ${hai}% (điểm a)`);
    if (x) (tong += x * moi), chiTiet.push(`${x > 1 ? `${x} mặt` : "mặt"} ${ten} ${x > 1 ? `${x} × ` : ""}${moi}% (điểm ${capA ? "b" : "c"})`);
  }
  return { soMat, phanTram: Math.min(tong, TRAN_MAT), tong, vuotTran: tong > TRAN_MAT, chiTiet, moTa: MAT.filter(([k]) => n[k]).map(([k, ten]) => `${n[k]} ${ten}`).join(", ") };
}

/** Khoản 6 Điều 4: tỷ lệ giá từng lớp theo chiều sâu so với lớp 1. */
export const PHAN_LOP = {
  o: { tyLe: 0.6, moc: [20, 40, 60, 80], canCu: "điểm a khoản 6 Điều 4" },
  pnn: { tyLe: 0.5, moc: [40, 80, 120], canCu: "điểm b khoản 6 Điều 4" },
} as const;
export const phanLopCua = (loai: LoaiGia) => (loai.startsWith("nn:") ? null : loai === "o" ? PHAN_LOP.o : PHAN_LOP.pnn);
/** `lop` từ 1; đất nông nghiệp không phân lớp (100%). */
export function tyLeLop(loai: LoaiGia, lop: number): number {
  const c = phanLopCua(loai);
  return c ? Math.round(c.tyLe ** (Math.min(lop, c.moc.length + 1) - 1) * 10000) / 100 : 100;
}
export const tenLop = (loai: LoaiGia, lop: number) => {
  const m: readonly number[] = phanLopCua(loai)?.moc ?? [], i = lop - 1;
  return `Lớp ${lop} (${i === 0 ? `đến ${m[0]} m` : i < m.length ? `trên ${m[i - 1]} m đến ${m[i]} m` : `trên ${m[m.length - 1]} m`})`;
};

export type BangGia = ReturnType<typeof taoBangGia>;
export function taoBangGia(D: DuLieuGia) {
  const chiMuc: Tuyen[] = D.tuyen.map((t, i) => {
    const td = t[9] ?? {}, nhom = D.nhom[t[5]] ?? "";
    return { i, loai: PNN[t[0]]!, xa: t[1], vb: t[2], bang: t[3], stt: t[4] === "-" ? "" : t[4], nhom, ten: t[6], vt: t[7], canhBao: t[8] ?? [], thayDoi: td, tim: chuan([nhom, t[6], td.doiTen?.ten, td.doiNhom?.ten].filter(Boolean).join(" ")) };
  });
  const coHieuLuc = (vb: number, ngay: string) => D.vanBan[vb]!.hieuLucTu <= ngay;
  /** Khoản 3 Điều 4 (giảm 30% do chênh cao) bị bãi bỏ tại Điều 2 Nghị quyết 28/2026. */
  const boChenhCao = (ngay: string) => coHieuLuc(1, ngay);
  const tenVB = (vb: number) => (vb === 1 ? "Nghị quyết 28/2026/NQ-HĐND" : "Nghị quyết 152/2025/NQ-HĐND");
  const taiNgay = (t: Tuyen, ngay: string): TuyenTim => {
    const { doiTen, doiNhom, baiBo } = t.thayDoi, sau = (m?: Moc) => !!m && ngay >= m.tu;
    return { ...t, chuaHieuLuc: !coHieuLuc(t.vb, ngay), daBaiBo: sau(baiBo) ? baiBo! : null, tenCu: sau(doiTen) ? t.ten : null, ten: sau(doiTen) ? doiTen!.ten : t.ten, nhom: sau(doiNhom) ? doiNhom!.ten : t.nhom };
  };
  /** Tuyến chưa có hiệu lực, đã bãi bỏ tại ngày tính xếp sau. `xa` null: toàn tỉnh. */
  function timTuyen({ loai, xa, q = "", ngay, toiDa = 60 }: { loai: LoaiPnn; xa: number | null; q?: string; ngay: string; toiDa?: number }): { ds: TuyenTim[]; tong: number } {
    const tu = chuan(q).split(" ").filter(Boolean);
    const ds = chiMuc.filter((t) => t.loai === loai && (xa === null || t.xa === xa) && tu.every((w) => t.tim.includes(w))).map((t) => taiNgay(t, ngay));
    const hang = (t: TuyenTim) => (t.daBaiBo ? 2 : t.chuaHieuLuc ? 1 : 0);
    ds.sort((a, b) => hang(a) - hang(b) || a.xa - b.xa || a.i - b.i);
    return { ds: ds.slice(0, toiDa), tong: ds.length };
  }
  const moTa = (t: Tuyen, viTri: number, ngay: string) => {
    const x = taiNgay(t, ngay);
    return `${TEN_LOAI[t.loai]}, ${D.xa[t.xa]}${t.stt ? `, STT ${t.stt}` : ""}: ${x.nhom ? `${boSo(x.nhom)}, ` : ""}${x.ten}, vị trí ${viTri} (Bảng ${t.bang}, ${tenVB(t.vb)}${x.ten !== t.ten || x.nhom !== t.nhom ? "; tên điều chỉnh tại Phụ lục IV Nghị quyết 28/2026" : ""})`;
  };
  function giaNN(xa: number | null, ma: string, xenKep = false): GiaTra | null {
    const r = D.nn.find((x) => x[0] === xa && x[1] === ma), t = r ? null : D.nnToanTinh.find((x) => x[0] === ma);
    if (!r && !t) return null;
    const goc = (r ? r[2] : t![1]) * D.donVi, heSo = xenKep ? 1.5 : 1;
    return { gia: tron(goc * heSo), goc, heSo, buoc: xenKep ? ["đất nông nghiệp trong cùng thửa có đất ở hoặc xen kẹt với đất ở: tăng 50% (khoản 1 Điều 6)"] : [], moTa: `${D.tenNN[ma]}, ${r ? D.xa[xa!] : "toàn tỉnh"} (Bảng ${r ? r[3] : t![2]}, ${tenVB(0)})`, canhBao: [] };
  }
  /** Thứ tự: giá vị trí → mặt tiếp giáp → chênh cao → đường đất. */
  function giaViTri(i: number, viTri: number, dc: DieuChinhGia, ngay: string): GiaTra | null {
    const t = chiMuc[i], g = t?.vt[viTri - 1];
    if (!t || g == null) return null;
    const goc = g * D.donVi, buoc: string[] = [], m = tyLeMatTiepGiap(dc.mat);
    let heSo = 1;
    if (m.phanTram) (heSo *= 1 + m.phanTram / 100), buoc.push(`tiếp giáp ${m.soMat} mặt (${m.moTa}): tăng ${m.phanTram}%${m.vuotTran ? ` (tổng ${m.tong}%, áp mức tối đa 20% tại điểm d)` : ""} (khoản 5 Điều 4)`);
    if (dc.chenhCao && !boChenhCao(ngay)) (heSo *= 0.7), buoc.push("chênh cao từ 1,5 m trở lên: giảm 30% (khoản 3 Điều 4)");
    if (dc.duongDat && viTri >= 2) (heSo *= 0.7), buoc.push(`vị trí ${viTri}, mặt đường là đường đất: 70% (khoản 4 Điều 4)`);
    const x = taiNgay(t, ngay);
    return {
      gia: tron(goc * heSo), goc, heSo, buoc, moTa: moTa(t, viTri, ngay), tuyen: i, thapNhat: Math.min(...t.vt.filter((v): v is number => v != null)) * D.donVi,
      canhBao: [...t.canhBao.map((c) => `${c} (đúng như văn bản)`), ...(x.chuaHieuLuc ? [`Tuyến thuộc ${tenVB(t.vb)}, có hiệu lực từ ${ngayVn(D.vanBan[t.vb]!.hieuLucTu)}, sau ngày tính giá`] : []), ...(x.daBaiBo ? [`Tuyến đã bị bãi bỏ từ ${ngayVn(x.daBaiBo.tu)} (${x.daBaiBo.can})`] : [])],
    };
  }
  /** Tuyến tương ứng ở bảng của loại đất khác. */
  const cungTuyen = (i: number, loai: LoaiPnn) => { const t = chiMuc[i]!; return chiMuc.find((x) => x.loai === loai && x.xa === t.xa && x.vb === t.vb && x.ten === t.ten && x.stt === t.stt) ?? null; };
  /** Khoản 8 Điều 7 (bổ sung tại khoản 6 Điều 1 Nghị quyết 28/2026): đất TMDV có nguồn gốc đất ở bằng 90% đơn giá đất ở cùng vị trí, cùng tuyến. */
  function giaTmdvTuDatO(i: number, viTri: number, dc: DieuChinhGia, ngay: string): GiaTra | null {
    const o = chiMuc[i]?.loai === "tmdv" ? cungTuyen(i, "o") : null, r = o && giaViTri(o.i, viTri, dc, ngay);
    return r && { ...r, gia: tron(r.gia * 0.9), heSo: r.heSo * 0.9, buoc: ["đất thương mại, dịch vụ của hộ gia đình, cá nhân có nguồn gốc từ đất ở: 90% đơn giá đất ở (khoản 8 Điều 7, bổ sung tại khoản 6 Điều 1 Nghị quyết 28/2026)", ...r.buoc], moTa: `90% giá ${r.moTa}` };
  }
  return { D, tuyen: (i: number) => chiMuc[i], taiNgay, coHieuLuc, boChenhCao, timTuyen, giaNN, giaViTri, giaTmdvTuDatO, cungTuyen, maNN: Object.keys(D.tenNN), tenLoai: (l: LoaiGia) => (l.startsWith("nn:") ? D.tenNN[l.slice(3)]! : TEN_LOAI[l as LoaiPnn]) };
}
export const ngayVn = (d: string) => d.split("-").reverse().join("/");
export const ngayIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
