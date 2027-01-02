/**
 * Kiểm tra chồng lấn, giao cắt, trùng ranh giữa các lớp dữ liệu bằng phép toán hình học phẳng (JSTS — bản JavaScript
 * của JTS, cùng thuật toán với GEOS/Shapely): giao (intersection), vùng đệm (buffer), khoảng cách, chỉ số không gian STRtree.
 * KHÔNG so sánh bằng hình ảnh.
 *
 * Điều kiện đúng: mọi lớp đưa vào phải đã đổi về CÙNG một hệ tọa độ phẳng tính bằng mét (VN-2000 hoặc UTM) — bộ gọi
 * (phan-tich/chuan-bi.ts) chịu trách nhiệm; diện tích, chiều dài tính trên mặt phẳng chiếu của hệ đó.
 *
 * Phân loại (mỗi cặp đối tượng một kết luận chính):
 * - Vùng–vùng: CHONG_LAN_HOAN_TOAN (hai vùng trùng nhau), NAM_TRONG (một vùng nằm trọn trong vùng kia),
 *   CHONG_LAN_MOT_PHAN (diện tích giao > ngưỡng diện tích), TRUNG_RANH (chung/gần chung cạnh, diện tích giao ≤ ngưỡng),
 *   TIEP_XUC_DIEM (chạm nhau tại điểm), GAN_KE (cách nhau ≤ ngưỡng sai số nhưng không chạm).
 * - Đường–đường: TRUNG_DUONG (đoạn trùng hoặc gần trùng trong ngưỡng), GIAO_CAT (cắt nhau tại điểm), GAN_KE.
 * - Đường–vùng: DUONG_QUA_VUNG (chiều dài phần đường nằm trong vùng), GAN_KE.
 * - Điểm: TRUNG_DIEM (trùng tọa độ), GAN_TRUNG_DIEM (≤ ngưỡng), DIEM_TRONG_VUNG, DIEM_TREN_DUONG.
 */
import GeometryFactory from "jsts/org/locationtech/jts/geom/GeometryFactory.js";
import Coordinate from "jsts/org/locationtech/jts/geom/Coordinate.js";
import BufferOp from "jsts/org/locationtech/jts/operation/buffer/BufferOp.js";
import DistanceOp from "jsts/org/locationtech/jts/operation/distance/DistanceOp.js";
import IsValidOp from "jsts/org/locationtech/jts/operation/valid/IsValidOp.js";
import STRtree from "jsts/org/locationtech/jts/index/strtree/STRtree.js";
import { dungHinh, giaoHinh, hopHinh, lamHopLe, loiQuaRoi, quaRoi, type Hinh } from "./hinh-hoc";
import type { DoiTuong, LocLoai, ToaDo } from "../kieu";
import { chuLoc, tenLoai } from "./loai-tinh";

/** Kiểu tối thiểu của hình JSTS dùng trong mô-đun (khai báo kiểu của jsts không đủ phương thức). */
interface Geometry {
  isEmpty(): boolean;
  getArea(): number;
  getLength(): number;
  getBoundary(): Geometry;
  getGeometryType(): string;
  getNumGeometries(): number;
  getGeometryN(i: number): Geometry;
  getCoordinates(): { x: number; y: number }[];
  getCoordinate(): { x: number; y: number } | null;
  getEnvelopeInternal(): { copy(): { expandBy(d: number): void }; intersects(e: unknown): boolean };
}
const J = {
  buffer: BufferOp.bufferOp as unknown as (g: Geometry, d: number) => Geometry,
  distance: DistanceOp.distance as unknown as (a: Geometry, b: Geometry) => number,
  nearest: (a: Geometry, b: Geometry) => (new DistanceOp(a as never, b as never).nearestPoints() as unknown as { x: number; y: number }[]),
  hopLe: (g: Geometry) => new IsValidOp(g as never).isValid(),
};
const gf = new GeometryFactory();

export type LoaiKetQua =
  | "CHONG_LAN_HOAN_TOAN"
  | "NAM_TRONG"
  | "CHONG_LAN_MOT_PHAN"
  | "TRUNG_RANH"
  | "TIEP_XUC_DIEM"
  | "GAN_KE"
  | "TRUNG_DUONG"
  | "GIAO_CAT"
  | "DUONG_QUA_VUNG"
  | "TRUNG_DIEM"
  | "GAN_TRUNG_DIEM"
  | "DIEM_TRONG_VUNG"
  | "DIEM_TREN_DUONG";

export const TEN_KET_QUA: Record<LoaiKetQua, string> = {
  CHONG_LAN_HOAN_TOAN: "Chồng lấn hoàn toàn (hai vùng trùng nhau)",
  NAM_TRONG: "Nằm trọn trong vùng khác",
  CHONG_LAN_MOT_PHAN: "Chồng lấn một phần diện tích",
  TRUNG_RANH: "Trùng / gần trùng đường ranh giới",
  TIEP_XUC_DIEM: "Tiếp xúc tại điểm",
  GAN_KE: "Khoảng cách nhỏ hơn ngưỡng sai số",
  TRUNG_DUONG: "Đường trùng nhau / gần trùng",
  GIAO_CAT: "Đường giao cắt nhau",
  DUONG_QUA_VUNG: "Đường đi qua vùng",
  TRUNG_DIEM: "Điểm trùng tọa độ",
  GAN_TRUNG_DIEM: "Điểm gần trùng (≤ ngưỡng)",
  DIEM_TRONG_VUNG: "Điểm nằm trong vùng",
  DIEM_TREN_DUONG: "Điểm nằm trên / sát đường",
};

/** Mức độ: chồng lấn diện tích là nghiêm trọng (cần xử lý), còn lại là cần xem xét. */
export const MUC_DO: Record<LoaiKetQua, "cao" | "trung-binh" | "thap"> = {
  CHONG_LAN_HOAN_TOAN: "cao",
  NAM_TRONG: "cao",
  CHONG_LAN_MOT_PHAN: "cao",
  TRUNG_RANH: "thap",
  TIEP_XUC_DIEM: "thap",
  GAN_KE: "trung-binh",
  TRUNG_DUONG: "trung-binh",
  GIAO_CAT: "trung-binh",
  DUONG_QUA_VUNG: "trung-binh",
  TRUNG_DIEM: "trung-binh",
  GAN_TRUNG_DIEM: "trung-binh",
  DIEM_TRONG_VUNG: "thap",
  DIEM_TREN_DUONG: "thap",
};

/**
 * Kết luận khi xét sai số vị trí ranh của từng bản đồ (m): ranh thật nằm trong dải ± sai số quanh ranh vẽ.
 * `nho`: phần chồng còn lại khi cả hai vùng cùng lùi vào đúng sai số của mình; `lon`: khi cả hai cùng nới ra.
 * `nho` > ngưỡng diện tích: chắc chắn chồng dù ranh lệch hết sai số; ngược lại: có thể chỉ do lệch nét.
 */
export type MucTin = "chac" | "trong-sai-so";
export interface KhoangSaiSo { nho: number; lon: number; muc: MucTin }
export const TEN_MUC_TIN: Record<MucTin, string> = { chac: "Chắc chắn chồng", "trong-sai-so": "Trong phạm vi sai số" };

export interface LopPhanTich {
  id: string;
  ten: string;
  tenTep?: string;
  /** Đối tượng ở hệ phẳng chung (mét). */
  doiTuong: DoiTuong[];
}

export interface ThamChieu {
  lopId: string;
  tenLop: string;
  tenTep: string;
  doiTuongId: string;
  nhan: string;
  loai: DoiTuong["loai"];
  /** Loại (vd. Rừng tự nhiên) khi lớp có bộ lọc loại. */
  nhom?: string;
  /** Diện tích (vùng) hoặc chiều dài (đường) của đối tượng gốc. */
  doLon: number;
}

export interface HinhKetQua {
  loai: "vung" | "duong" | "diem";
  /** Mỗi phần tử: một vành (vùng, vành ngoài trước), một đường, hoặc một điểm. */
  phan: { ngoai: ToaDo[]; lo: ToaDo[][] }[];
}

export interface KetQuaChongLan {
  id: string;
  loai: LoaiKetQua;
  a: ThamChieu;
  b: ThamChieu;
  dienTich?: number;
  chieuDai?: number;
  khoangCach?: number;
  soDiemGiao?: number;
  /** Tỷ lệ diện tích giao so với vùng A, B (0–1). */
  tyLeA?: number;
  tyLeB?: number;
  /** Chỗ chồng là dải hẹp dọc ranh: không nơi nào rộng quá ngưỡng khoảng cách, thường do hai bản vẽ số hóa lệch nhau. */
  daiHep?: boolean;
  saiSo?: KhoangSaiSo;
  hinh: HinhKetQua | null;
  moTa: string;
}

/** Diện tích chồng giữa hai lớp. Diện tích đo phần nằm trong vùng khoanh (nếu có khoanh). */
export interface ChongTheoLop {
  lopA: string;
  tenA: string;
  lopB: string;
  tenB: string;
  /** Số chỗ chồng (cặp đối tượng). */
  soCap: number;
  /** Số vùng bị chồng / tổng số vùng của lớp. */
  soA: number;
  tongSoA: number;
  soB: number;
  tongSoB: number;
  /** Tổng diện tích các vùng của lớp. */
  tongA: number;
  tongB: number;
  /** Phần diện tích các vùng của lớp nằm chồng lên lớp kia; mỗi vùng chỉ tính một lần cho mỗi chỗ. */
  chongA: number;
  chongB: number;
  /** Mặt bằng bị chồng, mỗi chỗ tính một lần; null = quá nhiều cặp nên không tính. */
  chong: number | null;
}
/** Một vùng bị các vùng của một lớp khác chồng lên. */
export interface ChongTheoDoiTuong {
  dt: ThamChieu;
  lopKhac: string;
  tenLopKhac: string;
  /** Số vùng của lớp kia chồng lên. */
  so: number;
  dienTich: number;
  tyLe: number;
  conLai: number;
  /** So với cả lớp kia gộp lại: ranh chung giữa các vùng của lớp kia không làm hụt diện tích. */
  saiSo?: KhoangSaiSo;
  /** Mã các kết quả liên quan. */
  ketQua: string[];
}

export interface TuyChonPhanTich {
  /** Ngưỡng sai số khoảng cách (m): gần trùng, gần kề, trùng ranh có sai số. */
  nguong: number;
  /** Diện tích giao nhỏ hơn hoặc bằng ngưỡng này (m²) coi là sai số dọc ranh, không phải chồng lấn. */
  nguongDienTich: number;
  /** So sánh cả các đối tượng trong cùng một lớp. */
  trongCungLop: boolean;
  /** Cặp lớp cần so sánh; null = mọi cặp lớp. */
  capLop: [string, string][] | null;
  /** Phạm vi khoanh chọn (vành phẳng); null = toàn bộ. */
  phamVi: ToaDo[] | null;
  /** Bỏ qua kết quả loại này (vd. TIEP_XUC_DIEM khi kiểm tra thửa liền kề). */
  boQua: LoaiKetQua[];
  /** Đường (polyline) khép kín — điểm cuối trùng điểm đầu trong phạm vi ngưỡng khoảng cách — được coi là vùng để tính
   *  diện tích chồng lấn (ranh vẽ bằng polyline trong Google Earth/CAD). Đường hở vẫn chỉ tính chiều dài. */
  duongKinLaVung?: boolean;
  /** Sai số vị trí ranh của từng lớp (mã lớp → m); null = không xét sai số. */
  saiSo?: Record<string, number> | null;
  /** Loại được tính của từng lớp (mã lớp → bộ lọc); lớp không có ở đây thì tính mọi đối tượng. */
  loaiTinh?: Record<string, LocLoai> | null;
}

export const TUY_CHON_MAC_DINH: TuyChonPhanTich = { nguong: 0.05, nguongDienTich: 0.01, trongCungLop: false, capLop: null, phamVi: null, boQua: [], duongKinLaVung: true };

export interface ChongTheoNhom { lopId: string; tenLop: string; nhan: string; tinh: boolean; soVung: number; dienTich: number }

export interface ThongKe {
  soCap: number;
  theoLoai: Partial<Record<LoaiKetQua, number>>;
  soDoiTuongLienQuan: number;
  /** Cộng theo từng cặp — chỗ nhiều vùng cùng chồng lên nhau được cộng nhiều lần. */
  tongDienTichChongLan: number;
  /** Diện tích mặt bằng bị chồng lấn, mỗi chỗ chỉ tính một lần; null = quá nhiều cặp nên không tính. */
  dienTichKhongTrung: number | null;
  tongChieuDaiTrung: number;
  /** Số chỗ và diện tích của các dải hẹp dọc ranh (đã nằm trong các tổng trên). */
  daiHep: { so: number; dienTich: number };
  /** Số chỗ chồng (cặp) theo mức kết luận khi có khai sai số. */
  mucTin?: Record<MucTin, number>;
  /** Phần của lớp kia bị từng loại của lớp có bộ lọc chồng lên (mỗi chỗ một lần). `tinh` = false: loại không tính là chồng lấn, chỉ nêu để biết. */
  theoNhom?: ChongTheoNhom[];
  theoLop: ChongTheoLop[];
  theoDoiTuong: ChongTheoDoiTuong[];
  canhBao: string[];
  thoiGianMs: number;
}

/** Quá số phần này thì không hợp để tính diện tích không trùng (thời gian tăng nhanh). */
const GIOI_HAN_HOP = 30_000;
/** Quá số chỗ này thì không tính khoảng sai số (mỗi chỗ phải dựng vùng đệm). */
const GIOI_HAN_SAI_SO = 20_000;

interface MucChiMuc {
  stt: number;
  g: Geometry;
  lop: LopPhanTich;
  dt: DoiTuong;
  dien: number;
  /** Hình đầy đủ khi `g` đã bị cắt theo vùng khoanh. */
  day?: Geometry;
  /** Tên loại khi lớp có bộ lọc loại. */
  nhom?: string;
  /** Loại không tính là chồng lấn. */
  bo?: boolean;
}

const coord = ([x, y]: ToaDo) => new Coordinate(x, y);

function vanhKin(v: ToaDo[]): Coordinate[] {
  const c = v.map(coord);
  if (c.length && !c[0]!.equals2D(c[c.length - 1]!)) c.push(c[0]!.copy());
  return c;
}

export function sangHinh(dt: DoiTuong): Geometry | null {
  return sangHinhJsts(dt) as unknown as Geometry | null;
}
function sangHinhJsts(dt: DoiTuong) {
  try {
    switch (dt.loai) {
      case "diem":
        return gf.createPoint(coord(dt.toaDo[0]!));
      case "duong":
        return dt.toaDo.length >= 2 ? gf.createLineString(dt.toaDo.map(coord)) : null;
      case "vung":
        return dungHinh(dt) as unknown as ReturnType<typeof gf.createPolygon> | null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

const giao = (a: Geometry, b: Geometry) => giaoHinh(a as unknown as Hinh, b as unknown as Hinh) as unknown as Geometry;
const dem = (g: Geometry, d: number) => J.buffer(g, d);
/** Không nơi nào của vùng rộng quá `rong`. Bán kính lọt trong ≥ diện tích / chu vi nên phần lớn vùng không cần dựng vùng đệm. */
const laDaiHep = (g: Geometry, rong: number) => rong > 0 && g.getArea() / g.getLength() <= rong / 2 && dem(g, -rong / 2 - 1e-6).isEmpty();
/** [lùi vào `e` m, nới ra `e` m]. Góc bo 16 đoạn mỗi phần tư: lệch không quá 0,2% của `e`. */
const coNoiHinh = (g: Geometry, e: number): [Geometry, Geometry] => (e > 0 ? [demMin(g, -e, 16), demMin(g, e, 16)] : [g, g]);
const demMin = BufferOp.bufferOp as unknown as (g: Geometry, d: number, soDoan?: number) => Geometry;
const loaiHinh = (g: Geometry) => g.getGeometryType();

function tachHinh(g: Geometry | null): HinhKetQua | null {
  if (!g || g.isEmpty()) return null;
  const phan: HinhKetQua["phan"] = [];
  let loai: HinhKetQua["loai"] | null = null;
  const duyet = (x: Geometry) => {
    const t = loaiHinh(x);
    if (t === "Polygon") {
      const p = x as unknown as { getExteriorRing(): Geometry; getNumInteriorRing(): number; getInteriorRingN(i: number): Geometry };
      const td = (r: Geometry) => r.getCoordinates().map((c) => [c.x, c.y] as ToaDo);
      phan.push({ ngoai: td(p.getExteriorRing()), lo: Array.from({ length: p.getNumInteriorRing() }, (_, i) => td(p.getInteriorRingN(i))) });
      loai = "vung";
    } else if (t === "LineString" || t === "LinearRing") {
      if (loai !== "vung") {
        phan.push({ ngoai: x.getCoordinates().map((c) => [c.x, c.y] as ToaDo), lo: [] });
        loai = "duong";
      }
    } else if (t === "Point") {
      if (!loai || loai === "diem") {
        const c = x.getCoordinate()!;
        phan.push({ ngoai: [[c.x, c.y]], lo: [] });
        loai = "diem";
      }
    } else for (let i = 0; i < x.getNumGeometries(); i++) duyet(x.getGeometryN(i));
  };
  duyet(g);
  return loai ? { loai, phan } : null;
}

/** Chỉ lấy phần có chiều dài (đường) của kết quả giao. */
function chieuDaiTuyen(g: Geometry): number {
  let s = 0;
  const duyet = (x: Geometry) => {
    const t = loaiHinh(x);
    if (t === "LineString" || t === "LinearRing") s += x.getLength();
    else if (t !== "Point" && t !== "Polygon") for (let i = 0; i < x.getNumGeometries(); i++) duyet(x.getGeometryN(i));
  };
  duyet(g);
  return s;
}
const doanDaiNhat = (g: Geometry): number => {
  const n = g.getNumGeometries();
  if (n <= 1) return chieuDaiTuyen(g);
  let m = 0;
  for (let i = 0; i < n; i++) m = Math.max(m, doanDaiNhat(g.getGeometryN(i)));
  return m;
};
function soDiem(g: Geometry): number {
  let n = 0;
  const duyet = (x: Geometry) => {
    const t = loaiHinh(x);
    if (t === "Point") n++;
    else if (t !== "LineString" && t !== "LinearRing" && t !== "Polygon") for (let i = 0; i < x.getNumGeometries(); i++) duyet(x.getGeometryN(i));
  };
  duyet(g);
  return n;
}

const so = (v: number, d = 2) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });

/**
 * Phân tích các lớp. Thuật toán: dựng STRtree trên khung bao mở rộng bởi ngưỡng; với mỗi cặp ứng viên (khác lớp, hoặc
 * cùng lớp nếu chọn) tính quan hệ hình học thực. Độ phức tạp ~ O(n log n + số cặp chạm khung).
 */
export function phanTichChongLan(dsLop: LopPhanTich[], tuyChon: Partial<TuyChonPhanTich> = {}): { ketQua: KetQuaChongLan[]; thongKe: ThongKe } {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const tc = { ...TUY_CHON_MAC_DINH, ...tuyChon };
  const tol = Math.max(0, tc.nguong);
  const canhBao: string[] = [];
  const phamVi = tc.phamVi && tc.phamVi.length >= 3 ? (gf.createPolygon(gf.createLinearRing(vanhKin(tc.phamVi))) as unknown as Geometry) : null;
  const capHopLe = tc.capLop ? new Set(tc.capLop.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`])) : null;

  const ds: MucChiMuc[] = [];
  const cay = new STRtree();
  let soSua = 0;
  const roi = new Map<string, number>();
  const tenSua: string[] = [];
  let soKin = 0;
  const duongHo: { lop: string; nhan: string; ho: number }[] = [];
  for (const lop of dsLop) {
    const loc = tc.loaiTinh?.[lop.id], giu = loc && new Set(loc.giu);
    for (const dt0 of lop.doiTuong) {
      const gt = loc ? String(dt0.thuocTinh[loc.truong] ?? "") : "", bo = !!giu && !giu.has(gt);
      // loại không tính: chỉ giữ vùng thật để nêu diện tích; nét, điểm bỏ hẳn, kể cả nét khép kín
      if (bo && dt0.loai !== "vung") continue;
      let dt = dt0;
      if (dt.loai === "duong" && tc.duongKinLaVung !== false && dt.toaDo.length >= 3) {
        const d = dt.toaDo[0]!, c = dt.toaDo[dt.toaDo.length - 1]!;
        const ho = Math.hypot(c[0] - d[0], c[1] - d[1]);
        if (ho <= Math.max(tol, 1e-9) && dt.toaDo.length >= 4) {
          dt = { ...dt, loai: "vung", toaDo: dt.toaDo.slice(0, -1) };
          soKin++;
        } else duongHo.push({ lop: lop.ten, nhan: dt.nhan || dt.id, ho });
      }
      let g = sangHinh(dt), day: Geometry | undefined;
      if (!g) continue;
      if (dt.loai === "vung" && !J.hopLe(g)) {
        const sach = lamHopLe(dt) as unknown as Geometry | null;
        if (!sach && quaRoi(dt)) {
          roi.set(lop.ten, (roi.get(lop.ten) ?? 0) + 1);
          continue;
        }
        if (!bo) soSua++;
        if (!bo && tenSua.length < 5) tenSua.push(`"${dt.nhan || (dt.thuocTinh.ten ?? dt.thuocTinh.so_thua ?? (dt.thuocTinh.ban_ghi !== undefined ? `bản ghi ${dt.thuocTinh.ban_ghi}` : dt.id))}" (lớp ${lop.ten})`);
        if (!sach) continue;
        g = sach;
      }
      if (phamVi) {
        if (!phamVi.getEnvelopeInternal().intersects(g.getEnvelopeInternal())) continue;
        const c = giao(g, phamVi);
        if (c.isEmpty()) continue;
        if (dt.loai === "vung" && g.getArea() - c.getArea() > 1e-6) day = g;
        g = c;
      }
      const m: MucChiMuc = { stt: ds.length, g, lop, dt, dien: dt.loai === "vung" ? g.getArea() : g.getLength(), day, ...(loc ? { nhom: tenLoai(loc, gt), bo } : {}) };
      ds.push(m);
      const env = g.getEnvelopeInternal().copy();
      env.expandBy(tol);
      cay.insert(env, m);
    }
  }
  if (soKin) canhBao.push(`${soKin} đường khép kín (điểm cuối trùng điểm đầu, sai lệch ≤ ${tol} m) được coi là vùng để tính diện tích chồng lấn`);
  for (const h of duongHo.filter((x) => x.ho < 1000).slice(0, 5))
    canhBao.push(`Đường "${h.nhan}" (lớp ${h.lop}) không khép kín — điểm cuối cách điểm đầu ${so(h.ho, 2)} m — nên chỉ tính chiều dài đi qua vùng, không tính diện tích. Muốn tính diện tích: khép kín đường (hoặc vẽ thành vùng/polygon), hoặc tăng ngưỡng khoảng cách ≥ ${so(h.ho, 2)} m`);
  for (const [ten, so] of roi) canhBao.push(loiQuaRoi(`Lớp "${ten}"`, so));
  if (soSua) canhBao.push(`${soSua} vùng tự cắt / không hợp lệ — đã dựng lại phần kín để phân tích (dữ liệu gốc giữ nguyên): ${tenSua.join(", ")}${soSua > tenSua.length ? "…" : ""}. Nên chạy "Kiểm tra lỗi hình" và sửa bản vẽ gốc vì diện tích của vùng tự cắt không chắc chắn`);

  const ss = tc.saiSo ? (m: MucChiMuc) => tc.saiSo![m.lop.id] ?? 0 : null;
  const ssMax = ss ? Math.max(0, ...dsLop.map((l) => tc.saiSo![l.id] ?? 0)) : 0;
  const khoang = (nho: number, lon: number): KhoangSaiSo => ({ nho, lon, muc: nho > tc.nguongDienTich ? "chac" : "trong-sai-so" });
  const doiCo = new Map<MucChiMuc, [Geometry, Geometry]>();
  /** Vùng lùi vào và nới ra đúng sai số; vùng bị khoanh cắt thì lùi, nới trên hình đầy đủ rồi mới cắt. */
  const coNoi = (m: MucChiMuc) => {
    let r = doiCo.get(m);
    if (!r) doiCo.set(m, (r = coNoiHinh(m.day ?? m.g, ss!(m))));
    return r;
  };
  const trongPv = (g: Geometry) => (phamVi && !g.isEmpty() ? giao(g, phamVi) : g).getArea();

  const ketQua: KetQuaChongLan[] = [];
  const daXet = new Set<string>();
  let soCap = 0;
  const thamChieu = (m: MucChiMuc): ThamChieu => ({
    lopId: m.lop.id,
    tenLop: m.lop.ten,
    tenTep: m.lop.tenTep ?? "",
    doiTuongId: m.dt.id,
    nhan: m.dt.nhan || String(m.dt.thuocTinh.ten ?? m.dt.thuocTinh.so_thua ?? m.dt.thuocTinh.stt ?? (m.dt.thuocTinh.ban_ghi !== undefined ? `bản ghi ${m.dt.thuocTinh.ban_ghi}` : "")),
    loai: m.dt.loai,
    ...(m.nhom ? { nhom: m.nhom } : {}),
    doLon: m.dien,
  });
  /** Phần giao với vùng thuộc loại không tính, để nêu trong báo cáo. */
  const phanBo = new Map<string, { m: MucChiMuc; vung: Set<number>; g: Geometry[] }>();
  const ghiBo = (a: MucChiMuc, b: MucChiMuc) => {
    if (a.bo && b.bo) return;
    const [m, khac] = a.bo ? [a, b] : [b, a];
    if (khac.dt.loai !== "vung") return;
    const g = giao(m.g, khac.g);
    if (g.isEmpty() || g.getArea() <= tc.nguongDienTich) return;
    const k = `${m.lop.id}|${m.nhom}`, x = phanBo.get(k) ?? phanBo.set(k, { m, vung: new Set(), g: [] }).get(k)!;
    x.vung.add(m.stt);
    x.g.push(g);
  };
  let idKq = 0;
  const them = (a: MucChiMuc, b: MucChiMuc, loai: LoaiKetQua, x: Partial<KetQuaChongLan> & { hinh: HinhKetQua | null; moTa: string }) => {
    if (tc.boQua.includes(loai)) return;
    ketQua.push({ id: `kq${++idKq}`, loai, a: thamChieu(a), b: thamChieu(b), ...x });
  };

  const thuTu = { diem: 0, duong: 1, vung: 2, chu: 3 } as const;
  for (const A of ds) {
    const env = A.g.getEnvelopeInternal().copy();
    env.expandBy(tol + (ss && A.dt.loai === "vung" ? ss(A) + ssMax : 0));
    const ungVien = cay.query(env) as unknown as { toArray?: () => MucChiMuc[] } | MucChiMuc[];
    const mang: MucChiMuc[] = Array.isArray(ungVien) ? ungVien : (ungVien.toArray?.() ?? []);
    for (const B0 of mang) {
      if (B0 === A) continue;
      if (B0.lop.id === A.lop.id && !tc.trongCungLop) continue;
      if (capHopLe && !capHopLe.has(`${A.lop.id}|${B0.lop.id}`)) continue;
      // theo số thứ tự, không theo mã đối tượng: lớp chép từ lớp khác giữ nguyên mã đối tượng
      const khoa = A.stt < B0.stt ? `${A.stt}|${B0.stt}` : `${B0.stt}|${A.stt}`;
      if (daXet.has(khoa)) continue;
      daXet.add(khoa);
      if (A.bo || B0.bo) {
        try { ghiBo(A, B0); } catch { /* chỉ là số liệu nêu thêm, không ảnh hưởng kết quả */ }
        continue;
      }
      soCap++;
      // sắp cặp theo loại: điểm < đường < vùng (a là loại "thấp" hơn)
      const [a, b] = thuTu[A.dt.loai] <= thuTu[B0.dt.loai] ? [A, B0] : [B0, A];
      try {
        xetCap(a, b);
      } catch (e) {
        canhBao.push(`Không phân tích được cặp ${thamChieu(a).nhan || a.dt.id} – ${thamChieu(b).nhan || b.dt.id}: ${(e as Error).message}`);
      }
    }
  }

  function xetCap(a: MucChiMuc, b: MucChiMuc) {
    const la = a.dt.loai, lb = b.dt.loai;
    if (la === "vung" && lb === "vung") return vungVung(a, b);
    if (la === "duong" && lb === "duong") return duongDuong(a, b);
    if (la === "duong" && lb === "vung") return duongVung(a, b);
    if (la === "diem") return diemVoi(a, b);
  }

  function vungVung(a: MucChiMuc, b: MucChiMuc) {
    const g = giao(a.g, b.g);
    const dtGiao = g.isEmpty() ? 0 : g.getArea();
    if (dtGiao > tc.nguongDienTich) {
      // Bị vùng khoanh cắt: diện tích tính phần trong vùng khoanh, còn kết luận "nằm trọn", "trùng nhau" phải xét hình đầy đủ
      const cat = !!(a.day || b.day), gA = a.day ?? a.g, gB = b.day ?? b.g;
      const chungDay = cat ? giao(gA, gB).getArea() : dtGiao;
      const conA = (a.day ? gA.getArea() : a.dien) - chungDay, conB = (b.day ? gB.getArea() : b.dien) - chungDay;
      const tyLeA = dtGiao / a.dien, tyLeB = dtGiao / b.dien, daiHep = laDaiHep(g, tol);
      const chung = { dienTich: dtGiao, tyLeA, tyLeB, hinh: tachHinh(g), ...(daiHep ? { daiHep } : {}) };
      const duoi = `${cat ? "; diện tích, tỷ lệ tính phần trong vùng khoanh" : ""}${daiHep ? `; dải hẹp dọc ranh, rộng không quá ${so(tol, 3)} m` : ""}`;
      if (conA <= tc.nguongDienTich && conB <= tc.nguongDienTich) them(a, b, "CHONG_LAN_HOAN_TOAN", { ...chung, moTa: `Hai vùng trùng nhau, diện tích chung ${so(dtGiao)} m²${duoi}` });
      else if (conA <= tc.nguongDienTich) them(a, b, "NAM_TRONG", { ...chung, moTa: `Vùng A nằm trọn trong vùng B (${so(dtGiao)} m², bằng ${so(tyLeB * 100, 1)}% vùng B)${duoi}` });
      else if (conB <= tc.nguongDienTich) them(a, b, "NAM_TRONG", { ...chung, moTa: `Vùng B nằm trọn trong vùng A (${so(dtGiao)} m², bằng ${so(tyLeA * 100, 1)}% vùng A)${duoi}` });
      else them(a, b, "CHONG_LAN_MOT_PHAN", { ...chung, moTa: `Chồng lấn ${so(dtGiao)} m² (${so(tyLeA * 100, 1)}% vùng A, ${so(tyLeB * 100, 1)}% vùng B)${duoi}` });
      return;
    }
    // không chồng lấn diện tích đáng kể: xét ranh
    const bA = a.g.getBoundary(), bB = b.g.getBoundary();
    // Ưu tiên phần ranh trùng khít (cạnh chung chính xác) — đo đúng chiều dài; chỉ khi không có mới dùng vùng đệm ngưỡng
    // (vùng đệm cộng thêm tối đa ~1 ngưỡng ở mỗi đầu đoạn do cạnh vuông góc lọt vào vùng đệm → ghi rõ là xấp xỉ).
    const khit = giao(bA, bB);
    const daiKhit = chieuDaiTuyen(khit);
    const dungKhit = daiKhit > 1e-6 || tol <= 0;
    const ranhChung = dungKhit ? khit : giao(bA, dem(bB, tol));
    const dai = dungKhit ? daiKhit : chieuDaiTuyen(ranhChung);
    // đoạn ranh chung phải dài hơn 4 lần ngưỡng: hai vùng chạm góc cũng có ~2 × ngưỡng ranh nằm trong vùng đệm
    if (dungKhit ? dai > 1e-6 : dai > Math.max(4 * tol, 1e-6)) {
      them(a, b, "TRUNG_RANH", {
        chieuDai: dai,
        dienTich: dtGiao || undefined,
        hinh: tachHinh(ranhChung),
        moTa: `Chung ranh giới dài ${so(dai)} m${dungKhit ? " (trùng khít)" : ` (gần trùng trong ngưỡng ${tol} m — chiều dài xấp xỉ, có thể dư tới ~${so(2 * tol)} m ở hai đầu)`}${dtGiao > 0 ? `; diện tích giao ${so(dtGiao, 4)} m² ≤ ngưỡng — coi là sai số` : ""}`,
      });
      return;
    }
    const kc = J.distance(a.g, b.g);
    if (kc === 0) {
      const gb = giao(bA, bB);
      them(a, b, "TIEP_XUC_DIEM", { soDiemGiao: soDiem(gb), khoangCach: 0, hinh: tachHinh(gb), moTa: `Hai vùng chạm nhau tại ${soDiem(gb) || 1} điểm` });
    } else if (kc <= tol) {
      const p = J.nearest(a.g, b.g);
      them(a, b, "GAN_KE", { khoangCach: kc, hinh: { loai: "duong", phan: [{ ngoai: p.map((c) => [c.x, c.y] as ToaDo), lo: [] }] }, moTa: `Hai vùng cách nhau ${so(kc, 3)} m ≤ ngưỡng ${tol} m (hở ranh)` });
    } else if (ss && kc <= ss(a) + ss(b)) {
      const p = J.nearest(a.g, b.g);
      them(a, b, "GAN_KE", { khoangCach: kc, hinh: { loai: "duong", phan: [{ ngoai: p.map((c) => [c.x, c.y] as ToaDo), lo: [] }] }, moTa: `Hai vùng cách nhau ${so(kc)} m, chưa vượt sai số cộng lại của hai bản đồ (${so(ss(a) + ss(b))} m): trên bản vẽ không chồng, chưa loại trừ được khả năng chồng` });
    }
  }

  function duongDuong(a: MucChiMuc, b: MucChiMuc) {
    const g = giao(a.g, b.g);
    const daiTrung = chieuDaiTuyen(g);
    const soGiao = soDiem(g);
    if (daiTrung > 1e-6) {
      them(a, b, "TRUNG_DUONG", { chieuDai: daiTrung, hinh: tachHinh(g), moTa: `Hai đường trùng nhau trên ${so(daiTrung)} m` });
      return;
    }
    if (tol > 0) {
      const gan = giao(a.g, dem(b.g, tol));
      const daiGan = chieuDaiTuyen(gan);
      // Hai đường cắt chéo luôn có một đoạn 2 × ngưỡng / sin(góc) lọt vào vùng đệm: chỉ là gần trùng khi có đoạn dài hơn hẳn
      if (soGiao ? doanDaiNhat(gan) > 20 * tol : daiGan > 2 * tol) {
        them(a, b, "TRUNG_DUONG", { chieuDai: daiGan, soDiemGiao: soGiao || undefined, hinh: tachHinh(gan), moTa: `Hai đường gần trùng (cách ≤ ${tol} m) trên ${so(daiGan)} m` });
        return;
      }
    }
    if (soGiao) {
      them(a, b, "GIAO_CAT", { soDiemGiao: soGiao, hinh: tachHinh(g), moTa: `Hai đường cắt nhau tại ${soGiao} điểm` });
      return;
    }
    const kc = J.distance(a.g, b.g);
    if (kc <= tol) {
      const p = J.nearest(a.g, b.g);
      them(a, b, "GAN_KE", { khoangCach: kc, hinh: { loai: "duong", phan: [{ ngoai: p.map((c) => [c.x, c.y] as ToaDo), lo: [] }] }, moTa: `Hai đường cách nhau ${so(kc, 3)} m ≤ ngưỡng` });
    }
  }

  function duongVung(a: MucChiMuc, b: MucChiMuc) {
    const g = giao(a.g, b.g);
    const dai = chieuDaiTuyen(g);
    if (dai > Math.max(tol, 1e-6)) {
      const cat = soDiem(giao(a.g, b.g.getBoundary()));
      them(a, b, "DUONG_QUA_VUNG", { chieuDai: dai, soDiemGiao: cat || undefined, tyLeA: dai / a.dien, hinh: tachHinh(g), moTa: `Đường đi qua vùng ${so(dai)} m (${so((dai / a.dien) * 100, 1)}% chiều dài đường)${cat ? `, cắt ranh vùng ${cat} lần` : ""}` });
      return;
    }
    const kc = J.distance(a.g, b.g);
    if (kc <= tol) {
      const p = J.nearest(a.g, b.g);
      them(a, b, "GAN_KE", { khoangCach: kc, hinh: { loai: "duong", phan: [{ ngoai: p.map((c) => [c.x, c.y] as ToaDo), lo: [] }] }, moTa: `Đường cách vùng ${so(kc, 3)} m ≤ ngưỡng` });
    }
  }

  function diemVoi(a: MucChiMuc, b: MucChiMuc) {
    const kc = J.distance(a.g, b.g);
    const c = a.g.getCoordinate()!;
    const hinh: HinhKetQua = { loai: "diem", phan: [{ ngoai: [[c.x, c.y]], lo: [] }] };
    if (b.dt.loai === "diem") {
      if (kc <= 1e-9) them(a, b, "TRUNG_DIEM", { khoangCach: kc, hinh, moTa: "Hai điểm trùng tọa độ" });
      else if (kc <= tol) them(a, b, "GAN_TRUNG_DIEM", { khoangCach: kc, hinh, moTa: `Hai điểm cách nhau ${so(kc, 3)} m ≤ ngưỡng ${tol} m` });
    } else if (b.dt.loai === "vung") {
      if (kc === 0) {
        const kcRanh = J.distance(a.g, b.g.getBoundary());
        them(a, b, kcRanh <= tol ? "DIEM_TREN_DUONG" : "DIEM_TRONG_VUNG", { khoangCach: kcRanh, hinh, moTa: kcRanh <= tol ? `Điểm nằm trên ranh vùng (cách ${so(kcRanh, 3)} m)` : `Điểm nằm trong vùng, cách ranh ${so(kcRanh, 2)} m` });
      } else if (kc <= tol) them(a, b, "DIEM_TREN_DUONG", { khoangCach: kc, hinh, moTa: `Điểm sát ranh vùng (ngoài ${so(kc, 3)} m)` });
    } else if (kc <= tol) them(a, b, "DIEM_TREN_DUONG", { khoangCach: kc, hinh, moTa: `Điểm nằm trên / sát đường (cách ${so(kc, 3)} m)` });
  }

  let mucTin: ThongKe["mucTin"];
  const coSaiSo = ss && ketQua.filter(coDienTich).length <= GIOI_HAN_SAI_SO;
  if (ss && !coSaiSo) canhBao.push(`Quá ${GIOI_HAN_SAI_SO.toLocaleString("vi-VN")} chỗ chồng nên không tính khoảng sai số: khoanh vùng nhỏ hơn rồi kiểm tra lại`);
  if (coSaiSo) {
    const theoKhoa = new Map(ds.map((m) => [`${m.lop.id}|${m.dt.id}`, m]));
    mucTin = { chac: 0, "trong-sai-so": 0 };
    for (const k of ketQua) {
      if (!coDienTich(k)) continue;
      const a = theoKhoa.get(`${k.a.lopId}|${k.a.doiTuongId}`)!, b = theoKhoa.get(`${k.b.lopId}|${k.b.doiTuongId}`)!;
      const [a0, a1] = coNoi(a), [b0, b1] = coNoi(b);
      k.saiSo = khoang(a0.isEmpty() || b0.isEmpty() ? 0 : trongPv(giao(a0, b0)), trongPv(giao(a1, b1)));
      mucTin[k.saiSo.muc]++;
    }
  }

  const theoLoai: Partial<Record<LoaiKetQua, number>> = {};
  const lienQuan = new Set<string>();
  let tongDT = 0, tongDai = 0;
  for (const k of ketQua) {
    theoLoai[k.loai] = (theoLoai[k.loai] ?? 0) + 1;
    lienQuan.add(`${k.a.lopId}|${k.a.doiTuongId}`);
    lienQuan.add(`${k.b.lopId}|${k.b.doiTuongId}`);
    if (k.loai === "CHONG_LAN_HOAN_TOAN" || k.loai === "NAM_TRONG" || k.loai === "CHONG_LAN_MOT_PHAN") tongDT += k.dienTich ?? 0;
    if (k.loai === "TRUNG_RANH" || k.loai === "TRUNG_DUONG") tongDai += k.chieuDai ?? 0;
  }
  const coVung = ketQua.filter(coDienTich);
  const daiHep = { so: 0, dienTich: 0 };
  for (const k of coVung) if (k.daiHep) (daiHep.so++, (daiHep.dienTich += k.dienTich!));
  const khongTrung = dienTichHop(coVung);
  const boDienTich = tc.boQua.filter((l) => l === "CHONG_LAN_HOAN_TOAN" || l === "NAM_TRONG" || l === "CHONG_LAN_MOT_PHAN");
  if (boDienTich.length) canhBao.push(`Đang bỏ qua loại kết quả ${boDienTich.map((l) => `"${TEN_KET_QUA[l]}"`).join(", ")}: các tổng diện tích không gồm phần này`);
  const { theoLop, theoDoiTuong } = tongHop(coVung, ds, dsLop, khongTrung);
  if (coSaiSo) {
    const theoKhoa = new Map(ds.map((m) => [`${m.lop.id}|${m.dt.id}`, m]));
    for (const x of theoDoiTuong) {
      const m = theoKhoa.get(`${x.dt.lopId}|${x.dt.doiTuongId}`)!, env = (m.day ?? m.g).getEnvelopeInternal().copy(), e2 = tc.saiSo![x.lopKhac] ?? 0;
      env.expandBy(ss!(m) + e2);
      const q = cay.query(env) as unknown as { toArray?: () => MucChiMuc[] } | MucChiMuc[];
      const khac = (Array.isArray(q) ? q : (q.toArray?.() ?? [])).filter((y) => y !== m && !y.bo && y.lop.id === x.lopKhac && y.dt.loai === "vung").map((y) => y.day ?? y.g);
      const [a0, a1] = coNoi(m), [b0, b1] = coNoiHinh(hopHinh(khac as unknown as Hinh[]) as unknown as Geometry, e2);
      x.saiSo = khoang(a0.isEmpty() || b0.isEmpty() ? 0 : trongPv(giao(a0, b0)), trongPv(giao(a1, b1)));
    }
  }
  let theoNhom: ChongTheoNhom[] | undefined;
  const lopLoc = dsLop.filter((l) => tc.loaiTinh?.[l.id]);
  if (lopLoc.length) {
    const nhom = new Map<string, { t: ThamChieu; kq: KetQuaChongLan[] }>();
    for (const k of coVung) for (const t of [k.a, k.b]) {
      if (!t.nhom) continue;
      const kh = `${t.lopId}|${t.nhom}`, n = nhom.get(kh);
      if (n) n.kq.push(k); else nhom.set(kh, { t, kq: [k] });
    }
    theoNhom = [
      ...[...nhom.values()].map(({ t, kq }): ChongTheoNhom => ({ lopId: t.lopId, tenLop: t.tenLop, nhan: t.nhom!, tinh: true, soVung: new Set(kq.map((k) => (k.a.lopId === t.lopId ? k.a : k.b).doiTuongId)).size, dienTich: dienTichHop(kq) ?? kq.reduce((s, k) => s + k.dienTich!, 0) })),
      ...[...phanBo.values()].map(({ m, vung, g }): ChongTheoNhom => ({ lopId: m.lop.id, tenLop: m.lop.ten, nhan: m.nhom!, tinh: false, soVung: vung.size, dienTich: g.length === 1 ? g[0]!.getArea() : (hopHinh(g as unknown as Hinh[]) as unknown as Geometry).getArea() })),
    ].sort((x, y) => Number(y.tinh) - Number(x.tinh) || y.dienTich - x.dienTich);
    for (const l of lopLoc) {
      const bo = theoNhom.filter((x) => x.lopId === l.id && !x.tinh);
      canhBao.push(`Lớp "${l.ten}" ${chuLoc(tc.loaiTinh![l.id]!)}.${bo.length ? ` Không tính là chồng lấn: ${bo.slice(0, 6).map((x) => `${x.nhan} ${so(x.dienTich)} m² (${x.soVung} vùng)`).join("; ")}${bo.length > 6 ? `; và ${bo.length - 6} loại khác` : ""}.` : ""}`);
    }
  }
  const muc = { cao: 0, "trung-binh": 1, thap: 2 };
  ketQua.sort((x, y) => muc[MUC_DO[x.loai]] - muc[MUC_DO[y.loai]] || (y.dienTich ?? 0) - (x.dienTich ?? 0));
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return { ketQua, thongKe: { soCap, theoLoai, soDoiTuongLienQuan: lienQuan.size, tongDienTichChongLan: tongDT, dienTichKhongTrung: khongTrung, tongChieuDaiTrung: tongDai, daiHep, ...(mucTin ? { mucTin } : {}), ...(theoNhom ? { theoNhom } : {}), theoLop, theoDoiTuong, canhBao, thoiGianMs: Math.round(t1 - t0) } };
}

/** Kết quả có diện tích chồng lấn (không kể phần giao dưới ngưỡng của hai vùng chung ranh). */
export const coDienTich = (k: KetQuaChongLan) => !!k.dienTich && k.hinh?.loai === "vung";

/** Diện tích phần bị chồng, mỗi chỗ tính một lần; null = quá nhiều phần hoặc không hợp được. */
function dienTichHop(ds: KetQuaChongLan[]): number | null {
  if (ds.length < 2) return ds[0]?.dienTich ?? 0;
  const phan = ds.flatMap((k) => k.hinh!.phan);
  if (phan.length > GIOI_HAN_HOP) return null;
  try {
    return hopHinh(phan.map((v) => gf.createPolygon(gf.createLinearRing(vanhKin(v.ngoai)), v.lo.map((l) => gf.createLinearRing(vanhKin(l)))) as unknown as Hinh)).getArea();
  } catch {
    return null;
  }
}

/** Cộng kết quả từng cặp thành: mỗi vùng bị một lớp khác chồng bao nhiêu, và mỗi cặp lớp chồng nhau bao nhiêu. */
function tongHop(coVung: KetQuaChongLan[], ds: MucChiMuc[], dsLop: LopPhanTich[], tatCa: number | null): Pick<ThongKe, "theoLop" | "theoDoiTuong"> {
  const tong = new Map(dsLop.map((l) => [l.id, { so: 0, dien: 0 }]));
  for (const m of ds) if (m.dt.loai === "vung" && !m.bo) { const t = tong.get(m.lop.id)!; t.so++; t.dien += m.dien; }
  const nhomDt = new Map<string, { dt: ThamChieu; khac: ThamChieu; kq: KetQuaChongLan[] }>(), nhomLop = new Map<string, KetQuaChongLan[]>();
  const gom = (dt: ThamChieu, khac: ThamChieu, k: KetQuaChongLan) => {
    const kh = `${dt.lopId}|${dt.doiTuongId}|${khac.lopId}`, n = nhomDt.get(kh);
    if (n) n.kq.push(k);
    else nhomDt.set(kh, { dt, khac, kq: [k] });
  };
  for (const k of coVung) {
    gom(k.a, k.b, k);
    gom(k.b, k.a, k);
    const kh = `${k.a.lopId}|${k.b.lopId}`, n = nhomLop.get(kh);
    if (n) n.push(k);
    else nhomLop.set(kh, [k]);
  }
  const theoDoiTuong = [...nhomDt.values()].map(({ dt, khac, kq }): ChongTheoDoiTuong => {
    const dienTich = Math.min(dienTichHop(kq) ?? kq.reduce((s, k) => s + k.dienTich!, 0), dt.doLon);
    return { dt, lopKhac: khac.lopId, tenLopKhac: khac.tenLop, so: kq.length, dienTich, tyLe: dienTich / dt.doLon, conLai: dt.doLon - dienTich, ketQua: kq.map((k) => k.id) };
  });
  const cong = new Map<string, { so: number; dien: number }>();
  for (const x of theoDoiTuong) {
    const kh = `${x.dt.lopId}|${x.lopKhac}`, c = cong.get(kh) ?? cong.set(kh, { so: 0, dien: 0 }).get(kh)!;
    c.so++;
    c.dien += x.dienTich;
  }
  const theoLop = [...nhomLop.values()].map((kq): ChongTheoLop => {
    const { a, b } = kq[0]!, cA = cong.get(`${a.lopId}|${b.lopId}`)!, cB = cong.get(`${b.lopId}|${a.lopId}`)!, tA = tong.get(a.lopId)!, tB = tong.get(b.lopId)!;
    return { lopA: a.lopId, tenA: a.tenLop, lopB: b.lopId, tenB: b.tenLop, soCap: kq.length, soA: cA.so, tongSoA: tA.so, soB: cB.so, tongSoB: tB.so, tongA: tA.dien, tongB: tB.dien, chongA: cA.dien, chongB: cB.dien, chong: nhomLop.size === 1 ? tatCa : dienTichHop(kq) };
  });
  theoLop.sort((x, y) => y.chongA - x.chongA);
  theoDoiTuong.sort((x, y) => y.dienTich - x.dienTich);
  return { theoLop, theoDoiTuong };
}
