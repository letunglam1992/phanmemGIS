/**
 * Sửa đỉnh trên bản đồ, giữ ranh chung: đỉnh trùng nhau của các thửa trong lớp đi cùng nhau; thửa bên có cạnh thẳng đi qua điểm sửa
 * được chèn đỉnh để hai bên vẫn khít. Hàm thuần: trả danh sách mới, đối tượng không đổi giữ nguyên tham chiếu. Tọa độ các đỉnh khác
 * không bị đụng tới (không đi vòng qua phép chiếu).
 */
import { doiVanh, vanhCua, type DoiTuong, type ToaDo } from "./kieu";

export interface KetQuaSuaDinh {
  doiTuong: DoiTuong[];
  /** id các đối tượng đã đổi */
  doi: string[];
  /** lý do không làm được (danh sách giữ nguyên) */
  loi?: string;
}
export interface TuyChonSuaDinh {
  /** hai đỉnh cách nhau không quá mức này là một (đơn vị tọa độ của lớp) */
  saiSo: number;
  /** null = mọi đối tượng trong lớp (giữ ranh chung); id = chỉ đối tượng đó */
  chi: string | null;
}

const cach = (a: ToaDo, b: ToaDo) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Vị trí 0–1 của p trên đoạn a→b nếu p nằm sát đoạn (≤ e) và không trùng hai đầu; không thì null. */
function trenDoan(p: ToaDo, a: ToaDo, b: ToaDo, e: number): number | null {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  if (!l2) return null;
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
  if (t <= 0 || t >= 1 || cach(p, a) <= e || cach(p, b) <= e) return null;
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]) <= e ? t : null;
}

function apDung(ds: DoiTuong[], tc: TuyChonSuaDinh, f: (v: ToaDo[], kin: boolean, toiThieu: number) => ToaDo[]): KetQuaSuaDinh {
  const doi: string[] = [];
  const doiTuong = ds.map((d) => {
    if (d.loai === "chu" || (tc.chi !== null && d.id !== tc.chi)) return d;
    let co = false;
    const m = doiVanh(d, (v) => {
      const r = f(v, d.loai === "vung", { vung: 3, duong: 2, diem: 1, chu: 1 }[d.loai]);
      if (r !== v) co = true;
      return r;
    });
    if (!co) return d;
    doi.push(d.id);
    return m;
  });
  return { doiTuong, doi };
}

/** Bỏ đỉnh trùng đỉnh liền trước (vùng: cả đỉnh cuối trùng đỉnh đầu). Không có gì để bỏ thì trả đúng mảng cũ. */
export function boDinhTrung(v: ToaDo[], saiSo: number, kin: boolean): ToaDo[] {
  const r = v.filter((p, i) => !i || cach(p, v[i - 1]!) > saiSo);
  while (kin && r.length > 1 && cach(r[0]!, r[r.length - 1]!) <= saiSo) r.pop();
  return r.length === v.length ? v : r;
}

/** Dời đỉnh tại `goc` tới `moi` ở mọi thửa dùng chung đỉnh đó. */
export function doiDinh(ds: DoiTuong[], goc: ToaDo, moi: ToaDo, tc: TuyChonSuaDinh): KetQuaSuaDinh {
  let hong = false;
  const kq = apDung(ds, tc, (v, kin, toiThieu) => {
    let r: ToaDo[] | null = null;
    v.forEach((p, i) => {
      if (cach(p, goc) <= tc.saiSo) (r ??= [...v])[i] = [moi[0], moi[1]];
    });
    if (r) {
      // dời trùng vào đỉnh kề: hai đỉnh nhập làm một
      const g = boDinhTrung(r, tc.saiSo, kin);
      if (g.length < toiThieu) hong = true;
      return g;
    }
    // cạnh thẳng của thửa bên đi qua đỉnh được dời (thửa bên không có đỉnh ở đó): chèn đỉnh để ranh chung không bị hở
    return chenVao(v, kin, [goc], tc.saiSo, () => [[moi[0], moi[1]]]);
  });
  return hong ? { doiTuong: ds, doi: [], loi: "Không dời được: có vành sẽ còn dưới số đỉnh tối thiểu (vùng 3, đường 2)." } : kq;
}

/** Chèn các điểm nằm trên cạnh; `doi` đổi điểm tìm được thành các đỉnh sẽ chèn. */
function chenVao(v: ToaDo[], kin: boolean, diem: ToaDo[], e: number, doi: (p: ToaDo) => ToaDo[]): ToaDo[] {
  if (v.length < 2) return v;
  const n = v.length, ra: ToaDo[] = [];
  let co = false;
  for (let i = 0; i < n; i++) {
    ra.push(v[i]!);
    if (i === n - 1 && !kin) break;
    const b = v[(i + 1) % n]!;
    const tim = diem.map((p) => ({ p, t: trenDoan(p, v[i]!, b, e) })).filter((x): x is { p: ToaDo; t: number } => x.t !== null).sort((x, y) => x.t - y.t);
    for (const x of tim) (co = true), ra.push(...doi(x.p));
  }
  return co ? ra : v;
}

/** Chèn các điểm vào mọi cạnh đi qua chúng (không đổi hình) — dùng sau khi tách thửa để thửa bên có cùng đỉnh. */
export const chenDinhTrenCanh = (ds: DoiTuong[], diem: ToaDo[], tc: TuyChonSuaDinh): KetQuaSuaDinh => apDung(ds, tc, (v, kin) => chenVao(v, kin, diem, tc.saiSo, (p) => [[p[0], p[1]]]));

/** Thêm đỉnh `moi` vào cạnh a–b ở mọi thửa có cạnh chứa đoạn a–b. */
export function themDinh(ds: DoiTuong[], a: ToaDo, b: ToaDo, moi: ToaDo, tc: TuyChonSuaDinh): KetQuaSuaDinh {
  const e = tc.saiSo;
  return apDung(ds, tc, (v, kin) => {
    if (v.length < 2) return v;
    const ra: ToaDo[] = [], n = v.length;
    let co = false;
    for (let i = 0; i < n; i++) {
      const p = v[i]!;
      ra.push(p);
      if (i === n - 1 && !kin) break;
      const q = v[(i + 1) % n]!;
      const o = (x: ToaDo): number | null => (cach(x, p) <= e ? 0 : cach(x, q) <= e ? 1 : trenDoan(x, p, q, e));
      const [ta, tb] = [o(a), o(b)];
      if (ta === null || tb === null || ta === tb) continue;
      co = true;
      const giua: ToaDo[] = [];
      const [d, c, td, tc2] = ta < tb ? [a, b, ta, tb] : [b, a, tb, ta];
      if (td > 0) giua.push([d[0], d[1]]);
      giua.push([moi[0], moi[1]]);
      if (tc2 < 1) giua.push([c[0], c[1]]);
      ra.push(...giua);
    }
    return co ? ra : v;
  });
}

/**
 * Thêm đỉnh sau đỉnh thứ `dinh` của vành `vanh` (bảng tọa độ). Giữa hai đỉnh: chèn vào cạnh, thửa bên chung cạnh cũng nhận đỉnh nếu `tc.chi` = null.
 * Sau đỉnh cuối của đường: nối dài đường đó.
 */
export function themDinhSau(ds: DoiTuong[], id: string, vanh: number, dinh: number, moi: ToaDo, tc: TuyChonSuaDinh): KetQuaSuaDinh {
  const d = ds.find((x) => x.id === id), v = d && vanhCua(d)[vanh], a = v?.[dinh];
  if (!d || !v || !a || (d.loai !== "vung" && d.loai !== "duong")) return { doiTuong: ds, doi: [], loi: "Chỉ thêm đỉnh được cho đường và vùng." };
  const b = v[dinh + 1] ?? (d.loai === "vung" ? v[0] : undefined);
  if (cach(a, moi) <= tc.saiSo || (b && cach(b, moi) <= tc.saiSo)) return { doiTuong: ds, doi: [], loi: "Đỉnh mới trùng đỉnh kề bên: không thêm." };
  if (b && cach(a, b) > tc.saiSo) return themDinh(ds, a, b, moi, tc);
  const m = doiVanh(d, (r, k) => (k === vanh ? [...r.slice(0, dinh + 1), [moi[0], moi[1]] as ToaDo, ...r.slice(dinh + 1)] : r));
  return { doiTuong: ds.map((x) => (x === d ? m : x)), doi: [id] };
}

/** Xóa đỉnh tại `goc` ở mọi thửa dùng chung; từ chối khi có vành còn dưới 3 đỉnh (đường: 2). */
export function xoaDinh(ds: DoiTuong[], goc: ToaDo, tc: TuyChonSuaDinh): KetQuaSuaDinh {
  let hong = false;
  const kq = apDung(ds, tc, (v, _kin, toiThieu) => {
    if (toiThieu === 1) return v; // đối tượng điểm nằm đúng đỉnh (mốc): giữ lại
    const r = v.filter((p) => cach(p, goc) > tc.saiSo);
    if (r.length === v.length) return v;
    if (r.length < toiThieu) hong = true;
    return r;
  });
  if (!hong && !kq.doi.length && ds.some((d) => d.loai === "diem" && (tc.chi === null || d.id === tc.chi) && cach(d.toaDo[0]!, goc) <= tc.saiSo)) return { doiTuong: ds, doi: [], loi: "Đây là đối tượng điểm, không phải đỉnh. Muốn bỏ thì xóa đối tượng." };
  return hong ? { doiTuong: ds, doi: [], loi: "Không xóa được: có vành sẽ còn dưới số đỉnh tối thiểu (vùng 3, đường 2). Muốn bỏ hẳn thì xóa đối tượng." } : kq;
}
