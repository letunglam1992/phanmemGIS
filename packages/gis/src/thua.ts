/**
 * Dựng thửa đất từ bản đồ DGN: khép vùng từ đường ranh thửa, gắn nhãn (tờ, thửa,
 * loại đất, diện tích, chủ sử dụng), xác định vùng ranh GPMB ứng viên và diện tích
 * thu hồi của từng thửa.
 *
 * Nguyên tắc: kết quả đọc bản đồ là DỮ LIỆU ĐỀ XUẤT. Mọi trường hợp không chắc chắn
 * (nhiều nhãn, thiếu nhãn, diện tích ghi trên bản đồ lệch diện tích hình học…) được
 * gắn cờ để cán bộ kiểm tra; phần mềm không tự chọn ranh GPMB.
 */
import GeometryFactory from "jsts/org/locationtech/jts/geom/GeometryFactory.js";
import Coordinate from "jsts/org/locationtech/jts/geom/Coordinate.js";
import UnaryUnionOp from "jsts/org/locationtech/jts/operation/union/UnaryUnionOp.js";
import Polygonizer from "jsts/org/locationtech/jts/operation/polygonize/Polygonizer.js";
import InteriorPointArea from "jsts/org/locationtech/jts/algorithm/InteriorPointArea.js";
import OverlayOp from "jsts/org/locationtech/jts/operation/overlay/OverlayOp.js";
import DistanceOp from "jsts/org/locationtech/jts/operation/distance/DistanceOp.js";
import IsValidOp from "jsts/org/locationtech/jts/operation/valid/IsValidOp.js";
import type Geometry from "jsts/org/locationtech/jts/geom/Geometry.js";
import PolygonCls from "jsts/org/locationtech/jts/geom/Polygon.js";
type Polygon = PolygonCls;
import type { Diem, KetQuaDocDgn, PhanTu, PhanTuChu } from "./dgn.js";
import { phanTuGoc } from "./dgn.js";
import { giaiMaTcvn3 } from "./tcvn3.js";

export interface CauHinhLop {
  ranhThua: number[];
  nhanThua: number[];
  soThua: number[];
  soTo: number[];
  chuSuDung: number[];
  ranhGpmb: number[];
  /** Bỏ vùng nhỏ hơn ngưỡng (m²) — mảnh vụn do vẽ chồng nét. */
  dienTichToiThieu: number;
  /** Lệch tương đối cho phép giữa diện tích ghi trên bản đồ và diện tích hình học. */
  lechDienTichChoPhep: number;
  /**
   * Nút chữ thuộc tính thửa (text node nhiều dòng đặt trong thửa, vd. bản đồ lập bằng gCadas:
   * tờ / thửa / địa chỉ / loại đất / chủ). `dong` = chỉ số dòng (từ 0) của từng trường trong nút.
   */
  nutThuocTinh?: CauHinhNut | null;
  /**
   * Lớp chữ ghi hiện trạng GPMB đặt trong thửa (vd. DC5: lớp 62 "Đã GPMB", "Chưa GPMB", "NQH").
   * Chỉ dùng để đối chiếu với tiến độ trong phần mềm — không ghi đè. Nhiều bản đồ không có lớp này.
   */
  nhanHienTrang?: number[];
  /** 0.9.27: lớp chữ loại đất riêng (vd. "CLN" tách khỏi số thửa / diện tích). */
  loaiDat?: number[];
  /** 0.9.27: lớp chữ diện tích riêng (nhận cả số nguyên "1310"). */
  dienTich?: number[];
  /**
   * 1.3.6: dung sai nối đầu mút ranh thửa (m) — đầu mút cách đường khác không quá giá trị này thì được kéo nối vào (bản vẽ
   * không bắt điểm). 0 / bỏ trống = không nối (mặc định). Là tham số kỹ thuật vẽ do cán bộ chọn, không phải quy định.
   */
  dungSaiNoi?: number;
  /**
   * BĐ-11 (1.3.7): lọc thêm theo màu / kiểu nét trong lớp ranh thửa, lớp ranh GPMB — cho bản đồ dồn nhiều loại đường vào một
   * lớp. Danh sách trống / bỏ trống = không lọc.
   */
  locRanhThua?: LocNet | null;
  locRanhGpmb?: LocNet | null;
  /**
   * 1.3.11 (BĐ-22): mẫu số tỷ lệ bản đồ (1000 = 1/1000) — tính độ dài "đo vượt ranh thu hồi 1,5–2,0 cm trên bản đồ"
   * (khoản 3 Điều 15 TT 26/2024). Bỏ trống = 1000 (tỷ lệ thường dùng, người dùng xác nhận 07/12/2026).
   */
  tyLeBanDo?: number;
  /** 1.3.11 (BĐ-22): lớp nét đo vượt ra ngoài ranh thu hồi (đo không trọn thửa) — không dùng làm ranh thửa. */
  doVuotRanh?: number[];
}

/** BĐ-11: điều kiện màu (chỉ số màu của tệp), kiểu nét (line style) của phần tử. */
export interface LocNet {
  mau?: number[];
  kieuNet?: number[];
}

/** Phần tử thỏa điều kiện lọc màu / kiểu nét (không có điều kiện = thỏa). */
export function hopLocNet(l: LocNet | null | undefined, pt: { mau: number; kieuNet: number }): boolean {
  if (!l) return true;
  return (!l.mau?.length || l.mau.includes(pt.mau)) && (!l.kieuNet?.length || l.kieuNet.includes(pt.kieuNet));
}

/**
 * Trường của nút thuộc tính. 1.3.6: thêm diện tích, người đồng sử dụng (dòng tên thứ hai, vd. vợ/chồng), địa chỉ, ghi chú
 * (vd. "Ngoài") — đối chiếu 4 tệp trích đo gCadas V8 thật (đọc tại chỗ, không lưu vào kho).
 */
export type TruongNut = "soTo" | "soThua" | "loaiDat" | "chuSuDung" | "chuSuDung2" | "dienTich" | "diaChi" | "ghiChu";
export interface CauHinhNut {
  lop: number[];
  dong: Partial<Record<TruongNut, number>>;
}

/**
 * 1.3.11 (BĐ-19, QD-55) — Cấu hình mặc định theo mục I Phụ lục số 21 Thông tư số 26/2024/TT-BTNMT (điểm d khoản 1 Điều 16):
 * 10 ranh giới thửa hiện trạng, 13 số thứ tự thửa và đường kẻ nhãn, 2 loại đất hiện trạng, 4 diện tích. Phụ lục 21 không có lớp
 * số tờ (ghi ở khung — lớp 63), tên chủ sử dụng (thuộc sổ mục kê — điểm b khoản 6 Điều 13) và ranh thu hồi (khoản 7 Điều 13)
 * → để trống, gợi ý cấu hình dò theo nội dung / mẫu của đơn vị, cán bộ xác nhận.
 */
export const CAU_HINH_MAC_DINH: CauHinhLop = {
  ranhThua: [10],
  nhanThua: [13],
  soThua: [],
  soTo: [],
  chuSuDung: [],
  ranhGpmb: [],
  loaiDat: [2],
  dienTich: [4],
  dienTichToiThieu: 5,
  lechDienTichChoPhep: 0.05,
  tyLeBanDo: 1000,
};

/**
 * Cấu hình mặc định trước 1.3.11 (suy ra từ tệp mẫu GPMB.dgn đầu tiên: số thửa lớp 4, số tờ 5, chủ 6, ranh GPMB 30 — lệch
 * Phụ lục 21). Chỉ dùng cho bản đồ đã nạp vào dự án trước 1.3.11 (`banDo.chuanLop` trống) để thửa, liên kết hồ sơ không đổi.
 */
export const CAU_HINH_CU: CauHinhLop = {
  ranhThua: [10],
  nhanThua: [13],
  soThua: [4],
  soTo: [5],
  chuSuDung: [6],
  ranhGpmb: [30],
  dienTichToiThieu: 5,
  lechDienTichChoPhep: 0.05,
};

export type CoThua =
  | "THIEU_SO_THUA"
  | "NHIEU_SO_THUA"
  | "THIEU_SO_TO"
  | "NHIEU_SO_TO"
  | "THIEU_DIEN_TICH_GHI"
  | "LECH_DIEN_TICH"
  | "THIEU_LOAI_DAT"
  | "NHIEU_CHU"
  | "THIEU_CHU"
  /** 1.3.6: chữ ở vị trí loại đất không phải ký hiệu loại đất (vd. "Mương", "2L") — giữ nguyên để cán bộ đối chiếu. */
  | "LOAI_DAT_LA"
  /** 1.3.6: nút / nhãn nằm ngoài mọi thửa, gán cho thửa gần nhất chưa có nhãn — cán bộ xác nhận. */
  | "GAN_THEO_KHOANG_CACH"
  /** BĐ-16: bộ nhãn (số thửa / diện tích) đặt ngoài thửa, gán cho thửa chưa có nhãn có diện tích khớp — cán bộ xác nhận. */
  | "NHAN_NGOAI_THUA"
  /** BĐ-22: thửa có nét đo vượt ra ngoài ranh thu hồi (đo không trọn thửa — khoản 3 Điều 15 TT 26/2024); thay cờ lệch DT. */
  | "DO_KHONG_TRON"
  /** BĐ-24: ranh thửa có nét màu đỏ — ranh theo giấy tờ pháp lý, quy hoạch hoặc chỉnh lý (điểm d mục 3 Phụ lục 22, k4 Đ17 TT 26/2024). */
  | "RANH_DO";

export interface NhanDoc {
  lop: number;
  chu: string;
  diem: Diem;
  stt: number;
  /** Trường lấy từ nút chữ thuộc tính (nếu dòng chữ thuộc nút đã cấu hình). */
  truongNut?: TruongNut;
  /** Vị trí dòng đầu của nút — nút được gán trọn cho thửa chứa điểm này. */
  neoNut?: Diem;
  /** Số tờ nhập tay của tệp chứa nhãn. */
  soToTep?: string;
  /** 1.3.13: chiều cao chữ, góc xoay (độ) của nhãn rời — để ghép tên viết thành nhiều dòng. */
  cao?: number;
  xoay?: number;
}

// 1.3.13 (B4): tên tổ chức trên bản đồ hay viết thành hai, ba dòng ("Công ty TNHH" / "Xây dựng Sơn La") — trước đây bị hiểu là
// hai chủ sử dụng. Chỉ ghép khi dòng trên là tên tổ chức hoặc dòng dưới là phần viết tiếp; hai họ tên riêng (vợ chồng) giữ nguyên.
const RE_TO_CHUC = /^(tổng công ty|công ty|cty|tập đoàn|chi nhánh|doanh nghiệp|dntn|hợp tác xã|htx|liên hiệp|ủy ban|uỷ ban|ubnd|hđnd|ban quản lý|bql|ban chỉ huy|bộ chỉ huy|ban|bộ|sở|cục|phòng|hạt|trạm|trại|trường|trung tâm|bệnh viện|nhà văn hóa|nhà văn hoá|nhà thờ|chùa|đền|cộng đồng|ngân hàng|kho bạc|công an|đồn|điện lực|lâm trường|nông trường|hội|đảng ủy|đảng uỷ|văn phòng|quỹ|viện|học viện|đội|tổ)(\s|$)/iu;
export const laTenToChuc = (s: string) => RE_TO_CHUC.test(s.normalize("NFC").trim());
const laNoiTiep = (tren: string, duoi: string) => /^[\p{Ll}&(–-]|^(và|của)\s/u.test(duoi.trim()) || /[,&–-]$|\s(và|của)$/u.test(tren.trim());

/** Ghép các dòng tên xếp chồng (cùng lớp, cùng góc, dòng dưới cách ≤ 1,8 cỡ chữ, lệch ngang không quá độ dài dòng) thành một tên. */
export function ghepDongTen(ds: NhanDoc[]): NhanDoc[] {
  if (ds.length < 2) return ds;
  const conLai = [...ds];
  const ghep = new Map<NhanDoc, string>(); // dòng đầu → tên đã ghép
  // dòng trên trước: theo trục vuông góc hướng chữ
  const doc = (n: NhanDoc) => { const a = ((n.xoay ?? 0) * Math.PI) / 180; return -n.diem.x * Math.sin(a) + n.diem.y * Math.cos(a); };
  conLai.sort((a, b) => doc(b) - doc(a));
  const daDung = new Set<NhanDoc>();
  for (const n of conLai) {
    if (daDung.has(n)) continue;
    let dau = n;
    let chu = n.chu.trim();
    for (;;) {
      const cao = dau.cao ?? 0;
      if (!(cao > 0) || !(laTenToChuc(chu) || conLai.some((m) => m !== dau && !daDung.has(m) && laNoiTiep(chu, m.chu)))) break;
      const a = ((dau.xoay ?? 0) * Math.PI) / 180;
      const tiep = conLai.find((m) => {
        if (m === dau || m === n || daDung.has(m) || m.lop !== dau.lop || Math.abs((m.xoay ?? 0) - (dau.xoay ?? 0)) > 2) return false;
        const dx = m.diem.x - dau.diem.x, dy = m.diem.y - dau.diem.y;
        const doc = -dx * Math.sin(a) + dy * Math.cos(a); // âm = dưới
        const ngang = dx * Math.cos(a) + dy * Math.sin(a);
        const dai = Math.max(dau.chu.length, m.chu.length) * cao;
        return doc < -0.5 * cao && doc >= -1.8 * cao && Math.abs(ngang) <= dai && (laTenToChuc(chu) || laNoiTiep(chu, m.chu));
      });
      if (!tiep) break;
      daDung.add(tiep);
      chu = `${chu} ${tiep.chu.trim()}`;
      dau = tiep;
    }
    if (chu !== n.chu.trim()) ghep.set(n, chu);
  }
  // giữ thứ tự gốc của các nhãn (thứ tự quyết định chủ đứng đầu khi có nhiều tên)
  return ghep.size ? ds.filter((n) => !daDung.has(n)).map((n) => (ghep.has(n) ? { ...n, chu: ghep.get(n)! } : n)) : ds;
}

export interface ThuaBanDo {
  /** Mã tạm trong phiên đọc: "T{tờ}-{thửa}" hoặc "V{chỉ số}" khi thiếu nhãn. */
  ma: string;
  soTo: string | null;
  soThua: string | null;
  loaiDatBanDo: string | null;
  dienTichGhi: number | null;
  dienTichHinhHoc: number;
  chuSuDung: string | null;
  vong: Diem[][]; // vòng ngoài + lỗ
  tamNhan: Diem;
  nhan: NhanDoc[];
  co: CoThua[];
  /** Chữ hiện trạng GPMB ghi trên bản đồ trong thửa (lớp nhanHienTrang), nếu có. */
  hienTrangBanDo?: string | null;
  /** Số tờ lấy theo số tờ cán bộ nhập cho tệp (1.3.5: ưu tiên hơn số tờ đọc trên bản đồ). */
  soToNhapTay?: boolean;
  /** 1.3.6: người đồng sử dụng (dòng tên thứ hai trong nút, hoặc tên thứ hai trong thửa). */
  dongSuDung?: string | null;
  /** 1.3.6: địa chỉ ghi trong nút thuộc tính. */
  diaChi?: string | null;
  /** 1.3.6: ghi chú trong nút thuộc tính (vd. "Ngoài"). Chỉ để đối chiếu, phần mềm không suy ra phạm vi thu hồi. */
  ghiChuBanDo?: string | null;
}

/** Phân loại chữ hiện trạng trên bản đồ: "Đã GPMB" → DA; "Chưa GPMB", "NQH" (ghi chú thửa chưa GPMB) → CHUA. */
export function loaiHienTrangBanDo(chu: string | null | undefined): "DA" | "CHUA" | null {
  if (!chu) return null;
  const c = chu.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toUpperCase();
  if (/CHUA\s*GPMB|^NQH$/.test(c)) return "CHUA";
  if (/DA\s*GPMB/.test(c)) return "DA";
  return null;
}

export interface VungUngVien {
  ma: string;
  /** 1.3.6: NOI_HAI_DAU — ranh dạng tuyến (hai nét song song không khép đầu): nối đầu mút hai nét dài nhất thành vùng. */
  nguon: "VUNG_KHEP_KIN" | "KHEP_TU_DUONG" | "NOI_HAI_DAU";
  sttPhanTu: number[];
  dienTich: number;
  chuVi: number;
  vong: Diem[][];
}

const gf = new GeometryFactory();

function laHinhTuyen(pt: PhanTu): pt is Extract<PhanTu, { diem: Diem[] }> {
  return "diem" in pt && Array.isArray(pt.diem) && pt.diem.length >= 2;
}

function thanhDuong(diem: Diem[]): Geometry | null {
  const toaDo = diem.map((d) => new Coordinate(d.x, d.y));
  if (toaDo.length < 2) return null;
  return gf.createLineString(toaDo);
}

function vongCua(p: Polygon): Diem[][] {
  const doc = (r: { getCoordinates(): Coordinate[] }) => r.getCoordinates().map((c: Coordinate) => ({ x: c.x, y: c.y }));
  const out = [doc(p.getExteriorRing())];
  for (let i = 0; i < p.getNumInteriorRing(); i++) out.push(doc(p.getInteriorRingN(i)));
  return out;
}

function trongVong(d: Diem, vong: Diem[]): boolean {
  let trong = false;
  for (let i = 0, j = vong.length - 1; i < vong.length; j = i++) {
    const a = vong[i]!;
    const b = vong[j]!;
    if (a.y > d.y !== b.y > d.y && d.x < ((b.x - a.x) * (d.y - a.y)) / (b.y - a.y) + a.x) trong = !trong;
  }
  return trong;
}

export function diemTrongThua(d: Diem, vong: Diem[][]): boolean {
  if (!vong[0] || !trongVong(d, vong[0])) return false;
  for (let i = 1; i < vong.length; i++) if (trongVong(d, vong[i]!)) return false;
  return true;
}

/** Khép vùng từ tập đường (tự cắt tại giao điểm). `treo` nhận các đầu mút treo (đường không khép được). */
function khepVung(duong: Geometry[], treo?: Diem[]): Polygon[] {
  if (duong.length === 0) return [];
  const hop = UnaryUnionOp.union(gf.createGeometryCollection(duong));
  const pz = new Polygonizer();
  pz.add(hop);
  const out: Polygon[] = [];
  const it = pz.getPolygons().iterator();
  while (it.hasNext()) out.push(it.next() as Polygon);
  if (treo) {
    // Đầu mút của đường treo có bậc 1 (không nối đường nào khác) — chỗ hở cần xem
    const dem = new Map<string, { d: Diem; n: number }>();
    const di = pz.getDangles().iterator();
    while (di.hasNext()) {
      const cs = (di.next() as unknown as { getCoordinates(): Coordinate[] }).getCoordinates();
      for (const c of [cs[0], cs[cs.length - 1]]) {
        if (!c) continue;
        const k = `${c.x},${c.y}`;
        const x = dem.get(k) ?? { d: { x: c.x, y: c.y }, n: 0 };
        x.n++;
        dem.set(k, x);
      }
    }
    // điểm xuất hiện đúng một lần trong các đường treo và không nằm trên cạnh vùng nào là đầu tự do
    for (const { d, n } of dem.values()) if (n === 1) treo.push(d);
  }
  return out;
}

/**
 * 1.3.6 — Nối đầu mút: đầu mút cách một đoạn của đường khác (hoặc của chính đường đó, trừ đoạn kề) không quá `dungSai` (m) thì
 * kéo dài tới điểm chiếu trên đoạn đó, vượt thêm 1 mm để phép giao chắc chắn cắt (đoạn vượt là đường treo, bị bỏ khi khép vùng).
 * Trả số đầu mút đã nối. Không đổi tọa độ các đỉnh có sẵn.
 */
export function noiDauMut(ds: Diem[][], dungSai: number): { duong: Diem[][]; soNoi: number; diemNoi: Diem[]; diemVuot: Diem[] } {
  if (!(dungSai > 0)) return { duong: ds, soNoi: 0, diemNoi: [], diemVuot: [] };
  // Ô lưới không nhỏ hơn độ dài đoạn trung bình: đoạn chéo dài không phải ghi vào hàng nghìn ô. Danh sách ứng viên vẫn đủ
  // (mọi đoạn cách đầu mút ≤ dungSai đều phủ ô của đầu mút) và giữ thứ tự (i, j) tăng dần, nên kết quả không đổi.
  let tong = 0, soDoan = 0;
  for (const l of ds) for (let j = 0; j + 1 < l.length; j++) { tong += Math.abs(l[j + 1]!.x - l[j]!.x) + Math.abs(l[j + 1]!.y - l[j]!.y); soDoan++; }
  const o = Math.max(1, dungSai * 4, soDoan ? tong / soDoan : 0);
  const luoi = new Map<number, number[]>();
  // khóa số (trùng khóa chỉ gộp thêm ứng viên, vẫn lọc theo khoảng cách)
  const k2 = (x: number, y: number) => x * 67108864 + y;
  const khoa = (x: number, y: number) => k2(Math.floor(x / o), Math.floor(y / o));
  ds.forEach((l, i) => {
    for (let j = 0; j + 1 < l.length; j++) {
      const a = l[j]!, b = l[j + 1]!;
      for (let x = Math.floor((Math.min(a.x, b.x) - dungSai) / o); x <= Math.floor((Math.max(a.x, b.x) + dungSai) / o); x++)
        for (let y = Math.floor((Math.min(a.y, b.y) - dungSai) / o); y <= Math.floor((Math.max(a.y, b.y) + dungSai) / o); y++) {
          const k = k2(x, y);
          const v = luoi.get(k);
          if (v) v.push(i, j);
          else luoi.set(k, [i, j]);
        }
    }
  });
  const out = ds.map((l) => [...l]);
  const diemNoi: Diem[] = [];
  const diemVuot: Diem[] = [];
  ds.forEach((l, i) => {
    if (l.length < 2) return;
    for (const cuoi of [false, true]) {
      const e = cuoi ? l[l.length - 1]! : l[0]!;
      let tot: { p: Diem; d: number } | null = null;
      let dinhSan = false;
      const v = luoi.get(khoa(e.x, e.y)) ?? [];
      for (let q = 0; q < v.length; q += 2) {
        const li = v[q]!, j = v[q + 1]!;
        if (li === i && (cuoi ? j === l.length - 2 : j === 0)) continue;
        const ll = ds[li]!;
        const a = ll[j]!, b = ll[j + 1]!;
        const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
        const t = L2 ? Math.max(0, Math.min(1, ((e.x - a.x) * dx + (e.y - a.y) * dy) / L2)) : 0;
        const p = { x: a.x + t * dx, y: a.y + t * dy };
        const d = Math.hypot(p.x - e.x, p.y - e.y);
        if (d < 1e-6) { dinhSan = true; break; }
        if (d <= dungSai && (!tot || d < tot.d)) tot = { p, d };
      }
      if (dinhSan || !tot) continue;
      const ux = (tot.p.x - e.x) / tot.d, uy = (tot.p.y - e.y) / tot.d;
      const q = { x: tot.p.x + ux * 0.001, y: tot.p.y + uy * 0.001 };
      if (cuoi) out[i]!.push(q);
      else out[i]!.unshift(q);
      diemNoi.push(e);
      diemVuot.push(q);
    }
  });
  return { duong: out, soNoi: diemNoi.length, diemNoi, diemVuot };
}

/**
 * Phông TCVN3 chữ hoa có dấu nằm ở phông riêng (.VnTimeH) nên khi giải mã thành chữ
 * thường ("Đinh Ngọc ánh"). Tên người: viết hoa chữ cái đầu mỗi từ, giữ nguyên phần còn lại.
 */
export function vietHoaDauTu(s: string): string {
  return s.replace(/(^|\s)(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

export function giaiMaNhan(pt: PhanTuChu): string {
  if (pt.chuUnicode !== undefined) return pt.chuUnicode.trim();
  return giaiMaTcvn3(pt.byteChu).chu.replace(/\s+/g, " ").trim();
}

const RE_GOP = /^(\d*[\p{L}+]+)\s*(\d+)\s*\/\s*(\d+(?:[.,]\d+)?)$/u;
const RE_LOAI = /^\d*[\p{L}+]+$/u;
const RE_DT = /^\d+[.,]\d+$/;
/** Diện tích viết kiểu Việt có phân cách hàng nghìn: "1.310,0", "1 310,5", "12.450". */
const RE_DT_VN = /^\d{1,3}([. ]\d{3})+(,\d+)?$/;
const RE_SO = /^\d+$/;
/** Tên người, tổ chức trong nhãn thửa: từ hai từ chữ trở lên ("Lèo Văn Pản", "UBND xã"). */
const RE_TEN = /^\p{L}[\p{L}.]*(\s+[\p{L}.]+)+$/u;
const soThuc = (s: string) => (RE_DT_VN.test(s) ? Number(s.replace(/[. ]/g, "").replace(",", ".")) : Number(s.replace(",", ".")));

function motHoacCo<T>(ds: T[], thieu: CoThua | null, nhieu: CoThua, co: CoThua[]): T | null {
  const duyNhat = [...new Set(ds)];
  if (duyNhat.length === 0) {
    if (thieu) co.push(thieu);
    return null;
  }
  if (duyNhat.length > 1) co.push(nhieu);
  return duyNhat[0] ?? null;
}

export interface KetQuaDungThua {
  thua: ThuaBanDo[];
  vungGpmb: VungUngVien[];
  nhanNgoaiThua: NhanDoc[];
  thongKe: {
    soDuongRanh: number;
    soVungTruocLoc: number;
    soVungBiLoai: number;
    /** 1.3.6: vùng nhỏ hơn ngưỡng nhưng có nút / nhãn số thửa — giữ lại (thửa nhỏ thật, vd. 0,1 m²). */
    soVungNhoGiuLai?: number;
    /** 1.3.6: số đầu mút đã nối theo dung sai. */
    soNoi?: number;
  };
  /** 1.3.6: đầu mút ranh thửa suýt chạm đường khác (≤ 0,5 m, chưa chạm) — chỗ hở do vẽ không bắt điểm, để cán bộ xem. */
  dauTreo?: Diem[];
}

/** 1.3.6: ký hiệu loại đất (chữ in hoa 2–4 ký tự, có thể ghép "+"), vd. "CLN", "ODT+CLN". */
export const RE_KY_HIEU_LOAI_DAT = /^[A-ZĐ]{2,4}(\+[A-ZĐ]{2,4})*$/u;

type KhepRanh = { noi: ReturnType<typeof noiDauMut>; duongRanh: Geometry[]; vung: Polygon[]; dauTreo: Diem[] };
const nhoKhep = new WeakMap<KetQuaDocDgn, Map<string, KhepRanh>>();
function khepRanhThua(ban: KetQuaDocDgn, ch: CauHinhLop, duongRanhDiem: Diem[][]): KhepRanh {
  const k = JSON.stringify([ch.ranhThua, ch.locRanhThua ?? null, ch.dungSaiNoi ?? 0, ban.phanTu.length, duongRanhDiem.length]);
  let m = nhoKhep.get(ban);
  if (!m) nhoKhep.set(ban, (m = new Map()));
  const co = m.get(k);
  if (co) return co;
  const noi = noiDauMut(duongRanhDiem, ch.dungSaiNoi ?? 0);
  const duongRanh = noi.duong.map(thanhDuong).filter((g): g is Geometry => !!g);
  const vung = khepVung(duongRanh);
  // Chỗ hở: đầu mút suýt chạm đường khác (0 < khoảng cách ≤ 0,5 m) — vẽ không bắt điểm. Không tính đầu mút tự do của nét đứng
  // riêng (gạch nhãn phân số, ký hiệu điểm) hay nét vượt qua đường khác (tệp thật TD111: 466 đầu tự do, phần lớn là gạch nhãn).
  const dauTreo = noiDauMut(noi.duong, 0.5).diemNoi.filter((d) => !noi.diemVuot.some((q) => Math.hypot(q.x - d.x, q.y - d.y) < 0.002));
  const kq = { noi, duongRanh, vung, dauTreo };
  if (m.size >= 4) m.clear(); // giữ ít kết quả: bản vẽ lớn tốn bộ nhớ
  m.set(k, kq);
  return kq;
}

/**
 * Lưới tra điểm theo khung bao: trả chỉ số các điểm có thể nằm trong khung, tăng dần (giữ đúng thứ tự như duyệt cả danh sách).
 * Người gọi vẫn kiểm tra chính xác từng điểm.
 */
function luoiDiem(ds: Diem[]): { trong(e: { getMinX(): number; getMaxX(): number; getMinY(): number; getMaxY(): number }): number[] } {
  if (ds.length < 64) { const tat = ds.map((_, i) => i); return { trong: () => tat }; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const d of ds) { if (d.x < x0) x0 = d.x; if (d.x > x1) x1 = d.x; if (d.y < y0) y0 = d.y; if (d.y > y1) y1 = d.y; }
  const n = Math.max(1, Math.ceil(Math.sqrt(ds.length / 4)));
  const ox = (x1 - x0) / n || 1, oy = (y1 - y0) / n || 1;
  const cot = (x: number) => Math.min(n - 1, Math.max(0, Math.floor((x - x0) / ox)));
  const hang = (y: number) => Math.min(n - 1, Math.max(0, Math.floor((y - y0) / oy)));
  const o: number[][] = Array.from({ length: n * n }, () => []);
  ds.forEach((d, i) => o[hang(d.y) * n + cot(d.x)]!.push(i));
  return {
    trong(e) {
      if (e.getMaxX() < x0 || e.getMinX() > x1 || e.getMaxY() < y0 || e.getMinY() > y1) return [];
      const a = cot(e.getMinX()), b = cot(e.getMaxX()), c = hang(e.getMinY()), d = hang(e.getMaxY());
      if (a === b && c === d) return o[c * n + a]!;
      const kq: number[] = [];
      for (let r = c; r <= d; r++) for (let q = a; q <= b; q++) for (const i of o[r * n + q]!) kq.push(i);
      return kq.sort((u, v) => u - v);
    },
  };
}

export function dungThua(ban: KetQuaDocDgn, ch: CauHinhLop = CAU_HINH_MAC_DINH): KetQuaDungThua {
  const thuoc = (ds: number[], lop: number) => ds.includes(lop);

  const duongRanhDiem: Diem[][] = [];
  const nhan: NhanDoc[] = [];
  const nutCh = ch.nutThuocTinh?.lop.length ? ch.nutThuocTinh : null;
  const truongTheoDong = new Map<number, TruongNut>();
  if (nutCh) for (const [k, v] of Object.entries(nutCh.dong)) if (v !== undefined) truongTheoDong.set(v, k as TruongNut);
  const dongTrongNut = new Map<number, number>(); // stt nút -> số dòng đã gặp
  const neo = new Map<number, Diem>(); // stt nút -> vị trí dòng đầu
  const nhanHt: NhanDoc[] = []; // chữ hiện trạng GPMB trên bản đồ
  for (const pt of phanTuGoc(ban)) {
    if (thuoc(ch.ranhThua, pt.lop) && laHinhTuyen(pt) && hopLocNet(ch.locRanhThua, pt)) duongRanhDiem.push(pt.diem);
    if (pt.loai === "CHU") {
      if (nutCh && pt.nut !== undefined && thuoc(nutCh.lop, pt.lop)) {
        const i = dongTrongNut.get(pt.nut) ?? 0;
        dongTrongNut.set(pt.nut, i + 1);
        if (i === 0) neo.set(pt.nut, pt.goc);
        const truong = truongTheoDong.get(i);
        if (truong) nhan.push({ lop: pt.lop, chu: giaiMaNhan(pt), diem: pt.goc, stt: pt.stt, truongNut: truong, neoNut: neo.get(pt.nut) ?? pt.goc });
        continue;
      }
      if (ch.nhanHienTrang?.length && thuoc(ch.nhanHienTrang, pt.lop)) {
        nhanHt.push({ lop: pt.lop, chu: giaiMaNhan(pt), diem: pt.goc, stt: pt.stt });
        continue;
      }
      const laNhan = [ch.nhanThua, ch.soThua, ch.soTo, ch.chuSuDung, ch.loaiDat ?? [], ch.dienTich ?? []].some((ds) => thuoc(ds, pt.lop));
      if (laNhan) nhan.push({ lop: pt.lop, chu: giaiMaNhan(pt), diem: pt.goc, stt: pt.stt, ...(pt.soToTep ? { soToTep: pt.soToTep } : {}), ...(thuoc(ch.chuSuDung, pt.lop) ? { cao: pt.chieuCao || pt.chieuCaoGhi || 0, xoay: pt.gocXoay } : {}) });
    }
  }
  const tuNut = (ds: NhanDoc[], t: TruongNut) => ds.filter((n) => n.truongNut === t && n.chu);

  // Số tờ cán bộ nhập cho tệp: một giá trị cho cả bản vẽ thì dùng cho thửa không có nhãn mang số tờ
  const soToCacTep = new Set(phanTuGoc(ban).map((pt) => pt.soToTep).filter((x): x is string => !!x));
  const soToChung = soToCacTep.size === 1 ? [...soToCacTep][0]! : null;
  // 1.3.13: nối đầu mút + khép vùng ranh thửa chỉ phụ thuộc lớp ranh thửa, lọc nét, dung sai nối — dùng lại giữa các lần dựng
  // cùng bản vẽ (gợi ý cấu hình thử nhiều lớp chủ, ranh GPMB, nhãn; tệp tổng tuyến ~1.300 thửa mỗi lần ~1 s)
  const { noi, duongRanh, vung, dauTreo } = khepRanhThua(ban, ch, duongRanhDiem);
  // 1.3.6: vùng nhỏ hơn ngưỡng vẫn giữ nếu có nút thuộc tính / nhãn số thửa (thửa nhỏ thật: 0,1–4,7 m² ở tệp trích đo thật)
  const neoThua = nhan.filter((n) => n.neoNut ? n.truongNut === "soThua" : thuoc(ch.soThua, n.lop) || thuoc(ch.nhanThua, n.lop)).map((n) => n.neoNut ?? n.diem);
  const luoiNeo = luoiDiem(neoThua);
  const coNeo = (p: Polygon) => {
    const env = p.getEnvelopeInternal();
    const v = vongCua(p);
    return luoiNeo.trong(env).some((i) => env.contains(neoThua[i]!.x, neoThua[i]!.y) && diemTrongThua(neoThua[i]!, v));
  };
  let soNhoGiu = 0;
  const giuLai = vung.filter((p) => {
    if (p.getArea() > ch.dienTichToiThieu) return true;
    if (p.getArea() > 0.01 && coNeo(p)) return ++soNhoGiu > 0;
    return false;
  });
  const daGan = new Set<number>();

  // Nhãn đơn: theo vị trí của chính nhãn; dòng của nút thuộc tính: theo vị trí dòng đầu của nút
  const vongGiu = giuLai.map(vongCua);
  const luoiNhan = luoiDiem(nhan.map((n) => n.neoNut ?? n.diem));
  const nhanCua = giuLai.map((p, i) => {
    const vong = vongGiu[i]!;
    const env = p.getEnvelopeInternal();
    const ds = luoiNhan.trong(env).map((k) => nhan[k]!).filter((n) => {
      const d = n.neoNut ?? n.diem;
      return d.x >= env.getMinX() && d.x <= env.getMaxX() && d.y >= env.getMinY() && d.y <= env.getMaxY() && diemTrongThua(d, vong);
    });
    ds.forEach((n) => daGan.add(n.stt));
    return ds;
  });
  // 1.3.6: nút thuộc tính nằm ngoài mọi thửa (đặt lệch ra ngoài thửa nhỏ / hẹp) → thửa gần nhất (≤ 2 m) chưa có nút, gắn cờ để
  // cán bộ xác nhận. Nhãn rời (không thuộc nút) KHÔNG gán theo khoảng cách: trên tệp thật chúng thường là bộ nhãn khác (bản đồ
  // giao đất lâm nghiệp, hiện trạng cũ) đặt ngoài thửa — gán sẽ sai.
  const ganKc = new Set<number>();
  if (nutCh) {
    const moCoi = new Map<string, NhanDoc[]>();
    for (const n of nhan) if (n.neoNut && !daGan.has(n.stt)) {
      const k = `${n.neoNut.x},${n.neoNut.y}`;
      moCoi.set(k, [...(moCoi.get(k) ?? []), n]);
    }
    const coNut = nhanCua.map((ds) => ds.some((n) => n.truongNut));
    for (const ds of moCoi.values()) {
      const d = ds[0]!.neoNut!;
      const pt = gf.createPoint(new Coordinate(d.x, d.y));
      let tot = -1, kc = 2;
      giuLai.forEach((p, i) => {
        if (coNut[i]) return;
        const k = DistanceOp.distance(p, pt);
        if (k <= kc) [tot, kc] = [i, k];
      });
      if (tot < 0) continue;
      nhanCua[tot]!.push(...ds);
      ds.forEach((n) => daGan.add(n.stt));
      coNut[tot] = true;
      ganKc.add(tot);
    }
  }

  // BĐ-22: đầu mút các nét đo vượt ranh thu hồi — thửa có đỉnh trùng đầu mút là thửa đo không trọn
  const dauVuot: Diem[] = [];
  if (ch.doVuotRanh?.length)
    for (const pt of phanTuGoc(ban)) if (thuoc(ch.doVuotRanh, pt.lop) && laHinhTuyen(pt) && pt.diem.length >= 2) dauVuot.push(pt.diem[0]!, pt.diem[pt.diem.length - 1]!);
  const doKhongTron = (p: Polygon) => {
    if (!dauVuot.length) return false;
    const e = p.getEnvelopeInternal();
    const vien = p.getExteriorRing();
    return dauVuot.some((d) => d.x >= e.getMinX() - 0.05 && d.x <= e.getMaxX() + 0.05 && d.y >= e.getMinY() - 0.05 && d.y <= e.getMaxY() + 0.05 && DistanceOp.distance(vien, gf.createPoint(new Coordinate(d.x, d.y))) <= 0.05);
  };
  // BĐ-24: trung điểm các đoạn ranh thửa màu đỏ (RGB 255, 0, 0)
  const giuaDo: Diem[] = [];
  for (const pt of phanTuGoc(ban))
    if (thuoc(ch.ranhThua, pt.lop) && laHinhTuyen(pt) && laMauDo(ban, pt.mau))
      for (let k = 1; k < pt.diem.length; k++) giuaDo.push({ x: (pt.diem[k - 1]!.x + pt.diem[k]!.x) / 2, y: (pt.diem[k - 1]!.y + pt.diem[k]!.y) / 2 });
  const ranhDo = (p: Polygon) => {
    if (!giuaDo.length) return false;
    const e = p.getEnvelopeInternal();
    const vien = p.getExteriorRing();
    return giuaDo.some((d) => d.x >= e.getMinX() - 0.05 && d.x <= e.getMaxX() + 0.05 && d.y >= e.getMinY() - 0.05 && d.y <= e.getMaxY() + 0.05 && DistanceOp.distance(vien, gf.createPoint(new Coordinate(d.x, d.y))) <= 0.05);
  };
  const ganDt = ganNhanTheoDienTich(giuLai, nhanCua, nhan.filter((n) => !daGan.has(n.stt)), ch);
  ganDt.daGan.forEach((s) => daGan.add(s));

  const thua: ThuaBanDo[] = giuLai.map((p, i) => {
    const vong = vongGiu[i]!;
    const nhanTrong = nhanCua[i]!;
    const dtHinhHoc = p.getArea();
    const co: CoThua[] = ganKc.has(i) ? ["GAN_THEO_KHOANG_CACH"] : [];
    if (ganDt.thua.has(i)) co.push("NHAN_NGOAI_THUA");

    // Nhãn thửa: dạng gộp "LOẠI SỐ/DT" hoặc tách rời (loại, số, diện tích là 3 nhãn riêng)
    const gop: { loai: string; so: string; dt: number; n: NhanDoc }[] = [];
    const loai: NhanDoc[] = [];
    const dt: { dt: number; n: NhanDoc }[] = [];
    const so: NhanDoc[] = [];
    const tenTrongNhan: NhanDoc[] = []; // tên chủ ghi chung lớp nhãn thửa (nhãn nhiều nội dung)
    for (const n of nhanTrong.filter((n) => !n.truongNut && thuoc(ch.nhanThua, n.lop))) {
      const m = RE_GOP.exec(n.chu);
      if (m) gop.push({ loai: m[1]!, so: m[2]!, dt: soThuc(m[3]!), n });
      else if (RE_LOAI.test(n.chu)) loai.push(n);
      else if (RE_DT.test(n.chu) || RE_DT_VN.test(n.chu)) dt.push({ dt: soThuc(n.chu), n });
      else if (RE_SO.test(n.chu)) so.push(n);
      else if (RE_TEN.test(n.chu)) tenTrongNhan.push(n);
    }
    // Lớp loại đất, diện tích riêng (cán bộ chọn ở cấu hình lớp)
    for (const n of nhanTrong.filter((n) => !n.truongNut)) {
      if (ch.loaiDat?.length && thuoc(ch.loaiDat, n.lop) && RE_LOAI.test(n.chu)) loai.push(n);
      if (ch.dienTich?.length && thuoc(ch.dienTich, n.lop) && (RE_DT.test(n.chu) || RE_DT_VN.test(n.chu) || RE_SO.test(n.chu))) dt.push({ dt: soThuc(n.chu), n });
    }
    // Nhãn dạng phân số (số thửa trên, diện tích dưới) với diện tích là số nguyên ("13" / "1310"): khi chưa có nhãn diện tích
    // và có từ hai số, số gần diện tích hình học nhất (lệch ≤ 50%) là diện tích, các số còn lại là số thửa
    if (!dt.length && !gop.length && so.length >= 2) {
      const gan = so.reduce((a, b) => (Math.abs(soThuc(b.chu) - p.getArea()) < Math.abs(soThuc(a.chu) - p.getArea()) ? b : a));
      if (Math.abs(soThuc(gan.chu) - p.getArea()) / p.getArea() <= 0.5) {
        dt.push({ dt: soThuc(gan.chu), n: gan });
        so.splice(so.indexOf(gan), 1);
      }
    }
    loai.push(...tuNut(nhanTrong, "loaiDat").filter((n) => RE_LOAI.test(n.chu)));
    for (const n of tuNut(nhanTrong, "dienTich")) if (RE_DT.test(n.chu) || RE_DT_VN.test(n.chu) || RE_SO.test(n.chu)) dt.push({ dt: soThuc(n.chu), n });
    const soLop4 = [
      ...nhanTrong.filter((n) => !n.truongNut && thuoc(ch.soThua, n.lop) && RE_SO.test(n.chu)),
      ...tuNut(nhanTrong, "soThua").filter((n) => RE_SO.test(n.chu)),
    ];

    // Diện tích ghi: chọn giá trị gần diện tích hình học nhất (thửa có thể chứa nhãn của thửa lân cận)
    const tatCaDt = [...gop.map((g) => ({ dt: g.dt, n: g.n })), ...dt];
    let chon: { dt: number; n: NhanDoc } | null = null;
    for (const c of tatCaDt) if (!chon || Math.abs(c.dt - dtHinhHoc) < Math.abs(chon.dt - dtHinhHoc)) chon = c;
    const dienTichGhi = chon ? chon.dt : null;
    if (dienTichGhi === null) co.push("THIEU_DIEN_TICH_GHI");
    else if (Math.abs(dienTichGhi - dtHinhHoc) / dtHinhHoc > ch.lechDienTichChoPhep) co.push(doKhongTron(p) ? "DO_KHONG_TRON" : "LECH_DIEN_TICH");
    if (ranhDo(p)) co.push("RANH_DO");
    const gopKhop = chon ? gop.find((g) => g.n === chon!.n) : undefined;
    // Nhãn tách rời: lấy nhãn gần nhãn diện tích đã chọn nhất
    const ganNhat = (ds: NhanDoc[]): NhanDoc | undefined => {
      if (!chon || ds.length === 0) return ds.length === 1 ? ds[0] : undefined;
      const g = chon.n.diem;
      return ds.reduce((a, b) =>
        Math.hypot(b.diem.x - g.x, b.diem.y - g.y) < Math.hypot(a.diem.x - g.x, a.diem.y - g.y) ? b : a,
      );
    };

    let soThua: string | null;
    const soLop4DuyNhat = [...new Set(soLop4.map((n) => n.chu))];
    if (gopKhop) soThua = gopKhop.so;
    else if (soLop4DuyNhat.length === 1) soThua = soLop4DuyNhat[0]!;
    else if (so.length) soThua = ganNhat(so)?.chu ?? null;
    else soThua = ganNhat(soLop4)?.chu ?? null;
    if (!soThua) co.push("THIEU_SO_THUA");
    else if (soLop4DuyNhat.length > 1 && !soLop4DuyNhat.includes(soThua)) co.push("NHIEU_SO_THUA");
    if (soLop4DuyNhat.length > 1) co.push("NHIEU_SO_THUA");

    const loaiDatBanDo = gopKhop ? gopKhop.loai : (ganNhat(loai)?.chu ?? null);
    if (!loaiDatBanDo) co.push("THIEU_LOAI_DAT");
    else if (!RE_KY_HIEU_LOAI_DAT.test(loaiDatBanDo)) co.push("LOAI_DAT_LA");

    const soToDoc = [...nhanTrong.filter((n) => !n.truongNut && thuoc(ch.soTo, n.lop)), ...tuNut(nhanTrong, "soTo")].map((n) => n.chu);
    // 1.3.5: số tờ cán bộ nhập cho tệp (theo nhãn trong thửa, hoặc chung cả bản vẽ) dùng cho mọi thửa của tệp — số tờ thường
    // ghi ở khung tờ, không ghi trong thửa; chỉ khi tệp không có số tờ nhập tay mới nhận số tờ từ lớp chữ
    const soToTep = nhanTrong.find((n) => n.soToTep)?.soToTep ?? soToChung;
    const soTo = soToTep ?? motHoacCo(soToDoc, "THIEU_SO_TO", "NHIEU_SO_TO", co);
    // B4: tên tổ chức nhiều dòng — nhãn rời ghép theo vị trí; nút thuộc tính: dòng chủ thứ hai là phần viết tiếp của tên tổ chức
    const chuNut = tuNut(nhanTrong, "chuSuDung");
    let chu2Nut = tuNut(nhanTrong, "chuSuDung2");
    if (chuNut.length === 1 && chu2Nut.length && (laTenToChuc(chuNut[0]!.chu) || laNoiTiep(chuNut[0]!.chu, chu2Nut[0]!.chu))) {
      chuNut[0] = { ...chuNut[0]!, chu: [chuNut[0]!.chu, ...chu2Nut.map((n) => n.chu)].map((x) => x.trim()).join(" ") };
      chu2Nut = [];
    }
    const chuRieng = [...ghepDongTen(nhanTrong.filter((n) => !n.truongNut && thuoc(ch.chuSuDung, n.lop))), ...chuNut];
    const chuDs = (chuRieng.length ? chuRieng : tenTrongNhan).map((n) => vietHoaDauTu(n.chu));
    const chuSuDung = motHoacCo(chuDs, "THIEU_CHU", "NHIEU_CHU", co);
    // người đồng sử dụng: dòng tên thứ hai của nút; không có nút thì các tên khác cùng thửa (vẫn giữ cờ "Nhiều chủ")
    const chu2 = [...new Set([...chu2Nut.map((n) => vietHoaDauTu(n.chu)), ...(nutCh?.dong.chuSuDung2 === undefined ? chuDs : [])])].filter((x) => x !== chuSuDung);
    const motGiaTri = (t: TruongNut) => [...new Set(tuNut(nhanTrong, t).map((n) => n.chu.trim()).filter(Boolean))].join("; ") || null;

    const tam = InteriorPointArea.getInteriorPoint(p);
    return {
      ma: soTo && soThua ? `T${soTo}-${soThua}` : `V${i + 1}`,
      soTo,
      soThua,
      loaiDatBanDo,
      dienTichGhi,
      dienTichHinhHoc: dtHinhHoc,
      chuSuDung,
      vong,
      tamNhan: { x: tam.x, y: tam.y },
      nhan: nhanTrong,
      co: [...new Set(co)],
      hienTrangBanDo: nhanHt.length ? ([...new Set(nhanHt.filter((n) => diemTrongThua(n.diem, vong)).map((n) => n.chu))].join("; ") || null) : undefined,
      ...(soToTep ? { soToNhapTay: true } : {}),
      ...(chu2.length ? { dongSuDung: chu2.join("; ") } : {}),
      ...(nutCh?.dong.diaChi !== undefined ? { diaChi: motGiaTri("diaChi") } : {}),
      ...(nutCh?.dong.ghiChu !== undefined ? { ghiChuBanDo: motGiaTri("ghiChu") } : {}),
    };
  });

  // Vùng ranh GPMB ứng viên: vùng khép kín trên lớp ranh + vùng khép từ các đường
  const vungGpmb: VungUngVien[] = [];
  const duongGpmb: Geometry[] = [];
  const diemGpmb: Diem[][] = [];
  const sttGpmb: number[] = [];
  for (const pt of phanTuGoc(ban)) {
    if (!thuoc(ch.ranhGpmb, pt.lop) || !laHinhTuyen(pt) || !hopLocNet(ch.locRanhGpmb, pt)) continue;
    sttGpmb.push(pt.stt);
    const khepKin = pt.loai === "VUNG" || pt.loai === "VUNG_PHUC" || pt.loai === "ELIP";
    if (khepKin && pt.diem.length >= 4) {
      const vongDiem = [...pt.diem];
      const d0 = vongDiem[0]!;
      const dn = vongDiem[vongDiem.length - 1]!;
      if (d0.x !== dn.x || d0.y !== dn.y) vongDiem.push(d0);
      const pg = gf.createPolygon(gf.createLinearRing(vongDiem.map((d) => new Coordinate(d.x, d.y))));
      if (pg.getArea() > ch.dienTichToiThieu)
        vungGpmb.push({
          ma: `K${pt.stt}`,
          nguon: "VUNG_KHEP_KIN",
          sttPhanTu: [pt.stt],
          dienTich: pg.getArea(),
          chuVi: pg.getLength(),
          vong: vongCua(pg),
        });
    }
    const g = thanhDuong(pt.diem);
    if (g) {
      duongGpmb.push(g);
      if (!khepKin) diemGpmb.push(pt.diem);
    }
  }
  const khepDuoc = khepVung(duongGpmb).filter((p) => p.getArea() > ch.dienTichToiThieu);
  if (!khepDuoc.length && !vungGpmb.length) {
    const v = khepHaiDau(diemGpmb);
    if (v && v.getArea() > ch.dienTichToiThieu) vungGpmb.push({ ma: "N1", nguon: "NOI_HAI_DAU", sttPhanTu: sttGpmb, dienTich: v.getArea(), chuVi: v.getLength(), vong: vongCua(v) });
  }
  khepDuoc
    .filter((p) => p.getArea() > ch.dienTichToiThieu)
    .forEach((p, i) =>
      vungGpmb.push({
        ma: `D${i + 1}`,
        nguon: "KHEP_TU_DUONG",
        sttPhanTu: sttGpmb,
        dienTich: p.getArea(),
        chuVi: p.getLength(),
        vong: vongCua(p),
      }),
    );
  // Bỏ vùng khép từ đường trùng với vùng khép kín đã có (cùng diện tích, chu vi)
  const trung = (a: VungUngVien, b: VungUngVien) =>
    Math.abs(a.dienTich - b.dienTich) < 0.01 && Math.abs(a.chuVi - b.chuVi) < 0.01;
  const khepKin = vungGpmb.filter((v) => v.nguon === "VUNG_KHEP_KIN");
  const conLai = vungGpmb.filter((v) => v.nguon === "VUNG_KHEP_KIN" || !khepKin.some((k) => trung(k, v)));
  vungGpmb.length = 0;
  vungGpmb.push(...conLai.sort((a, b) => b.dienTich - a.dienTich));

  return {
    thua,
    vungGpmb,
    nhanNgoaiThua: nhan.filter((n) => !daGan.has(n.stt)),
    thongKe: { soDuongRanh: duongRanh.length, soVungTruocLoc: vung.length, soVungBiLoai: vung.length - giuLai.length, soVungNhoGiuLai: soNhoGiu, soNoi: noi.soNoi },
    dauTreo,
  };
}

/**
 * BĐ-16 (1.3.11) — Bộ nhãn (số thửa / diện tích, kèm loại đất) đặt ngoài thửa của nó: thường gặp ở bản đồ tổng tuyến, thửa hẹp
 * nằm trong phạm vi GPMB nên nhãn đặt sang thửa bên cạnh hoặc ra ngoài. Chỉ gán khi diện tích ghi KHÔNG khớp vùng đang chứa nhãn
 * nhưng khớp (±2%, tối thiểu 0,5 m²) đúng MỘT vùng chưa có nhãn khớp trong bán kính 20 m, và vùng đó chỉ nhận một bộ nhãn.
 * Nhãn không có diện tích hoặc không có số thửa đi cặp (vd. kích thước cạnh) không gán. Thửa được gán mang cờ NHAN_NGOAI_THUA.
 */
function ganNhanTheoDienTich(vung: Polygon[], nhanCua: NhanDoc[][], ngoai: NhanDoc[], ch: CauHinhLop): { thua: Set<number>; daGan: Set<number> } {
  const kq = { thua: new Set<number>(), daGan: new Set<number>() };
  const BAN_KINH = 20;
  const lopDt = ch.dienTich ?? [];
  const lopNhan = (n: NhanDoc) => !n.truongNut && [ch.nhanThua, ch.soThua, lopDt, ch.loaiDat ?? []].some((ds) => ds.includes(n.lop));
  const giaTriDt = (n: NhanDoc): number | null => {
    const s = n.chu.trim();
    if (n.truongNut === "dienTich") return RE_DT.test(s) || RE_DT_VN.test(s) || RE_SO.test(s) ? soThuc(s) : null;
    if (!lopNhan(n)) return null;
    const m = RE_GOP.exec(s);
    if (m) return soThuc(m[3]!);
    if (RE_DT.test(s) || RE_DT_VN.test(s)) return soThuc(s);
    return lopDt.includes(n.lop) && !ch.soThua.includes(n.lop) && RE_SO.test(s) ? soThuc(s) : null;
  };
  const khop = (dt: number, s: number) => Math.abs(dt - s) <= Math.max(0.5, dt * 0.02);
  const dienTich = vung.map((p) => p.getArea());
  const daKhop = nhanCua.map((ds, i) => ds.some((n) => {
    const v = giaTriDt(n);
    return v !== null && khop(v, dienTich[i]!);
  }));
  type Muc = { n: NhanDoc; tu: number; dt: number | null };
  const nguon: Muc[] = [...ngoai.map((n) => ({ n, tu: -1 })), ...nhanCua.flatMap((ds, i) => ds.map((n) => ({ n, tu: i })))]
    .filter((x) => lopNhan(x.n))
    .map((x) => ({ ...x, dt: giaTriDt(x.n) }));
  const kc = (a: Diem, b: Diem) => Math.hypot(a.x - b.x, a.y - b.y);
  const coDt = nguon.filter((x) => x.dt !== null);
  const so = nguon.filter((x) => x.dt === null && RE_SO.test(x.n.chu.trim()));
  const loai = nguon.filter((x) => x.dt === null && RE_LOAI.test(x.n.chu.trim()));
  const ganNhat = (ds: Muc[], x: Muc, r: number) =>
    ds.reduce<Muc | null>((a, b) => {
      if (b.tu !== x.tu) return a;
      const k = kc(b.n.diem, x.n.diem);
      return k <= r && (!a || k < kc(a.n.diem, x.n.diem)) ? b : a;
    }, null);
  const de: { bo: Muc[]; dich: number }[] = [];
  const soLan = new Map<number, number>();
  for (const x of coDt) {
    if (x.tu >= 0 && khop(x.dt!, dienTich[x.tu]!)) continue;
    const bo = [x];
    if (!RE_GOP.test(x.n.chu.trim())) {
      // bộ nhãn phải có số thửa đi cặp với diện tích (gần nhau, chọn lẫn nhau) — loại chữ kích thước cạnh, ghi chú số
      const s = ganNhat(so, x, 5);
      if (!s || ganNhat(coDt, s, 5) !== x) continue;
      bo.push(s);
      const l = ganNhat(loai, x, 5);
      if (l) bo.push(l);
    }
    const d = x.n.diem;
    const pt = gf.createPoint(new Coordinate(d.x, d.y));
    const ung: number[] = [];
    vung.forEach((p, j) => {
      if (j === x.tu || daKhop[j] || !khop(x.dt!, dienTich[j]!)) return;
      const e = p.getEnvelopeInternal();
      if (d.x < e.getMinX() - BAN_KINH || d.x > e.getMaxX() + BAN_KINH || d.y < e.getMinY() - BAN_KINH || d.y > e.getMaxY() + BAN_KINH) return;
      if (DistanceOp.distance(p, pt) <= BAN_KINH) ung.push(j);
    });
    if (ung.length !== 1) continue;
    de.push({ bo, dich: ung[0]! });
    soLan.set(ung[0]!, (soLan.get(ung[0]!) ?? 0) + 1);
  }
  for (const { bo, dich } of de) {
    if (soLan.get(dich) !== 1) continue;
    for (const { n, tu } of bo) {
      if (kq.daGan.has(n.stt)) continue;
      if (tu >= 0) {
        const k = nhanCua[tu]!.indexOf(n);
        if (k >= 0) nhanCua[tu]!.splice(k, 1);
      }
      nhanCua[dich]!.push(n);
      kq.daGan.add(n.stt);
    }
    kq.thua.add(dich);
  }
  return kq;
}

/**
 * BĐ-17 (1.3.11) — Số thửa lặp lại trong cùng một tờ (hoặc thửa chưa có số tờ): bản đồ tổng tuyến ghép nhiều tờ mà không ghi số tờ.
 * Trả các số thửa xuất hiện từ hai lần trở lên, nhiều lần nhất trước.
 */
export function soThuaLap(thua: Pick<ThuaBanDo, "soTo" | "soThua">[]): string[] {
  const dem = new Map<string, number>();
  for (const t of thua) if (t.soThua) dem.set(`${t.soTo ?? ""}|${t.soThua}`, (dem.get(`${t.soTo ?? ""}|${t.soThua}`) ?? 0) + 1);
  return [...dem].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([k]) => k.split("|")[1]!);
}

/**
 * BĐ-22 (1.3.11, QD-55) — Lớp nét "đo vượt ranh thu hồi": khoản 3 Điều 15 TT 26/2024 cho phép đo không trọn thửa nhưng "đo chi
 * tiết vượt ra ngoài ranh giới thu hồi đất từ 1,5 cm đến 2,0 cm trên bản đồ" (1/1000: 15–20 m). Trên bản đồ thật (2 tệp tổng
 * tuyến) các nét này là đoạn hở nối từ ranh thửa đã đo ra ngoài. Lớp đường (không phải ranh thửa, ranh GPMB, nhãn) có ≥ 3 nét hở,
 * ≥ 60% nét (đã nối các đoạn liền nhau) có đúng một đầu nằm trên ranh thửa (≤ 0,05 m) và dài không quá 2,0 cm × tỷ lệ (+10%).
 */
export function lopDoVuotRanh(ban: KetQuaDocDgn, ch: CauHinhLop, thua: Pick<ThuaBanDo, "vong">[]): { lop: number; soNet: number; dat: number; daiNhat: number }[] {
  if (!thua.length) return [];
  const tyLe = ch.tyLeBanDo ?? 1000;
  const gioiHan = 0.02 * tyLe * 1.1;
  const vien = thua.map((t) => gf.createLinearRing(t.vong[0]!.map((d) => new Coordinate(d.x, d.y))));
  const env = vien.map((v) => v.getEnvelopeInternal());
  const tren = (d: Diem) =>
    vien.some((v, i) => {
      const e = env[i]!;
      return d.x >= e.getMinX() - 0.05 && d.x <= e.getMaxX() + 0.05 && d.y >= e.getMinY() - 0.05 && d.y <= e.getMaxY() + 0.05 && DistanceOp.distance(v, gf.createPoint(new Coordinate(d.x, d.y))) <= 0.05;
    });
  const boQua = new Set([...ch.ranhThua, ...ch.ranhGpmb, ...ch.nhanThua, ...ch.soThua, ...(ch.dienTich ?? []), ...(ch.loaiDat ?? []), ...ch.soTo, ...ch.chuSuDung, ...(ch.nutThuocTinh?.lop ?? [])]);
  const theoLop = new Map<number, Diem[][]>();
  for (const pt of phanTuGoc(ban)) {
    if (boQua.has(pt.lop) || !laHinhTuyen(pt) || pt.loai === "VUNG" || pt.loai === "VUNG_PHUC" || pt.loai === "ELIP" || pt.diem.length < 2) continue;
    const a = pt.diem[0]!, b = pt.diem[pt.diem.length - 1]!;
    if (a.x === b.x && a.y === b.y) continue;
    theoLop.set(pt.lop, [...(theoLop.get(pt.lop) ?? []), pt.diem]);
  }
  const out: { lop: number; soNet: number; dat: number; daiNhat: number }[] = [];
  for (const [lop, roi] of theoLop) {
    const ds = noiChuoi(roi);
    if (ds.length < 3) continue;
    let dat = 0, daiNhat = 0;
    for (const net of ds) {
      const l = dai(net);
      if (l > gioiHan) continue;
      if (tren(net[0]!) === tren(net[net.length - 1]!)) continue; // cần đúng một đầu nối ranh thửa, đầu kia tự do
      dat++;
      daiNhat = Math.max(daiNhat, l);
    }
    if (dat / ds.length >= 0.6) out.push({ lop, soNet: ds.length, dat, daiNhat });
  }
  return out.sort((a, b) => a.lop - b.lop);
}

/** Nối các đoạn có chung đầu mút (≤ 1 cm) và chỉ hai đoạn gặp nhau tại đó thành một chuỗi — nét gấp khúc vẽ bằng nhiều đoạn rời. */
function noiChuoi(ds: Diem[][]): Diem[][] {
  const k = (d: Diem) => `${Math.round(d.x * 100)},${Math.round(d.y * 100)}`;
  const bac = new Map<string, number[]>();
  ds.forEach((n, i) => [n[0]!, n[n.length - 1]!].forEach((d) => bac.set(k(d), [...(bac.get(k(d)) ?? []), i])));
  const daDung = new Set<number>();
  const out: Diem[][] = [];
  for (let i = 0; i < ds.length; i++) {
    if (daDung.has(i)) continue;
    daDung.add(i);
    let chuoi = [...ds[i]!];
    for (const dau of [true, false]) {
      for (;;) {
        const d = dau ? chuoi[0]! : chuoi[chuoi.length - 1]!;
        const ke = bac.get(k(d))!;
        if (ke.length !== 2) break;
        const j = ke.find((x) => !daDung.has(x));
        if (j === undefined) break;
        daDung.add(j);
        const n = ds[j]!;
        const thuan = k(n[0]!) === k(d) ? n : [...n].reverse();
        chuoi = dau ? [...[...thuan].reverse(), ...chuoi.slice(1)] : [...chuoi, ...thuan.slice(1)];
      }
    }
    out.push(chuoi);
  }
  return out;
}

const dai = (d: Diem[]) => d.reduce((a, p, i) => (i ? a + Math.hypot(p.x - d[i - 1]!.x, p.y - d[i - 1]!.y) : 0), 0);

/**
 * 1.3.6 (BĐ-9) — Ranh GPMB dạng tuyến (đường, kênh): hai nét mép tuyến không khép đầu. Lấy hai nét dài nhất (nét nối liền nhau
 * trước đó: nét gấp khúc), nối đầu mút theo cặp ngắn hơn (đầu–đầu, cuối–cuối hoặc chéo) thành vùng. Chỉ nhận khi mỗi đoạn nối
 * ngắn hơn 1/4 chiều dài nét ngắn và vùng hợp lệ (không tự cắt). Cán bộ xác nhận — không phải ranh do cơ quan có thẩm quyền vẽ.
 */
export function khepHaiDau(ds: Diem[][]): Polygon | null {
  const net = ds.filter((d) => d.length >= 2).sort((a, b) => dai(b) - dai(a));
  if (net.length < 2) return null;
  const [a, b] = [net[0]!, net[1]!];
  const kc = (p: Diem, q: Diem) => Math.hypot(p.x - q.x, p.y - q.y);
  const [a0, a1, b0, b1] = [a[0]!, a[a.length - 1]!, b[0]!, b[b.length - 1]!];
  const cung = kc(a1, b1) + kc(a0, b0); // a → b ngược
  const cheo = kc(a1, b0) + kc(a0, b1); // a → b xuôi
  const vong = cung <= cheo ? [...a, ...[...b].reverse()] : [...a, ...b];
  const noi = cung <= cheo ? [kc(a1, b1), kc(a0, b0)] : [kc(a1, b0), kc(a0, b1)];
  if (Math.max(...noi) > Math.min(dai(a), dai(b)) / 4) return null;
  vong.push(vong[0]!);
  try {
    const pg = gf.createPolygon(gf.createLinearRing(vong.map((d) => new Coordinate(d.x, d.y))));
    return new IsValidOp(pg).isValid() ? pg : null;
  } catch {
    return null;
  }
}

function thanhDaGiac(vong: Diem[][]): Polygon {
  const ring = (v: Diem[]) => gf.createLinearRing(v.map((d) => new Coordinate(d.x, d.y)));
  const [ngoai, ...lo] = vong;
  return gf.createPolygon(ring(ngoai!), lo.map(ring));
}

export interface DienTichThuHoi {
  ma: string;
  dienTichHinhHoc: number;
  dienTichThuHoi: number;
  /** "TOAN_BO" khi phần ngoài ranh ≤ dung sai; "MOT_PHAN"; "NGOAI" khi không giao. */
  phamVi: "TOAN_BO" | "MOT_PHAN" | "NGOAI";
  vongThuHoi: Diem[][][];
}

/**
 * Diện tích thu hồi = phần giao hình học giữa thửa và vùng ranh GPMB đã được cán bộ chọn.
 * Diện tích dùng lập phương án vẫn phải theo hồ sơ đo đạc/trích đo được duyệt; số liệu
 * này để đối chiếu.
 */
export function tinhDienTichThuHoi(
  thua: ThuaBanDo[],
  ranh: Diem[][][],
  dungSai = 0.05,
): DienTichThuHoi[] {
  // 1.4.2: mỗi thửa chỉ cắt với các vùng ranh có khung bao chạm khung bao thửa (gộp tại chỗ khi chạm từ hai vùng) —
  // không gộp mọi vùng thành một khối phủ cả tuyến rồi cắt từng thửa với cả khối (tổng tuyến 95 vùng: 3,6 s → dưới 0,3 s).
  // Kết quả như cũ: phần giao của thửa với hợp các vùng chỉ phụ thuộc các vùng chạm thửa.
  const vungRanh = ranh.map(thanhDaGiac);
  const envVung = vungRanh.map((v) => v.getEnvelopeInternal());
  type HinhRanh = Polygon | ReturnType<typeof UnaryUnionOp.union>;
  const hopTaiCho = new Map<string, HinhRanh>();
  const hopCua = (ds: number[]): HinhRanh => {
    if (ds.length === 1) return vungRanh[ds[0]!]!;
    const k = ds.join(",");
    let h = hopTaiCho.get(k);
    if (!h) {
      h = UnaryUnionOp.union(gf.createGeometryCollection(ds.map((i) => vungRanh[i]!)));
      hopTaiCho.set(k, h);
    }
    return h;
  };
  return thua.map((t) => {
    const p = thanhDaGiac(t.vong);
    const envT = p.getEnvelopeInternal();
    const cham: number[] = [];
    envVung.forEach((e, i) => { if (e.intersects(envT)) cham.push(i); });
    let giao: Geometry | null = null;
    if (cham.length) giao = OverlayOp.intersection(p, hopCua(cham));
    const dt = giao ? giao.getArea() : 0;
    const vongThuHoi: Diem[][][] = [];
    if (giao)
      for (let i = 0; i < giao.getNumGeometries(); i++) {
        const g = giao.getGeometryN(i);
        if (g instanceof PolygonCls) vongThuHoi.push(vongCua(g));
      }
    const phamVi = dt <= dungSai ? "NGOAI" : t.dienTichHinhHoc - dt <= dungSai ? "TOAN_BO" : "MOT_PHAN";
    return { ma: t.ma, dienTichHinhHoc: t.dienTichHinhHoc, dienTichThuHoi: phamVi === "NGOAI" ? 0 : dt, phamVi, vongThuHoi };
  });
}

/**
 * BĐ-24 (1.3.12): nét màu đỏ — điểm d mục 3 Phụ lục 22 TT 26/2024: "màu đỏ có chỉ số màu đồng thời Red = 255, Green = 0,
 * Blue = 0 đối với ranh giới thửa đất theo giấy tờ pháp lý, ranh giới thửa đất theo quy hoạch và ranh giới chỉnh lý".
 * Tệp có bảng màu: so RGB; tệp không có bảng màu: chỉ số 3 (đỏ trong bảng màu mặc định của MicroStation).
 */
export function laMauDo(ban: Pick<KetQuaDocDgn, "bangMau">, mau: number): boolean {
  if (ban.bangMau) return (ban.bangMau[mau] ?? "").toLowerCase() === "#ff0000";
  return mau === 3;
}

/** BĐ-24: số nét đỏ / không đỏ trên các lớp ranh thửa và lớp 61 (ranh theo giấy tờ — mục I Phụ lục 21). */
export function thongKeMauRanh(ban: KetQuaDocDgn, ch: Pick<CauHinhLop, "ranhThua">): { lop: number; do: number; khac: number }[] {
  const m = new Map<number, { lop: number; do: number; khac: number }>();
  for (const pt of phanTuGoc(ban)) {
    if (!(ch.ranhThua.includes(pt.lop) || pt.lop === 61) || !laHinhTuyen(pt)) continue;
    const x = m.get(pt.lop) ?? { lop: pt.lop, do: 0, khac: 0 };
    if (laMauDo(ban, pt.mau)) x.do++;
    else x.khac++;
    m.set(pt.lop, x);
  }
  return [...m.values()].sort((a, b) => a.lop - b.lop);
}

export interface DoanTo {
  /** Chỉ số các thửa (trong mảng đầu vào) thuộc đoạn */
  thua: number[];
  soNho: number;
  soLon: number;
}

/**
 * BĐ-25 (1.3.12): gợi ý chia bản đồ tổng tuyến (ghép nhiều tờ, không ghi số tờ) thành các đoạn — mỗi đoạn là một tờ.
 * Thửa có số thửa xếp theo trục dài của tuyến (phân tích thành phần chính tâm nhãn); chia dãy thành ít đoạn nhất sao cho trong
 * mỗi đoạn không có số thửa lặp; nhiều cách chia cùng số đoạn thì cắt ở chỗ số thửa tụt nhiều nhất (tờ mới đánh số lại từ nhỏ).
 * Chỉ là gợi ý: số tờ của từng đoạn do cán bộ nhập (bản vẽ không ghi), cán bộ xem lại từng đoạn trên bản đồ.
 */
export function goiYChiaTo(ds: { soThua: string | null; tamNhan: Diem }[]): DoanTo[] {
  const co = ds.map((t, i) => ({ i, so: t.soThua && /^\d+$/.test(t.soThua) ? Number(t.soThua) : NaN, p: t.tamNhan })).filter((x) => !Number.isNaN(x.so));
  const n = co.length;
  if (n < 2) return [];
  const mx = co.reduce((a, b) => a + b.p.x, 0) / n, my = co.reduce((a, b) => a + b.p.y, 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const { p } of co) {
    sxx += (p.x - mx) ** 2;
    syy += (p.y - my) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  }
  const g = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ux = Math.cos(g), uy = Math.sin(g);
  const day = co.map((x) => ({ ...x, s: (x.p.x - mx) * ux + (x.p.y - my) * uy })).sort((a, b) => a.s - b.s);
  // L[j]: chỉ số nhỏ nhất i để day[i..j] không lặp số thửa
  const L: number[] = new Array(n);
  const viTri = new Map<number, number>();
  let dau = 0;
  for (let j = 0; j < n; j++) {
    const truoc = viTri.get(day[j]!.so);
    if (truoc !== undefined && truoc >= dau) dau = truoc + 1;
    viTri.set(day[j]!.so, j);
    L[j] = dau;
  }
  // dp[k]: (số đoạn, -tổng độ tụt tại các chỗ cắt) nhỏ nhất cho k phần tử đầu
  const LON = 1e9;
  const dp: number[] = new Array(n + 1).fill(Infinity);
  const tu: number[] = new Array(n + 1).fill(0);
  dp[0] = 0;
  for (let j = 0; j < n; j++)
    for (let i = L[j]!; i <= j; i++) {
      if (dp[i] === Infinity) continue;
      const tut = i > 0 ? day[i - 1]!.so - day[i]!.so : 0;
      const v = dp[i]! + LON - tut;
      if (v < dp[j + 1]!) [dp[j + 1], tu[j + 1]] = [v, i];
    }
  const doan: DoanTo[] = [];
  for (let k = n; k > 0; k = tu[k]!) {
    const phan = day.slice(tu[k]!, k);
    doan.unshift({ thua: phan.map((x) => x.i), soNho: Math.min(...phan.map((x) => x.so)), soLon: Math.max(...phan.map((x) => x.so)) });
  }
  return doan;
}
