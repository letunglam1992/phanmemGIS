/**
 * Đọc DWG trực tiếp (không cần ODA File Converter): thư viện acad-ts (MIT, bản chuyển của ACadSharp) đọc DWG
 * AutoCAD R2000–2018 (AC1015–AC1032) thành CadDocument, ghi ra DXF văn bản trong bộ nhớ, rồi đọc bằng bộ đọc DXF
 * sẵn có — cùng quy tắc, cùng cảnh báo phần tử chưa hỗ trợ như khi mở DXF. Tệp gốc không bị sửa.
 */
import { DwgReader, DxfWriter } from "@node-projects/acad-ts";

const TEN_PHIEN_BAN: Record<string, string> = {
  AC1012: "R13", AC1014: "R14", AC1015: "AutoCAD 2000", AC1018: "AutoCAD 2004", AC1021: "AutoCAD 2007",
  AC1024: "AutoCAD 2010", AC1027: "AutoCAD 2013", AC1032: "AutoCAD 2018",
};

export function phienBanDwg(u8: Uint8Array): string {
  const ma = String.fromCharCode(...u8.subarray(0, 6));
  return TEN_PHIEN_BAN[ma] ? `${TEN_PHIEN_BAN[ma]} (${ma})` : ma;
}

/**
 * R13–2000 (AC1012–AC1015): đầu tệp ghi vị trí, cỡ từng phần (từ byte 0x15: số phần, mỗi phần 9 byte: mã, vị trí, cỡ).
 * Phần nằm ngoài tệp = tệp bị cắt cụt; acad-ts gặp tệp như vậy lặp vô hạn nên phải chặn trước.
 */
export function kiemTraCatCut(u8: Uint8Array): void {
  if (!/^AC101[245]/.test(String.fromCharCode(...u8.subarray(0, 6)))) return;
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const loi = () => new Error("tệp DWG bị cắt cụt hoặc hỏng (phần dữ liệu ghi ở đầu tệp nằm ngoài tệp) — sao chép/tải lại tệp gốc");
  if (u8.length < 0x19) throw loi();
  const n = v.getInt32(0x15, true);
  if (n < 3 || n > 10 || 0x19 + n * 9 > u8.length) throw loi();
  for (let i = 0; i < n; i++) {
    const viTri = v.getInt32(0x19 + i * 9 + 1, true), co = v.getInt32(0x19 + i * 9 + 5, true);
    if (viTri < 0 || co < 0 || viTri + co > u8.length) throw loi();
  }
}

/** DWG → DXF (văn bản UTF-8). Ném lỗi nếu acad-ts không đọc được (phiên bản quá cũ, tệp hỏng, mã hóa). */
export function dwgSangDxf(u8: Uint8Array): Uint8Array {
  kiemTraCatCut(u8);
  const doc = DwgReader.readFromStream(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer);
  const phan: string[] = [];
  DxfWriter.writeToStream({ write: (s: string) => void phan.push(s) }, doc, false);
  return new TextEncoder().encode(phan.join(""));
}
