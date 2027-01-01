/**
 * Tự nạp gói bản đồ mới từ một thư mục trên máy (vd. thư mục Google Drive đồng bộ). Chỉ bản cài.
 * Mỗi chủ đề lấy gói có ngày lập mới nhất trong thư mục; mới hơn gói trong máy thì nạp. Chỉ đọc, không ghi hay xóa gì trong thư mục.
 */
import { chuDeCua, kiemPhienBanGoi, type ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { docChuZip, docMucZip, mucLucZip, type NguonDoan } from "../loi/zip-doan";
import { docCacGoiRung, ghiGoiTheoXa } from "./kho-rung";
import { napKemTacDong } from "./tac-dong";
import type { TacDong } from "../loi/tac-dong";

const KHOA = "bvtd-thu-muc-goi";
interface TepNho { co: number; sua: number; chuDe: string; ten: string; ngayTao: string; daNap?: boolean }
export interface ThuMucGoi { duongDan: string; tu: boolean; /** đã đọc chỉ mục: khỏi mở lại tệp chưa đổi */ tep: Record<string, TepNho> }
export function docThuMucGoi(): ThuMucGoi {
  try {
    const x = JSON.parse(localStorage.getItem(KHOA) ?? "{}") as Partial<ThuMucGoi>;
    return { duongDan: typeof x.duongDan === "string" ? x.duongDan : "", tu: x.tu !== false, tep: x.tep && typeof x.tep === "object" ? x.tep : {} };
  } catch {
    return { duongDan: "", tu: true, tep: {} };
  }
}
export const luuThuMucGoi = (t: ThuMucGoi) => localStorage.setItem(KHOA, JSON.stringify(t));

/** Người dùng xóa gói khỏi máy: gói cùng chủ đề đã thấy trong thư mục (không mới hơn bản vừa xóa) coi như đã nạp, để lần sau không tự nạp lại. */
export function ghiDaXoaGoi(chuDe: string, ngayTao: string): void {
  const t = docThuMucGoi();
  if (Object.values(t.tep).some((x) => x.chuDe === chuDe)) luuThuMucGoi({ ...t, tep: Object.fromEntries(Object.entries(t.tep).map(([k, x]) => [k, x.chuDe === chuDe && x.ngayTao <= ngayTao ? { ...x, daNap: true } : x])) });
}

export type TrangThaiGoi = "moi" | "da-co" | "cu-hon" | "da-xoa" | "loi";
export const TEN_TRANG_THAI: Record<TrangThaiGoi, string> = { moi: "Mới, sẽ nạp", "da-co": "Đã có trong máy", "cu-hon": "Cũ hơn gói đang dùng", "da-xoa": "Đã nạp trước đây rồi xóa khỏi máy", loi: "Chưa đọc được" };
export interface GoiThay { tep: string; co: number; ten: string; chuDe: string; ngayTao: string; tt: TrangThaiGoi; loi?: string }

export const tenGoi = (g: ChiMucGoiRung) => g.tenChuDe ?? "Bản đồ rừng (3 loại rừng, hiện trạng)";
const goi = async <T,>(lenh: string, ts: Record<string, unknown>) => (await import("@tauri-apps/api/core")).invoke<T>(lenh, ts);
const nguonTep = (thuMuc: string, ten: string, co: number): NguonDoan => ({ co, doc: async (tu, dai) => new Uint8Array(await goi<ArrayBuffer>("doc_doan_goi", { thuMuc, ten, tu, dai })) });

export async function xemThuMuc(duongDan: string): Promise<GoiThay[]> {
  const ds = await goi<[string, number, number][]>("liet_ke_goi", { thuMuc: duongDan });
  const nho = docThuMucGoi(), cu = nho.duongDan === duongDan ? nho.tep : {}, tep: Record<string, TepNho> = {};
  const trongMay = new Map((await docCacGoiRung()).map((g) => [chuDeCua(g), g.ngayTao]));
  const kq: GoiThay[] = [];
  for (const [ten, co, sua] of ds) {
    let t = cu[ten];
    if (!t || t.co !== co || t.sua !== sua) {
      try {
        const n = nguonTep(duongDan, ten, co), ml = await mucLucZip(n), s = await docChuZip(n, ml, "chi-muc.json"), cm = s ? (JSON.parse(s) as ChiMucGoiRung) : null;
        if (cm?.loai !== "du-lieu-rung-theo-xa") throw new Error("Không phải gói bản đồ của phần mềm.");
        kiemPhienBanGoi(cm);
        const thieu = cm.xa.filter((x) => !ml.has(x.tep));
        if (thieu.length) throw new Error(`Gói thiếu dữ liệu của ${thieu.length} xã.`);
        t = { co, sua, chuDe: chuDeCua(cm), ten: tenGoi(cm), ngayTao: cm.ngayTao };
      } catch (e) {
        kq.push({ tep: ten, co, ten, chuDe: "", ngayTao: "", tt: "loi", loi: thongDiepLoi(e) });
        continue;
      }
    }
    tep[ten] = t;
    const co2 = trongMay.get(t.chuDe);
    kq.push({ tep: ten, co, ten: t.ten, chuDe: t.chuDe, ngayTao: t.ngayTao, tt: co2 === t.ngayTao ? "da-co" : co2 && co2 > t.ngayTao ? "cu-hon" : !co2 && t.daNap ? "da-xoa" : "moi" });
  }
  // cùng chủ đề có nhiều gói mới: chỉ nạp gói mới nhất
  for (const x of kq) if (x.tt === "moi" && kq.some((y) => y !== x && y.chuDe === x.chuDe && (y.ngayTao > x.ngayTao || (y.ngayTao === x.ngayTao && y.tt === "moi" && kq.indexOf(y) < kq.indexOf(x))))) x.tt = "cu-hon";
  luuThuMucGoi({ ...docThuMucGoi(), duongDan, tep });
  return kq;
}
export async function napTuThuMuc(duongDan: string, x: GoiThay, tienDo: (xong: number, tong: number) => void, bao?: (s: string) => void): Promise<TacDong | null> {
  const n = nguonTep(duongDan, x.tep, x.co), ml = await mucLucZip(n), cm = JSON.parse((await docChuZip(n, ml, "chi-muc.json"))!) as ChiMucGoiRung;
  const r = await napKemTacDong(cm, () => ghiGoiTheoXa(cm, (xa) => docMucZip(n, ml.get(xa.tep)!), tienDo), bao);
  const t = docThuMucGoi();
  if (t.tep[x.tep]) luuThuMucGoi({ ...t, tep: { ...t.tep, [x.tep]: { ...t.tep[x.tep]!, daNap: true } } });
  return r.tacDong;
}
let dangChay = false;
/** Kiểm tra rồi nạp hết gói mới. Trả tên gói đã nạp và lỗi từng gói; đang chạy lần khác thì null. */
export async function tuNapGoi(duongDan: string, bao: (s: string) => void): Promise<{ ds: GoiThay[]; daNap: string[]; loi: string[]; tacDong: TacDong[] } | null> {
  if (dangChay) return null;
  dangChay = true;
  try {
    bao("Đang xem thư mục gói bản đồ…");
    const ds = await xemThuMuc(duongDan), daNap: string[] = [], loi: string[] = [], tacDong: TacDong[] = [];
    for (const x of ds.filter((g) => g.tt === "moi"))
      try {
        const td = await napTuThuMuc(duongDan, x, (i, n) => bao(`Đang nạp gói "${x.ten}": ${i}/${n} xã…`), bao);
        if (td) tacDong.push(td);
        x.tt = "da-co";
        daNap.push(x.ten);
      } catch (e) {
        loi.push(`${x.tep}: ${thongDiepLoi(e)}`);
        Object.assign(x, { tt: "loi", loi: thongDiepLoi(e) });
      }
    return { ds, daNap, loi, tacDong };
  } finally {
    dangChay = false;
  }
}
export const chonThuMucGoi = () => goi<string | null>("chon_thu_muc_goi", {});
