/** Phiếu kiểm tra nhanh: một vị trí (điểm hoặc ranh) thuộc xã nào, nằm trên loại nào của từng bản đồ, cách mỏ, rừng, dự án gần nhất bao xa. */
import { hamDoi, laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { cacPhanVung, doiToaDo, khungBao, type DoiTuong, type ToaDo } from "../loi/kieu";
import { hinhRanh, soVoiDanhMuc, type DuAnDanhMuc, type TrungDanhMuc } from "../loi/danh-muc";
import { chiLay, diemTrong, dungHinh, giaoVoiRanh, hopHinh, khoangCachHinh, loiQuaRoi, truHinh, vungHopLe, type Hinh } from "../loi/phan-tich/hinh-hoc";
import { chuDeCua, locLo, loSangDoiTuong, lopCuaGoi } from "../loi/rung/goi-du-lieu";
import { nhomLo, type KhoGoi, type RanhXa } from "./hien-trang-nen";

type Khung = [number, number, number, number];
export interface PhieuVao { ten: string; doiTuong: DoiTuong[]; heVao: HeToaDo; he: HeToaDo; /** tìm đối tượng gần nhất trong bán kính này (m) */ banKinh: number }
export interface MucPhieu {
  /** loại (nhóm phân loại của bản đồ) */
  nhom: string;
  mau: string;
  /** tên và mã của đối tượng gần nhất */
  ten: string;
  ma: string;
  /** m; 0: vị trí nằm trong, hoặc chạm */
  kc: number;
  /** m² nằm trong ranh (chỉ khi vị trí là vùng) */
  dienTich: number;
  /** đối tượng chỉ là một điểm (mỏ chưa có ranh) */
  laDiem?: boolean;
}
export interface NguonPhieu {
  ma: string;
  ten: string;
  moTa: string;
  /** "khu": kê từng khu có tên (mỏ); "loai": mỗi loại lấy đối tượng gần nhất; "trong": chỉ xét chỗ nằm trong (bản vẽ quy hoạch tô màu) */
  cach: "khu" | "loai" | "trong";
  muc: MucPhieu[];
  /** m² trong ranh không có dữ liệu của bản đồ này */
  khong: number;
}
export interface KetQuaPhieu {
  ten: string; he: HeToaDo; banKinh: number;
  dienTich: number; soVung: number; diem: ToaDo[]; tam: ToaDo;
  xa: { ten: string; dienTich: number }[];
  nguon: NguonPhieu[];
  duAn: TrungDanhMuc[]; soDanhMuc: number;
  ghiChu: string[];
}

const cachKhung = (a: Khung, b: Khung) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
function khungSang(k: Khung, tu: HeToaDo, den: HeToaDo, noi: number): Khung {
  const f = hamDoi(tu, den), p: ToaDo[] = [], n = 12;
  for (let i = 0; i <= n; i++) {
    const x = k[0] + ((k[2] - k[0]) * i) / n, y = k[1] + ((k[3] - k[1]) * i) / n;
    p.push(f([x, k[1]]), f([x, k[3]]), f([k[0], y]), f([k[2], y]));
  }
  const r = khungBao(p)!, d = laHeDiaLy(den) ? noi / 90_000 : noi;
  return [r[0] - d, r[1] - d, r[2] + d, r[3] + d];
}
const khungLo = (phan: ToaDo[][][]): Khung | null => khungBao(phan.flatMap((p) => p[0] ?? []));

export async function tinhPhieu(v: PhieuVao, ranhXa: RanhXa[], dm: DuAnDanhMuc[], kho: KhoGoi): Promise<KetQuaPhieu> {
  const { he } = v;
  if (laHeDiaLy(he)) throw new Error("Cần hệ phẳng (mét) để đo diện tích, khoảng cách.");
  const ghiChu: string[] = [], f = hamDoi(v.heVao, he);
  const vungs = v.doiTuong.filter((d) => d.loai === "vung").length;
  const gVung = hinhRanh(v.doiTuong, v.heVao, he);
  const diem = v.doiTuong.filter((d) => d.loai === "diem").map((d) => f(d.toaDo[0]!));
  if (!gVung && !diem.length) throw new Error("Chưa có điểm hoặc vùng khép kín nào để kiểm tra.");
  if (gVung && v.doiTuong.some((d) => d.loai === "vung" && vungHopLe(d).daSua)) ghiChu.push("Ranh có vùng tự cắt: đã dựng lại vùng hợp lệ trước khi đo, cần kiểm tra thứ tự đỉnh.");
  // có vùng thì xét vùng; các điểm mốc đi kèm không xét riêng
  const chu = gVung ? gVung : hopHinh(diem.map((toaDo) => dungHinh({ id: "", loai: "diem", toaDo: [toaDo], thuocTinh: {} })!));
  const e = chu.getEnvelopeInternal(), kc: Khung = [e.getMinX(), e.getMinY(), e.getMaxX(), e.getMaxY()];
  const S = gVung ? gVung.getArea() : 0;
  const gr = gVung && giaoVoiRanh(gVung), giao = (h: Hinh) => (gr ? chiLay(gr(h), "Polygon") : null);

  const xa: KetQuaPhieu["xa"] = [], k84 = khungSang(kc, he, WGS84, 100), fx = hamDoi(WGS84, he);
  for (const x of ranhXa) {
    const b = khungBao(x.vung.flatMap((r) => r[0] ?? []));
    if (!b || cachKhung(b, k84) > 0) continue;
    const g = hopHinh(x.vung.map((r, i) => vungHopLe({ id: `${i}`, loai: "vung", toaDo: r[0]!.map(fx), lo: r.slice(1).map((t) => t.map(fx)), thuocTinh: {} }).g).filter((t): t is Hinh => !!t));
    if (khoangCachHinh(chu, g) > 0) continue;
    const s = giao(g)?.getArea() ?? 0;
    if (!gVung || s > 0.05) xa.push({ ten: x.ten, dienTich: s });
  }
  xa.sort((a, b) => b.dienTich - a.dienTich);

  const nguon: NguonPhieu[] = [];
  for (const goi of await kho.cacGoi()) {
    const ls = lopCuaGoi(goi).filter((l) => !l.macDinhTat);
    if (!ls.length) continue;
    const cd = chuDeCua(goi), laKhu = goi.truong.includes("MA") && goi.truong.includes("TEN");
    const gn = ls.map((l): NguonPhieu => ({ ma: `${cd}:${l.ma}`, ten: l.ten, moTa: `gói "${goi.tenChuDe ?? "Bản đồ rừng 75 xã"}" lập ${goi.ngayTao.slice(0, 10).split("-").reverse().join("/")} từ tệp ${goi.nguon.tep}`, cach: laKhu ? "khu" : l.truongMau === "mau" ? "trong" : "loai", muc: [], khong: 0 }));
    const canGan = gn.some((n) => n.cach !== "trong"), pv = khungSang(kc, he, goi.he, (canGan ? v.banKinh * 1.002 : 0) + 50), sang = hamDoi(goi.he, he);
    const thay = new Set<string>(), hong = new Set<DoiTuong>(), ung = gn.map((): { d: number; nhom: ReturnType<typeof nhomLo>; ten: string; ma: string; dt: DoiTuong[] }[] => []);
    for (const x of goi.xa) {
      if (cachKhung(x.khung, pv) > 0) continue;
      const lo = (await kho.xa(cd, x.ma)).filter((o) => {
        const ma = String(o.thuocTinh.nguon_stt ?? "");
        if (ma && thay.has(ma)) return false;
        const b = khungLo(o.phan);
        if (!b || cachKhung(b, pv) > 0) return false;
        if (ma) thay.add(ma);
        return true;
      });
      ls.forEach((l, i) => {
        for (const o of locLo(lo, l)) {
          const dt = loSangDoiTuong([o], "p", l.truongNhan);
          if (!dt.length) continue;
          // khung đổi hệ theo bốn góc, trừ 1 m để không bao giờ lớn hơn khoảng cách thật
          const d = Math.max(0, cachKhung(khungSang(khungLo(o.phan)!, goi.he, he, 1), kc));
          ung[i]!.push({ d, nhom: nhomLo(l, o.thuocTinh), ten: String(o.thuocTinh.TEN ?? dt[0]!.nhan ?? ""), ma: String(o.thuocTinh.MA ?? ""), dt });
        }
      });
    }
    ls.forEach((_, i) => {
      const n = gn[i]!, tot = new Map<string, MucPhieu>(), trong: Hinh[] = [], coDt = new Map<string, Hinh[]>();
      for (const u of ung[i]!.sort((a, b) => a.d - b.d)) {
        const khoa = n.cach === "khu" ? `${u.ma}|${u.ten}|${u.nhom.khoa}` : u.nhom.khoa, cu = tot.get(khoa);
        const canDo = u.d === 0 && gVung; // có thể nằm trong ranh: phải tính diện tích
        if (u.d > (n.cach === "trong" ? 0 : v.banKinh) || (cu && cu.kc <= u.d && !canDo)) continue;
        for (const x of u.dt) {
          const d2 = doiToaDo(x, sang), h = x.loai !== "vung" ? { g: dungHinh(d2) } : vungHopLe(d2), g = h.g;
          if ("quaRoi" in h) hong.add(x);
          if (!g) continue;
          const kcach = cu?.kc === 0 && !canDo ? 0 : khoangCachHinh(chu, g);
          if (kcach > (n.cach === "trong" ? 0 : v.banKinh)) continue;
          if (kcach === 0 && gVung && x.loai === "vung") {
            const c = giao(g)!;
            if (c.getArea() > 0) (coDt.get(khoa) ?? coDt.set(khoa, []).get(khoa)!).push(c), trong.push(c);
          }
          const m = tot.get(khoa);
          if (!m || kcach < m.kc) tot.set(khoa, { nhom: u.nhom.nhan, mau: u.nhom.mau, ten: u.ten, ma: u.ma, kc: kcach, dienTich: 0, ...(x.loai === "diem" ? { laDiem: true } : {}) });
        }
      }
      for (const [k, ds] of coDt) tot.get(k)!.dienTich = hopHinh(ds).getArea();
      n.muc = [...tot.values()].sort((a, b) => a.kc - b.kc || b.dienTich - a.dienTich);
      // chạm mép (diện tích 0) trên bản đồ chỉ xét chỗ nằm trong thì bỏ
      if (n.cach === "trong" && gVung) n.muc = n.muc.filter((m) => m.dienTich > 0.05);
      if (gVung && n.cach !== "khu" && !ls[i]!.hinh) n.khong = trong.length ? truHinh(gVung, hopHinh(trong)).getArea() : S;
      nguon.push(n);
    });
    if (hong.size) ghiChu.push(loiQuaRoi(goi.tenChuDe ?? "Bản đồ rừng", hong.size));
  }
  return {
    ten: v.ten, he, banKinh: v.banKinh, dienTich: S, soVung: gVung ? Math.max(vungs, 1) : 0, diem: gVung ? [] : diem, tam: (gVung && diemTrong(gVung)) || diem[0]!, xa, nguon,
    duAn: soVoiDanhMuc(chu, he, dm, v.banKinh), soDanhMuc: dm.length,
    ghiChu: [...ghiChu, `Khoảng cách, diện tích đo trên mặt phẳng ${tenHe(he)}: khoảng cách ngắn nhất từ ${gVung ? "ranh khu vực" : "điểm"} đến ranh hoặc điểm của đối tượng.`],
  };
}

/** Diện tích và xã của một ranh đưa vào danh mục. */
export function soLieuRanh(ds: DoiTuong[], he: HeToaDo, heTinh: HeToaDo): { dienTich: number; ranh: DoiTuong[] } {
  const g = hinhRanh(ds, he, heTinh);
  if (!g) throw new Error("không có vùng khép kín");
  return { dienTich: g.getArea(), ranh: ds.filter((d) => d.loai === "vung" ? cacPhanVung(d).length > 0 : d.loai === "duong") };
}
/** Ranh vừa nhập so với danh mục: chỉ các dự án có phần chồng trên 0,05 m². */
export function doiChieuDanhMuc(ds: DoiTuong[], he: HeToaDo, heTinh: HeToaDo, dm: DuAnDanhMuc[]): { dienTich: number; chong: TrungDanhMuc[] } {
  const g = hinhRanh(ds, he, heTinh);
  return g ? { dienTich: g.getArea(), chong: soVoiDanhMuc(g, heTinh, dm, 0).filter((x) => x.chong > 0.05) } : { dienTich: 0, chong: [] };
}
