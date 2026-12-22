/** Danh sách mỏ khoáng sản toàn tỉnh lấy từ các gói đã nạp (mỗi mỏ một dòng, mỏ nằm ở nhiều xã không lặp). */
import { hamDoi, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { khungBao, type DoiTuong, type ToaDo } from "../loi/kieu";
import { chuDeCua, loSangDoiTuong } from "../loi/rung/goi-du-lieu";
import type { KhoGoi } from "./hien-trang-nen";

export interface MoTim {
  khoa: string; ma: string; ten: string; loai: string; laDiem: boolean;
  /** xã theo tọa độ; không có thì xã ghi trong Biểu */
  xa: string; xaBieu: string;
  dtBieu: number | null; dtTinh: number | null;
  tinhTrang: string; canKt: string; phuLuc: string; muc: string; ghiChu: string;
  /** kinh, vĩ độ tâm khung */
  tam: ToaDo;
  doiTuong: DoiTuong[];
  he: HeToaDo;
}
export async function danhSachMo(kho: KhoGoi): Promise<{ mo: MoTim[]; nguon: string[] }> {
  const m = new Map<string, MoTim>(), nguon: string[] = [];
  for (const g of await kho.cacGoi()) {
    if (!["MA", "TEN", "LOAI_KS"].every((t) => g.truong.includes(t))) continue;
    const cd = chuDeCua(g), f = hamDoi(g.he, WGS84);
    nguon.push(`Gói "${g.tenChuDe ?? cd}" lập ${g.ngayTao.slice(0, 10).split("-").reverse().join("/")} từ tệp ${g.nguon.tep}.`);
    for (const x of g.xa)
      for (const [i, o] of (await kho.xa(cd, x.ma)).entries()) {
        const t = o.thuocTinh, khoa = `${cd}:${t.nguon_stt ?? `${x.ma}-${i}`}`;
        if (m.has(khoa)) continue;
        const dt = loSangDoiTuong([o], khoa, ["TEN"]), k = khungBao(o.phan.flatMap((p) => p[0] ?? []));
        if (!dt.length || !k) continue;
        const s = (c: string) => String(t[c] ?? "").trim(), so = (c: string) => (typeof t[c] === "number" ? (t[c] as number) : null);
        m.set(khoa, { khoa, ma: s("MA"), ten: s("TEN"), loai: s("LOAI_KS") || "Không ghi", laDiem: dt[0]!.loai === "diem", xa: s("XA_TOADO") || s("XA_BIEU"), xaBieu: s("XA_BIEU"), dtBieu: so("DT_BIEU"), dtTinh: so("DT_TINH"), tinhTrang: s("TINH_TRANG"), canKt: s("CAN_KT"), phuLuc: s("PHU_LUC"), muc: s("MUC"), ghiChu: s("GHI_CHU"), tam: f([(k[0] + k[2]) / 2, (k[1] + k[3]) / 2]), doiTuong: dt, he: g.he });
      }
  }
  return { mo: [...m.values()].sort((a, b) => a.ma.localeCompare(b.ma, "vi", { numeric: true })), nguon };
}
