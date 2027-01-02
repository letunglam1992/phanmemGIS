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
import { chuoiProj, laHeDiaLy, tenHe } from "../loi/he-toa-do";
import type { KetQuaThua } from "../loi/gia-dat/tinh-tien";
import type { BangDo, DangTep } from "../loi/xuat/toa-do-thua";
import type { ThongTinTien } from "../loi/xuat/tien-dat-xuat";
import { cacPhanVung, dienTichDoiTuong, type DoiTuong, type DuAn, type LopDuLieu, type ToaDo } from "../loi/kieu";
import type { LopSo } from "../loi/bien-dong/doi-chieu";
import type { Canh } from "../loi/bien-dong/sentinel";
import type { VaoDienThoai } from "../loi/xuat/dien-thoai";
import type { BanDoPdf } from "../loi/rung/bao-cao-rung-pdf";
import type { MoTaLopGoi } from "../loi/rung/goi-du-lieu";
import type { TuyChonBanVe } from "../loi/xuat/chung";
import type { ThongTinBaoCao } from "../loi/xuat/bao-cao";
import type { KetQuaChongLan, ThongKe } from "../loi/phan-tich/chong-lan";
import { chieuPhang } from "./chieu";
import type { NguonKhu, TieuChiKhu } from "./tim-khu-nen";
import type { DoCaoLuoi } from "../loi/phan-tich/tim-khu";
import type { KhaiHoSo, MucHinh, VanBanDoc } from "../loi/ho-so/kiem-dau-vao";
import type { PhieuVao } from "./phieu-nen";
import type { KetQuaQuet, RanhQuet } from "./quet-nen";
import type { VaoChongLan, VaoHienTrang } from "./niem-phong-nen";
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

/** Việc so hai gói đang dở (soGoiMo → soGoiXa từng xã → soGoiXong). */
let dangSoGoi: import("./so-goi-nen").SoGoi | null = null;

/** Việc khoanh vùng biến động đang mở: ảnh đã đọc giữ ở đây để đổi mức chênh không phải tải lại. */
let bienDong: import("./bien-dong-nen").BienDong | null = null;
const dangBienDong = () => {
  if (!bienDong) throw new Error("Ảnh đã đọc không còn trong bộ nhớ. Bấm tìm lại.");
  return bienDong;
};

/** Luồng nền gắn hàm gửi; chạy ngoài Worker (kiểm thử) thì bỏ trống. */
export const kenhTienDo: { gui?: (chu: string) => void } = {};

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
  /** Quét ranh với mọi gói đã nạp (hoặc các chủ đề chỉ định). */
  async quetGoi(ranh: RanhQuet[], he: HeToaDo, tc: { chuDe?: string[]; canManh?: boolean }) {
    const [{ quetGoi }, k] = await Promise.all([import("./quet-nen"), import("../giao-dien/kho-rung")]);
    return quetGoi(ranh, he, tc, { cacGoi: k.docCacGoiRung, xa: k.docXaRung }, (s) => kenhTienDo.gui?.(s));
  },
  /** Vùng biến động nằm trong loại nào của các gói đã nạp và các lớp trong dự án. */
  async doiChieuVung(vung: DoiTuong[], he: HeToaDo, lop: LopSo[]): Promise<KetQuaQuet[]> {
    const [{ quetGoi }, { chiaO, gopO, quetLop }, k] = await Promise.all([import("./quet-nen"), import("../loi/bien-dong/doi-chieu"), import("../giao-dien/kho-rung")]);
    const o = chiaO(vung, he), ds = o.map((x) => x.dt), a = await quetGoi(ds.map((d) => ({ id: d.id, ten: d.id, doiTuong: [d], he })), he, { boKhong: true }, { cacGoi: k.docCacGoiRung, xa: k.docXaRung }, (s) => kenhTienDo.gui?.(s)), b = quetLop(ds, he, lop);
    return gopO(vung, o, a.map((x, i) => ({ ...x, lop: [...x.lop, ...b[i]!.lop] })));
  },
  /** So hai bản của một gói bản đồ: mở hai bên, so từng xã, rồi gộp. Giữ trạng thái ở luồng nền giữa các lần gọi. */
  async soGoiMo(...hai: [cu: { tep: File } | { chuDe: string }, moi: { tep: File } | { chuDe: string }]) {
    const [{ SoGoi }, k, g] = await Promise.all([import("./so-goi-nen"), import("../giao-dien/kho-rung"), import("../loi/rung/goi-du-lieu")]);
    dangSoGoi = null;
    const mo = async (n: (typeof hai)[number]) => {
      if ("tep" in n) {
        const m = g.moGoi(new Uint8Array(await n.tep.arrayBuffer()));
        return { chiMuc: m.chiMuc, xa: async (ma: string) => g.giaiMaXa(m.khoi[ma]!) };
      }
      const chiMuc = (await k.docCacGoiRung()).find((x) => g.chuDeCua(x) === n.chuDe);
      if (!chiMuc) throw new Error("Gói này không còn trong máy.");
      return { chiMuc, xa: (ma: string) => k.docXaRung(n.chuDe, ma) };
    };
    const [cu, moi] = [await mo(hai[0]), await mo(hai[1])];
    dangSoGoi = new SoGoi(cu, moi);
    return { cu: cu.chiMuc, moi: moi.chiMuc, xa: dangSoGoi.xa };
  },
  /** Vùng biến động giữa hai mốc ảnh: mở khu (WGS-84) và tìm ngày ảnh của hai mốc → đọc từng ngày → khoanh. */
  async bienDongMo(vung: ToaDo[][][], moc: [{ nam: number; thang: number[] }, { nam: number; thang: number[] }]) {
    bienDong = null;
    const b = new (await import("./bien-dong-nen")).BienDong(vung);
    const [cu, moi] = await Promise.all(moc.map((m) => b.tim(m.nam, m.thang)));
    bienDong = b;
    return [cu!, moi!] as const;
  },
  async bienDongNgay(moc: 0 | 1, canh: Canh[]) {
    return dangBienDong().docNgay(moc, canh);
  },
  bienDongKhoanh(nguong: number, toiThieu: number, he: HeToaDo, ranh: RanhMa[]) {
    return dangBienDong().khoanh(nguong, toiThieu, he, ranh);
  },
  async bienDongAnh() {
    const b = dangBienDong();
    return { he: b.heAnh, anh: [await b.anh(0), await b.anh(1)] as const };
  },
  /** Bản đồ một khu cho điện thoại: một tệp HTML tự xem, hoặc KMZ có ảnh nền. */
  async dienThoai(dang: "html" | "kmz", v: VaoDienThoai) {
    const m = await import("../loi/xuat/dien-thoai");
    if (dang === "kmz") return m.lapKmz(v);
    const [html, ma] = await Promise.all([import("../dien-thoai/xem.html?raw"), import("../dien-thoai/xem.js?raw")]);
    return m.lapHtml(v, { html: html.default, ma: ma.default });
  },
  bienDongDong() {
    bienDong = null;
  },
  async soGoiXa(ma: string) {
    return dangSoGoi!.soXa(ma);
  },
  async soGoiXong(ranhXa: RanhXa[]) {
    const r = dangSoGoi!.ketThuc(ranhXa);
    dangSoGoi = null;
    return r;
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
  /** Hình các lớp đã đưa về giấy, để vẽ xem trước / ảnh báo cáo. `bot`: bước bỏ đỉnh (mm giấy), chỉ đặt khi xem trước. */
  async chuanBiIn(lop: LopDuLieu[], tc: TuyChonIn, bot?: number) {
    const { chuanBiIn } = await import("../loi/xuat/ban-in");
    return chuanBiIn(lop, tc, bot);
  },
  /** Chuẩn bị (đưa các lớp về hệ phân tích chung) rồi phân tích chồng lấn — cả hai chạy nền.
   *  Phạm vi khoanh trên bản đồ gửi dạng kinh/vĩ độ, đổi sang hệ phân tích tại đây. */
  phanTichLop(dsLop: LopDuLieu[], heDuAn: HeToaDo | null, tuyChon: Omit<TuyChonPhanTich, "phamVi">, phamViLonLat: [number, number][] | null) {
    const cb = chuanBiPhanTich(dsLop, heDuAn);
    const phamVi = phamViLonLat ? phamViLonLat.map(hamDoi(WGS84, cb.he)) : null;
    return { he: cb.he, phamVi, ...phanTichChongLan(cb.lop, { ...tuyChon, phamVi }) };
  },
  /** Tệp niêm phong: số liệu vào, tham số, các bước, kết quả; lập xong tự tính lại để chắc ra đúng số. */
  async niemChongLan(vao: VaoChongLan, tk: ThongKe, tt: { ten: string; he: HeToaDo; moTa: string; phanMem: string }) {
    return (await import("./niem-phong-nen")).niemChongLan(vao, tk, tt);
  },
  async niemHienTrang(vao: VaoHienTrang, kq: KetQuaHienTrang[], tt: { ten: string; phanMem: string; nguonRanh: string }) {
    const [n, k] = await Promise.all([import("./niem-phong-nen"), import("../giao-dien/kho-rung")]);
    return n.niemHienTrang(vao, kq, tt, { cacGoi: k.docCacGoiRung, xa: k.docXaRung });
  },
  /** Các loại của một bản đồ có trong xã, và tìm khu đất theo tiêu chí. */
  async loaiQuanhXa(n: NguonKhu, xa: RanhXa, he: HeToaDo) {
    const [m, k] = await Promise.all([import("./tim-khu-nen"), import("../giao-dien/kho-rung")]);
    return m.loaiQuanhXa(n, xa, he, { cacGoi: k.docCacGoiRung, xa: k.docXaRung });
  },
  async timKhu(xa: RanhXa, he: HeToaDo, tc: TieuChiKhu, cao: DoCaoLuoi | null) {
    const [m, k] = await Promise.all([import("./tim-khu-nen"), import("../giao-dien/kho-rung")]);
    return m.timKhu(xa, he, tc, cao, { cacGoi: k.docCacGoiRung, xa: k.docXaRung });
  },
  async kiemHoSo(muc: MucHinh[], vanBan: VanBanDoc[], hong: { ten: string; loi: string }[], kh: KhaiHoSo, ranh: RanhMa[]) {
    return (await import("../loi/ho-so/kiem-dau-vao")).kiemHoSo(muc, vanBan, hong, kh, ranh);
  },
  async kiemNiem(u8: Uint8Array) {
    return (await import("./niem-phong-nen")).kiemNiem(u8);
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
  async rungBaoCaoPdf(kq: KetQuaRung, ch: CauHinhRung, tt: ThongTinBaoCaoRung, hh: DoiChieuHinhHoc | null, banDo: BanDoPdf[], phong: { thuong: Uint8Array; dam: Uint8Array }) {
    const { xuatBaoCaoRungPdf } = await import("../loi/rung/bao-cao-rung-pdf");
    return xuatBaoCaoRungPdf(kq, ch, tt, hh, banDo, phong);
  },
  /** Các lớp của một xã trong gói đã nạp, tọa độ ở dạng gọn, các lớp chung một kho hình. */
  async giaiXa(chuDe: string, ma: string, lop: { l: MoTaLopGoi; tienTo: string }[]) {
    const [{ docKhoiXa }, { lopXaGon }] = await Promise.all([import("../giao-dien/kho-rung"), import("../loi/rung/goi-du-lieu")]);
    return lopXaGon(await docKhoiXa(chuDe, ma), lop);
  },
  async luuDuAn(da: DuAn) {
    return (await import("../loi/du-an")).ghiDuAn(da);
  },
  async nenKhoi(tho: Uint8Array) {
    return (await import("../loi/du-an")).nenKhoi(tho);
  },
  async moDuAn(u8: Uint8Array) {
    return (await import("../loi/du-an")).docDuAn(u8);
  },
  async bangToaDo(ds: LopDuLieu[], soThapPhan: number) {
    return (await import("../loi/xuat/bao-cao")).xuatBangToaDo(ds, soThapPhan);
  },
  async baoCaoChongLan(dang: "xlsx" | "pdf", kq: KetQuaChongLan[], tk: ThongKe, tt: ThongTinBaoCao, phong: { thuong: Uint8Array; dam: Uint8Array } | null, anh?: Uint8Array) {
    const b = await import("../loi/xuat/bao-cao");
    return dang === "xlsx" ? b.xuatBaoCaoExcel(kq, tk, tt) : b.xuatBaoCaoPdf(kq, tk, tt, phong!, anh);
  },
  /** Bản vẽ CAD hoặc KML/KMZ. `heDich` null: giữ số liệu gốc của lớp (KML luôn đưa về WGS-84). */
  async banVe(dang: DangBanVe, ten: string, lop: LopBanVe[], heDich: HeToaDo | null, tc: TuyChonBanVe, khongDau = false): Promise<Uint8Array> {
    const doi = (l: LopBanVe, den: HeToaDo | null) => (den && l.he && chuoiProj(l.he) !== chuoiProj(den) ? doiHeDoiTuong(l.doiTuong, l.he, den) : l.doiTuong);
    if (dang === "kml" || dang === "kmz") {
      const { ghiKml, ghiKmz } = await import("../loi/xuat/kml");
      const ds = lop.map((l) => ({ ten: l.ten, mau: l.kieu.mau, doDuc: l.kieu.doDuc, doDucNen: l.kieu.doDucNen, netDay: l.kieu.netDay, mauTheo: l.kieu.mauTheo, doiTuong: doi(l, WGS84), goc: l.doiTuong, tenHeGoc: tenHe(l.he) }));
      return dang === "kmz" ? ghiKmz(ten, ds) : new TextEncoder().encode(ghiKml(ten, ds));
    }
    const ds = lop.map((l) => ({ ten: l.ten, mau: l.kieu.mau, level: l.level, doDucNen: l.kieu.doDucNen, netDay: l.kieu.netDay, kieuNet: l.kieu.kieuNet, mauTheo: l.kieu.mauTheo, doiTuong: doi(l, heDich) }));
    if (dang === "dgn") return (await import("../loi/xuat/dgn")).ghiDgn(ds, { ...tc, khongDau });
    if (dang === "dxf") return new TextEncoder().encode((await import("../loi/xuat/dxf")).ghiDxf(ds, tc));
    return (await import("../loi/xuat/dwg")).ghiDwg(ds, tc, "2000");
  },
  /** Đổi hệ (nếu cần) rồi ghi GeoJSON làm cầu nối vào GDAL. */
  /** Ghi GeoPackage từng bước; các phiên nằm ở luồng này. */
  async gpkgMo(mau: Uint8Array) { return (await import("../loi/xuat/gpkg")).gpkgPhien.mo(mau); },
  async gpkgThem(phien: number, ten: string, bangMau: string, ds: DoiTuong[]) { return (await import("../loi/xuat/gpkg")).gpkgPhien.them(phien, ten, bangMau, ds); },
  async gpkgXong(phien: number) { return (await import("../loi/xuat/gpkg")).gpkgPhien.xong(phien); },
  async gpkgBo(phien: number) { return (await import("../loi/xuat/gpkg")).gpkgPhien.bo(phien); },
  async gisTam(ds: DoiTuong[], doiTen: [string, string][] | null) {
    return (await import("../loi/xuat/gis")).geojsonByte(ds, doiTen ? new Map(doiTen) : undefined);
  },
  doiHe(ds: DoiTuong[], tu: HeToaDo, den: HeToaDo) {
    return doiHeDoiTuong(ds, tu, den);
  },
};
export type DangBanVe = "dgn" | "dxf" | "dwg" | "kml" | "kmz";
export type LopBanVe = Pick<LopDuLieu, "ten" | "he" | "kieu" | "doiTuong"> & { level?: number };
export type HamNen = typeof HAM;
