/** Chỉ mục khung bao (STRtree): trả chỉ số các hình có khung bao chạm khung `k`, theo thứ tự gốc. */
import STRtree from "jsts/org/locationtech/jts/index/strtree/STRtree.js";
import Envelope from "jsts/org/locationtech/jts/geom/Envelope.js";
import type { ToaDo } from "../kieu";

export function boChiMuc(vanh: ToaDo[][]): (k: [number, number, number, number]) => number[] {
  const cay = new STRtree();
  let co = 0;
  vanh.forEach((v, i) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, y] of v) (a = Math.min(a, x)), (b = Math.min(b, y)), (c = Math.max(c, x)), (d = Math.max(d, y));
    if (Number.isFinite(a + b + c + d)) co++, cay.insert(new Envelope(a, c, b, d) as never, i as never);
  });
  return ([a, b, c, d]) => {
    if (!co) return [];
    const q = cay.query(new Envelope(a, c, b, d) as never) as unknown as { toArray?: () => number[] } | number[];
    return (Array.isArray(q) ? q : (q.toArray?.() ?? [])).sort((x, y) => x - y);
  };
}
