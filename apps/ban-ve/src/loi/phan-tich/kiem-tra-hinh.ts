/**
 * Kiểm tra lỗi hình học, topology trong một lớp và sửa các lỗi máy sửa được (ra lớp MỚI, lớp gốc giữ nguyên).
 * Lớp vào phải ở hệ phẳng mét. Chỉ phát hiện, không tự kết luận đúng/sai về pháp lý ranh thửa: chồng lấn, khe hở giữa các vùng
 * chỉ báo vị trí và diện tích để người dùng xử lý theo hồ sơ.
 */
import STRtree from "jsts/org/locationtech/jts/index/strtree/STRtree.js";
import { cacPhan, dungHinh, giaoHinh, hopHinh, lamHopLe, loiHinh, quaRoi, tachVung, type Hinh } from "./hinh-hoc";
import { cacPhanVung, dienTichDoiTuong, dienTichVanh, hinhTuPhan, taoId, vanhCua, type DoiTuong, type ToaDo } from "../kieu";

export type LoaiLoi = "TOA_DO_HONG" | "TU_CAT" | "THIEU_DINH" | "TRUNG_DOI_TUONG" | "DINH_TRUNG" | "GAI" | "VUNG_NHO" | "DUONG_HO" | "CHONG_TRONG_LOP" | "KHE_HO";

export const TEN_LOI: Record<LoaiLoi, string> = {
  TOA_DO_HONG: "Tọa độ hỏng",
  TU_CAT: "Vùng tự cắt / không hợp lệ",
  THIEU_DINH: "Thiếu đỉnh",
  TRUNG_DOI_TUONG: "Đối tượng trùng lặp",
  DINH_TRUNG: "Đỉnh trùng liên tiếp",
  GAI: "Gai (cạnh quay ngược)",
  VUNG_NHO: "Vùng quá nhỏ",
  DUONG_HO: "Đường gần khép kín nhưng hở",
  CHONG_TRONG_LOP: "Hai vùng trong lớp chồng nhau",
  KHE_HO: "Khe hở giữa các vùng",
};
/** Lỗi máy sửa được khi tạo lớp đã sửa. */
export const SUA_DUOC: LoaiLoi[] = ["TOA_DO_HONG", "TU_CAT", "THIEU_DINH", "TRUNG_DOI_TUONG", "DINH_TRUNG", "GAI"];

export interface LoiHinhHoc {
  loai: LoaiLoi;
  /** Id đối tượng (rỗng với khe hở). */
  dt: string;
  nhan: string;
  taiDiem: ToaDo | null;
  /** m² (chồng, khe, vùng nhỏ) hoặc m (độ hở). */
  giaTri?: number;
  moTa: string;
}

export interface TuyChonKiemTra {
  /** Đỉnh cách nhau không quá mức này coi là trùng; đường hở không quá 100 lần mức này coi là gần khép kín (m). */
  saiSo: number;
  /** Vùng nhỏ hơn mức này bị báo; 0 = không xét (m²). */
  vungNho: number;
  /** Diện tích chồng nhỏ hơn mức này coi là sai số (m²). */
  chongToiThieu: number;
  /** Khe hở lớn hơn mức này coi là lỗ thật (đường, sông, đất ngoài đo vẽ), không báo; 0 = không tìm khe (m²). */
  kheToiDa: number;
}
export const TUY_CHON_KIEM_TRA: TuyChonKiemTra = { saiSo: 0.001, vungNho: 1, chongToiThieu: 0.01, kheToiDa: 100 };

export interface KetQuaKiemTra {
  loi: LoiHinhHoc[];
  theoLoai: Partial<Record<LoaiLoi, number>>;
  soDoiTuong: number;
  ghiChu: string[];
  thoiGianMs: number;
}

const f = (v: number, d = 2) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const ten = (d: DoiTuong) => String(d.nhan || d.thuocTinh.ten || (d.thuocTinh.ban_ghi !== undefined ? `bản ghi ${d.thuocTinh.ban_ghi}` : d.id));
const kc = (a: ToaDo, b: ToaDo) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const hong = (d: DoiTuong) => !d.toaDo.length || vanhCua(d).some((v) => v.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1])));

/** Khóa hình không phụ thuộc đỉnh bắt đầu, chiều vẽ. tp: số chữ số thập phân khi so (mét: 4 = 0,1 mm; độ: 9 ≈ 0,1 mm). */
function khoaHinh(d: DoiTuong, tp = 4): string {
  const chu = (v: ToaDo[]) => v.map((p) => `${p[0].toFixed(tp)} ${p[1].toFixed(tp)}`);
  const v = chu(d.toaDo);
  const xoay = (a: string[]) => {
    let m = 0;
    for (let i = 1; i < a.length; i++) if (a[i]! < a[m]!) m = i;
    return [...a.slice(m), ...a.slice(0, m)].join(",");
  };
  if (d.loai === "vung") {
    const vanh = (a: string[]) => [xoay(a), xoay([...a].reverse())].sort()[0]!;
    return `V${cacPhanVung(d).map((p) => `${vanh(chu(p.toaDo))}|${(p.lo ?? []).map((l) => vanh(chu(l))).sort().join(";")}`).sort().join("#")}`;
  }
  return `${d.loai}${[v.join(","), [...v].reverse().join(",")].sort()[0]!}|${d.loai === "chu" ? d.nhan : ""}`;
}

/** Vị trí đỉnh gai: hai cạnh kề quay ngược gần 180° (góc trong < 0,05°). */
function dinhGai(v: ToaDo[], kin: boolean): number[] {
  const n = v.length, kq: number[] = [];
  for (let i = kin ? 0 : 1; i < (kin ? n : n - 1); i++) {
    const a = v[(i - 1 + n) % n]!, b = v[i]!, c = v[(i + 1) % n]!;
    const [x1, y1, x2, y2] = [a[0] - b[0], a[1] - b[1], c[0] - b[0], c[1] - b[1]];
    const l1 = Math.hypot(x1, y1), l2 = Math.hypot(x2, y2);
    if (l1 < 1e-9 || l2 < 1e-9) continue;
    if (x1 * x2 + y1 * y2 > 0 && Math.abs(x1 * y2 - x2 * y1) / (l1 * l2) < 0.00087) kq.push(i);
  }
  return kq;
}

export function kiemTraHinh(ds: DoiTuong[], tuyChon: Partial<TuyChonKiemTra> = {}): KetQuaKiemTra {
  const t0 = Date.now();
  const tc = { ...TUY_CHON_KIEM_TRA, ...tuyChon };
  const loi: LoiHinhHoc[] = [];
  const ghiChu: string[] = [];
  const them = (loai: LoaiLoi, d: DoiTuong | null, taiDiem: ToaDo | null, moTa: string, giaTri?: number) => loi.push({ loai, dt: d?.id ?? "", nhan: d ? ten(d) : "", taiDiem, moTa, ...(giaTri !== undefined ? { giaTri } : {}) });
  const daGap = new Map<string, DoiTuong>();
  const muc: { g: Hinh; d: DoiTuong }[] = [];

  for (const d of ds) {
    if (hong(d)) {
      them("TOA_DO_HONG", d, null, "Có đỉnh trống hoặc không phải số");
      continue;
    }
    const k = khoaHinh(d), cu = daGap.get(k);
    if (cu) {
      them("TRUNG_DOI_TUONG", d, d.toaDo[0]!, `Trùng hình với "${ten(cu)}"`);
      continue;
    }
    daGap.set(k, d);
    if (d.loai === "diem" || d.loai === "chu") continue;
    const kin = d.loai === "vung";
    if (d.toaDo.length < (kin ? 3 : 2)) {
      them("THIEU_DINH", d, d.toaDo[0]!, `Chỉ có ${d.toaDo.length} đỉnh`);
      continue;
    }
    let trung = 0, taiTrung: ToaDo | null = null;
    for (const v of vanhCua(d))
      for (let i = kin ? 0 : 1; i < v.length; i++) if (kc(v[i]!, v[(i - 1 + v.length) % v.length]!) <= tc.saiSo) trung++, (taiTrung ??= v[i]!);
    if (trung) them("DINH_TRUNG", d, taiTrung, `${trung} đỉnh cách đỉnh trước không quá ${f(tc.saiSo, 3)} m`, trung);
    const vGai = vanhCua(d).find((v) => dinhGai(v, kin).length) ?? d.toaDo, gai = dinhGai(vGai, kin);
    if (gai.length) them("GAI", d, vGai[gai[0]!]!, `${gai.length} đỉnh có hai cạnh gấp ngược lên nhau (đỉnh ${gai.slice(0, 5).map((i) => i + 1).join(", ")})`, gai.length);
    if (!kin) {
      const ho = kc(d.toaDo[0]!, d.toaDo[d.toaDo.length - 1]!);
      if (d.toaDo.length >= 4 && ho > 0 && ho <= tc.saiSo * 100) them("DUONG_HO", d, d.toaDo[0]!, `Điểm cuối cách điểm đầu ${f(ho, 3)} m`, ho);
      continue;
    }
    const g0 = dungHinh(d);
    const l = g0 ? loiHinh(g0) : { loai: "không dựng được vùng", taiDiem: d.toaDo[0]! };
    let g = g0;
    if (l) {
      g = lamHopLe(d);
      const cu2 = dienTichDoiTuong(d);
      them("TU_CAT", d, l.taiDiem, `${VIET[l.loai] ?? l.loai}. Diện tích theo đỉnh ${f(cu2)} m²; ${!g && quaRoi(d) ? "đường ranh tự cắt hàng chục nghìn chỗ, hỏng nặng nên không dựng lại được: cần vẽ lại hoặc xóa" : `phần kín sau khi dựng lại ${f(g?.getArea() ?? 0)} m²`}`, g?.getArea() ?? 0);
    }
    if (!g) continue;
    const s = g.getArea();
    if (tc.vungNho > 0 && s < tc.vungNho) them("VUNG_NHO", d, d.toaDo[0]!, `Diện tích ${f(s, 4)} m²`, s);
    muc.push({ g, d });
  }

  // Chồng nhau trong lớp
  const cay = new STRtree();
  muc.forEach((m, i) => cay.insert(m.g.getEnvelopeInternal() as never, i as never));
  muc.forEach((m, i) => {
    const q = cay.query(m.g.getEnvelopeInternal() as never) as unknown as { toArray?: () => number[] } | number[];
    for (const j of Array.isArray(q) ? q : (q.toArray?.() ?? [])) {
      if (j <= i) continue;
      try {
        const g = giaoHinh(m.g, muc[j]!.g), s = g.getArea();
        if (s <= tc.chongToiThieu) continue;
        const c = cacPhan(g, "Polygon").sort((a, b) => b.getArea() - a.getArea())[0]!.getCoordinate()!;
        them("CHONG_TRONG_LOP", m.d, [c.x, c.y], `Chồng ${f(s)} m² với "${ten(muc[j]!.d)}"`, s);
      } catch (e) {
        ghiChu.push(`Không xét được cặp "${ten(m.d)}" – "${ten(muc[j]!.d)}": ${(e as Error).message}`);
      }
    }
  });

  // Khe hở: lỗ nhỏ của hợp mọi vùng, trừ lỗ có sẵn trong một vùng
  if (tc.kheToiDa > 0 && muc.length > 1) {
    if (muc.length > 30_000) ghiChu.push(`Lớp có ${muc.length} vùng (> 30.000): bỏ qua phần tìm khe hở — tách lớp theo xã/tờ rồi kiểm tra lại.`);
    else {
      const loCoSan = new Set(muc.flatMap((m) => cacPhan(m.g, "Polygon").flatMap((p) => tachVung(p)!.lo.map((v) => dienTichVanh(v).toFixed(3)))));
      for (const p of cacPhan(hopHinh(muc.map((m) => m.g)), "Polygon"))
        for (const v of tachVung(p)!.lo) {
          const s = dienTichVanh(v);
          if (s > 1e-6 && s <= tc.kheToiDa && !loCoSan.has(s.toFixed(3))) them("KHE_HO", null, v[0]!, `Khe hở ${f(s, 4)} m² giữa các vùng liền kề`, s);
        }
    }
  }
  const theoLoai: KetQuaKiemTra["theoLoai"] = {};
  for (const l of loi) theoLoai[l.loai] = (theoLoai[l.loai] ?? 0) + 1;
  return { loi, theoLoai, soDoiTuong: ds.length, ghiChu, thoiGianMs: Date.now() - t0 };
}

const VIET: Record<string, string> = {
  "Self-intersection": "Cạnh cắt nhau",
  "Ring Self-intersection": "Vành tự chạm",
  "Hole lies outside shell": "Lỗ nằm ngoài vùng",
  "Holes are nested": "Lỗ lồng nhau",
  "Interior is disconnected": "Lỗ cắt rời phần trong vùng",
  "Duplicate Rings": "Hai vành trùng nhau",
  "Too few distinct points in geometry component": "Thiếu đỉnh khác nhau",
};

export interface KetQuaSua {
  doiTuong: DoiTuong[];
  ghiChu: string[];
  dienTichTruoc: number;
  dienTichSau: number;
}

const dtDt = (d: DoiTuong) => dienTichDoiTuong(d);

/**
 * Bản sao đã sửa: bỏ đỉnh trùng, gai; dựng lại vùng tự cắt (có thể thành vùng nhiều phần); bỏ đối tượng trùng lặp,
 * tọa độ hỏng, thiếu đỉnh. `laDo`: tọa độ là kinh/vĩ độ (sai số vẫn cho bằng mét). Không đụng tới chồng lấn, khe hở, đường hở.
 */
export function suaHinh(ds: DoiTuong[], saiSo = TUY_CHON_KIEM_TRA.saiSo, laDo = false): KetQuaSua {
  if (laDo) saiSo /= 111_320; // độ dài một độ trên xích đạo (m)
  const dem = { hong: 0, trung: 0, dinh: 0, dungLai: 0, mat: 0 };
  const daGap = new Set<string>();
  const kq: DoiTuong[] = [];
  const gon = (v: ToaDo[], kin: boolean): ToaDo[] => {
    let c = v;
    for (let lan = 0; lan < 20; lan++) {
      const r: ToaDo[] = [];
      for (const p of c) if (!r.length || kc(r[r.length - 1]!, p) > saiSo) r.push(p);
      while (kin && r.length > 1 && kc(r[0]!, r[r.length - 1]!) <= saiSo) r.pop();
      // chỉ bỏ gai của vùng: đường thẳng có đoạn quay lại có thể là chủ ý
      const g = kin && r.length > 3 ? dinhGai(r, true) : [];
      const s = g.length ? r.filter((_, i) => i !== g[0]) : r;
      dem.dinh += c.length - s.length;
      if (s.length === c.length) return s;
      c = s;
    }
    return c;
  };
  for (const d of ds) {
    if (hong(d)) { dem.hong++; continue; }
    const k = khoaHinh(d, laDo ? 9 : 4);
    if (daGap.has(k)) { dem.trung++; continue; }
    daGap.add(k);
    if (d.loai === "diem" || d.loai === "chu") { kq.push({ ...d, id: taoId() }); continue; }
    let m: DoiTuong = { ...d, id: taoId(), toaDo: gon(d.toaDo, d.loai === "vung") };
    if (d.loai === "vung") {
      const phan = cacPhanVung(d).map((p) => ({ toaDo: gon(p.toaDo, true), lo: (p.lo ?? []).map((v) => gon(v, true)).filter((v) => v.length >= 3) })).filter((p) => p.toaDo.length >= 3);
      if (!phan.length) { dem.mat++; continue; }
      m = { ...m, toaDo: phan[0]!.toaDo, lo: phan[0]!.lo.length ? phan[0]!.lo : undefined, phanThem: phan.length > 1 ? phan.slice(1).map((p) => ({ toaDo: p.toaDo, ...(p.lo.length ? { lo: p.lo } : {}) })) : undefined };
    }
    if (m.toaDo.length < (d.loai === "vung" ? 3 : 2)) { dem.mat++; continue; }
    if (d.loai === "vung") {
      const g = dungHinh(m);
      if (!g || loiHinh(g)) {
        const h = lamHopLe(m);
        if (!h) { dem.mat++; continue; }
        dem.dungLai++;
        kq.push({ ...m, lo: undefined, phanThem: undefined, ...hinhTuPhan(cacPhan(h, "Polygon").map((p) => tachVung(p)!)) });
        continue;
      }
    }
    kq.push(m);
  }
  const ghiChu = [
    dem.dungLai && `Dựng lại ${dem.dungLai} vùng tự cắt`,
    dem.dinh && `Bỏ ${dem.dinh} đỉnh trùng/gai`,
    dem.trung && `Bỏ ${dem.trung} đối tượng trùng lặp`,
    dem.hong && `Bỏ ${dem.hong} đối tượng có tọa độ hỏng`,
    dem.mat && `Bỏ ${dem.mat} đối tượng không còn diện tích/chiều dài`,
  ].filter((x): x is string => !!x);
  return { doiTuong: kq, ghiChu, dienTichTruoc: ds.filter((d) => !hong(d)).reduce((s, d) => s + dtDt(d), 0), dienTichSau: kq.reduce((s, d) => s + dtDt(d), 0) };
}
