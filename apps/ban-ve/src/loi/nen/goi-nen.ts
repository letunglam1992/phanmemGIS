/**
 * Gói nền ngoại tuyến (.gisnen): ô ảnh Sentinel-2 và ô độ cao toàn tỉnh, dựng bằng tools/dong-goi-nen-ngoai-tuyen.py.
 * Tệp: "GISNEN1\n", 4 byte độ dài phần đầu (little endian), JSON, rồi các ô nối nhau.
 */
import type { NguonDoan } from "../zip-doan";

export type LoaiO = "anh" | "cao";
export type MucO = [LoaiO, number, number, number, number, number]; // loại, z, x, y, vị trí, độ dài
export interface DauGoiNen { ten: string; ngayTao: string; nguonAnh: string; nguonCao: string; ngayChup: [string, number][]; zAnh: [number, number]; zCao: [number, number]; o: MucO[] }
export const DAU_TEP = "GISNEN1\n";
export const khoaO = (l: LoaiO, z: number, x: number, y: number) => `${l}/${z}/${x}/${y}`;

export async function docDauGoiNen(n: NguonDoan): Promise<{ dau: DauGoiNen; tu: number }> {
  const LOI = "Tệp không phải gói ảnh nền của phần mềm hoặc tải chưa đủ.";
  const b = await n.doc(0, 12);
  if (b.length < 12 || new TextDecoder().decode(b.subarray(0, 8)) !== DAU_TEP) throw new Error(LOI);
  const dai = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(8, true), tu = 12 + dai;
  if (tu > n.co) throw new Error(LOI);
  let dau: DauGoiNen;
  try {
    dau = JSON.parse(new TextDecoder().decode(await n.doc(12, dai))) as DauGoiNen;
  } catch {
    throw new Error(LOI);
  }
  if (!Array.isArray(dau.o) || !dau.o.length || Number.isNaN(Date.parse(dau.ngayTao))) throw new Error(LOI);
  if (dau.o.some(([, , , , v, d]) => !(v >= 0) || !(d > 0) || tu + v + d > n.co)) throw new Error(LOI);
  return { dau, tu };
}
/** Gộp các ô nằm liền nhau thành đoạn không quá `toiDa` byte, để đọc ít lần. */
export function chiaDoan(o: MucO[], toiDa = 4_000_000): MucO[][] {
  const kq: MucO[][] = [];
  let nhom: MucO[] = [];
  for (const m of [...o].sort((a, b) => a[4] - b[4])) {
    if (nhom.length && m[4] + m[5] - nhom[0]![4] > toiDa) kq.push(nhom), (nhom = []);
    nhom.push(m);
  }
  if (nhom.length) kq.push(nhom);
  return kq;
}
const vn = (s: string) => s.split("-").reverse().join("/");
/** Khoảng ngày chụp các cảnh đã ghép. */
export function khoangChup(d: Pick<DauGoiNen, "ngayChup">): string {
  const n = d.ngayChup.map((x) => x[0]).sort();
  return !n.length ? "" : n[0] === n[n.length - 1] ? `chụp ngày ${vn(n[0]!)}` : `ghép các ngày từ ${vn(n[0]!)} đến ${vn(n[n.length - 1]!)}`;
}
