/** Ô tìm trên bản đồ: phân biệt tọa độ với chữ, tìm đối tượng theo nhãn và mọi cột (gõ không dấu được). */
import type { LopDuLieu } from "./kieu";
import { khongDau } from "./nhap/bang";
import { tenCot } from "./ten-cot";

/** Hai số (cho phép ký hiệu độ, N/E, X=, Y=) → tọa độ; có chữ khác thì không phải. */
export function docToaDo(s: string): [number, number] | null {
  const t = s.replace(/\b(?:vĩ độ|kinh độ)\b|[°;:=]|\b[xyne]\b/gi, " ").trim();
  if (!t || /[^\d\s.,+-]/.test(t)) return null;
  // Có khoảng trắng thì mỗi cụm là một số (dấu phẩy là thập phân); không có thì dấu phẩy ngăn hai số.
  const cum = t.split(/\s+/).map((x) => x.replace(/,$/, "").replace(/^,/, "")).filter(Boolean);
  const ds = (cum.length === 1 ? cum[0]!.split(",") : cum).map((x) => Number(/^[+-]?\d+,\d+$/.test(x) ? x.replace(",", ".") : x));
  return ds.length === 2 && ds.every(Number.isFinite) ? [ds[0]!, ds[1]!] : null;
}

export interface KetQuaTim { lopId: string; dtId: string; ten: string; phu: string }

/** Mọi từ phải có mặt; đối tượng có một ô trùng đúng cả chuỗi tìm xếp trước, nhãn trước cột khác. */
export function timDoiTuong(lop: readonly LopDuLieu[], q: string, toiDa = 40): { ds: KetQuaTim[]; tong: number } {
  const ca = khongDau(q).replace(/\s+/g, " "), tu = ca.split(" ").filter(Boolean);
  const nhom: KetQuaTim[][] = [[], [], []];
  let tong = 0;
  if (!tu.length) return { ds: [], tong };
  for (const l of lop) {
    if (!l.hien || !l.he) continue;
    for (const d of l.doiTuong) {
      const o: [string, string][] = [["@nhan", khongDau(d.nhan ?? "")], ...Object.entries(d.thuocTinh).map(([k, v]): [string, string] => [k, khongDau(String(v))])];
      const trung = o.find((x) => x[1] === ca);
      if (!trung) {
        // chỉ có số thì phải khớp cả cụm số: tìm "12" không ra "2012"
        const khop = tu.every((t) => (/^\d+$/.test(t) ? o.some((x) => new RegExp(`(^|\\D)${t}(\\D|$)`).test(x[1])) : o.some((x) => x[1].includes(t))));
        if (!khop) continue;
      }
      tong++;
      const g = nhom[trung ? (trung[0] === "@nhan" ? 0 : 1) : 2]!;
      if (g.length >= toiDa) continue;
      const cot = trung ?? o.find((x) => tu.some((t) => x[1].includes(t)))!;
      const gt = cot[0] === "@nhan" ? "" : `${tenCot(cot[0])}: ${String(d.thuocTinh[cot[0]]).slice(0, 60)}`;
      g.push({ lopId: l.id, dtId: d.id, ten: (d.nhan || gt || "Đối tượng").slice(0, 80), phu: [l.ten, d.nhan ? gt : ""].filter(Boolean).join(" · ") });
    }
  }
  return { ds: nhom.flat().slice(0, toiDa), tong };
}
