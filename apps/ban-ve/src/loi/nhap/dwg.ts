/**
 * Đọc DWG trực tiếp (không cần ODA File Converter): thư viện acad-ts (MIT, bản chuyển của ACadSharp) đọc DWG
 * AutoCAD R2000–2018 (AC1015–AC1032) thành CadDocument, ghi ra DXF văn bản trong bộ nhớ, rồi đọc bằng bộ đọc DXF
 * sẵn có — cùng quy tắc, cùng cảnh báo phần tử chưa hỗ trợ như khi mở DXF. Tệp gốc không bị sửa.
 */
import {
  CadHatchTemplate, DwgObjectReader, DwgReader, DxfWriter, Hatch, HatchPattern, Region, type XYZ,
} from "@node-projects/acad-ts";
import { MAU_MPOLYGON, moRongBulge } from "@gpmb/gis";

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
  readBit(): boolean; readBitShort(): number; readBitLong(): number; readBitDouble(): number;
  read2RawDouble(): { x: number; y: number }; read3BitDouble(): XYZ; readVariableText(): string;
  positionInBits(): number; isEmpty: boolean;
}
interface BoDocDoiTuong {
  _objectReader: DongBit; _textReader: DongBit; _handlesReader: DongBit; _mergedReaders: { readCmColor(): unknown };
  r2004Plus: boolean; r2007Plus: boolean;
  _readCommonEntityData(t: unknown): void; _readEntityMode(t: unknown): void; _handleReference(): number;
}
/** Phần tử thư viện không đọc được trong lượt đọc hiện tại: tên loại → số lượng. Thư viện lặng lẽ bỏ chúng nên phải tự đếm để báo. */
let khongDoc: Map<string, number> | null = null;
/** Ranh các MPOLYGON của lượt đọc hiện tại. */
let vungNgoai: Float64Array[][] = [];
const TOI_DA = 1_000_000;

/**
 * MPOLYGON (vùng của AutoCAD Map 3D, Civil 3D): acad-ts chưa có loại này. Cách ghi dò từ bản vẽ thật DWG 2004, 2007, 2018, gần giống HATCH:
 * - phiên bản = 1; (từ 2004) tô chuyển màu, tên kiểu chuyển màu; cao độ, pháp tuyến, tên mẫu tô, cờ tô đặc, số vành;
 * - mỗi vành: hai cờ, số đỉnh, các đỉnh (2 RawDouble). Cờ thứ hai = 1 là vành có cung: sau mỗi đỉnh có thêm độ phồng (BitDouble), cung đổi sang đoạn thẳng;
 * - phần cuối: kiểu tô (một BitShort, HATCH có hai); nếu không tô đặc: góc, tỷ lệ, cờ kẻ đôi, các họ nét kẻ; màu nền; vectơ dời (2 RawDouble); số vành suy biến.
 * Đỉnh ghi tương đối thì tọa độ thật = đỉnh + vectơ dời; đỉnh ghi tọa độ thật thì vectơ bằng 0, nên luôn cộng.
 * Phần cuối phải dừng đúng chỗ bắt đầu dòng chữ (từ 2007) hoặc dòng mã tham chiếu (trước 2007); lệch một bit là cấu trúc khác → từ chối, không đoán.
 * DWG 2010: phần ranh đã khớp 16 627 vùng thật, phần cuối chưa đối chiếu. Chưa gặp trong mẫu thật: vùng tô đặc (đọc theo quy tắc của HATCH), DWG 2000 trở về trước,
 * cờ thứ nhất của vành khác 0 (từ chối).
 * Đỉnh để riêng ở `ra`, không ghi ra DXF: bản vẽ hàng triệu đỉnh qua văn bản DXF tốn hơn 4 GB bộ nhớ. DXF chỉ mang một HATCH rỗng trỏ tới.
 */
export function docMPolygon(r: BoDocDoiTuong, ra = vungNgoai): unknown {
  const h = new Hatch(), t = new CadHatchTemplate(h), d = r._objectReader;
  // Chỗ kết thúc dòng chính chỉ lấy được trước khi phần dữ liệu chung đọc sang dòng mã tham chiếu, dòng chữ
  let cuoi = -1;
  const docCheDo = r._readEntityMode;
  r._readEntityMode = (x) => {
    cuoi = !r.r2007Plus ? r._handlesReader.positionInBits() : r._textReader.isEmpty ? r._handlesReader.positionInBits() - 1 : r._textReader.positionInBits();
    docCheDo.call(r, x);
  };
  try {
    r._readCommonEntityData(t);
  } finally {
    r._readEntityMode = docCheDo;
  }
  const loi = () => new RangeError("MPOLYGON");
  const dem = (toiDa: number, n = d.readBitLong()) => { if (n < 0 || n > toiDa) throw loi(); return n; };
  if (d.readBitLong() !== 1) throw loi();
  if (r.r2004Plus) {
    d.readBitLong(); d.readBitLong(); d.readBitDouble(); d.readBitDouble(); d.readBitLong(); d.readBitDouble();
    for (let n = dem(100); n > 0; n--) { d.readBitDouble(); r._mergedReaders.readCmColor(); }
    r._textReader.readVariableText();
  }
  h.elevation = d.readBitDouble();
  h.normal = d.read3BitDouble();
  r._textReader.readVariableText();
  const toDac = d.readBit();
  const hop = (x: number) => Number.isFinite(x) && Math.abs(x) < 1e9 && (x === 0 || Math.abs(x) > 1e-20);
  const vanh: { ds: Float64Array; phong: Float64Array | null }[] = [];
  for (let v = dem(100_000); v > 0; v--) {
    const [coKhac, coCung] = [d.readBit(), d.readBit()];
    if (coKhac) throw loi();
    const n = dem(TOI_DA), ds = new Float64Array(n * 2), phong = coCung ? new Float64Array(n) : null;
    for (let k = 0; k < n; k++) {
      const q = d.read2RawDouble();
      if (!hop(q.x) || !hop(q.y)) throw loi();
      ds[2 * k] = q.x;
      ds[2 * k + 1] = q.y;
      if (phong && !Number.isFinite((phong[k] = d.readBitDouble()))) throw loi();
    }
    vanh.push({ ds, phong });
  }
  d.readBitShort();
  if (!toDac) {
    d.readBitDouble(); d.readBitDouble(); d.readBit();
    for (let n = dem(10_000, d.readBitShort()); n > 0; n--) {
      for (let k = 0; k < 5; k++) d.readBitDouble(); // góc, điểm gốc, bước dời của họ nét
      for (let k = dem(10_000, d.readBitShort()); k > 0; k--) d.readBitDouble();
    }
  }
  r._mergedReaders.readCmColor();
  const doi = d.read2RawDouble();
  d.readBitLong();
  if (d.positionInBits() !== cuoi || !hop(doi.x) || !hop(doi.y)) throw loi();
  const ranh = vanh.map(({ ds, phong }) => {
    for (let k = 0; k < ds.length; k += 2) {
      ds[k]! += doi.x;
      ds[k + 1]! += doi.y;
    }
    if (!phong) return ds;
    return Float64Array.from(moRongBulge(Array.from(phong, (bulge, k) => ({ d: { x: ds[2 * k]!, y: ds[2 * k + 1]! }, bulge })), true).flatMap((p) => [p.x, p.y]));
  });
  h.isSolid = true;
  h.pattern = new HatchPattern(MAU_MPOLYGON + (ra.push(ranh) - 1));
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
