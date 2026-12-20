/**
 * Lấy thông điệp từ lỗi bất kỳ. Lệnh Tauri (invoke) từ chối bằng CHUỖI, không phải Error → `(e as Error).message`
 * ra `undefined` (đã gặp: "Xuất DWG không thành công: undefined").
 */
export function thongDiepLoi(e: unknown): string {
  if (e instanceof Error) return e.message || e.name;
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") return (e as { message: string }).message;
  try {
    return JSON.stringify(e) ?? String(e);
  } catch {
    return String(e);
  }
}
