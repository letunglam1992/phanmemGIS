/** Nhãn giá đất, tiền dự trù của các thửa trong danh sách tính tiền để hiện trên bản đồ. */
import { hamDoi, WGS84 } from "../he-toa-do";
import type { DuAn, ToaDo } from "../kieu";
import { diemTrongVung } from "../phan-tich/hinh-hoc";
import type { BangGia } from "./bang-gia";
import { so, tinhThua, traGia, type TepGiaDat } from "./tinh-tien";

export interface NhanGia { lonLat: ToaDo; chu: string }
export function nhanGiaDat(da: Pick<DuAn, "lop" | "tienDat">, bg: BangGia, tep: TepGiaDat): NhanGia[] {
  const td = da.tienDat, hien = td?.hien;
  if (!hien || !td.thua.length) return [];
  const can = new Map(td.thua.map((t) => [t.id, t])), ra: NhanGia[] = [];
  for (const l of da.lop) {
    if (!l.hien || !l.he || l.anh) continue;
    let f: ((p: ToaDo) => ToaDo) | null = null;
    for (const d of l.doiTuong) {
      const t = can.get(d.id);
      if (!t || d.loai === "diem" || d.loai === "chu") continue;
      const dong: string[] = [], g = traGia(bg, t, "sau");
      if (hien !== "tien") dong.push(g ? `${so(g.gia, 0)} đ/m²` : "Chưa chọn giá");
      if (hien !== "gia") try { dong.push(`Dự trù ${so(tinhThua(bg, tep.nghiaVu, tep.phi, t).tong, 0)} đ`); } catch { dong.push("Chưa đủ số liệu"); }
      f ??= hamDoi(l.he, WGS84) as (p: ToaDo) => ToaDo;
      // tính quanh điểm gốc của thửa để không mất số lẻ
      const o = d.toaDo[0]!, ve = (v: ToaDo[]) => v.map((p): ToaDo => [p[0] - o[0], p[1] - o[1]]), p = diemTrongVung(ve(d.toaDo), (d.lo ?? []).map(ve)) ?? [0, 0];
      ra.push({ lonLat: f([p[0] + o[0], p[1] + o[1]]), chu: dong.join("\n") });
    }
  }
  return ra;
}
