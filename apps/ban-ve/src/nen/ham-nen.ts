/**
 * Các hàm chạy ở luồng nền (nen.worker.ts) — cũng gọi trực tiếp được khi không có Worker (kiểm thử Node).
 */
import { nhapTep } from "../loi/nhap/tep";
import { docLopMif } from "../loi/nhap/gdal-mapinfo";
import { chuanBiPhanTich } from "../loi/phan-tich/chuan-bi";
import { phanTichChongLan, type TuyChonPhanTich } from "../loi/phan-tich/chong-lan";
import { hamDoi, WGS84, type HeToaDo } from "../loi/he-toa-do";
import type { LopDuLieu } from "../loi/kieu";
import { chieuPhang } from "./chieu";
import { rungCsvDonVi, rungDoiChieu, rungDungLop, rungGanSoBo, rungLietKeDonVi, rungTongHopRanh, rungPhanLoai, rungPhanTich, rungTim } from "../loi/rung/nen-rung";
import type { CauHinhRung, KetQuaRung } from "../loi/rung/phan-tich";
import type { DoiChieuHinhHoc, ThongTinBaoCaoRung } from "../loi/rung/bao-cao-rung";

export const HAM = {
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

