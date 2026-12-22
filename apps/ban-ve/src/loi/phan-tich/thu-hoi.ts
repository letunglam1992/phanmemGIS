/**
 * Thống kê thu hồi: lớp thửa đất × ranh dự án → diện tích thu hồi, còn lại từng thửa; và so hai phiên bản ranh.
 * Đầu vào đã cùng một hệ phẳng. Diện tích là diện tích đo trên bản vẽ; diện tích theo hồ sơ chỉ đặt cạnh để đối chiếu,
 * không quy đổi theo tỷ lệ. Số liệu làm tròn từng thửa trước rồi mới cộng, để bảng cộng tay khớp.
 */
import { cacPhan, chiLay, giaoHinh, hopHinh, tachVung, truHinh, vungHopLe, type Hinh } from "./hinh-hoc";
import { LoiXuLy, voiKichThuoc } from "./xu-ly";
import { vungCuaRanh } from "./hien-trang";
import { hinhTuPhan, taoId, type DoiTuong } from "../kieu";
import { sangSo } from "../bang-thuoc-tinh";

export interface CotThua { to: string; thua: string; chu: string; loai: string; dtHoSo: string }
export interface TuyChonThuHoi {
  cot: CotThua;
  /** Phần giao hoặc phần còn lại không quá mức này (m²) coi là sai số ranh, không tính. */
  boManh: number;
  /** Số lẻ của diện tích (m²). */
  le: number;
}
export interface DongThuHoi {
  id: string; nhan: string; to: string; thua: string; chu: string; loai: string;
  dtDo: number; dtHoSo: number | null; thu: number; con: number;
  /** Số mảnh của phần còn lại. */
  manhCon: number;
  trang: "toan-bo" | "mot-phan";
}
export interface KetQuaThuHoi {
  dong: DongThuHoi[];
  soThua: number;
  dtRanh: number;
  /** Phần ranh dự án không có thửa nào phủ (m²). */
  ngoaiThua: number;
  /** Phần tính trùng do thửa chồng nhau trong ranh (m²). */
  chongThua: number;
  /** Các mảnh dưới ngưỡng đã bỏ. */
  vun: { so: number; dt: number };
  lopThu: DoiTuong[];
  lopCon: DoiTuong[];
  ghiChu: string[];
}
export const tron = (v: number, le: number) => Math.round((v + 1e-9) * 10 ** le) / 10 ** le;
const dt = (g: Hinh) => g.getArea();
const khungCat = (a: Hinh, b: Hinh) => (a.getEnvelopeInternal() as unknown as { intersects(x: unknown): boolean }).intersects(b.getEnvelopeInternal());
const phanLon = (g: Hinh, bo: number) => cacPhan(g, "Polygon").filter((p) => p.getArea() > Math.max(bo, 1e-9));

function doiTuongTu(g: Hinh, bo: number, d: Pick<DoiTuong, "nhan" | "thuocTinh">): DoiTuong | null {
  const p = phanLon(g, bo);
  return p.length ? voiKichThuoc({ id: taoId(), loai: "vung", ...hinhTuPhan(p.map((x) => tachVung(x)!)), ...(d.nhan ? { nhan: d.nhan } : {}), thuocTinh: d.thuocTinh }) : null;
}
function ranhCua(ds: DoiTuong[], ten: string, ghiChu: string[]): Hinh {
  const r = vungCuaRanh(ds);
  if (!r.g || r.g.isEmpty()) throw new LoiXuLy(`${ten} không có vùng nào. Nếu ranh là đường khép kín, dùng Xử lý lớp > Đường khép kín thành vùng.`);
  if (r.sua) ghiChu.push(`${ten}: ${r.sua} vùng tự cắt đã được dựng lại trước khi tính, cần kiểm tra lại ranh.`);
  return r.g;
}
interface Thua { d: DoiTuong; g: Hinh }
function dungThua(ds: DoiTuong[], ghiChu: string[]): Thua[] {
  let sua = 0, bo = 0, khac = 0;
  const ra: Thua[] = [];
  for (const d of ds) {
    if (d.loai !== "vung") { if (d.loai === "duong") khac++; continue; }
    const r = vungHopLe(d);
    if (r.daSua) sua++;
    if (r.g && !r.g.isEmpty()) ra.push({ d, g: r.g });
    else bo++;
  }
  if (!ra.length) throw new LoiXuLy("Lớp thửa đất không có vùng nào.");
  if (sua) ghiChu.push(`Lớp thửa: ${sua} thửa tự cắt đã được dựng lại trước khi tính, cần kiểm tra lại.`);
  if (bo) ghiChu.push(`Lớp thửa: ${bo} thửa hỏng hình, không tính được.`);
  if (khac) ghiChu.push(`Lớp thửa: bỏ qua ${khac} đường (không phải vùng).`);
  return ra;
}
const chuCua = (d: DoiTuong, c: string) => (c === "@nhan" ? (d.nhan ?? "") : c ? String(d.thuocTinh[c] ?? "") : "").replace(/\s+/g, " ").trim();

export function thongKeThuHoi(thuaVao: DoiTuong[], ranhVao: DoiTuong[], tc: TuyChonThuHoi): KetQuaThuHoi {
  const ghiChu: string[] = [], R = ranhCua(ranhVao, "Ranh dự án", ghiChu), T = dungThua(thuaVao, ghiChu);
  const dong: DongThuHoi[] = [], lopThu: DoiTuong[] = [], lopCon: DoiTuong[] = [], phan: Hinh[] = [];
  const vun = { so: 0, dt: 0 };
  let tongTho = 0;
  for (const { d, g } of T) {
    if (!khungCat(g, R)) continue;
    const giao = chiLay(giaoHinh(g, R), "Polygon"), a = giao.isEmpty() ? 0 : dt(giao), ca = dt(g);
    if (a <= 1e-9) continue;
    phan.push(giao);
    tongTho += a;
    if (a <= tc.boManh) { vun.so++; vun.dt += a; continue; }
    const conG = chiLay(truHinh(g, R), "Polygon"), conT = conG.isEmpty() ? 0 : dt(conG);
    const het = conT <= tc.boManh;
    if (het && conT > 1e-6) vun.so++, (vun.dt += conT);
    const dtDo = tron(ca, tc.le), thu = het ? dtDo : tron(a, tc.le), con = het ? 0 : tron(dtDo - thu, tc.le);
    const hs = tc.cot.dtHoSo ? sangSo(d.thuocTinh[tc.cot.dtHoSo] ?? "") : null;
    dong.push({
      id: d.id, nhan: d.nhan ?? "", to: chuCua(d, tc.cot.to), thua: chuCua(d, tc.cot.thua), chu: chuCua(d, tc.cot.chu), loai: chuCua(d, tc.cot.loai),
      dtDo, dtHoSo: hs, thu, con, manhCon: het ? 0 : Math.max(1, phanLon(conG, tc.boManh).length), trang: het ? "toan-bo" : "mot-phan",
    });
    const tt = { ...d.thuocTinh, dien_tich_thua_m2: dtDo, dien_tich_thu_hoi_m2: thu, dien_tich_con_lai_m2: con };
    const x = doiTuongTu(het ? g : giao, 0, { nhan: d.nhan, thuocTinh: tt }), y = het ? null : doiTuongTu(conG, 0, { nhan: d.nhan, thuocTinh: tt });
    if (x) lopThu.push(x);
    if (y) lopCon.push(y);
  }
  const phu = phan.length ? chiLay(hopHinh(phan), "Polygon") : null, dtPhu = phu && !phu.isEmpty() ? dt(phu) : 0;
  const k = new Intl.Collator("vi", { numeric: true });
  dong.sort((a, b) => k.compare(a.to, b.to) || k.compare(a.thua, b.thua) || k.compare(a.nhan, b.nhan));
  return { dong, soThua: T.length, dtRanh: dt(R), ngoaiThua: Math.max(0, dt(R) - dtPhu), chongThua: Math.max(0, tongTho - dtPhu), vun, lopThu, lopCon, ghiChu };
}

export interface NhomThu { ten: string; soThua: number; toanBo: number; dtDo: number; thu: number; con: number }
export function gomThuHoi(dong: DongThuHoi[], theo: "chu" | "loai", le: number): NhomThu[] {
  const m = new Map<string, NhomThu>();
  for (const r of dong) {
    // không phân biệt hoa thường, như SUMIF của Excel
    const khoa = r[theo].normalize("NFC").toLocaleLowerCase("vi"), n = m.get(khoa) ?? { ten: r[theo], soThua: 0, toanBo: 0, dtDo: 0, thu: 0, con: 0 };
    n.soThua++;
    if (r.trang === "toan-bo") n.toanBo++;
    n.dtDo = tron(n.dtDo + r.dtDo, le);
    n.thu = tron(n.thu + r.thu, le);
    n.con = tron(n.con + r.con, le);
    m.set(khoa, n);
  }
  const k = new Intl.Collator("vi", { numeric: true });
  return [...m.values()].sort((a, b) => (a.ten === "" ? 1 : b.ten === "" ? -1 : k.compare(a.ten, b.ten)));
}

/* ------------------------------------------------------------------ hai phiên bản ranh */
export interface DongDoiRanh { id: string; nhan: string; to: string; thua: string; chu: string; loai: string; cu: number; moi: number; lech: number }
export interface KetQuaSoRanh {
  dtCu: number; dtMoi: number; giu: number; them: number; bot: number;
  lop: { giu: DoiTuong[]; them: DoiTuong[]; bot: DoiTuong[] };
  vun: { so: number; dt: number };
  /** Thửa có diện tích trong ranh thay đổi; null = không chọn lớp thửa. */
  thua: DongDoiRanh[] | null;
  ghiChu: string[];
}
export function soHaiRanh(cuVao: DoiTuong[], moiVao: DoiTuong[], thuaVao: DoiTuong[] | null, tc: TuyChonThuHoi): KetQuaSoRanh {
  const ghiChu: string[] = [], A = ranhCua(cuVao, "Ranh cũ", ghiChu), B = ranhCua(moiVao, "Ranh mới", ghiChu);
  const vun = { so: 0, dt: 0 };
  const manh = (g: Hinh, ten: string): DoiTuong[] =>
    (g.isEmpty() ? [] : cacPhan(chiLay(g, "Polygon"), "Polygon")).sort((a, b) => b.getArea() - a.getArea()).flatMap((p, i) => {
      if (p.getArea() <= tc.boManh) { if (p.getArea() > 1e-6) vun.so++, (vun.dt += p.getArea()); return []; }
      const x = tachVung(p)!;
      return [voiKichThuoc({ id: taoId(), loai: "vung" as const, ...hinhTuPhan([x]), nhan: `${ten} ${i + 1}`, thuocTinh: { bien_dong: ten } })];
    });
  const g = khungCat(A, B) ? chiLay(giaoHinh(A, B), "Polygon") : null, them = truHinh(B, A), bot = truHinh(A, B);
  const d0 = (x: Hinh | null) => (!x || x.isEmpty() ? 0 : dt(chiLay(x, "Polygon")));
  let thua: DongDoiRanh[] | null = null;
  if (thuaVao) {
    thua = [];
    for (const { d, g: t } of dungThua(thuaVao, ghiChu)) {
      const [c, m] = [A, B].map((r) => (khungCat(t, r) ? d0(giaoHinh(t, r)) : 0)) as [number, number];
      // lệch tính theo phần thêm và phần bớt riêng: thửa vừa thêm vừa bớt bằng nhau vẫn là có thay đổi
      const doi = c || m ? d0(giaoHinh(t, them)) + d0(giaoHinh(t, bot)) : 0;
      if (doi <= tc.boManh) continue;
      const [cu, moi] = [tron(c, tc.le), tron(m, tc.le)];
      thua.push({ id: d.id, nhan: d.nhan ?? "", to: chuCua(d, tc.cot.to), thua: chuCua(d, tc.cot.thua), chu: chuCua(d, tc.cot.chu), loai: chuCua(d, tc.cot.loai), cu, moi, lech: tron(moi - cu, tc.le) });
    }
    const k = new Intl.Collator("vi", { numeric: true });
    thua.sort((a, b) => k.compare(a.to, b.to) || k.compare(a.thua, b.thua) || k.compare(a.nhan, b.nhan));
  }
  return { dtCu: dt(A), dtMoi: dt(B), giu: d0(g), them: d0(them), bot: d0(bot), lop: { giu: g ? manh(g, "Giữ nguyên") : [], them: manh(them, "Thêm"), bot: manh(bot, "Bớt") }, vun, thua, ghiChu };
}
