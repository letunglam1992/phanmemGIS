/**
 * Mô hình dữ liệu của phần mềm GIS Sơn La.
 *
 * Quy ước trục (quan trọng): mọi tọa độ lưu trong phần mềm theo thứ tự [Đông, Bắc] — với hệ phẳng là [E, N] (mét),
 * với hệ địa lý là [kinh độ, vĩ độ] (độ). Bảng tọa độ VN-2000 theo quy ước trắc địa ghi X = Bắc, Y = Đông; bộ nhập
 * đổi về [Đông, Bắc] khi người dùng xác nhận cột, và bảng hiển thị lại theo X (Bắc), Y (Đông).
 *
 * Tọa độ gốc không bao giờ bị sửa khi đổi hệ hiển thị: lớp giữ nguyên hệ tọa độ và số liệu nhập; phép chiếu chỉ tạo
 * bản sao để vẽ hoặc phân tích.
 */
import { docCaiDat } from "./cai-dat";
import type { HeToaDo } from "./he-toa-do";
import type { ThuaTien } from "./gia-dat/tinh-tien";

export type LoaiDoiTuong = "diem" | "duong" | "vung" | "chu";
export type ToaDo = [number, number];

export interface PhanVung {
  toaDo: ToaDo[];
  lo?: ToaDo[][];
}

export interface DoiTuong {
  id: string;
  loai: LoaiDoiTuong;
  /** diem/chu: 1 điểm; duong: ≥ 2 điểm; vung: vành ngoài (không lặp điểm đầu ở cuối). */
  toaDo: ToaDo[];
  /** Lỗ thủng của vùng (nếu có), mỗi vành không lặp điểm đầu. */
  lo?: ToaDo[][];
  /** Vùng nhiều phần (thửa/lô gồm nhiều mảnh rời): các phần sau phần đầu (`toaDo`, `lo`). Chỉ có với loai = "vung". */
  phanThem?: PhanVung[];
  /** Thuộc tính giữ nguyên từ nguồn (tên điểm, STT, lớp DGN, layer DXF, ExtendedData KML…). */
  thuocTinh: Record<string, string | number>;
  /** Nhãn hiển thị (tên điểm, nội dung chữ). */
  nhan?: string;
}

export interface KieuHienThi {
  mau: string;
  /** 0–1: độ đục của nét và điểm */
  doDuc: number;
  /** 0–1: độ đục của nền vùng */
  doDucNen: number;
  netDay: number;
  kieuNet: "lien" | "dut" | "cham";
  coKyHieu: number;
  hienNhan: boolean;
  /** Tô màu theo giá trị một thuộc tính (vd. nhóm 3 loại rừng); giá trị không có trong bảng dùng `khac` hoặc `mau`. */
  mauTheo?: { truong: string; bang: Record<string, string>; nhan?: Record<string, string>; khac?: string };
}

export type NguonLop = "bang" | "excel" | "txt" | "csv" | "nhap-tay" | "dgn" | "dxf" | "dwg" | "kml" | "kmz" | "gpx" | "mapinfo" | "shp" | "anh" | "geotiff" | "ve" | "ket-qua";

/** Chỉ tính các đối tượng có giá trị cột `truong` nằm trong `giu`; `ten`: tên đọc được của từng giá trị. */
export interface LocLoai { truong: string; giu: string[]; ten?: Record<string, string> }

export interface LopDuLieu {
  id: string;
  ten: string;
  nguon: NguonLop;
  /** Tên tệp gốc (nếu nhập từ tệp). */
  tenTep?: string;
  /** null = chưa khai báo hệ tọa độ: chưa vẽ lên bản đồ nền, chưa phân tích chéo với lớp khác. */
  he: HeToaDo | null;
  doiTuong: DoiTuong[];
  hien: boolean;
  kieu: KieuHienThi;
  /** Tên nhóm người dùng đặt ở bảng lớp; không có = đứng riêng. */
  nhom?: string;
  /** Ghi chú khi nhập (cảnh báo bộ đọc, số dòng bỏ qua…). */
  canhBao: string[];
  /** Sai số vị trí ranh của bản đồ này (m), người dùng khai kèm căn cứ; dùng khi kiểm tra chồng lấn. */
  saiSo?: { m: number; canCu: string };
  /** Loại được tính khi kiểm tra chồng lấn do người dùng chọn; null = tính hết; không có = theo mặc định của loại bản đồ. */
  loaiTinh?: LocLoai | null;
  /** Lớp ảnh nền đã nắn (ảnh quét, GeoTIFF). */
  anh?: LopAnh;
  /** Lớp lấy từ gói bản đồ theo xã: thời điểm lập gói (biết lớp đang bật có còn khớp gói trong máy). */
  ngayGoi?: string;
  /** Lớp ảnh hiện trường: ảnh thu nhỏ (data URL JPEG) theo tên ở trường "anh" của từng điểm. */
  anhChup?: Record<string, string>;
}

/** Ảnh đã nắn: biến đổi affine pixel → tọa độ của lớp: E = a·c + b·r + c0, N = d·c + e·r + f0 (c: cột, r: hàng). */
export interface LopAnh {
  dataUrl: string;
  rong: number;
  cao: number;
  affine: [number, number, number, number, number, number];
}

/** `hien`: nhãn trên bản đồ (giá đất, tiền dự trù, cả hai); không có = không hiện. `theo`: nguồn diện tích ghi trong tệp xuất. */
export interface TienDat { thua: ThuaTien[]; theo: string; hien?: "gia" | "tien" | "ca-hai"; /** mã lớp "Bản đồ giá đất" đã tạo */ lopGia?: string }

export interface DuAn {
  phienBan: 1;
  ten: string;
  /** Hệ tọa độ làm việc của dự án — dùng để phân tích chồng lấn khi các lớp khác hệ; null = chưa chọn. */
  heLamViec: HeToaDo | null;
  lop: LopDuLieu[];
  /** Khai khi tạo dự án (bản cũ không có): điền sẵn khung tên bản in, phóng tới địa điểm. */
  thongTin?: { donVi?: string; xa?: { ten: string; tam: ToaDo } };
  /** Danh sách tính tiền đất (bản cũ không có). */
  tienDat?: TienDat;
  taoLuc: string;
  suaLuc: string;
}

export const KIEU_MAC_DINH: KieuHienThi = {
  mau: "#e53935",
  doDuc: 1,
  doDucNen: 0.25,
  netDay: 2,
  kieuNet: "lien",
  coKyHieu: 5,
  hienNhan: true,
};

/** Bảng màu phân biệt cho các lớp lần lượt nhập. */
export const BANG_MAU_LOP = ["#e53935", "#1e88e5", "#fdd835", "#43a047", "#8e24aa", "#fb8c00", "#00acc1", "#d81b60", "#6d4c41", "#3949ab"];

let dem = 0;
export const taoId = (tienTo = "dt") => `${tienTo}-${Date.now().toString(36)}-${(dem++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Kiểu lớp mới người dùng đặt ở Cài đặt; ở luồng nền và kiểm thử không có localStorage → giá trị gốc. */
const kieuMacDinhCaiDat = (): Partial<KieuHienThi> => {
  const { netDay, doDucNen, hienNhan } = docCaiDat();
  return { netDay, doDucNen, hienNhan };
};

export function taoLop(ten: string, nguon: NguonLop, he: HeToaDo | null, doiTuong: DoiTuong[], thuTu = 0): LopDuLieu {
  return {
    id: taoId("lop"),
    ten,
    nguon,
    he,
    doiTuong,
    hien: true,
    kieu: { ...KIEU_MAC_DINH, ...kieuMacDinhCaiDat(), mau: BANG_MAU_LOP[thuTu % BANG_MAU_LOP.length]! },
    canhBao: [],
  };
}

/** Khung bao [minE, minN, maxE, maxN] của các tọa độ, null khi rỗng. */
export function khungBao(ds: Iterable<ToaDo>): [number, number, number, number] | null {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of ds) {
    if (x < a) a = x;
    if (y < b) b = y;
    if (x > c) c = x;
    if (y > d) d = y;
  }
  return a === Infinity ? null : [a, b, c, d];
}

export function* moiToaDo(dt: DoiTuong): Generator<ToaDo> {
  for (const v of vanhCua(dt)) yield* v;
}

/** Các phần của vùng (một phần với vùng thường), đường và điểm: một phần. */
export const cacPhanVung = (d: DoiTuong): PhanVung[] => [{ toaDo: d.toaDo, ...(d.lo?.length ? { lo: d.lo } : {}) }, ...(d.phanThem ?? [])];
/** Mọi vành theo thứ tự: phần 1 (ngoài, lỗ…), phần 2 (ngoài, lỗ…)… */
export const vanhCua = (d: DoiTuong): ToaDo[][] => (d.lo || d.phanThem ? [d.toaDo, ...(d.lo ?? []), ...(d.phanThem ?? []).flatMap((p) => [p.toaDo, ...(p.lo ?? [])])] : [d.toaDo]);
/** Bản sao với từng vành đổi qua `f(vành, thứ tự vành)` — thứ tự như `vanhCua`. */
export function doiVanh(d: DoiTuong, f: (v: ToaDo[], k: number) => ToaDo[]): DoiTuong {
  let k = 0;
  const phan = (p: PhanVung): PhanVung => ({ toaDo: f(p.toaDo, k++), ...(p.lo ? { lo: p.lo.map((v) => f(v, k++)) } : {}) });
  return { ...d, ...phan(d), ...(d.phanThem ? { phanThem: d.phanThem.map(phan) } : {}) };
}
export const doiToaDo = (d: DoiTuong, f: (p: ToaDo) => ToaDo): DoiTuong => doiVanh(d, (v) => v.map((p) => f(p)));
/** Hình của một đối tượng vùng từ danh sách phần (vành ngoài + lỗ); phần lớn nhất đứng đầu. */
export function hinhTuPhan(phan: { ngoai: ToaDo[]; lo: ToaDo[][] }[]): Pick<DoiTuong, "toaDo" | "lo" | "phanThem"> {
  const p = phan.length > 1 ? [...phan].sort((a, b) => dienTichVanh(b.ngoai) - dienTichVanh(a.ngoai)) : phan;
  const g = p.map((x): PhanVung => ({ toaDo: x.ngoai, ...(x.lo.length ? { lo: x.lo } : {}) }));
  return { ...g[0]!, ...(g.length > 1 ? { phanThem: g.slice(1) } : {}) };
}
/** Diện tích vùng (mọi phần, trừ lỗ) trên mặt phẳng tọa độ của đối tượng; loại khác: 0. */
export const dienTichDoiTuong = (d: DoiTuong): number => (d.loai === "vung" ? cacPhanVung(d).reduce((s, p) => s + dienTichVanh(p.toaDo) - (p.lo ?? []).reduce((a, v) => a + dienTichVanh(v), 0), 0) : 0);

/** Diện tích (công thức Shoelace, giá trị tuyệt đối) của vành [E, N] phẳng. */
export function dienTichVanh(v: ToaDo[]): number {
  // Tính tương đối so với đỉnh đầu: tọa độ VN-2000 cỡ 10⁶ m làm công thức shoelace trực tiếp mất ~10⁻⁴ m² do số thực.
  if (v.length < 3) return 0;
  const [x0, y0] = v[0]!;
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    const [x1, y1] = v[i]!;
    const [x2, y2] = v[(i + 1) % v.length]!;
    s += (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  }
  return Math.abs(s) / 2;
}

export function chieuDai(ds: ToaDo[], kin = false): number {
  let s = 0;
  for (let i = 1; i < ds.length; i++) s += Math.hypot(ds[i]![0] - ds[i - 1]![0], ds[i]![1] - ds[i - 1]![1]);
  if (kin && ds.length > 2) s += Math.hypot(ds[0]![0] - ds[ds.length - 1]![0], ds[0]![1] - ds[ds.length - 1]![1]);
  return s;
}

/**
 * Điểm vẽ bắt vào đỉnh có sẵn đi vòng qua WGS-84/Web Mercator nên lệch cỡ 1 mm; lấy lại đúng tọa độ gốc của đỉnh trong phạm vi
 * `saiSo` để hai thửa kề dùng chung đỉnh tuyệt đối (không sinh khe/chồng vụn). Các lớp phải cùng hệ với điểm vẽ.
 */
export function veDinhGoc(td: ToaDo[], lop: LopDuLieu[], saiSo: number): ToaDo[] {
  const kq = [...td], tot = td.map(() => saiSo);
  for (const l of lop)
    for (const d of l.doiTuong)
      for (const p of moiToaDo(d))
        for (let i = 0; i < td.length; i++) {
          const k = Math.hypot(p[0] - td[i]![0], p[1] - td[i]![1]);
          if (k <= tot[i]!) (tot[i] = k), (kq[i] = [p[0], p[1]]);
        }
  return kq;
}
