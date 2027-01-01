/** So hai lần quét cùng các ranh trước và sau khi thay gói bản đồ: loại nào tăng, giảm, mất, thêm. */
import type { KetQuaQuet } from "../nen/quet-nen";

/** Chênh không quá mức này (m², m) coi như không đổi: sai số làm tròn tọa độ của gói. */
export const LECH_BO_QUA = 0.5;
export interface DoiLoai { lop: string; nhan: string; donVi: "m²" | "m" | "điểm"; cu: number; moi: number }
export interface DuAnDoi { id: string; ten: string; dienTich: number; doi: DoiLoai[] }
export interface TacDong { chuDe: string; tenGoi: string; ngayCu: string; ngayMoi: string; luc: string; soXet: number; duAn: DuAnDoi[]; /** ranh không tính được */ hong: string[]; /** đã thay gói nhưng không so được, kèm lý do */ loi?: string }

export function soTacDong(cu: KetQuaQuet[], moi: KetQuaQuet[]): Pick<TacDong, "soXet" | "duAn" | "hong"> {
  const truoc = new Map(cu.map((k) => [k.id, k])), duAn: DuAnDoi[] = [], hong: string[] = [];
  for (const m of moi) {
    const c = truoc.get(m.id);
    if (!c || c.loi || m.loi) { hong.push(m.ten); continue; }
    const o = new Map<string, DoiLoai>();
    const gom = (k: KetQuaQuet, ben: "cu" | "moi") => {
      for (const l of k.lop) for (const x of l.muc)
        for (const [donVi, v] of [["m²", x.dienTich], ["m", x.dai], ["điểm", x.soDiem]] as const) {
          if (!v) continue;
          const kh = `${l.ma}|${x.nhan}|${donVi}`, d = o.get(kh) ?? o.set(kh, { lop: l.ten, nhan: x.nhan, donVi, cu: 0, moi: 0 }).get(kh)!;
          d[ben] += v;
        }
    };
    gom(c, "cu"), gom(m, "moi");
    const doi = [...o.values()].filter((d) => Math.abs(d.moi - d.cu) > (d.donVi === "điểm" ? 0 : LECH_BO_QUA)).sort((a, b) => Math.abs(b.moi - b.cu) - Math.abs(a.moi - a.cu));
    if (doi.length) duAn.push({ id: m.id, ten: m.ten, dienTich: m.dienTich, doi });
  }
  return { soXet: moi.length, duAn, hong };
}
