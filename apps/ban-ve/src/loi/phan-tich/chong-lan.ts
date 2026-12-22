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
import { dungHinh, giaoHinh, hopHinh, lamHopLe, type Hinh } from "./hinh-hoc";
import type { DoiTuong, ToaDo } from "../kieu";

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
  hinh: HinhKetQua | null;
  moTa: string;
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
}

export const TUY_CHON_MAC_DINH: TuyChonPhanTich = { nguong: 0.05, nguongDienTich: 0.01, trongCungLop: false, capLop: null, phamVi: null, boQua: [], duongKinLaVung: true };

export interface ThongKe {
  soCap: number;
  theoLoai: Partial<Record<LoaiKetQua, number>>;
  soDoiTuongLienQuan: number;
  /** Cộng theo từng cặp — chỗ nhiều vùng cùng chồng lên nhau được cộng nhiều lần. */
  tongDienTichChongLan: number;
  /** Diện tích mặt bằng bị chồng lấn, mỗi chỗ chỉ tính một lần; null = quá nhiều cặp nên không tính. */
  dienTichKhongTrung: number | null;
  tongChieuDaiTrung: number;
  canhBao: string[];
  thoiGianMs: number;
}

/** Quá số phần này thì không hợp để tính diện tích không trùng (thời gian tăng nhanh). */
const GIOI_HAN_HOP = 30_000;

interface MucChiMuc {
  stt: number;
  g: Geometry;
  lop: LopPhanTich;
  dt: DoiTuong;
  dien: number;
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
  const tenSua: string[] = [];
  let soKin = 0;
  const duongHo: { lop: string; nhan: string; ho: number }[] = [];
  for (const lop of dsLop) {
    for (const dt0 of lop.doiTuong) {
      let dt = dt0;
      if (dt.loai === "duong" && tc.duongKinLaVung !== false && dt.toaDo.length >= 3) {
        const d = dt.toaDo[0]!, c = dt.toaDo[dt.toaDo.length - 1]!;
        const ho = Math.hypot(c[0] - d[0], c[1] - d[1]);
        if (ho <= Math.max(tol, 1e-9) && dt.toaDo.length >= 4) {
          dt = { ...dt, loai: "vung", toaDo: dt.toaDo.slice(0, -1) };
          soKin++;
        } else duongHo.push({ lop: lop.ten, nhan: dt.nhan || dt.id, ho });
      }
      let g = sangHinh(dt);
      if (!g) continue;
      if (dt.loai === "vung" && !J.hopLe(g)) {
        const sach = lamHopLe(dt) as unknown as Geometry | null;
        soSua++;
        if (tenSua.length < 5) tenSua.push(`"${dt.nhan || (dt.thuocTinh.ten ?? dt.thuocTinh.so_thua ?? (dt.thuocTinh.ban_ghi !== undefined ? `bản ghi ${dt.thuocTinh.ban_ghi}` : dt.id))}" (lớp ${lop.ten})`);
        if (!sach) continue;
        g = sach;
      }
      if (phamVi) {
        if (!phamVi.getEnvelopeInternal().intersects(g.getEnvelopeInternal())) continue;
        const c = giao(g, phamVi);
        if (c.isEmpty()) continue;
        g = c;
      }
      const m: MucChiMuc = { stt: ds.length, g, lop, dt, dien: dt.loai === "vung" ? g.getArea() : g.getLength() };
      ds.push(m);
      const env = g.getEnvelopeInternal().copy();
      env.expandBy(tol);
      cay.insert(env, m);
    }
  }
  if (soKin) canhBao.push(`${soKin} đường khép kín (điểm cuối trùng điểm đầu, sai lệch ≤ ${tol} m) được coi là vùng để tính diện tích chồng lấn`);
  for (const h of duongHo.filter((x) => x.ho < 1000).slice(0, 5))
    canhBao.push(`Đường "${h.nhan}" (lớp ${h.lop}) không khép kín — điểm cuối cách điểm đầu ${so(h.ho, 2)} m — nên chỉ tính chiều dài đi qua vùng, không tính diện tích. Muốn tính diện tích: khép kín đường (hoặc vẽ thành vùng/polygon), hoặc tăng ngưỡng khoảng cách ≥ ${so(h.ho, 2)} m`);
  if (soSua) canhBao.push(`${soSua} vùng tự cắt / không hợp lệ — đã dựng lại phần kín để phân tích (dữ liệu gốc giữ nguyên): ${tenSua.join(", ")}${soSua > tenSua.length ? "…" : ""}. Nên chạy "Kiểm tra lỗi" và sửa bản vẽ gốc vì diện tích của vùng tự cắt không chắc chắn`);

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
    doLon: m.dien,
  });
  let idKq = 0;
  const them = (a: MucChiMuc, b: MucChiMuc, loai: LoaiKetQua, x: Partial<KetQuaChongLan> & { hinh: HinhKetQua | null; moTa: string }) => {
    if (tc.boQua.includes(loai)) return;
    ketQua.push({ id: `kq${++idKq}`, loai, a: thamChieu(a), b: thamChieu(b), ...x });
  };

  const thuTu = { diem: 0, duong: 1, vung: 2, chu: 3 } as const;
  for (const A of ds) {
    const env = A.g.getEnvelopeInternal().copy();
    env.expandBy(tol);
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
    const dA = a.dien, dB = b.dien;
    if (dtGiao > tc.nguongDienTich) {
      const conA = dA - dtGiao, conB = dB - dtGiao;
      const tyLeA = dtGiao / dA, tyLeB = dtGiao / dB;
      const chung = { dienTich: dtGiao, tyLeA, tyLeB, hinh: tachHinh(g) };
      if (conA <= tc.nguongDienTich && conB <= tc.nguongDienTich) them(a, b, "CHONG_LAN_HOAN_TOAN", { ...chung, moTa: `Hai vùng trùng nhau, diện tích chung ${so(dtGiao)} m²` });
      else if (conA <= tc.nguongDienTich) them(a, b, "NAM_TRONG", { ...chung, moTa: `Vùng A nằm trọn trong vùng B (${so(dtGiao)} m², bằng ${so(tyLeB * 100, 1)}% vùng B)` });
      else if (conB <= tc.nguongDienTich) them(a, b, "NAM_TRONG", { ...chung, moTa: `Vùng B nằm trọn trong vùng A (${so(dtGiao)} m², bằng ${so(tyLeA * 100, 1)}% vùng A)` });
      else them(a, b, "CHONG_LAN_MOT_PHAN", { ...chung, moTa: `Chồng lấn ${so(dtGiao)} m² (${so(tyLeA * 100, 1)}% vùng A, ${so(tyLeB * 100, 1)}% vùng B)` });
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
  const vungChong = ketQua.filter((k) => k.dienTich && k.hinh?.loai === "vung").flatMap((k) => k.hinh!.phan);
  let khongTrung: number | null = vungChong.length ? null : 0;
  if (vungChong.length && vungChong.length <= GIOI_HAN_HOP) {
    try {
      khongTrung = hopHinh(vungChong.map((v) => gf.createPolygon(gf.createLinearRing(vanhKin(v.ngoai)), v.lo.map((l) => gf.createLinearRing(vanhKin(l)))) as unknown as Hinh)).getArea();
    } catch {
      khongTrung = null;
    }
  }
  const muc = { cao: 0, "trung-binh": 1, thap: 2 };
  ketQua.sort((x, y) => muc[MUC_DO[x.loai]] - muc[MUC_DO[y.loai]] || (y.dienTich ?? 0) - (x.dienTich ?? 0));
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return { ketQua, thongKe: { soCap, theoLoai, soDoiTuongLienQuan: lienQuan.size, tongDienTichChongLan: tongDT, dienTichKhongTrung: khongTrung, tongChieuDaiTrung: tongDai, canhBao, thoiGianMs: Math.round(t1 - t0) } };
}
