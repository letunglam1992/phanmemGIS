/**
 * Lưu tệp xuất ra máy — mọi nút xuất của phần mềm đều đi qua `taiXuong` (cùng quy ước với phần mềm GPMB).
 * - Bản cài Windows (Tauri): hộp thoại "Lưu thành" của Windows (lệnh Rust `luu_tep_chon_noi`) — người dùng chọn thư mục,
 *   tên tệp; KHÔNG ghi đè tệp gốc trừ khi người dùng chọn đúng tệp đó và xác nhận trong hộp thoại của Windows.
 * - Trình duyệt: `showSaveFilePicker` nếu có, không thì tải xuống thư mục Downloads.
 * Trả về đường dẫn/tên đã lưu; null khi người dùng Hủy.
 */
export const laBanCai = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const MO_TA: Record<string, string> = {
  dgn: "Bản vẽ MicroStation DGN",
  dxf: "Bản vẽ DXF",
  dwg: "Bản vẽ AutoCAD DWG",
  kml: "Google Earth KML",
  kmz: "Google Earth KMZ",
  xlsx: "Bảng tính Excel",
  pdf: "Tệp PDF",
  png: "Ảnh PNG",
  bvtd: "Dự án Bản vẽ – Tọa độ",
  jgw: "World file",
  pgw: "World file",
  csv: "Bảng CSV",
  txt: "Văn bản",
};

export async function taiXuong(bytes: Uint8Array, ten: string, mime = "application/octet-stream"): Promise<string | null> {
  const duoi = (/\.([a-z0-9]+)$/i.exec(ten)?.[1] ?? "").toLowerCase();
  if (laBanCai()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string | null>("luu_tep_chon_noi", bytes as never, {
      headers: { "ten-tep": encodeURIComponent(ten), "loai-tep": encodeURIComponent(MO_TA[duoi] ?? "Tệp") },
    });
  }
  const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ name: string; createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }> };
  if (typeof w.showSaveFilePicker === "function") {
    try {
      const tep = await w.showSaveFilePicker({ suggestedName: ten, types: duoi ? [{ description: MO_TA[duoi] ?? "Tệp", accept: { [mime]: [`.${duoi}`] } }] : undefined });
      const ghi = await tep.createWritable();
      await ghi.write(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));
      await ghi.close();
      return tep.name;
    } catch (e) {
      if ((e as Error).name === "AbortError") return null;
      // trình duyệt chặn (khung nhúng): tải xuống thường
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));
  a.download = ten;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
  return ten;
}

/**
 * Mở tệp bằng phần mềm mặc định của Windows (vd. KMZ → Google Earth Pro): bản cài ghi tệp vào thư mục tạm rồi mở.
 * Trình duyệt không có quyền mở phần mềm khác → tải tệp xuống để người dùng mở. Trả mô tả kết quả.
 */
export async function moBangUngDung(bytes: Uint8Array, ten: string): Promise<string> {
  if (laBanCai()) {
    const { invoke } = await import("@tauri-apps/api/core");
    const p = await invoke<string>("mo_bang_ung_dung_mac_dinh", bytes as never, { headers: { "ten-tep": encodeURIComponent(ten) } });
    return `Đã mở ${p} bằng phần mềm mặc định (Google Earth Pro nếu đã cài và gắn với tệp .kmz)`;
  }
  await taiXuong(bytes, ten, "application/vnd.google-earth.kmz");
  return `Đã tải ${ten} — mở tệp bằng Google Earth Pro (bản trình duyệt không mở được phần mềm khác)`;
}

/** Chuyển DWG ↔ DXF bằng ODA File Converter (miễn phí, người dùng tự cài) — chỉ bản cài. */
export async function chuyenDwg(bytes: Uint8Array, ten: string, chieu: "dwg-sang-dxf" | "dxf-sang-dwg", phienBan = "ACAD2018"): Promise<Uint8Array> {
  if (!laBanCai()) throw new Error("Chuyển đổi DWG cần bản cài Windows và ODA File Converter.");
  const { invoke } = await import("@tauri-apps/api/core");
  const kq = await invoke<ArrayBuffer>("chuyen_dwg", bytes as never, { headers: { "ten-tep": encodeURIComponent(ten), chieu, "phien-ban": phienBan } });
  return new Uint8Array(kq);
}
