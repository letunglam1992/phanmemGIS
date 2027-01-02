/** Trần bộ nhớ card, bộ nhớ ảnh: các quyết định thuần số, tách riêng để kiểm thử. */

/** Số lớp ảnh tối đa trải trên địa cầu 3D (không kể ảnh nền): mỗi lớp ảnh giữ một bộ ô riêng trên card. */
export const NHOM_3D = 3;
/** Lớp vùng, đường ít đối tượng mà nhiều đỉnh hơn mức này cũng trải thành ảnh: từng hình trải trên đất rất nặng cho card. */
export const DINH_DAN = 5_000;
/** Trần ảnh trên card của 3D (MB) và trần ảnh lớp nặng của bản đồ 2D (byte). */
export const TRAN_3D = (nhe: boolean) => (nhe ? 400 : 1200);
export const TRAN_2D = (nhe: boolean) => (nhe ? 200 : 600) * 2 ** 20;
/** Số ô giữ sẵn của mỗi lớp bản đồ 75 xã: 512 × 512 điểm, mỗi ô 1 MB. */
export const O_TOAN_TINH = (nhe: boolean) => (nhe ? 64 : 128);

/**
 * Chia các lớp trải ảnh vào tối đa `toiDa` nhóm liền nhau. Nhóm theo vị trí trong bảng lớp, kể cả lớp đang ẩn: bật tắt một lớp thì
 * chỉ nhóm của nó phải vẽ lại.
 */
export function chiaNhom(tatCa: readonly string[], laAnh: ReadonlySet<string>, toiDa = NHOM_3D): string[][] {
  // ít lớp thì mỗi lớp một ảnh: bật tắt tức thì mà vẫn trong trần
  const rieng = tatCa.filter((x) => laAnh.has(x));
  if (rieng.length <= toiDa) return rieng.map((x) => [x]);
  const n = Array.from({ length: toiDa }, () => [] as string[]);
  tatCa.forEach((x, i) => laAnh.has(x) && n[Math.floor((i * toiDa) / tatCa.length)]!.push(x));
  return n.filter((x) => x.length);
}

/** Độ chi tiết 3D (sai số cho phép trên màn hình, số lớn là thô hơn) khi ảnh trên card vượt trần; không tự nét lại để khỏi giật qua lại. */
export const CHI_TIET_THO_NHAT = 8;
export const giamChiTiet = (mb: number, tran: number, dang: number): number => (mb > tran ? Math.min(CHI_TIET_THO_NHAT, dang * 1.5) : dang);

/** Bậc độ nét ảnh lớp nặng 2D; `tong`: byte nếu vẽ đủ nét. */
const BAC = [1, 0.75, 0.5, 0.35];
export const docNet = (tong: number, tran: number): number => BAC.find((b) => tong * b * b <= tran) ?? BAC[BAC.length - 1]!;
