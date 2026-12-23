/**
 * Diện tích theo loại của từng xã, tính từ hình gốc trong gói, trên mặt phẳng chiếu của hệ gói.
 * - Gói mà lô chỉ thuộc một xã theo trường địa danh (rừng): cộng nguyên diện tích lô.
 * - Gói mà lô nằm vắt qua nhiều xã, giữ nguyên hình (quy hoạch, mỏ): chỉ tính phần nằm trong ranh xã.
 * Lô chồng lên nhau thì diện tích cộng hai lần: có cột đối chiếu với diện tích xã để thấy.
 */
import { hamDoi, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { dungHinh, giaoHinh, hopHinh, lamHopLe, type Hinh } from "../loi/phan-tich/hinh-hoc";
import { dienTichVanh, khungBao, type ToaDo } from "../loi/kieu";
import { COT_HINH, HINH_DUONG, type XaPhang } from "../loi/rung/goi-du-lieu";
import { mauLo, type LopVeTinh } from "./toan-tinh";

export interface ThongKeXa { ma: string; lop: string; /** khóa phân loại → [số lô, m²] */ loai: Record<string, [number, number]>; soLoi: number }
/** Gói có lô giữ nguyên hình ở mọi xã chạm tới (phải cắt theo ranh khi tính cho từng xã). */
export const canCatRanh = (quyTacGan: string) => /không cắt theo ranh|giữ nguyên hình/i.test(quyTacGan);

/** Diện tích lô thứ i (vành ngoài trừ lỗ), m² trên mặt phẳng chiếu của gói. Điểm, đường: 0. */
export function dienTichLo(x: XaPhang, i: number): number {
  if (x.cot[COT_HINH]?.[i] === HINH_DUONG) return 0;
  let s = 0;
  for (const p of phanLo(x, i)) s += dienTichVanh(p[0]!) - p.slice(1).reduce((a, r) => a + dienTichVanh(r), 0);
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

/** `ranh` null: cộng nguyên lô. */
export function thongKeXa(ma: string, x: XaPhang, lop: LopVeTinh[], ranh: RanhTinh | null): ThongKeXa[] {
  const dt = new Float64Array(x.soLo).fill(NaN);
  let soLoi = 0;
  const cua = (i: number) => {
    if (!Number.isNaN(dt[i]!)) return dt[i]!;
    const phan = phanLo(x, i);
    let s = dienTichLo(x, i);
    if (ranh && s > 0) {
      const k = khungBao(phan.flatMap((p) => p[0]!))!;
      if (!chamRanh(ranh, k)) s = trongRanh(ranh, phan[0]![0]![0]!) ? s : 0;
      else {
        s = 0;
        for (const p of phan) {
          if (p[0]!.length < 3) continue;
          const d = { id: "", loai: "vung" as const, toaDo: p[0]!, lo: p.slice(1), thuocTinh: {} };
          const g = dungHinh(d) && lamHopLe(d);
          if (g) s += giaoHinh(g, ranh.g)?.getArea() ?? 0;
          else soLoi++, (s += dienTichVanh(p[0]!) - p.slice(1).reduce((a, r) => a + dienTichVanh(r), 0));
        }
      }
    }
    return (dt[i] = s);
  };
  return lop.map((l) => {
    const mau = mauLo(x, l), cot = x.cot[l.truongMau], loai: ThongKeXa["loai"] = {};
    mau.forEach((m, i) => {
      if (m === null) return;
      const s = cua(i);
      if (!(s > 0)) return;
      const k = String(cot?.[i] ?? ""), khoa = k in l.bang ? k : "\u0000khac", v = (loai[khoa] ??= [0, 0]);
      v[0]++;
      v[1] += s;
    });
    return { ma, lop: l.ma, loai, soLoi };
  });
}
