/**
 * Chọn nhanh hệ tọa độ: danh sách hệ hay dùng, hệ lấy theo dữ liệu ĐÃ khai hệ, đối chiếu một điểm của dữ liệu với ranh xã.
 * Không đoán kinh tuyến trục: phần mềm chỉ liệt kê, người dùng bấm chọn.
 */
import { chuoiProj, hamDoi, kiemTraBatThuong, laHeDiaLy, WGS84, type HeToaDo } from "./he-toa-do";
import { khoaRieng } from "./tai-khoan";
import { moiToaDo, type DuAn, type LopDuLieu, type ToaDo } from "./kieu";

/** Kinh tuyến trục 104° theo Thông tư 973/2001/TT-TCĐC, múi 3° của bản đồ địa chính. */
export const HE_SON_LA: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
export const cungHe = (a: HeToaDo | null | undefined, b: HeToaDo | null | undefined) => (!a || !b ? !a && !b : chuoiProj(a) === chuoiProj(b));
export const laLopGoi = (l: LopDuLieu) => !!l.tenTep?.startsWith("rung-xa:");

const KHOA = "bvtd-he-da-dung";
export function heDaDung(): HeToaDo[] {
  try {
    const ds = JSON.parse(globalThis.localStorage?.getItem(khoaRieng(KHOA)) ?? "[]") as unknown;
    return Array.isArray(ds) ? ds.filter((h): h is HeToaDo => !!h && typeof h.loai === "string" && !!chuoiProj(h as HeToaDo)).slice(0, 4) : [];
  } catch {
    return [];
  }
}
export function ghiHeDaDung(h: HeToaDo): void {
  try {
    localStorage.setItem(khoaRieng(KHOA), JSON.stringify([h, ...heDaDung().filter((x) => !cungHe(x, h))].slice(0, 4)));
  } catch { /* chỉ là danh sách gợi nhớ, không ghi được thì thôi */ }
}
/** Danh sách không trùng: ưu tiên `dau`, rồi hệ Sơn La, hệ đã dùng gần đây. */
export function dsHeNhanh(dau: (HeToaDo | null | undefined)[], daDung = heDaDung(), toiDa = 5): HeToaDo[] {
  const ra: HeToaDo[] = [];
  for (const h of [...dau, HE_SON_LA, ...daDung]) if (h && !ra.some((x) => cungHe(x, h))) ra.push(h);
  return ra.slice(0, toiDa);
}

/** Hệ phẳng chung của các lớp riêng (không kể bản đồ theo xã) đã khai hệ; các lớp khác hệ nhau thì null, để người dùng chọn. */
export function heChungCuaLop(ds: LopDuLieu[]): HeToaDo | null {
  let he: HeToaDo | null = null;
  for (const l of ds) {
    if (!l.he || laHeDiaLy(l.he) || laLopGoi(l)) continue;
    if (he && !cungHe(he, l.he)) return null;
    he = l.he;
  }
  return he;
}
/** Dự án chưa có hệ làm việc thì lấy hệ đã khai của dữ liệu. Đã có thì giữ nguyên. */
export const nhanHeTuLop = <T extends Pick<DuAn, "lop" | "heLamViec">>(da: T): T => (da.heLamViec ? da : { ...da, heLamViec: heChungCuaLop(da.lop) });

/** Một điểm nằm giữa dữ liệu của lớp, để đối chiếu vị trí. */
export function diemMau(ds: { toaDo?: unknown }[]): ToaDo | null {
  const d = ds[Math.floor(ds.length / 2)] as LopDuLieu["doiTuong"][number] | undefined;
  if (d) for (const t of moiToaDo(d)) return t;
  return null;
}

const trongVong = ([x, y]: ToaDo, v: ToaDo[]) => {
  let c = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) if (v[i]![1] > y !== v[j]![1] > y && x < ((v[j]![0] - v[i]![0]) * (y - v[i]![1])) / (v[j]![1] - v[i]![1]) + v[i]![0]) c = !c;
  return c;
};
export type ViTriThu = { hop: false } | { hop: true; xa: string | null };
/** Nếu số liệu ở hệ này thì điểm mẫu rơi vào xã nào của Sơn La. */
export function thuHe(he: HeToaDo, d: ToaDo, ranh: { ten: string; vung: ToaDo[][][] }[]): ViTriThu {
  if (kiemTraBatThuong(d, he).length) return { hop: false };
  const p = hamDoi(he, WGS84)(d);
  if (!p.every(Number.isFinite)) return { hop: false };
  return { hop: true, xa: ranh.find((r) => r.vung.some((v) => trongVong(p, v[0]!) && !v.slice(1).some((l) => trongVong(p, l))))?.ten ?? null };
}
