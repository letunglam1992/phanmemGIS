/**
 * Các hàm chạy ở luồng nền (nen.worker.ts) — cũng gọi trực tiếp được khi không có Worker (kiểm thử Node).
 */
import type { Khoi } from "../loi/xuat/docx";
import type { RanhMa } from "../loi/phan-tich/vi-tri-xa";
import { nhapTep } from "../loi/nhap/tep";
import { docLopMif } from "../loi/nhap/gdal-mapinfo";
import { chuanBiPhanTich } from "../loi/phan-tich/chuan-bi";
import { phanTichChongLan, type TuyChonPhanTich } from "../loi/phan-tich/chong-lan";
import { hamDoi, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { dungHinh, loiHinh } from "../loi/phan-tich/hinh-hoc";
import { chonHePhanTich, doiHeDoiTuong } from "../loi/phan-tich/chuan-bi";
import { kiemTraHinh, suaHinh, type TuyChonKiemTra } from "../loi/phan-tich/kiem-tra-hinh";
import { duongThanhVung, tachPhan, xuLyKhongGian, type TuyChonXuLy } from "../loi/phan-tich/xu-ly";
import { chuoiProj, laHeDiaLy } from "../loi/he-toa-do";
import type { KetQuaThua } from "../loi/gia-dat/tinh-tien";
import type { BangDo, DangTep } from "../loi/xuat/toa-do-thua";
import type { ThongTinTien } from "../loi/xuat/tien-dat-xuat";
import { cacPhanVung, dienTichDoiTuong, type DoiTuong, type LopDuLieu } from "../loi/kieu";
import { chieuPhang } from "./chieu";
import type { PhieuVao } from "./phieu-nen";
import type { DuAnDanhMuc } from "../loi/danh-muc";
import type { ChonNguon, RanhVao, RanhXa } from "./hien-trang-nen";
import type { KetQuaBienDong, KetQuaHienTrang, KetQuaNguon } from "../loi/phan-tich/hien-trang";
import type { ThongTinHT } from "../loi/xuat/bao-cao-hien-trang";
import type { DongThuHoi, KetQuaSoRanh, KetQuaThuHoi, TuyChonThuHoi } from "../loi/phan-tich/thu-hoi";
import type { ThongTinThu } from "../loi/xuat/thu-hoi-excel";
import type { KetQuaBanVe, KetQuaDoiChieu } from "../loi/phan-tich/chi-tieu";
import type { ThongTinCt } from "../loi/xuat/chi-tieu-xuat";
import type { AnhExcel } from "../loi/xuat/anh-thua";
import type { Khu, TuyChonSoDo } from "../loi/xuat/so-do";
import type { AnhNenIn, TuyChonIn } from "../loi/xuat/ban-in";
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
  xuLyLop(a: LopDuLieu, b: LopDuLieu | null, heDuAn: HeToaDo | null, tc: Omit<TuyChonXuLy, "phep"> & { phep: TuyChonXuLy["phep"] | "khep" | "tach-phan"; khepDuong: number | null }) {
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
      const dt = A.ds.reduce((s, d) => s + dienTichDoiTuong(d), 0);
      return { he, doiTuong: A.soDoi ? A.ds : [], dienTichVao: 0, dienTichRa: dt, ghiChu };
    }
    if (tc.phep === "tach-phan") {
      const r = tachPhan(A.ds), dt = A.ds.reduce((s, d) => s + dienTichDoiTuong(d), 0);
      return { he, doiTuong: r.soDoi ? r.doiTuong : [], dienTichVao: dt, dienTichRa: r.doiTuong.reduce((s, d) => s + dienTichDoiTuong(d), 0), ghiChu: [`Tách ${r.soDoi} vùng nhiều phần.`] };
    }
    const B = b ? lay(b, b.ten) : null;
    const r = xuLyKhongGian({ ten: a.ten, doiTuong: A.ds }, B ? { ten: b!.ten, doiTuong: B.ds } : null, { ...tc, phep: tc.phep });
    return { he, ...r, ghiChu: [...ghiChu, ...r.ghiChu] };
  },
  nhapTep,
  docLopMif,
  chieuPhang,
  /** Hiện trạng một hay nhiều dự án; gói theo xã đọc thẳng từ IndexedDB trong luồng nền. */
  async hienTrang(ranh: RanhVao[], heRanh: HeToaDo, he: HeToaDo, chon: ChonNguon[], ranhXa: RanhXa[]) {
    const [{ tinhHienTrang }, k] = await Promise.all([import("./hien-trang-nen"), import("../giao-dien/kho-rung")]);
    return tinhHienTrang(ranh, heRanh, he, chon, ranhXa, { cacGoi: k.docCacGoiRung, xa: k.docXaRung });
  },
  /** Phiếu kiểm tra nhanh một vị trí. */
  async phieu(v: PhieuVao, ranhXa: RanhXa[], dm: DuAnDanhMuc[]) {
    const [{ tinhPhieu }, k] = await Promise.all([import("./phieu-nen"), import("../giao-dien/kho-rung")]);
    return tinhPhieu(v, ranhXa, dm, { cacGoi: k.docCacGoiRung, xa: k.docXaRung });
  },
  async soLieuRanh(ds: DoiTuong[], he: HeToaDo, heTinh: HeToaDo) {
    return (await import("./phieu-nen")).soLieuRanh(ds, he, heTinh);
  },
  async doiChieuDanhMuc(ds: DoiTuong[], he: HeToaDo, heTinh: HeToaDo, dm: DuAnDanhMuc[]) {
    return (await import("./phieu-nen")).doiChieuDanhMuc(ds, he, heTinh, dm);
  },
  /** Mọi mỏ khoáng sản trong các gói đã nạp. */
  async danhSachMo() {
    const [{ danhSachMo }, k] = await Promise.all([import("./mo-nen"), import("../giao-dien/kho-rung")]);
    return danhSachMo({ cacGoi: k.docCacGoiRung, xa: k.docXaRung });
  },
  async hienTrangExcel(kq: KetQuaHienTrang, tt: ThongTinHT) {
    return (await import("../loi/xuat/bao-cao-hien-trang")).xuatHienTrangExcel(kq, tt);
  },
  async hangLoatExcel(kq: KetQuaHienTrang[], tt: ThongTinHT) {
    return (await import("../loi/xuat/bao-cao-hien-trang")).xuatHangLoatExcel(kq, tt);
  },
  async bienDong(truoc: KetQuaNguon, sau: KetQuaNguon) {
    return (await import("../loi/phan-tich/hien-trang")).bienDong(truoc, sau);
  },
  async bienDongExcel(ten: string, kq: KetQuaBienDong, moTa: [string, string], dienTich: number, tt: ThongTinHT) {
    return (await import("../loi/xuat/bao-cao-hien-trang")).xuatBienDongExcel(ten, kq, moTa, dienTich, tt);
  },
  /** Lớp nằm ở xã nào (`ranh`: các xã có thể chạm). */
  /** Tên xã của từng đối tượng, xã chiếm nhiều diện tích đứng trước; bỏ phần dưới 0,1%. */
  async xaTungDoiTuong(ds: DoiTuong[], he: HeToaDo, ranh: RanhMa[]): Promise<[string, string][]> {
    const { khungWgs84, viTriXa, xaGanKhung } = await import("../loi/phan-tich/vi-tri-xa");
    return ds.map((d) => {
      const k = khungWgs84([d], he), gan = k ? xaGanKhung(ranh, k) : [];
      return [d.id, gan.length ? viTriXa([d], he, gan).xa.filter((x) => x.tyLe >= 0.001).map((x) => x.ten).join("; ") : ""];
    });
  },
  async viTriXa(ds: DoiTuong[], he: HeToaDo, ranh: RanhMa[]) {
    return (await import("../loi/phan-tich/vi-tri-xa")).viTriXa(ds, he, ranh);
  },
  /** Trang in bản đồ: PDF đúng tỷ lệ. */
  async banIn(lop: LopDuLieu[], tc: TuyChonIn, phong: { thuong: Uint8Array; dam: Uint8Array }, nen: AnhNenIn | null) {
    const { xuatBanIn } = await import("../loi/xuat/ban-in");
    return xuatBanIn(lop, tc, phong, nen);
  },
  /** Thống kê thu hồi: thửa × ranh dự án. */
  async thuHoi(thua: LopDuLieu, ranh: LopDuLieu, heDuAn: HeToaDo | null, tc: TuyChonThuHoi) {
    const he = heTinh([thua, ranh], heDuAn);
    return { he, ...(await import("../loi/phan-tich/thu-hoi")).thongKeThuHoi(theoHe(thua, he), theoHe(ranh, he), tc) };
  },
  async soRanh(cu: LopDuLieu, moi: LopDuLieu, thua: LopDuLieu | null, heDuAn: HeToaDo | null, tc: TuyChonThuHoi) {
    const he = heTinh(thua ? [cu, moi, thua] : [cu, moi], heDuAn);
    return { he, ...(await import("../loi/phan-tich/thu-hoi")).soHaiRanh(theoHe(cu, he), theoHe(moi, he), thua ? theoHe(thua, he) : null, tc) };
  },
  async thuHoiExcel(kq: KetQuaThuHoi, tt: ThongTinThu) {
    return (await import("../loi/xuat/thu-hoi-excel")).xuatThuHoiExcel(kq, tt);
  },
  async soRanhExcel(kq: KetQuaSoRanh, tt: ThongTinThu & { lopCu: string }) {
    return (await import("../loi/xuat/thu-hoi-excel")).xuatSoRanhExcel(kq, tt);
  },
  async nhapGpmb(dong: DongThuHoi[]) {
    return (await import("../loi/xuat/thu-hoi-excel")).xuatNhapGpmb(dong);
  },
  /** Diện tích từng loại đất trên bản vẽ (cắt theo ranh nếu có). `truong`: cột loại đất, "@nhan" là nhãn. */
  async chiTieu(lop: LopDuLieu, truong: string, ranh: LopDuLieu | null, heDuAn: HeToaDo | null, le: number) {
    const he = heTinh(ranh ? [lop, ranh] : [lop], heDuAn), khep = (l: LopDuLieu) => duongThanhVung(theoHe(l, he), 0.01);
    const v = khep(lop), r = ranh ? khep(ranh) : null, k = (await import("../loi/phan-tich/chi-tieu")).doChiTieu(v.doiTuong.map((d) => ({ loai: String(truong === "@nhan" ? (d.nhan ?? "") : (d.thuocTinh[truong] ?? "")), d })), r && r.doiTuong, le);
    if (v.soDoi) k.ghiChu.unshift(`${v.soDoi} đường khép kín của lớp "${lop.ten}" được coi là vùng.`);
    return { he, ...k };
  },
  async chiTieuExcel(k: KetQuaDoiChieu, bv: KetQuaBanVe, tt: ThongTinCt) {
    return (await import("../loi/xuat/chi-tieu-xuat")).xuatChiTieuExcel(k, bv, tt);
  },
  async chiTieuWord(k: KetQuaDoiChieu, bv: KetQuaBanVe, tt: ThongTinCt) {
    return (await import("../loi/xuat/chi-tieu-xuat")).xuatChiTieuWord(k, bv, tt);
  },
  /** Thửa để tính tiền đất: diện tích đo trên hệ phẳng, hình (để chia lớp chiều sâu), xã chiếm nhiều diện tích nhất. */
  async thuaTinhTien(lop: LopDuLieu, chi: string[] | null, heDuAn: HeToaDo | null, cot: { to: string; thua: string; dt: string }, ranh: RanhMa[]) {
    const he = heTinh([lop], heDuAn), goc = chi ? lop.doiTuong.filter((d) => chi.includes(d.id)) : lop.doiTuong, v = duongThanhVung(theoHe({ ...lop, doiTuong: goc }, he), 0.01).doiTuong;
    const { khungWgs84, viTriXa, xaGanKhung } = await import("../loi/phan-tich/vi-tri-xa"), hong: string[] = [];
    const thua = v.flatMap((d, i) => {
      if (d.loai !== "vung") return [];
      const g = goc[i]!, tt = (c: string) => (c ? String(g.thuocTinh[c] ?? "").trim() : ""), ten = [tt(cot.thua) && `Thửa ${tt(cot.thua)}`, tt(cot.to) && `tờ ${tt(cot.to)}`].filter(Boolean).join(", ") || g.nhan || `Thửa ${i + 1}`;
      if (((h) => !h || loiHinh(h))(dungHinh(d))) return hong.push(ten), [];
      const k = khungWgs84([d], he), gan = k ? xaGanKhung(ranh, k) : [], xa = (gan.length ? viTriXa([d], he, gan).xa : []).filter((x) => x.tyLe >= 0.001).sort((a, b) => b.tyLe - a.tyLe).map((x) => x.ten);
      return [{ id: g.id, ten, dtVe: Number(dienTichDoiTuong(d).toFixed(1)), dtCot: tt(cot.dt), phan: cacPhanVung(d), xa }];
    });
    return { he, thua, hong };
  },
  async doThua(dang: DangTep, b: BangDo, ds: DoiTuong[], coChu: number, anh?: AnhExcel[]) {
    return (await import("../loi/xuat/toa-do-thua")).ghiDoThua(dang, b, ds, coChu, anh);
  },
  async tienDatExcel(ds: KetQuaThua[], tt: ThongTinTien) {
    return (await import("../loi/xuat/tien-dat-xuat")).xuatTienDatExcel(ds, tt);
  },
  async tienDatWord(ds: KetQuaThua[], tt: ThongTinTien, soDo: [string, Khoi[]][] = []) {
    return (await import("../loi/xuat/tien-dat-xuat")).xuatTienDatWord(ds, tt, soDo);
  },
  async soDoPdf(ds: Khu[], tc: TuyChonSoDo, phong: { thuong: Uint8Array; dam: Uint8Array }) {
    return (await import("../loi/xuat/so-do")).xuatSoDoPdf(ds, tc, phong);
  },
  /** Hình các lớp đã đưa về giấy, để vẽ xem trước / ảnh báo cáo. */
  async chuanBiIn(lop: LopDuLieu[], tc: TuyChonIn) {
    const { chuanBiIn } = await import("../loi/xuat/ban-in");
    return chuanBiIn(lop, tc);
  },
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

