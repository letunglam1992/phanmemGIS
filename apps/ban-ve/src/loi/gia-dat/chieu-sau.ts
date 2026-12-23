/** Chia diện tích thửa theo chiều sâu tính vuông góc từ mặt tiền (đường thẳng qua hai mốc). */
import { dienTichVanh, type PhanVung, type ToaDo } from "../kieu";

/** Diện tích phần vành có khoảng cách ≤ t (cắt nửa mặt phẳng; vành lõm vẫn đúng diện tích vì phần nối trùng nhau triệt tiêu). */
function dtTrong(v: ToaDo[], d: (p: ToaDo) => number, t: number): number {
  const ra: ToaDo[] = [];
  for (let i = 0; i < v.length; i++) {
    const a = v[i]!, b = v[(i + 1) % v.length]!, da = d(a) - t, db = d(b) - t;
    if (da <= 0) ra.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const k = da / (da - db); ra.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  }
  return ra.length > 2 ? dienTichVanh(ra) : 0;
}
/** Diện tích có dấu: dương khi vành đi ngược chiều kim đồng hồ. */
const dtDau = (v: ToaDo[]) => v.reduce((s, p, i) => { const q = v[(i + 1) % v.length]!, o = v[0]!; return s + (p[0] - o[0]) * (q[1] - o[1]) - (q[0] - o[0]) * (p[1] - o[1]); }, 0);
/** `moc`: chiều sâu các ranh lớp (m), tăng dần. Trả về diện tích từng lớp (làm tròn `le` số lẻ, tổng đúng bằng diện tích thửa đã làm tròn) và chiều sâu lớn nhất. */
export function chiaTheoChieuSau(phan: PhanVung[], a: ToaDo, b: ToaDo, moc: readonly number[], le = 1): { lop: number[]; sauNhat: number } {
  const dai = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(dai > 0)) throw new Error("Chọn hai mốc khác nhau làm mặt tiền.");
  const kc = (p: ToaDo) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / dai;
  const tong = (d: (p: ToaDo) => number, t: number) => phan.reduce((s, p) => s + dtTrong(p.toaDo, d, t) - (p.lo ?? []).reduce((x, l) => x + dtTrong(l, d, t), 0), 0);
  // Mặt tiền là một cạnh thửa: phía trong lấy theo chiều vành. Mặt tiền nhiều cạnh: phía có nhiều diện tích hơn. Phần nhô ra trước mặt tiền tính vào lớp 1.
  const het = tong(kc, Infinity), trung = (p: ToaDo, q: ToaDo) => p[0] === q[0] && p[1] === q[1];
  const canh = phan.map((p) => p.toaDo.reduce((k, q, i) => { const s = p.toaDo[(i + 1) % p.toaDo.length]!; return trung(q, a) && trung(s, b) ? 1 : trung(q, b) && trung(s, a) ? -1 : k; }, 0) * Math.sign(dtDau(p.toaDo))).find((x) => x);
  const dau = canh ?? (tong(kc, 0) > het / 2 ? -1 : 1), d = (p: ToaDo) => dau * kc(p), r = (v: number) => Number(v.toFixed(le));
  const sauNhat = Math.max(...phan.flatMap((p) => p.toaDo.map(d))), dung = moc.filter((m) => m < sauNhat - 0.005);
  const cong = [...dung.map((m) => r(tong(d, m))), r(het)];
  return { lop: cong.map((c, i) => r(c - (cong[i - 1] ?? 0))), sauNhat };
}
