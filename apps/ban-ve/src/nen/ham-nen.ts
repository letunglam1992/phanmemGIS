/**
 * Các hàm chạy ở luồng nền (nen.worker.ts) — cũng gọi trực tiếp được khi không có Worker (kiểm thử Node).
 */
import { nhapTep } from "../loi/nhap/tep";
import { docLopMif } from "../loi/nhap/gdal-mapinfo";
import { chuanBiPhanTich } from "../loi/phan-tich/chuan-bi";
import { phanTichChongLan, type TuyChonPhanTich } from "../loi/phan-tich/chong-lan";
import { hamDoi, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { dungHinh, loiHinh } from "../loi/phan-tich/hinh-hoc";
import { chonHePhanTich, doiHeDoiTuong } from "../loi/phan-tich/chuan-bi";
import { kiemTraHinh, suaHinh, type TuyChonKiemTra } from "../loi/phan-tich/kiem-tra-hinh";
import { duongThanhVung, xuLyKhongGian, type TuyChonXuLy } from "../loi/phan-tich/xu-ly";
import { chuoiProj, laHeDiaLy } from "../loi/he-toa-do";
import { dienTichVanh, type DoiTuong, type LopDuLieu } from "../loi/kieu";
import { chieuPhang } from "./chieu";
import { rungCsvDonVi, rungDoiChieu, rungDungLop, rungGanSoBo, rungLietKeDonVi, rungTongHopRanh, rungPhanLoai, rungPhanTich, rungTim } from "../loi/rung/nen-rung";
import type { CauHinhRung, KetQuaRung } from "../loi/rung/phan-tich";
import type { DoiChieuHinhHoc, ThongTinBaoCaoRung } from "../loi/rung/bao-cao-rung";

/** Các lớp cùng một hệ phẳng → tính ngay trên hệ đó (không đổi tọa độ); khác → hệ làm việc của dự án. */
function heTinh(ds: LopDuLieu[], heDuAn: HeToaDo | null): HeToaDo {
  const h = ds[0]?.he;
  return h && !laHeDiaLy(h) && ds.every((l) => l.he && chuoiProj(l.he) === chuoiProj(h)) ? h : chonHePhanTich(ds, heDuAn);
}
const theoHe = (l: LopDuLieu, he: HeToaDo) => (chuoiProj(l.he!) === chuoiProj(he) ? l.doiTuong : doiHeDoiTuong(l.doiTuong, l.he!, he));

export const HAM = {
  /** Mã các vùng tự cắt/không hợp lệ: diện tích tính theo đỉnh của chúng không dùng được. */
  vungHong(doiTuong: DoiTuong[]) {
    return doiTuong.filter((d) => d.loai === "vung" && ((g) => !g || loiHinh(g))(dungHinh(d))).map((d) => d.id);
  },
  kiemTraLop(lop: LopDuLieu, heDuAn: HeToaDo | null, tc: TuyChonKiemTra) {
    const he = heTinh([lop], heDuAn);
    return { he, ...kiemTraHinh(theoHe(lop, he), tc) };
  },
  /** Bản sao đã sửa, giữ hệ của lớp. */
  suaLopHinh(doiTuong: DoiTuong[], he: HeToaDo | null, saiSo: number) {
    return suaHinh(doiTuong, saiSo, !!he && laHeDiaLy(he));
  },
  xuLyLop(a: LopDuLieu, b: LopDuLieu | null, heDuAn: HeToaDo | null, tc: Omit<TuyChonXuLy, "phep"> & { phep: TuyChonXuLy["phep"] | "khep"; khepDuong: number | null }) {
    const he = heTinh(b ? [a, b] : [a], heDuAn);
    const ghiChu: string[] = [];
    const lay = (l: LopDuLieu, ten: string) => {
      const ds = theoHe(l, he);
      if (tc.khepDuong === null) return { ds, soDoi: 0 };
      const r = duongThanhVung(ds, tc.khepDuong);
      if (r.soDoi) ghiChu.push(`${r.soDoi} đường khép kín của lớp "${ten}" được coi là vùng.`);
      return { ds: r.doiTuong, soDoi: r.soDoi };
    };
    const A = lay(a, a.ten);
    if (tc.phep === "khep") {
      const dt = A.ds.filter((d) => d.loai === "vung").reduce((s, d) => s + dienTichVanh(d.toaDo) - (d.lo ?? []).reduce((x, v) => x + dienTichVanh(v), 0), 0);
      return { he, doiTuong: A.soDoi ? A.ds : [], dienTichVao: 0, dienTichRa: dt, ghiChu };
    }
    const B = b ? lay(b, b.ten) : null;
    const r = xuLyKhongGian({ ten: a.ten, doiTuong: A.ds }, B ? { ten: b!.ten, doiTuong: B.ds } : null, { ...tc, phep: tc.phep });
    return { he, ...r, ghiChu: [...ghiChu, ...r.ghiChu] };
  },
  nhapTep,
  docLopMif,
  chieuPhang,
  /** Chuẩn bị (đưa các lớp về hệ phân tích chung) rồi phân tích chồng lấn — cả hai chạy nền.
   *  Phạm vi khoanh trên bản đồ gửi dạng kinh/vĩ độ, đổi sang hệ phân tích tại đây. */
  phanTichLop(dsLop: LopDuLieu[], heDuAn: HeToaDo | null, tuyChon: Omit<TuyChonPhanTich, "phamVi">, phamViLonLat: [number, number][] | null) {
    const cb = chuanBiPhanTich(dsLop, heDuAn);
    const phamVi = phamViLonLat ? phamViLonLat.map(hamDoi(WGS84, cb.he)) : null;
    return { he: cb.he, phamVi, ...phanTichChongLan(cb.lop, { ...tuyChon, phamVi }) };
  },
  rungPhanTich,
  rungPhanLoai,
  rungDungLop,
  rungTim,
  rungDoiChieu,
  rungLietKeDonVi,
  rungCsvDonVi,
  rungGanSoBo,
  rungTongHopRanh,
  async rungBaoCao(kq: KetQuaRung, ch: CauHinhRung, tt: ThongTinBaoCaoRung, hh: DoiChieuHinhHoc | null) {
    const { xuatBaoCaoRung } = await import("../loi/rung/bao-cao-rung");
    return xuatBaoCaoRung(kq, ch, tt, hh);
  },
};
export type HamNen = typeof HAM;

