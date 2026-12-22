/** Thêm, tính, đổi tên, xóa cột và nối dữ liệu Excel vào lớp. Hàm thuần: trả về đối tượng mới, không sửa dữ liệu vào. */
import type { DoiTuong, LopDuLieu } from "./kieu";
import type { O } from "./nhap/bang";
import { giaTri, sangSo, type DongBang } from "./bang-thuoc-tinh";

export type GiaTri = string | number;
export type PhepTinh = "+" | "-" | "*" | "/";
export type NguonCot =
  | { kieu: "gia-tri"; gt: string }
  | { kieu: "stt"; tu: number }
  | { kieu: "dt-m2"; le: number }
  | { kieu: "dt-ha"; le: number }
  | { kieu: "dai"; le: number }
  /** Tên xã đã tính sẵn theo mã đối tượng (cần ranh 75 xã). */
  | { kieu: "xa"; xa: ReadonlyMap<string, string> }
  /** a, b: tên cột hoặc một số viết thẳng. */
  | { kieu: "phep"; a: string; phep: PhepTinh; b: string; le: number }
  /** Mẫu chữ có tên cột trong ngoặc nhọn, vd. "{TOBANDO}/{THUAD}". */
  | { kieu: "ghep"; mau: string };

const tron = (v: number, le: number) => {
  // Làm tròn theo chữ số thập phân viết ra, không nhân rồi chia (1,005 × 100 = 100,49999…).
  const s = Number(`${Math.round(Number(`${Math.abs(v)}e${le}`))}e-${le}`);
  return Number.isFinite(s) ? Math.sign(v) * s : Number(v.toFixed(le));
};
export const hienSo = (v: GiaTri) => (typeof v === "number" ? v.toLocaleString("vi-VN", { maximumFractionDigits: 6, useGrouping: false }) : v);

/** Các tên cột được nhắc trong mẫu ghép mà bảng không có. */
export function cotLaTrongMau(mau: string, cot: readonly string[]): string[] {
  return [...new Set([...mau.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]!))].filter((c) => !cot.includes(c));
}

/** Giá trị của một dòng; null = không tính được (ô trống, không phải số, chia cho 0, chưa đo được diện tích). */
export function tinhO(r: DongBang, thu: number, n: NguonCot, cot: ReadonlySet<string>): GiaTri | null {
  switch (n.kieu) {
    case "gia-tri": return n.gt;
    case "stt": return n.tu + thu;
    case "dt-m2": return r.dienTich === null ? null : tron(r.dienTich, n.le);
    case "dt-ha": return r.dienTich === null ? null : tron(r.dienTich / 10000, n.le);
    case "dai": return r.dai === null ? null : tron(r.dai, n.le);
    case "xa": return n.xa.get(r.d.id) || null;
    case "ghep": {
      const s = n.mau.replace(/\{([^{}]+)\}/g, (_, c: string) => String(hienSo(giaTri(r, c))));
      return s.trim() ? s : null;
    }
    case "phep": {
      const so = (x: string) => (cot.has(x) || x === "@dien-tich" || x === "@dai" ? sangSo(giaTri(r, x)) : sangSo(x));
      const a = so(n.a), b = so(n.b);
      if (a === null || b === null || (n.phep === "/" && b === 0)) return null;
      const v = n.phep === "+" ? a + b : n.phep === "-" ? a - b : n.phep === "*" ? a * b : a / b;
      return Number.isFinite(v) ? tron(v, n.le) : null;
    }
  }
}

/** Ghi vào cột `dich` ("@nhan" = nhãn trên bản đồ) của các dòng đưa vào. Ô không tính được để nguyên và được đếm. */
export function ghiCot(ds: readonly DoiTuong[], dong: readonly DongBang[], dich: string, n: NguonCot, cot: readonly string[]): { ds: DoiTuong[]; ghi: number; khong: number } {
  const co = new Set(cot), moi = new Map<string, GiaTri>();
  let khong = 0;
  dong.forEach((r, i) => {
    const v = tinhO(r, i, n, co);
    if (v === null) khong++;
    else moi.set(r.d.id, v);
  });
  const ra = ds.map((d) => {
    const v = moi.get(d.id);
    if (v === undefined) return d;
    return dich === "@nhan" ? { ...d, nhan: String(hienSo(v)) || undefined } : { ...d, thuocTinh: { ...d.thuocTinh, [dich]: v } };
  });
  return { ds: ra, ghi: moi.size, khong };
}

export function xoaCot(l: LopDuLieu, cot: string): LopDuLieu {
  return {
    ...l,
    kieu: l.kieu.mauTheo?.truong === cot ? { ...l.kieu, mauTheo: undefined } : l.kieu,
    doiTuong: l.doiTuong.map((d) => {
      if (!Object.hasOwn(d.thuocTinh, cot)) return d;
      const { [cot]: _, ...con } = d.thuocTinh;
      return { ...d, thuocTinh: con };
    }),
  };
}

/** Đổi tên cột, giữ thứ tự cột. */
export function doiTenCot(l: LopDuLieu, cu: string, moi: string): LopDuLieu {
  return {
    ...l,
    kieu: l.kieu.mauTheo?.truong === cu ? { ...l.kieu, mauTheo: { ...l.kieu.mauTheo, truong: moi } } : l.kieu,
    doiTuong: l.doiTuong.map((d) => (Object.hasOwn(d.thuocTinh, cu) ? { ...d, thuocTinh: Object.fromEntries(Object.entries(d.thuocTinh).map(([k, v]) => [k === cu ? moi : k, v])) } : d)),
  };
}

/* ------------------------------------------------------------------ nối Excel */
export interface CachNoi {
  /** Dòng tiêu đề, đếm từ 0. */
  dongTieuDe: number;
  /** Cặp cột khóa: tên cột của lớp ↔ số thứ tự cột Excel (từ 0). Nhiều cặp = khóa ghép (tờ + thửa). */
  khoa: { lop: string; ex: number }[];
  lay: number[];
}
export interface KetQuaNoi {
  ds: DoiTuong[];
  khop: number;
  /** Đối tượng của lớp không có dòng Excel tương ứng. */
  thieu: number;
  /** Đối tượng trống khóa. */
  trongKhoa: number;
  /** Khóa có từ hai dòng Excel trở lên: không nối, để người dùng xử lý. */
  trung: string[];
  /** Dòng Excel không khớp đối tượng nào. */
  du: string[];
  cotMoi: string[];
}
/** Khóa so khớp: bỏ khoảng trắng thừa, không phân biệt hoa thường; "012" khác "12". */
const chuanKhoa = (v: O | undefined): string => (v === null || v === undefined ? "" : String(v).normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi"));

export const tieuDeExcel = (bang: O[][], dong: number): string[] => {
  const n = bang.reduce((m, h) => Math.max(m, h?.length ?? 0), 0);
  return Array.from({ length: n }, (_, i) => String(bang[dong]?.[i] ?? "").trim().replace(/\s+/g, " ") || `Cột ${i + 1}`);
};

export function noiExcel(ds: readonly DoiTuong[], cotLop: readonly string[], bang: O[][], c: CachNoi): KetQuaNoi {
  const tieuDe = tieuDeExcel(bang, c.dongTieuDe);
  const theo = new Map<string, O[]>(), trung = new Map<string, string>(), dung = new Set<string>(), hien = new Map<string, string>();
  for (const h of bang.slice(c.dongTieuDe + 1)) {
    if (!h) continue;
    const p = c.khoa.map((k) => chuanKhoa(h[k.ex]));
    if (p.some((x) => !x)) continue;
    const k = JSON.stringify(p), t = c.khoa.map((x) => String(h[x.ex]).trim()).join(" / ");
    if (theo.has(k)) trung.set(k, t);
    else (theo.set(k, h), hien.set(k, t));
  }
  // Tên cột trùng cột đang có (hoặc trùng nhau) thì thêm đuôi: không ghi đè dữ liệu của lớp.
  const da = new Set(cotLop);
  const cotMoi = c.lay.map((i) => {
    let t = tieuDe[i] ?? `Cột ${i + 1}`;
    if (da.has(t)) t = `${t} (Excel)`;
    for (let n = 2, g = t; da.has(t); n++) t = `${g} ${n}`;
    da.add(t);
    return t;
  });
  let khop = 0, thieu = 0, trongKhoa = 0;
  const ra = ds.map((d) => {
    const p = c.khoa.map((k) => chuanKhoa(k.lop === "@nhan" ? d.nhan : d.thuocTinh[k.lop]));
    if (p.some((x) => !x)) return trongKhoa++, d;
    const k = JSON.stringify(p), h = theo.get(k);
    if (!h) return thieu++, d;
    dung.add(k);
    if (trung.has(k)) return d;
    khop++;
    return { ...d, thuocTinh: { ...d.thuocTinh, ...Object.fromEntries(c.lay.map((i, j) => [cotMoi[j]!, h[i] ?? ""])) } };
  });
  return { ds: ra, khop, thieu, trongKhoa, trung: [...trung.values()], du: [...theo.keys()].filter((k) => !dung.has(k)).map((k) => hien.get(k)!), cotMoi };
}
