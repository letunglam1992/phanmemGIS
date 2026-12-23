/**
 * Bảng chỉ tiêu sử dụng đất: đối chiếu cơ cấu trong hồ sơ với diện tích đo trên bản vẽ.
 * Chỉ so số liệu; không đánh giá tỷ lệ có đúng quy chuẩn hay không. Diện tích tính bằng m² trên hệ phẳng của lớp.
 */
import { khongDau } from "../nhap/bang";
import { sangSo } from "../bang-thuoc-tinh";
import type { DoiTuong } from "../kieu";
import { chiLay, giaoHinh, hopHinh, truHinh, vungHopLe, type Hinh } from "./hinh-hoc";
import { vungCuaRanh } from "./hien-trang";
import { LoiXuLy } from "./xu-ly";
import { tron } from "./thu-hoi";

/* ---------------------------------------------------------------- bảng của hồ sơ */
export interface DongHoSo { id: string; ma: string; ten: string; /** m² */ dienTich: number | null; /** % ghi trong hồ sơ */ tyLe: number | null; /** false: dòng nhóm, không cộng */ tinh: boolean }
export type VaiCotCt = "ma" | "ten" | "dienTich" | "tyLe" | "";
export interface BangDan { cot: VaiCotCt[]; dong: string[][]; dauCot: string[] }
const chuan = (s: string) => khongDau(s).toLowerCase().replace(/[_\s]+/g, " ").trim();
/** Số trong bảng Việt Nam: "12.345" là mười hai nghìn ba trăm bốn lăm (dấu chấm phân nhóm), "12,5" là 12,5. */
export function soVn(s: string): number | null {
  const t = s.replace(/%|m2|m²|ha\b/gi, "").trim();
  if (!/^[+-]?0\./.test(t) && /^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, "").replace(",", "."));
  return sangSo(t);
}
export const laDongTong = (ten: string) => /^(tong( cong| so| dien tich.*)?|cong)\b/.test(chuan(ten));
/** Tách phần dán từ Excel, Word (các cột cách nhau bằng tab) và đoán vai từng cột. */
export function tachBangDan(chu: string): BangDan {
  const het = chu.replace(/\r/g, "").split("\n").map((d) => d.split("\t").map((x) => x.trim())).filter((d) => d.some(Boolean));
  const n = Math.max(0, ...het.map((d) => d.length)), dong = het.map((d) => [...d, ...Array<string>(n - d.length).fill("")]);
  // dòng tiêu đề: trước dòng đầu tiên có số ở cột thứ hai trở đi
  const dau = dong.findIndex((d) => d.slice(1).some((x) => soVn(x) !== null)), tieuDe = dau > 0 ? dong.slice(0, dau) : [], than = dau > 0 ? dong.slice(dau) : dong;
  const dauCot = Array.from({ length: n }, (_, i) => tieuDe.map((d) => d[i]!).filter(Boolean).join(" ")), cot = Array<VaiCotCt>(n).fill("");
  const tl = (i: number, f: (s: string) => boolean) => { const c = than.map((d) => d[i]!).filter(Boolean); return c.length ? c.filter(f).length / c.length : 0; };
  const dai = (i: number) => than.reduce((s, d) => s + d[i]!.length, 0), laStt = (i: number) => i === 0 && n > 2 && tl(0, (s) => /^([ivxlc]+|[a-z]|\d+(\.\d+)*)[.)]?$/i.test(s)) > 0.7;
  const so = cot.map((_, i) => i).filter((i) => !laStt(i) && tl(i, (s) => soVn(s) !== null) > 0.6), chuCot = cot.map((_, i) => i).filter((i) => !laStt(i) && !so.includes(i) && dai(i) > 0);
  const ten = [...chuCot].sort((a, b) => dai(b) - dai(a))[0];
  if (ten !== undefined) cot[ten] = "ten";
  const ma = chuCot.find((i) => i !== ten && (/ky hieu|ma|loai dat/.test(chuan(dauCot[i]!)) || tl(i, (s) => s.length <= 8) > 0.8));
  if (ma !== undefined) cot[ma] = "ma";
  const laTyLe = (i: number) => /ty le|ti le|co cau|%/.test(chuan(dauCot[i]!)) || tl(i, (s) => s.includes("%")) > 0.5;
  const dt = so.find((i) => /dien tich/.test(chuan(dauCot[i]!)) && !laTyLe(i)) ?? so.find((i) => !laTyLe(i));
  if (dt !== undefined) cot[dt] = "dienTich";
  const ty = so.find((i) => i !== dt && laTyLe(i)) ?? so.find((i) => i !== dt && than.every((d) => { const v = soVn(d[i]!); return v === null || (v >= 0 && v <= 100); }));
  if (ty !== undefined) cot[ty] = "tyLe";
  return { cot, dong: than, dauCot };
}
let dem = 0;
export function dongTuBang(b: BangDan, donVi: "m2" | "ha"): { dong: DongHoSo[]; tong: number | null } {
  const i = (v: VaiCotCt) => b.cot.indexOf(v), lay = (d: string[], v: VaiCotCt) => (i(v) >= 0 ? d[i(v)]! : ""), k = donVi === "ha" ? 1e4 : 1;
  let tong: number | null = null;
  const dong: DongHoSo[] = [];
  for (const d of b.dong) {
    const ten = lay(d, "ten"), v = soVn(lay(d, "dienTich")), dienTich = v === null ? null : Number((v * k).toFixed(4));
    if (laDongTong(ten) || (!ten && d.some((x) => laDongTong(x)))) { tong = dienTich ?? tong; continue; }
    if (!ten && !lay(d, "ma")) continue;
    dong.push({ id: `hs${++dem}`, ma: lay(d, "ma"), ten, dienTich, tyLe: soVn(lay(d, "tyLe")), tinh: dienTich !== null });
  }
  return { dong: boDongNhom(dong, tong), tong };
}
/** Dòng nhóm (diện tích bằng tổng vài dòng ngay sau) bị cộng hai lần: chỉ tự bỏ khi bỏ xong thì cộng khớp dòng tổng. */
function boDongNhom(ds: DongHoSo[], tong: number | null): DongHoSo[] {
  const cong = (l: DongHoSo[]) => l.reduce((s, d) => s + (d.tinh ? d.dienTich! : 0), 0), khop = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * 1e-6);
  if (tong === null || khop(cong(ds), tong)) return ds;
  const nhom = new Set<number>();
  ds.forEach((d, i) => {
    if (!d.dienTich) return;
    for (let j = i + 1, s = 0; j < ds.length; j++) {
      s += nhom.has(j) ? 0 : (ds[j]!.dienTich ?? 0);
      if (j > i + 1 && khop(s, d.dienTich)) { nhom.add(i); break; }
      if (s > d.dienTich * 1.000001) break;
    }
  });
  const moi = ds.map((d, i) => (nhom.has(i) ? { ...d, tinh: false } : d));
  return khop(cong(moi), tong) ? moi : ds;
}

/* ---------------------------------------------------------------- bản vẽ */
export interface LoaiBanVe { loai: string; soVung: number; /** m², phần chồng trong cùng loại tính một lần, đã cắt theo ranh */ dienTich: number }
export interface KetQuaBanVe { loai: LoaiBanVe[]; dtRanh: number | null; /** trong ranh chưa có loại đất nào */ trong: number; /** vùng loại đất nằm ngoài ranh */ ngoai: number; /** hai loại đất khác nhau đè lên nhau */ chong: number; ghiChu: string[] }
const dt = (g: Hinh | null) => (!g || g.isEmpty() ? 0 : g.getArea());
export function doChiTieu(vao: { loai: string; d: DoiTuong }[], ranh: DoiTuong[] | null, le: number): KetQuaBanVe {
  const ghiChu: string[] = [];
  let R: Hinh | null = null;
  if (ranh) {
    const r = vungCuaRanh(ranh);
    if (!r.g || r.g.isEmpty()) throw new LoiXuLy("Lớp ranh dự án không có vùng nào.");
    if (r.sua) ghiChu.push(`Ranh dự án: ${r.sua} vùng tự cắt đã được dựng lại trước khi tính, cần kiểm tra lại.`);
    R = r.g;
  }
  let sua = 0, bo = 0, khac = 0, ngoai = 0;
  const m = new Map<string, { ten: string; so: number; g: Hinh[]; tho: number }>();
  for (const { loai, d } of vao) {
    if (d.loai !== "vung") { if (d.loai === "duong") khac++; continue; }
    const v = vungHopLe(d);
    if (!v.g || v.g.isEmpty()) { bo++; continue; }
    if (v.daSua) sua++;
    const g = R ? chiLay(giaoHinh(v.g, R), "Polygon") : v.g, a = dt(g);
    if (R) ngoai += Math.max(0, dt(v.g) - a);
    if (a <= 1e-6) continue;
    const ten = loai.replace(/\s+/g, " ").trim(), k = ten.normalize("NFC").toLocaleLowerCase("vi"), n = m.get(k) ?? { ten, so: 0, g: [], tho: 0 };
    n.so++, n.g.push(g), (n.tho += a);
    m.set(k, n);
  }
  if (!m.size) throw new LoiXuLy(R ? "Không có vùng loại đất nào nằm trong ranh. Kiểm tra lại hệ tọa độ của hai lớp." : "Lớp không có vùng nào. Nếu bản vẽ là đường khép kín, dùng Xử lý lớp > Đường khép kín thành vùng.");
  const hop = [...m.values()].map((n) => ({ ...n, hop: chiLay(hopHinh(n.g), "Polygon") })), tongLoai = hop.reduce((s, n) => s + dt(n.hop), 0);
  const tat = chiLay(hopHinh(hop.map((n) => n.hop)), "Polygon"), trung = hop.reduce((s, n) => s + n.tho, 0) - tongLoai;
  if (sua) ghiChu.push(`${sua} vùng tự cắt đã được dựng lại trước khi tính, cần kiểm tra lại.`);
  if (bo) ghiChu.push(`${bo} vùng hỏng hình, không tính được.`);
  if (khac) ghiChu.push(`${khac} đường không khép kín đã bỏ qua.`);
  if (trung > 0.05) ghiChu.push(`Các vùng cùng loại chồng nhau ${trung.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} m², chỉ tính một lần.`);
  const c = new Intl.Collator("vi", { numeric: true });
  return {
    loai: hop.map((n) => ({ loai: n.ten, soVung: n.so, dienTich: tron(dt(n.hop), le) })).sort((a, b) => (a.loai === "" ? 1 : b.loai === "" ? -1 : c.compare(a.loai, b.loai))),
    dtRanh: R ? tron(dt(R), le) : null, trong: R ? tron(Math.max(0, dt(chiLay(truHinh(R, tat), "Polygon"))), le) : 0, ngoai: tron(ngoai, le), chong: tron(Math.max(0, tongLoai - dt(tat)), le), ghiChu,
  };
}

/* ---------------------------------------------------------------- ghép và so */
/** Gợi ý dòng hồ sơ cho từng loại trên bản vẽ: trùng ký hiệu, rồi trùng tên, rồi ký hiệu kèm số lô (ODT-01, "ODT 2"). Không chắc thì để trống. */
export function goiYGhep(loai: string[], hs: DongHoSo[]): Record<string, string> {
  const kq: Record<string, string> = {}, ds = hs.filter((d) => d.tinh);
  const duyNhat = (l: DongHoSo[]) => (l.length === 1 ? l[0]!.id : "");
  for (const l of loai) {
    const k = chuan(l);
    if (!k) { kq[l] = ""; continue; }
    kq[l] = duyNhat(ds.filter((d) => chuan(d.ma) === k)) || duyNhat(ds.filter((d) => chuan(d.ten) === k)) || duyNhat(ds.filter((d) => d.ma && new RegExp(`^${chuan(d.ma).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[-. ]?\\d+[a-z]?$`).test(k)));
  }
  return kq;
}
/** Cột loại đất hợp nhất với bảng của hồ sơ: cột có nhiều đối tượng nhất ghép được. "" khi không cột nào ghép được. */
export function goiYCotTheoBang(dt: DoiTuong[], cot: string[], hs: DongHoSo[]): string {
  let tot = "", nhieu = 0;
  for (const c of cot) {
    const g = dt.slice(0, 5000).map((d) => String(c === "@nhan" ? (d.nhan ?? "") : (d.thuocTinh[c] ?? ""))), gh = goiYGhep([...new Set(g)], hs), n = g.filter((x) => gh[x]).length;
    if (n > nhieu) (tot = c), (nhieu = n);
  }
  return tot;
}
export interface DongDoiChieu { id: string; ma: string; ten: string; hoSo: number | null; tyLeGhi: number | null; tyLeHoSo: number | null; banVe: number; tyLeBanVe: number; lech: number | null; lechPt: number | null; xem: boolean; ghiChu: string }
export interface KetQuaDoiChieu { dong: DongDoiChieu[]; tongHoSo: number; tongBanVe: number; chuaGhep: LoaiBanVe[]; ghiChu: string[] }
/** `nguong`: % lệch cần xem lại do người dùng đặt; null: không đánh dấu. */
export function doiChieu(hs: DongHoSo[], tongGhi: number | null, bv: KetQuaBanVe, ghep: Record<string, string>, nguong: number | null, le: number): KetQuaDoiChieu {
  const tinh = hs.filter((d) => d.tinh), so = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: le }), ghiChu: string[] = [];
  const tongHoSo = tron(tinh.reduce((s, d) => s + (d.dienTich ?? 0), 0), le), tongBanVe = tron(bv.loai.reduce((s, l) => s + l.dienTich, 0), le);
  const pt = (a: number, b: number) => (b ? (a / b) * 100 : 0);
  const dong = tinh.map((d): DongDoiChieu => {
    const banVe = tron(bv.loai.filter((l) => ghep[l.loai] === d.id).reduce((s, l) => s + l.dienTich, 0), le), lech = d.dienTich === null ? null : tron(banVe - d.dienTich, le), lechPt = d.dienTich ? (lech! / d.dienTich) * 100 : null;
    const tyLeHoSo = d.dienTich === null ? null : pt(d.dienTich, tongHoSo);
    const gc = [banVe === 0 && d.dienTich ? "Bản vẽ không có" : "", d.tyLe !== null && tyLeHoSo !== null && Math.abs(d.tyLe - tyLeHoSo) > 0.05 ? `Hồ sơ ghi tỷ lệ ${d.tyLe.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%, tính lại ${tyLeHoSo.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%` : ""].filter(Boolean).join(". ");
    return { id: d.id, ma: d.ma, ten: d.ten, hoSo: d.dienTich, tyLeGhi: d.tyLe, tyLeHoSo, banVe, tyLeBanVe: pt(banVe, tongBanVe), lech, lechPt, xem: nguong !== null && (lechPt === null ? banVe > 0 : Math.abs(lechPt) > nguong), ghiChu: gc };
  });
  const chuaGhep = bv.loai.filter((l) => !tinh.some((d) => d.id === ghep[l.loai]));
  if (tongGhi !== null && Math.abs(tongGhi - tongHoSo) > 0.5 * 10 ** -Math.min(le, 1)) ghiChu.push(`Dòng tổng của hồ sơ ghi ${so(tongGhi)} m², cộng các dòng được ${so(tongHoSo)} m² (lệch ${so(tongHoSo - tongGhi)} m²). Có thể còn dòng nhóm chưa bỏ tích, hoặc hồ sơ cộng sai.`);
  if (chuaGhep.length) ghiChu.push(`${chuaGhep.length} loại trên bản vẽ chưa ghép với dòng nào của hồ sơ, tổng ${so(chuaGhep.reduce((s, l) => s + l.dienTich, 0))} m².`);
  if (bv.dtRanh !== null && bv.trong > 0.5) ghiChu.push(`Trong ranh dự án còn ${so(bv.trong)} m² chưa có loại đất trên bản vẽ.`);
  if (bv.ngoai > 0.5) ghiChu.push(`${so(bv.ngoai)} m² vùng loại đất nằm ngoài ranh dự án, không tính vào bảng.`);
  if (bv.chong > 0.5) ghiChu.push(`Các loại đất khác nhau chồng lên nhau ${so(bv.chong)} m²: phần này đang tính ở cả hai loại.`);
  return { dong, tongHoSo, tongBanVe, chuaGhep, ghiChu: [...ghiChu, ...bv.ghiChu] };
}
