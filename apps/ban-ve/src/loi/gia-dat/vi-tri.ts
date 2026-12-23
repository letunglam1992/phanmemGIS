/**
 * Gợi ý vị trí thửa đất phi nông nghiệp theo khoản 1 Điều 4 Quy định kèm theo Nghị quyết 152/2025/NQ-HĐND.
 * Văn bản xác định vị trí theo mặt tiếp giáp và bề rộng ngõ, ngách, hẻm, không theo ngưỡng khoảng cách. Khoảng cách trên bản vẽ chỉ dùng để
 * biết thửa có giáp đường hay không. Vai trò của từng đường và bề rộng do người dùng khai; kết quả để tham khảo.
 */
import { doiVanh, khungBao, moiToaDo, type DoiTuong, type LopDuLieu, type PhanVung, type ToaDo } from "../kieu";
import { hamDoi, type HeToaDo } from "../he-toa-do";
import { khongDau } from "../nhap/bang";
import { docSo } from "../bien-tap";
import { dungHinh, khoangCachHinh } from "../phan-tich/hinh-hoc";

export type VaiDuong = "" | "duong" | "ngo" | "ngach" | "hem";
export const TEN_VAI: Record<Exclude<VaiDuong, "">, string> = { duong: "Trục đường chính", ngo: "Ngõ", ngach: "Ngách", hem: "Hẻm" };
export interface DuongGan { id: string; ten: string; lop: string; loai: "duong" | "vung"; /** khoảng cách tới ranh thửa (m) */ cach: number; /** tên, thuộc tính có vẻ là đường giao thông */ laDuong: boolean; /** bề rộng ghi sẵn ở thuộc tính */ rong: number | null }

const DAU_HIEU = /(^|[^a-z])(dgt|duong|giao thong|quoc lo|tinh lo|pho|ngo|ngach|hem|ql ?\d+|tl ?\d+|dt ?\d{3})([^a-z]|$)/;
const COT_RONG = /^(be_?rong|chieu_?rong|rong|width|do_?rong)(_?m)?$/i;

/** Đường, vùng cách thửa không quá `banKinh` mét ở các lớp đang hiện, gần trước. `he`: hệ phẳng của `phan`. */
export function timDuongGan(phan: PhanVung[], he: HeToaDo, dsLop: LopDuLieu[], boId: string, banKinh = 50): DuongGan[] {
  const o = phan[0]!.toaDo[0]!, veO = (d: DoiTuong): DoiTuong => doiVanh(d, (v) => v.map((p): ToaDo => [p[0] - o[0], p[1] - o[1]]));
  const thua: DoiTuong = { id: "", loai: "vung", ...phan[0]!, phanThem: phan.slice(1), thuocTinh: {} }, g = dungHinh(veO(thua)), k = khungBao(moiToaDo(thua))!, ra: DuongGan[] = [];
  if (!g) return ra;
  const cung = (h: HeToaDo) => JSON.stringify(h) === JSON.stringify(he);
  for (const l of dsLop) {
    if (!l.he || !l.hien || l.anh) continue;
    const f = cung(l.he) ? null : hamDoi(l.he, he), ng = f && hamDoi(he, l.he), r = banKinh * 1.01;
    // khung tìm về hệ của lớp để loại nhanh
    const goc = ([[k[0] - r, k[1] - r], [k[2] + r, k[1] - r], [k[2] + r, k[3] + r], [k[0] - r, k[3] + r]] as ToaDo[]).map((p) => (ng ? ng(p) : p)), kl = khungBao(goc)!;
    for (const d of l.doiTuong) {
      if (d.id === boId || (d.loai !== "duong" && d.loai !== "vung")) continue;
      const kd = khungBao(moiToaDo(d));
      if (!kd || kd[0] > kl[2] || kd[2] < kl[0] || kd[1] > kl[3] || kd[3] < kl[1]) continue;
      const h = dungHinh(veO(f ? doiVanh(d, (v) => v.map((p) => f(p))) : d));
      const cach = h ? khoangCachHinh(g, h) : Infinity;
      if (!(cach <= banKinh)) continue;
      const cot = Object.entries(d.thuocTinh), cr = cot.find(([c, v]) => COT_RONG.test(c) && (typeof v === "number" ? v : docSo(v) ?? 0) > 0)?.[1];
      ra.push({ id: d.id, ten: d.nhan || String(d.thuocTinh.ten ?? d.thuocTinh.TEN ?? "") || (d.loai === "duong" ? "Đường không tên" : "Vùng không tên"), lop: l.ten, loai: d.loai, cach, laDuong: DAU_HIEU.test(khongDau([l.ten, d.nhan, ...cot.map(([, v]) => v)].join(" ; "))), rong: cr === undefined ? null : typeof cr === "number" ? cr : docSo(cr) });
    }
  }
  return ra.sort((a, b) => Number(b.laDuong) - Number(a.laDuong) || a.cach - b.cach);
}

export interface KhaiDuong { ten: string; loai: "duong" | "vung"; cach: number; vai: VaiDuong; /** bề rộng nhỏ nhất từ đầu ngõ đến thửa (m) */ rong: number | null }
export interface GoiYViTri { viTri: 1 | 2 | 3 | 4 | 5; lyDo: string[]; soMat: Record<"duong" | "ngo" | "ngach" | "hem", number>; luuY: string[] }
const so = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
/** Vị trí theo bề rộng: từ hàng cao xuống thấp; không đạt hàng nào là vị trí 5. */
const HANG: Record<"ngo" | "ngach" | "hem", [number, 2 | 3 | 4][]> = { ngo: [[6.5, 2], [5.5, 3], [2.5, 4]], ngach: [[6.5, 3], [5.5, 4]], hem: [[6.5, 4]] };

/** `timDuong`: đường vẽ theo tim (cộng nửa bề rộng khi xét tiếp giáp) hay theo mép. `saiSo`: sai số bản vẽ khi xét tiếp giáp (m). */
export function goiYViTri(ds: KhaiDuong[], timDuong: boolean, saiSo: number): GoiYViTri {
  const khai = ds.filter((d) => d.vai);
  if (!khai.length) throw new Error("Chọn vai trò cho ít nhất một đường: trục đường chính, ngõ, ngách hoặc hẻm.");
  const soMat = { duong: 0, ngo: 0, ngach: 0, hem: 0 }, lyDo: string[] = [], xa: string[] = [];
  let viTri: GoiYViTri["viTri"] = 5;
  for (const d of khai) {
    const vai = d.vai as Exclude<VaiDuong, "">, tim = timDuong && d.loai === "duong";
    if (!(d.rong && d.rong > 0) && (tim || vai !== "duong")) throw new Error(`Nhập bề rộng của ${TEN_VAI[vai].toLowerCase()} "${d.ten}".`);
    const giap = d.cach <= saiSo + (tim ? d.rong! / 2 : 0);
    if (!giap) { xa.push(`${TEN_VAI[vai]} "${d.ten}" cách ranh thửa ${so(Math.max(0, d.cach - (tim ? d.rong! / 2 : 0)))} m, không tiếp giáp`); continue; }
    soMat[vai]++;
    const v = vai === "duong" ? 1 : (HANG[vai].find(([r]) => d.rong! >= r)?.[1] ?? 5);
    lyDo.push(`Giáp ${TEN_VAI[vai].toLowerCase()} "${d.ten}"${vai === "duong" ? "" : `, rộng ${so(d.rong!)} m`}: vị trí ${v}`);
    if (v < viTri) viTri = v as GoiYViTri["viTri"];
  }
  if (!lyDo.length) lyDo.push("Không giáp đường, ngõ, ngách, hẻm nào đã khai: thuộc các thửa đất còn lại, vị trí 5");
  const n = Object.values(soMat).reduce((s, x) => s + x, 0), luuY: string[] = [];
  if (n > 1) luuY.push("Có nhiều cách xác định thì lấy vị trí có giá cao nhất (khoản 2 Điều 4). Các đường thuộc tuyến khác nhau trong bảng giá thì so giá của từng tuyến.", `Thửa có ${n} mặt tiếp giáp, xem phần điều chỉnh giá (khoản 5 Điều 4).`);
  if (viTri > 1) luuY.push("Mặt đường là đường đất thì tính 70% giá cùng vị trí (khoản 4 Điều 4).");
  luuY.push("Bề rộng gồm lòng đường, vỉa hè, rãnh thoát nước, lấy mặt cắt nhỏ nhất từ đầu ngõ, ngách, hẻm đến thửa (điểm c khoản 1 Điều 4). Thửa trong khu đô thị, khu dân cư, khu tái định cư đã đầu tư theo quy hoạch chi tiết 1/500 là vị trí 1 (khoản 7 Điều 4).");
  return { viTri, lyDo: [...lyDo, ...xa], soMat, luuY };
}
