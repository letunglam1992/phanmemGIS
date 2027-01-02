/** Bảng thuộc tính của lớp: cột, lọc, sắp xếp, thống kê theo trường, tô màu theo trường. Hàm thuần — không sửa dữ liệu vào. */
import { chuoiProj, hamDoi, laHeDiaLy, type HeToaDo } from "./he-toa-do";
import { chieuDai, dienTichDoiTuong, doiToaDo, vanhCua, type DoiTuong, type KieuHienThi } from "./kieu";

export interface DongBang {
  d: DoiTuong;
  i: number;
  /** m² / m trên mặt phẳng chiếu; null = không áp dụng hoặc chưa có hệ phẳng để tính. */
  dienTich: number | null;
  dai: number | null;
}

/** Hệ phẳng dùng để đo: hệ của lớp nếu phẳng, không thì hệ làm việc của dự án; null = không có. Lớp chưa khai hệ không đo. */
export function heDo(heLop: HeToaDo | null, heDuAn: HeToaDo | null): HeToaDo | null {
  if (heLop && !laHeDiaLy(heLop)) return heLop;
  return heLop && heDuAn && !laHeDiaLy(heDuAn) ? heDuAn : null;
}

/** Lớp và Hệ làm việc cùng là hệ phẳng nhưng khác nhau: diện tích đo trên hai hệ lệch nhau chút ít do hệ số chiếu. */
export const khacHeLamViec = (heLop: HeToaDo | null, he: HeToaDo | null): boolean => !!heLop && !!he && !laHeDiaLy(heLop) && !laHeDiaLy(he) && chuoiProj(heLop) !== chuoiProj(he);
/** Câu giải thích khi phép tính chạy trên hệ khác hệ của lớp; rỗng nếu không có lớp nào khác. */
export function chuKhacHe(ds: { ten: string; he: HeToaDo | null }[], he: HeToaDo | null): string {
  const k = ds.filter((l) => khacHeLamViec(l.he, he)).map((l) => `"${l.ten}"`);
  return k.length ? ` Lớp ${k.slice(0, 3).join(", ")}${k.length > 3 ? ` và ${k.length - 3} lớp khác` : ""} dùng hệ khác, nên diện tích ở đây lệch chút ít so với diện tích ghi ở thuộc tính và sơ đồ khu đất (tính trên hệ của lớp).` : "";
}

/** Diện tích, chiều dài/chu vi của một đối tượng, đo trong hệ `do` (đổi hệ trên bản sao). */
export function doDoiTuong(d: DoiTuong, heLop: HeToaDo | null, he: HeToaDo | null): { dienTich: number | null; dai: number | null } {
  if (!he || !heLop || d.loai === "diem" || d.loai === "chu") return { dienTich: null, dai: null };
  const f = he === heLop ? null : hamDoi(heLop, he);
  const m = f ? doiToaDo(d, f) : d;
  if (d.loai === "duong") return { dienTich: null, dai: chieuDai(m.toaDo) };
  return { dienTich: dienTichDoiTuong(m), dai: vanhCua(m).reduce((s, v) => s + chieuDai(v, true), 0) };
}

/** Diện tích, chu vi chỉ tính khi có chỗ hỏi tới, và chỉ tính một lần. */
class Dong implements DongBang {
  private do: { dienTich: number | null; dai: number | null } | null = null;
  constructor(readonly d: DoiTuong, readonly i: number, private heLop: HeToaDo | null, private he: HeToaDo | null) {}
  get dienTich() { return (this.do ??= doDoiTuong(this.d, this.heLop, this.he)).dienTich; }
  get dai() { return (this.do ??= doDoiTuong(this.d, this.heLop, this.he)).dai; }
}

export function lapBang(ds: DoiTuong[], heLop: HeToaDo | null, heDuAn: HeToaDo | null): { dong: DongBang[]; cot: string[] } {
  const cot = new Set<string>(), he = heDo(heLop, heDuAn);
  const dong = ds.map((d, i) => {
    for (const k in d.thuocTinh) cot.add(k);
    return new Dong(d, i, heLop, he);
  });
  return { dong, cot: [...cot] };
}

/** Cột tính sẵn, không nằm trong thuộc tính gốc. */
export const COT_TINH = { "@nhan": "Nhãn", "@dien-tich": "Diện tích (m²)", "@dai": "Chu vi / dài (m)" } as const;
export const giaTri = (r: DongBang, cot: string): string | number =>
  cot === "@nhan" ? (r.d.nhan ?? "") : cot === "@dien-tich" ? (r.dienTich ?? "") : cot === "@dai" ? (r.dai ?? "") : (r.d.thuocTinh[cot] ?? "");

export type PhepLoc = "=" | "!=" | "chua" | ">" | ">=" | "<" | "<=" | "trong" | "co";
export const TEN_PHEP: Record<PhepLoc, string> = { "=": "bằng", "!=": "khác", chua: "chứa", ">": ">", ">=": "≥", "<": "<", "<=": "≤", trong: "để trống", co: "có giá trị" };
export interface DieuKien {
  cot: string;
  phep: PhepLoc;
  gt: string;
}

/** Số viết kiểu Việt Nam ("1.234,5") hoặc quốc tế ("1234.5"); null = không phải số. "1.234" là 1,234 (dấu chấm thập phân) như giá trị trong tệp. */
export function sangSo(v: string | number): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = v.trim().replace(/\s/g, "");
  if (!s) return null;
  // từ hai nhóm nghìn trở lên thì chắc chắn là dấu phân nhóm: 1.234.567 hoặc 1,234,567
  if (/^[+-]?\d{1,3}([.,])\d{3}(\1\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");
  if (s.includes(",")) s = s.includes(".") && s.lastIndexOf(".") > s.lastIndexOf(",") ? s.replace(/,/g, "") : s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const thuong = (v: string | number) => String(v).normalize("NFC").toLocaleLowerCase("vi");

export function loc(dong: DongBang[], cot: string[], tim: string, dk: DieuKien | null): DongBang[] {
  const t = thuong(tim.trim());
  const g = dk ? thuong(dk.gt.trim()) : "", gs = dk ? sangSo(dk.gt) : null;
  return dong.filter((r) => {
    if (t && !thuong(r.d.nhan ?? "").includes(t) && !cot.some((c) => thuong(r.d.thuocTinh[c] ?? "").includes(t))) return false;
    if (!dk) return true;
    const v = giaTri(r, dk.cot), trong = String(v).trim() === "";
    if (dk.phep === "trong") return trong;
    if (dk.phep === "co") return !trong;
    if (dk.phep === "chua") return thuong(v).includes(g);
    const vs = sangSo(v);
    if (dk.phep === "=" || dk.phep === "!=") {
      // Chỉ so theo số khi cột là số; mã dạng chữ ("007") so nguyên văn.
      const bang = typeof v === "number" && gs !== null ? v === gs : thuong(v).trim() === g;
      return dk.phep === "=" ? bang : !bang;
    }
    if (vs === null || gs === null) return false;
    return dk.phep === ">" ? vs > gs : dk.phep === ">=" ? vs >= gs : dk.phep === "<" ? vs < gs : vs <= gs;
  });
}

export function sapXep(dong: DongBang[], cot: string, giam: boolean): DongBang[] {
  const k = new Intl.Collator("vi", { numeric: true });
  return [...dong].sort((a, b) => {
    const [x, y] = [giaTri(a, cot), giaTri(b, cot)];
    // ô trống luôn xuống cuối
    if (x === "" || y === "") return x === y ? a.i - b.i : x === "" ? 1 : -1;
    const c = typeof x === "number" && typeof y === "number" ? x - y : k.compare(String(x), String(y));
    return (giam ? -c : c) || a.i - b.i;
  });
}

export interface NhomThongKe {
  gt: string;
  so: number;
  dienTich: number;
  dai: number;
  /** Tổng của cột số được chọn; `thieu` = số ô không phải số (không cộng). */
  tong: number;
  thieu: number;
}
export function thongKe(dong: DongBang[], cot: string, cotTong: string | null): NhomThongKe[] {
  const m = new Map<string, NhomThongKe>();
  for (const r of dong) {
    const gt = String(giaTri(r, cot));
    let n = m.get(gt);
    if (!n) m.set(gt, (n = { gt, so: 0, dienTich: 0, dai: 0, tong: 0, thieu: 0 }));
    n.so++;
    n.dienTich += r.dienTich ?? 0;
    n.dai += r.dai ?? 0;
    if (cotTong) {
      const v = sangSo(giaTri(r, cotTong));
      if (v === null) n.thieu++;
      else n.tong += v;
    }
  }
  return [...m.values()].sort((a, b) => b.dienTich - a.dienTich || b.so - a.so);
}

const MAU_NHOM = ["#1e88e5", "#fb8c00", "#43a047", "#e53935", "#8e24aa", "#fdd835", "#00acc1", "#d81b60", "#6d4c41", "#7cb342", "#3949ab", "#f4511e"];
/** Bảng màu theo trường: tối đa 12 giá trị (nhiều diện tích/số lượng nhất), còn lại màu xám. */
export function mauTheoTruong(dong: DongBang[], cot: string): { mauTheo: NonNullable<KieuHienThi["mauTheo"]>; soGiaTri: number } {
  const n = thongKe(dong, cot, null);
  return { mauTheo: { truong: cot, bang: Object.fromEntries(n.slice(0, MAU_NHOM.length).map((x, i) => [x.gt, MAU_NHOM[i]!])), khac: "#9e9e9e" }, soGiaTri: n.length };
}
