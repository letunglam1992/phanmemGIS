/**
 * Đọc bảng tính Excel 97–2003 (.xls, BIFF8) — chỉ lấy GIÁ TRỊ ô (số, chữ, kết quả công thức đã lưu) để nhập tọa độ.
 * Tệp .xls là tệp ghép OLE: dùng bộ đọc CFB sẵn có của packages/gis (cfb.ts), luồng "Workbook" (hoặc "Book" — BIFF5).
 *
 * Bản ghi đọc (theo đặc tả [MS-XLS]): BOF 0x0809, BOUNDSHEET 0x0085, SST 0x00FC + CONTINUE 0x003C, LABELSST 0x00FD,
 * LABEL 0x0204, NUMBER 0x0203, RK 0x027E, MULRK 0x00BD, FORMULA 0x0006 (+ STRING 0x0207), BOOLERR 0x0205, EOF 0x000A.
 * Không đọc định dạng, ô gộp, biểu đồ. Tệp có mật khẩu (FILEPASS 0x002F) → báo lỗi rõ.
 */
import { docCfb, laCfb } from "@gpmb/gis";
import type { O } from "./bang";

export class LoiXls extends Error {}

export interface TrangXls {
  ten: string;
  bang: O[][];
}

interface BanGhi {
  id: number;
  du: Uint8Array;
  vt: number;
}

function* banGhi(u8: Uint8Array, batDau = 0): Generator<BanGhi> {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let o = batDau;
  while (o + 4 <= u8.length) {
    const id = dv.getUint16(o, true), dai = dv.getUint16(o + 2, true);
    if (o + 4 + dai > u8.length) break;
    yield { id, du: u8.subarray(o + 4, o + 4 + dai), vt: o };
    o += 4 + dai;
  }
}

const u16 = (b: Uint8Array, o: number) => b[o]! | (b[o + 1]! << 8);
const u32 = (b: Uint8Array, o: number) => (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;
const f64 = (b: Uint8Array, o: number) => new DataView(b.buffer, b.byteOffset + o, 8).getFloat64(0, true);

function docRk(rk: number): number {
  const chia = rk & 1, nguyen = rk & 2;
  let v: number;
  if (nguyen) v = rk >> 2;
  else {
    const buf = new DataView(new ArrayBuffer(8));
    buf.setUint32(4, rk & 0xfffffffc, true);
    v = buf.getFloat64(0, true);
  }
  return chia ? v / 100 : v;
}

/** Đọc chuỗi Unicode qua ranh giới CONTINUE (mỗi đoạn tiếp có 1 byte cờ fHighByte ở đầu). */
class DocNoi {
  i = 0; // đoạn hiện tại
  o = 0; // vị trí trong đoạn
  constructor(private doan: Uint8Array[]) {}
  private dam() {
    while (this.i < this.doan.length && this.o >= this.doan[this.i]!.length) {
      this.i++;
      this.o = 0;
    }
  }
  byte(): number {
    this.dam();
    const d = this.doan[this.i];
    if (!d) throw new LoiXls("Bảng chuỗi (SST) bị cắt cụt");
    return d[this.o++]!;
  }
  u16() {
    return this.byte() | (this.byte() << 8);
  }
  u32() {
    return (this.u16() | (this.u16() << 16)) >>> 0;
  }
  boQua(n: number) {
    for (let k = 0; k < n; k++) this.byte();
  }
  chuoi(): string {
    const cch = this.u16();
    const co = this.byte();
    let cao = (co & 1) !== 0;
    const rich = (co & 8) !== 0, ext = (co & 4) !== 0;
    const cRun = rich ? this.u16() : 0;
    const cbExt = ext ? this.u32() : 0;
    let s = "";
    for (let k = 0; k < cch; k++) {
      this.dam();
      if (this.o === 0 && this.i > 0 && k > 0) {
        // đầu đoạn CONTINUE giữa chuỗi: byte cờ mới
        cao = (this.doan[this.i]![this.o++]! & 1) !== 0;
      }
      s += String.fromCharCode(cao ? this.u16() : this.byte());
    }
    this.boQua(cRun * 4 + cbExt);
    return s;
  }
}

function docChuoiBiff8(b: Uint8Array, o: number): string {
  const cch = u16(b, o), co = b[o + 2]!;
  let s = "";
  const p = o + 3;
  for (let k = 0; k < cch; k++) s += String.fromCharCode(co & 1 ? u16(b, p + k * 2) : b[p + k]!);
  return s;
}

export function laXls(u8: Uint8Array): boolean {
  if (!laCfb(u8)) return false;
  try {
    const t = docCfb(u8);
    return t.dsLuong.some((d) => /(^|\/)(Workbook|Book)$/i.test(d));
  } catch {
    return false;
  }
}

export function docXls(u8: Uint8Array): TrangXls[] {
  if (!laCfb(u8)) throw new LoiXls("Không phải tệp Excel 97–2003 (.xls): thiếu cấu trúc tệp ghép OLE.");
  const cfb = docCfb(u8);
  const ten = cfb.dsLuong.find((d) => /(^|\/)Workbook$/i.test(d)) ?? cfb.dsLuong.find((d) => /(^|\/)Book$/i.test(d));
  if (!ten) throw new LoiXls("Tệp OLE không có luồng Workbook — không phải bảng tính Excel.");
  const wb = cfb.doc(ten);
  if (!wb) throw new LoiXls("Không đọc được luồng Workbook.");
  const trang: { ten: string; vt: number }[] = [];
  let sst: string[] = [];
  // Phần chung (globals)
  let dsSst: Uint8Array[] | null = null;
  for (const bg of banGhi(wb)) {
    if (dsSst && bg.id !== 0x003c) {
      sst = docSst(dsSst);
      dsSst = null;
    }
    if (bg.id === 0x002f) throw new LoiXls("Bảng tính được đặt mật khẩu — mở bằng Excel, bỏ mật khẩu rồi nạp lại.");
    if (bg.id === 0x0085) {
      const vt = u32(bg.du, 0);
      const cch = bg.du[6]!, co = bg.du[7]!;
      let s = "";
      for (let k = 0; k < cch; k++) s += String.fromCharCode(co & 1 ? u16(bg.du, 8 + k * 2) : bg.du[8 + k]!);
      if (bg.du[5] === 0) trang.push({ ten: s, vt }); // chỉ trang bảng tính (bỏ biểu đồ, macro)
    } else if (bg.id === 0x00fc) dsSst = [bg.du.subarray(8)];
    else if (bg.id === 0x003c && dsSst) dsSst.push(bg.du);
    else if (bg.id === 0x000a) break;
  }
  if (dsSst) sst = docSst(dsSst);
  return trang.map((t) => ({ ten: t.ten, bang: docTrang(wb, t.vt, sst) }));
}

function docSst(doan: Uint8Array[]): string[] {
  // 8 byte đầu (cstTotal, cstUnique) đã bỏ; đọc tới hết dữ liệu
  const r = new DocNoi(doan);
  const kq: string[] = [];
  const tong = doan.reduce((a, d) => a + d.length, 0);
  const daDoc = () => doan.slice(0, r.i).reduce((a, d) => a + d.length, 0) + r.o;
  try {
    while (daDoc() < tong) kq.push(r.chuoi());
  } catch {
    /* chuỗi cuối hỏng: giữ phần đã đọc */
  }
  return kq;
}

function docTrang(wb: Uint8Array, vt: number, sst: string[]): O[][] {
  const bang: O[][] = [];
  const dat = (r: number, c: number, v: O) => {
    while (bang.length <= r) bang.push([]);
    const h = bang[r]!;
    while (h.length < c) h.push(null);
    h[c] = v;
  };
  let choChuoi: { r: number; c: number } | null = null;
  let dau = true;
  for (const bg of banGhi(wb, vt)) {
    const d = bg.du;
    if (dau) {
      dau = false;
      if (bg.id !== 0x0809) break;
      continue;
    }
    switch (bg.id) {
      case 0x00fd:
        dat(u16(d, 0), u16(d, 2), sst[u32(d, 6)] ?? "");
        break;
      case 0x0204:
        dat(u16(d, 0), u16(d, 2), docChuoiBiff8(d, 6));
        break;
      case 0x0203:
        dat(u16(d, 0), u16(d, 2), f64(d, 6));
        break;
      case 0x027e:
        dat(u16(d, 0), u16(d, 2), docRk(u32(d, 6)));
        break;
      case 0x00bd: {
        const r = u16(d, 0), c0 = u16(d, 2);
        const n = (d.length - 6) / 6;
        for (let k = 0; k < n; k++) dat(r, c0 + k, docRk(u32(d, 4 + k * 6 + 2)));
        break;
      }
      case 0x0006: {
        const r = u16(d, 0), c = u16(d, 2);
        if (d[12] === 0xff && d[13] === 0xff) {
          if (d[6] === 0) choChuoi = { r, c };
          else if (d[6] === 1) dat(r, c, d[8] ? "TRUE" : "FALSE");
        } else dat(r, c, f64(d, 6));
        break;
      }
      case 0x0207:
        if (choChuoi) {
          dat(choChuoi.r, choChuoi.c, docChuoiBiff8(d, 0));
          choChuoi = null;
        }
        break;
      case 0x0205:
        if (d[7] === 0) dat(u16(d, 0), u16(d, 2), d[6] ? "TRUE" : "FALSE");
        break;
      case 0x000a:
        return bang;
    }
  }
  return bang;
}
