/**
 * Loại được tính khi kiểm tra chồng lấn. Bản đồ hiện trạng rừng phủ kín địa bàn, gồm cả lô chưa có rừng, đất khác (chỉ vẽ viền, không tô màu):
 * ranh khu đất đè lên các lô này không phải là chồng lấn với rừng. Người dùng xem và đổi được loại nào tính, loại nào không.
 */
import { NHOM_HIEN_TRANG, NHOM_QUY_HOACH } from "../rung/goi-du-lieu";
import type { LocLoai, LopDuLieu } from "../kieu";

type Nhom = Record<string, { nhan: string; mau: string }>;
interface KieuRung { cot: RegExp; nhom: Nhom; /** các nhóm là rừng, tính chồng lấn */ tinh: string[]; /** giá trị cột → nhóm */ sang: (gt: string) => string; /** cột mã số: nhãn ghi kèm mã */ ma?: boolean }
const soNguyen = (gt: string) => (gt.trim() && Number.isInteger(Number(gt)) ? Number(gt) : NaN);
/** Quy ước mã do người dùng xác nhận ngày 20/12/2026: MALDLR 1–61 tự nhiên, 65–76 trồng, 77–98 chưa có rừng; MALR3_QD326 1 phòng hộ, 2 đặc dụng, 3 sản xuất, 0 ngoài quy hoạch. */
const KIEU_RUNG: KieuRung[] = [
  { cot: /^nhom_hien_trang$/, nhom: NHOM_HIEN_TRANG, tinh: ["B1", "B2"], sang: (g) => g },
  { cot: /^nhom_3lr$/, nhom: NHOM_QUY_HOACH, tinh: ["A1", "A2", "A3"], sang: (g) => g },
  { cot: /^maldlr(_?\d+)?$/i, nhom: NHOM_HIEN_TRANG, tinh: ["B1", "B2"], ma: true, sang: (g) => { const n = soNguyen(g); return n >= 1 && n <= 61 ? "B1" : n >= 65 && n <= 76 ? "B2" : n >= 77 && n <= 98 ? "CHUA_CO_RUNG" : "CHO_KIEM_TRA"; } },
  { cot: /^malr3_qd326$/i, nhom: NHOM_QUY_HOACH, tinh: ["A1", "A2", "A3"], ma: true, sang: (g) => ({ 0: "NGOAI_QH", 1: "A2", 2: "A1", 3: "A3" })[soNguyen(g)] ?? "CHO_KIEM_TRA" },
];
const kieuRung = (truong: string) => KIEU_RUNG.find((k) => k.cot.test(truong));
const gon = (s: string) => s.replace(/\s*\(chỉ vẽ viền\)/, "");

export interface MotLoai { gt: string; nhan: string; /** "none" = chỉ vẽ viền; không có = lớp không tô theo cột này */ mau?: string; so: number }
const nho = new WeakMap<LopDuLieu["doiTuong"], Map<string, Map<string, number>>>();
function demGiaTri(l: LopDuLieu, truong: string) {
  const c = nho.get(l.doiTuong) ?? nho.set(l.doiTuong, new Map()).get(l.doiTuong)!;
  let m = c.get(truong);
  if (!m) {
    c.set(truong, (m = new Map()));
    for (const d of l.doiTuong) if (d.loai !== "chu") { const g = String(d.thuocTinh[truong] ?? ""); m.set(g, (m.get(g) ?? 0) + 1); }
  }
  return m;
}
/** Các giá trị của một cột, nhiều đối tượng trước. */
export function cacLoai(l: LopDuLieu, truong: string): MotLoai[] {
  const mt = l.kieu.mauTheo?.truong === truong ? l.kieu.mauTheo : null, k = kieuRung(truong);
  return [...demGiaTri(l, truong)].map(([gt, so]): MotLoai => {
    const g = k?.nhom[k.sang(gt)];
    const ten = gon(mt?.nhan?.[gt] ?? g?.nhan ?? "");
    const mau = mt ? (mt.bang[gt] ?? mt.khac) : g?.mau;
    return { gt, so, nhan: (k && !k.ma) || mt?.nhan?.[gt] ? ten || gt || "Không ghi" : ten ? `${gt || "Không ghi"}: ${ten}` : gt || "Không ghi", ...(mau ? { mau } : {}) };
  }).sort((a, b) => b.so - a.so);
}
export const cotLoai = (l: LopDuLieu): string[] => [...new Set([...(l.kieu.mauTheo ? [l.kieu.mauTheo.truong] : []), ...l.doiTuong.slice(0, 500).flatMap((d) => Object.keys(d.thuocTinh))])];

/** Mặc định của một cột: hiện trạng rừng chỉ lấy rừng tự nhiên, rừng trồng; quy hoạch chỉ lấy đặc dụng, phòng hộ, sản xuất; bản đồ khác bỏ loại chỉ vẽ viền. */
export function giuMacDinh(l: LopDuLieu, truong: string): string[] {
  const k = kieuRung(truong);
  return cacLoai(l, truong).filter((x) => (k ? k.tinh.includes(k.sang(x.gt)) : x.mau !== "none")).map((x) => x.gt);
}
export function taoLoc(l: LopDuLieu, truong: string, giu: string[]): LocLoai {
  return { truong, giu, ten: Object.fromEntries(cacLoai(l, truong).slice(0, 300).map((x) => [x.gt, x.nhan])) };
}
/** null = tính mọi đối tượng. */
export function locMacDinh(l: LopDuLieu): LocLoai | null {
  const mt = l.kieu.mauTheo;
  if (mt && (kieuRung(mt.truong) || Object.values(mt.bang).includes("none"))) return taoLoc(l, mt.truong, giuMacDinh(l, mt.truong));
  // bảng màu quy hoạch, giá đất… có đủ màu: tính hết. Lớp chưa tô theo cột nào: chỉ nhận ra bản đồ rừng qua cột nhóm hoặc mã trạng thái.
  if (mt && mt.nhan) return null;
  const cot = cotLoai(l), t = KIEU_RUNG.flatMap((k) => cot.find((c) => k.cot.test(c)) ?? [])[0];
  return t ? taoLoc(l, t, giuMacDinh(l, t)) : null;
}
/** Lớp lấy từ gói bản đồ tỉnh. */
const laGoi = (l: LopDuLieu) => !!l.tenTep?.startsWith("rung-xa:") && !l.tenTep.endsWith(":ranh");
/**
 * So nhiều lớp một lượt, có cả ranh và nhiều bản đồ tỉnh (hiện trạng, quy hoạch 3 loại rừng…): bỏ các cặp bản đồ tỉnh với nhau, vì chúng phủ cùng địa bàn
 * nên luôn đè nhau và làm sai tổng. null = không có cặp nào phải bỏ.
 */
export function capCanSo(ds: LopDuLieu[], cungLop: boolean): [string, string][] | null {
  if (ds.filter(laGoi).length < 2 || ds.every(laGoi)) return null;
  return ds.flatMap((a, i) => ds.slice(cungLop ? i : i + 1).filter((b) => a === b || !(laGoi(a) && laGoi(b))).map((b): [string, string] => [a.id, b.id]));
}
/** Lựa chọn người dùng đã lưu ở lớp, không có thì theo mặc định. */
export const locCua = (l: LopDuLieu): LocLoai | null => (l.loaiTinh === undefined ? locMacDinh(l) : l.loaiTinh);
export const tenLoai = (f: LocLoai, gt: string) => f.ten?.[gt] ?? (gt || "Không ghi");
export const chuLoc = (f: LocLoai) => (f.giu.length ? `chỉ tính: ${f.giu.slice(0, 12).map((g) => tenLoai(f, g)).join(", ")}${f.giu.length > 12 ? ` và ${f.giu.length - 12} loại khác` : ""}` : "không loại nào được tính");
