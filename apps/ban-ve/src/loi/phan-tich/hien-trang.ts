/**
 * Báo cáo hiện trạng một dự án: ranh dự án đối chiếu với các bản đồ chuyên đề (3 loại rừng, hiện trạng rừng, quy hoạch tỉnh,
 * hoặc lớp bất kỳ của dự án) → diện tích theo loại, theo xã, danh sách lô. Chỉ đo hình học; KHÔNG kết luận pháp lý.
 * Mọi hình vào phải ở cùng một hệ phẳng (mét). Hàm không sửa dữ liệu vào.
 */
import { hinhTuPhan, taoId, vanhCua, type DoiTuong } from "../kieu";
import { cacPhan, chiLay, diemThuocVung, giaoHinh, giaoVoiRanh, hopHinh, LOI_RANH_ROI, loiQuaRoi, tachVung, truHinh, vungHopLe, type Hinh } from "./hinh-hoc";
import { boChiMuc } from "./chi-muc";

export interface LoVao {
  d: DoiTuong;
  /** khóa nhóm (loại) và tên hiển thị, màu của nhóm */
  khoa: string;
  nhan: string;
  mau: string;
  /** các phần của cùng một lô có cùng mã → đếm một lô, cộng diện tích */
  maLo: string;
}
export interface NguonVao {
  ma: string;
  ten: string;
  /** mô tả nguồn dữ liệu ghi vào báo cáo */
  moTa: string;
  lo: LoVao[];
  /** cột thuộc tính đưa vào danh sách lô */
  cot: string[];
}
export interface XaVao { ten: string; doiTuong: DoiTuong[] }

export interface NhomHT { khoa: string; nhan: string; mau: string; soLo: number; dienTich: number; theoXa: Record<string, number> }
export interface LoHT { nhan: string; nhom: string; xa: string; trong: number; ca: number; thuocTinh: Record<string, string | number> }
export interface KetQuaNguon {
  ma: string;
  ten: string;
  moTa: string;
  cot: string[];
  nhom: NhomHT[];
  /** diện tích dự án có dữ liệu của nguồn này (chỗ nhiều lô chồng nhau tính một lần) */
  phu: number;
  /** diện tích dự án không có dữ liệu (nguồn chỉ có điểm trong ranh: 0, vì điểm không phủ diện tích) */
  khong: number;
  /** cộng theo lô − phủ: do các lô của nguồn chồng nhau */
  chong: number;
  lo: LoHT[];
  manh: DoiTuong[];
}
export interface KetQuaHienTrang {
  ten: string;
  /** diện tích ranh, chỗ các vùng ranh chồng nhau tính một lần */
  dienTich: number;
  soVung: number;
  chongRanh: number;
  soVungSua: number;
  xa: { ten: string; dienTich: number }[];
  ngoaiXa: number;
  nguon: KetQuaNguon[];
  ghiChu: string[];
  /** đối chiếu hàng loạt: ranh này không tính được (các ranh khác vẫn tính) */
  loi?: string;
}

const dt = (g: Hinh) => g.getArea();
/** Mảnh vụn dưới ngưỡng này (m²) là sai số số học khi cắt, không phải lô thật. */
const VUN = 1e-3;

export function vungCuaRanh(ds: DoiTuong[]): { g: Hinh | null; so: number; sua: number; tong: number } {
  let sua = 0, tong = 0;
  const v: Hinh[] = [];
  for (const d of ds) {
    if (d.loai !== "vung") continue;
    const r = vungHopLe(d);
    if (r.quaRoi) throw new Error(LOI_RANH_ROI);
    if (!r.g || r.g.isEmpty()) continue;
    if (r.daSua) sua++;
    tong += dt(r.g);
    v.push(r.g);
  }
  return { g: v.length ? chiLay(hopHinh(v), "Polygon") : null, so: v.length, sua, tong };
}

/** Bộ tra cứu dựng một lần, dùng cho nhiều ranh dự án (đối chiếu hàng loạt). */
export function dungNguon(nguon: NguonVao[], xa: XaVao[]) {
  const dungLo = nguon.map((n) => {
    const lo = n.lo.map((l) => ({ l, g: undefined as Hinh | null | undefined, sua: false, hong: false }));
    return { n, lo, tim: boChiMuc(n.lo.map((l) => (l.d.loai === "diem" ? l.d.toaDo : vanhCua(l.d).flat()))) };
  });
  const vungXa = xa.map((x) => ({ ten: x.ten, g: vungCuaRanh(x.doiTuong).g })).filter((x): x is { ten: string; g: Hinh } => !!x.g);
  return (ten: string, ranh: DoiTuong[]): KetQuaHienTrang => {
    const r = vungCuaRanh(ranh);
    if (!r.g) throw new Error(`Ranh "${ten}" không có vùng nào tính được diện tích.`);
    const P = r.g, giaoP = giaoVoiRanh(P), tong = dt(P), ghiChu: string[] = [];
    if (r.sua) ghiChu.push(`${r.sua} vùng ranh tự cắt đã được làm hợp lệ trên bản sao trước khi tính.`);
    const phanXa = vungXa.map((x) => ({ ten: x.ten, g: P.getEnvelopeInternal().intersects(x.g.getEnvelopeInternal()) ? chiLay(giaoHinh(P, x.g), "Polygon") : null })).filter((x) => x.g && dt(x.g) > VUN) as { ten: string; g: Hinh }[];
    phanXa.sort((a, b) => dt(b.g) - dt(a.g));
    const ngoaiXa = vungXa.length ? Math.max(0, tong - phanXa.reduce((s, x) => s + dt(x.g), 0)) : 0;
    const motXa = phanXa.length === 1 && ngoaiXa < VUN * 10;
    const khungP = (() => {
      const c = P.getCoordinates();
      let a = Infinity, b = Infinity, d = -Infinity, e = -Infinity;
      for (const p of c) (a = Math.min(a, p.x)), (b = Math.min(b, p.y)), (d = Math.max(d, p.x)), (e = Math.max(e, p.y));
      return [a, b, d, e] as [number, number, number, number];
    })();
    const daHop = new Map<string, number>();
    const kq = dungLo.map(({ n, lo, tim }): KetQuaNguon => {
      const nhom = new Map<string, NhomHT & { ma: Set<string> }>(), bangLo = new Map<string, LoHT & { xaDt: Record<string, number> }>(), manh: DoiTuong[] = [], phan: Hinh[] = [];
      let sua = 0, soDiem = 0, hong = 0;
      for (const i of tim(khungP)) {
        const x = lo[i]!;
        // Đối tượng điểm (điểm mỏ chưa có ranh): đếm và liệt kê, không có diện tích
        if (x.l.d.loai === "diem") {
          const { l } = x, vt = l.d.toaDo[0]!;
          if (!diemThuocVung(vt, P)) continue;
          soDiem++;
          const k = `${l.khoa}|diem`, h = nhom.get(k) ?? nhom.set(k, { khoa: k, nhan: `${l.nhan} (điểm, không có ranh)`, mau: l.mau, soLo: 0, dienTich: 0, theoXa: {}, ma: new Set() }).get(k)!;
          h.ma.add(l.maLo);
          const oXa = phanXa.find((q) => diemThuocVung(vt, q.g))?.ten;
          bangLo.set(l.maLo, { nhan: l.d.nhan ?? "", nhom: h.nhan, xa: oXa ?? "", trong: 0, ca: 0, thuocTinh: Object.fromEntries(n.cot.filter((c) => l.d.thuocTinh[c] !== undefined).map((c) => [c, l.d.thuocTinh[c]!])), xaDt: oXa ? { [oXa]: 0 } : {} });
          continue;
        }
        if (x.g === undefined) {
          const v = vungHopLe(x.l.d);
          x.g = v.g;
          x.sua = v.daSua;
          x.hong = !!v.quaRoi;
        }
        if (x.hong) hong++;
        if (!x.g) continue;
        const g = chiLay(giaoP(x.g), "Polygon"), a = dt(g);
        if (a <= VUN) continue;
        if (x.sua) sua++;
        phan.push(g);
        const { l } = x, h = nhom.get(l.khoa) ?? nhom.set(l.khoa, { khoa: l.khoa, nhan: l.nhan, mau: l.mau, soLo: 0, dienTich: 0, theoXa: {}, ma: new Set() }).get(l.khoa)!;
        h.dienTich += a;
        h.ma.add(l.maLo);
        const b = bangLo.get(l.maLo) ?? bangLo.set(l.maLo, { nhan: l.d.nhan ?? "", nhom: l.nhan, xa: "", trong: 0, ca: 0, thuocTinh: Object.fromEntries(n.cot.filter((c) => l.d.thuocTinh[c] !== undefined).map((c) => [c, l.d.thuocTinh[c]!])), xaDt: {} }).get(l.maLo)!;
        b.trong += a;
        const chia = motXa ? [{ ten: phanXa[0]!.ten, s: a }] : phanXa.map((q) => ({ ten: q.ten, s: q.g.getEnvelopeInternal().intersects(g.getEnvelopeInternal()) ? dt(chiLay(giaoHinh(q.g, g), "Polygon")) : 0 }));
        for (const c of chia) if (c.s > VUN) (h.theoXa[c.ten] = (h.theoXa[c.ten] ?? 0) + c.s), (b.xaDt[c.ten] = (b.xaDt[c.ten] ?? 0) + c.s);
        const mieng = cacPhan(g, "Polygon").filter((p) => dt(p) > VUN).map((p) => tachVung(p)!);
        if (mieng.length) manh.push({ id: taoId(), loai: "vung", ...hinhTuPhan(mieng), ...(l.d.nhan ? { nhan: l.d.nhan } : {}), thuocTinh: { loai: l.nhan, ...b.thuocTinh, dien_tich_m2: Math.round(a * 100) / 100 } });
      }
      // diện tích cả lô: cộng mọi phần của lô (kể cả phần không chạm ranh)
      if (bangLo.size) for (const x of lo) {
        const b = bangLo.get(x.l.maLo);
        if (!b || x.l.d.loai === "diem") continue;
        if (x.g === undefined) x.g = vungHopLe(x.l.d).g;
        if (x.g) b.ca += dt(x.g);
      }
      if (sua) ghiChu.push(`${n.ten}: ${sua} vùng tự cắt trong dữ liệu nguồn đã được làm hợp lệ trên bản sao.`);
      if (hong) ghiChu.push(loiQuaRoi(n.ten, hong));
      if (soDiem) ghiChu.push(`${n.ten}: có ${soDiem} điểm nằm trong ranh. Dữ liệu chỉ có tọa độ điểm, không có ranh khu vực nên không tính được diện tích.`);
      const cong = phan.reduce((s, g) => s + dt(g), 0), khoaHop = [...bangLo.keys()].sort().join("\n");
      // hai bản đồ dựng từ cùng các lô (vd. 3 loại rừng và hiện trạng rừng của một gói) dùng chung phép gộp — phép tốn thời gian nhất
      const phu = daHop.get(khoaHop) ?? (phan.length ? Math.min(tong, dt(hopHinh(phan))) : 0);
      daHop.set(khoaHop, phu);
      return {
        ma: n.ma, ten: n.ten, moTa: n.moTa, cot: n.cot, phu, khong: soDiem && !phan.length ? 0 : Math.max(0, tong - phu), chong: Math.max(0, cong - phu), manh,
        nhom: [...nhom.values()].map(({ ma, ...h }) => ({ ...h, soLo: ma.size })).sort((a, b) => b.dienTich - a.dienTich),
        lo: [...bangLo.values()].map(({ xaDt, ...b }) => ({ ...b, xa: Object.entries(xaDt).sort((p, q) => q[1] - p[1]).map(([t]) => t).join("; ") })).sort((a, b) => b.trong - a.trong),
      };
    });
    return { ten, dienTich: tong, soVung: r.so, chongRanh: Math.max(0, r.tong - tong), soVungSua: r.sua, xa: phanXa.map((x) => ({ ten: x.ten, dienTich: dt(x.g) })), ngoaiXa, nguon: kq, ghiChu };
  };
}

export interface OBienDong { dienTich: number; so: number }
export interface KetQuaBienDong {
  truoc: string;
  sau: string;
  /** loại ở bản đồ trước (hàng), bản đồ sau (cột); KHONG_CO khi bản đồ kia không có dữ liệu */
  hang: string[];
  cot: string[];
  o: Record<string, Record<string, OBienDong>>;
  /** hai bản đồ đều có dữ liệu và cùng tên loại / khác tên loại (m²) */
  giu: number;
  doi: number;
  /** chỉ một bản đồ có dữ liệu (m²) */
  lech: number;
  manh: DoiTuong[];
  ghiChu: string[];
}
export const KHONG_CO = "Không có dữ liệu";

/**
 * Bảng chuyển đổi giữa hai bản đồ đã cắt theo cùng ranh (kết quả của `dungNguon`): diện tích từ loại A sang loại B.
 * "Giữ nguyên" = tên loại ở hai bản đồ trùng nhau từng chữ; hai bản đồ phân loại khác nhau thì chỉ nên đọc bảng chuyển đổi.
 */
export function bienDong(truoc: KetQuaNguon, sau: KetQuaNguon): KetQuaBienDong {
  type M = { loai: string; g: Hinh };
  const doc = (n: KetQuaNguon): M[] => n.manh.flatMap((d) => { const g = vungHopLe(d).g; return g && !g.isEmpty() ? [{ loai: String(d.thuocTinh.loai), g }] : []; });
  const A = doc(truoc), B = doc(sau), khung = (g: Hinh) => { const e = g.getEnvelopeInternal(); return [e.getMinX(), e.getMinY(), e.getMaxX(), e.getMaxY()] as [number, number, number, number]; };
  const goc = (g: Hinh): [number, number][] => { const k = khung(g); return [[k[0], k[1]], [k[2], k[3]]]; };
  const tim = boChiMuc(B.map((b) => goc(b.g))), chamB = B.map(() => [] as Hinh[]), congB = B.map(() => 0);
  const o: KetQuaBienDong["o"] = {}, manh: DoiTuong[] = [];
  let giu = 0, doi = 0, lech = 0;
  const them = (a: string, b: string, g: Hinh) => {
    const v = chiLay(g, "Polygon"), s = dt(v);
    if (s <= VUN) return 0;
    const x = ((o[a] ??= {})[b] ??= { dienTich: 0, so: 0 });
    x.dienTich += s;
    x.so++;
    if (a === KHONG_CO || b === KHONG_CO) lech += s;
    else if (a === b) giu += s;
    else doi += s;
    const mieng = cacPhan(v, "Polygon").filter((p) => dt(p) > VUN).map((p) => tachVung(p)!);
    if (mieng.length) manh.push({ id: taoId(), loai: "vung", ...hinhTuPhan(mieng), thuocTinh: { bien_dong: a === b ? "Giữ nguyên" : `${a} → ${b}`, loai_truoc: a, loai_sau: b, dien_tich_m2: Math.round(s * 100) / 100 } });
    return s;
  };
  // lô chồng nhau trong một bản đồ làm tổng các giao lớn hơn thật → phần còn lại phải trừ hình, không trừ số
  const conLai = (g: Hinh, cong: number, ds: Hinh[], chong: number) => (!ds.length ? g : chong <= 0.01 && dt(g) - cong <= VUN ? null : truHinh(g, hopHinh(ds)));
  for (const a of A) {
    const cham: Hinh[] = [];
    let cong = 0;
    for (const i of tim(khung(a.g))) {
      const b = B[i]!, s = them(a.loai, b.loai, giaoHinh(a.g, b.g));
      if (!s) continue;
      cong += s;
      congB[i]! += s;
      cham.push(b.g);
      chamB[i]!.push(a.g);
    }
    const c = conLai(a.g, cong, cham, sau.chong);
    if (c) them(a.loai, KHONG_CO, c);
  }
  B.forEach((b, i) => { const c = conLai(b.g, congB[i]!, chamB[i]!, truoc.chong); if (c) them(KHONG_CO, b.loai, c); });
  const cuoi = (ds: string[]) => [...ds.filter((x) => x !== KHONG_CO), ...(ds.includes(KHONG_CO) ? [KHONG_CO] : [])];
  const tt = (n: KetQuaNguon) => n.nhom.map((x) => x.nhan);
  const coCot = new Set(Object.values(o).flatMap((h) => Object.keys(h)));
  return {
    truoc: truoc.ten, sau: sau.ten, o, giu, doi, lech, manh: manh.sort((p, q) => Number(q.thuocTinh.dien_tich_m2) - Number(p.thuocTinh.dien_tich_m2)),
    hang: cuoi([...new Set([...tt(truoc), KHONG_CO])].filter((x) => o[x])), cot: cuoi([...new Set([...tt(sau), KHONG_CO])].filter((x) => coCot.has(x))),
    ghiChu: [truoc, sau].filter((n) => n.chong > 0.05).map((n) => `Các lô của "${n.ten}" chồng nhau ${n.chong.toFixed(1).replace(".", ",")} m² trong ranh; phần chồng được tính ở mỗi lô nên tổng bảng lớn hơn diện tích thật.`),
  };
}
