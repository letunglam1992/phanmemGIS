/** So hai bản của cùng một gói bản đồ: vùng nào đổi loại, thêm mới, không còn; bao nhiêu, ở xã nào. Mỗi lần đọc một xã. */
import { chuoiProj, hamDoi, laHeDiaLy, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { hinhTuPhan, taoId, type DoiTuong, type ToaDo } from "../loi/kieu";
import { cacPhan, chiLay, dungHinh, giaoHinh, hopHinh, tachVung, truHinh, vungHopLe, type Hinh } from "../loi/phan-tich/hinh-hoc";
import { laDuong, locLo, lopCuaGoi, type ChiMucGoiRung, type LoRung, type MoTaLopGoi } from "../loi/rung/goi-du-lieu";
import { nhomLo, type RanhXa } from "./hien-trang-nen";

/** Mảnh không quá mức này (m²) coi như không đổi: cùng mức với mục "Dự án bị ảnh hưởng khi thay bản đồ". */
export const MANH_BO_QUA = 0.5;
export const KHONG_CO = "(không có)";
export interface GoiSo { chiMuc: ChiMucGoiRung; xa(ma: string): Promise<LoRung[]> }
export interface DongSo { xa: string; lop: string; tu: string; den: string; /** m² */ dienTich: number; soManh: number }
export interface KetQuaSoGoi { dong: DongSo[]; /** phần đổi, trên hệ của gói mới */ manh: DoiTuong[]; he: HeToaDo; /** lớp chỉ có ở một bên hoặc không phải vùng: không so */ khongSo: string[]; /** số vùng không dựng được hình */ hong: number; soVung: { cu: number; moi: number } }

interface Vung { goc: Tho; khoa: string; nhan: string; stt: string; k: Khung; g: Hinh; bam: string }
type Khung = [number, number, number, number];
interface Tho { lo: LoRung; khoa: string; nhan: string; stt: string; bam: string }
interface Manh { lop: number; xa: string; tu: string; den: string; g: Hinh; /** vùng nguồn: cùng khóa ở nhiều xã là một vùng nằm trên nhiều xã */ khoa: string }
const cham = (a: Khung, b: Khung) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const khungCua = (g: Hinh): Khung => { const e = g.getEnvelopeInternal(); return [e.getMinX(), e.getMinY(), e.getMaxX(), e.getMaxY()]; };
/** Mã của hình: tọa độ làm tròn cm. */
function bamHinh(lo: LoRung): string {
  let a = 0x811c9dc5, b = 0x1000193, n = 0;
  for (const p of lo.phan) for (const v of p) for (const [x, y] of v) for (const t of [Math.round(x * 100), Math.round(y * 100)]) (a = Math.imul(a ^ t, 0x01000193) >>> 0), (b = (Math.imul(b, 31) + t) >>> 0), n++;
  return `${n}|${a}|${b}`;
}
/** Ô lưới để tìm nhanh các vùng chạm một khung. */
function lapLuoi(ds: Vung[]) {
  const co = Math.max(200, ds.reduce((s, v) => s + Math.max(v.k[2] - v.k[0], v.k[3] - v.k[1]), 0) / Math.max(1, ds.length)), o = new Map<string, number[]>(), lon: number[] = [];
  const day = (k: Khung) => [Math.floor(k[0] / co), Math.floor(k[1] / co), Math.floor(k[2] / co), Math.floor(k[3] / co)] as const;
  ds.forEach((v, i) => {
    const [x0, y0, x1, y1] = day(v.k);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return void lon.push(i);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const q = `${x},${y}`; (o.get(q) ?? o.set(q, []).get(q)!).push(i); }
  });
  return (k: Khung): Vung[] => {
    const [x0, y0, x1, y1] = day(k), ra = new Set(lon);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 4000) ds.forEach((_, i) => ra.add(i));
    else for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) o.get(`${x},${y}`)?.forEach((i) => ra.add(i));
    return [...ra].map((i) => ds[i]!).filter((v) => cham(v.k, k));
  };
}

export class SoGoi {
  readonly xa: { ma: string; ten: string }[];
  readonly khongSo: string[] = [];
  private lop: { cu: MoTaLopGoi; moi: MoTaLopGoi }[] = [];
  private manh: Manh[] = [];
  /** vùng đổi có mặt ở những xã nào */
  private xaCua = new Map<string, Set<string>>();
  private hong = 0;
  private soVung = { cu: 0, moi: 0 };
  private he: HeToaDo;
  private doi: ((p: ToaDo) => ToaDo) | null;
  constructor(private cu: GoiSo, private moi: GoiSo) {
    this.he = moi.chiMuc.he;
    if (laHeDiaLy(this.he)) throw new Error("Gói mới ở hệ kinh, vĩ độ nên không tính được diện tích.");
    this.doi = chuoiProj(cu.chiMuc.he) === chuoiProj(this.he) ? null : hamDoi(cu.chiMuc.he, this.he);
    const a = lopCuaGoi(cu.chiMuc), b = lopCuaGoi(moi.chiMuc);
    for (const m of b) {
      const c = a.find((l) => l.ma === m.ma);
      if (!c) this.khongSo.push(`${m.ten} (gói cũ không có)`);
      else if (m.hinh || c.hinh) this.khongSo.push(`${m.ten} (không phải vùng)`);
      else this.lop.push({ cu: c, moi: m });
    }
    for (const c of a) if (!b.some((l) => l.ma === c.ma)) this.khongSo.push(`${c.ten} (gói mới không có)`);
    if (!this.lop.length) throw new Error("Hai gói không có lớp vùng nào giống nhau để so. Chọn hai bản của cùng một bản đồ.");
    const ten = new Map<string, string>();
    for (const x of [...moi.chiMuc.xa, ...cu.chiMuc.xa]) if (!ten.has(x.ma)) ten.set(x.ma, x.ten);
    this.xa = [...ten].map(([ma, t]) => ({ ma, ten: t }));
  }

  private vung(ds: LoRung[], l: MoTaLopGoi, ma: string, doi: ((p: ToaDo) => ToaDo) | null): { tho: Tho[] } {
    return {
      tho: locLo(ds, l).flatMap((lo, i) => {
        if (laDuong(lo) || !lo.phan.some((p) => (p[0]?.length ?? 0) >= 3)) return [];
        const sang = doi ? { ...lo, phan: lo.phan.map((p) => p.map((v) => v.map(doi))) } : lo, n = nhomLo(l, lo.thuocTinh);
        return [{ lo: sang, khoa: n.khoa, nhan: n.nhan, stt: String(lo.thuocTinh.nguon_stt ?? `${ma}-${i}`), bam: bamHinh(sang) }];
      }),
    };
  }
  private dung(t: Tho): Vung | null {
    const phan = t.lo.phan.filter((p) => (p[0]?.length ?? 0) >= 3).map((p) => ({ ngoai: p[0]!, lo: p.slice(1) }));
    const g = vungHopLe({ id: t.stt, loai: "vung", ...hinhTuPhan(phan), thuocTinh: {} } as DoiTuong).g;
    if (!g || g.isEmpty()) return this.hong++, null;
    return { goc: t, khoa: t.khoa, nhan: t.nhan, stt: t.stt, bam: t.bam, g, k: khungCua(g) };
  }

  /** So một xã; trả số mảnh đổi tìm thấy. */
  async soXa(ma: string): Promise<number> {
    const co = (g: GoiSo) => g.chiMuc.xa.some((x) => x.ma === ma), [a, b] = await Promise.all([co(this.cu) ? this.cu.xa(ma) : [], co(this.moi) ? this.moi.xa(ma) : []]);
    const dau = this.manh.length;
    this.lop.forEach((l, il) => {
      const A = this.vung(a, l.cu, ma, this.doi).tho, B = this.vung(b, l.moi, ma, null).tho;
      this.soVung.cu += A.length;
      this.soVung.moi += B.length;
      // vùng giữ nguyên cả hình và loại: không phải cắt hình
      const con = new Map<string, number>(), khoa = (t: { bam: string; khoa: string }) => `${t.bam}|${t.khoa}`;
      for (const t of A) con.set(khoa(t), (con.get(khoa(t)) ?? 0) + 1);
      const bDoi = B.filter((t) => { const n = con.get(khoa(t)) ?? 0; if (n) con.set(khoa(t), n - 1); return !n; });
      const aDoi = A.filter((t) => { const n = con.get(khoa(t)) ?? 0; if (n) con.set(khoa(t), n - 1); return !!n; });
      if (!aDoi.length && !bDoi.length) return;
      // Bản đồ quy hoạch có chỗ nhiều vùng vẽ chồng lên nhau, nên xét theo từng loại: loại nào mới có, loại nào không còn ở mỗi chỗ.
      /** Chỗ cắt hình hỏng thì bỏ riêng chỗ đó và đếm lại để báo, không dừng cả lượt so. */
      const thu = <T,>(f: () => T, hong: T): T => { try { return f(); } catch { return this.hong++, hong; } };
      const cungLoai = (tatCa: typeof A) => {
        const m = new Map<string, { t: (typeof A)[number]; k: Khung }[]>(), nho = new Map<(typeof A)[number], Vung | null>();
        for (const t of tatCa) {
          let k: Khung = [Infinity, Infinity, -Infinity, -Infinity];
          for (const p of t.lo.phan) for (const [x, y] of p[0]!) k = [Math.min(k[0], x), Math.min(k[1], y), Math.max(k[2], x), Math.max(k[3], y)];
          (m.get(t.khoa) ?? m.set(t.khoa, []).get(t.khoa)!).push({ t, k });
        }
        const dung = (t: (typeof A)[number]) => (nho.has(t) ? nho.get(t)! : nho.set(t, this.dung(t)).get(t)!);
        return { dung, gan: (khoa: string, k: Khung) => (m.get(khoa) ?? []).filter((x) => cham(x.k, k)).flatMap((x) => dung(x.t) ?? []) };
      };
      const ca = cungLoai(A), cb = cungLoai(B);
      /** phần của vùng mà bản kia không có cùng loại */
      const rieng = (ds: typeof A, minh: typeof ca, kia: typeof ca) => ds.flatMap((t) => thu((): Vung[] => {
        const v = minh.dung(t);
        if (!v) return [];
        const c = kia.gan(v.khoa, v.k), g = c.length ? chiLay(truHinh(v.g, hopHinh(c.map((x) => x.g))), "Polygon") : v.g;
        return g === v.g ? [v] : g.getArea() > MANH_BO_QUA ? [{ ...v, g, k: khungCua(g) }] : [];
      }, []));
      const them = rieng(bDoi, cb, ca), mat = rieng(aDoi, ca, cb), conThem = new Map(them.map((v) => [v, [] as Hinh[]])), conMat = new Map(mat.map((v) => [v, [] as Hinh[]]));
      const ghi = (tu: string, den: string, g: Hinh, v: Vung, w: Vung | null) => {
        const c = chiLay(g, "Polygon");
        if (c.getArea() <= MANH_BO_QUA) return;
        const kh = `${il}|${tu}|${den}|${v.stt}|${v.bam}|${w ? `${w.stt}|${w.bam}` : ""}`;
        this.manh.push({ lop: il, xa: ma, tu, den, g: c, khoa: kh });
        (this.xaCua.get(kh) ?? this.xaCua.set(kh, new Set()).get(kh)!).add(ma);
      };
      const ghep = (c: Vung, v: Vung) => thu(() => {
        const g = chiLay(giaoHinh(c.g, v.g), "Polygon");
        if (g.getArea() <= MANH_BO_QUA) return;
        ghi(c.nhan, v.nhan, g, c, v), conThem.get(v)!.push(g), conMat.get(c)!.push(g);
      }, undefined);
      // cùng một hình, đổi loại: ghép thẳng một với một
      const theoHinh = new Map<string, Vung[]>(), daGhep = new Set<Vung>();
      for (const c of mat) (theoHinh.get(c.bam) ?? theoHinh.set(c.bam, []).get(c.bam)!).push(c);
      for (const v of them) { const c = theoHinh.get(v.bam)?.shift(); if (!c) continue;
        daGhep.add(c).add(v);
        // cả hai đều nguyên vùng: chính là hình đó, không phải cắt
        if (c === ca.dung(c.goc) && v === cb.dung(v.goc)) ghi(c.nhan, v.nhan, v.g, c, v), conThem.delete(v), conMat.delete(c);
        else ghep(c, v);
      }
      const chi = lapLuoi(mat.filter((c) => !daGhep.has(c)));
      for (const v of them) if (!daGhep.has(v)) for (const c of chi(v.k)) ghep(c, v);
      const conLai = (v: Vung, da: Hinh[]) => (da.length ? truHinh(v.g, hopHinh(da)) : v.g);
      for (const [v, da] of conThem) thu(() => ghi(KHONG_CO, v.nhan, conLai(v, da), v, null), undefined);
      for (const [c, da] of conMat) thu(() => ghi(c.nhan, KHONG_CO, conLai(c, da), c, null), undefined);
    });
    return this.manh.length - dau;
  }

  /** Gộp kết quả. Vùng nằm trên nhiều xã thì cắt theo ranh xã để không tính hai lần. */
  ketThuc(ranhXa: RanhXa[]): KetQuaSoGoi {
    const f = hamDoi(WGS84, this.he), nho = new Map<string, Hinh | null>(), ten = new Map(this.xa.map((x) => [x.ma, x.ten]));
    const ranh = (ma: string): Hinh | null => {
      if (!nho.has(ma)) {
        const r = ranhXa.find((x) => x.ten === ten.get(ma));
        nho.set(ma, r ? dungHinh({ id: "r", loai: "vung", ...hinhTuPhan(r.vung.map((p) => ({ ngoai: p[0]!.map(f), lo: p.slice(1).map((v) => v.map(f)) }))), thuocTinh: {} } as DoiTuong) : null);
      }
      return nho.get(ma)!;
    };
    const dong = new Map<string, DongSo & { g: Hinh[] }>();
    for (const m of this.manh) {
      let g = m.g;
      if (this.xaCua.get(m.khoa)!.size > 1) {
        const r = ranh(m.xa);
        if (r) g = chiLay(giaoHinh(g, r), "Polygon");
      }
      if (g.getArea() <= MANH_BO_QUA) continue;
      const l = this.lop[m.lop]!.moi, k = `${m.xa}|${m.lop}|${m.tu}|${m.den}`, d = dong.get(k) ?? dong.set(k, { xa: ten.get(m.xa)!, lop: l.ten, tu: m.tu, den: m.den, dienTich: 0, soManh: 0, g: [] }).get(k)!;
      d.g.push(g);
    }
    const manh: DoiTuong[] = [];
    const ra = [...dong.values()].map(({ g, ...d }): DongSo => {
      // các vùng của bản đồ nguồn có thể chồng nhau: chỗ trùng chỉ tính một lần
      const h = g.length > 1 ? hopHinh(g) : g[0]!, p = cacPhan(h, "Polygon").filter((x) => x.getArea() > MANH_BO_QUA);
      for (const x of p) manh.push({ id: taoId(), loai: "vung", ...hinhTuPhan([tachVung(x)!]), nhan: `${d.tu} → ${d.den}`, thuocTinh: { xa: d.xa, ban_do: d.lop, loai_cu: d.tu, loai_moi: d.den, thay_doi: `${d.tu} → ${d.den}`, dien_tich_m2: Math.round(x.getArea() * 100) / 100 } });
      return { ...d, dienTich: p.reduce((s, x) => s + x.getArea(), 0), soManh: p.length };
    });
    return { dong: ra.filter((d) => d.soManh).sort((x, y) => x.xa.localeCompare(y.xa, "vi") || x.lop.localeCompare(y.lop, "vi") || y.dienTich - x.dienTich), manh, he: this.he, khongSo: this.khongSo, hong: this.hong, soVung: this.soVung };
  }
}
