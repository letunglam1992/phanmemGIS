/**
 * Đọc DWG trực tiếp (không cần ODA File Converter): thư viện acad-ts (MIT, bản chuyển của ACadSharp) đọc DWG
 * AutoCAD R2000–2018 (AC1015–AC1032) thành CadDocument, ghi ra DXF văn bản trong bộ nhớ, rồi đọc bằng bộ đọc DXF
 * sẵn có — cùng quy tắc, cùng cảnh báo phần tử chưa hỗ trợ như khi mở DXF. Tệp gốc không bị sửa.
 */
import {
  CadHatchTemplate, DwgObjectReader, DwgReader, DxfWriter, Hatch, HatchPattern, Region, type XYZ,
} from "@node-projects/acad-ts";
import { MAU_MPOLYGON } from "@gpmb/gis";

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

/** Bộ đọc dòng bit của acad-ts (chỉ phần dùng ở đây). */
interface DongBit {
  readBit(): boolean; readBitLong(): number; readBitDouble(): number;
  read2RawDouble(): { x: number; y: number }; read3BitDouble(): XYZ;
}
interface BoDocDoiTuong {
  _objectReader: DongBit; _mergedReaders: { readCmColor(): unknown };
  r2004Plus: boolean;
  _readCommonEntityData(t: unknown): void; _handleReference(): number;
}
/** Phần tử thư viện không đọc được trong lượt đọc hiện tại: tên loại → số lượng. Thư viện lặng lẽ bỏ chúng nên phải tự đếm để báo. */
let khongDoc: Map<string, number> | null = null;
/** Ranh các MPOLYGON của lượt đọc hiện tại. */
let vungNgoai: Float64Array[][] = [];
const TOI_DA = 1_000_000;

/**
 * MPOLYGON (vùng của AutoCAD Map 3D, Civil 3D): acad-ts chưa có loại này. Cách ghi dò từ bản vẽ thật AutoCAD 2010 (16 627 vùng, đọc hết, khớp
 * tới bit cuối của phần ranh): phiên bản = 1, tô chuyển màu, cao độ, pháp tuyến, cờ tô, số vành; mỗi vành: hai cờ, số đỉnh, các đỉnh.
 * Hai cờ của vành luôn bằng 0 trong mẫu có được: một trong hai là "có cung" nhưng chưa biết cờ nào → gặp cờ khác 0 thì từ chối, không đoán.
 * Đỉnh để riêng ở `vungNgoai`, không ghi ra DXF: bản vẽ hàng triệu đỉnh qua văn bản DXF tốn hơn 4 GB bộ nhớ. DXF chỉ mang một HATCH rỗng trỏ tới.
 */
function docMPolygon(r: BoDocDoiTuong): unknown {
  const h = new Hatch(), t = new CadHatchTemplate(h), d = r._objectReader;
  r._readCommonEntityData(t);
  const loi = () => new RangeError("MPOLYGON");
  const dem = (toiDa: number) => { const n = d.readBitLong(); if (n < 0 || n > toiDa) throw loi(); return n; };
  if (d.readBitLong() !== 1) throw loi();
  if (r.r2004Plus) {
    d.readBitLong(); d.readBitLong(); d.readBitDouble(); d.readBitDouble(); d.readBitLong(); d.readBitDouble();
    for (let n = dem(100); n > 0; n--) { d.readBitDouble(); r._mergedReaders.readCmColor(); }
  }
  h.elevation = d.readBitDouble();
  h.normal = d.read3BitDouble();
  d.readBit();
  const hop = (x: number) => Number.isFinite(x) && Math.abs(x) < 1e9 && (x === 0 || Math.abs(x) > 1e-20);
  const vanh: Float64Array[] = [];
  for (let v = dem(100_000); v > 0; v--) {
    const [c1, c2] = [d.readBit(), d.readBit()];
    if (c1 || c2) throw loi();
    const n = dem(TOI_DA), ds = new Float64Array(n * 2);
    for (let k = 0; k < n; k++) {
      const q = d.read2RawDouble();
      if (!hop(q.x) || !hop(q.y)) throw loi();
      ds[2 * k] = q.x;
      ds[2 * k + 1] = q.y;
    }
    vanh.push(ds);
  }
  h.isSolid = true;
  h.pattern = new HatchPattern(MAU_MPOLYGON + (vungNgoai.push(vanh) - 1));
  return t;
}
const goc = DwgObjectReader.prototype as unknown as { _readUnknownEntity(lop: { dxfName?: string } | null): unknown };
const docLa = goc._readUnknownEntity;
goc._readUnknownEntity = function (this: BoDocDoiTuong, lop) {
  const ten = lop?.dxfName ?? "phần tử của phần mềm khác";
  const them = (k: string) => khongDoc?.set(k, (khongDoc.get(k) ?? 0) + 1);
  if (ten === "MPOLYGON")
    try {
      return docMPolygon(this);
    } catch (e) {
      them(ten);
      throw e;
    }
  if (!["LIGHT", "CAMERA"].includes(ten)) them(ten); // đèn, máy ảnh của cảnh 3D: không phải hình vẽ
  return docLa.call(this, lop);
};

/** DWG → DXF (văn bản UTF-8) + cảnh báo phần tử không đọc được. Ném lỗi nếu acad-ts không đọc được (phiên bản quá cũ, tệp hỏng, mã hóa). */
export function docDwg(u8: Uint8Array): { dxf: Uint8Array; vungNgoai: Float64Array[][]; canhBao: string[] } {
  kiemTraCatCut(u8);
  const dem = (khongDoc = new Map<string, number>()), vung = (vungNgoai = []);
  try {
    const doc = DwgReader.readFromStream(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer);
    const phan: string[] = [];
    const ghi = new DxfWriter({ write: (s: string) => void phan.push(s) }, doc, false);
    // Không ghi phần OBJECTS (từ điển, khung in…): bộ đọc DXF của phần mềm không dùng, mà thư viện dừng hẳn khi gặp loại nó chưa ghi được (bản vẽ có xref)
    (ghi as unknown as { _writeObjects(): void })._writeObjects = () => {};
    ghi.write();
    let chu = phan.join("");
    // DWG 2004–2010 giữ REGION dạng nhị phân, thư viện không ghi ra DXF: tự gắn vào (nhóm 310) theo mã phần tử
    const nhiPhan = new Map<string, string>();
    for (const b of doc.blockRecords ?? [])
      for (const e of b.entities) if (e instanceof Region && e.isBinaryAcisData && e.binaryData?.length) nhiPhan.set(e.handle.toString(16).toUpperCase(), [...e.binaryData].map((x) => x.toString(16).padStart(2, "0")).join(""));
    if (nhiPhan.size) chu = chu.replace(/(\r?\n *0\r?\nREGION\r?\n *5\r?\n([0-9A-F]+)(\r?\n))/g, (m, dau: string, ma: string, xuong: string) => (nhiPhan.has(ma) ? `${dau}310${xuong}${nhiPhan.get(ma)}${xuong}` : m));
    return { dxf: new TextEncoder().encode(chu), vungNgoai: vung, canhBao: dem.size ? [`CHƯA ĐỌC ĐƯỢC trong bản vẽ: ${[...dem].map(([k, n]) => `${k} (${n})`).join(", ")} — các phần tử này không có trong lớp vừa mở. Muốn lấy: mở bằng phần mềm đã tạo ra bản vẽ, phá khối (EXPLODE) hoặc xuất DXF rồi nạp lại.`] : [] };
  } finally {
    khongDoc = null;
    vungNgoai = [];
  }
}
export const dwgSangDxf = (u8: Uint8Array): Uint8Array => docDwg(u8).dxf;
