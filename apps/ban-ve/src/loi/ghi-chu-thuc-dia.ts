/**
 * Ghi chú thực địa: tệp do bản đồ HTML trên điện thoại lưu ra (GeoJSON thêm vài trường riêng), nạp thành lớp điểm.
 * Tệp đi qua điện thoại, Zalo, thư nên coi như dữ liệu lạ: kiểm từng trường, cắt độ dài.
 */
import { kiemTraChuoiProj, tenHe, type HeToaDo } from "./he-toa-do";
import { taoLop, type DoiTuong, type DuAn, type LopDuLieu } from "./kieu";

export const DAU_HIEU = "ghi-chu-thuc-dia";
export const KET_QUA_TD = { dung: "Đúng như bản đồ", khac: "Khác bản đồ", lai: "Cần kiểm lại" } as const;
export type KetQuaTd = keyof typeof KET_QUA_TD;
export const MAU_TD: Record<KetQuaTd, string> = { dung: "#2e7d32", khac: "#c62828", lai: "#ef6c00" };
export const NHOM_GHI_CHU = "ghi-chu-dt:";

export interface GhiChu { id: string; ketQua: KetQuaTd; noiDung: string; nguoi: string; lucGhi: string; lucSua: string; dinhVi: boolean; saiSo: number | null; x: number; y: number; lopId: string; lop: string; dtId: string; doiTuong: string }
export interface TepGhiChu { ma: string; ten: string; he: HeToaDo; ds: GhiChu[]; hong: number }
const TOI_DA = 20_000;

/** Có phải tệp ghi chú không: chỉ nhìn dấu hiệu, chưa kiểm nội dung. */
export const laGhiChu = (s: string) => /^\uFEFF?\s*\{/.test(s) && s.includes(`"${DAU_HIEU}"`);

const chu = (v: unknown, dai: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, dai) : "");
const luc = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : "");
function docHe(v: unknown): HeToaDo | null {
  const h = v as Record<string, unknown> | null;
  if (!h || typeof h !== "object") return null;
  const ok = h.loai === "VN2000" ? typeof h.kinhTuyenTruc === "number" && h.kinhTuyenTruc >= 100 && h.kinhTuyenTruc <= 120 && (h.mui === 3 || h.mui === 6) && (!h.thamSo || Object.values(h.thamSo).every((x) => typeof x === "number" && Number.isFinite(x)))
    : h.loai === "UTM" ? h.mui === 48 || h.mui === 49 : h.loai === "PROJ" && typeof h.chuoi === "string" && !kiemTraChuoiProj(h.chuoi);
  if (!ok) return null;
  try {
    return tenHe(v as HeToaDo) ? (v as HeToaDo) : null;
  } catch {
    return null;
  }
}

export function docGhiChu(s: string): TepGhiChu {
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(s.replace(/^\uFEFF/, "")) as Record<string, unknown>;
  } catch {
    throw new Error("Nội dung ghi chú bị cắt hoặc hỏng. Lưu lại tệp từ điện thoại, hoặc chép lại cả nội dung.");
  }
  if (j?.gis_son_la !== DAU_HIEU || !Array.isArray(j.features)) throw new Error("Đây không phải tệp ghi chú thực địa của GIS Sơn La.");
  if (typeof j.phien_ban === "number" && j.phien_ban > 1) throw new Error("Tệp ghi chú do bản phần mềm mới hơn tạo. Cập nhật GIS Sơn La rồi nạp lại.");
  const he = docHe(j.he);
  if (!he) throw new Error("Tệp ghi chú không ghi hệ tọa độ hợp lệ nên không đặt được lên bản đồ.");
  if (j.features.length > TOI_DA) throw new Error(`Tệp có hơn ${TOI_DA.toLocaleString("vi-VN")} ghi chú, quá mức nạp một lần.`);
  const m = new Map<string, GhiChu>();
  let hong = 0;
  for (const f of j.features as { properties?: Record<string, unknown> }[]) {
    const p = f?.properties ?? {}, id = chu(p.id, 64), kq = p.ket_qua as KetQuaTd, x = p.x, y = p.y;
    if (!id || !Object.hasOwn(KET_QUA_TD, String(kq)) || typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) { hong++; continue; }
    m.set(id, {
      id, ketQua: kq, noiDung: chu(p.noi_dung, 2000), nguoi: chu(p.nguoi_ghi, 100), lucGhi: luc(p.luc_ghi), lucSua: luc(p.luc_sua) || luc(p.luc_ghi), dinhVi: p.vi_tri === "dinh-vi", saiSo: typeof p.sai_so === "number" && p.sai_so >= 0 ? p.sai_so : null,
      // X = Bắc, Y = Đông như mọi bảng của phần mềm
      x, y, lopId: chu(p.lop_id, 100), lop: chu(p.lop, 200), dtId: chu(p.dt_id, 100), doiTuong: chu(p.doi_tuong, 200),
    });
  }
  return { ma: chu(j.ma, 64), ten: chu(j.ten, 200) || "Bản đồ khu", he, ds: [...m.values()], hong };
}

const gioVn = (s: string) => (s ? new Date(s).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
function thanhDiem(g: GhiChu): DoiTuong {
  return {
    id: `gc-${g.id}`, loai: "diem", toaDo: [[g.y, g.x]], nhan: g.noiDung.split("\n")[0]!.slice(0, 40) || KET_QUA_TD[g.ketQua],
    thuocTinh: {
      ket_qua_td: KET_QUA_TD[g.ketQua], ghi_chu_td: g.noiDung, nguoi_ghi: g.nguoi, luc_ghi: gioVn(g.lucSua), vi_tri_td: g.dinhVi ? "Vị trí của điện thoại" : "Chạm trên bản đồ",
      ...(g.dinhVi && g.saiSo !== null ? { sai_so_dinh_vi_m: Math.round(g.saiSo) } : {}), ...(g.lop ? { lop_ban_do: g.lop } : {}), ...(g.doiTuong ? { doi_tuong: g.doiTuong } : {}), luc_sua_goc: g.lucSua,
    },
  };
}
export const maLopGhiChu = (t: TepGhiChu) => `${NHOM_GHI_CHU}${t.ma}`;
/** Gộp vào lớp ghi chú cũ của cùng bản đồ: ghi chú đã có thì lấy bản sửa sau; nhiều người cùng ghi vẫn vào một lớp. */
export function gopGhiChu(cu: LopDuLieu | null, t: TepGhiChu, thuTu: number): { lop: LopDuLieu; moi: number; sua: number; giu: number } {
  const dsCu = new Map((cu?.doiTuong ?? []).map((d) => [d.id, d]));
  let moi = 0, sua = 0, giu = 0;
  for (const g of t.ds) {
    const d = thanhDiem(g), c = dsCu.get(d.id);
    if (!c) moi++;
    else if (g.lucSua > String(c.thuocTinh.luc_sua_goc ?? "")) sua++;
    else { giu++; continue; }
    dsCu.set(d.id, d);
  }
  const doiTuong = [...dsCu.values()];
  if (cu) return { lop: { ...cu, doiTuong }, moi, sua, giu };
  const lop = taoLop(`Ghi chú thực địa · ${t.ten}`, "ket-qua", t.he, doiTuong, thuTu);
  lop.tenTep = maLopGhiChu(t);
  lop.kieu = { ...lop.kieu, mau: "#616161", mauTheo: { truong: "ket_qua_td", bang: Object.fromEntries((Object.keys(KET_QUA_TD) as KetQuaTd[]).map((k) => [KET_QUA_TD[k], MAU_TD[k]])) } };
  return { lop, moi, sua, giu };
}

/** Ghi chú gắn với đối tượng nào còn trong dự án; nhiều ghi chú cho một đối tượng thì lấy bản sửa sau cùng. */
export function timDoiTuong(da: DuAn, ds: GhiChu[]): Map<string, Map<string, GhiChu>> {
  const ra = new Map<string, Map<string, GhiChu>>();
  for (const g of ds) {
    if (!g.dtId || !da.lop.find((l) => l.id === g.lopId)?.doiTuong.some((d) => d.id === g.dtId)) continue;
    const m = ra.get(g.lopId) ?? ra.set(g.lopId, new Map()).get(g.lopId)!, c = m.get(g.dtId);
    if (!c || g.lucSua > c.lucSua) m.set(g.dtId, g);
  }
  return ra;
}
/** Chép kết quả thực địa vào hai cột riêng của đối tượng; không đụng hình và cột khác. */
export function ghiVaoDoiTuong(da: DuAn, theo: Map<string, Map<string, GhiChu>>): DuAn {
  return { ...da, lop: da.lop.map((l) => {
    const m = theo.get(l.id);
    return m ? { ...l, doiTuong: l.doiTuong.map((d) => { const g = m.get(d.id); return g ? { ...d, thuocTinh: { ...d.thuocTinh, ket_qua_td: KET_QUA_TD[g.ketQua], ghi_chu_td: g.noiDung } } : d; }) } : l;
  }) };
}
