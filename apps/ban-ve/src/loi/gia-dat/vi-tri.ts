/**
 * Gợi ý vị trí thửa đất phi nông nghiệp theo khoản 1 Điều 4 Quy định kèm theo Nghị quyết 152/2025/NQ-HĐND.
 * Văn bản xác định vị trí theo mặt tiếp giáp và bề rộng ngõ, ngách, hẻm, không theo ngưỡng khoảng cách. Khoảng cách trên bản vẽ chỉ dùng để
 * biết thửa có giáp đường hay không. Vai trò của từng đường và bề rộng do người dùng khai; kết quả để tham khảo.
 */
import { cacPhanVung, doiVanh, khungBao, moiToaDo, vanhCua, type DoiTuong, type LopDuLieu, type PhanVung, type ToaDo } from "../kieu";
import { hamDoi, type HeToaDo } from "../he-toa-do";
import { khongDau } from "../nhap/bang";
import { docSo } from "../bien-tap";
import { dungHinh, khoangCachHinh, trongVanhKin } from "../phan-tich/hinh-hoc";

export type VaiDuong = "" | "duong" | "ngo" | "ngach" | "hem";
export const TEN_VAI: Record<Exclude<VaiDuong, "">, string> = { duong: "Trục đường chính", ngo: "Ngõ", ngach: "Ngách", hem: "Hẻm" };
export interface DuongGan { id: string; ten: string; lop: string; loai: "duong" | "vung"; /** khoảng cách tới ranh thửa (m) */ cach: number; /** tên, thuộc tính có vẻ là đường giao thông */ laDuong: boolean; /** bề rộng ghi sẵn ở thuộc tính */ rong: number | null; /** hình đường trong hệ của thửa */ hinh: DoiTuong }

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
      const hinh = f ? doiVanh(d, (v) => v.map((p) => f(p))) : d, h = dungHinh(veO(hinh));
      const cach = h ? khoangCachHinh(g, h) : Infinity;
      if (!(cach <= banKinh)) continue;
      const cot = Object.entries(d.thuocTinh), cr = cot.find(([c, v]) => COT_RONG.test(c) && (typeof v === "number" ? v : docSo(v) ?? 0) > 0)?.[1];
      ra.push({ id: d.id, ten: d.nhan || String(d.thuocTinh.ten ?? d.thuocTinh.TEN ?? "") || (d.loai === "duong" ? "Đường không tên" : "Vùng không tên"), lop: l.ten, loai: d.loai, cach, laDuong: DAU_HIEU.test(khongDau([l.ten, d.nhan, ...cot.map(([, v]) => v)].join(" ; "))), rong: cr === undefined ? null : typeof cr === "number" ? cr : docSo(cr), hinh });
    }
  }
  return ra.sort((a, b) => Number(b.laDuong) - Number(a.laDuong) || a.cach - b.cach);
}

/** Khoảng cách từ điểm tới đường hoặc vùng (trong vùng là 0). */
function cachDiem(p: ToaDo, d: DoiTuong): number {
  if (d.loai === "vung" && cacPhanVung(d).some((x) => trongVanhKin(p, x.toaDo) && !(x.lo ?? []).some((l) => trongVanhKin(p, l)))) return 0;
  let m = Infinity;
  for (const v of vanhCua(d)) for (let i = d.loai === "vung" ? 0 : 1; i < v.length; i++) {
    const a = v[(i + v.length - 1) % v.length]!, b = v[i]!, dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
    m = Math.min(m, Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy));
  }
  return m;
}
/**
 * Mặt tiền: dãy cạnh liền nhau dài nhất của vành thửa nằm dọc theo đường. Một cạnh được tính khi cả hai đầu và giữa cạnh cách đường không quá
 * `nguong`, và cạnh lệch hướng đường không quá 30° (loại cạnh bên đâm vào đường). Trả chỉ số đỉnh đầu, đỉnh cuối; null khi không rõ.
 */
export function timMatTien(vanh: ToaDo[], duong: DoiTuong, nguong: number): { moc: [number, number]; dai: number } | null {
  const n = vanh.length, c = vanh.map((p) => cachDiem(p, duong));
  const dai = vanh.map((p, i) => Math.hypot(vanh[(i + 1) % n]![0] - p[0], vanh[(i + 1) % n]![1] - p[1]));
  const duoc = vanh.map((p, i) => {
    const j = (i + 1) % n, q = vanh[j]!;
    return c[i]! <= nguong && c[j]! <= nguong && (dai[i]! < 0.05 || (Math.abs(c[i]! - c[j]!) <= dai[i]! / 2 && cachDiem([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], duong) <= nguong));
  });
  if (n < 3 || duoc.every(Boolean)) return null;
  let tot: { moc: [number, number]; dai: number } | null = null;
  for (let i = 0; i < n; i++) {
    if (!duoc[i] || duoc[(i + n - 1) % n]) continue;
    let j = i, s = 0;
    while (duoc[j]) (s += dai[j]!), (j = (j + 1) % n);
    if (s > (tot?.dai ?? 0.05)) tot = { moc: [i, j], dai: s };
  }
  return tot;
}

export interface KhaiDuong { ten: string; loai: "duong" | "vung"; cach: number; vai: VaiDuong; /** bề rộng nhỏ nhất từ đầu ngõ đến thửa (m) */ rong: number | null }
export interface GoiYViTri { viTri: 1 | 2 | 3 | 4 | 5; /** các đường tiếp giáp cho đúng vị trí này: thứ tự trong danh sách khai, ngưỡng tiếp giáp (m) */ giap: { i: number; nguong: number }[]; lyDo: string[]; soMat: Record<"duong" | "ngo" | "ngach" | "hem", number>; luuY: string[] }
const so = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
/** Vị trí theo bề rộng: từ hàng cao xuống thấp; không đạt hàng nào là vị trí 5. */
const HANG: Record<"ngo" | "ngach" | "hem", [number, 2 | 3 | 4][]> = { ngo: [[6.5, 2], [5.5, 3], [2.5, 4]], ngach: [[6.5, 3], [5.5, 4]], hem: [[6.5, 4]] };

/** `timDuong`: đường vẽ theo tim (cộng nửa bề rộng khi xét tiếp giáp) hay theo mép. `saiSo`: sai số bản vẽ khi xét tiếp giáp (m). */
export function goiYViTri(ds: KhaiDuong[], timDuong: boolean, saiSo: number): GoiYViTri {
  const khai = ds.filter((d) => d.vai);
  if (!khai.length) throw new Error("Chọn vai trò cho ít nhất một đường: trục đường chính, ngõ, ngách hoặc hẻm.");
  const soMat = { duong: 0, ngo: 0, ngach: 0, hem: 0 }, lyDo: string[] = [], xa: string[] = [], giap: { i: number; nguong: number; v: number }[] = [];
  let viTri: GoiYViTri["viTri"] = 5;
  for (const d of khai) {
    const vai = d.vai as Exclude<VaiDuong, "">, tim = timDuong && d.loai === "duong";
    if (!(d.rong && d.rong > 0) && (tim || vai !== "duong")) throw new Error(`Nhập bề rộng của ${TEN_VAI[vai].toLowerCase()} "${d.ten}".`);
    const tiep = d.cach <= saiSo + (tim ? d.rong! / 2 : 0);
    if (!tiep) { xa.push(`${TEN_VAI[vai]} "${d.ten}" cách ranh thửa ${so(Math.max(0, d.cach - (tim ? d.rong! / 2 : 0)))} m, không tiếp giáp`); continue; }
    soMat[vai]++;
    const v = vai === "duong" ? 1 : (HANG[vai].find(([r]) => d.rong! >= r)?.[1] ?? 5);
    lyDo.push(`Giáp ${TEN_VAI[vai].toLowerCase()} "${d.ten}"${vai === "duong" ? "" : `, rộng ${so(d.rong!)} m`}: vị trí ${v}`);
    giap.push({ i: ds.indexOf(d), nguong: saiSo + (tim ? d.rong! / 2 : 0), v });
    if (v < viTri) viTri = v as GoiYViTri["viTri"];
  }
  if (!lyDo.length) lyDo.push("Không giáp đường, ngõ, ngách, hẻm nào đã khai: thuộc các thửa đất còn lại, vị trí 5");
  const n = Object.values(soMat).reduce((s, x) => s + x, 0), luuY: string[] = [];
  if (n > 1) luuY.push("Có nhiều cách xác định thì lấy vị trí có giá cao nhất (khoản 2 Điều 4). Các đường thuộc tuyến khác nhau trong bảng giá thì so giá của từng tuyến.", `Thửa có ${n} mặt tiếp giáp, xem phần điều chỉnh giá (khoản 5 Điều 4).`);
  if (viTri > 1) luuY.push("Mặt đường là đường đất thì tính 70% giá cùng vị trí (khoản 4 Điều 4).");
  luuY.push("Bề rộng gồm lòng đường, vỉa hè, rãnh thoát nước, lấy mặt cắt nhỏ nhất từ đầu ngõ, ngách, hẻm đến thửa (điểm c khoản 1 Điều 4). Thửa trong khu đô thị, khu dân cư, khu tái định cư đã đầu tư theo quy hoạch chi tiết 1/500 là vị trí 1 (khoản 7 Điều 4).");
  return { viTri, giap: giap.filter((x) => x.v === viTri).map(({ i, nguong }) => ({ i, nguong })), lyDo: [...lyDo, ...xa], soMat, luuY };
}
