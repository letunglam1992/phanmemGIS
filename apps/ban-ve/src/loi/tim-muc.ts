/** Lọc danh sách chọn theo vài ký tự gõ vào, có dấu hay không dấu đều được. */
import { khongDau } from "./nhap/bang";

export interface MucChon { chu: string; nhom?: string; tat?: boolean }
const LOAI_XA = /^(xa|phuong|thi tran|tinh|lop|cot) /;
const tach = (s: string) => s.split(/[^a-z0-9]+/).filter(Boolean);
/** Điểm khớp càng nhỏ càng đứng trước: đầu tên (bỏ "Xã", "Phường") → các từ lần lượt bắt đầu bằng chữ gõ → chữ đầu mỗi từ ("ls" = Lóng Sập) → chứa. */
function diem(chu: string, q: string, tu: string[]): number {
  const s = khongDau(chu), ten = s.replace(LOAI_XA, ""), w = tach(ten);
  if (ten.startsWith(q) || s.startsWith(q)) return 0;
  let i = 0;
  for (const x of w) if (i < tu.length && x.startsWith(tu[i]!)) i++;
  if (i === tu.length) return w[0]?.startsWith(tu[0]!) ? 1 : 2;
  if (tu.length === 1 && q.length > 1 && w.map((x) => x[0]).join("").startsWith(q)) return 3;
  return tu.every((t) => s.includes(t)) ? 4 : 9;
}
export function timMuc<T extends MucChon>(ds: T[], chu: string): T[] {
  const q = khongDau(chu), tu = tach(q);
  if (!q) return ds;
  if (!tu.length) return ds.filter((m) => khongDau(m.chu).includes(q));
  // người gõ có dấu: mục trùng cả dấu đứng trước mục chỉ trùng khi bỏ dấu
  const g = chu.trim().normalize("NFC").toLowerCase(), coDau = g.normalize("NFD") !== g || g.includes("đ");
  return ds.map((m, i) => ({ m, i, d: diem(m.chu, q, tu), lech: coDau && !m.chu.normalize("NFC").toLowerCase().includes(g) ? 1 : 0 })).filter((x) => x.d < 9)
    .sort((a, b) => a.lech - b.lech || a.d - b.d || a.i - b.i).map((x) => x.m);
}
