/**
 * Diện tích theo loại của từng xã, tính từ hình gốc trong gói, trên mặt phẳng chiếu của hệ gói.
 * - Gói mà lô chỉ thuộc một xã theo trường địa danh (rừng): cộng nguyên diện tích lô.
 * - Gói mà lô nằm vắt qua nhiều xã, giữ nguyên hình (quy hoạch, mỏ): chỉ tính phần nằm trong ranh xã.
 * Lô chồng lên nhau thì diện tích cộng hai lần: gói cắt theo ranh có thêm `hop` (hợp các lô, phần chồng tính một lần);
 * gói cộng nguyên lô có thêm `trong` (phần các lô nằm trong ranh xã).
 */
import { hamDoi, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { dungHinh, giaoHinh, hopHinh, lamHopLe, loiHinh, type Hinh } from "../loi/phan-tich/hinh-hoc";
import { dienTichVanh, khungBao, type DoiTuong, type ToaDo } from "../loi/kieu";
import { COT_HINH, HINH_DUONG, type XaPhang } from "../loi/rung/goi-du-lieu";
import { dienTichQuet } from "./dien-tich-quet";
import { mauLo, type LopVeTinh } from "./toan-tinh";

export interface ThongKeXa { ma: string; lop: string; /** khóa phân loại → [số lô, m²] */ loai: Record<string, [number, number]>; soLoi: number;
  /** m² sau khi trừ phần chồng (gói cắt theo ranh) */ hop?: number;
  /** m² nằm trong ranh xã (gói cộng nguyên lô) */ trong?: number;
  /** xã có đối tượng trong gói nhưng toàn điểm, đường */ khongVung: boolean }
/** Gói có lô giữ nguyên hình ở mọi xã chạm tới (phải cắt theo ranh khi tính cho từng xã). */
export const canCatRanh = (quyTacGan: string) => /không cắt theo ranh|giữ nguyên hình/i.test(quyTacGan);

/** Như `dienTichVanh`, đọc thẳng mảng số của gói. */
function dtVanh(x: XaPhang, j: number): number {
  const t = x.toaDo, a = j ? x.ketThuc[j - 1]! : 0, b = x.ketThuc[j]!;
  if (b - a < 6) return 0;
  const x0 = t[a]!, y0 = t[a + 1]!;
  let s = 0;
  for (let q = a; q < b; q += 2) {
    const n = q + 2 === b ? a : q + 2;
    s += (t[q]! - x0) * (t[n + 1]! - y0) - (t[n]! - x0) * (t[q + 1]! - y0);
  }
  return Math.abs(s) / 2;
}
/** Diện tích lô thứ i (vành ngoài trừ lỗ), m² trên mặt phẳng chiếu của gói. Điểm, đường: 0. */
export function dienTichLo(x: XaPhang, i: number): number {
  if (x.cot[COT_HINH]?.[i] === HINH_DUONG) return 0;
  let s = 0;
  // mỗi phần cộng riêng (vành ngoài trừ tổng các lỗ) rồi mới cộng vào lô
  for (let j = x.loDau[i]!, het = x.loDau[i + 1]!; j < het; ) {
    const ngoai = dtVanh(x, j++);
    let lo = 0;
    while (j < het && !x.vanhNgoai[j]) lo += dtVanh(x, j++);
    s += ngoai - lo;
  }
  return s;
}
/** Các phần [vành ngoài, ...lỗ] của lô i. */
export function phanLo(x: XaPhang, i: number): ToaDo[][][] {
  const ra: ToaDo[][][] = [];
  for (let j = x.loDau[i]!; j < x.loDau[i + 1]!; j++) {
    const v: ToaDo[] = [];
    for (let q = j ? x.ketThuc[j - 1]! : 0; q < x.ketThuc[j]!; q += 2) v.push([x.toaDo[q]!, x.toaDo[q + 1]!]);
    if (x.vanhNgoai[j]) ra.push([v]);
    else ra[ra.length - 1]!.push(v);
  }
  return ra;
}

interface RanhTinh { g: Hinh; vanh: ToaDo[][]; o: Set<string> }
const CO_O = 250;
/** Ranh xã trong hệ gói: hình, và các ô lưới mà đường ranh đi qua (để biết lô nào có thể bị ranh cắt). */
export function ranhTrongHe(vung: ToaDo[][][], he: HeToaDo): RanhTinh {
  const f = hamDoi(WGS84, he), phan = vung.map((p) => p.map((r) => r.map(f)));
  const g = hopHinh(phan.map((p, i) => lamHopLe({ id: `${i}`, loai: "vung", toaDo: p[0]!, lo: p.slice(1), thuocTinh: {} })).filter((t): t is Hinh => !!t));
  const o = new Set<string>(), vanh = phan.flat();
  for (const r of vanh)
    for (let i = 0; i < r.length; i++) {
      const a = r[i]!, b = r[(i + 1) % r.length]!, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CO_O / 4)));
      // mỗi bước ngắn hơn ô, đánh dấu cả ô kề nên không sót ô ranh chỉ lướt qua góc
      for (let k = 0; k <= n; k++) {
        const x = Math.floor((a[0] + ((b[0] - a[0]) * k) / n) / CO_O), y = Math.floor((a[1] + ((b[1] - a[1]) * k) / n) / CO_O);
        for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) o.add(`${x + u},${y + v}`);
      }
    }
  return { g, vanh, o };
}
const chamRanh = (r: RanhTinh, k: readonly number[]) => {
  for (let x = Math.floor(k[0]! / CO_O); x <= Math.floor(k[2]! / CO_O); x++) for (let y = Math.floor(k[1]! / CO_O); y <= Math.floor(k[3]! / CO_O); y++) if (r.o.has(`${x},${y}`)) return true;
  return false;
};
const trongRanh = (r: RanhTinh, [x, y]: ToaDo) => {
  let c = false;
  for (const v of r.vanh) for (let i = 0, j = v.length - 1; i < v.length; j = i++) if (v[i]![1] > y !== v[j]![1] > y && x < ((v[j]![0] - v[i]![0]) * (y - v[i]![1])) / (v[j]![1] - v[i]![1]) + v[i]![0]) c = !c;
  return c;
};

const daSua = new Map<string, Hinh | null>();
/**
 * Hình hợp lệ của một phần lô. Hình đã hợp lệ thì dùng ngay, chỉ dựng lại hình có lỗi (việc nặng nhất khi thống kê);
 * lô quy hoạch nằm nguyên hình ở mọi xã nó chạm tới nên giữ lại kết quả đã dựng của các lô vừa gặp.
 */
function hinhDung(d: DoiTuong): Hinh | null {
  const g = dungHinh(d);
  if (!g || !loiHinh(g)) return g;
  const khoa = [d.toaDo, ...(d.lo ?? [])].map((v) => `${v.length}:${v.join(";")}`).join("|"), co = daSua.get(khoa);
  if (co !== undefined) return co;
  const s = lamHopLe(d);
  if (daSua.size >= 300) daSua.clear();
  daSua.set(khoa, s);
  return s;
}

/** `ranh` null: cộng nguyên lô. `cat` false: `loai` cộng nguyên lô, ranh chỉ dùng tính `trong`. */
export function thongKeXa(ma: string, x: XaPhang, lop: LopVeTinh[], ranh: RanhTinh | null, cat = !!ranh): ThongKeXa[] {
  const dt = new Float64Array(x.soLo).fill(NaN);
  let soLoi = 0, khongVung = x.soLo > 0;
  for (let i = 0; khongVung && i < x.soLo; i++) khongVung = !(dienTichLo(x, i) > 0);
  /** gói cộng nguyên lô: phần của lô i nằm trong ranh xã, từng lô một (chỉ lô chạm ranh mới phải cắt) */
  const phanTrong = (i: number) => {
    if (!Number.isNaN(dt[i]!)) return dt[i]!;
    const phan = phanLo(x, i), k = khungBao(phan.flatMap((p) => p[0]!))!;
    return (dt[i] = chamRanh(ranh!, k) ? dienTichQuet(phan, ranh!.vanh).cong : trongRanh(ranh!, phan[0]![0]![0]!) ? dienTichLo(x, i) : 0);
  };
  const trongXa = (i: number) => {
    if (!Number.isNaN(dt[i]!)) return dt[i]!;
    let s = dienTichLo(x, i);
    if (ranh && s > 0) {
      const phan = phanLo(x, i);
      const k = khungBao(phan.flatMap((p) => p[0]!))!;
      if (!chamRanh(ranh, k)) s = trongRanh(ranh, phan[0]![0]![0]!) ? s : 0;
      else {
        s = 0;
        for (const p of phan) {
          if (p[0]!.length < 3) continue;
          const d = { id: "", loai: "vung" as const, toaDo: p[0]!, lo: p.slice(1), thuocTinh: {} };
          const g = hinhDung(d);
          if (g) s += giaoHinh(g, ranh.g)?.getArea() ?? 0;
          else soLoi++, (s += dienTichVanh(p[0]!) - p.slice(1).reduce((a, r) => a + dienTichVanh(r), 0));
        }
      }
    }
    return (dt[i] = s);
  };
  return lop.map((l) => {
    const mau = mauLo(x, l), cot = x.cot[l.truongMau], loai: ThongKeXa["loai"] = {};
    const ds: number[] = [];
    let trong = 0;
    mau.forEach((m, i) => {
      if (m === null) return;
      const s = cat ? trongXa(i) : dienTichLo(x, i);
      if (!(s > 0)) return;
      if (cat) ds.push(i);
      else if (ranh) trong += phanTrong(i);
      const k = String(cot?.[i] ?? ""), khoa = k in l.bang ? k : "\u0000khac", v = (loai[khoa] ??= [0, 0]);
      v[0]++;
      v[1] += s;
    });
    return { ma, lop: l.ma, loai, soLoi, khongVung, ...(!ranh ? {} : cat ? { hop: dienTichQuet(ds.flatMap((i) => phanLo(x, i)), ranh.vanh).hop } : { trong }) };
  });
}
