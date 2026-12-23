/** Lớp "Bản đồ giá đất": bản sao các thửa đang tính tiền, tô màu theo mức giá; in, chú giải, xuất GIS như mọi lớp khác. */
import { hamDoi, laHeDiaLy, type HeToaDo } from "../he-toa-do";
import { doiVanh, taoId, taoLop, type DoiTuong, type DuAn, type LopDuLieu, type ToaDo } from "../kieu";
import type { BangGia } from "./bang-gia";
import { so, tinhThua, traGia, type TepGiaDat } from "./tinh-tien";

export const TEN_LOP_GIA = "Bản đồ giá đất", CHUA_GIA = "Chưa chọn giá";
/** Nhạt đến đậm theo giá tăng dần. */
const THANG = ["#ffffb2", "#fed976", "#feb24c", "#fd8d3c", "#f03b20", "#bd0026"];

/** Chia các mức giá khác nhau thành tối đa 6 nhóm; mỗi nhóm ghi đúng giá thấp nhất, cao nhất có trong nhóm. */
export function nhomGia(gia: number[]): { min: number; max: number; ten: string; mau: string }[] {
  const v = [...new Set(gia)].sort((a, b) => a - b), n = Math.min(v.length, THANG.length);
  return Array.from({ length: n }, (_, i) => {
    const k = v.slice(Math.round((i * v.length) / n), Math.round(((i + 1) * v.length) / n)), min = k[0]!, max = k[k.length - 1]!;
    return { min, max, ten: min === max ? `${so(min, 0)} đ/m²` : `${so(min, 0)} đến ${so(max, 0)} đ/m²`, mau: THANG[n === 1 ? 2 : Math.round((i * (THANG.length - 1)) / (n - 1))]! };
  });
}

/** `cu`: lớp đã tạo lần trước, giữ mã lớp và độ đục, nét người dùng đã chỉnh. */
export function lopGiaDat(da: Pick<DuAn, "lop" | "tienDat" | "heLamViec">, bg: BangGia, tep: TepGiaDat, cu?: LopDuLieu): LopDuLieu {
  const can = new Map((da.tienDat?.thua ?? []).map((t) => [t.id, t])), ra: { d: DoiTuong; gia: number | null }[] = [];
  const nguon = da.lop.filter((l) => l.id !== cu?.id && l.he && !l.anh && l.doiTuong.some((d) => can.has(d.id)));
  const he: HeToaDo | null = nguon.find((l) => !laHeDiaLy(l.he!))?.he ?? da.heLamViec ?? nguon[0]?.he ?? null;
  if (!he) throw new Error("Chưa có thửa nào lấy từ bản vẽ trong danh sách tính tiền.");
  for (const l of nguon) {
    const f = JSON.stringify(l.he) === JSON.stringify(he) ? null : (hamDoi(l.he!, he) as (p: ToaDo) => ToaDo);
    for (const d of l.doiTuong) {
      const t = can.get(d.id);
      if (!t || d.loai === "diem" || d.loai === "chu") continue;
      const g = traGia(bg, t, "sau");
      let tien: number | null = null;
      try { tien = tinhThua(bg, tep.nghiaVu, tep.phi, t).tong; } catch { /* chưa đủ số liệu: để trống */ }
      const m = f ? doiVanh(d, (v) => v.map((p) => f(p))) : d;
      // đường khép kín là thửa: đổi thành vùng để tô được màu
      ra.push({ gia: g?.gia ?? null, d: { ...m, loai: "vung", id: taoId(), nhan: t.ten, thuocTinh: { ten: t.ten, xa: t.xa === null ? "" : bg.D.xa[t.xa]!, muc_gia: "", gia_dat: g?.gia ?? "", nguon_gia: g ? [g.moTa, ...g.buoc].join("; ") : "", dien_tich_m2: t.dtVe ?? "", tien_du_tru: tien ?? "" } } });
    }
  }
  if (!ra.length) throw new Error("Các thửa trong danh sách không còn trên bản vẽ.");
  ra.sort((a, b) => (a.gia ?? 1e15) - (b.gia ?? 1e15)); // chú giải khi in theo thứ tự xuất hiện
  const nhom = nhomGia(ra.flatMap((x) => (x.gia === null ? [] : [x.gia])));
  for (const x of ra) x.d.thuocTinh.muc_gia = x.gia === null ? CHUA_GIA : nhom.find((n) => x.gia! >= n.min && x.gia! <= n.max)!.ten;
  const moi = taoLop(TEN_LOP_GIA, "ket-qua", he, ra.map((x) => x.d)), kieu = cu?.kieu ?? { ...moi.kieu, mau: "#6d4c41", netDay: 1, doDucNen: 0.7, hienNhan: true };
  return { ...moi, ...(cu ? { id: cu.id, ten: cu.ten } : {}), kieu: { ...kieu, mauTheo: { truong: "muc_gia", bang: { ...Object.fromEntries(nhom.map((n) => [n.ten, n.mau])), [CHUA_GIA]: "#bdbdbd" } } } };
}
