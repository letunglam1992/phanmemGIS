/** Nguồn ảnh vệ tinh đưa vào tệp xuất (tọa độ thửa, sơ đồ khu đất): chọn nguồn, tải ảnh theo khung, ghi nguồn. */
import { hamDoi, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { ngayVn, thongTinChup, type MocWayback } from "../loi/nen/wayback";
import type { Khung } from "../loi/xuat/anh-thua";
import { dungAnhNen } from "./anh-nen-in";
import { NGUON_NEN, type NenBanDo } from "./BanDo2D";

export type MaNguon = "ve-tinh" | "lich-su" | "ngoai-tuyen";
/** `coNen`: máy có gói ảnh ngoại tuyến; `nen`, `moc`: nền, mốc ảnh đang xem trên bản đồ. */
export interface TinhTrangAnh { coNen: boolean; nen: NenBanDo; moc: MocWayback | null }
export const nguonMacDinh = (t: TinhTrangAnh): MaNguon => (t.coNen && t.nen === "ngoai-tuyen" ? "ngoai-tuyen" : t.moc ? "lich-su" : "ve-tinh");

export function ChonNguonAnh({ tt, giaTri, onDoi }: { tt: TinhTrangAnh; giaTri: MaNguon; onDoi(m: MaNguon): void }) {
  return (
    <>
      <label>Nguồn ảnh<select value={giaTri} onChange={(e) => onDoi(e.target.value as MaNguon)} data-truong="nguon-anh">
        <option value="ve-tinh">Esri World Imagery, ảnh hiện hành</option>
        {tt.moc && <option value="lich-su">Esri, mốc ảnh đang xem ({ngayVn(tt.moc.ngay)})</option>}
        {tt.coNen && <option value="ngoai-tuyen">Ảnh ngoại tuyến trong máy (Sentinel-2)</option>}
      </select></label>
      {giaTri === "ngoai-tuyen" && <p className="tt">Ảnh này mỗi điểm 10 m: thửa nhỏ sẽ rất mờ.</p>}
      {!tt.moc && giaTri === "ve-tinh" && <p className="tt">Muốn dùng ảnh cũ hơn: đóng hộp này, bấm nút đồng hồ trên thanh bản đồ để chọn mốc ảnh.</p>}
    </>
  );
}

const dem = new Map<string, Promise<string>>();
export async function ghiNguon(ma: MaNguon, tt: TinhTrangAnh, khung: Khung, he: HeToaDo): Promise<string> {
  const goc = NGUON_NEN[ma === "ngoai-tuyen" ? "ngoai-tuyen" : "ve-tinh"].ghiNguon;
  if (ma !== "lich-su" || !tt.moc) return ma === "ve-tinh" ? `${goc}; tải ngày ${new Date().toLocaleDateString("vi-VN")}` : goc;
  const [lon, lat] = hamDoi(he, WGS84)([(khung[0] + khung[2]) / 2, (khung[1] + khung[3]) / 2]), moc = tt.moc, k = `${moc.so}/${lon.toFixed(3)}/${lat.toFixed(3)}`;
  if (!dem.has(k)) dem.set(k, thongTinChup(moc, lon, lat, 17).then((t) => (t.ngayChup ? `, chụp ${ngayVn(t.ngayChup)}` : ""), () => (dem.delete(k), "")));
  return `${goc}; bản phát hành ${ngayVn(moc.ngay)}${await dem.get(k)!}`;
}

export interface AnhTai { canvas: HTMLCanvasElement; nguon: string; canhBao: string }
/** Ảnh vệ tinh phủ `khung` (hệ phẳng `he`), rộng `px` điểm. Không tải được ô nào thì báo lỗi, không trả ảnh trắng. */
export async function taiAnhVeTinh(khung: Khung, he: HeToaDo, px: number, ma: MaNguon, tt: TinhTrangAnh, tienDo?: (s: string) => void): Promise<AnhTai> {
  const n = NGUON_NEN[ma === "ngoai-tuyen" ? "ngoai-tuyen" : "ve-tinh"], url = ma === "lich-su" && tt.moc ? tt.moc.url : n.url;
  const [k, nguon] = await Promise.all([dungAnhNen({ nen: { url, toiDa: n.toiDa }, lopAnh: [], he, khung, px, ...(tienDo ? { tienDo } : {}) }), ghiNguon(ma, tt, khung, he)]);
  if (k.oLoi === k.soO) throw new Error(ma === "ngoai-tuyen" ? "Gói ảnh ngoại tuyến không có ảnh ở chỗ này. Chọn nguồn ảnh khác hoặc bỏ tích ảnh vệ tinh." : "Không tải được ảnh vệ tinh (mất mạng hoặc dịch vụ ảnh bị chặn). Bỏ tích ảnh vệ tinh để xuất phần còn lại.");
  return { canvas: k.canvas, nguon, canhBao: k.oLoi ? `${k.oLoi}/${k.soO} ô ảnh vệ tinh không tải được, chỗ đó để trắng.` : "" };
}
