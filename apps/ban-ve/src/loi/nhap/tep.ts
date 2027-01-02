/**
 * Điều phối nhập tệp: nhận dạng định dạng theo nội dung (chữ ký tệp) trước, phần mở rộng sau.
 * Trả về một trong ba dạng: bảng (cần người dùng xác nhận cột), lớp hình học (CAD/KML), hoặc ảnh.
 */
import ExcelJS from "exceljs";
import { laCfb, laDwg, laDxf, HUONG_DAN_DWG } from "@gpmb/gis";
import { tachVanBan, type O } from "./bang";
import { docXls, laXls } from "./xls";
import { docGpx } from "./gpx";
import { docKml, docKmz } from "./kml";
import { nhapCad, type KetQuaNhapCad } from "./cad";
import { docDwg, phienBanDwg } from "./dwg";
import type { KetQuaKml } from "./kml";
import { LoiNhap } from "./loi-nhap";

export type KetQuaNhapTep =
  | { dang: "bang"; tenTep: string; nguon: "excel" | "csv" | "txt"; trang: { ten: string; bang: O[][] }[]; ghiChu: string }
  | { dang: "cad"; tenTep: string; nguon: "dgn" | "dxf" | "dwg"; kq: KetQuaNhapCad }
  | { dang: "kml"; tenTep: string; nguon: "kml" | "kmz" | "gpx"; kq: KetQuaKml }
  | { dang: "anh"; tenTep: string; u8: Uint8Array; mime: string };

export { LoiNhap };

const duoi = (ten: string) => (/\.([a-z0-9]+)$/i.exec(ten)?.[1] ?? "").toLowerCase();
const laZip = (u8: Uint8Array) => u8[0] === 0x50 && u8[1] === 0x4b && u8[2] === 0x03 && u8[3] === 0x04;

export async function docXlsx(u8: Uint8Array): Promise<{ ten: string; bang: O[][] }[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer);
  const kq: { ten: string; bang: O[][] }[] = [];
  wb.eachSheet((ws) => {
    const bang: O[][] = [];
    ws.eachRow({ includeEmpty: true }, (row, r) => {
      const hang: O[] = [];
      row.eachCell({ includeEmpty: true }, (cell, c) => {
        hang[c - 1] = giaTriO(cell.value);
      });
      bang[r - 1] = hang;
    });
    for (let i = 0; i < bang.length; i++) if (!bang[i]) bang[i] = [];
    kq.push({ ten: ws.name, bang });
  });
  return kq;
}

function giaTriO(v: ExcelJS.CellValue): O {
  if (v === null || v === undefined) return null;
  if (typeof v === "number" || typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("result" in v) return giaTriO((v as { result: ExcelJS.CellValue }).result);
    if ("text" in v) return String((v as { text: string }).text);
    if ("error" in v) return null;
  }
  return String(v);
}

/** Giải mã văn bản: UTF-8 (có/không BOM); lỗi UTF-8 → Windows-1258/1252 (tệp xuất từ máy đo cũ). */
export function giaiMaVanBan(u8: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(u8);
  } catch {
    return new TextDecoder("windows-1252").decode(u8);
  }
}

export async function nhapTep(ten: string, u8: Uint8Array): Promise<KetQuaNhapTep> {
  const d = duoi(ten);
  if (laDwg(u8) || d === "dwg") {
    if (!laDwg(u8)) throw new LoiNhap(`Tệp có đuôi .dwg nhưng nội dung không phải DWG. ${HUONG_DAN_DWG}`);
    const pb = phienBanDwg(u8);
    let dxf: Uint8Array, thieu: string[], vungNgoai: Float64Array[][];
    try {
      ({ dxf, vungNgoai, canhBao: thieu } = docDwg(u8));
    } catch (e) {
      throw new LoiNhap(`Không đọc được DWG ${pb}: ${e instanceof Error ? e.message : String(e)}. ${HUONG_DAN_DWG}`);
    }
    const kq = nhapCad(dxf, ten, vungNgoai);
    kq.canhBao.unshift(...thieu, `Đọc trực tiếp DWG ${pb} (thư viện acad-ts), qua DXF trong bộ nhớ — không cần ODA File Converter.`);
    return { dang: "cad", tenTep: ten, nguon: "dwg", kq };
  }
  if (laZip(u8) && d === "kmz") return { dang: "kml", tenTep: ten, nguon: "kmz", kq: docKmz(u8) };
  if (laZip(u8) && (d === "xlsx" || d === "xlsm" || d === "")) return { dang: "bang", tenTep: ten, nguon: "excel", trang: await docXlsx(u8), ghiChu: "Excel 2007+ (.xlsx)" };
  if (laCfb(u8) && laXls(u8)) return { dang: "bang", tenTep: ten, nguon: "excel", trang: docXls(u8), ghiChu: "Excel 97–2003 (.xls)" };
  if (laCfb(u8) || d === "dgn" || laDxf(u8) || d === "dxf" || (u8[1] === 0x09 && (u8[0] === 0x08 || u8[0] === 0xc8))) {
    const kq = nhapCad(u8, ten);
    return { dang: "cad", tenTep: ten, nguon: laDxf(u8) ? "dxf" : "dgn", kq };
  }
  if (d === "pdf" || (u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46)) throw new LoiNhap("Tệp PDF không mở thẳng lên bản đồ được. Bảng tọa độ trong PDF đọc ở mục Kiểm hồ sơ; ảnh chụp bảng tọa độ đọc ở mục Tọa độ từ ảnh.");
  const anh = loaiAnh(u8);
  if (anh) return { dang: "anh", tenTep: ten, u8, mime: anh };
  const vb = giaiMaVanBan(u8);
  if (d === "gpx" || /^\s*(<\?xml[^>]*>\s*)?<gpx[\s>]/i.test(vb.slice(0, 500))) return { dang: "kml", tenTep: ten, nguon: "gpx", kq: docGpx(vb) };
  if (d === "kml" || /^\s*(<\?xml[^>]*>\s*)?<kml[\s>]/i.test(vb.slice(0, 500))) return { dang: "kml", tenTep: ten, nguon: "kml", kq: docKml(vb) };
  if (d === "xls" && /<table|<html/i.test(vb.slice(0, 2000))) throw new LoiNhap("Tệp .xls này thực chất là trang HTML (xuất từ phần mềm web) — mở bằng Excel rồi lưu lại dạng .xlsx.");
  if (u8.subarray(0, 4096).some((b) => b === 0)) throw new LoiNhap(`Không nhận dạng được định dạng tệp "${ten}". Tệp bị hỏng, tải về chưa đủ, hoặc thuộc loại phần mềm chưa đọc được. Chép hoặc tải lại tệp gốc; nếu là bản vẽ thì lưu sang DXF, nếu là bảng thì lưu sang .xlsx rồi mở lại.`);
  const { bang, phanCach } = tachVanBan(vb);
  return { dang: "bang", tenTep: ten, nguon: d === "csv" ? "csv" : "txt", trang: [{ ten, bang }], ghiChu: `Văn bản, phân cách: ${phanCach}` };
}

export function loaiAnh(u8: Uint8Array): string | null {
  if (u8[0] === 0xff && u8[1] === 0xd8) return "image/jpeg";
  if (u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) return "image/png";
  if ((u8[0] === 0x49 && u8[1] === 0x49 && u8[2] === 0x2a) || (u8[0] === 0x4d && u8[1] === 0x4d && u8[3] === 0x2a)) return "image/tiff";
  if ((u8[0] === 0x49 && u8[1] === 0x49 && u8[2] === 0x2b) || (u8[0] === 0x4d && u8[1] === 0x4d && u8[3] === 0x2b)) return "image/tiff"; // BigTIFF
  if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 && u8[8] === 0x57) return "image/webp";
  if (u8[0] === 0x42 && u8[1] === 0x4d) return "image/bmp";
  return null;
}
