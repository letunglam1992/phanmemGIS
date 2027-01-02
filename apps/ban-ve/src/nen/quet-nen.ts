/** Quét ranh với mọi gói bản đồ đã nạp: chạm bản đồ nào, loại nào, bao nhiêu. Mỗi xã chỉ đọc một lần cho mọi ranh. */
import { laHeDiaLy, hamDoi, type HeToaDo } from "../loi/he-toa-do";
import { doiToaDo, hinhTuPhan, khungBao, taoId, type DoiTuong, type ToaDo } from "../loi/kieu";
import { hinhRanh } from "../loi/danh-muc";
import { cacPhan, chiLay, dungHinh, giaoHinh, hopHinh, khoangCachHinh, tachVung, truHinh, vungHopLe, type Hinh } from "../loi/phan-tich/hinh-hoc";
import { chuDeCua, locLo, loSangDoiTuong, lopCuaGoi } from "../loi/rung/goi-du-lieu";
import { nhomLo, type KhoGoi } from "./hien-trang-nen";

/** Dưới mức này (m², m) là sai số khi cắt hình, không kể là chạm. */
export const VUN_QUET = 0.05;
export interface RanhQuet { id: string; ten: string; doiTuong: DoiTuong[]; he: HeToaDo }
export interface MucQuet {
  khoa: string; nhan: string; mau: string;
  /** m², chỗ trùng nhau tính một lần */
  dienTich: number;
  /** m đường nằm trong ranh */
  dai: number;
  soDiem: number;
  /** số đối tượng của bản đồ chạm ranh */
  so: number;
  /** tên riêng của các đối tượng (mỏ, khu), tối đa 5 */
  ten: string[];
}
export interface LopQuet { chuDe: string; ma: string; goi: string; ngayTao: string; ten: string; /** m² trong ranh mà bản đồ không có dữ liệu; null: bản đồ không phủ kín nên không xét */ khong: number | null; muc: MucQuet[] }
export interface KetQuaQuet { id: string; ten: string; dienTich: number; lop: LopQuet[]; /** phần chạm, trên hệ tính */ manh?: DoiTuong[]; loi?: string }

type Khung = [number, number, number, number];
const cham = (a: readonly number[], b: readonly number[]) => a[0]! <= b[2]! && a[2]! >= b[0]! && a[1]! <= b[3]! && a[3]! >= b[1]!;
const khungHinh = (g: Hinh): Khung => { const e = g.getEnvelopeInternal(); return [e.getMinX(), e.getMinY(), e.getMaxX(), e.getMaxY()]; };
/** Khung trong hệ khác, nới thêm vì khung chữ nhật không giữ nguyên khi đổi hệ. */
function khungSang(k: Khung, tu: HeToaDo, den: HeToaDo): Khung {
  const f = hamDoi(tu, den), p: ToaDo[] = [], n = 20;
  for (let i = 0; i <= n; i++) {
    const x = k[0] + ((k[2] - k[0]) * i) / n, y = k[1] + ((k[3] - k[1]) * i) / n;
    p.push(f([x, k[1]]), f([x, k[3]]), f([k[0], y]), f([k[2], y]));
  }
  const r = khungBao(p)!, d = laHeDiaLy(den) ? 0.0005 : 50;
  return [r[0] - d, r[1] - d, r[2] + d, r[3] + d];
}

export async function quetGoi(ranh: RanhQuet[], he: HeToaDo, tc: { chuDe?: string[]; canManh?: boolean; /** không cần phần ranh mà bản đồ thiếu dữ liệu: bớt một lượt hợp, trừ hình */ boKhong?: boolean }, kho: KhoGoi): Promise<KetQuaQuet[]> {
  if (laHeDiaLy(he)) throw new Error("Cần hệ phẳng (mét) để tính diện tích: chọn Hệ làm việc là VN-2000 hoặc UTM.");
  const R = ranh.map((r) => {
    const kq: KetQuaQuet = { id: r.id, ten: r.ten, dienTich: 0, lop: [], ...(tc.canManh ? { manh: [] } : {}) };
    let g: Hinh | null = null;
    try {
      g = hinhRanh(r.doiTuong, r.he, he);
      if (!g) kq.loi = "Ranh không có vùng khép kín nào.";
    } catch (e) {
      kq.loi = e instanceof Error ? e.message : String(e);
    }
    if (g) kq.dienTich = g.getArea();
    return { kq, g };
  });
  const con = R.filter((r): r is { kq: KetQuaQuet; g: Hinh } => !!r.g).map((r) => ({ ...r, k: khungHinh(r.g) }));
  for (const goi of con.length ? await kho.cacGoi() : []) {
    const cd = chuDeCua(goi), ls = lopCuaGoi(goi);
    if (tc.chuDe && !tc.chuDe.includes(cd)) continue;
    const laKhu = goi.truong.includes("MA") && goi.truong.includes("TEN"), sang = hamDoi(goi.he, he);
    type Gom = { nhom: ReturnType<typeof nhomLo>; vung: Hinh[]; dai: number; soDiem: number; so: Set<string>; ten: Set<string> };
    const r0 = con.map((r) => ({ ...r, kg: khungSang(r.k, he, goi.he), thay: new Set<string>(), gom: ls.map(() => new Map<string, Gom>()) }));
    for (const x of goi.xa) {
      const cua = r0.filter((r) => cham(x.khung, r.kg));
      if (!cua.length) continue;
      const lo = await kho.xa(cd, x.ma), stt = new Map(lo.map((o, i) => [o, i]));
      const khung = new Map(lo.map((o) => [o, khungBao(o.phan.flatMap((p) => p[0] ?? []))]));
      const hinh = new Map<string, { g: Hinh; loai: DoiTuong["loai"] }[]>();
      for (const r of cua) {
        const gan = lo.filter((o) => {
          // một vùng có mặt ở nhiều xã: chỉ lấy một lần
          const ma = String(o.thuocTinh.nguon_stt ?? ""), b = khung.get(o);
          if (!b || !cham(b, r.kg) || (ma && r.thay.has(ma))) return false;
          if (ma) r.thay.add(ma);
          return true;
        });
        ls.forEach((l, i) => {
          for (const o of locLo(gan, l)) {
            const maLo = String(o.thuocTinh.nguon_stt ?? `${x.ma}-${stt.get(o)}`), kh = `${maLo}|${stt.get(o)}`;
            let hs = hinh.get(kh);
            if (!hs) hinh.set(kh, (hs = loSangDoiTuong([o], "q", l.truongNhan).flatMap((d) => { const t = doiToaDo(d, sang), g = t.loai === "vung" ? vungHopLe(t).g : dungHinh(t); return g && !g.isEmpty() ? [{ g, loai: t.loai }] : []; })));
            for (const h of hs) {
              if (!cham(khungHinh(h.g), r.k)) continue;
              const c = h.loai === "diem" ? null : chiLay(giaoHinh(r.g, h.g), h.loai === "vung" ? "Polygon" : "LineString");
              if (c ? (h.loai === "vung" ? c.getArea() : c.getLength()) <= VUN_QUET : khoangCachHinh(r.g, h.g) > 0) continue;
              const nhom = nhomLo(l, o.thuocTinh), m = r.gom[i]!, q = m.get(nhom.khoa) ?? m.set(nhom.khoa, { nhom, vung: [], dai: 0, soDiem: 0, so: new Set(), ten: new Set() }).get(nhom.khoa)!;
              if (h.loai === "vung") q.vung.push(c!);
              else if (c) q.dai += c.getLength();
              else q.soDiem++;
              q.so.add(maLo);
              const ten = laKhu ? [o.thuocTinh.MA, o.thuocTinh.TEN].filter(Boolean).join(" ") : "";
              if (ten) q.ten.add(ten);
            }
          }
        });
      }
    }
    for (const r of r0)
      ls.forEach((l, i) => {
        const tatCa: Hinh[] = [];
        const muc = [...r.gom[i]!.values()].map((q): MucQuet => {
          const g = q.vung.length ? hopHinh(q.vung) : null;
          if (g) {
            tatCa.push(g);
            const mieng = tc.canManh ? cacPhan(g, "Polygon").filter((p) => p.getArea() > VUN_QUET).map((p) => tachVung(p)!) : [];
            if (mieng.length) r.kq.manh!.push({ id: taoId(), loai: "vung", ...hinhTuPhan(mieng), nhan: q.nhom.nhan, thuocTinh: { ban_do: l.ten, loai: q.nhom.nhan, mau: q.nhom.mau, dien_tich_m2: Math.round(g.getArea() * 100) / 100 } });
          }
          return { ...q.nhom, dienTich: g ? g.getArea() : 0, dai: q.dai, soDiem: q.soDiem, so: q.so.size, ten: [...q.ten].slice(0, 5) };
        });
        muc.sort((a, b) => b.dienTich - a.dienTich || b.dai - a.dai || b.soDiem - a.soDiem);
        const khong = tc.boKhong || laKhu || !tatCa.length || l.loc ? null : truHinh(r.g, tatCa.length > 1 ? hopHinh(tatCa) : tatCa[0]!).getArea();
        r.kq.lop.push({ chuDe: cd, ma: l.ma, goi: goi.tenChuDe ?? "Bản đồ rừng (3 loại rừng, hiện trạng)", ngayTao: goi.ngayTao, ten: l.ten, khong, muc });
      });
  }
  return R.map((r) => r.kq);
}
