/** Đọc, ghi ZIP theo từng đoạn: tệp vài trăm MB không phải nạp cả vào bộ nhớ. Chỉ dùng cho tệp của phần mềm (không ZIP64, dưới 4 GB). */
import { inflateSync, Zip, ZipPassThrough } from "fflate";

export interface NguonDoan { co: number; doc(tu: number, dai: number): Promise<Uint8Array> }
export interface MucZip { dau: number; dai: number; nen: number }
export const nguonTuBlob = (b: Blob): NguonDoan => ({ co: b.size, doc: async (tu, dai) => new Uint8Array(await b.slice(tu, tu + dai).arrayBuffer()) });

const v16 = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8);
const v32 = (b: Uint8Array, i: number) => (v16(b, i) | (v16(b, i + 2) << 16)) >>> 0;

export async function mucLucZip(n: NguonDoan): Promise<Map<string, MucZip>> {
  const LOI = "Tệp chưa đủ hoặc không phải tệp của phần mềm (có thể đang đồng bộ, tải dở).";
  const dai = Math.min(n.co, 65_557), duoi = await n.doc(n.co - dai, dai);
  let i = duoi.length - 22;
  while (i >= 0 && v32(duoi, i) !== 0x06054b50) i--;
  if (i < 0) throw new Error(LOI);
  const so = v16(duoi, i + 10), coMl = v32(duoi, i + 12), tu = v32(duoi, i + 16);
  if (tu === 0xffffffff || tu + coMl > n.co) throw new Error(LOI);
  const b = await n.doc(tu, coMl), kq = new Map<string, MucZip>(), td = new TextDecoder();
  for (let p = 0, k = 0; k < so; k++) {
    if (v32(b, p) !== 0x02014b50) throw new Error(LOI);
    const nl = v16(b, p + 28), el = v16(b, p + 30), cl = v16(b, p + 32);
    kq.set(td.decode(b.subarray(p + 46, p + 46 + nl)), { dau: v32(b, p + 42), dai: v32(b, p + 20), nen: v16(b, p + 10) });
    p += 46 + nl + el + cl;
  }
  return kq;
}
export async function docMucZip(n: NguonDoan, m: MucZip): Promise<Uint8Array> {
  const h = await n.doc(m.dau, 30);
  if (h.length < 30 || v32(h, 0) !== 0x04034b50) throw new Error("Tệp hỏng: không đọc được phần dữ liệu bên trong.");
  const b = m.dai ? await n.doc(m.dau + 30 + v16(h, 26) + v16(h, 28), m.dai) : new Uint8Array();
  if (b.length !== m.dai) throw new Error("Tệp thiếu dữ liệu (đọc không đủ byte).");
  if (m.nen !== 0 && m.nen !== 8) throw new Error("Tệp dùng kiểu nén không hỗ trợ.");
  return m.nen ? inflateSync(b) : b;
}
export const docChuZip = async (n: NguonDoan, ml: Map<string, MucZip>, ten: string): Promise<string | null> => {
  const m = ml.get(ten);
  return m ? new TextDecoder().decode(await docMucZip(n, m)) : null;
};

/** Ghi ZIP nối tiếp (không nén: dữ liệu đã nén sẵn). `ghi` nhận từng đoạn theo thứ tự. */
export function moZipGhi(ghi: (b: Uint8Array) => Promise<void>) {
  const cho: Uint8Array[] = [];
  let loi: Error | null = null;
  const z = new Zip((e, b) => (e ? (loi = e) : cho.push(b.slice())));
  const xa = async () => {
    if (loi) throw loi;
    for (const b of cho.splice(0)) if (b.length) await ghi(b);
  };
  return {
    async them(ten: string, b: Uint8Array) {
      const f = new ZipPassThrough(ten);
      z.add(f);
      f.push(b, true);
      await xa();
    },
    async xong() {
      z.end();
      await xa();
    },
  };
}
