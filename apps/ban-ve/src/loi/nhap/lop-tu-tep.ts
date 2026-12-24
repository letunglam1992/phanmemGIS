/** Dựng lớp dữ liệu từ bản vẽ CAD, bản đồ MapInfo đã đọc, theo khai báo ở hộp mở tệp (một tệp, hoặc áp dụng cho cả loạt tệp). */
import { kiemTraBatThuong, type HeToaDo } from "../he-toa-do";
import { taoLop, type DoiTuong, type LopDuLieu, type NguonLop } from "../kieu";
import { tachTheoLop, type KetQuaNhapCad } from "./cad";
import type { docLopMif, LopGdal } from "./gdal-mapinfo";
import { TEN_MA_HOA, type MaHoaMapInfo } from "./mapinfo";

const tenGoc = (t: string) => t.replace(/\.[^.]+$/, "");
/** Dấu hiệu tọa độ không hợp với hệ đã chọn (xem 300 đối tượng đầu). */
export const kiemTraMau = (l: { doiTuong: DoiTuong[] }, he: HeToaDo | null): string[] => {
  if (!he) return [];
  const ds = new Set<string>();
  for (const d of l.doiTuong.slice(0, 300)) for (const c of kiemTraBatThuong(d.toaDo[0]!, he)) ds.add(c);
  return [...ds].slice(0, 5);
};

export interface MauNhapCad { he: HeToaDo | null; tach: boolean; boChu: boolean }
export function lopTuCad(tenTep: string, nguon: NguonLop, kq: KetQuaNhapCad, m: MauNhapCad, thuTu: number): LopDuLieu[] {
  const ds0 = m.boChu ? kq.doiTuong.filter((d) => d.loai !== "chu") : kq.doiTuong;
  const nhom = m.tach ? [...tachTheoLop(ds0)] : [[tenGoc(tenTep), ds0] as const];
  return nhom
    .filter(([, ds]) => ds.length)
    .map(([ten, ds], i) => {
      const l = taoLop(m.tach ? `${tenGoc(tenTep)} · ${ten}` : ten, nguon, m.he, [...ds], thuTu + i);
      l.tenTep = tenTep;
      l.canhBao = [`Đơn vị bản vẽ: ${kq.thongTin.donVi}; ${kq.thongTin.soPhanTu} phần tử.`, ...kq.canhBao, ...(m.he ? [] : ["Chưa khai báo hệ tọa độ: lớp chưa hiển thị trên ảnh vệ tinh."])];
      return l;
    });
}

export type DocMif = { l: LopGdal; r: ReturnType<typeof docLopMif> };
/** `he`: hệ người dùng chọn; `ma`: bảng mã người dùng chọn (không chọn: theo từng tệp). */
export interface MauNhapMapInfo { he: HeToaDo | null; ma?: MaHoaMapInfo; cotNhan: string }
/** Hệ ghi sẵn trong tệp; null khi tệp không ghi hoặc ghi hệ chưa đọc được. */
export const heCuaMif = (d: DocMif | undefined): HeToaDo | null => (d?.l.heGoc ? d.l.heGoc.he : (d?.r.coordSys?.he ?? null));
export function lopTuMif(tenTep: string, doc: DocMif[], m: MauNhapMapInfo, quaGdal: boolean, thuTu: number): LopDuLieu[] {
  return doc.map(({ l, r }, i) => {
    const cot = m.cotNhan;
    const lop = taoLop(doc.length > 1 ? l.tenLop : tenGoc(tenTep), /\.shp$/i.test(tenTep) ? "shp" : "mapinfo", m.he, r.doiTuong.map((d) => (cot && d.loai !== "chu" ? { ...d, nhan: String(d.thuocTinh[cot] ?? "") } : d)), thuTu + i);
    lop.tenTep = tenTep;
    lop.kieu = { ...lop.kieu, hienNhan: !!cot };
    lop.canhBao = [
      `${quaGdal ? "Đọc qua GDAL (chuyển sang MIF trong bộ nhớ)" : "Đọc MIF/MID trực tiếp"}; ${r.soBanGhi} bản ghi; bảng mã ${TEN_MA_HOA[r.maHoa]}.`,
      ...(r.coordSys?.goc ? [`CoordSys trong tệp: ${r.coordSys.goc}`] : []),
      ...(l.heGoc?.ghiChu ?? r.coordSys?.ghiChu ?? []),
      ...r.canhBao,
    ];
    return lop;
  });
}

/** Khai báo đã chọn ở tệp đầu, dùng cho các tệp cùng loại còn chờ trong lượt mở. */
export interface MauNhap { cad?: MauNhapCad; mapinfo?: MauNhapMapInfo }
/**
 * Lớp của một tệp theo khai báo chung; null khi phải hỏi riêng tệp đó: tọa độ không hợp với hệ, hoặc các lớp trong tệp ghi hệ khác nhau.
 * Bản đồ MapInfo, Shapefile ghi sẵn hệ thì theo hệ của tệp, không theo khai báo chung.
 */
export function theoMauCad(tenTep: string, nguon: NguonLop, kq: KetQuaNhapCad, m: MauNhapCad, thuTu: number): LopDuLieu[] | null {
  return kiemTraMau(kq, m.he).length ? null : lopTuCad(tenTep, nguon, kq, m, thuTu);
}
export function theoMauMif(tenTep: string, doc: DocMif[], m: MauNhapMapInfo, quaGdal: boolean, thuTu: number): LopDuLieu[] | null {
  const cac = doc.map(heCuaMif), dau = cac[0] ?? null;
  if (cac.some((h) => JSON.stringify(h) !== JSON.stringify(dau))) return null;
  // tệp có ghi hệ nhưng phần mềm chưa đọc được hệ đó: không lấy hệ của tệp khác thay vào
  if (!dau && doc.some((d) => d.l.heGoc || d.r.coordSys?.goc)) return null;
  const he = dau ?? m.he, cotNhan = doc[0]?.r.cot.some((c) => c.ten === m.cotNhan) ? m.cotNhan : "";
  return doc.some((d) => kiemTraMau(d.r, he).length) ? null : lopTuMif(tenTep, doc, { ...m, he, cotNhan }, quaGdal, thuTu);
}
