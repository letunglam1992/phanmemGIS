/** Đối chiếu vùng biến động với bản đồ khác: mỗi vùng chạm loại nào, bao nhiêu; xếp thứ tự theo loại người dùng chú ý. */
import type { KetQuaQuet, LopQuet } from "../../nen/quet-nen";
import { cacPhan, chiLay, dungHinh, giaoHinh, hopHinh, loiQuaRoi, tachVung, vungHopLe, type Hinh } from "../phan-tich/hinh-hoc";
import { hinhRanh } from "../danh-muc";
import { hamDoi, type HeToaDo } from "../he-toa-do";
import { doiToaDo, hinhTuPhan, khungBao, moiToaDo, type DoiTuong } from "../kieu";

/** Lớp trong dự án đem so. `truong` null: cả lớp là một loại. `loai`: giá trị cột → tên, màu. */
export interface LopSo { id: string; ten: string; he: HeToaDo; truong: string | null; loai: Record<string, { nhan: string; mau: string }>; doiTuong: DoiTuong[] }
export const CHU_DE_DU_AN = "du-an";
const VUN = 0.05;

/** Như quét gói, nhưng với các lớp đang mở trong dự án. Chỗ trùng nhau trong cùng một loại tính một lần. */
export function quetLop(vung: DoiTuong[], he: HeToaDo, lop: LopSo[]): KetQuaQuet[] {
  const R = vung.map((d) => {
    const g = hinhRanh([d], he, he);
    return { g, k: g ? khungBao([...moiToaDo(d)])! : null, kq: { id: d.id, ten: d.nhan ?? d.id, dienTich: g?.getArea() ?? 0, lop: [] as LopQuet[] } };
  });
  for (const l of lop) {
    const f = hamDoi(l.he, he), gom = R.map(() => new Map<string, { h: Hinh[]; so: number }>()), hong = R.map(() => 0);
    for (const d0 of l.doiTuong) {
      if (d0.loai !== "vung") continue;
      const d = doiToaDo(d0, f), k = khungBao([...moiToaDo(d)]);
      if (!k) continue;
      let g: Hinh | null | undefined, roi = false;
      R.forEach((r, i) => {
        if (!r.g || !r.k || r.k[0] > k[2] || r.k[2] < k[0] || r.k[1] > k[3] || r.k[3] < k[1]) return;
        if (g === undefined) { const v = vungHopLe(d); g = v.g; roi = !!v.quaRoi; }
        if (roi) hong[i]!++;
        if (!g || g.isEmpty()) return;
        const c = chiLay(giaoHinh(r.g, g), "Polygon");
        if (c.getArea() <= VUN) return;
        const gt = l.truong ? String(d0.thuocTinh[l.truong] ?? "") : "", q = gom[i]!.get(gt) ?? gom[i]!.set(gt, { h: [], so: 0 }).get(gt)!;
        q.h.push(c), q.so++;
      });
    }
    R.forEach((r, i) => { if (hong[i]) ((r.kq as KetQuaQuet).luuY ??= []).push(loiQuaRoi(l.ten, hong[i]!)); });
    R.forEach((r, i) => r.kq.lop.push({
      chuDe: CHU_DE_DU_AN, ma: l.id, goi: "Lớp trong dự án", ngayTao: "", ten: l.ten, khong: null,
      muc: [...gom[i]!].map(([gt, q]) => ({ khoa: gt, nhan: l.loai[gt]?.nhan ?? (gt || l.ten), mau: l.loai[gt]?.mau ?? "#9e9e9e", dienTich: hopHinh(q.h).getArea(), dai: 0, soDiem: 0, so: q.so, ten: [] })).sort((a, b) => b.dienTich - a.dienTich),
    }));
  }
  return R.map((r) => r.kq);
}

/** Ô nhỏ của một vùng: `goc` là vùng gốc. */
export interface OVung { goc: number; dt: DoiTuong }
/**
 * Vùng khoanh từ ảnh có ranh răng cưa hàng nghìn đỉnh; giao cả vùng với từng lô thì rất chậm. Chia đôi dần thành các ô không đè nhau,
 * mỗi ô tối đa `dinh` đỉnh, rồi cộng kết quả lại bằng `gopO`.
 */
export function chiaO(vung: DoiTuong[], he: HeToaDo, dinh = 200): OVung[] {
  return vung.flatMap((d, goc) => {
    const g0 = hinhRanh([d], he, he);
    if (!g0 || g0.getCoordinates().length <= dinh) return [{ goc, dt: d }];
    const ra: OVung[] = [], cho: [Hinh, number][] = [[g0, 0]];
    while (cho.length) {
      const [g, sau] = cho.pop()!;
      if (g.getCoordinates().length <= dinh || sau > 14) {
        const p = cacPhan(g, "Polygon").map((x) => tachVung(x)!);
        if (p.length) ra.push({ goc, dt: { id: `${d.id}#${ra.length}`, loai: "vung", ...hinhTuPhan(p), thuocTinh: {} } });
        continue;
      }
      const e = g.getEnvelopeInternal(), a = e.getMinX(), b = e.getMinY(), c = e.getMaxX(), f = e.getMaxY(), x = (a + c) / 2, y = (b + f) / 2;
      const o = (x1: number, y1: number, x2: number, y2: number) => dungHinh({ id: "", loai: "vung", toaDo: [[x1, y1], [x2, y1], [x2, y2], [x1, y2]], thuocTinh: {} })!;
      for (const h of c - a > f - b ? [o(a, b, x, f), o(x, b, c, f)] : [o(a, b, c, y), o(a, y, c, f)]) {
        const m = chiLay(giaoHinh(g, h), "Polygon");
        if (!m.isEmpty()) cho.push([m, sau + 1]);
      }
    }
    return ra;
  });
}
export function gopO(vung: DoiTuong[], o: OVung[], kq: KetQuaQuet[]): KetQuaQuet[] {
  const ra = vung.map((d): KetQuaQuet => ({ id: d.id, ten: d.nhan ?? d.id, dienTich: 0, lop: [] }));
  kq.forEach((k, i) => {
    const r = ra[o[i]!.goc]!;
    r.dienTich += k.dienTich;
    if (k.loi) r.loi = k.loi;
    for (const y of k.luuY ?? []) if (!r.luuY?.includes(y)) (r.luuY ??= []).push(y);
    k.lop.forEach((l, j) => {
      const c = (r.lop[j] ??= { ...l, khong: null, muc: [] });
      for (const m of l.muc) {
        const q = c.muc.find((x) => x.khoa === m.khoa);
        if (q) q.dienTich += m.dienTich, q.dai += m.dai, q.soDiem += m.soDiem, q.so += m.so;
        else c.muc.push({ ...m });
      }
    });
  });
  for (const r of ra) for (const l of r.lop) l.muc.sort((a, b) => b.dienTich - a.dienTich);
  return ra;
}

export interface LoaiCham { khoa: string; nhan: string; mau: string; soVung: number; dienTich: number }
export interface BanDoCham { khoa: string; ten: string; goi: string; ngayTao: string; loai: LoaiCham[] }
export const khoaBanDo = (l: LopQuet) => `${l.chuDe}:${l.ma}`;
/** Gộp theo bản đồ: các loại có vùng biến động chạm tới, lớn trước. */
export function gomBanDo(kq: KetQuaQuet[]): BanDoCham[] {
  const ra = new Map<string, BanDoCham>();
  for (const k of kq) for (const l of k.lop) {
    const kb = khoaBanDo(l), b = ra.get(kb) ?? ra.set(kb, { khoa: kb, ten: l.ten, goi: l.goi, ngayTao: l.ngayTao, loai: [] }).get(kb)!;
    for (const m of l.muc) {
      if (m.dienTich <= VUN) continue;
      const kh = `${kb}|${m.khoa}`;
      let c = b.loai.find((x) => x.khoa === kh);
      if (!c) b.loai.push((c = { khoa: kh, nhan: m.nhan, mau: m.mau, soVung: 0, dienTich: 0 }));
      c.soVung++, (c.dienTich += m.dienTich);
    }
  }
  for (const b of ra.values()) b.loai.sort((x, y) => y.dienTich - x.dienTich);
  return [...ra.values()];
}

export interface DongXep { id: string; /** 1, 2, 3…; null: không chạm loại nào đã tích */ thuTu: number | null; /** m² */ chuY: number; cham: string }
/**
 * Xếp thứ tự cần kiểm tra: phần diện tích nằm trong loại đã tích, lớn trước. Hai bản đồ cùng phủ một chỗ thì không cộng hai lần:
 * lấy bản đồ có phần chạm lớn nhất, và không quá diện tích của vùng.
 */
export function xepUuTien(kq: KetQuaQuet[], tich: ReadonlySet<string>): DongXep[] {
  const ds = kq.map((k) => {
    let chuY = 0;
    const chu: string[] = [];
    for (const l of k.lop) {
      const m = l.muc.filter((x) => x.dienTich > VUN && tich.has(`${khoaBanDo(l)}|${x.khoa}`));
      chuY = Math.max(chuY, m.reduce((s, x) => s + x.dienTich, 0));
      for (const x of m) chu.push(`${x.nhan} (${l.ten}) ${(x.dienTich / 1e4).toLocaleString("vi-VN", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} ha`);
    }
    return { id: k.id, chuY: Math.min(chuY, k.dienTich), cham: chu.join("; "), dt: k.dienTich };
  }).sort((a, b) => b.chuY - a.chuY || b.dt - a.dt);
  return ds.map(({ dt: _, ...x }, i) => ({ ...x, thuTu: x.chuY > 0 ? i + 1 : null }));
}
/** Ghi kết quả vào thuộc tính của vùng; chạy lại thì thay kết quả cũ. */
export function ghiXep(ds: DoiTuong[], xep: DongXep[]): DoiTuong[] {
  const m = new Map(xep.map((x) => [x.id, x]));
  return ds.map((d) => {
    const x = m.get(d.id);
    if (!x) return d;
    const { thu_tu_kiem_tra: _a, trong_loai_chu_y_ha: _b, nam_trong: _c, ...con } = d.thuocTinh;
    // nhãn là số thứ tự; nhãn người dùng tự đặt thì giữ
    const { nhan, ...hinh } = d, tuDat = nhan !== undefined && nhan !== String(_a ?? "");
    return { ...hinh, ...(tuDat ? { nhan } : x.thuTu ? { nhan: String(x.thuTu) } : {}), thuocTinh: { ...con, ...(x.thuTu ? { thu_tu_kiem_tra: x.thuTu, trong_loai_chu_y_ha: Number((x.chuY / 1e4).toFixed(4)), nam_trong: x.cham } : {}) } };
  });
}
