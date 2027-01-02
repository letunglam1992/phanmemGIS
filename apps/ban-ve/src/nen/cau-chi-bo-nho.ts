/**
 * Cầu chì bộ nhớ: khi việc nền đang chạy làm máy gần cạn RAM thì dừng việc đó, báo rõ, trước khi Windows phải tráo bộ nhớ ra đĩa
 * đến mức đứng máy. Chỉ có ở bản cài (hỏi hệ điều hành qua Rust); trình duyệt không cho biết số này nên không có cầu chì.
 */
export interface BoNhoMay { /** byte RAM của máy, RAM còn trống, phần còn cấp phát được (RAM + tệp tráo) */ tong: number; trong: number; capPhat: number }
const MB = 2 ** 20;
/** Gần cạn: còn dưới 5% RAM (ít nhất 400 MB, nhiều nhất 1 GB), hoặc cả RAM lẫn tệp tráo còn dưới 500 MB. */
export const ganCan = (b: BoNhoMay) => b.trong < Math.min(1024 * MB, Math.max(400 * MB, b.tong * 0.05)) || b.capPhat < 500 * MB;
/** Việc của phần mềm chiếm từ mức này mới dừng: máy cạn vì phần mềm khác thì dừng việc của mình không giải quyết được gì. */
const DA_CHIEM = 700 * MB;
/** Dừng khi gần cạn hai lần liền mà lượng trống đã giảm đáng kể từ lúc bắt đầu việc. */
export function taoCauChi() {
  let dau: BoNhoMay | null = null, lien = 0;
  return (b: BoNhoMay): boolean => {
    dau ??= b;
    const chiem = Math.max(dau.trong - b.trong, dau.capPhat - b.capPhat) > DA_CHIEM;
    lien = ganCan(b) && chiem ? lien + 1 : 0;
    return lien >= 2;
  };
}
export const LOI_CAN_BO_NHO = "Đã tự dừng vì máy sắp hết bộ nhớ (RAM). Dữ liệu đang mở không bị ảnh hưởng. Chọn ranh nhỏ hơn, tắt bớt lớp, đóng bớt phần mềm khác rồi thử lại.";
/** Hỏi bộ nhớ của máy; null khi chạy ngoài bản cài hoặc hệ điều hành không trả lời. */
export async function hoiBoNho(): Promise<BoNhoMay | null> {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return null;
  try {
    return await (await import("@tauri-apps/api/core")).invoke<BoNhoMay | null>("bo_nho_may");
  } catch {
    return null;
  }
}
