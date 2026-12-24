/** Chiều cao bảng dưới (điểm ảnh). */
export const KHOA_CAO = "bvtd-cao-bang-duoi", MAC_DINH = 280, NHO_NHAT = 100;
export const lonNhat = (cuaSo: number) => Math.max(NHO_NHAT, Math.round(cuaSo * 0.7));

/** Vạch đang ở chiều cao `n`: null là sát đáy (thu còn hàng thẻ), còn lại là chiều cao trong khoảng cho phép. */
export const thaVach = (n: number, cuaSo: number): number | null => (n < NHO_NHAT ? null : Math.min(Math.round(n), lonNhat(cuaSo)));

/** Chiều cao đã nhớ; hỏng hoặc quá nhỏ thì null. */
export const caoHopLe = (n: number, cuaSo: number): number | null => (Number.isFinite(n) ? thaVach(n, cuaSo) : null);
