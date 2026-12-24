/**
 * Dữ liệu chung cho các bộ xuất bản vẽ (DXF, DGN, KML): danh sách lớp với đối tượng ĐÃ ở hệ tọa độ đích.
 * Bộ gọi chịu trách nhiệm đổi hệ (he-toa-do.ts) — bộ xuất ghi đúng số liệu nhận được, chỉ làm tròn theo `soThapPhan`.
 */
import type { DoiTuong, KieuHienThi } from "../kieu";

export interface LopXuat {
  ten: string;
  mau: string;
  /** Số Level DGN (1–63) dùng khi xuất DGN; mặc định theo thứ tự lớp. */
  level?: number;
  doDucNen?: number;
  netDay?: number;
  kieuNet?: "lien" | "dut" | "cham";
  /** Màu theo loại của lớp (như trên bản đồ); không có thì mọi đối tượng dùng `mau`. */
  mauTheo?: KieuHienThi["mauTheo"];
  doiTuong: DoiTuong[];
}

export interface TuyChonBanVe {
  /** Chiều cao chữ nhãn (đơn vị bản vẽ — mét với hệ phẳng). */
  chieuCaoChu: number;
  /** Bán kính ký hiệu điểm (đơn vị bản vẽ); 0 = chỉ đặt điểm. */
  coKyHieu: number;
  /** Ghi nhãn tên điểm / STT. */
  hienNhan: boolean;
  /** Ghi thêm tọa độ X, Y (VN-2000: X = Bắc, Y = Đông) cạnh điểm. */
  nhanToaDo: boolean;
  /** Số chữ số thập phân khi ghi tọa độ ra tệp chữ (DXF) và nhãn. */
  soThapPhan: number;
  /** Phông chữ (tên kiểu chữ DXF; DGN dùng số phông). */
  phong: string;
}

export const TUY_CHON_BAN_VE: TuyChonBanVe = { chieuCaoChu: 2, coKyHieu: 0.5, hienNhan: true, nhanToaDo: false, soThapPhan: 4, phong: "Arial" };

/** Màu hex → [r,g,b]. */
export function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [255, 0, 0];
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Màu của một đối tượng theo bảng phân loại của lớp; loại chỉ vẽ viền ("none") dùng màu nét của lớp. */
export function mauDoiTuong(l: Pick<LopXuat, "mau" | "mauTheo">, d: DoiTuong): string {
  const mt = l.mauTheo;
  const m = mt ? (mt.bang[String(d.thuocTinh[mt.truong] ?? "")] ?? mt.khac ?? l.mau) : l.mau;
  return m === "none" ? l.mau : m;
}

/** Nhãn hiển thị cho điểm: tên, hoặc STT, hoặc rỗng. */
export const nhanDiem = (d: DoiTuong) => d.nhan ?? String(d.thuocTinh.ten ?? d.thuocTinh.stt ?? "");

/** Tên trang Excel hợp lệ (≤ 31 ký tự, bỏ ký tự cấm, không trùng dù khác chữ hoa thường); `daDung` giữ các tên đã cấp trong sổ. */
export function tenTrangExcel(ten: string, daDung: Set<string>): string {
  const goc = ten.replace(/[\\/?*[\]:\u0000-\u001f]/g, " ").replace(/^[\s']+|[\s']+$/g, "").replace(/^history$/i, "$& 1") || "Lớp";
  let t = goc.slice(0, 31).replace(/[\s']+$/, "");
  for (let i = 2; daDung.has(t.toLowerCase()); i++) t = `${goc.slice(0, 30 - String(i).length)} ${i}`;
  daDung.add(t.toLowerCase());
  return t;
}
