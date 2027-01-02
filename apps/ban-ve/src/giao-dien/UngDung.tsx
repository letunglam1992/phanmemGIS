/** Cửa sổ chính: thanh công cụ, bảng lớp (trái), bản đồ 2D/3D (giữa), bảng tọa độ – thuộc tính – kết quả (dưới), thanh trạng thái. */
import { locCua } from "../loi/phan-tich/loai-tinh";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { startTransition, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BanDo2D, type ApiBanDo, type CheDo, type DoiTuongChon, type KetQuaDo, type NenBanDo } from "./BanDo2D";
import type { ApiDiaCau } from "./DiaCau3D";
import { docBanTuLuu, dsTuLuu, duAnMoiTheoCaiDat, tabLanTruoc, TOI_DA_TAB, useDuAn, type MucTuLuu, type TabDuAn } from "./kho-du-an";
import { ThanhTab } from "./ThanhTab";
import { ChonHe } from "./ChonHe";
import { ghepHaiAnh } from "./anh-nen-in";
import { Hop } from "./Hop";
import { napSau } from "./nap-sau";
import { CapNhat, useCapNhat } from "./CapNhat";
import type { DuAnTao } from "./HopBatDau";
import { dongPhien, type TaiKhoan } from "../loi/tai-khoan";
import { chiHien, doiNhom, gomNhom } from "../loi/nhom-lop";
import { KeoRong, rongTrai } from "./KeoRong";
import { BAI, type MaBai } from "./bai-huong-dan";
import { duAnLuyenTap, laLuyenTap } from "../loi/luyen-tap";
import { TaiXuongGanDay } from "./TaiXuongGanDay";
import { useViTriXa, DongViTri } from "./vi-tri";
import type { ChonToanTinh, LoChon, LopToanTinh, TienDoToanTinh } from "./toan-tinh-ban-do";
import { loSangDoiTuong } from "../loi/rung/goi-du-lieu";
import { loaiLo, TheLo } from "./TheLo";
import { chuDienTich, docCaiDat, luuCaiDat } from "../loi/cai-dat";
import { theoMauCad, theoMauMif, type MauNhap } from "../loi/nhap/lop-tu-tep";
import { tyLeBoNho } from "./bo-nho";
import type { ThietLapAnh } from "./HopAnh";
import { HopChongLan, phienConDung, type PhienPhanTich } from "./HopChongLan";
import { BangDuoi, type Tab } from "./BangDuoi";
import type { PhienKiemTra } from "./HopPhanTich";
import { DUOI_NIEM } from "../loi/niem-phong";
import { canXem, chuTacDong } from "./tac-dong";
import { LocChongLan } from "./LocChongLan";
import type { KetQuaChongLan } from "../loi/phan-tich/chong-lan";
import { cacLoaiLoc, dangLoc, LOC_TRONG, locKetQua, traLoai, type LocKq } from "../loi/phan-tich/loc-ket-qua";
import { docTtNen, SU_KIEN_NEN } from "./kho-nen";
import { kiemTraGoiMang } from "./goi-tren-mang";
import { docThuMucGoi, tuNapGoi } from "./tu-nap-goi";
import { useDoiChieuDanhMuc } from "./doi-chieu-tu-dong";
import { useNhanGia } from "./gia-dat";
import { ChonMau } from "./ChonMau";
import { boGanDay, docGanDay, themGanDay } from "../loi/mau-luu";
import { TEN_LOI } from "../loi/phan-tich/kiem-tra-hinh";
import type { KetQuaNhom } from "../loi/nhap/nhom";
import { layGdalTrinhDuyet, type LopGdal } from "../loi/nhap/gdal-mapinfo";
import { LoiNhap } from "../loi/nhap/loi-nhap";
import { tachVanBan, type O } from "../loi/nhap/bang";
import type { KetQuaNhapCad } from "../loi/nhap/cad";
import { coNoiDung, DUOI_DU_AN, ghiDuAnDan } from "../loi/du-an";
import { hamDoi, laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { TUY_CHON_BAN_VE } from "../loi/xuat/chung";
import { doiHeDoiTuong } from "../loi/phan-tich/chuan-bi";
import type { ThaoTacBang, ThaoTacDinh } from "./sua-dinh-ban-do";
import { gopVung, noiDuong, phaHinh } from "../loi/bien-tap";
import { chepThuocTinh } from "../loi/bien-tap-ranh";
import { heVe, type CongCu, type ThamSo, type ThayDoi } from "./bien-tap-ban-do";
import { ThanhBienTap, type LenhTap } from "./ThanhBienTap";
import { boDinhTrung, doiDinh, themDinh, themDinhSau, xoaDinh } from "../loi/sua-dinh";
import { khungWgs84 } from "../loi/phan-tich/vi-tri-xa";
import { tachTheoDuong, thayBangThuaCon } from "../loi/phan-tich/tach-thua";
import { TRUONG_DIEN_TICH, voiKichThuoc } from "../loi/phan-tich/xu-ly";
import { dungHinh, loiHinh } from "../loi/phan-tich/hinh-hoc";
import { dienTichDoiTuong, doiToaDo, khungBao, moiToaDo, taoId, taoLop, veDinhGoc, type DoiTuong, type DuAn, type LopDuLieu, type NguonLop, type ToaDo } from "../loi/kieu";
import { laBanCai, moBangUngDung, moTepLuu, taiXuong, type TepGhiDan } from "../tai-xuong";
import { BieuTuong } from "./BieuTuong";
import { goiGhi, goiNen, huyViecNen, moDuAnNen, nenKhoiNen } from "../nen/may-nen";
import { cauLanTruoc, datNguonSoLieu, layLanTruoc } from "../nen/nhat-ky-may";
import { HopRung } from "./HopRung";
import { BangRungXa } from "./BangRungXa";
import { chuViKinh, MenuBanDo, type BamPhai } from "./MenuBanDo";
import { MenuChuot, MucMenu } from "./MenuChuot";
import { MenuHe, NhacHe, NhacLop } from "./HeNhanh";
import { cungHe, diemMau, ghiHeDaDung, laLopGoi, nhanHeTuLop } from "../loi/he-nhanh";
import { TheGap, useMoThe } from "./TheGap";
import { NhomCongCu, ThanhCongCu } from "./ThanhCongCu";
import { OTim } from "./OTim";
import { DanhSachLop } from "./DanhSachLop";
import type { MocWayback } from "../loi/nen/wayback";

const HopBaoLoi = napSau(() => import("./HopBaoLoi"), "HopBaoLoi");
const HopGioiThieu = napSau(() => import("./HopGioiThieu"), "HopGioiThieu");
const HopCaiDat = napSau(() => import("./HopCaiDat"), "HopCaiDat");
const HopTaiKhoan = napSau(() => import("./HopTaiKhoan"), "HopTaiKhoan");
const HopBatDau = napSau(() => import("./HopBatDau"), "HopBatDau");
const HopHoSo = napSau(() => import("./HopHoSo"), "HopHoSo");
const HuongDanBuoc = napSau(() => import("./HuongDanBuoc"), "HuongDanBuoc");
const HopThongKeXa = napSau(() => import("./HopThongKeXa"), "HopThongKeXa");
const HopNhapBang = napSau(() => import("./HopNhapBang"), "HopNhapBang");
const HopNhapCad = napSau(() => import("./HopNhapKhac"), "HopNhapCad");
const HopNhapMapInfo = napSau(() => import("./HopNhapKhac"), "HopNhapMapInfo");
const HopAnh = napSau(() => import("./HopAnh"), "HopAnh");
const HopXuat = napSau(() => import("./HopXuat"), "HopXuat");
const HopHeToaDo = napSau(() => import("./HopHeToaDo"), "HopHeToaDo");
const BanDoPhu = napSau(() => import("./BanDoPhu"), "BanDoPhu");
const SoTruot = napSau(() => import("./SoTruot"), "SoTruot");
const HopBienDong = napSau(() => import("./HopBienDong"), "HopBienDong");
const HopDoiChieuVung = napSau(() => import("./HopDoiChieuVung"), "HopDoiChieuVung");
const HopGhiChu = napSau(() => import("./HopGhiChu"), "HopGhiChu");
const HopDienThoai = napSau(() => import("./HopDienThoai"), "HopDienThoai");
const HopKiemTra = napSau(() => import("./HopPhanTich"), "HopKiemTra");
const HopXuLy = napSau(() => import("./HopPhanTich"), "HopXuLy");
const HopXuatGis = napSau(() => import("./HopXuatGis"), "HopXuatGis");
const HopBanIn = napSau(() => import("./HopBanIn"), "HopBanIn");
const HopTimKhu = napSau(() => import("./HopTimKhu"), "HopTimKhu");
const HopKiemHoSo = napSau(() => import("./HopKiemHoSo"), "HopKiemHoSo");
const HopNiemPhong = napSau(() => import("./HopNiemPhong"), "HopNiemPhong");
const HopPhieu = napSau(() => import("./HopPhieu"), "HopPhieu");
const HopQuet = napSau(() => import("./HopQuet"), "HopQuet");
const HopSoGoi = napSau(() => import("./HopSoGoi"), "HopSoGoi");
const HopTacDong = napSau(() => import("./HopTacDong"), "HopTacDong");
const HopDanhMuc = napSau(() => import("./HopDanhMuc"), "HopDanhMuc");
const HopTimMo = napSau(() => import("./HopTimMo"), "HopTimMo");
const HopSaoLuu = napSau(() => import("./HopSaoLuu"), "HopSaoLuu");
const HopThuMucGoi = napSau(() => import("./HopThuMucGoi"), "HopThuMucGoi");
const HopGoiMang = napSau(() => import("./HopGoiMang"), "HopGoiMang");
const HopHienTrang = napSau(() => import("./HopHienTrang"), "HopHienTrang");
const HopSoDo = napSau(() => import("./HopSoDo"), "HopSoDo");
const HopChiTieu = napSau(() => import("./HopChiTieu"), "HopChiTieu");
const HopToaDoThua = napSau(() => import("./HopToaDoThua"), "HopToaDoThua");
const HopGiaDat = napSau(() => import("./HopGiaDat"), "HopGiaDat");
const HopChepThuocTinh = napSau(() => import("./HopChepThuocTinh"), "HopChepThuocTinh");
const HopThuHoi = napSau(() => import("./HopThuHoi"), "HopThuHoi");
const HopAnhHienTruong = napSau(() => import("./HopAnhHienTruong"), "HopAnhHienTruong");
const HopTachThua = napSau(() => import("./HopTachThua"), "HopTachThua");
const HopAiToaDo = napSau(() => import("./HopAiToaDo"), "HopAiToaDo");
const ThanhLichSu = napSau(() => import("./ThanhLichSu"), "ThanhLichSu");
const HopHuongDan = napSau(() => import("./HopHuongDan"), "HopHuongDan");
const HopDoTocDo = napSau(() => import("./HopDoTocDo"), "HopDoTocDo");
const DiaCau3D = lazy(() => import("./DiaCau3D"));

type HopMo =
  | null
  | { loai: "bang"; tenTep: string; nguon: NguonLop; trang: { ten: string; bang: O[][] }[]; ghiChu: string }
  | { loai: "cad"; tenTep: string; nguon: NguonLop; kq: KetQuaNhapCad }
  | { loai: "mapinfo"; tenTep: string; lop: LopGdal[]; quaGdal: boolean }
  | { loai: "anh"; tenTep: string; u8: Uint8Array; mime: string; thietLap?: ThietLapAnh }
  | { loai: "xuat"; dinhDang: "cad" | "kml"; lop?: string[] }
  | { loai: "he"; lopId: string }
  | { loai: "chong-lan"; kieu?: "hai-lop"; lopA?: string }
  | { loai: "do-toc-do" }
  | { loai: "kiem-tra" }
  | { loai: "xu-ly" }
  | { loai: "xuat-gis"; lop?: string[] }
  | { loai: "rung" }
  | { loai: "nhap-tay" }
  | { loai: "he-lam-viec" }
  | { loai: "dich"; lopId: string }
  | { loai: "xoa"; lopIds: string[] }
  | { loai: "ai-toa-do" }
  | { loai: "tach-thua"; lopId: string; dtId: string }
  | { loai: "hien-trang" }
  | { loai: "phieu"; dan?: string }
  | { loai: "kiem-ho-so" }
  | { loai: "quet" }
  | { loai: "bien-dong"; khungNhin: [number, number, number, number] }
  | { loai: "dien-thoai"; khungNhin: [number, number, number, number] }
  | { loai: "so-goi" }
  | { loai: "tac-dong" }
  | { loai: "tim-khu" }
  | { loai: "niem-phong"; tep?: File }
  | { loai: "danh-muc" }
  | { loai: "tim-mo" }
  | { loai: "so-do"; ghiChu?: string; anh?: boolean }
  | { loai: "thu-hoi"; che: "thu-hoi" | "so-ranh" }
  | { loai: "anh-hien-truong" }
  | { loai: "ghi-chu"; vanBan?: string[] }
  | { loai: "doi-chieu-vung"; lopId?: string }
  | { loai: "sao-luu" }
  | { loai: "thu-muc-goi" }
  | { loai: "goi-mang" }
  | { loai: "thong-ke-xa"; lop: LopToanTinh[] }
  | { loai: "cai-dat" }
  | { loai: "chi-tieu" }
  | { loai: "gia-dat"; the: "tra" | "tinh" }
  | { loai: "chep-tt"; lopId: string; id: string }
  | { loai: "toa-do-thua"; lopId?: string }
  | { loai: "gioi-thieu" }
  | { loai: "bao-loi" }
  | { loai: "huong-dan" }
  | { loai: "ho-so" }
  | { loai: "tai-khoan" }
  | { loai: "bat-dau" }
  | { loai: "dang-xuat" }
  | { loai: "dong-tab"; id: string }
  | { loai: "noi-mo"; kq: KetQuaNhom[] }
  | { loai: "chep-tab"; lopId: string }
  | { loai: "ban-in"; khungNhin: [number, number, number, number] }
  | { loai: "thong-bao"; tieuDe: string; noiDung: string[] };

const KQ_RONG: KetQuaChongLan[] = [];
/** Phần giao diện riêng của mỗi tab. */
interface GiaoDienTab { phien: PhienPhanTich | null; kqChon: string | null; phamVi: ToaDo[] | null; kiemTra: PhienKiemTra | null; loiChon: number | null; chon: DoiTuongChon | null; lopChon: string | null; tam: { lon: number; lat: number; z: number } }
/** Tệp chờ đưa vào bản đồ; `tabMoi`: mở một tab mang tên này trước. */
type ChoMo = KetQuaNhom & { tabMoi?: string; /** không theo khai báo chung của loạt tệp được */ hoiRieng?: boolean };

const NHAN_CHE_DO: Partial<Record<CheDo, string>> = {
  "do-dai": "Đo khoảng cách: bấm các điểm, bấm đúp để kết thúc",
  "do-dien-tich": "Đo diện tích: bấm các đỉnh, bấm đúp để khép vùng",
  khoanh: "Khoanh vùng phân tích: bấm các đỉnh, bấm đúp để khép vùng",
  "ve-diem": "Vẽ điểm: bấm vào bản đồ",
  "ve-duong": "Vẽ đường: bấm các điểm, bấm đúp để kết thúc",
  "sua-dinh": "Sửa đỉnh: kéo đỉnh để dời, kéo cạnh để thêm đỉnh, bấm chuột phải vào đỉnh để xóa",
  "tach-duong": "Tách thửa: vẽ đường cắt qua thửa, bấm đúp để kết thúc",
  "ve-vung": "Vẽ vùng: bấm các đỉnh, bấm đúp để khép vùng",
};

const dinhDangSo = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });

/**
 * Bản cài: nút "Mở" và kéo thả chỉ cho biết tên tệp, không cho đường dẫn. Dự án từng lưu hoặc mở trên máy này thì tìm lại đường dẫn trong
 * danh sách gần đây (cùng tên VÀ nội dung giống hệt) để "Lưu" ghi lại đúng tệp; không chắc thì trả null, lần lưu đầu sẽ hỏi nơi lưu.
 */
async function timNoiDuAn(ten: string, u8: Uint8Array): Promise<string | null> {
  if (!laBanCai()) return null;
  for (const d of docGanDay().filter((x) => x.noi.split(/[\\/]/).pop()!.toLowerCase() === ten.toLowerCase())) {
    const b = await goiRust("doc_tep_du_an", { duongDan: d.noi }).then((r) => new Uint8Array(r as ArrayBuffer), () => null);
    if (b?.length === u8.length && b.every((x, i) => x === u8[i])) return d.noi;
  }
  return null;
}
const goiRust = async (lenh: string, ts?: Record<string, unknown>) => (await import("@tauri-apps/api/core")).invoke(lenh, ts);

export function UngDung({ taiKhoan, vuaVao }: { taiKhoan: TaiKhoan; vuaVao: boolean }) {
  const kho = useDuAn();
  const { duAn, capNhat, ghiNhatKy } = kho;
  const ban2d = useRef<ApiBanDo>(null);
  const ban3d = useRef<ApiDiaCau>(null);
  const tepVao = useRef<HTMLInputElement>(null);
  const oTen = useRef<HTMLInputElement>(null);
  const [hop, datHop] = useState<HopMo>(vuaVao ? { loai: "bat-dau" } : null);
  const [tk, datTk] = useState(taiKhoan);
  const dangRa = useRef(false);
  // Module rừng giữ trạng thái (bảng đã phân tích, cấu hình mã) khi tạm đóng để khoanh vùng / kiểm tra chồng lấn.
  const [rungDaMo, datRungDaMo] = useState(false);
  /** hộp "Bản đồ theo xã": chọn loại bản đồ và xã */
  const [moChonXa, datMoChonXa] = useState(() => docCaiDat().tuBatXa);
  const [thanhTren, datThanhTren] = useMoThe("thanh-tren");
  const [bangTrai, datBangTrai] = useMoThe("bang-trai");
  /** chỉ xem bản đồ: ẩn mọi thanh; giữ trạng thái bảng dưới để trả lại */
  const [chiBanDo, datChiBanDo] = useState<{ anBang: boolean } | null>(null);
  const [bamPhai, datBamPhai] = useState<BamPhai | null>(null);
  const [menuBang, datMenuBang] = useState<{ x: number; y: number } | null>(null);
  const [moTaoNhom, datMoTaoNhom] = useState(0);
  const [menuHe, datMenuHe] = useState<{ x: number; y: number } | null>(null);
  /** đã bấm "để sau" ở dòng nhắc hệ làm việc: theo tab, và nhắc lại một lần khi bắt đầu đo, vẽ */
  const [boNhacHe, datBoNhacHe] = useState<ReadonlySet<string>>(new Set());
  const [moBangLop, datMoBangLop] = useMoThe("bang-lop");
  const [caiDat, datCaiDat] = useState(docCaiDat);
  useEffect(() => void document.documentElement.classList.toggle("may-yeu", caiDat.mayYeu), [caiDat.mayYeu]);
  // card nào vẽ là do lúc khởi động quyết định: vỏ Windows nhớ lựa chọn cho lần mở sau
  useEffect(() => void (laBanCai() && goiRust("dat_do_hoa_nhe", { bat: caiDat.mayYeu }).catch(() => undefined)), [caiDat.mayYeu]);
  const cn = useCapNhat();
  const [toanTinh, datToanTinh] = useState<ChonToanTinh | null>(null);
  const [batLon, datBatLon] = useState<"co" | "xa" | null>(null);
  const [dsLo, datDsLo] = useState<LoChon[]>([]);
  const [goiCoMoi, datGoiCoMoi] = useState<string[]>([]);
  // ảnh nền ngoại tuyến: có trong máy chưa; mất mạng thì gợi ý chuyển sang
  const [coNen, datCoNen] = useState(false);
  const [matMang, datMatMang] = useState(() => !navigator.onLine);
  useEffect(() => {
    const xem = () => void docTtNen().then((t) => (datCoNen(!!t), t || datNen((n) => (n === "ngoai-tuyen" ? "ve-tinh" : n)))), mang = () => datMatMang(!navigator.onLine);
    xem();
    window.addEventListener(SU_KIEN_NEN, xem);
    window.addEventListener("online", mang);
    window.addEventListener("offline", mang);
    return () => (window.removeEventListener(SU_KIEN_NEN, xem), window.removeEventListener("online", mang), window.removeEventListener("offline", mang));
  }, []);
  const [tienDoTT, datTienDoTT] = useState<TienDoToanTinh | null>(null);
  const [yeuCauXa, datYeuCauXa] = useState<{ ma: string; ten: string; duoiLop: string; lan: number } | null>(null);
  const [hangDoi, datHangDoi] = useState<ChoMo[]>([]);
  const [choNoi, datChoNoi] = useState<KetQuaNhom[] | null>(null);
  const [nhoNoiMo, datNhoNoiMo] = useState(false);
  const [nen, datNen] = useState<NenBanDo>(() => docCaiDat().nen);
  const [la3d, datLa3d] = useState(false);
  useEffect(() => { if (!toanTinh || la3d) datDsLo([]); }, [toanTinh, la3d]);
  /** Trạng thái hiện/ẩn trước khi "Chỉ hiện lớp này". */
  const [hienCu, datHienCu] = useState<{ tab: string; hien: Map<string, boolean> } | null>(null);
  const [moLichSu, datMoLichSu] = useState(false);
  const [anhLichSu, datAnhLichSu] = useState<MocWayback | null>(null);
  const [cheDo, datCheDo] = useState<CheDo>("chon");
  const [chon, datChon] = useState<DoiTuongChon | null>(null);
  const [lopChon, datLopChon] = useState<string | null>(null);
  const [conTro, datConTro] = useState<[number, number] | null>(null);
  const [tyLe, datTyLe] = useState(0);
  /** Biên tập kiểu CAD: lệnh đang chạy, đối tượng đã chọn (trong một lớp), tham số lệnh. */
  const [btCongCu, datBtCongCu] = useState<CongCu>("chon");
  const [btTap, datBtTap] = useState<{ lopId: string; ids: string[] } | null>(null);
  const [btThamSo, datBtThamSo] = useState<ThamSo>({ cach: 1, r: 1, vat: false, ho: 0.01, kinVung: true, cao: 2, giuGoc: false, noiDung: "", giuRanh: false, cot: 3, hang: 1, cachHang: 10 });
  const [btKhoa, datBtKhoa] = useState(false);
  const [btNhac, datBtNhac] = useState("");
  const [btLoi, datBtLoi] = useState<string | null>(null);
  /** Đang vẽ thửa để xuất tọa độ: lớp nhận hình, số thửa đã vẽ. */
  const [veThua, datVeThua] = useState<{ lopId: string | null; so: number } | null>(null);
  /** Tệp KML mở từ hộp "Vẽ thửa, xuất tọa độ": nhập xong thì mở lại hộp. */
  const choToaDo = useRef(false);
  /** Khai báo hệ, tách lớp… áp dụng cho các tệp cùng loại còn chờ trong lượt mở. */
  const mauNhap = useRef<MauNhap>({}), [dangApDung, datDangApDung] = useState(false);
  /** Hệ xuất tọa độ đã chọn trong dự án đang mở (không mang sang dự án khác). */
  const heXuat = useRef<{ duAn: string; he: HeToaDo } | null>(null);
  const [ketQuaDo, datKetQuaDo] = useState<KetQuaDo | null>(null);
  const [phien, datPhien] = useState<PhienPhanTich | null>(null);
  const [kqChon, datKqChon] = useState<string | null>(null);
  const [locDat, datLocDat] = useState<{ luc: PhienPhanTich["luc"]; loc: LocKq } | null>(null), [moLoc, datMoLoc] = useState(false);
  const [phamVi, datPhamVi] = useState<ToaDo[] | null>(null);
  const [dang, datDang] = useState<string | null>(null);
  const dangLuu = useRef(false);
  const [tab, datTab] = useState<Tab>("toa-do");
  const [anBang, datAnBang] = useState(false);
  const doiChiBanDo = () => {
    if (chiBanDo) return datAnBang(chiBanDo.anBang), datChiBanDo(null);
    datChiBanDo({ anBang });
    datAnBang(true);
  };
  const [napGoi, datNapGoi] = useState<string | null>(null);
  const [tuLuu, datTuLuu] = useState<MucTuLuu[]>([]);
  const [kiemTra, datKiemTra] = useState<PhienKiemTra | null>(null);
  const [loiChon, datLoiChon] = useState<number | null>(null);
  const [giuRanh, datGiuRanh] = useState(true);
  const thuaTach = useRef<DoiTuongChon | null>(null);
  const [batDiem, datBatDiem] = useState(() => localStorage.getItem("bvtd-bat-diem") !== "0");
  useEffect(() => localStorage.setItem("bvtd-bat-diem", batDiem ? "1" : "0"), [batDiem]);
  /** Số giây việc đang chạy đã kéo dài — báo cho người dùng biết có thể bấm Hủy khi tệp hỏng làm bộ đọc không dừng. */
  const [giay, datGiay] = useState(0);
  const [hoiDong, datHoiDong] = useState(false);
  const [thongBao, datThongBao] = useState<{ muc: "thong-tin" | "canh-bao" | "loi"; s: string } | null>(null);

  const bao = useCallback(
    (muc: "thong-tin" | "canh-bao" | "loi", s: string) => {
      ghiNhatKy(muc, s);
      datThongBao({ muc, s });
    },
    [ghiNhatKy],
  );
  useEffect(() => {
    if (!thongBao) return;
    const t = setTimeout(() => datThongBao(null), thongBao.muc === "loi" ? 15000 : 6000);
    return () => clearTimeout(t);
  }, [thongBao]);

  useEffect(() => {
    void dsTuLuu().then(datTuLuu);
  }, []);
  const [lanTruoc, datLanTruoc] = useState<string | null>(null);
  useEffect(() => void layLanTruoc().then(cauLanTruoc).then((s) => s && (ghiNhatKy("canh-bao", s), datLanTruoc(s))), []);
  // Tự nạp gói bản đồ mới từ thư mục đã đặt (bản cài), đợi giao diện dựng xong.
  useEffect(() => {
    const t = docThuMucGoi();
    if (!laBanCai() || !t.tu || !t.duongDan) return;
    const h = setTimeout(async () => {
      try {
        const r = await tuNapGoi(t.duongDan, (s) => datNapGoi(s));
        if (r?.daNap.length) bao(r.tacDong.some(canXem) ? "canh-bao" : "thong-tin", [`Đã tự nạp gói bản đồ mới: ${r.daNap.join(", ")}.`, ...r.tacDong.map(chuTacDong)].join(" "));
        if (r?.loi.length) bao("canh-bao", `Chưa nạp được gói mới: ${r.loi.join("; ")}`);
        r?.ds.filter((g) => g.tt === "loi" && !r.loi.length).forEach((g) => ghiNhatKy("canh-bao", `Thư mục gói bản đồ, ${g.tep}: ${g.loi}`));
      } catch (e) {
        // ổ Drive chưa mở, máy khác: ghi nhật ký, không làm phiền
        ghiNhatKy("canh-bao", `Chưa xem được thư mục gói bản đồ: ${thongDiepLoi(e)}`);
      } finally {
        datNapGoi(null);
      }
    }, 4000);
    return () => clearTimeout(h);
  }, [bao, ghiNhatKy]);
  // Hỏi trang tải xem gói bản đồ trong máy có bản mới không (bản cài); không có mạng thì bỏ qua.
  useEffect(() => {
    if (!laBanCai()) return;
    const xem = () => kiemTraGoiMang().then(({ ds }) => {
      const moi = ds.filter((d) => d.tt === "moi-hon");
      datGoiCoMoi(moi.map((d) => d.chuDe));
      if (moi.length) bao("thong-tin", `Có bản mới của gói bản đồ: ${moi.map((d) => d.ten).join(", ")}. Bấm "Xem và cập nhật" ở bảng Bản đồ theo xã.`);
    }).catch((e) => ghiNhatKy("canh-bao", `Chưa kiểm tra được gói bản đồ mới: ${thongDiepLoi(e)}`));
    const h = setTimeout(() => void xem(), 9000);
    return () => clearTimeout(h);
  }, [bao, ghiNhatKy]);
  useEffect(() => {
    datGiay(0);
    if (!dang) return;
    const t0 = Date.now(), t = setInterval(() => datGiay(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(t);
  }, [dang]);
  const coChuaLuu = kho.dsChuaLuu.length > 0;
  // Bản cài: báo cho Rust biết có thay đổi chưa lưu; bấm X thì Rust gửi "hoi-dong" → hộp Lưu / Không lưu / Hủy.
  useEffect(() => {
    if (laBanCai()) void goiRust("dat_chua_luu", { chuaLuu: coChuaLuu });
  }, [coChuaLuu]);
  useEffect(() => {
    if (!laBanCai()) return;
    let bo: (() => void) | undefined, daBo = false;
    void import("@tauri-apps/api/event").then(({ listen }) =>
      listen("hoi-dong", () => {
        void goiRust("da_nhan_hoi_dong");
        datHoiDong(true);
      }).then((f) => (daBo ? f() : (bo = f))),
    );
    return () => ((daBo = true), bo?.());
  }, []);
  // Trình duyệt hỏi lại khi đóng thẻ còn thay đổi chưa lưu ra tệp.
  useEffect(() => {
    if (!coChuaLuu || laBanCai()) return;
    const f = (e: BeforeUnloadEvent) => dangRa.current || e.preventDefault();
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [coChuaLuu]);

  /* ---------------------------------------------------------------- tab */
  /** Đang có việc chạy hoặc hộp thoại chờ trả lời thì chưa sang tab khác được: kết quả phải về đúng dự án. */
  const banTab = () => {
    const b = !!dang || dangApDung || dangLuu.current || hangDoi.length > 0 || !!choNoi;
    if (b) bao("canh-bao", "Chờ việc đang chạy xong rồi chuyển, mở hoặc đóng tab.");
    return b;
  };
  // Xem hai tab cạnh nhau: nửa trái là tab đang mở, nửa phải chỉ để xem
  const [haiMan, datHaiMan] = useState(false), [idPhai, datIdPhai] = useState<string | null>(null), [cungDi, datCungDi] = useState(true), [truot, datTruot] = useState(false);
  const chupPhai = useRef<(() => Promise<{ anh: Uint8Array; vach: number }>) | null>(null);
  const banPhu = useRef<ApiBanDo | null>(null);
  const tabConLai = kho.dsTab.filter((t) => t.id !== kho.tab.id);
  const tabPhai = haiMan && !la3d ? (tabConLai.find((t) => t.id === idPhai) ?? tabConLai.find((t) => !t.trong) ?? tabConLai[0]) : undefined;
  const catGiaoDien = () => {
    if (kho.idDangMo() !== kho.tab.id) return; // mở liền nhiều dự án trong một lượt: khung nhìn không còn là của tab này
    kho.tab.giaoDien = { phien, kqChon, phamVi, kiemTra, loiChon, chon, lopChon, tam: ban2d.current!.tamNhin() } satisfies GiaoDienTab;
  };
  /** Đưa phần giao diện của tab vừa hiện ra; tab chưa xem lần nào thì phóng tới toàn bộ dữ liệu. */
  const hienGiaoDien = (t: TabDuAn | undefined, giuKhung = false) => {
    const g = t?.giaoDien as GiaoDienTab | undefined;
    datPhien(g?.phien ?? null); datKqChon(g?.kqChon ?? null); datPhamVi(g?.phamVi ?? null); datKiemTra(g?.kiemTra ?? null); datLoiChon(g?.loiChon ?? null);
    datChon(g?.chon ?? null); datLopChon(g?.lopChon ?? null);
    datCheDo("chon"); datKetQuaDo(null); datVeThua(null); datBtTap(null); datBtLoi(null);
    if (giuKhung) return;
    if (g) setTimeout(() => ban2d.current?.phongToiLonLat(g.tam.lon, g.tam.lat, g.tam.z), 30);
    if (!g || la3d) setTimeout(() => (g || ban2d.current?.phongToi(), ban3d.current?.phongToi()), 120);
  };
  const chonTab = (id: string) => {
    if (id === kho.tab.id || banTab()) return;
    catGiaoDien();
    if (id === tabPhai?.id) datIdPhai(kho.tab.id); // chọn tab đang ở nửa phải: hai bên đổi chỗ
    kho.chonTab(id);
    hienGiaoDien(kho.dsTab.find((t) => t.id === id), !!tabPhai && cungDi);
  };
  /** Mở dự án ở tab mới (tab đang mở còn trống thì dùng luôn). */
  const moTab = (da: DuAn, moTa: string, o: Parameters<typeof kho.moTab>[2] = {}): string | null => {
    if (kho.dsTab.length >= TOI_DA_TAB && !kho.tab.trong) return bao("canh-bao", `Đang mở ${TOI_DA_TAB} tab, mức tối đa. Đóng bớt tab rồi mở tiếp.`), null;
    catGiaoDien();
    const id = kho.moTab(da, moTa, o);
    hienGiaoDien(kho.dsTab.find((t) => t.id === id));
    return id;
  };
  const tabMoi = () => {
    if (kho.tab.trong) return bao("thong-tin", "Tab đang mở còn trống, dùng luôn được.");
    if (!banTab()) moTab(duAnMoiTheoCaiDat(), "Mở tab mới", { trong: true });
  };
  /* Hướng dẫn từng bước: bài cần dữ liệu thì mở dự án luyện tập ở tab riêng, không đụng tới dự án đang làm. */
  const [bai, datBai] = useState<MaBai | null>(null);
  const moLuyenTap = (): boolean => {
    if (laLuyenTap(kho.tab.duAn)) return true;
    if (banTab()) return false;
    const co = kho.dsTab.find((t) => laLuyenTap(t.duAn));
    if (co) return chonTab(co.id), true;
    return moTab(duAnLuyenTap(), "Mở dự án luyện tập") !== null;
  };
  const moBai = (ma: MaBai) => {
    datHop(null);
    if (BAI[ma].luyenTap && !moLuyenTap()) return;
    datLa3d(false);
    datAnBang(false);
    datMoBangLop(true);
    // bài hướng dẫn chỉ vào các nút: phải hiện đủ các thanh
    datThanhTren(true);
    datBangTrai(true);
    datChiBanDo(null);
    datMoChonXa(false);
    datBai(ma);
  };
  const dongTab = (id: string) => {
    const con = kho.dongTab(id);
    if (id === kho.tab.id) hienGiaoDien(kho.dsTab.find((t) => t.id === con));
  };
  const dongTabHoi = (id: string) => {
    if (banTab()) return;
    if (kho.dsChuaLuu.some((t) => t.id === id)) datHop({ loai: "dong-tab", id });
    else dongTab(id);
  };
  const diemLoi = useMemo(() => {
    const l = loiChon === null ? null : kiemTra?.loi[loiChon];
    return l?.taiDiem && kiemTra ? [{ id: "loi", lonLat: hamDoi(kiemTra.he, WGS84)(l.taiDiem) as [number, number], ten: TEN_LOI[l.loai] }] : [];
  }, [loiChon, kiemTra]);

  const thuTuLop = duAn.lop.length;
  const heGoiY = duAn.heLamViec && !laHeDiaLy(duAn.heLamViec) ? duAn.heLamViec : caiDat.heMacDinh;
  const viTri = useViTriXa(duAn.lop, caiDat.nhanXa, bao);
  const trungDm = useDoiChieuDanhMuc(duAn);
  const lopHienTai = duAn.lop.find((l) => l.id === lopChon) ?? null;

  const themLop = useCallback(
    (ds: LopDuLieu[], moTa: string, idPhong?: string) => {
      if (!ds.length) return;
      let heMoi: HeToaDo | null = null;
      capNhat(moTa, (da) => {
        const m = nhanHeTuLop({ ...da, lop: [...da.lop, ...ds] });
        if (!da.heLamViec) heMoi = m.heLamViec;
        return m;
      });
      if (heMoi) (ghiHeDaDung(heMoi), bao("thong-tin", `Hệ làm việc của dự án lấy theo dữ liệu vừa mở: ${tenHe(heMoi)}. Bấm ô "Hệ làm việc" để đổi.`));
      datLopChon(ds[0]!.id);
      ds.forEach((l) => l.canhBao.filter((c) => /chưa khai báo|cần khai báo/i.test(c)).slice(0, 1).forEach((c) => ghiNhatKy("canh-bao", `${l.ten}: ${c}`)));
      const phong = ds.find((l) => l.id === idPhong) ?? ds.find((l) => l.he);
      // Lớp lớn dựng hình theo gói (vài trăm ms–vài giây): phóng lại lần nữa khi hình đã có.
      // Hình vẽ tay nằm sẵn trong khung nhìn: không dời bản đồ khi đang vẽ dở việc.
      if (phong && (idPhong || phong.nguon !== "ve")) {
        // chờ tới khi lớp có hình (tệp hàng triệu đỉnh dựng nhiều giây), tối đa một phút
        const thu = (con: number) => {
          if (ban2d.current?.phongToi(phong.id)) {
            if (phong.doiTuong.length >= 1000) [1200, 3000].forEach((t) => setTimeout(() => ban2d.current?.phongToi(phong.id), t));
          } else if (con) setTimeout(thu, 400, con - 1);
        };
        setTimeout(thu, 50, 150);
      }
    },
    [capNhat, ghiNhatKy],
  );
  /** `gop`: việc gõ, kéo liên tục (tên, màu, độ đục, nét), các lần liền nhau tính là một bước hoàn tác. */
  const suaLop = useCallback((id: string, moTa: string, f: (l: LopDuLieu) => LopDuLieu, gop?: string) => capNhat(moTa, (da) => ({ ...da, lop: da.lop.map((l) => (l.id === id ? f(l) : l)) }), gop && `${gop}:${id}`), [capNhat]);

  // Nhắc một lần mỗi khi dữ liệu đang mở vượt mức an toàn của máy
  const daNhacBoNho = useRef(false);
  useEffect(() => {
    const h = setTimeout(() => {
      const r = tyLeBoNho(kho.dsTab.flatMap((t) => t.duAn.lop));
      if (r >= 1 && !daNhacBoNho.current) bao("canh-bao", "Dữ liệu đang mở đã gần hết bộ nhớ của máy. Nên lưu dự án, đóng bớt tab hoặc bỏ bớt lớp trước khi mở thêm.");
      if (r >= 1) daNhacBoNho.current = true;
      else if (r < 0.9) daNhacBoNho.current = false;
    }, 1500);
    return () => clearTimeout(h);
  }, [duAn.lop]);

  /* ---------------------------------------------------------------- mở tệp */
  const moKetQua = useCallback((k: KetQuaNhom) => {
    switch (k.dang) {
      case "bang":
        return datHop({ loai: "bang", tenTep: k.tenTep, nguon: k.nguon, trang: k.trang, ghiChu: k.ghiChu });
      case "cad":
        return datHop({ loai: "cad", tenTep: k.tenTep, nguon: k.nguon, kq: k.kq });
      case "mif":
        return datHop({ loai: "mapinfo", tenTep: k.tenTep, lop: k.lop, quaGdal: k.quaGdal });
      case "anh":
        return datHop({ loai: "anh", tenTep: k.tenTep, u8: k.u8, mime: k.mime });
      case "anh-world":
        return datHop({ loai: "anh", tenTep: k.tenTep, u8: k.u8, mime: k.mime, thietLap: { affine: k.affine, ghiChu: [`Nắn theo world file "${k.tenWorld}".`] } });
      case "tab-anh":
        if (!k.anh) return datHop({ loai: "thong-bao", tieuDe: "Thiếu tệp ảnh", noiDung: [`TAB ảnh "${k.tenTep}" trỏ tới tệp "${k.tab.tepAnh}" — chọn cùng lúc tệp .TAB và tệp ảnh đó.`] });
        return datHop({ loai: "anh", tenTep: k.anh.ten, u8: k.anh.u8, mime: k.anh.mime, thietLap: { diem: k.tab.diem, he: k.tab.coordSys.he, ghiChu: [`Điểm khống chế từ TAB ảnh MapInfo "${k.tenTep}".`, ...k.tab.coordSys.ghiChu] } });
      case "kml": {
        const l = taoLop(k.kq.ten || k.tenTep.replace(/\.[^.]+$/, ""), k.nguon, WGS84, k.kq.doiTuong, 0);
        return { lop: l, canhBao: k.kq.canhBao };
      }
    }
  }, []);

  useEffect(() => {
    if (hop || dangApDung) return;
    if (!hangDoi.length) return void (mauNhap.current = {});
    const [dau, ...con] = hangDoi;
    if (dau!.tabMoi !== undefined) {
      // mở tab trước, lần dựng sau mới đưa tệp vào (đúng dự án của tab)
      const { tabMoi: ten = "", ...k } = dau!;
      datHangDoi(moTab({ ...duAnMoiTheoCaiDat(), ten }, `Mở tab "${ten}"`, { trong: true }) ? [k as ChoMo, ...con] : []);
      return;
    }
    datHangDoi(con);
    // đã chọn "Áp dụng cho các tệp còn lại": mở cả loạt theo khai báo đó, tệp nào không hợp thì hỏi riêng
    const m = mauNhap.current, hopMau = (k: ChoMo) => !k.hoiRieng && ((k.dang === "cad" && !!m.cad) || (k.dang === "mif" && !!m.mapinfo));
    if (hopMau(dau!)) {
      const n = con.findIndex((k) => k.tabMoi !== undefined || !hopMau(k)), loat = [dau!, ...(n < 0 ? con : con.slice(0, n))];
      datHangDoi([]);
      datDangApDung(true);
      void (async () => {
        const lop: LopDuLieu[] = [], hoi: ChoMo[] = [];
        for (const [i, k] of loat.entries()) {
          datDang(`Đang mở ${i + 1}/${loat.length}: ${k.tenTep}…`);
          let ds: LopDuLieu[] | null = null;
          const thu = duAn.lop.length + lop.length;
          try {
            if (k.dang === "cad") ds = theoMauCad(k.tenTep, k.nguon, k.kq, m.cad!, thu);
            else if (k.dang === "mif") ds = theoMauMif(k.tenTep, await Promise.all(k.lop.map(async (l) => ({ l, r: await goiNen("docLopMif", [l.mif, l.mid, k.lop.length > 1 ? l.tenLop : k.tenTep, m.mapinfo!.ma]) }))), m.mapinfo!, !!k.quaGdal, thu);
          } catch (e) {
            ghiNhatKy("canh-bao", `${k.tenTep}: ${thongDiepLoi(e)}`);
          }
          if (ds) lop.push(...ds);
          else hoi.push({ ...k, hoiRieng: true });
        }
        if (lop.length) themLop(lop, `Mở ${loat.length - hoi.length} tệp: ${lop.length} lớp, ${lop.reduce((s, l) => s + l.doiTuong.length, 0)} đối tượng`);
        if (hoi.length) bao("canh-bao", `${hoi.length} tệp phải khai báo riêng vì không rõ hệ tọa độ hoặc tọa độ không hợp với hệ đã chọn: ${hoi.slice(0, 5).map((k) => k.tenTep).join(", ")}${hoi.length > 5 ? "…" : ""}.`);
        datHangDoi((h) => [...hoi, ...(n < 0 ? [] : con.slice(n)), ...h]);
        datDang(null);
        datDangApDung(false);
      })();
      return;
    }
    const r = moKetQua(dau!);
    if (r && "lop" in r) {
      r.lop.tenTep = dau!.tenTep;
      r.lop.canhBao = [dau!.dang === "kml" && dau!.nguon === "gpx" ? "GPX dùng WGS-84 (kinh độ, vĩ độ)." : "KML/KMZ theo chuẩn OGC dùng WGS-84 (kinh độ, vĩ độ).", ...r.canhBao];
      r.lop.kieu = { ...r.lop.kieu, mau: ["#e53935", "#1e88e5", "#fdd835", "#43a047", "#8e24aa"][duAn.lop.length % 5]! };
      if (!r.lop.doiTuong.length) return bao("canh-bao", `${dau!.tenTep}: tệp không có hình vẽ nào nên không thêm lớp. Dữ liệu đang có không bị đổi.`);
      themLop([r.lop], `Mở ${dau!.tenTep}: ${r.lop.doiTuong.length} đối tượng`);
      if (choToaDo.current && !con.length) (choToaDo.current = false), datHop({ loai: "toa-do-thua", lopId: r.lop.id });
    }
  }, [hop, hangDoi, dangApDung, moKetQua, themLop, duAn.lop.length]);

  /** Đưa các tệp đã đọc vào tab đang mở, hoặc mỗi tệp một tab. */
  const nhanTep = (kq: KetQuaNhom[], noi: "tab-nay" | "tab-moi" | "chung") =>
    datHangDoi((h) => [...h, ...kq.map((k, i): ChoMo => (noi === "tab-moi" || (noi === "chung" && !i) ? { ...k, tabMoi: noi === "chung" ? "Dự án mới" : k.tenTep.replace(/\.[^.]+$/, "") } : k))]);
  useEffect(() => {
    if (hop || !choNoi) return;
    datHop({ loai: "noi-mo", kq: choNoi });
    datChoNoi(null);
  }, [hop, choNoi]);

  const moTep = useCallback(
    async (files: File[]) => {
      choToaDo.current = false;
      if (!files.length) return;
      const niem = files.find((f) => f.name.toLowerCase().endsWith(`.${DUOI_NIEM}`));
      if (niem) return datHop({ loai: "niem-phong", tep: niem });
      const dsDuAn = files.filter((f) => f.name.toLowerCase().endsWith(`.${DUOI_DU_AN}`));
      if (dsDuAn.length) {
        if (banTab()) return;
        const hong: string[] = [];
        for (const f of dsDuAn) {
          try {
            datDang(`Đang mở ${f.name}…`);
            const u8 = new Uint8Array(await f.arrayBuffer());
            const da = await moDuAnNen(u8);
            const noi = await timNoiDuAn(f.name, u8);
            const daMo = noi && kho.dsTab.find((t) => t.tep.noi === noi);
            if (daMo) {
              if (daMo.id !== kho.tab.id) catGiaoDien(), kho.chonTab(daMo.id), hienGiaoDien(daMo);
              bao("thong-tin", `Dự án ${f.name} đang mở sẵn ở một tab.`);
            } else if (!moTab(da, `Mở dự án ${f.name}`, { tep: { ten: f.name, noi } })) break;
          } catch (e) {
            const s = `${f.name}: ${thongDiepLoi(e)}`;
            bao("loi", s);
            hong.push(s);
          } finally {
            datDang(null);
          }
        }
        if (hong.length) datHop({ loai: "thong-bao", tieuDe: "Không mở được dự án", noiDung: [...hong, "Nếu dự án từng mở trên máy này, bấm Mới trong nhóm Tệp để xem có bản tự lưu nào khôi phục được. Dữ liệu đang mở không bị đổi."] });
        const khac = files.filter((f) => !dsDuAn.includes(f));
        if (khac.length) bao("canh-bao", `Đã mở ${dsDuAn.length - hong.length} dự án. Chưa mở ${khac.map((f) => f.name).join(", ")}: mở lại các tệp này để thêm vào dự án.`);
        return;
      }
      // tệp ghi chú từ bản đồ trên điện thoại có đuôi .geojson như tệp bản đồ thường: nhận theo dấu hiệu bên trong
      const nho = files.filter((f) => /\.(geojson|json|txt)$/i.test(f.name) && f.size < 3e7), gc: [File, string][] = [];
      if (nho.length) {
        const { laGhiChu } = await import("../loi/ghi-chu-thuc-dia");
        for (const f of nho) { const s = await f.text(); if (laGhiChu(s)) gc.push([f, s]); }
      }
      if (gc.length) {
        datHop({ loai: "ghi-chu", vanBan: gc.map((x) => x[1]) });
        files = files.filter((f) => !gc.some((x) => x[0] === f));
        if (files.length) bao("canh-bao", `Đang nạp ghi chú thực địa. Chưa mở ${files.map((f) => f.name).join(", ")}: mở lại các tệp này sau.`);
        return;
      }
      datDang(`Đang đọc ${files.length} tệp…`);
      try {
        const vao: { ten: string; u8: Uint8Array; nguon: unknown }[] = await Promise.all(files.map(async (f) => ({ ten: f.name, u8: new Uint8Array(await f.arrayBuffer()) as Uint8Array, nguon: f as unknown })));
        const can = vao.filter((t) => t.u8.length);
        const rong = vao.filter((t) => !t.u8.length);
        if (rong.length) bao("canh-bao", `Tệp rỗng (0 byte), bỏ qua: ${rong.map((t) => t.ten).join(", ")}.`);
        if (!can.length) return;
        const canGdal = can.some((t) => /\.(tab|shp|gpkg|geojson)$/i.test(t.ten));
        if (canGdal) datDang("Đang mở bộ đọc MapInfo, Shapefile, GeoPackage (lần đầu mất vài giây)…");
        else datDang(`Đang đọc ${can.map((t) => t.ten).join(", ")} ở luồng nền — vẫn thao tác được trên bản đồ…`);
        // Đọc DGN/DXF/KML/Excel ở luồng nền (không treo giao diện); chuyển giao bộ đệm tệp, không sao chép.
        const r = await (await import("../loi/nhap/nhom")).nhapNhomTep(can, layGdalTrinhDuyet, (ten, u8) => goiNen("nhapTep", [ten, u8], u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength ? [u8.buffer as ArrayBuffer] : []));
        r.loi.forEach((l) => bao("loi", `${l.ten}: ${l.loi}`));
        if (r.loi.length) datHop({ loai: "thong-bao", tieuDe: "Không mở được một số tệp", noiDung: [...r.loi.map((l) => `${l.ten}: ${l.loi}`), r.ketQua.length ? "Các tệp còn lại vẫn mở bình thường. Dữ liệu đang có không bị đổi." : "Dữ liệu đang có trên bản đồ không bị đổi."] });
        if (!r.ketQua.length) return;
        // Tab còn trống và chỉ một tệp, hoặc đang mở tệp cho việc xuất tọa độ thửa: vào thẳng tab đang mở.
        if (choToaDo.current || (!coNoiDung(duAn) && r.ketQua.length === 1)) nhanTep(r.ketQua, "tab-nay");
        else if (docCaiDat().moTepVao === "hoi") datChoNoi(r.ketQua);
        else nhanTep(r.ketQua, docCaiDat().moTepVao as "tab-nay" | "tab-moi");
      } catch (e) {
        bao("loi", e instanceof LoiNhap ? e.message : `Không đọc được tệp: ${thongDiepLoi(e)}`);
      } finally {
        datDang(null);
      }
    },
    [duAn, kho, bao, ghiNhatKy],
  );

  // Kéo thả tệp vào cửa sổ.
  useEffect(() => {
    const qua = (e: DragEvent) => e.preventDefault();
    const tha = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer?.files.length) void moTep([...e.dataTransfer.files]);
    };
    window.addEventListener("dragover", qua);
    window.addEventListener("drop", tha);
    return () => {
      window.removeEventListener("dragover", qua);
      window.removeEventListener("drop", tha);
    };
  }, [moTep]);

  /* ---------------------------------------------------------------- dự án */
  /** Lưu: ghi lại đúng tệp đã lưu/chọn trước (không hỏi); chưa có thì như Lưu thành. */
  const luuDuAn = async (hoiNoi = false, t: TabDuAn = kho.tab): Promise<boolean> => {
    const duAn = t.duAn;
    if (dangLuu.current) return false;
    dangLuu.current = true;
    datDang("Đang lưu dự án…");
    let tep: TepGhiDan | null = null;
    try {
      const ten = t.tep.ten ?? `${duAn.ten.replace(/[\\/:*?"<>|]+/g, "_")}.${DUOI_DU_AN}`;
      tep = await moTepLuu(ten, hoiNoi ? null : (t.tep.noi ?? null));
      if (!tep) return false;
      const { ghi } = tep;
      await ghiDuAnDan(duAn, ghi, { nen: nenKhoiNen, ghiNho: (d) => goiGhi("luuDuAn", [d]), tienDo: (x) => datDang(`Đang lưu dự án… ${Math.round(x * 100)}%`) });
      const noiMoi = await tep.xong();
      kho.danhDauDaLuu(t, duAn, { ten: noiMoi.split(/[\\/]/).pop() ?? ten, noi: noiMoi });
      if (laBanCai()) themGanDay(duAn.ten, noiMoi);
      bao("thong-tin", `Đã lưu dự án: ${noiMoi} (${duAn.lop.length} lớp, có mã kiểm tra toàn vẹn SHA-256).`);
      return true;
    } catch (e) {
      await tep?.huy().catch(() => undefined);
      bao("loi", `Lưu dự án không thành công: ${thongDiepLoi(e)} Dự án "${duAn.ten}" vẫn mở và chưa lưu; tệp cũ trên máy không bị đổi.`);
      return false;
    } finally {
      dangLuu.current = false;
      datDang(null);
    }
  };
  /** Lưu lần lượt mọi tab có thay đổi; dừng khi người dùng hủy hoặc có lỗi. */
  const luuTatCa = async (): Promise<boolean> => {
    for (const t of kho.dsChuaLuu) if (!(await luuDuAn(false, t))) return false;
    return true;
  };
  const xuatToaDo = async () => {
    const ds = duAn.lop.filter((l) => l.hien && l.doiTuong.length);
    if (!ds.length) return bao("canh-bao", "Không có lớp đang hiện nào có đối tượng để xuất tọa độ.");
    try {
      const tp = ds.some((l) => l.he && laHeDiaLy(l.he)) ? 9 : 3;
      const noi = await taiXuong(await goiGhi("bangToaDo", [ds, tp]), `${duAn.ten.replace(/[\\/:*?"<>|]+/g, "_")}_toa-do.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (noi) bao("thong-tin", `Đã xuất bảng tọa độ ${ds.length} lớp: ${noi}`);
    } catch (e) {
      bao("loi", `Xuất bảng tọa độ không thành công: ${thongDiepLoi(e)}`);
    }
  };
  /** Bản cài: mở dự án theo đường dẫn (chọn bằng hộp thoại Windows hoặc từ danh sách gần đây). */
  const moDuAnTai = async (noi: string | null): Promise<string | null> => {
    try {
      const p = noi ?? ((await goiRust("chon_tep_du_an")) as string | null);
      if (!p) return "";
      datDang("Đang mở dự án…");
      const daMo = kho.dsTab.find((t) => t.tep.noi === p);
      if (daMo) {
        if (daMo.id !== kho.tab.id) catGiaoDien(), kho.chonTab(daMo.id), hienGiaoDien(daMo);
        datHop(null);
        bao("thong-tin", `Dự án "${daMo.duAn.ten}" đang mở sẵn ở tab này.`);
        return null;
      }
      const da = await moDuAnNen(new Uint8Array((await goiRust("doc_tep_du_an", { duongDan: p })) as ArrayBuffer));
      const ten = p.split(/[\\/]/).pop()!;
      // Rust đã ghi nhận tệp vừa đọc: "Lưu" ghi lại đúng tệp này
      if (!moTab(da, `Mở dự án ${ten}`, { tep: { ten, noi: p } })) return "";
      themGanDay(da.ten, p);
      datHop(null);
      return null;
    } catch (e) {
      return thongDiepLoi(e);
    } finally {
      datDang(null);
    }
  };
  const duAnMoiXN = () => datHop({ loai: "bat-dau" });
  const taoDuAn = (d: DuAnTao) => {
    if (d.luuMacDinh) {
      const c = { ...caiDat, heMacDinh: d.he };
      luuCaiDat(c);
      datCaiDat(c);
    }
    let xa: { ten: string; tam: ToaDo } | undefined;
    if (d.xa) {
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const v of d.xa.vung) for (const [x, y] of v[0]!) ((x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y)));
      xa = { ten: d.xa.ten, tam: [(x0 + x1) / 2, (y0 + y1) / 2] };
    }
    if (!moTab({ ...duAnMoiTheoCaiDat(), ten: d.ten, heLamViec: d.he, thongTin: { donVi: d.donVi, xa } }, `Tạo dự án "${d.ten}"`)) return;
    datHop(null);
    if (xa) setTimeout(() => ban2d.current?.phongToiLonLat(xa.tam[0], xa.tam[1], 12), 160);
  };
  const khoiPhuc = async (ds: MucTuLuu[]): Promise<void> => {
    if (banTab()) return;
    datHop(null);
    datDang("Đang khôi phục bản tự lưu…");
    try {
      for (const m of ds) {
        const t = await docBanTuLuu(m.khoa);
        if (!t) bao("loi", `Bản tự lưu của "${m.duAn.ten}" không còn hoặc thiếu dữ liệu.`);
        else if (!moTab(t.duAn, `Khôi phục bản tự lưu "${t.duAn.ten}"`, { chuaLuu: true, thay: m.khoa })) return;
        datTuLuu((x) => x.filter((y) => y.khoa !== m.khoa));
      }
    } finally {
      datDang(null);
    }
  };
  const dangXuat = async () => {
    dangRa.current = true;
    dongPhien();
    if (laBanCai()) await goiRust("dat_chua_luu", { chuaLuu: false }).catch(() => {});
    location.reload(); // dựng lại từ đầu: không để dữ liệu, cài đặt của người trước còn trong bộ nhớ
  };

  /* ---------------------------------------------------------------- sửa đỉnh, tách thửa */
  const coCotDt = (l: LopDuLieu, d: DoiTuong) => TRUONG_DIEN_TICH in d.thuocTinh && (l.nguon === "ket-qua" || "tach_tu" in d.thuocTinh);
  /** Vì sao lớp này không sửa hình trên bản đồ được; null = được. */
  const khongSuaDuoc = (l: LopDuLieu | undefined | null): string | null =>
    !l || l.anh || !l.doiTuong.length ? "Chọn một lớp bản vẽ ở bảng bên trái trước."
    : !l.he ? `Lớp "${l.ten}" chưa khai báo hệ tọa độ.`
    : (l.tenTep ?? "").startsWith("rung-xa:") ? `Lớp "${l.ten}" lấy từ gói bản đồ của tỉnh, chỉ để xem và đối chiếu. Muốn sửa: dùng "Cắt, gộp lớp" tạo lớp riêng rồi sửa lớp đó.`
    : !l.hien ? `Lớp "${l.ten}" đang ẩn — bật hiện lớp trước.`
    : null;
  const suaDinh = (t: ThaoTacDinh | ThaoTacBang): boolean => {
    const l = duAn.lop.find((x) => x.id === t.lopId);
    if (!l) return false;
    if (!l.he || (l.tenTep ?? "").startsWith("rung-xa:")) return bao("canh-bao", khongSuaDuoc(l) ?? "Lớp này không sửa được."), false;
    const tc = { saiSo: laHeDiaLy(l.he) ? 1e-8 : 0.001, chi: giuRanh ? null : t.dtIds[0]! };
    const r = t.kieu === "them-sau" ? themDinhSau(l.doiTuong, t.dtIds[0]!, t.vanh, t.dinh, t.moi, tc) : t.kieu === "doi" ? doiDinh(l.doiTuong, t.goc, t.moi, tc) : t.kieu === "them" ? themDinh(l.doiTuong, t.a, t.b, t.moi, tc) : xoaDinh(l.doiTuong, t.goc, tc);
    if (r.loi) return bao("canh-bao", r.loi), false;
    if (!r.doi.length) return false;
    const daDoi = new Set(r.doi);
    const moi = r.doiTuong.map((d) => (daDoi.has(d.id) && coCotDt(l, d) ? voiKichThuoc(d) : d));
    suaLop(l.id, `${{ doi: "Dời", them: "Thêm", "them-sau": "Thêm", xoa: "Xóa" }[t.kieu]} đỉnh lớp "${l.ten}" (${r.doi.length} đối tượng)`, (x) => ({ ...x, doiTuong: moi }));
    const hong = moi.filter((d) => daDoi.has(d.id) && d.loai === "vung").filter((d) => { const g = dungHinh(d); return !g || loiHinh(g); });
    if (hong.length) bao("canh-bao", `Sau khi sửa, ${hong.map((d) => `"${d.nhan ?? "vùng không nhãn"}"`).slice(0, 3).join(", ")} bị tự cắt — Ctrl+Z để hoàn tác hoặc sửa tiếp.`);
    return true;
  };

  /* ---------------------------------------------------------------- biên tập kiểu CAD */
  const btLyDo = (l: LopDuLieu): string | null =>
    l.anh ? "Lớp ảnh không biên tập được."
    : !l.he ? `Lớp "${l.ten}" chưa khai báo hệ tọa độ.`
    : (l.tenTep ?? "").startsWith("rung-xa:") ? `Lớp "${l.ten}" lấy từ gói bản đồ của tỉnh, chỉ để xem và đối chiếu.`
    : laHeDiaLy(l.he) ? `Lớp "${l.ten}" ở hệ kinh, vĩ độ. Dùng Chuyển hệ để đổi sang VN-2000 rồi biên tập theo mét.`
    : !l.hien ? `Lớp "${l.ten}" đang ẩn, bật hiện lớp trước.`
    : null;
  const nhanGia = useNhanGia(duAn);
  const btLop = lopHienTai && !btLyDo(lopHienTai) ? lopHienTai : null;
  const btIds = useMemo(() => {
    if (!btLop || btTap?.lopId !== btLop.id || !btTap.ids.length) return new Set<string>();
    const co = new Set(btTap.ids), con = new Set(btLop.doiTuong.filter((d) => co.has(d.id)).map((d) => d.id));
    return new Set(btTap.ids.filter((i) => con.has(i))); // giữ thứ tự chọn
  }, [btTap, btLop]);
  const btChon = (lopId: string, ids: string[]) => {
    datBtLoi(null);
    datLopChon(lopId);
    datBtTap({ lopId, ids });
    datChon(ids.length ? { lopId, dtId: ids[ids.length - 1]! } : null);
  };
  const btApDung = (t: ThayDoi) => {
    datBtLoi(null);
    const lop = duAn.lop.find((l) => l.id === t.lopId) ?? null, he = heVe(lop, duAn.heLamViec);
    if (!he) return;
    // chữ, kích thước để lớp riêng: không lẫn vào lớp thửa khi thống kê, xuất
    const TEN = "Ghi chú, kích thước", cungHe = (l: LopDuLieu) => JSON.stringify(l.he) === JSON.stringify(he);
    const nhan = t.ghiChu ? (duAn.lop.find((l) => l.nguon === "ve" && l.ten === TEN && cungHe(l)) ?? null) : lop;
    if (!nhan) {
      const l = taoLop(t.ghiChu ? TEN : `Bản vẽ biên tập (${tenHe(he)})`, "ve", he, t.them, thuTuLop);
      if (t.ghiChu) l.kieu = { ...l.kieu, mau: "#ffeb3b", netDay: 1.5 };
      capNhat(t.moTa, (da) => ({ ...da, lop: [...da.lop, l] }));
      if (!t.ghiChu) datLopChon(l.id);
      return;
    }
    if (!nhan.hien) return datBtLoi(`Lớp "${nhan.ten}" đang ẩn, bật hiện lớp trước.`);
    const moi = nhan.doiTuong.flatMap((d) => (t.thay.get(d.id) ?? [d]).map((x) => (x !== d && x.loai === "vung" && coCotDt(nhan, x) ? voiKichThuoc(x) : x)));
    suaLop(nhan.id, t.moTa, (l) => ({ ...l, doiTuong: [...moi, ...t.them] }));
    const doi = [...t.thay.values(), t.them].flat().filter((d) => d.loai === "vung"), hong = doi.filter((d) => { const g = dungHinh(d); return !g || loiHinh(g); });
    if (hong.length) return datBtLoi(`Kết quả có ${hong.length} vùng tự cắt. Ctrl+Z để hoàn tác hoặc sửa tiếp.`);
    // dời, xoay một thửa làm hở ranh với thửa bên: báo để người dùng biết
    if (t.thay.size) {
      const kh = (q: ToaDo) => `${Math.round(q[0] * 1e3)},${Math.round(q[1] * 1e3)}`, sau = new Set(doi.flatMap((d) => [...moiToaDo(d)].map(kh)));
      const mat = new Set(nhan.doiTuong.filter((d) => d.loai === "vung" && t.thay.has(d.id)).flatMap((d) => [...moiToaDo(d)].map(kh)).filter((k) => !sau.has(k)));
      const ben = mat.size ? nhan.doiTuong.filter((d) => d.loai === "vung" && !t.thay.has(d.id) && [...moiToaDo(d)].some((q) => mat.has(kh(q)))).length : 0;
      if (ben) datBtLoi(`Đã sửa. ${ben} thửa bên có ranh chung không đổi theo, nên có thể hở hoặc chồng ranh.`);
    }
  };
  const btLenh = (lenh: LenhTap) => {
    datBtLoi(null);
    if (!btLop) return datBtLoi("Chọn lớp đang sửa trước.");
    if (lenh === "chon-het") return btChon(btLop.id, btLop.doiTuong.map((d) => d.id));
    const theoId = new Map(btLop.doiTuong.map((d) => [d.id, d])), ds = [...btIds].map((i) => theoId.get(i)!), n = ds.length;
    if (!n) return datBtLoi("Chưa chọn đối tượng nào.");
    try {
      if (lenh === "xoa") btApDung({ moTa: `Xóa ${n} đối tượng khỏi lớp "${btLop.ten}"`, lopId: btLop.id, thay: new Map(ds.map((d) => [d.id, []])), them: [] }), btChon(btLop.id, []), datBtLoi(null);
      else if (lenh === "pha") {
        const thay = new Map(ds.map((d) => [d.id, phaHinh(d)] as const).filter(([id, r]) => r[0]!.id !== id));
        if (!thay.size) throw new Error("Không có vùng hoặc đường nhiều đoạn để phá.");
        btApDung({ moTa: `Phá ${thay.size} hình thành đường`, lopId: btLop.id, thay, them: [] });
        datBtLoi(null);
        btChon(btLop.id, [...thay.values()].flat().map((d) => d.id));
      } else {
        const r = lenh === "gop" ? { bo: ds.filter((d) => d.loai === "vung").map((d) => d.id), them: [gopVung(ds)] } : noiDuong(ds, btThamSo.ho, btThamSo.kinVung);
        // kết quả đứng vào chỗ đối tượng đầu, giữ thứ tự lớp
        const thay = new Map(r.bo.map((id) => [id, r.them.filter((d) => d.id === id)] as const));
        btChon(btLop.id, r.them.map((d) => d.id));
        btApDung({ moTa: lenh === "gop" ? `Gộp ${r.bo.length} vùng thành một` : `Nối ${r.bo.length} đường thành ${r.them.length}`, lopId: btLop.id, thay, them: [] });
      }
    } catch (e) {
      datBtLoi(thongDiepLoi(e));
    }
  };
  const btChuyenLop = (id: string) => {
    const den = duAn.lop.find((l) => l.id === id);
    if (!btLop || !den || !btIds.size) return;
    const ds = btLop.doiTuong.filter((d) => btIds.has(d.id)), tuId = btLop.id;
    capNhat(`Chuyển ${ds.length} đối tượng sang lớp "${den.ten}"`, (da) => ({ ...da, lop: da.lop.map((l) => (l.id === tuId ? { ...l, doiTuong: l.doiTuong.filter((d) => !btIds.has(d.id)) } : l.id === id ? { ...l, doiTuong: [...l.doiTuong, ...ds] } : l)) }));
    btChon(id, ds.map((d) => d.id));
  };
  const moBienTap = () => {
    if (cheDo === "bien-tap") return datCheDo("chon");
    datAnBang(true); // nhường chỗ cho bản đồ; bấm một thẻ ở bảng dưới để mở lại
    datBtCongCu("chon");
    datBtLoi(null);
    datKetQuaDo(null);
    datBtTap(chon ? { lopId: chon.lopId, ids: [chon.dtId] } : null);
    datCheDo("bien-tap");
  };
  const apTach = (l: LopDuLieu, d: DoiTuong, con: DoiTuong[]) => {
    const r = thayBangThuaCon(l.doiTuong, d.id, con, 0.001);
    const moTa = `Tách "${d.nhan ?? "thửa"}" thành ${con.length} thửa: ${con.map((x) => chuDienTich(dienTichDoiTuong(x))).join(" + ")}`;
    suaLop(l.id, moTa, (x) => ({ ...x, doiTuong: r.doiTuong }));
    datChon({ lopId: l.id, dtId: con[0]!.id });
    bao("thong-tin", `${moTa}${r.soThuaBen ? `; thêm đỉnh trên ranh ${r.soThuaBen} thửa bên` : ""}. Thuộc tính chép từ thửa gốc — sửa lại số thửa, chủ sử dụng.`);
  };
  const moTachThua = (chon0?: DoiTuongChon) => {
    const chon1 = chon0 ?? chon;
    const l = duAn.lop.find((x) => x.id === chon1?.lopId), d = l?.doiTuong.find((x) => x.id === chon1?.dtId);
    const ly = !d ? "Bấm chọn một thửa trên bản đồ trước, rồi bấm Tách thửa." : khongSuaDuoc(l) ?? (d.loai !== "vung" ? "Đối tượng đang chọn không phải vùng (thửa)." : laHeDiaLy(l!.he!) ? `Lớp "${l!.ten}" ở hệ kinh/vĩ độ: chuyển lớp sang VN-2000 rồi tách để tính được diện tích.` : null);
    if (ly) return bao("canh-bao", ly);
    datHop({ loai: "tach-thua", lopId: l!.id, dtId: d!.id });
  };

  /* ---------------------------------------------------------------- vẽ, đo */
  const xongVeThua = () => { const id = veThua?.lopId; datCheDo("chon"); datVeThua(null); datKetQuaDo(null); datHop({ loai: "toa-do-thua", ...(id ? { lopId: id } : {}) }); };
  useEffect(() => { if (cheDo !== "ve-vung") datVeThua(null); }, [cheDo]);
  const veXong = (loai: "diem" | "duong" | "vung" | "khoanh" | "diem-khong-che" | "tach-duong", lonLat: ToaDo[]) => {
    if (loai === "khoanh") {
      datPhamVi(lonLat);
      datCheDo("chon");
      datHop({ loai: "chong-lan" });
      return;
    }
    if (loai === "diem-khong-che") return;
    if (loai === "tach-duong") {
      const l = duAn.lop.find((x) => x.id === thuaTach.current?.lopId), d = l?.doiTuong.find((x) => x.id === thuaTach.current?.dtId);
      if (!l?.he || !d) return datCheDo("chon");
      const ve = lonLat.map(hamDoi(WGS84, l.he));
      try {
        apTach(l, d, tachTheoDuong(d, batDiem ? veDinhGoc(ve, duAn.lop.filter((x) => x.hien && JSON.stringify(x.he) === JSON.stringify(l.he)), 0.01) : ve));
        datCheDo("chon");
      } catch (e) {
        bao("canh-bao", thongDiepLoi(e));
      }
      return;
    }
    const he: HeToaDo = duAn.heLamViec ?? WGS84;
    const tdVe = lonLat.map(hamDoi(WGS84, he));
    const td0 = batDiem ? veDinhGoc(tdVe, duAn.lop.filter((l) => l.hien && l.he && JSON.stringify(l.he) === JSON.stringify(he)), laHeDiaLy(he) ? 1e-7 : 0.01) : tdVe;
    // bấm thêm một lần ở điểm cuối trước khi bấm đúp thì có đỉnh trùng: bỏ
    const td = boDinhTrung(td0, laHeDiaLy(he) ? 1e-8 : 0.001, loai === "vung");
    if (td.length < { diem: 1, duong: 2, vung: 3 }[loai]) return bao("canh-bao", `Hình vừa vẽ không đủ ${loai === "vung" ? "3" : "2"} đỉnh khác nhau, chưa thêm vào lớp.`);
    const dt = { id: taoId(), loai, toaDo: td, thuocTinh: { nguon: "vẽ trên bản đồ" } as Record<string, string | number> };
    if (veThua && loai === "vung") {
      const cu = duAn.lop.find((l) => l.id === veThua.lopId && JSON.stringify(l.he) === JSON.stringify(he));
      const l = cu ?? taoLop(`Thửa vẽ trên ảnh (${tenHe(he)})`, "ve", he, [], thuTuLop);
      const dat = { ...dt, nhan: `Thửa ${l.doiTuong.filter((d) => d.loai === "vung").length + 1}` };
      if (cu) suaLop(cu.id, `Vẽ ${dat.nhan}`, (x) => ({ ...x, doiTuong: [...x.doiTuong, dat] }));
      else {
        l.canhBao = ["Thửa vẽ trên ảnh vệ tinh: độ chính xác phụ thuộc ảnh nền và mức phóng, không dùng thay số liệu đo đạc."];
        themLop([{ ...l, doiTuong: [dat] }], "Vẽ thửa trên ảnh vệ tinh");
      }
      datVeThua({ lopId: l.id, so: veThua.so + 1 });
      return;
    }
    const co = duAn.lop.find((l) => l.nguon === "ve" && JSON.stringify(l.he) === JSON.stringify(he));
    if (co) suaLop(co.id, `Vẽ ${loai === "diem" ? "điểm" : loai === "duong" ? "đường" : "vùng"} vào lớp "${co.ten}"`, (l) => ({ ...l, doiTuong: [...l.doiTuong, dt] }));
    else {
      const l = taoLop(`Đối tượng vẽ (${tenHe(he)})`, "ve", he, [dt], thuTuLop);
      l.canhBao = ["Đối tượng vẽ trực tiếp trên bản đồ nền — độ chính xác phụ thuộc ảnh nền và mức phóng, không dùng thay số liệu đo đạc."];
      themLop([l], "Tạo lớp đối tượng vẽ");
    }
  };

  /** Đưa một lô của bản đồ 75 xã vào dự án thành lớp riêng (tọa độ gốc của gói, sửa và xuất được). */
  const themLo = ({ x, lo, tenXa }: LoChon) => {
    const loai = loaiLo(x.l, lo.thuocTinh), dt = loSangDoiTuong([{ phan: lo.phan, thuocTinh: lo.thuocTinh }], `lo${taoId()}`, x.l.truongNhan);
    if (!dt.length) return bao("canh-bao", "Lô này không có hình hợp lệ.");
    const l = taoLop(`${loai} · ${tenXa}`.slice(0, 90), "ket-qua", x.g.he, dt, thuTuLop);
    l.canhBao = [`Một lô của "${x.l.ten}", ${tenXa}; tệp nguồn ${x.g.nguon.tep}; gói tạo ${x.g.ngayTao.slice(0, 10)}.`];
    const mau = x.l.bang[String(lo.thuocTinh[x.l.truongMau] ?? "")]?.mau ?? x.l.mauKhac;
    if (mau && mau !== "none") l.kieu = { ...l.kieu, mau };
    capNhat(`Thêm lô "${loai}" (${tenXa}) vào dự án`, (da) => ({ ...da, lop: [...da.lop, l] }));
    datLopChon(l.id);
    bao("thong-tin", `Đã thêm lô vào dự án, lớp "${l.ten}".`);
  };

  /* ---------------------------------------------------------------- tìm vị trí */
  const timToaDo = (a: number, b: number) => {
    if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return ban2d.current?.phongToiLonLat(b, a), ban3d.current?.phongToiLonLat(b, a);
    if (!duAn.heLamViec || laHeDiaLy(duAn.heLamViec)) return bao("canh-bao", "Tìm theo X, Y cần chọn Hệ làm việc phẳng (VN-2000/UTM) cho dự án.");
    const [lon, lat] = hamDoi(duAn.heLamViec, WGS84)([b, a]);
    ban2d.current?.phongToiLonLat(lon, lat, 18);
    ban3d.current?.phongToiLonLat(lon, lat);
  };

  /* ---------------------------------------------------------------- Google Earth Pro */
  const moGoogleEarth = async () => {
    const ds = duAn.lop.filter((l) => l.hien && l.he && l.doiTuong.length);
    if (!ds.length) return bao("canh-bao", "Chưa có lớp nào đang hiện và đã khai báo hệ tọa độ để đưa sang Google Earth.");
    try {
      const u8 = await goiGhi("banVe", ["kmz", duAn.ten, ds, null, TUY_CHON_BAN_VE]);
      const ten = `${duAn.ten.replace(/[\\/:*?"<>|]+/g, "_")}.kmz`;
      if (laBanCai()) bao("thong-tin", `Đã mở ${ten} bằng ứng dụng mặc định: ${await moBangUngDung(u8, ten)}`);
      else {
        const noi = await taiXuong(u8, ten, "application/vnd.google-earth.kmz");
        if (noi) bao("thong-tin", `Đã lưu ${noi} — mở tệp bằng Google Earth Pro (hoặc kéo vào earth.google.com).`);
      }
    } catch (e) {
      bao("loi", `Không mở được Google Earth Pro: ${thongDiepLoi(e)}. Có thể dùng "Xuất KML" rồi mở tệp thủ công.`);
    }
  };

  /** Ở địa cầu 3D: bay tới các đối tượng (bản đồ 2D đang ẩn). */
  const toi3d = (he: HeToaDo | null | undefined, ds: DoiTuong[] | undefined) => {
    const k = la3d && he && ds?.length ? khungWgs84(ds, he, 0) : null;
    if (k) ban3d.current?.phongToiKhung(k);
  };
  const toiDoiTuong = (lopId: string, dtId: string) => {
    const l = duAn.lop.find((x) => x.id === lopId);
    ban2d.current?.phongToiDoiTuong(lopId, dtId);
    toi3d(l?.he, l?.doiTuong.filter((d) => d.id === dtId));
  };

  const chupBanDo = async () => {
    try {
      let u8 = la3d ? await ban3d.current!.chupAnh() : await ban2d.current!.chupAnh();
      if (!la3d && chupPhai.current) u8 = await ghepHaiAnh(u8, await chupPhai.current());
      const noi = await taiXuong(u8, `${duAn.ten.replace(/[\\/:*?"<>|]+/g, "_")}_ban-do.png`, "image/png");
      if (noi) bao("thong-tin", `Đã lưu ảnh bản đồ: ${noi}`);
    } catch (e) {
      bao("loi", `Chụp bản đồ không thành công: ${thongDiepLoi(e)} (ảnh nền trực tuyến có thể chặn chụp — tắt ảnh nền rồi thử lại).`);
    }
  };

  /* ---------------------------------------------------------------- hệ tọa độ */
  const datHeLamViec = (he: HeToaDo | null, nho: boolean) => {
    if (!cungHe(he, duAn.heLamViec)) capNhat(`Chọn hệ làm việc: ${tenHe(he)}`, (da) => ({ ...da, heLamViec: he }));
    if (!he) return;
    ghiHeDaDung(he);
    if (nho && !cungHe(he, caiDat.heMacDinh)) {
      const c = { ...caiDat, heMacDinh: he };
      try {
        luuCaiDat(c);
        datCaiDat(c);
      } catch (e) {
        return bao("loi", `Đã chọn hệ cho dự án này nhưng không lưu được cài đặt: ${thongDiepLoi(e)}`);
      }
      return bao("thong-tin", `Hệ làm việc: ${tenHe(he)}. Dự án mới cũng dùng hệ này, đổi trong Cài đặt.`);
    }
    bao("thong-tin", `Hệ làm việc: ${tenHe(he)}.`);
  };
  /** Ghi nhận hệ của số liệu, không đổi tọa độ. */
  const khaiHeLop = (ids: string[], he: HeToaDo | null) => {
    const l0 = duAn.lop.find((x) => x.id === ids[0]);
    if (!l0) return;
    capNhat(`Khai báo hệ "${tenHe(he)}" cho ${ids.length > 1 ? `${ids.length} lớp` : `lớp "${l0.ten}"`} (không đổi tọa độ)`, (da) => nhanHeTuLop({ ...da, lop: da.lop.map((x) => (ids.includes(x.id) ? { ...x, he } : x)) }));
    if (he) (ghiHeDaDung(he), setTimeout(() => ban2d.current?.phongToi(l0.id), 80));
  };

  /* ---------------------------------------------------------------- chuột phải */
  const chep = (chu: string, ten: string) => void navigator.clipboard.writeText(chu).then(() => bao("thong-tin", `Đã chép ${ten}: ${chu.replace("\t", "; ")}`), () => bao("loi", `Không chép được. ${ten}: ${chu.replace("\t", "; ")}`));
  const chiHienLop = (ids: string[], ten: string) => {
    datHienCu((c) => (c?.tab === kho.tab.id ? c : { tab: kho.tab.id, hien: new Map(duAn.lop.map((l) => [l.id, l.hien])) }));
    capNhat(`Chỉ hiện "${ten}"`, (da) => ({ ...da, lop: chiHien(da.lop, ids) }));
  };
  const doiHien = (ids: string[], hien: boolean) => capNhat(`${hien ? "Hiện" : "Ẩn"} ${ids.length > 1 ? `${ids.length} lớp` : `lớp "${duAn.lop.find((x) => x.id === ids[0])?.ten ?? ""}"`}`, (da) => ({ ...da, lop: da.lop.map((x) => (ids.includes(x.id) ? { ...x, hien } : x)) }));
  const xemBang = (t: Tab) => (datTab(t), datAnBang(false));
  /** Bảng trái đang thu gọn thì mở ra: việc sắp làm nằm ở đó. */
  const hienBangTrai = () => (chiBanDo && doiChiBanDo(), datBangTrai(true), datMoBangLop(true));
  /** Mục thêm vào menu chuột phải của lớp, nhóm ở bảng bên trái. */
  const mucLop = (ds: LopDuLieu[], ten: string) => {
    const l = ds.length === 1 ? ds[0]! : null, coHinh = ds.filter((x) => x.doiTuong.length), ids = coHinh.map((x) => x.id), laGoi = ds.some((x) => x.tenTep?.startsWith("rung-xa:"));
    const chon1 = (f: () => void) => () => (datLopChon(l!.id), f());
    return (
      <>
        {l && !l.anh && <MucMenu ma="ml-bang" chu="Xem bảng dữ liệu" tat={!l.doiTuong.length} onBam={chon1(() => xemBang("du-lieu"))} />}
        {l && !l.anh && <MucMenu ma="ml-toa-do" chu="Xem bảng tọa độ" tat={!l.doiTuong.length} onBam={chon1(() => xemBang("toa-do"))} />}
        {laGoi && <MucMenu ma="ml-chon-xa" chu="Chọn bản đồ, xã khác…" onBam={() => datMoChonXa(true)} />}
        {l && !laGoi && <MucMenu ma="ml-he" chu={l.he ? "Khai lại, chuyển hệ tọa độ…" : "Khai báo hệ tọa độ…"} onBam={() => datHop({ loai: "he", lopId: l.id })} />}
        {l && !laGoi && !l.anh && <MucMenu ma="ml-dich" chu="Dịch chuyển…" tat={!l.doiTuong.length} onBam={() => datHop({ loai: "dich", lopId: l.id })} />}
        {l && !l.anh && l.doiTuong.length > 0 && (
          <>
            <hr />
            <MucMenu ma="ml-chong-lan" chu="Kiểm tra chồng lấn với lớp khác…" tat={duAn.lop.length < 2} onBam={() => datHop({ loai: "chong-lan", kieu: "hai-lop", lopA: l.id })} />
            <MucMenu ma="ml-loi-hinh" chu="Kiểm tra lỗi hình…" onBam={chon1(() => datHop({ loai: "kiem-tra" }))} />
            {!laGoi && <MucMenu ma="ml-phieu" chu="Kiểm tra rừng, quy hoạch, mỏ…" tat={!l.he && "Khai báo hệ tọa độ trước"} onBam={chon1(() => (datChon(null), datHop({ loai: "phieu" })))} />}
            <MucMenu ma="ml-xu-ly" chu="Cắt, gộp lớp…" onBam={chon1(() => datHop({ loai: "xu-ly" }))} />
          </>
        )}
        {ids.length > 0 && (
          <>
            <hr />
            <MucMenu ma="ml-xuat-cad" chu="Xuất DGN, DXF, DWG…" onBam={() => datHop({ loai: "xuat", dinhDang: "cad", lop: ids })} />
            <MucMenu ma="ml-xuat-kml" chu="Xuất KML, KMZ…" onBam={() => datHop({ loai: "xuat", dinhDang: "kml", lop: ids })} />
            <MucMenu ma="ml-xuat-gis" chu="Xuất Shapefile, GeoPackage, TAB…" onBam={() => datHop({ loai: "xuat-gis", lop: ids })} />
          </>
        )}
        {l && kho.dsTab.length > 1 && <MucMenu ma="ml-chep-tab" chu="Chép sang tab…" onBam={() => datHop({ loai: "chep-tab", lopId: l.id })} />}
      </>
    );
  };
  // Menu mặc định của trình duyệt (Tải lại, In…) làm mất việc đang làm: chỉ để lại ở ô nhập và chỗ đang bôi chữ.
  useEffect(() => {
    const f = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest?.("input,textarea,[contenteditable]") && !window.getSelection()?.toString()) e.preventDefault(); };
    window.addEventListener("contextmenu", f);
    return () => window.removeEventListener("contextmenu", f);
  }, []);

  /* ---------------------------------------------------------------- phím tắt */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "F1") return e.preventDefault(), void (hop || datHop({ loai: "huong-dan" }));
      if (e.key === "F11") return e.preventDefault(), doiChiBanDo();
      if ((e.target as HTMLElement).closest("input,textarea,select,[contenteditable]")) return;
      // Có hộp thoại đang mở: phím tắt không được đổi dự án ở phía sau (chỉ chặn hành vi riêng của trình duyệt).
      if ([...document.querySelectorAll('[aria-modal="true"]')].some((x) => x.getClientRects().length)) return void ((e.ctrlKey || e.metaKey) && /^([zynostw]|Tab)$/i.test(e.key) && e.preventDefault());
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) (e.preventDefault(), ban2d.current?.boDiemCuoi() || kho.hoanTac());
      else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) (e.preventDefault(), kho.lamLai());
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") (e.preventDefault(), void luuDuAn(e.shiftKey));
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n" && !e.shiftKey) (e.preventDefault(), duAnMoiXN());
      else if (e.ctrlKey && (e.key === "Tab" || e.key === "PageDown" || e.key === "PageUp")) {
        e.preventDefault();
        const ds = kho.dsTab, i = ds.findIndex((t) => t.id === kho.tab.id), lui = e.key === "PageUp" || (e.key === "Tab" && e.shiftKey);
        chonTab(ds[(i + (lui ? ds.length - 1 : 1)) % ds.length]!.id);
      } else if (e.ctrlKey && e.key.toLowerCase() === "t") (e.preventDefault(), tabMoi());
      else if (e.ctrlKey && e.key.toLowerCase() === "w") (e.preventDefault(), dongTabHoi(kho.tab.id));
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o") (e.preventDefault(), tepVao.current?.click());
      else if (e.key === "Escape" && cheDo !== "bien-tap") datCheDo("chon"); // biên tập: Esc lùi từng bước, xử lý ở ThanhBienTap
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  /* ---------------------------------------------------------------- trạng thái */
  // biên tập: đọc tọa độ theo hệ của lớp đang sửa, cùng hệ với số gõ ở dòng lệnh
  const heXem = (cheDo === "bien-tap" && heVe(btLop, duAn.heLamViec)) || duAn.heLamViec;
  const toaDoConTro = useMemo(() => {
    if (!conTro) return "—";
    const ll = `φ ${conTro[1].toFixed(7)}°, λ ${conTro[0].toFixed(7)}°`;
    if (!heXem || laHeDiaLy(heXem)) return ll;
    try {
      const [e, n] = hamDoi(WGS84, heXem)(conTro);
      return `X ${dinhDangSo(n, 2)}  Y ${dinhDangSo(e, 2)}  ·  ${ll}`;
    } catch {
      return ll;
    }
  }, [conTro, heXem]);

  const soDoiTuong = duAn.lop.reduce((s, l) => s + l.doiTuong.length, 0);
  useEffect(() => datNguonSoLieu(() => ({ lop: duAn.lop.length, lopHien: duAn.lop.filter((l) => l.hien).length, doiTuong: soDoiTuong, lop75Xa: !!toanTinh && !la3d })));
  const dangDoVe = !["chon", "khoanh"].includes(cheDo), khoaNhacHe = `${kho.tab.id}|${dangDoVe}`;
  const nhacHe = !duAn.heLamViec && (duAn.lop.length > 0 || dangDoVe) && !boNhacHe.has(khoaNhacHe);
  /** lớp có tọa độ, chưa khai hệ: khai được cả loạt (ảnh nền phải khai riêng) */
  const lopKhaiNhanh = duAn.lop.filter((l) => !l.he && !l.anh && l.doiTuong.length && !laLopGoi(l));
  const lopChuaHe = duAn.lop.filter((l) => !l.he && (l.doiTuong.length || l.anh)).length;

  /** Thoát kiểm tra chồng lấn: bỏ vùng đỏ, bảng kết quả, phạm vi khoanh; không đụng tới lớp dữ liệu. */
  const thoatChongLan = () => (datPhien(null), datKqChon(null), datPhamVi(null), datMoLoc(false));
  // Lọc vùng đỏ: gắn với đúng lần kiểm tra, chạy lại hoặc sang dự án khác thì hiện đủ
  const loc = phien && locDat?.luc === phien.luc ? locDat.loc : LOC_TRONG;
  const traLoaiKq = useMemo(() => (phien ? traLoai(phien.ketQua, duAn.lop) : null), [phien, duAn.lop]);
  const loaiLoc = useMemo(() => (phien && moLoc ? cacLoaiLoc(phien.ketQua, traLoaiKq!) : []), [phien, traLoaiKq, moLoc]);
  const ketQuaHien = useMemo(() => (phien ? locKetQua(phien.ketQua, loc, traLoaiKq!) : KQ_RONG), [phien, loc, traLoaiKq]);
  type TuyNut = { tieuDe?: string; tat?: boolean; chon?: boolean; ma?: string };
  const nut = (nhan: string, bieuTuong: string, f: () => void, o: TuyNut = {}) => (
    <button className={`nut-cong-cu${o.chon ? " chon" : ""}`} onClick={f} disabled={o.tat} title={o.tieuDe ?? nhan} data-nut={o.ma}>
      <BieuTuong ten={bieuTuong} co={26} /><span>{nhan}</span>
    </button>
  );
  /** Nút hay dùng, luôn hiện ở bên phải thanh công cụ; cùng việc với nút trong nhóm. */
  const nutNhanh = (nhan: string, bieuTuong: string, f: () => void, o: TuyNut) => (
    <button className={`nut-nhanh${o.chon ? " chon" : ""}`} onClick={f} disabled={o.tat} title={`${nhan}: ${o.tieuDe}`} aria-label={nhan} data-nut-nhanh={o.ma}><BieuTuong ten={bieuTuong} co={20} /><span>{nhan}</span></button>
  );

  return (
    <div className={`ung-dung${chiBanDo ? " chi-ban-do" : ""}${thanhTren ? "" : " an-tren"}${bangTrai ? "" : " an-trai"}`}>
      <header className="thanh-dau">
        <div className="ten-ud">
          <img className="ten-ud-dau" src="/bieu-tuong.svg" alt="" />
          <div className="ten-ud-chu">
            <b>GIS Sơn La</b>
            <span>
              <input ref={oTen} className="ten-du-an" value={duAn.ten} onChange={(e) => capNhat("Đổi tên dự án", (da) => ({ ...da, ten: e.target.value }), "ten-du-an")} aria-label="Tên dự án" title="Tên dự án của tab đang mở, bấm để sửa" />
              {kho.chuaLuu && <span className="chua-luu" title="Có thay đổi chưa lưu ra tệp .bvtd (Ctrl+S)">● chưa lưu</span>}
            </span>
          </div>
        </div>
        <ThanhTab ds={kho.dsTab} dang={kho.tab.id} onChon={chonTab} onDong={dongTabHoi} onMoi={tabMoi} onDoiTen={() => oTen.current?.select()} onDoiCho={kho.doiCho} />
        <div className="nhom-phu" role="group" aria-label="Phần mềm">
          <TaiXuongGanDay />
          <button className="nut-phu" onClick={() => datThanhTren(!thanhTren)} aria-pressed={!thanhTren} title={thanhTren ? "Thu gọn thanh công cụ phía trên" : "Hiện thanh công cụ phía trên"} aria-label={thanhTren ? "Thu gọn thanh trên" : "Hiện thanh trên"} data-nut="thu-thanh-tren"><BieuTuong ten="thanhTren" co={18} /></button>
          <button className="nut-phu" onClick={() => datBangTrai(!bangTrai)} aria-pressed={!bangTrai} title={bangTrai ? "Thu gọn bảng bên trái" : "Hiện bảng bên trái"} aria-label={bangTrai ? "Thu gọn bảng trái" : "Hiện bảng trái"} data-nut="thu-bang-trai"><BieuTuong ten="bangTrai" co={18} /></button>
          <button className="nut-phu" onClick={doiChiBanDo} title="Chỉ xem bản đồ: ẩn mọi thanh, bấm F11 để hiện lại" aria-label="Chỉ xem bản đồ" data-nut="chi-ban-do"><BieuTuong ten="toanManHinh" co={18} /></button>
          <div className="cum-nut" role="group" aria-label="Tài khoản, cài đặt, hướng dẫn, giới thiệu">
            <button className="nut-phu" onClick={() => datHop({ loai: "tai-khoan" })} title={`Tài khoản: ${tk.hoTen} (${tk.ten}). Đổi mật khẩu, đăng xuất`} aria-label="Tài khoản" data-nut="tai-khoan"><BieuTuong ten="nguoi" co={18} /></button>
            <button className="nut-phu" onClick={() => datHop({ loai: "cai-dat" })} title="Cài đặt mặc định: hệ tọa độ, đơn vị diện tích, bản đồ nền…" aria-label="Cài đặt mặc định" data-nut="cai-dat"><BieuTuong ten="banhRang" co={18} /></button>
            <button className="nut-phu" onClick={() => datHop({ loai: "huong-dan" })} title="Hướng dẫn sử dụng, tìm theo từ khóa (F1)" aria-label="Hướng dẫn sử dụng" data-nut="huong-dan"><BieuTuong ten="huongDan" co={18} /></button>
            <button className="nut-phu" onClick={() => datHop({ loai: "gioi-thieu" })} title="Giới thiệu, bản quyền, phiên bản, cập nhật" aria-label="Giới thiệu phần mềm" data-nut="gioi-thieu"><BieuTuong ten="thongTin" co={18} /></button>
          </div>
        </div>
        <input ref={tepVao} type="file" multiple hidden onChange={(e) => (void moTep([...(e.target.files ?? [])]), (e.target.value = ""))}
          accept=".dgn,.dxf,.dwg,.kml,.kmz,.gpx,.tab,.map,.dat,.id,.ind,.mif,.mid,.shp,.shx,.dbf,.prj,.cpg,.gpkg,.geojson,.json,.xlsx,.xlsm,.xls,.csv,.txt,.png,.jpg,.jpeg,.tif,.tiff,.jgw,.pgw,.tfw,.wld,.bvtd,.gisnp" data-tep="mo" />
      </header>
      <ThanhCongCu>
        <NhomCongCu ten="Tệp" bieuTuong="moTep">
          {nut("Mới", "moi", duAnMoiXN, { tieuDe: "Tạo dự án mới (Ctrl+N)", ma: "moi" })}
          {nut("Mở", "moTep", () => tepVao.current?.click(), { tieuDe: "Mở dự án .bvtd hoặc dữ liệu: DGN, DXF, DWG, KML/KMZ, GPX, MapInfo TAB/MIF, Shapefile, Excel, CSV, TXT, ảnh (Ctrl+O)", ma: "mo-du-lieu" })}
          {nut("Lưu", "luu", () => void luuDuAn(), { tieuDe: kho.tab.tep.noi ? `Lưu vào ${kho.tab.tep.noi} (Ctrl+S)` : "Lưu dự án .bvtd (Ctrl+S)", ma: "luu" })}
          {nut("Lưu thành", "luuThanh", () => void luuDuAn(true), { tieuDe: "Lưu dự án thành tệp khác (Ctrl+Shift+S)", ma: "luu-thanh" })}
          {nut("Đóng", "dong", () => dongTabHoi(kho.tab.id), { tat: !coNoiDung(duAn) && kho.dsTab.length < 2, tieuDe: "Đóng tab đang mở (Ctrl+W)", ma: "dong-du-an" })}
        </NhomCongCu>
        <NhomCongCu ten="Tọa độ" bieuTuong="viTri">
          {nut("Nhập tọa độ", "banPhim", () => datHop({ loai: "nhap-tay" }), { tieuDe: "Gõ hoặc dán bảng tọa độ", ma: "nhap-tay" })}
          {nut("Tọa độ từ ảnh", "anhAi", () => datHop({ loai: "ai-toa-do" }), { tieuDe: "AI đọc bảng tọa độ X, Y trong ảnh chụp màn hình (Gemini / Cloudflare) rồi dựng vùng", ma: "ai-toa-do" })}
          {nut("Vẽ thửa, xuất tọa độ", "suaDinh", () => datHop({ loai: "toa-do-thua" }), { tieuDe: "Vẽ thửa trên ảnh vệ tinh hoặc mở hình vẽ từ Google Maps, Google Earth; xuất tọa độ X, Y ra Excel, TXT, DGN, DWG, DXF, KML", ma: "toa-do-thua" })}
          {nut("Chuyển hệ tọa độ", "doiHe", () => lopChon && datHop({ loai: "he", lopId: lopChon }), { tat: !lopHienTai, tieuDe: lopHienTai ? `Khai báo / chuyển hệ tọa độ của lớp "${lopHienTai.ten}"` : "Chuyển hệ tọa độ — chọn một lớp ở bảng bên trái", ma: "chuyen-he" })}
        </NhomCongCu>
        <NhomCongCu ten="Kiểm tra &amp; xử lý" bieuTuong="kiemTraHinh">
          {nut("Kiểm tra chồng lấn", "canhBao", () => datHop({ loai: "chong-lan" }), { tat: duAn.lop.length < 1, tieuDe: "Kiểm tra chồng lấn giữa các lớp", ma: "chong-lan" })}
          {nut("So hai lớp", "soSanh", () => datHop({ loai: "chong-lan", kieu: "hai-lop" }), { tat: duAn.lop.length < 1, tieuDe: "So sánh hình học hai/nhiều bản vẽ: chồng lấn, trùng ranh, giao cắt, điểm trùng", ma: "so-sanh" })}
          {nut("So ranh cũ, mới", "soSanh", () => datHop({ loai: "thu-hoi", che: "so-ranh" }), { tieuDe: "So ranh dự án cũ và mới: phần thêm, phần bớt, thửa bị ảnh hưởng", ma: "so-ranh" })}
          {nut("Kiểm tra lỗi hình", "kiemTraHinh", () => datHop({ loai: "kiem-tra" }), { tat: !soDoiTuong, tieuDe: "Tìm lỗi hình học của lớp: vùng tự cắt, trùng lặp, đỉnh trùng, gai, chồng trong lớp, khe hở; tạo lớp đã sửa", ma: "kiem-tra-hinh" })}
          {nut("Cắt, gộp lớp", "xuLyLop", () => datHop({ loai: "xu-ly" }), { tat: !soDoiTuong, tieuDe: "Cắt theo ranh, giao hai lớp, trừ, gộp vùng, vùng đệm, đường khép kín thành vùng", ma: "xu-ly-lop" })}
        </NhomCongCu>
        <NhomCongCu ten="Bản đồ tỉnh" bieuTuong="banDo">
          {nut("Bản đồ theo xã", "rung", () => datMoChonXa(true), { tieuDe: "Chọn bản đồ và xã cần xem: quy hoạch 3 loại rừng, hiện trạng rừng (2023, 2025), quy hoạch tỉnh, mỏ khoáng sản, ranh giới xã (gói dữ liệu nạp sẵn trong máy)", ma: "rung-xa", chon: moChonXa })}
          {nut("Kiểm tra vị trí", "viTri", () => datHop({ loai: "phieu" }), { tieuDe: "Dán tọa độ hoặc chọn ranh: ra một trang về xã, loại rừng, quy hoạch, mỏ, dự án và khoảng cách gần nhất", ma: "phieu" })}
          {nut("Quét mọi bản đồ", "lop", () => datHop({ loai: "quet" }), { tat: !soDoiTuong, tieuDe: "Chọn ranh: phần mềm tự dò mọi gói bản đồ đã nạp, kê chạm bản đồ nào, loại nào, bao nhiêu m²", ma: "quet" })}
          {nut("So hai bản của gói", "soSanh", () => datHop({ loai: "so-goi" }), { tieuDe: "So gói bản đồ cũ và mới: vùng nào đổi loại, bao nhiêu ha, theo từng xã; xuất Excel, đưa phần đổi lên bản đồ", ma: "so-goi" })}
          {nut("Vùng biến động", "bienDong", () => datHop({ loai: "bien-dong", khungNhin: ban2d.current!.khungNhin() }), { tieuDe: "So ảnh Sentinel-2 hai năm: khoanh chỗ mất hoặc thêm thực vật, mặt nước và tính ha (cần mạng)", ma: "bien-dong" })}
          {nut("Tìm mỏ", "traCuu", () => datHop({ loai: "tim-mo" }), { tieuDe: "Tìm mỏ khoáng sản toàn tỉnh theo tên, mã, loại, xã; xuất Excel", ma: "tim-mo" })}
          {nut("Bản đồ rừng MapInfo", "caiDat", () => (datRungDaMo(true), datHop({ loai: "rung" })), { tieuDe: "Quản lý bản đồ rừng MapInfo: phân tích, tách 03 loại rừng, rừng tự nhiên/trồng, thống kê, xuất GeoPackage, tách gói theo xã", ma: "ban-do-rung" })}
        </NhomCongCu>
        <NhomCongCu ten="Đất đai" bieuTuong="toaNha">
          {nut("Tra giá đất", "tienDat", () => datHop({ loai: "gia-dat", the: "tra" }), { tieuDe: "Tra Bảng giá đất tỉnh theo xã, tuyến đường, vị trí (Nghị quyết 152/2025, 28/2026)", ma: "tra-gia-dat" })}
          {nut("Tính tiền đất", "tienDat", () => datHop({ loai: "gia-dat", the: "tinh" }), { tieuDe: "Dự trù tiền sử dụng đất, tiền thuê đất, lệ phí trước bạ, phí cấp Giấy chứng nhận cho thửa trên bản vẽ; xuất Excel, Word", ma: "tinh-tien-dat" })}
          {nut("Chỉ tiêu sử dụng đất", "bangToaDo", () => datHop({ loai: "chi-tieu" }), { tieuDe: "Đối chiếu cơ cấu sử dụng đất trong hồ sơ với diện tích đo trên bản vẽ; xuất Excel, Word", ma: "chi-tieu" })}
          {nut("Thống kê thu hồi", "bieuDo", () => datHop({ loai: "thu-hoi", che: "thu-hoi" }), { tieuDe: "Cắt thửa đất theo ranh dự án: diện tích thu hồi, còn lại từng thửa, cộng theo chủ và loại đất; xuất Excel", ma: "thu-hoi" })}
        </NhomCongCu>
        <NhomCongCu ten="Hồ sơ dự án" bieuTuong="hoSo">
          {nut("Danh mục dự án", "coSoDuLieu", () => datHop({ loai: "danh-muc" }), { tieuDe: "Tên, chủ đầu tư, diện tích, tình trạng và ranh từng dự án; ranh mới mở tự đối chiếu với danh mục", ma: "danh-muc" })}
          {nut("Hiện trạng dự án", "baoCao", () => datHop({ loai: "hien-trang" }), { tat: !soDoiTuong, tieuDe: "Đối chiếu ranh dự án với 3 loại rừng, hiện trạng rừng, quy hoạch tỉnh, mỏ khoáng sản… rồi xuất báo cáo Word, Excel", ma: "hien-trang" })}
          {nut("Sơ đồ khu đất", "vung", () => datHop({ loai: "so-do" }), { tieuDe: "Vẽ sơ đồ từng thửa, khu đất: số hiệu góc, chiều dài cạnh, bảng tọa độ, diện tích; xuất PDF, Word, nhiều thửa một lần", ma: "so-do" })}
          {nut("Ảnh hiện trường", "chup", () => datHop({ loai: "anh-hien-truong" }), { tieuDe: "Đặt ảnh chụp có GPS lên bản đồ, ghi chú, xuất phụ lục ảnh Word", ma: "anh-hien-truong" })}
          {nut("Ghi chú thực địa", "ghiChu", () => datHop({ loai: "ghi-chu" }), { tieuDe: "Nạp ghi chú lưu từ bản đồ trên điện thoại", ma: "ghi-chu" })}
          {nut("Tìm khu đất", "traCuu", () => datHop({ loai: "tim-khu" }), { tieuDe: "Tìm trong một xã những chỗ đủ diện tích, đúng quy hoạch, tránh rừng, mỏ, không quá dốc theo tiêu chí tự đặt", ma: "tim-khu" })}
          {nut("Kiểm hồ sơ", "kiemTraHinh", () => datHop({ loai: "kiem-ho-so" }), { tieuDe: "Kéo cả thư mục hồ sơ vào: tìm chỗ đảo X, Y, nghi sai kinh tuyến trục, ranh không khép, diện tích không khớp; soạn dự thảo công văn yêu cầu bổ sung", ma: "kiem-ho-so" })}
          {nut("Trọn bộ hồ sơ", "hoSo", () => datHop({ loai: "ho-so" }), { tat: !soDoiTuong, tieuDe: "Xuất một lần mọi tài liệu của một dự án: báo cáo hiện trạng, thống kê thu hồi, chồng lấn, bảng tọa độ, sơ đồ, bản đồ, CAD, KMZ, GIS; kèm danh mục tệp", ma: "ho-so" })}
        </NhomCongCu>
        <NhomCongCu ten="In &amp; xuất tệp" bieuTuong="taiVe">
          {nut("In bản đồ", "mayIn", () => datHop({ loai: "ban-in", khungNhin: ban2d.current!.khungNhin() }), { tat: !soDoiTuong && !toanTinh?.lop.length, tieuDe: "Xuất trang in PDF A4–A0 đúng tỷ lệ: lưới tọa độ, thước, mũi tên Bắc, chú giải, khung tên", ma: "ban-in" })}
          {nut("Bảng tọa độ", "bangToaDo", () => void xuatToaDo(), { tat: !soDoiTuong, tieuDe: "Xuất bảng tọa độ các lớp đang hiện ra Excel", ma: "xuat-toa-do" })}
          {nut("Xuất CAD", "cad", () => datHop({ loai: "xuat", dinhDang: "cad" }), { tat: !soDoiTuong, tieuDe: "Xuất DGN (MicroStation), DXF, DWG", ma: "xuat-cad" })}
          {nut("Xuất KML", "quaCau", () => datHop({ loai: "xuat", dinhDang: "kml" }), { tat: !soDoiTuong, tieuDe: "Xuất KML/KMZ (Google Earth)", ma: "xuat-kml" })}
          {nut("Xuất GIS", "xuatGis", () => datHop({ loai: "xuat-gis" }), { tat: !soDoiTuong, tieuDe: "Xuất Shapefile, GeoPackage, GeoJSON, MapInfo TAB kèm toàn bộ thuộc tính (QGIS, ArcGIS, MapInfo)", ma: "xuat-gis" })}
          {nut("Bản đồ điện thoại", "dienThoai", () => datHop({ loai: "dien-thoai", khungNhin: ban2d.current!.khungNhin() }), { tieuDe: "Gom lớp, ảnh nền của một khu vào một tệp xem trên điện thoại không cần mạng", ma: "dien-thoai" })}
          {nut("Mở Google Earth", "traiDat", () => void moGoogleEarth(), { tat: !soDoiTuong, tieuDe: laBanCai() ? "Xuất KMZ các lớp đang hiện và mở bằng Google Earth Pro" : "Lưu KMZ các lớp đang hiện để mở bằng Google Earth Pro", ma: "google-earth" })}
        </NhomCongCu>
        <div className="hay-dung" role="group" aria-label="Hay dùng">
          {nutNhanh("Mở", "moTep", () => tepVao.current?.click(), { tieuDe: "Mở dự án .bvtd hoặc dữ liệu: DGN, DXF, DWG, KML/KMZ, GPX, MapInfo TAB/MIF, Shapefile, Excel, CSV, TXT, ảnh (Ctrl+O)", ma: "mo-du-lieu" })}
          {nutNhanh("Lưu", "luu", () => void luuDuAn(), { tieuDe: kho.tab.tep.noi ? `Lưu vào ${kho.tab.tep.noi} (Ctrl+S)` : "Lưu dự án .bvtd (Ctrl+S)", ma: "luu" })}
          {nutNhanh("Bản đồ theo xã", "rung", () => datMoChonXa(true), { tieuDe: "Chọn bản đồ và xã cần xem: quy hoạch 3 loại rừng, hiện trạng rừng (2023, 2025), quy hoạch tỉnh, mỏ khoáng sản, ranh giới xã (gói dữ liệu nạp sẵn trong máy)", ma: "rung-xa", chon: moChonXa })}
          {nutNhanh("Kiểm tra chồng lấn", "canhBao", () => datHop({ loai: "chong-lan" }), { tat: duAn.lop.length < 1, tieuDe: "Kiểm tra chồng lấn giữa các lớp", ma: "chong-lan" })}
          {nutNhanh("Vẽ thửa, xuất tọa độ", "suaDinh", () => datHop({ loai: "toa-do-thua" }), { tieuDe: "Vẽ thửa trên ảnh vệ tinh hoặc mở hình vẽ từ Google Maps, Google Earth; xuất tọa độ X, Y ra Excel, TXT, DGN, DWG, DXF, KML", ma: "toa-do-thua" })}
        </div>
      </ThanhCongCu>
      <div className="thanh-ban-do">
        <button className={`nut-he${duAn.heLamViec ? "" : " thieu"}`} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); datMenuHe({ x: r.left, y: r.bottom + 3 }); }} aria-haspopup="menu" data-nut="he-lam-viec"
          title="Hệ làm việc của dự án: dùng để phân tích các lớp khác hệ, hiện tọa độ con trỏ, tìm theo X/Y, vẽ. Bấm để chọn hoặc đổi.">
          <BieuTuong ten="quaCau" co={15} /><span>Hệ làm việc</span><b>{duAn.heLamViec ? tenHe(duAn.heLamViec) : "Chưa chọn, bấm để chọn"}</b><BieuTuong ten="xuong" co={14} />
        </button>
        <div className="nhom-nho" role="group" aria-label="Công cụ bản đồ">
          {(
            [
              ["chon", "conTro", "Chọn đối tượng, xem thông tin"],
              ["do-dai", "thuoc", "Đo khoảng cách"],
              ["do-dien-tich", "dienTich", "Đo diện tích"],
              ["ve-diem", "diem", "Vẽ điểm"],
              ["ve-duong", "duong", "Vẽ đường"],
              ["ve-vung", "vung", "Vẽ vùng"],
              ["khoanh", "khoanh", "Khoanh vùng phân tích chồng lấn"],
            ] as [CheDo, string, string][]
          ).map(([c, b, t]) => (
            <button key={c} className={`nut-vuong${cheDo === c ? " chon" : ""}`} onClick={() => (datCheDo(c), datKetQuaDo(null))} title={t} aria-label={t} disabled={la3d && c !== "chon"} data-che-do={c}><BieuTuong ten={b} co={16} /></button>
          ))}
          <button className={`nut-vuong${cheDo === "sua-dinh" ? " chon" : ""}`} disabled={la3d} title="Sửa đỉnh của lớp đang chọn (dời, thêm, xóa; giữ ranh chung)" aria-label="Sửa đỉnh" data-che-do="sua-dinh"
            onClick={() => { const ly = khongSuaDuoc(lopHienTai); if (ly) return bao("canh-bao", ly); datCheDo(cheDo === "sua-dinh" ? "chon" : "sua-dinh"); datKetQuaDo(null); }}><BieuTuong ten="suaDinh" co={16} /></button>
          <button className="nut-vuong" disabled={la3d} title="Tách thửa đang chọn: theo đường vẽ hoặc theo diện tích" aria-label="Tách thửa" onClick={() => moTachThua()} data-nut="tach-thua"><BieuTuong ten="tachThua" co={16} /></button>
          <button className={`nut-vuong${cheDo === "bien-tap" ? " chon" : ""}`} disabled={la3d} title="Biên tập kiểu CAD: vẽ chính xác, chọn nhiều, di chuyển, sao chép, xoay, song song, cắt, kéo dài, nối, gộp" aria-label="Biên tập" onClick={moBienTap} data-nut="bien-tap"><BieuTuong ten="bienTap" co={16} /></button>
          <button className={`nut-vuong${batDiem ? " chon" : ""}`} onClick={() => datBatDiem(!batDiem)} aria-pressed={batDiem} title={`Bắt điểm khi vẽ, đo: ${batDiem ? "đang bật — con trỏ dính vào đỉnh, cạnh của lớp đang hiện" : "đang tắt"} (lớp từ 20.000 đối tượng: bắt vào phần đang nhìn thấy khi phóng gần)`} aria-label="Bắt điểm" data-nut="bat-diem"><BieuTuong ten="batDiem" co={16} /></button>
        </div>
        <div className="nhom-nho" role="group" aria-label="Hoàn tác">
          <button className="nut-vuong" onClick={kho.hoanTac} disabled={!kho.coHoanTac} title={kho.buocHoanTac ? `Hoàn tác: ${kho.buocHoanTac} (Ctrl+Z)` : "Hoàn tác (Ctrl+Z)"} aria-label="Hoàn tác" data-nut="hoan-tac-bd"><BieuTuong ten="hoanTac" co={16} /></button>
          <button className="nut-vuong" onClick={kho.lamLai} disabled={!kho.coLamLai} title={kho.buocLamLai ? `Làm lại: ${kho.buocLamLai} (Ctrl+Y)` : "Làm lại (Ctrl+Y)"} aria-label="Làm lại" data-nut="lam-lai-bd"><BieuTuong ten="lamLai" co={16} /></button>
        </div>
        <div className="nhom-nho">
          <select value={nen} onChange={(e) => { const n = e.target.value as NenBanDo; if (n === "ngoai-tuyen" && !coNen) return void (bao("canh-bao", "Máy chưa có ảnh nền ngoại tuyến. Tải về hoặc nạp từ tệp trong bảng vừa mở."), datHop({ loai: "goi-mang" })); datNen(n); }} aria-label="Bản đồ nền" data-truong="nen">
            <option value="ve-tinh">Ảnh vệ tinh (Esri World Imagery)</option>
            <option value="dia-hinh">Địa hình (Esri World Topo)</option>
            <option value="ban-do">Bản đồ đường (OpenStreetMap)</option>
            <option value="ngoai-tuyen">Ảnh vệ tinh ngoại tuyến (Sentinel-2)</option>
            <option value="khong">Không nền</option>
          </select>
          <button className={`nut-vuong${moLichSu ? " chon" : ""}`} onClick={() => (moLichSu ? (datMoLichSu(false), datAnhLichSu(null)) : (datMoLichSu(true), datNen("ve-tinh")))} title="Ảnh vệ tinh theo thời gian (mốc ảnh lịch sử, như Google Earth)" aria-label="Ảnh vệ tinh theo thời gian" data-nut="lich-su"><BieuTuong ten="lichSu" co={16} /></button>
          <button className={`nut-vuong${!la3d ? " chon" : ""}`} onClick={() => datLa3d(false)} title="Bản đồ 2D">2D</button>
          <button className={`nut-vuong${la3d ? " chon" : ""}`} onClick={() => (datLa3d(true), datCheDo("chon"))} title="Địa cầu 3D" data-nut="3d">3D</button>
          <button className={`nut-vuong${truot && !la3d ? " chon" : ""}`} aria-pressed={truot && !la3d} onClick={() => (la3d ? (datLa3d(false), datTruot(true)) : datTruot(!truot), datHaiMan(false))} title="So hai bản đồ, hai mốc ảnh bằng thanh trượt" aria-label="So bằng thanh trượt" data-nut="so-truot"><BieuTuong ten="soTruotKhung" co={16} /></button>
          <button className={`nut-vuong${tabPhai ? " chon" : ""}`} disabled={!tabConLai.length} aria-pressed={!!tabPhai} onClick={() => (datTruot(false), la3d ? (datLa3d(false), datHaiMan(true)) : datHaiMan(!haiMan))} title={tabConLai.length ? "Xem hai tab cạnh nhau" : "Xem hai tab cạnh nhau (cần mở từ hai tab)"} aria-label="Xem hai tab cạnh nhau" data-nut="hai-man"><BieuTuong ten="haiMan" co={16} /></button>
          <button className="nut-vuong" onClick={() => (la3d ? ban3d.current?.phongToi() : ban2d.current?.phongToi())} title="Phóng tới toàn bộ dữ liệu" aria-label="Phóng tới toàn bộ dữ liệu"><BieuTuong ten="phongToan" co={16} /></button>
          <button className="nut-vuong" onClick={() => void chupBanDo()} title="Lưu ảnh bản đồ (PNG)" aria-label="Lưu ảnh bản đồ (PNG)"><BieuTuong ten="chup" co={16} /></button>
        </div>
        {moLichSu && nen === "ve-tinh" && (
          <ThanhLichSu tamNhin={() => (la3d ? ban3d.current : ban2d.current)?.tamNhin() ?? { lon: 103.9, lat: 21.3, z: 10 }} chon={anhLichSu} onChon={datAnhLichSu} onDong={() => (datMoLichSu(false), datAnhLichSu(null))} />
        )}
        <OTim lop={duAn.lop} onToaDo={timToaDo}
          onXa={(x) => { const k = khungBao(x.vung.flatMap((v) => v[0] ?? []))!; ban2d.current?.phongToiKhung(k); ban3d.current?.phongToiKhung(k); }}
          onDoiTuong={(k) => {
            const l = duAn.lop.find((x) => x.id === k.lopId), d = l?.doiTuong.find((x) => x.id === k.dtId);
            if (!l?.he || !d) return;
            datLopChon(l.id);
            datChon({ lopId: l.id, dtId: d.id });
            toiDoiTuong(l.id, d.id);
          }} />
      </div>

      {tuLuu.length > 0 && hop?.loai !== "bat-dau" && (
        <div className="bang-khoi-phuc" data-khoi-phuc>
          Có bản tự lưu:
          {tuLuu.slice(0, 3).map((t) => (
            <button key={t.khoa} title={`${t.duAn.lop.length} lớp`} onClick={() => void khoiPhuc([t])}>Khôi phục "{t.duAn.ten}" · {t.duAn.lop.length} lớp · {new Date(t.luc).toLocaleString("vi-VN")}</button>
          ))}
          {tabLanTruoc(tuLuu).length > 1 && <button onClick={() => void khoiPhuc(tabLanTruoc(tuLuu))} data-nut="khoi-phuc-het">Mở lại cả {tabLanTruoc(tuLuu).length} tab lần trước</button>}
          <button onClick={() => datTuLuu([])}>Để sau</button>
        </div>
      )}
      {lanTruoc && hop?.loai !== "bat-dau" && (
        <div className="bang-khoi-phuc" role="alert" data-lan-truoc>
          {lanTruoc}{/3D/.test(lanTruoc) && !caiDat.mayYeu ? " Nên bật \"Chế độ đồ họa nhẹ\" trong Cài đặt." : ""}
          <button onClick={() => (datLanTruoc(null), datHop({ loai: "bao-loi" }))} data-nut="lt-bao-loi">Xem nhật ký, lưu tệp báo lỗi…</button>
          <button onClick={() => datLanTruoc(null)}>Đóng</button>
        </div>
      )}
      {napGoi && <div className="bang-khoi-phuc" role="status"><span className="quay" aria-hidden /> {napGoi}</div>}
      {trungDm.ds.map((b) => (
        <div key={b.lopId} className="bang-khoi-phuc" role="alert" data-trung-dm={b.chong.length}>
          Lớp "{b.ten}" chồng lấn {b.chong.length} dự án trong danh mục: {b.chong.slice(0, 3).map((c) => `${c.ten} (${(c.chong / 1e4).toLocaleString("vi-VN", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} ha)`).join("; ")}{b.chong.length > 3 ? "; …" : ""}
          <button onClick={() => (datLopChon(b.lopId), datHop({ loai: "phieu" }))}>Xem phiếu vị trí</button>
          <button onClick={() => trungDm.bo(b.lopId)}>Bỏ qua</button>
        </div>
      ))}
      {kho.loiTuLuu && <div className="bang-khoi-phuc" role="alert">Không tự lưu được ({kho.loiTuLuu}). Hãy lưu dự án ra tệp (Ctrl+S).</div>}

      <div className={`than-chinh${anBang ? " an-bang" : ""}`} ref={(e) => { const r = rongTrai(); if (e && r) e.style.setProperty("--trai", r); }}>
        {bangTrai && !chiBanDo && <KeoRong />}
        {!chiBanDo && <button className="mep-trai" onClick={() => datBangTrai(!bangTrai)} title={bangTrai ? "Thu gọn bảng bên trái" : "Hiện bảng bên trái"} aria-label={bangTrai ? "Thu gọn bảng bên trái" : "Hiện bảng bên trái"} aria-expanded={bangTrai} data-nut="mep-trai"><BieuTuong ten="len" co={14} /></button>}
        <aside className="bang-lop">
          <section className="bang-chinh">
          <h2><button onClick={() => datMoBangLop(!moBangLop)} aria-expanded={moBangLop} data-nut="gap-bang-lop"><BieuTuong ten="lopDac" co={22} /><span>Bản đồ &amp; Lớp dữ liệu</span><BieuTuong ten={moBangLop ? "len" : "xuong"} co={18} /></button></h2>
          <div className="than-bang" hidden={!moBangLop} onContextMenu={(e) => { if ((e.target as HTMLElement).closest("input:not([type=checkbox]),textarea")) return; e.preventDefault(); datMenuBang({ x: e.clientX, y: e.clientY }); }}>
            <BangRungXa moHop={moChonXa && !hop} onMoHop={datMoChonXa} lop={duAn.lop} thuTuLop={duAn.lop.length} onThemLop={themLop} onBao={bao} onThuMuc={() => datHop({ loai: "thu-muc-goi" })}
              onTacDong={() => datHop({ loai: "tac-dong" })} onGoiMang={() => datHop({ loai: "goi-mang" })} goiCoMoi={goiCoMoi} onThongKe={(lop) => datHop({ loai: "thong-ke-xa", lop })}
              onThayLop={(thay, moTa) => capNhat(moTa, (da) => ({ ...da, lop: da.lop.map((l) => {
                const m = thay.get(l.id), mt = m?.kieu.mauTheo, cu = l.kieu.mauTheo;
                if (!m) return l;
                // giữ màu người dùng đã đổi, thêm các loại mới có trong gói
                const mauTheo = cu && mt && cu.truong === mt.truong ? { ...mt, ...cu, bang: { ...mt.bang, ...cu.bang }, nhan: { ...cu.nhan, ...mt.nhan } } : cu;
                return { ...l, doiTuong: m.doiTuong, he: m.he, canhBao: m.canhBao, ngayGoi: m.ngayGoi, kieu: { ...l.kieu, ...(mauTheo ? { mauTheo } : {}) } };
              }) }))}
              xaCoDuLieu={viTri.theoXa} yeuCau={yeuCauXa} onXongYeuCau={() => datYeuCauXa(null)}
              onChenDuoi={(ds, moTa, duoi) => capNhat(moTa, (da) => {
                const i = da.lop.findIndex((x) => x.id === duoi), lop = [...da.lop];
                lop.splice(i < 0 ? 0 : i, 0, ...ds);
                return { ...da, lop: gomNhom(lop) };
              })}
              toanTinh={toanTinh} tienDo={tienDoTT} la3d={la3d} onToanTinh={datToanTinh}
              onChenLop={(ds, moTa) =>
                capNhat(moTa, (da) => {
                  const lop = [...da.lop];
                  for (const l of ds) {
                    const tien = /^rung-xa:[^:]+:/.exec(l.tenTep ?? "")?.[0];
                    let i = -1;
                    if (tien) lop.forEach((x, k) => x.tenTep?.startsWith(tien) && (i = k));
                    lop.splice(i < 0 ? lop.length : i + 1, 0, i < 0 ? l : doiNhom(l, lop[i]!.nhom)); // xã đang nằm trong nhóm tự đặt tên: lớp mới vào cùng nhóm
                  }
                  return { ...da, lop };
                })
              }
              onGoLop={(ids, moTa) => capNhat(moTa, (da) => ({ ...da, lop: da.lop.filter((x) => !ids.includes(x.id)) }))} />
          <TheGap ma="lop" bieuTuong="lopDac" ten="Lớp dữ liệu" phu={`(${duAn.lop.length})`}>
          {!duAn.lop.length && (
            <div className="trong">
              <p>Chưa có dữ liệu.</p>
              <button className="chinh" onClick={() => tepVao.current?.click()}>Mở tệp bản vẽ / bản đồ…</button>
              <p className="tt">Hoặc kéo thả tệp DGN, DXF, DWG, KMZ, MapInfo (TAB kèm MAP/DAT/ID, hoặc MIF/MID), Excel, ảnh vào cửa sổ.</p>
            </div>
          )}
          <DanhSachLop lop={duAn.lop} lopChon={lopChon} onChon={datLopChon}
            onHien={doiHien} mucThem={mucLop} moTaoNhom={moTaoNhom}
            onDoiMau={(id, mau) => suaLop(id, "Đổi màu lớp", (x) => ({ ...x, kieu: { ...x.kieu, mau } }), "mau")}
            onDoiThuTu={(ds, moTa) => capNhat(moTa, (da) => ({ ...da, lop: ds.map((l) => { const x = da.lop.find((y) => y.id === l.id); return x ? doiNhom(x, l.nhom) : l; }) }))}
            onChiHien={chiHienLop}
            onHienLai={hienCu?.tab === kho.tab.id && duAn.lop.some((l) => hienCu.hien.has(l.id) && hienCu.hien.get(l.id) !== l.hien) ? () => {
              capNhat("Hiện lại các lớp như trước", (da) => ({ ...da, lop: da.lop.map((l) => ({ ...l, hien: hienCu.hien.get(l.id) ?? l.hien })) }));
              datHienCu(null);
            } : null}
            onXoa={(ids) => datHop({ loai: "xoa", lopIds: ids })}
            onPhongToi={(id) => {
              const l = duAn.lop.find((x) => x.id === id);
              if (!l) return;
              if (!l.he) return bao("canh-bao", `Lớp "${l.ten}" chưa khai báo hệ tọa độ nên chưa có vị trí trên bản đồ.`);
              if (la3d) ban3d.current?.phongToi(id);
              else if (ban2d.current?.phongToi(id) === false) return bao("canh-bao", l.anh || l.doiTuong.length ? `Lớp "${l.ten}" đang được dựng, thử lại sau giây lát.` : `Lớp "${l.ten}" chưa có hình nào.`);
              if (!l.hien) bao("thong-tin", `Đã tới vị trí lớp "${l.ten}". Lớp đang ẩn, tích ô bên trái tên lớp để hiện.`);
            }}
            nhanHe={(l) => <span className={`nhan-he${l.he ? "" : " thieu"}`} title={tenHe(l.he)}>{l.he ? (l.he.loai === "VN2000" ? `VN ${l.he.kinhTuyenTruc}°` : l.he.loai === "UTM" ? `UTM${l.he.mui}` : l.he.loai === "WGS84" ? "WGS84" : l.he.loai === "PROJ" ? "PROJ" : "VN địa lý") : "chưa hệ"}</span>}
            dongPhu={(l) => <DongViTri kq={viTri.kq.get(l.id)} daBat={(ma) => duAn.lop.some((x) => x.tenTep?.startsWith(`rung-xa:${ma}:`))} onBat={(x) => (datMoBangLop(true), datYeuCauXa({ ...x, duoiLop: l.id, lan: Date.now() }))} />}
            chiTiet={(l) => (
                    <div className="chi-tiet" onClick={(e) => e.stopPropagation()}>
                      <div className="tt">{l.anh ? `Ảnh ${l.anh.rong}×${l.anh.cao} px` : `${l.doiTuong.length} đối tượng`} {l.tenTep?.startsWith("ghi-chu-dt:") ? " · nạp từ bản đồ trên điện thoại" : <>· nguồn {l.nguon}{l.tenTep ? ` · ${l.tenTep}` : ""}</>}</div>
                      <label>Tên<input value={l.ten} onChange={(e) => suaLop(l.id, "Đổi tên lớp", (x) => ({ ...x, ten: e.target.value }), "ten")} /></label>
                      <label>Độ đục nét {Math.round(l.kieu.doDuc * 100)}%<input type="range" min={0} max={1} step={0.05} value={l.kieu.doDuc} onChange={(e) => suaLop(l.id, `Độ đục lớp "${l.ten}"`, (x) => ({ ...x, kieu: { ...x.kieu, doDuc: Number(e.target.value) } }), "do-duc")} /></label>
                      {!l.anh && <label>Độ đục nền vùng {Math.round(l.kieu.doDucNen * 100)}%<input type="range" min={0} max={1} step={0.05} value={l.kieu.doDucNen} onChange={(e) => suaLop(l.id, `Độ đục nền lớp "${l.ten}"`, (x) => ({ ...x, kieu: { ...x.kieu, doDucNen: Number(e.target.value) } }), "do-duc-nen")} /></label>}
                      {!l.anh && (
                        <div className="luoi-2 nho">
                          <label>Nét (px)<input type="number" min={0.5} max={10} step={0.5} value={l.kieu.netDay} onChange={(e) => suaLop(l.id, "Độ dày nét", (x) => ({ ...x, kieu: { ...x.kieu, netDay: Number(e.target.value) } }), "net-day")} /></label>
                          <label>Kiểu nét<select value={l.kieu.kieuNet} onChange={(e) => suaLop(l.id, "Kiểu nét", (x) => ({ ...x, kieu: { ...x.kieu, kieuNet: e.target.value as "lien" } }))}><option value="lien">Liền</option><option value="dut">Đứt</option><option value="cham">Chấm</option></select></label>
                        </div>
                      )}
                      {!l.anh && <label className="chk"><input type="checkbox" checked={l.kieu.hienNhan} onChange={(e) => suaLop(l.id, "Hiện nhãn", (x) => ({ ...x, kieu: { ...x.kieu, hienNhan: e.target.checked } }))} /> Hiện nhãn</label>}
                      {!l.anh && <ChonMau<LopDuLieu["kieu"]> loai="kieu" nhan="Mẫu kiểu hiển thị" giaTri={() => l.kieu} onAp={(k, ten) => {
                        const { mauTheo, ...con } = k, hop = mauTheo && l.doiTuong.some((d) => mauTheo.truong in d.thuocTinh);
                        suaLop(l.id, `Áp mẫu kiểu "${ten}" cho lớp "${l.ten}"`, (x) => ({ ...x, kieu: { ...con, ...(hop ? { mauTheo } : x.kieu.mauTheo && !mauTheo ? {} : x.kieu.mauTheo ? { mauTheo: x.kieu.mauTheo } : {}) } }));
                        if (mauTheo && !hop) bao("canh-bao", `Mẫu "${ten}" tô màu theo cột "${mauTheo.truong}" nhưng lớp này không có cột đó: chỉ áp nét, độ đục, nhãn.`);
                      }} />}
                      <div className="nut-nho">
                        <button className="nho" onClick={() => (la3d ? ban3d.current?.phongToi(l.id) : ban2d.current?.phongToi(l.id))} disabled={!l.he}>Phóng tới</button>
                        <button className="nho" onClick={() => datHop({ loai: "he", lopId: l.id })}>Hệ tọa độ…</button>
                        <button className="nho" onClick={() => datHop({ loai: "dich", lopId: l.id })} disabled={!!l.anh}>Dịch chuyển…</button>
                        {kho.dsTab.length > 1 && <button className="nho" onClick={() => datHop({ loai: "chep-tab", lopId: l.id })} data-nut="chep-tab">Chép sang tab…</button>}
                        <button className="nho nguy-hiem" onClick={() => datHop({ loai: "xoa", lopIds: [l.id] })}>Xóa lớp</button>
                      </div>
                      {l.canhBao.length > 0 && (
                        <details>
                          <summary>Ghi chú khi nhập ({l.canhBao.length})</summary>
                          <ul className="ghi-chu">{l.canhBao.slice(0, 100).map((c, j) => <li key={j}>{c}</li>)}</ul>
                        </details>
                      )}
                    </div>
            )} />
          </TheGap>
          </div>
          </section>
        </aside>

        <main className="vung-ban-do">
          {matMang && coNen && nen !== "ngoai-tuyen" && nen !== "khong" && (
            <div className="bang-khoi-phuc" data-mat-mang>Máy đang mất mạng, ảnh nền này không tải được.
              <button onClick={() => (datMoLichSu(false), datAnhLichSu(null), datNen("ngoai-tuyen"))} data-nut="dung-ngoai-tuyen">Dùng ảnh nền ngoại tuyến</button></div>
          )}
          <div className={`khung-ban-do${tabPhai ? " hai-man" : ""}`}>
          {!chiBanDo && <button className="mep-tren" onClick={() => datThanhTren(!thanhTren)} title={thanhTren ? "Thu gọn thanh công cụ phía trên" : "Hiện thanh công cụ phía trên"} aria-label={thanhTren ? "Thu gọn thanh công cụ phía trên" : "Hiện thanh công cụ phía trên"} aria-expanded={thanhTren} data-nut="mep-tren"><BieuTuong ten={thanhTren ? "len" : "xuong"} co={14} /></button>}
          {chiBanDo && <button className="hien-lai-thanh" onClick={doiChiBanDo} data-nut="hien-lai-thanh"><BieuTuong ten="toanManHinh" co={15} /> Hiện lại các thanh <kbd>F11</kbd></button>}
          {NHAN_CHE_DO[cheDo] && (
            <div className="goi-y-che-do">
              {veThua ? (veThua.so ? "Bấm từng góc thửa, bấm đúp để khép" : "Phóng tới khu đất, bấm từng góc thửa, bấm đúp để khép") : NHAN_CHE_DO[cheDo]}
              {cheDo === "sua-dinh" && <> · lớp <b>{khongSuaDuoc(lopHienTai) ?? lopHienTai!.ten}</b> <label className="chk" title="Đỉnh, cạnh trùng nhau của các thửa liền kề trong lớp cùng đổi theo, không sinh khe hở hay chồng lấn"><input type="checkbox" checked={giuRanh} onChange={(e) => datGiuRanh(e.target.checked)} data-truong="giu-ranh" /> Giữ ranh chung</label></>}
              {batLon === "xa" && cheDo !== "chon" && cheDo !== "sua-dinh" && <b data-bat-xa> · Phóng gần thêm để bắt điểm vào lớp lớn</b>}
              {veThua && cheDo === "ve-vung" && <><b data-ve-thua={veThua.so}>Đã vẽ {veThua.so} thửa</b><button className="nho" onClick={xongVeThua} data-nut="xong-ve-thua">{veThua.so ? "Xong, xuất tọa độ" : "Quay lại"}</button></>}
              {" "}· Esc để thoát
              {cheDo.startsWith("ve-") && !veThua && !duAn.heLamViec && <b> — chưa chọn hệ làm việc</b>}
            </div>
          )}
          {ketQuaDo && (
            <div className="ket-qua-do">
              {ketQuaDo.loai === "dai" ? `Chiều dài: ${dinhDangSo(ketQuaDo.giaTri, 3)} m` : `Diện tích: ${chuDienTich(ketQuaDo.giaTri)}`}
              <small> — {ketQuaDo.cachTinh}</small>
              <button className="nho" onClick={() => datKetQuaDo(null)} aria-label="Đóng">×</button>
            </div>
          )}
            <div style={{ display: la3d ? "none" : "block", position: "absolute", inset: 0, right: tabPhai ? "50%" : 0 }}>
              <BanDo2D
                ref={ban2d}
                duAn={duAn}
                doKhiVe={!!veThua}
                onLoiVe={(s) => bao("loi", s)}
                nen={nen}
                anhLichSu={moLichSu ? anhLichSu : null}
                cheDo={cheDo}
                toanTinh={toanTinh}
                onToanTinh={datTienDoTT}
                onLoToanTinh={datDsLo}
                loSang={dsLo[0] ?? null}
                chon={chon}
                ketQua={ketQuaHien}
                heKetQua={phien?.he ?? null}
                ketQuaChon={kqChon}
                phamVi={phamVi}
                diemKhongChe={diemLoi}
                nhanGia={nhanGia}
                bienTap={{ lopSua: btLop, he: heVe(btLop, duAn.heLamViec), congCu: btCongCu, thamSo: btThamSo, tap: btIds, batDiem, khoa: btKhoa, lyDo: btLyDo, onTap: btChon, onThayDoi: btApDung, onNguon: (lopId, id) => datHop({ loai: "chep-tt", lopId, id }), onNhac: datBtNhac, onBao: datBtLoi }}
                batDiem={batDiem}
                onBatLon={datBatLon}
                lopSua={khongSuaDuoc(lopHienTai) ? null : lopHienTai!.id}
                giuRanh={giuRanh}
                onSuaDinh={suaDinh}
                onChon={(c) => (datChon(c), c && (datLopChon(c.lopId), datTab("thuoc-tinh"), datAnBang(false)))}
                onChuotPhai={datBamPhai}
                onChonKetQua={(id) => (datKqChon(id), id && datTab("ket-qua"))}
                onConTro={(c) => (datConTro(c), banPhu.current?.datDauTro(c))}
                onTyLe={datTyLe}
                onDo={datKetQuaDo}
                onVeXong={veXong}
              />
            </div>
            {tabPhai && <BanDoPhu tab={tabPhai} dsTab={tabConLai} onTab={datIdPhai} chinh={() => ban2d.current} cungDi={cungDi} onCungDi={datCungDi} nen={nen} anhLichSu={moLichSu ? anhLichSu : null}
              dangKy={(a) => (banPhu.current = a)} onDoi={() => chonTab(tabPhai.id)} onDong={() => datHaiMan(false)} onLoi={(x) => bao("loi", x)} />}
            {truot && !la3d && !tabPhai && <SoTruot key={kho.tab.id} duAn={duAn} tabKhac={tabConLai} coNen={coNen} nen={nen} moc={moLichSu ? anhLichSu : null} toanTinh={toanTinh}
              onTrai={(n, m) => { datNen(n); datAnhLichSu(m); if (m) datMoLichSu(true); }} chinh={() => ban2d.current} cheDo={cheDo} chon={chon} ketQua={ketQuaHien} heKetQua={phien?.he ?? null}
              onChon={(c) => (datChon(c), c && (datLopChon(c.lopId), datTab("thuoc-tinh"), datAnBang(false)))} onConTro={datConTro} dangKy={(f) => (chupPhai.current = f)} onLoi={(x) => bao("loi", x)} onDong={() => datTruot(false)} />}
            {dsLo.length > 0 && !la3d && <TheLo ds={dsLo} onDong={() => datDsLo([])} onBatXa={(c) => datYeuCauXa({ ma: c.lo.ma, ten: c.tenXa, duoiLop: "", lan: Date.now() })} onThem={themLo} />}
            {la3d && (
              <Suspense fallback={<div className="tt giua">Đang nạp địa cầu 3D…</div>}>
                <DiaCau3D ref={ban3d} anhLichSu={moLichSu ? anhLichSu : null} onChuotPhai={datBamPhai} chon={chon} duAn={duAn} nen={nen} ketQua={ketQuaHien} heKetQua={phien?.he ?? null} onChon={(c) => (datChon(c), c && (datLopChon(c.lopId), datTab("thuoc-tinh")))} onConTro={datConTro} onCanhBao={(s) => bao("canh-bao", s)} onHong={(s) => (datLa3d(false), bao("canh-bao", s))} />
              </Suspense>
            )}
            {!!phien?.ketQua.length && (
              <div className={`kq-tren-bd${cheDo === "bien-tap" || chiBanDo ? " phai" : ""}${cheDo !== "chon" || ketQuaDo ? " thap" : ""}`} role="status" data-khung="kq-chong-lan">
                <i aria-hidden /><b>Chồng lấn: {ketQuaHien.length < phien.ketQua.length && `${ketQuaHien.length.toLocaleString("vi-VN")}/`}{phien.ketQua.length.toLocaleString("vi-VN")} kết quả</b>
                <button className={`nho${dangLoc(loc) ? " dang-loc" : ""}`} onClick={() => datMoLoc(!moLoc)} aria-expanded={moLoc} title="Chọn vùng đỏ nào hiện trên bản đồ: theo loại, theo diện tích" data-nut="loc-chong-lan">{dangLoc(loc) ? "Đang lọc" : "Lọc"}</button>
                <button className="nho" onClick={() => (datTab("ket-qua"), datAnBang(false), chiBanDo && doiChiBanDo())} data-nut="kq-xem-bang">Xem bảng</button>
                <button className="nho chinh" onClick={thoatChongLan} title="Bỏ các vùng đỏ và bảng kết quả. Lớp dữ liệu giữ nguyên; muốn xem lại thì chạy kiểm tra lại" data-nut="thoat-chong-lan"><BieuTuong ten="tat" co={14} /> Thoát kiểm tra</button>
                {moLoc && <LocChongLan key={String(phien.luc)} loc={loc} loai={loaiLoc} coHep={phien.thongKe.daiHep.so > 0} coSaiSo={!!phien.thongKe.mucTin} onDoi={(l) => datLocDat({ luc: phien.luc, loc: l })} onDong={() => datMoLoc(false)} />}
              </div>
            )}
            {(lopChuaHe > 0 || nhacHe) && (
              <div className="nhac-he">
                {lopChuaHe > 0 ? (
                  <NhacLop key={lopKhaiNhanh.map((l) => l.id).join()} so={lopChuaHe} mau={lopKhaiNhanh.flatMap((l) => diemMau(l.doiTuong) ? [diemMau(l.doiTuong)!] : [])} dau={[duAn.heLamViec, caiDat.heMacDinh]}
                    onKhai={(h) => khaiHeLop(lopKhaiNhanh.map((l) => l.id), h)}
                    onTung={() => { const l = duAn.lop.find((x) => !x.he && (x.doiTuong.length || x.anh)); if (l) (datLopChon(l.id), datHop({ loai: "he", lopId: l.id })); }} />
                ) : (
                  <NhacHe dangVe={cheDo.startsWith("ve-")} macDinh={caiDat.heMacDinh} heLop={duAn.lop.map((l) => l.he)} onChon={datHeLamViec} onKhac={() => datHop({ loai: "he-lam-viec" })} onDong={() => datBoNhacHe(new Set([...boNhacHe, khoaNhacHe]))} />
                )}
              </div>
            )}
          </div>
          {cheDo === "bien-tap" && (
            <ThanhBienTap api={() => ban2d.current?.bienTap() ?? null} congCu={btCongCu} onCongCu={datBtCongCu} thamSo={btThamSo} onThamSo={datBtThamSo}
              lop={btLop} dsLop={duAn.lop.filter((l) => !btLyDo(l))} onLop={(id) => (datLopChon(id), datBtTap(null), datChon(null), datBtLoi(null))}
              soChon={btIds.size} cungHe={duAn.lop.filter((l) => l !== btLop && !btLyDo(l) && JSON.stringify(l.he) === JSON.stringify(btLop?.he))} onChuyenLop={btChuyenLop}
              nhac={btNhac} loi={btLoi} onLoi={datBtLoi} khoa={btKhoa} onKhoa={() => datBtKhoa(!btKhoa)} batDiem={batDiem} onBatDiem={() => datBatDiem(!batDiem)}
              onLenh={btLenh} onHoanTac={() => ban2d.current?.boDiemCuoi() || kho.hoanTac()} onThoat={() => datCheDo("chon")} />
          )}
        </main>

        <BangDuoi
          duAn={duAn}
          lop={lopHienTai}
          chon={chon}
          phien={phien}
          phienCu={!!phien && !phienConDung(phien, kho.dsTab)}
          onChayLai={() => datHop({ loai: "chong-lan" })}
          kqChon={kqChon}
          tab={tab}
          onTab={(t) => startTransition(() => (datTab(t), datAnBang(false)))}
          an={anBang}
          datAn={datAnBang}
          nhatKy={kho.nhatKy}
          onBaoLoi={() => datHop({ loai: "bao-loi" })}
          suaLop={suaLop}
          onSuaDinh={suaDinh}
          giuRanh={giuRanh}
          onGiuRanh={datGiuRanh}
          onChonDoiTuong={(c) => (datChon(c), toiDoiTuong(c.lopId, c.dtId))}
          onChonKetQua={(k) => (datKqChon(k.id), ban2d.current?.phongToiKetQua(k), toi3d(phien?.he, k.hinh?.phan.map((p) => ({ id: "", loai: "duong", toaDo: p.ngoai, thuocTinh: {} }))))}
          onNiem={(maNiem) => datPhien((p) => p && { ...p, maNiem })}
          onXoaKetQua={thoatChongLan} loc={loc} onLoc={(l) => phien && datLocDat({ luc: phien.luc, loc: l })} ketQuaHien={ketQuaHien}
          kiemTra={kiemTra}
          loiChon={loiChon}
          onChonLoi={(i) => {
            datLoiChon(i);
            const l = kiemTra!.loi[i]!;
            if (l.dt && duAn.lop.some((x) => x.id === kiemTra!.lopId)) datChon({ lopId: kiemTra!.lopId, dtId: l.dt });
            if (l.taiDiem) {
              const [lon, lat] = hamDoi(kiemTra!.he, WGS84)(l.taiDiem);
              datLa3d(false);
              ban2d.current?.phongToiLonLat(lon, lat, 20);
            }
          }}
          onThemLop={themLop}
          chupBanDo={() => (la3d ? ban3d.current!.chupAnh() : ban2d.current!.chupAnh())}
          bao={bao}
        />
      </div>

      <footer className="thanh-trang-thai">
        <span className="nut-trang-thai">
          <button className="nho" onClick={kho.hoanTac} disabled={!kho.coHoanTac} title={kho.buocHoanTac ? `Hoàn tác: ${kho.buocHoanTac} (Ctrl+Z)` : "Hoàn tác (Ctrl+Z)"} aria-label="Hoàn tác" data-nut="hoan-tac"><BieuTuong ten="hoanTac" co={15} /></button>
          <button className="nho" onClick={kho.lamLai} disabled={!kho.coLamLai} title={kho.buocLamLai ? `Làm lại: ${kho.buocLamLai} (Ctrl+Y)` : "Làm lại (Ctrl+Y)"} aria-label="Làm lại" data-nut="lam-lai"><BieuTuong ten="lamLai" co={15} /></button>
        </span>
        <span title="Hệ làm việc">Hệ: {duAn.heLamViec ? tenHe(duAn.heLamViec) : "chưa chọn"}</span>
        <span className="con-tro" data-con-tro>{toaDoConTro}</span>
        <span>{!la3d && tyLe ? `Tỷ lệ ≈ 1:${Math.round(tyLe).toLocaleString("vi-VN")}` : ""}</span>
        <span>{duAn.lop.length} lớp · {soDoiTuong.toLocaleString("vi-VN")} đối tượng</span>
        {dang && <span className="quay" aria-hidden />}
        <span className={`xu-ly ${thongBao?.muc ?? ""}`}>{dang ? `${dang}${giay >= 10 ? ` (${giay} giây${giay >= 60 ? " — nếu tệp nhỏ mà chạy lâu bất thường, tệp có thể hỏng: bấm Hủy" : ""})` : ""}` : (thongBao?.s ?? "Sẵn sàng")}</span>
        {dang && <button className="nho huy-nen" onClick={() => (huyViecNen(), datDang(null))} title="Dừng việc đang chạy ở luồng nền">Hủy</button>}
        <CapNhat cn={cn} onMo={() => datHop({ loai: "gioi-thieu" })} />
      </footer>

      {bamPhai && (
        <MenuBanDo coKetQua={!!phien?.ketQua.length} onThoatKetQua={thoatChongLan} bam={bamPhai} lop={duAn.lop} he={duAn.heLamViec} cheDo={cheDo} la3d={la3d} thanhTren={thanhTren} bangTrai={bangTrai} chiBanDo={!!chiBanDo}
          khongSua={khongSuaDuoc} onDong={() => datBamPhai(null)}
          onChon={(c) => (datChon(c), datLopChon(c.lopId), xemBang("thuoc-tinh"))}
          onPhongDt={(c) => (datChon(c), datLopChon(c.lopId), toiDoiTuong(c.lopId, c.dtId))}
          onPhieu={(c) => { if (c) (datChon(c), datLopChon(c.lopId), datHop({ loai: "phieu" })); else datHop({ loai: "phieu", dan: chuViKinh(bamPhai.lonLat!) }); }}
          onQuet={(c) => (datChon(c), datLopChon(c.lopId), datHop({ loai: "quet" }))}
          onTach={(c) => (datChon(c), datLopChon(c.lopId), moTachThua(c))}
          onXoaDt={(c) => {
            const l = duAn.lop.find((x) => x.id === c.lopId), d = l?.doiTuong.find((x) => x.id === c.dtId);
            if (!l || !d) return;
            suaLop(l.id, `Xóa "${d.nhan?.split("\n")[0] || "một đối tượng"}" khỏi lớp "${l.ten}"`, (x) => ({ ...x, doiTuong: x.doiTuong.filter((y) => y.id !== d.id) }));
            datChon(null);
            bao("thong-tin", `Đã xóa một đối tượng của lớp "${l.ten}". Ctrl+Z để lấy lại.`);
          }}
          onAnLop={(l) => doiHien([l.id], false)} onChiHien={(l) => chiHienLop([l.id], l.ten)} onKieuLop={(l) => (hienBangTrai(), datLopChon(l.id))}
          onChep={chep} onDanhDau={() => veXong("diem", [bamPhai.lonLat!])}
          onPhongGan={() => { const [lon, lat] = bamPhai.lonLat!; ban2d.current?.phongToiLonLat(lon, lat, Math.min(20, ban2d.current.tamNhin().z + 2)); }}
          onCheDo={(c) => (datCheDo(c), datKetQuaDo(null))} onBoDiem={() => ban2d.current?.boDiemCuoi()}
          onPhongToan={() => (la3d ? ban3d.current?.phongToi() : ban2d.current?.phongToi())} onChonXa={() => datMoChonXa(true)}
          onThanhTren={() => datThanhTren(!thanhTren)} onBangTrai={() => datBangTrai(!bangTrai)} onChiBanDo={doiChiBanDo} />
      )}
      {menuHe && <MenuHe {...menuHe} he={duAn.heLamViec} macDinh={caiDat.heMacDinh} heLop={duAn.lop.map((l) => l.he)} onChon={datHeLamViec} onKhac={() => datHop({ loai: "he-lam-viec" })} onDong={() => datMenuHe(null)} />}
      {menuBang && (
        <MenuChuot x={menuBang.x} y={menuBang.y} ma="bang-lop" onDong={() => datMenuBang(null)}>
          <MucMenu ma="mt-mo" chu="Mở tệp bản vẽ, bản đồ…" phim="Ctrl+O" onBam={() => tepVao.current?.click()} />
          <MucMenu ma="mt-nhap" chu="Nhập tọa độ…" onBam={() => datHop({ loai: "nhap-tay" })} />
          <MucMenu ma="mt-chon-xa" chu="Bản đồ theo xã…" onBam={() => datMoChonXa(true)} />
          <hr />
          <MucMenu ma="mt-hien-het" chu="Hiện mọi lớp" tat={duAn.lop.every((l) => l.hien)} onBam={() => doiHien(duAn.lop.map((l) => l.id), true)} />
          <MucMenu ma="mt-an-het" chu="Ẩn mọi lớp" tat={!duAn.lop.some((l) => l.hien)} onBam={() => doiHien(duAn.lop.map((l) => l.id), false)} />
          <MucMenu ma="mt-tao-nhom" chu="Tạo nhóm lớp…" tat={duAn.lop.length < 2} onBam={() => datMoTaoNhom(moTaoNhom + 1)} />
          <hr />
          <MucMenu ma="mt-thu" chu="Thu gọn bảng trái" onBam={() => datBangTrai(false)} />
        </MenuChuot>
      )}
      {hop?.loai === "bang" && <HopNhapBang {...hop} thuTuLop={thuTuLop} heGoiY={heGoiY} onDong={() => datHop(null)} onXong={(l) => (themLop([l], `Nhập bảng ${hop.tenTep}: ${l.doiTuong.length} đối tượng`), datHop(null))} />}
      {hop?.loai === "cad" && <HopNhapCad {...hop} thuTuLop={thuTuLop} heGoiY={heGoiY} conLai={hangDoi.filter((k) => k.dang === "cad").length} onDong={() => datHop(null)} onXong={(ds, chung) => ((mauNhap.current.cad = chung), themLop(ds, `Mở bản vẽ ${hop.tenTep}: ${ds.length} lớp`), datHop(null))} />}
      {hop?.loai === "mapinfo" && <HopNhapMapInfo {...hop} thuTuLop={thuTuLop} conLai={hangDoi.filter((k) => k.dang === "mif").length} onDong={() => datHop(null)} onXong={(ds, chung) => ((mauNhap.current.mapinfo = chung), themLop(ds, `Mở bản đồ ${hop.tenTep}: ${ds.reduce((s, l) => s + l.doiTuong.length, 0)} đối tượng`), datHop(null))} />}
      {hop?.loai === "anh" && (
        <HopAnh {...hop} thuTuLop={thuTuLop} heGoiY={heGoiY} onDong={() => datHop(null)} onXong={(ds) => (themLop(ds, `Thêm ảnh ${hop.tenTep}`), datHop(null))}
          onBang={(bang, ghiChu) => datHop({ loai: "bang", tenTep: hop.tenTep, nguon: "anh", trang: [{ ten: "OCR", bang }], ghiChu })} />
      )}
      {hop?.loai === "ai-toa-do" && (
        <HopAiToaDo onDong={() => datHop(null)} onBang={(bang, ghiChu, ten) => datHop({ loai: "bang", tenTep: ten, nguon: "anh", trang: [{ ten: "AI", bang }], ghiChu })} />
      )}
      {hop?.loai === "xuat" && <HopXuat duAn={duAn} dinhDang={hop.dinhDang} lopChon={hop.lop ?? null} onBao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "he" && (() => {
        const l = duAn.lop.find((x) => x.id === hop.lopId);
        if (!l) return null;
        return (
          <HopHeToaDo lop={l} onDong={() => datHop(null)}
            onKhaiBao={(he) => (khaiHeLop([l.id], he), datHop(null))}
            onChuyen={(m) => (themLop([m], `Chuyển lớp "${l.ten}" sang ${tenHe(m.he)} (tạo lớp mới)`), datHop(null))} />
        );
      })()}
      {rungDaMo && (
        <HopRung an={hop?.loai !== "rung"} thuTuLop={duAn.lop.length} lopHienCo={duAn.lop.map((l) => l.id)} onGoLop={(ids, moTa) => capNhat(moTa, (da) => ({ ...da, lop: da.lop.filter((x) => !ids.includes(x.id)) }))} phamViLonLat={phamVi} onThemLop={themLop} onBao={bao} onDong={() => datHop(null)}
          onKhoanh={() => (datHop(null), datLa3d(false), datCheDo("khoanh"))} onMoChongLan={() => datHop({ loai: "chong-lan" })} />
      )}
      {hop?.loai === "chong-lan" && (
        <HopChongLan duAn={duAn} tab={kho.tab.id} tabKhac={(tabPhai ? [tabPhai, ...tabConLai.filter((t) => t !== tabPhai)] : tabConLai) as TabDuAn[]} kieu={hop.kieu} lopA={hop.lopA} onChonHe={() => datHop({ loai: "he-lam-viec" })} phamViLonLat={phamVi} onDong={() => datHop(null)} onKhoanh={() => (datHop(null), datLa3d(false), datCheDo("khoanh"))}
          onXong={(p) => {
            // giữ sai số đã khai ở lớp của tab này để lần sau khỏi nhập lại và lưu cùng dự án
            // Nhớ sai số và loại được tính đã khai để lần sau khỏi nhập lại; loại chỉ nhớ khi khác mặc định.
            const moi = new Map(p.nguon.flatMap((x, i) => {
              if (x.tab !== kho.tab.id) return [];
              const k = p.dsLop[i]!, ra: Partial<LopDuLieu> = {}, loai = k.loaiTinh ?? null;
              if (k.saiSo && JSON.stringify(x.lop.saiSo) !== JSON.stringify(k.saiSo)) ra.saiSo = k.saiSo;
              if (JSON.stringify(locCua(x.lop)) !== JSON.stringify(loai)) ra.loaiTinh = loai;
              return Object.keys(ra).length ? [[x.lop.id, ra] as const] : [];
            }));
            if (moi.size) capNhat("Khai sai số, loại được tính của bản đồ", (da) => ({ ...da, lop: da.lop.map((l) => (moi.has(l.id) ? { ...l, ...moi.get(l.id) } : l)) }));
            datPhien(p);
            datHop(null);
            datTab("ket-qua");
            datAnBang(false);
            ghiNhatKy(p.ketQua.length ? "canh-bao" : "thong-tin", `Kiểm tra chồng lấn (${p.moTaPhamVi}, ngưỡng ${p.tuyChon.nguong} m): ${p.ketQua.length} kết quả, ${p.thongKe.thoiGianMs} ms.`);
            p.thongKe.canhBao.forEach((c) => ghiNhatKy("canh-bao", c));
          }} />
      )}
      {hop?.loai === "kiem-tra" && <HopKiemTra duAn={duAn} lopChon={lopChon} onDong={() => datHop(null)} onXong={(k) => {
        datKiemTra(k);
        datLoiChon(null);
        datHop(null);
        datTab("loi-hinh");
        datAnBang(false);
        ghiNhatKy(k.loi.length ? "canh-bao" : "thong-tin", `Kiểm tra lỗi hình học lớp "${k.tenLop}": ${k.loi.length} lỗi / ${k.soDoiTuong} đối tượng.`);
      }} />}
      {hop?.loai === "xu-ly" && <HopXuLy duAn={duAn} lopChon={lopChon} onDong={() => datHop(null)} onXong={(l, moTa) => {
        themLop([l], moTa);
        datHop(null);
        datTab("du-lieu");
        datAnBang(false);
        bao("thong-tin", moTa);
      }} />}
      {hop?.loai === "tach-thua" && (() => {
        const l = duAn.lop.find((x) => x.id === hop.lopId), d = l?.doiTuong.find((x) => x.id === hop.dtId);
        return l && d ? <HopTachThua lop={l} d={d} onDong={() => datHop(null)} onXong={(con) => (apTach(l, d, con), datHop(null))} onVe={() => ((thuaTach.current = { lopId: l.id, dtId: d.id }), datHop(null), datCheDo("tach-duong"))} /> : null;
      })()}
      {hop?.loai === "hien-trang" && <HopHienTrang duAn={duAn} lopChon={lopChon} chon={chon} bao={bao} onThemLop={themLop} onDong={() => datHop(null)} />}
      {hop?.loai === "tim-khu" && <HopTimKhu duAn={duAn} bao={bao} onThemLop={themLop} onHienTrang={(l, dtId, moTa) => (themLop([l], moTa, l.id), datLopChon(l.id), datChon(dtId ? { lopId: l.id, dtId } : null), datHop({ loai: "hien-trang" }))} onDong={() => datHop(null)} />}
      {hop?.loai === "kiem-ho-so" && <HopKiemHoSo heDuAn={duAn.heLamViec} thuTuLop={thuTuLop} bao={bao} onThemLop={themLop} onDong={() => datHop(null)} />}
      {hop?.loai === "niem-phong" && <HopNiemPhong tep={hop.tep} bao={bao} onThemLop={themLop} onDong={() => datHop(null)} />}
      {hop?.loai === "quet" && <HopQuet duAn={duAn} lopChon={lopChon} chon={chon} bao={bao} onThemLop={themLop} onHienTrang={(id) => (datLopChon(id), datHop({ loai: "hien-trang" }))} onNapGoi={() => (datHop(null), datMoChonXa(true))} onDong={() => datHop(null)} />}
      {hop?.loai === "bien-dong" && <HopBienDong duAn={duAn} lopChon={lopChon} chon={chon} khungNhin={hop.khungNhin} bao={bao} onThemLop={(ds, moTa, id) => (themLop(ds, moTa, id), id && datLopChon(id))} onDoiChieu={(lopId) => datHop({ loai: "doi-chieu-vung", ...(lopId ? { lopId } : {}) })} onDong={() => datHop(null)} />}
      {hop?.loai === "doi-chieu-vung" && <HopDoiChieuVung onXem={(l, d) => (datLopChon(l), ban2d.current?.phongToiDoiTuong(l, d))} duAn={duAn} lopId={hop.lopId} capNhat={capNhat} bao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "ghi-chu" && <HopGhiChu duAn={duAn} vanBan={hop.vanBan} capNhat={capNhat} bao={bao} onPhongToi={(id) => (datLopChon(id), ban2d.current?.phongToi(id), ban3d.current?.phongToi(id))} onDong={() => datHop(null)} />}
      {hop?.loai === "dien-thoai" && <HopDienThoai duAn={duAn} lopChon={lopChon} chon={chon} khungNhin={hop.khungNhin} tt={{ coNen, nen, moc: moLichSu ? anhLichSu : null }} bao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "so-goi" && <HopSoGoi duAn={duAn} bao={bao} onThemLop={themLop} onDong={() => datHop(null)} />}
      {hop?.loai === "tac-dong" && <HopTacDong bao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "phieu" && <HopPhieu dan={hop.dan} duAn={duAn} heGoiY={heGoiY} lopChon={lopChon} chon={chon} bao={bao} onThemLop={themLop} onDong={() => datHop(null)} />}
      {hop?.loai === "danh-muc" && <HopDanhMuc duAn={duAn} lopChon={lopChon} bao={bao} onThemLop={themLop} onDong={() => datHop(null)} />}
      {hop?.loai === "tim-mo" && <HopTimMo thuTuLop={thuTuLop} bao={bao} onThemLop={themLop} onPhongToi={(lon, lat, z) => (ban2d.current?.phongToiLonLat(lon, lat, z), ban3d.current?.phongToiLonLat(lon, lat))} onMoBangXa={() => datMoChonXa(true)} onDong={() => datHop(null)} />}
      {hop?.loai === "so-do" && <HopSoDo anhVt={{ coNen, nen, moc: moLichSu ? anhLichSu : null }} coAnhSan={hop.anh} ghiChu={hop.ghiChu} duAn={duAn} lopChon={lopChon} chon={chon} bao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "thu-hoi" && <HopThuHoi key={hop.che} che={hop.che} duAn={duAn} lopChon={lopChon} chon={chon} bao={bao} onThemLop={themLop} onDong={() => datHop(null)} />}
      {hop?.loai === "anh-hien-truong" && <HopAnhHienTruong duAn={duAn} capNhat={capNhat} bao={bao} onDong={() => datHop(null)}
        onPhongToi={(l, d) => { datLopChon(l); if (d) (datChon({ lopId: l, dtId: d }), datTab("thuoc-tinh"), datAnBang(false), toiDoiTuong(l, d)); else (ban2d.current?.phongToi(l), ban3d.current?.phongToi(l)); }} />}
      {hop?.loai === "huong-dan" && <HopHuongDan onDong={() => datHop(null)} onBai={moBai} onLuyenTap={() => (datHop(null), moLuyenTap())} />}
      {hop?.loai === "ho-so" && <HopHoSo duAn={duAn} lopChon={lopChon} bao={bao} onDong={() => datHop(null)} />}
      {bai && <HuongDanBuoc key={`bai:${bai}`} ma={bai} onDong={() => datBai(null)} onTiep={moBai} onDanhSach={() => (datBai(null), datHop({ loai: "huong-dan" }))} />}
      {hop?.loai === "sao-luu" && <HopSaoLuu daVao chuaLuu={coChuaLuu} onDong={() => datHop(null)} onXong={() => { dangRa.current = true; if (laBanCai()) void goiRust("dat_chua_luu", { chuaLuu: false }).catch(() => {}); location.reload(); }} />}
      {hop?.loai === "thong-ke-xa" && <HopThongKeXa lop={hop.lop} bao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "goi-mang" && <HopGoiMang bao={bao} onDong={() => datHop(null)} onDaKiemTra={(ds) => datGoiCoMoi(ds.filter((d) => d.tt === "moi-hon").map((d) => d.chuDe))} />}
      {hop?.loai === "thu-muc-goi" && <HopThuMucGoi bao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "ban-in" && <HopBanIn duAn={duAn} toanTinh={toanTinh?.lop.length ? toanTinh.lop : null} nen={nen} anhLichSu={moLichSu ? anhLichSu : null} khungNhin={hop.khungNhin} bao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "xuat-gis" && <HopXuatGis duAn={duAn} lopChon={hop.lop} bao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "gioi-thieu" && <HopGioiThieu cn={cn} onDong={() => datHop(null)} onBaoLoi={() => datHop({ loai: "bao-loi" })} />}
      {hop?.loai === "toa-do-thua" && <HopToaDoThua key={hop.lopId ?? ""} anhVt={{ coNen, nen, moc: moLichSu ? anhLichSu : null }} duAn={duAn} heNho={heXuat.current?.duAn === duAn.taoLuc ? heXuat.current.he : null} onNhoHe={(h) => (heXuat.current = { duAn: duAn.taoLuc, he: h })} lopChon={hop.lopId ?? lopChon} bao={bao} onDong={() => datHop(null)} onSoDo={(id, ghiChu, anh) => (datLopChon(id), datHop({ loai: "so-do", ghiChu, anh }))}
        onVe={(id) => { datHop(null); datLa3d(false); datKetQuaDo(null); if (nen === "khong") datNen("ve-tinh"); datCheDo("ve-vung"); datVeThua({ lopId: id, so: 0 }); }}
        onMoTep={(f) => { datHop(null); void moTep(f); choToaDo.current = true; /* sau moTep: hàm này tự xóa cờ của lần trước */ }}
        onDoiTen={(l, d, ten) => suaLop(l, "Đổi tên thửa", (x) => ({ ...x, doiTuong: x.doiTuong.map((y) => (y.id === d ? { ...y, nhan: ten } : y)) }), `ten-thua:${d}`)} />}
      {hop?.loai === "chep-tt" && btLop && (() => {
        const nguon = duAn.lop.find((l) => l.id === hop.lopId)?.doiTuong.find((d) => d.id === hop.id), dich = btLop.doiTuong.filter((d) => btIds.has(d.id) && d.id !== hop.id);
        return nguon && dich.length > 0 && <HopChepThuocTinh nguon={nguon} dich={dich} onDong={() => datHop(null)} onChep={(cot, nhan) => {
          const m = chepThuocTinh(dich, nguon, cot, nhan);
          suaLop(btLop.id, `Chép thuộc tính cho ${m.size} đối tượng`, (l) => ({ ...l, doiTuong: l.doiTuong.map((d) => m.get(d.id) ?? d) }));
          datHop(null);
          datBtCongCu("chon");
          datBtLoi(null);
        }} />;
      })()}
      {hop?.loai === "gia-dat" && <HopGiaDat duAn={duAn} onLuu={(moTa, x, khoa) => capNhat(moTa, (da) => ({ ...da, tienDat: { ...(da.tienDat ?? { thua: [], theo: "đo trên bản vẽ" }), ...(typeof x === "function" ? x(da.tienDat?.thua ?? []) : x) } }), khoa)} onLopGia={(tao) => {
        const cu = duAn.lop.find((l) => l.id === duAn.tienDat?.lopGia), moi = tao(duAn, cu);
        capNhat(`${cu ? "Cập nhật" : "Tạo"} lớp "${moi.ten}"`, (da) => ({ ...da, lop: cu ? da.lop.map((l) => (l.id === cu.id ? moi : l)) : [...da.lop, moi], tienDat: { ...da.tienDat!, lopGia: moi.id } }));
      }} the={hop.the} lopChon={lopChon} chon={chon} bao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "chi-tieu" && <HopChiTieu duAn={duAn} lopChon={lopChon} bao={bao} onDong={() => datHop(null)} />}
      {hop?.loai === "bao-loi" && <HopBaoLoi nhatKy={kho.nhatKy} onDong={() => datHop(null)} trangThai={[`Dự án: ${duAn.lop.length} lớp, ${soDoiTuong.toLocaleString("vi-VN")} đối tượng; ${la3d ? "3D" : "2D"}; nền ${nen}`, `Loại tệp nguồn: ${[...new Set(duAn.lop.map((l) => l.nguon))].join(", ") || "chưa có"}`]} />}
      {hop?.loai === "do-toc-do" && <HopDoTocDo banDo={() => ban2d.current} la3d={la3d} lop={duAn.lop} onDong={() => datHop(null)} />}
      {hop?.loai === "cai-dat" && (
        <HopCaiDat cd={caiDat} chuaCoHe={!duAn.heLamViec} onDoToc={() => datHop({ loai: "do-toc-do" })} onDong={() => datHop(null)}
          onLuu={(c, ap) => {
            try {
              luuCaiDat(c);
            } catch (e) {
              return bao("loi", `Không lưu được cài đặt: ${thongDiepLoi(e)}`);
            }
            const m = docCaiDat();
            if (m.nen !== caiDat.nen) datNen(m.nen);
            datCaiDat(m);
            if (ap) capNhat(`Chọn hệ làm việc: ${tenHe(m.heMacDinh)} (theo Cài đặt)`, (da) => ({ ...da, heLamViec: m.heMacDinh }));
            datHop(null);
            bao("thong-tin", "Đã lưu cài đặt mặc định.");
          }} />
      )}
      {hop?.loai === "nhap-tay" && <HopNhapTay onDong={() => datHop(null)} onTiep={(vb) => { const { bang, phanCach } = tachVanBan(vb); datHop({ loai: "bang", tenTep: "Nhập tay", nguon: "nhap-tay", trang: [{ ten: "Nhập tay", bang }], ghiChu: `Nhập tay/dán, phân cách: ${phanCach}` }); }} />}
      {hop?.loai === "he-lam-viec" && <HopHeLamViec he={duAn.heLamViec} macDinh={caiDat.heMacDinh} onDong={() => datHop(null)} onChon={(he, nho) => (datHeLamViec(he, nho), datHop(null))} />}
      {hop?.loai === "dich" && (() => {
        const l = duAn.lop.find((x) => x.id === hop.lopId);
        return l ? <HopDich lop={l} onDong={() => datHop(null)} onXong={(m) => (themLop([m], `Dịch chuyển lớp "${l.ten}" (tạo lớp mới)`), datHop(null))} /> : null;
      })()}
      {hop?.loai === "xoa" && (() => {
        const ds = duAn.lop.filter((x) => hop.lopIds.includes(x.id));
        if (!ds.length) return null;
        const ten = ds.length === 1 ? `lớp "${ds[0]!.ten}"` : `${ds.length} lớp`;
        return (
          <Hop tieuDe="Xóa lớp" onDong={() => datHop(null)} rong={480}
            chan={<><button onClick={() => datHop(null)}>Giữ lại</button><button className="nguy-hiem" data-nut="xac-nhan-xoa" onClick={() => (capNhat(`Xóa ${ten}`, (da) => ({ ...da, lop: da.lop.filter((x) => !hop.lopIds.includes(x.id)) })), datLopChon(null), datHop(null))}>Xóa {ten}</button></>}>
            <p>Xóa {ds.length === 1 ? <>lớp <b>{ds[0]!.ten}</b> ({ds[0]!.doiTuong.length} đối tượng)</> : <><b>{ds.length} lớp</b>: {ds.map((l) => l.ten).join("; ")}</>} khỏi dự án? Tệp gốc trên máy không bị ảnh hưởng; có thể Hoàn tác (Ctrl+Z).</p>
          </Hop>
        );
      })()}
      {hop?.loai === "bat-dau" && (
        <HopBatDau onHuongDan={() => datHop({ loai: "huong-dan" })} tk={tk} heMacDinh={caiDat.heMacDinh} tuLuu={tuLuu} onTao={taoDuAn} onDong={() => datHop(null)}
          ganDay={laBanCai() ? docGanDay() : []} onMoGanDay={(p) => moDuAnTai(p)} onBoGanDay={boGanDay}
          onMo={() => (laBanCai() ? void moDuAnTai(null).then((l) => l && bao("loi", l)) : (datHop(null), tepVao.current?.click()))} onKhoiPhuc={(ds) => void khoiPhuc(ds)} />
      )}
      {hop?.loai === "tai-khoan" && <HopTaiKhoan tk={tk} onSaoLuu={() => datHop({ loai: "sao-luu" })} onDoi={datTk} onDong={() => datHop(null)} onDangXuat={() => (coChuaLuu ? datHop({ loai: "dang-xuat" }) : void dangXuat())} />}
      {hop?.loai === "dang-xuat" && (
        <Hop tieuDe="Lưu dự án trước khi đăng xuất?" onDong={() => datHop(null)} rong={520}
          chan={<>
            <button onClick={() => datHop(null)}>Tiếp tục làm việc</button>
            <button className="nguy-hiem" onClick={() => void dangXuat()} data-nut="ra-khong-luu">Đăng xuất, không lưu</button>
            <button className="chinh" onClick={() => void luuTatCa().then((da) => (da ? dangXuat() : datHop(null)))} data-nut="ra-luu">Lưu và đăng xuất</button>
          </>}>
          <p>{kho.dsChuaLuu.length > 1 ? <>{kho.dsChuaLuu.length} dự án có thay đổi chưa lưu ra tệp .bvtd: <b>{kho.dsChuaLuu.map((t) => t.duAn.ten).join("; ")}</b>. Bấm lưu thì phần mềm lưu lần lượt từng dự án.</> : <>Dự án <b>{(kho.dsChuaLuu[0] ?? kho.tab).duAn.ten}</b> có thay đổi chưa lưu ra tệp .bvtd.</>}</p>
          <p className="tt">Nếu không lưu, chỉ còn bản tự lưu gần nhất trong máy; đăng nhập lại đúng tài khoản này để khôi phục.</p>
        </Hop>
      )}
      {hop?.loai === "dong-tab" && (() => {
        const t = kho.dsTab.find((x) => x.id === hop.id);
        return t && (
          <Hop tieuDe="Lưu dự án trước khi đóng tab?" onDong={() => datHop(null)} rong={520}
            chan={<>
              <button onClick={() => datHop(null)}>Không đóng</button>
              <button className="nguy-hiem" onClick={() => (datHop(null), dongTab(t.id))} data-nut="dong-tab-khong-luu">Đóng, không lưu</button>
              <button className="chinh" onClick={() => void luuDuAn(false, t).then((da) => (datHop(null), da && dongTab(t.id)))} data-nut="dong-tab-luu">Lưu và đóng</button>
            </>}>
            <p>Dự án <b>{t.duAn.ten}</b> có thay đổi chưa lưu ra tệp .bvtd.</p>
            <p className="tt">Đóng mà không lưu thì chỉ còn bản tự lưu gần nhất trong máy; khôi phục được khi mở lại phần mềm.</p>
          </Hop>
        );
      })()}
      {hop?.loai === "noi-mo" && (() => {
        const n = hop.kq.length, co = coNoiDung(duAn);
        const mo = (noi: "tab-nay" | "tab-moi" | "chung") => {
          if (nhoNoiMo && noi !== "chung") {
            const c = { ...caiDat, moTepVao: noi };
            luuCaiDat(c);
            datCaiDat(c);
          }
          datNhoNoiMo(false);
          datHop(null);
          nhanTep(hop.kq, noi);
        };
        return (
          <Hop tieuDe={n > 1 ? `Mở ${n} tệp vào đâu?` : "Mở tệp vào đâu?"} onDong={() => datHop(null)} rong={600}>
            <p>{hop.kq.map((k) => k.tenTep).join("; ")}</p>
            <div className="chon-noi">
              <button onClick={() => mo("tab-nay")} data-nut="noi-tab-nay"><b>{co ? `Thêm vào tab "${duAn.ten}"` : "Chung một tab"}</b><small>Các lớp nằm chồng trên cùng bản đồ, so sánh và kiểm tra chồng lấn được.</small></button>
              <button onClick={() => mo("tab-moi")} data-nut="noi-tab-moi"><b>{n > 1 ? "Mỗi tệp một tab" : "Mở ở tab mới"}</b><small>Mỗi tab là một dự án riêng: lớp, hoàn tác, tệp lưu không lẫn nhau.</small></button>
              {n > 1 && co && <button onClick={() => mo("chung")} data-nut="noi-chung"><b>Chung một tab mới</b><small>Giữ nguyên tab đang mở.</small></button>}
            </div>
            <label className="chk"><input type="checkbox" checked={nhoNoiMo} onChange={(e) => datNhoNoiMo(e.target.checked)} data-truong="nho-noi-mo" /> Nhớ lựa chọn này (đổi lại ở Cài đặt mặc định)</label>
          </Hop>
        );
      })()}
      {hop?.loai === "chep-tab" && (() => {
        const l = duAn.lop.find((x) => x.id === hop.lopId);
        return l && (
          <Hop tieuDe={`Chép lớp "${l.ten}" sang tab khác`} onDong={() => datHop(null)} rong={520}>
            <div className="chon-noi">
              {kho.dsTab.filter((t) => t.id !== kho.tab.id).map((t) => (
                <button key={t.id} data-chep-tab onClick={() => {
                  kho.capNhatTab(t.id, `Chép lớp "${l.ten}" từ dự án "${duAn.ten}"`, (da) => ({ ...da, lop: [...da.lop, { ...l, id: taoId() }] }));
                  datHop(null);
                  bao("thong-tin", `Đã chép lớp "${l.ten}" sang tab "${t.duAn.ten}".`);
                }}><b>{t.duAn.ten}</b><small>{t.duAn.lop.length} lớp</small></button>
              ))}
            </div>
            <p className="tt">Lớp chép sang giữ nguyên tọa độ, hệ tọa độ và thuộc tính; lớp ở tab này không đổi.</p>
          </Hop>
        );
      })()}
      {hoiDong && (
        <Hop tieuDe="Lưu dự án trước khi đóng?" onDong={() => datHoiDong(false)} rong={520}
          chan={<>
            <button onClick={() => datHoiDong(false)} data-nut="dong-huy">Tiếp tục làm việc</button>
            <button className="nguy-hiem" onClick={() => void goiRust("dong_phan_mem")} data-nut="dong-khong-luu">Đóng, không lưu</button>
            <button className="chinh" onClick={() => void luuTatCa().then((da) => (da ? goiRust("dong_phan_mem") : datHoiDong(false)))} data-nut="dong-luu">Lưu và đóng</button>
          </>}>
          <p>{kho.dsChuaLuu.length > 1 ? <>{kho.dsChuaLuu.length} dự án có thay đổi chưa lưu ra tệp .bvtd: <b>{kho.dsChuaLuu.map((t) => t.duAn.ten).join("; ")}</b>. Bấm lưu thì phần mềm lưu lần lượt từng dự án.</> : <>Dự án <b>{(kho.dsChuaLuu[0] ?? kho.tab).duAn.ten}</b> có thay đổi chưa lưu ra tệp .bvtd.</>}</p>
          <p className="tt">Nếu đóng mà không lưu, phần mềm chỉ còn bản tự lưu gần nhất trong máy (khôi phục được khi mở lại).</p>
        </Hop>
      )}
      {hop?.loai === "thong-bao" && (
        <Hop tieuDe={hop.tieuDe} onDong={() => datHop(null)} rong={640} chan={<button className="chinh" onClick={() => datHop(null)}>Đóng</button>}>
          {hop.noiDung.map((s, i) => <p key={i} style={{ whiteSpace: "pre-wrap" }}>{s}</p>)}
        </Hop>
      )}
    </div>
  );
}

function HopNhapTay({ onTiep, onDong }: { onTiep(vb: string): void; onDong(): void }) {
  const [vb, datVb] = useState("STT\tTên điểm\tX (Bắc)\tY (Đông)\n");
  return (
    <Hop tieuDe="Nhập tọa độ" rong={720} onDong={onDong}
      chan={<><button onClick={onDong}>Hủy</button><button className="chinh" onClick={() => onTiep(vb)} disabled={vb.trim().split(/\n/).length < 2} data-nut="tiep-nhap-tay">Tiếp: chọn cột</button></>}>
      <p className="tt">Gõ hoặc dán bảng tọa độ (từ Excel, Word, PDF…): mỗi điểm một dòng, cột cách nhau bằng Tab, dấu chấm phẩy hoặc dấu phẩy. Bước sau chọn cột X/Y, quy ước trục và hệ tọa độ. Dòng trống ngăn cách các thửa/vùng.</p>
      <textarea rows={16} value={vb} onChange={(e) => datVb(e.target.value)} className="nhap-tay" spellCheck={false} aria-label="Bảng tọa độ: STT, tên điểm, X (Bắc), Y (Đông)" data-truong="nhap-tay" />
    </Hop>
  );
}

function HopHeLamViec({ he, macDinh, onChon, onDong }: { he: HeToaDo | null; macDinh: HeToaDo | null; onChon(h: HeToaDo | null, nho: boolean): void; onDong(): void }) {
  const [h, datH] = useState(he), [nho, datNho] = useState(!macDinh);
  return (
    <Hop tieuDe="Hệ làm việc của dự án" rong={640} onDong={onDong}
      chan={<><button onClick={onDong}>Hủy</button><button className="chinh" onClick={() => onChon(h, nho)} data-nut="chon-he-lam-viec">Chọn hệ này</button></>}>
      <p className="tt">Hệ làm việc là hệ chung để phân tích chồng lấn khi các lớp ở hệ khác nhau, hiện tọa độ con trỏ và vẽ đối tượng. Chọn hệ không làm thay đổi số liệu của lớp nào. Phân tích cần hệ phẳng (mét).</p>
      <ChonHe giaTri={h} onDoi={datH} nhan="Hệ làm việc" />
      {h && !cungHe(h, macDinh) && <label className="chk"><input type="checkbox" checked={nho} onChange={(e) => datNho(e.target.checked)} data-truong="he-nho" /> Dùng hệ này cho cả các dự án sau</label>}
    </Hop>
  );
}

function HopDich({ lop, onXong, onDong }: { lop: LopDuLieu; onXong(l: LopDuLieu): void; onDong(): void }) {
  const [dx, datDx] = useState("0");
  const [dy, datDy] = useState("0");
  const [xn, datXn] = useState(false);
  const [e, n] = [Number(dy.replace(",", ".")), Number(dx.replace(",", "."))];
  const hopLe = Number.isFinite(e) && Number.isFinite(n) && (e !== 0 || n !== 0);
  const tao = () => {
    const f = ([a, b]: ToaDo): ToaDo => [a + e, b + n];
    onXong({
      ...lop,
      id: taoId("lop"),
      ten: `${lop.ten} (dịch ΔX ${n}, ΔY ${e})`,
      doiTuong: lop.doiTuong.map((d) => ({ ...doiToaDo(d, f), id: taoId() })),
      canhBao: [`Dịch chuyển từ lớp "${lop.ten}": ΔX (Bắc) ${n}, ΔY (Đông) ${e} ${lop.he && laHeDiaLy(lop.he) ? "độ" : "m"} — người dùng xác nhận lúc ${new Date().toLocaleString("vi-VN")}.`, ...lop.canhBao],
    });
  };
  return (
    <Hop tieuDe={`Dịch chuyển lớp "${lop.ten}"`} rong={560} onDong={onDong}
      chan={<><button onClick={onDong}>Hủy</button><button className="chinh" disabled={!hopLe || !xn} onClick={tao}>Tạo lớp đã dịch</button></>}>
      <p className="tt">Tạo một lớp MỚI có tọa độ cộng thêm độ lệch dưới đây; lớp gốc giữ nguyên. Chỉ dùng khi đã xác định được độ lệch (vd. từ điểm khống chế đo lại).</p>
      <div className="luoi-2">
        <label>ΔX (Bắc)<input value={dx} onChange={(e) => datDx(e.target.value)} /></label>
        <label>ΔY (Đông)<input value={dy} onChange={(e) => datDy(e.target.value)} /></label>
      </div>
      <label className="chk"><input type="checkbox" checked={xn} onChange={(e) => datXn(e.target.checked)} /> Tôi xác nhận dịch chuyển với độ lệch trên (ghi vào ghi chú lớp)</label>
    </Hop>
  );
}
