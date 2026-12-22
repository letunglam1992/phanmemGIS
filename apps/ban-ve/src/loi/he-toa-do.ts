/**
 * Quản lý hệ tọa độ và chuyển đổi (thư viện proj4js — giấy phép MIT, cùng mô hình tham số với PROJ).
 *
 * Căn cứ tham số VN-2000:
 * - Quyết định 83/2000/QĐ-TTg: ellipsoid WGS-84 (a = 6 378 137 m, f = 1/298,257223563), lưới chiếu UTM; gốc phẳng dời
 *   500 km về phía Tây (FE = 500 000 m), FN = 0.
 * - Thông tư 973/2001/TT-TCĐC: múi chiếu 3° hệ số k0 = 0,9999 (bản đồ địa chính), kinh tuyến trục theo từng tỉnh
 *   (Sơn La: 104°00′); múi 6° k0 = 0,9996.
 * - Quyết định 05/2007/QĐ-BTNMT: 7 tham số tính chuyển VN-2000 → WGS-84 (ΔX −191,90441 m; ΔY −39,30318 m; ΔZ −111,45032 m;
 *   ωx 0,00928836″; ωy −0,01975479″; ωz 0,00427372″; m 0,252906278 ppm), ghi theo quy ước "position vector" của chuỗi
 *   +towgs84 trong PROJ — trùng với bộ chuyển đổi đã kiểm thử của packages/gis (vn2000.ts).
 *
 * Nguyên tắc: phần mềm KHÔNG tự chọn kinh tuyến trục. Người dùng khai báo kinh tuyến trục, múi chiếu cho từng lớp VN-2000;
 * thiếu tham số thì lớp ở trạng thái "chưa khai báo hệ tọa độ" và không được chiếu lên bản đồ nền. Tham số 7 phép
 * tính chuyển có thể khai báo lại cho từng hệ (khi địa phương dùng bộ tham số khác) — mặc định theo QĐ 05/2007.
 */
import proj4 from "proj4";
import type { ToaDo } from "./kieu";

export interface ThamSoHelmert {
  dx: number;
  dy: number;
  dz: number;
  rx: number;
  ry: number;
  rz: number;
  ppm: number;
}

export const THAM_SO_QD05_2007: ThamSoHelmert = { dx: -191.90441, dy: -39.30318, dz: -111.45032, rx: 0.00928836, ry: -0.01975479, rz: 0.00427372, ppm: 0.252906278 };

export type HeToaDo =
  /** VN-2000 phẳng (TM): kinh tuyến trục (độ thập phân), múi 3° (k0 0,9999) hoặc 6° (k0 0,9996). */
  | { loai: "VN2000"; kinhTuyenTruc: number; mui: 3 | 6; thamSo?: ThamSoHelmert }
  /** VN-2000 địa lý: kinh độ, vĩ độ trên ellipsoid VN-2000 (khác WGS-84 vài chục mét). */
  | { loai: "VN2000_DIA_LY"; thamSo?: ThamSoHelmert }
  /** WGS-84 kinh độ, vĩ độ (GPS, Google Earth, KML). */
  | { loai: "WGS84" }
  /** UTM trên WGS-84, múi 48 (102°–108°E) hoặc 49 (108°–114°E), bán cầu Bắc. */
  | { loai: "UTM"; mui: 48 | 49 }
  /** Hệ tự khai báo bằng chuỗi PROJ (người dùng chịu trách nhiệm về tham số). */
  | { loai: "PROJ"; ten: string; chuoi: string };

export const laHeDiaLy = (h: HeToaDo) => h.loai === "WGS84" || h.loai === "VN2000_DIA_LY" || (h.loai === "PROJ" && /\+proj=(longlat|latlong)\b/.test(h.chuoi));

const towgs = (t: ThamSoHelmert = THAM_SO_QD05_2007) => `+towgs84=${t.dx},${t.dy},${t.dz},${t.rx},${t.ry},${t.rz},${t.ppm}`;

/** Chuỗi PROJ tương ứng. */
export function chuoiProj(h: HeToaDo): string {
  switch (h.loai) {
    case "VN2000":
      return `+proj=etmerc +lat_0=0 +lon_0=${h.kinhTuyenTruc} +k=${h.mui === 3 ? 0.9999 : 0.9996} +x_0=500000 +y_0=0 +ellps=WGS84 ${towgs(h.thamSo)} +units=m +no_defs`;
    case "VN2000_DIA_LY":
      return `+proj=longlat +ellps=WGS84 ${towgs(h.thamSo)} +no_defs`;
    case "WGS84":
      return "+proj=longlat +datum=WGS84 +no_defs";
    case "UTM":
      return `+proj=utm +zone=${h.mui} +datum=WGS84 +units=m +no_defs`;
    case "PROJ":
      return h.chuoi;
  }
}

const phut = (v: number) => {
  const d = Math.floor(v + 1e-9);
  return `${d}°${String(Math.round((v - d) * 60)).padStart(2, "0")}′`;
};

export function tenHe(h: HeToaDo | null): string {
  if (!h) return "Chưa khai báo hệ tọa độ";
  switch (h.loai) {
    case "VN2000":
      return `VN-2000, KTT ${phut(h.kinhTuyenTruc)}, múi ${h.mui}°${h.thamSo ? " (tham số tính chuyển riêng)" : ""}`;
    case "VN2000_DIA_LY":
      return "VN-2000 địa lý (kinh, vĩ độ)";
    case "WGS84":
      return "WGS-84 (kinh, vĩ độ)";
    case "UTM":
      return `WGS-84 / UTM múi ${h.mui}N`;
    case "PROJ":
      return `Tự khai báo: ${h.ten}`;
  }
}

/** Kiểm tra chuỗi PROJ người dùng khai báo — trả lỗi hoặc null. */
export function kiemTraChuoiProj(s: string): string | null {
  if (!/\+proj=/.test(s)) return "Chuỗi PROJ phải có tham số +proj=";
  try {
    proj4(s, "+proj=longlat +datum=WGS84 +no_defs");
    return null;
  } catch (e) {
    return `proj4 không nhận chuỗi này: ${(e as Error).message}`;
  }
}

export type HamDoi = (d: ToaDo) => ToaDo;

const boNho = new Map<string, HamDoi>();

/** Hàm đổi tọa độ [Đông, Bắc] từ hệ `tu` sang hệ `den`. Cùng hệ → giữ nguyên số liệu (không qua phép chiếu). */
export function hamDoi(tu: HeToaDo, den: HeToaDo): HamDoi {
  const a = chuoiProj(tu), b = chuoiProj(den);
  if (a === b) return (d) => [d[0], d[1]];
  const khoa = `${a}|${b}`;
  let f = boNho.get(khoa);
  if (!f) {
    // Hai hệ cùng bộ tham số datum (vd. VN-2000 đổi kinh tuyến trục): chỉ đổi phép chiếu, không vòng qua WGS-84 — tránh sai số lặp ~1 mm của proj4js.
    const datum = (s: string) => /\+towgs84=\S+/.exec(s)?.[0] ?? "";
    const chung = datum(a) !== "" && datum(a) === datum(b);
    const boDatum = (s: string) => (chung ? s.replace(/\+towgs84=\S+ ?/, "") : s);
    const p = proj4(boDatum(a), boDatum(b));
    f = (d) => {
      const r = p.forward([d[0], d[1]]);
      return [r[0]!, r[1]!];
    };
    boNho.set(khoa, f);
  }
  return f;
}

export const WGS84: HeToaDo = { loai: "WGS84" };
export const sangWgs84 = (he: HeToaDo) => hamDoi(he, WGS84);

/**
 * Kiểm tra tọa độ bất thường theo hệ: trả danh sách mô tả (rỗng = hợp lệ).
 * Phạm vi tham khảo lãnh thổ Việt Nam: kinh độ 102°–110°E (đất liền), vĩ độ 8°–23,5°N.
 */
export function kiemTraBatThuong(d: ToaDo, he: HeToaDo | null): string[] {
  const loi: string[] = [];
  const [e, n] = d;
  if (!Number.isFinite(e) || !Number.isFinite(n)) return ["Tọa độ không phải số"];
  if (!he) return loi;
  if (laHeDiaLy(he)) {
    if (Math.abs(e) > 180 || Math.abs(n) > 90) loi.push("Kinh/vĩ độ vượt giới hạn (±180°, ±90°)");
    else if (e < 100 || e > 118 || n < 6 || n > 25) loi.push("Nằm ngoài phạm vi Việt Nam (kinh độ 100–118°E, vĩ độ 6–25°N)");
    return loi;
  }
  if (he.loai === "VN2000" || he.loai === "UTM") {
    if (n < 600_000 || n > 2_700_000) loi.push(`Tọa độ Bắc (X) ${n.toFixed(3)} m ngoài khoảng 600 000–2 700 000 m của lãnh thổ Việt Nam`);
    const lechDong = Math.abs(e - 500_000);
    const gioiHan = he.loai === "VN2000" && he.mui === 3 ? 250_000 : 450_000;
    if (lechDong > gioiHan) loi.push(`Tọa độ Đông (Y) ${e.toFixed(3)} m cách kinh tuyến trục quá xa (${Math.round(lechDong / 1000)} km) — kiểm tra kinh tuyến trục hoặc thứ tự cột X/Y`);
  }
  return loi;
}

/** Kinh tuyến trục tham khảo theo Thông tư 973/2001/TT-TCĐC — chỉ ghi các tỉnh đã đối chiếu trong kho mã. */
export const KTT_THAM_KHAO: { tinh: string; ktt: number; canCu: string }[] = [{ tinh: "Sơn La", ktt: 104, canCu: "Thông tư 973/2001/TT-TCĐC" }];

/** Đọc kinh tuyến trục người dùng nhập: "104", "104°00'", "105 45", "105,75" → độ thập phân; sai thì null. */
export function docKinhTuyen(s: string): number | null {
  const t = s.trim().replace(",", ".");
  const m = /^(\d{2,3})(?:\s*[°º:\s]\s*(\d{1,2}(?:\.\d+)?)\s*['′]?)?$/.exec(t);
  if (m && m[2] !== undefined) {
    const p = Number(m[2]);
    return p < 60 ? Number(m[1]) + p / 60 : null;
  }
  const v = Number(t);
  return Number.isFinite(v) && v >= 100 && v <= 120 ? v : null;
}

/** Đọc góc dạng độ-phút-giây "104°30'15.2\"" hoặc thập phân → độ thập phân. */
export function docDoPhutGiay(s: string): number | null {
  const t = s.trim().replace(/,/g, ".");
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  const m = /^(-?\d{1,3})\s*[°º d]\s*(\d{1,2}(?:\.\d+)?)?\s*['′m]?\s*(\d{1,2}(?:\.\d+)?)?\s*["″s]?\s*([NSEWBĐTnsewbđt])?$/.exec(t);
  if (!m) return null;
  let v = Math.abs(Number(m[1])) + Number(m[2] ?? 0) / 60 + Number(m[3] ?? 0) / 3600;
  if (m[1]!.startsWith("-") || /[SWTswt]/.test(m[4] ?? "")) v = -v;
  return v;
}

/** Khoảng cách trắc địa (m) giữa hai điểm kinh/vĩ WGS-84 — công thức haversine trên cầu bán kính trung bình. */
export function khoangCachCau(a: ToaDo, b: ToaDo): number {
  const R = 6371008.8, r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
