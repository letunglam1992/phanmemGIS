/** Danh mục dự án: thông tin quản lý và ranh của từng dự án, lưu trên máy; đối chiếu ranh mới với các dự án đã có. */
import { hamDoi, laHeDiaLy, type HeToaDo } from "./he-toa-do";
import { doiToaDo, khungBao, moiToaDo, type DoiTuong, type ToaDo } from "./kieu";
import { chiLay, giaoHinh, hopHinh, khoangCachHinh, LOI_RANH_ROI, vungHopLe, type Hinh } from "./phan-tich/hinh-hoc";
import { duongThanhVung } from "./phan-tich/xu-ly";

export interface DuAnDanhMuc {
  id: string;
  ten: string;
  chuDauTu: string;
  tinhTrang: string;
  /** ha, theo quyết định/hồ sơ do người dùng nhập; null: chưa nhập */
  dienTichHoSo: number | null;
  ghiChu: string;
  he: HeToaDo;
  ranh: DoiTuong[];
  /** m², đo theo ranh trên hệ phẳng `heTinh` */
  dienTich: number;
  heTinh: HeToaDo;
  xa: string[];
  nguon: string;
  taoLuc: string;
  /** lớp đã dùng để thêm dự án: lớp đó không tự báo chồng lấn với chính nó */
  lopGoc?: string;
}
/** Hệ phẳng để đo khi ranh ở kinh/vĩ độ mà dự án chưa chọn hệ làm việc: VN-2000 của tỉnh Sơn La, luôn ghi rõ ra kết quả. */
export const HE_DO_TINH: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
export const heDo = (he: HeToaDo, heLamViec: HeToaDo | null): HeToaDo => (!laHeDiaLy(he) ? he : heLamViec && !laHeDiaLy(heLamViec) ? heLamViec : HE_DO_TINH);

/** Vùng của ranh (kể cả đường khép kín), đã làm hợp lệ và gộp, trên hệ `den`. null: không có vùng nào. */
export function hinhRanh(ds: DoiTuong[], he: HeToaDo, den: HeToaDo): Hinh | null {
  const f = hamDoi(he, den);
  const g = duongThanhVung(ds, laHeDiaLy(he) ? 1e-7 : 0.01).doiTuong.filter((d) => d.loai === "vung").map((d) => { const v = vungHopLe(doiToaDo(d, f)); if (v.quaRoi) throw new Error(LOI_RANH_ROI); return v.g; }).filter((x): x is Hinh => !!x && !x.isEmpty());
  return g.length ? hopHinh(g) : null;
}

export interface TrungDanhMuc { id: string; ten: string; chuDauTu: string; tinhTrang: string; kc: number; chong: number; dienTich: number }
/** Các dự án trong danh mục chồng lấn hoặc cách `g` không quá `banKinh` (m), gần trước. `chong`: m² chồng lấn. */
export function soVoiDanhMuc(g: Hinh, he: HeToaDo, dm: DuAnDanhMuc[], banKinh: number): TrungDanhMuc[] {
  const e = g.getEnvelopeInternal(), n = banKinh + 50;
  const ra: TrungDanhMuc[] = [];
  for (const d of dm) {
    const f = hamDoi(d.he, he), k = khungBao(d.ranh.flatMap((x) => [...moiToaDo(x)]).map((p) => f(p as ToaDo)));
    if (!k || k[0] > e.getMaxX() + n || k[2] < e.getMinX() - n || k[1] > e.getMaxY() + n || k[3] < e.getMinY() - n) continue;
    let h: Hinh | null = null;
    try { h = hinhRanh(d.ranh, d.he, he); } catch { /* ranh trong danh mục hỏng nặng: bỏ dự án đó, các dự án khác vẫn so */ }
    if (!h) continue;
    const kc = khoangCachHinh(g, h);
    if (kc > banKinh) continue;
    const chong = kc === 0 ? chiLay(giaoHinh(g, h), "Polygon").getArea() : 0;
    ra.push({ id: d.id, ten: d.ten, chuDauTu: d.chuDauTu, tinhTrang: d.tinhTrang, kc, chong, dienTich: h.getArea() });
  }
  return ra.sort((a, b) => a.kc - b.kc || b.chong - a.chong);
}
