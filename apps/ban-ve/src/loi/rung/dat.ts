/**
 * Đọc trực tiếp bảng thuộc tính MapInfo native (.TAB định nghĩa trường + .DAT dữ liệu) — không cần GDAL, không nạp
 * hình học, đọc tuần tự theo khối nên dùng được với bảng hàng trăm nghìn bản ghi (vd. bản đồ rừng toàn tỉnh).
 *
 * Định dạng .DAT: đầu tệp kiểu dBase (số bản ghi, độ dài đầu, độ dài bản ghi, mô tả trường 32 byte); tên trường trong
 * .DAT bị cắt 10 ký tự (có thể trùng nhau) nên tên đúng và kiểu lấy từ .TAB theo thứ tự trường. Kiểu nhị phân:
 * Integer 4 byte, SmallInt 2 byte, LargeInt 8 byte, Float 8 byte (little-endian); Decimal, Char lưu chữ; Logical 1 byte.
 * Bản ghi đã xóa có byte đầu "*".
 */
import { giaiMa, type MaHoaMapInfo } from "../nhap/mapinfo";

export type KieuTruongMI = "Char" | "Integer" | "SmallInt" | "LargeInt" | "Decimal" | "Float" | "Date" | "Time" | "DateTime" | "Logical";

export interface TruongMI {
  ten: string;
  kieu: KieuTruongMI;
  /** Độ dài trong .DAT (byte) */
  doDai: number;
  viTri: number;
}

export interface DauTab {
  native: boolean;
  charset: string | null;
  truong: { ten: string; kieu: KieuTruongMI }[];
}

export function docDauTab(vanBan: string): DauTab {
  const native = /Type\s+NATIVE/i.test(vanBan);
  const charset = /Charset\s+"([^"]*)"/i.exec(vanBan)?.[1] ?? null;
  const m = /Fields\s+(\d+)\s*\n([\s\S]*)$/i.exec(vanBan);
  const truong: DauTab["truong"] = [];
  if (m) {
    for (const dong of m[2]!.split(/\r?\n/)) {
      const t = /^\s*(\S+)\s+(Char|Integer|SmallInt|LargeInt|Decimal|Float|Date|Time|DateTime|Logical)\b/i.exec(dong);
      if (!t) continue;
      const k = t[2]!.toLowerCase();
      const kieu = (["Char", "Integer", "SmallInt", "LargeInt", "Decimal", "Float", "Date", "Time", "DateTime", "Logical"] as const).find((x) => x.toLowerCase() === k)!;
      truong.push({ ten: t[1]!, kieu });
      if (truong.length >= Number(m[1])) break;
    }
  }
  return { native, charset, truong };
}

export interface DauDat {
  soBanGhi: number;
  doDaiDau: number;
  doDaiBanGhi: number;
  truong: TruongMI[];
}

export function docDauDat(dau: Uint8Array, tab: DauTab): DauDat {
  if (dau.length < 32) throw new Error("Tệp .DAT quá ngắn (không phải bảng MapInfo native).");
  const dv = new DataView(dau.buffer, dau.byteOffset, dau.byteLength);
  const soBanGhi = dv.getUint32(4, true), doDaiDau = dv.getUint16(8, true), doDaiBanGhi = dv.getUint16(10, true);
  const truong: TruongMI[] = [];
  let viTri = 1;
  for (let o = 32, i = 0; o + 32 <= dau.length && dau[o] !== 0x0d; o += 32, i++) {
    const doDai = dau[o + 16]!;
    const t = tab.truong[i];
    if (!t) throw new Error(`.DAT có nhiều trường hơn .TAB (trường thứ ${i + 1}) — bộ .TAB/.DAT không khớp.`);
    truong.push({ ten: t.ten, kieu: t.kieu, doDai, viTri });
    viTri += doDai;
  }
  if (truong.length !== tab.truong.length) throw new Error(`.TAB khai ${tab.truong.length} trường nhưng .DAT có ${truong.length} trường — bộ tệp không khớp.`);
  if (viTri !== doDaiBanGhi) throw new Error(`Độ dài bản ghi .DAT (${doDaiBanGhi}) khác tổng độ dài trường (${viTri}).`);
  return { soBanGhi, doDaiDau, doDaiBanGhi, truong };
}

export type GiaTriMI = string | number | null;

/** Đọc giá trị một trường của bản ghi `r` (bắt đầu ở byte cờ xóa). */
export function giaTri(r: Uint8Array, dv: DataView, t: TruongMI, ma: MaHoaMapInfo): GiaTriMI {
  const o = t.viTri;
  switch (t.kieu) {
    case "Integer": return dv.getInt32(r.byteOffset - dv.byteOffset + o, true);
    case "SmallInt": return dv.getInt16(r.byteOffset - dv.byteOffset + o, true);
    case "LargeInt": return Number(dv.getBigInt64(r.byteOffset - dv.byteOffset + o, true));
    case "Float": return dv.getFloat64(r.byteOffset - dv.byteOffset + o, true);
    case "Decimal": {
      const s = chuAscii(r, o, t.doDai).trim();
      return s === "" ? null : Number(s);
    }
    case "Logical": return r[o] === 0x54 || r[o] === 0x74 ? 1 : 0;
    case "Char": {
      let e = o + t.doDai;
      while (e > o && (r[e - 1] === 0 || r[e - 1] === 0x20)) e--;
      let d = o;
      while (d < e && r[d] === 0x20) d++;
      if (d === e) return "";
      // Bảng mã chỉ ảnh hưởng ký tự ≥ 0x80 — phần lớn mã (TXN, RTG…) là ASCII: đi nhanh.
      let ascii = true;
      for (let i = d; i < e; i++) if (r[i]! >= 0x80 || r[i] === 0) { ascii = false; break; }
      return ascii ? chuAscii(r, d, e - d) : giaiMa(r.subarray(d, e).filter((b) => b !== 0), ma).trim();
    }
    default: return chuAscii(r, o, t.doDai).trim();
  }
}

function chuAscii(r: Uint8Array, o: number, n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) { const b = r[o + i]!; if (b) s += String.fromCharCode(b); }
  return s;
}

/** Nguồn đọc theo đoạn: Blob (trình duyệt/luồng nền, không nạp cả tệp) hoặc Uint8Array (Node/kiểm thử). */
export type NguonByte = Blob | Uint8Array;

async function doan(n: NguonByte, tu: number, den: number): Promise<Uint8Array> {
  if (n instanceof Uint8Array) return n.subarray(tu, Math.min(den, n.length));
  return new Uint8Array(await n.slice(tu, den).arrayBuffer());
}

/**
 * Duyệt mọi bản ghi theo khối (~8 MB mỗi lần đọc). `xuLy(stt, daXoa, r, dv)` nhận bản ghi thô (stt từ 1 — trùng
 * số thứ tự đối tượng/ROWID của MapInfo). Trả về sau khi duyệt xong; `tienDo` được gọi giữa các khối.
 */
export async function duyetDat(nguon: NguonByte, dau: DauDat, xuLy: (stt: number, daXoa: boolean, r: Uint8Array, dv: DataView) => void, tienDo?: (da: number, tong: number) => void): Promise<void> {
  const moiKhoi = Math.max(1, Math.floor((8 << 20) / dau.doDaiBanGhi));
  for (let bd = 0; bd < dau.soBanGhi; bd += moiKhoi) {
    const n = Math.min(moiKhoi, dau.soBanGhi - bd);
    const tu = dau.doDaiDau + bd * dau.doDaiBanGhi;
    const k = await doan(nguon, tu, tu + n * dau.doDaiBanGhi);
    const dv = new DataView(k.buffer, k.byteOffset, k.byteLength);
    const soDu = Math.floor(k.length / dau.doDaiBanGhi);
    for (let i = 0; i < soDu; i++) {
      const r = k.subarray(i * dau.doDaiBanGhi, (i + 1) * dau.doDaiBanGhi);
      xuLy(bd + i + 1, r[0] === 0x2a, r, dv);
    }
    if (soDu < n) throw new Error(`Tệp .DAT bị cắt: khai ${dau.soBanGhi} bản ghi nhưng chỉ đọc được ${bd + soDu}.`);
    tienDo?.(bd + n, dau.soBanGhi);
  }
}

export async function docDauDatTu(nguon: NguonByte, tab: DauTab): Promise<DauDat> {
  const dau32 = await doan(nguon, 0, 32);
  const dv = new DataView(dau32.buffer, dau32.byteOffset, dau32.byteLength);
  const doDaiDau = dv.getUint16(8, true);
  return docDauDat(await doan(nguon, 0, doDaiDau), tab);
}
