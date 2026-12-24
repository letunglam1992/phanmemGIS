/** Nhắc trước khi hết bộ nhớ: phần mềm hết bộ nhớ sẽ tắt đột ngột, không kịp báo. */
import { nguongBoNho, uocBoNho } from "../loi/hinh-gon";
import type { LopDuLieu } from "../loi/kieu";

/** Tỷ lệ bộ nhớ đã dùng so với mức an toàn của máy (≥ 1: nên dừng mở thêm). */
export function tyLeBoNho(lop: readonly LopDuLieu[]): number {
  const m = (performance as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory, ram = (navigator as { deviceMemory?: number }).deviceMemory;
  return Math.max(uocBoNho(lop) / nguongBoNho(ram), m ? m.usedJSHeapSize / (m.jsHeapSizeLimit * 0.7) : 0);
}
/** Hỏi trước khi bật thêm bản đồ xã khi bộ nhớ đã gần đầy; true = làm tiếp. */
export const hoiBoNho = (lop: readonly LopDuLieu[], viec: string) =>
  tyLeBoNho(lop) < 1 || window.confirm(`Dữ liệu đang mở đã gần hết bộ nhớ của máy. ${viec} có thể làm phần mềm chậm hẳn hoặc tắt đột ngột.\n\nChỉ cần xem cả tỉnh thì tích "Hiện toàn bộ 75 xã, phường" (nhẹ hơn nhiều). Cần làm việc trên từng xã thì nên lưu dự án và tắt bớt xã không dùng trước.\n\nVẫn tiếp tục?`);
