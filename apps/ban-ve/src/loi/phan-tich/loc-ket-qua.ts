/** Lọc kết quả chồng lấn đang hiện theo loại, diện tích. Chỉ đổi phần hiển thị, không đổi số liệu đã tính. */
import type { LopDuLieu } from "../kieu";
import { coDienTich, type KetQuaChongLan, type ThamChieu } from "./chong-lan";

export interface LocKq { /** khóa các loại bị ẩn */ an: string[]; /** m²; ẩn chỗ nhỏ hơn và chỗ không có diện tích */ tu: number | null; anHep: boolean; chiChac: boolean }
export const LOC_TRONG: LocKq = { an: [], tu: null, anHep: false, chiChac: false };
export const dangLoc = (l: LocKq) => l.an.length > 0 || l.tu !== null || l.anHep || l.chiChac;
export interface LoaiLoc { khoa: string; lop: string; nhan: string; so: number; dienTich: number }

export interface LoaiBen { khoa: string; lop: string; nhan: string }
export type TraLoai = (t: ThamChieu) => LoaiBen | null;
/** Loại của một bên: theo bộ lọc loại lúc kiểm tra, không có thì theo cột đang tô màu của lớp; lớp không chia loại: null.
 *  Cùng một bản đồ bật ở nhiều xã là một: "Rừng tự nhiên" của xã này và xã kia chung một dòng. */
export function traLoai(ds: KetQuaChongLan[], lop: LopDuLieu[]): TraLoai {
  const can = new Map<string, Set<string>>(), nhan = new Map<string, string>(), theoXa = new Set(lop.filter((l) => l.tenTep?.startsWith("rung-xa:")).map((l) => l.id));
  for (const k of ds) for (const t of [k.a, k.b]) if (!t.nhom) (can.get(t.lopId) ?? can.set(t.lopId, new Set()).get(t.lopId)!).add(t.doiTuongId);
  for (const l of lop) {
    const c = can.get(l.id), mt = l.kieu.mauTheo;
    if (!c || !mt) continue;
    for (const d of l.doiTuong) if (c.has(d.id)) { const g = String(d.thuocTinh[mt.truong] ?? ""); nhan.set(`${l.id}|${d.id}`, mt.nhan?.[g] ?? (g || "Không ghi")); }
  }
  return (t) => {
    const n = t.nhom ?? nhan.get(`${t.lopId}|${t.doiTuongId}`);
    if (n === undefined) return null;
    const ban = theoXa.has(t.lopId) ? t.tenLop.replace(/ · [^·]*$/, "") : t.tenLop;
    return { khoa: `${theoXa.has(t.lopId) ? ban : t.lopId}|${n}`, lop: ban, nhan: n };
  };
}
/** Khóa loại của một chỗ chồng: loại của từng bên; cả hai bên không chia loại thì theo cặp lớp. */
function khoaCua(k: KetQuaChongLan, loai: TraLoai): LoaiBen[] {
  const r = [k.a, k.b].flatMap((t) => { const n = loai(t); return n ? [n] : []; });
  if (r.length) return r[1]?.khoa === r[0]!.khoa ? [r[0]!] : r;
  const [x, y] = [k.a, k.b].sort((p, q) => (p.lopId < q.lopId ? -1 : 1));
  return [{ khoa: `${x!.lopId}×${y!.lopId}`, lop: "", nhan: x!.lopId === y!.lopId ? `Trong lớp ${x!.tenLop}` : `${x!.tenLop} với ${y!.tenLop}` }];
}
export function cacLoaiLoc(ds: KetQuaChongLan[], loai: TraLoai): LoaiLoc[] {
  const m = new Map<string, LoaiLoc>();
  for (const k of ds) for (const x of khoaCua(k, loai)) { const o = m.get(x.khoa) ?? m.set(x.khoa, { ...x, so: 0, dienTich: 0 }).get(x.khoa)!; o.so++; o.dienTich += k.dienTich ?? 0; }
  return [...m.values()].sort((a, b) => a.lop.localeCompare(b.lop, "vi") || b.dienTich - a.dienTich || b.so - a.so);
}
export function locKetQua(ds: KetQuaChongLan[], l: LocKq, loai: TraLoai): KetQuaChongLan[] {
  if (!dangLoc(l)) return ds;
  const an = new Set(l.an);
  return ds.filter((k) => !(l.tu !== null && (!coDienTich(k) || k.dienTich! < l.tu)) && !(l.anHep && k.daiHep) && !(l.chiChac && k.saiSo?.muc !== "chac") && !(an.size && khoaCua(k, loai).some((x) => an.has(x.khoa))));
}
