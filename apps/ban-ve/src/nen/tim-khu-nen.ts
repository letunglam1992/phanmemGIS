/** Đọc dữ liệu cho việc tìm khu đất (luồng nền): lô của gói bản đồ, lớp của dự án quanh một xã. */
import { hamDoi, laHeDiaLy, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { cacPhanVung, doiToaDo, khungBao, moiToaDo, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { chuDeCua, diemCuaLo, laDuong, locLo, lopCuaGoi } from "../loi/rung/goi-du-lieu";
import { doDoc, gomKhu, khoangCachO, phuVung, taoLuoi, toDuong, toVung, type DoCaoLuoi, type KhuGoiY, type Luoi } from "../loi/phan-tich/tim-khu";
import { nhomLo, type KhoGoi, type RanhXa } from "./hien-trang-nen";

export type NguonKhu = { loai: "goi"; chuDe: string; ma: string } | { loai: "lop"; lop: LopDuLieu; truong: string };
export interface LoaiCo { khoa: string; nhan: string; mau: string; so: number }
/** trong: khu phải nằm trong các loại đã chọn; tranh: không được chạm; gan: cách không quá `cach` m */
export interface DieuKienKhu { nguon: NguonKhu; kieu: "trong" | "tranh" | "gan"; khoa: string[]; cach?: number }
export interface TieuChiKhu { dtToiThieu: number; rongToiThieu: number; docToiDa: number | null; dieuKien: DieuKienKhu[]; toiDa: number }
export interface KetQuaTimKhu { khu: KhuGoiY[]; tongSo: number; tongDt: number; oLuoi: number; /** m² còn lại sau từng điều kiện */ conLai: { ten: string; dt: number }[]; ghiChu: string[] }

const khungXa = (xa: RanhXa, he: HeToaDo, noi: number) => { const f = hamDoi(WGS84, he), k = khungBao(xa.vung.flatMap((v) => v[0]!.map(f)))!; return [k[0] - noi, k[1] - noi, k[2] + noi, k[3] + noi] as const; };
const cham = (a: readonly number[], b: readonly number[]) => a[0]! <= b[2]! && a[2]! >= b[0]! && a[1]! <= b[3]! && a[3]! >= b[1]!;
interface Lo { khoa: string; nhan: string; mau: string; vung: ToaDo[][][]; duong: ToaDo[][]; diem: boolean }

/** Các lô của một nguồn chạm khung `k` (hệ `he`). */
async function docNguon(n: NguonKhu, k: readonly number[], he: HeToaDo, kho: KhoGoi): Promise<{ ten: string; lo: Lo[] }> {
  const lo: Lo[] = [];
  if (n.loai === "lop") {
    const { lop, truong } = n;
    if (!lop.he) throw new Error(`Lớp "${lop.ten}" chưa khai báo hệ tọa độ.`);
    const f = hamDoi(lop.he, he), mt = lop.kieu.mauTheo?.truong === truong ? lop.kieu.mauTheo : null;
    for (const d0 of lop.doiTuong) {
      if (d0.loai === "chu") continue;
      const d = doiToaDo(d0, f), b = khungBao([...moiToaDo(d)]);
      if (!b || !cham(b, k)) continue;
      const gt = truong ? String(d.thuocTinh[truong] ?? "") : "";
      lo.push({ khoa: gt, nhan: truong ? (mt?.nhan?.[gt] ?? (gt || "Không ghi")) : lop.ten, mau: mt?.bang[gt] ?? lop.kieu.mau, vung: d.loai === "vung" ? cacPhanVung(d).map((p) => [p.toaDo, ...(p.lo ?? [])]) : [], duong: d.loai === "duong" ? [d.toaDo] : [], diem: d.loai === "diem" });
    }
    return { ten: lop.ten, lo };
  }
  const g = (await kho.cacGoi()).find((x) => chuDeCua(x) === n.chuDe), l = g && lopCuaGoi(g).find((x) => x.ma === n.ma);
  if (!g || !l) throw new Error(`Gói dữ liệu "${n.chuDe}" không còn trong máy, nạp lại gói.`);
  const v = hamDoi(he, g.he), f = hamDoi(g.he, he), goc: ToaDo[] = [];
  for (let i = 0; i <= 10; i++) { const x = k[0]! + ((k[2]! - k[0]!) * i) / 10, y = k[1]! + ((k[3]! - k[1]!) * i) / 10; goc.push(v([x, k[1]!]), v([x, k[3]!]), v([k[0]!, y]), v([k[2]!, y])); }
  const q = khungBao(goc)!, n0 = laHeDiaLy(g.he) ? 0.0005 : 50, kg = [q[0] - n0, q[1] - n0, q[2] + n0, q[3] + n0], thay = new Set<string>();
  for (const x of g.xa) {
    if (!cham(x.khung, kg)) continue;
    for (const o of locLo(await kho.xa(n.chuDe, x.ma), l)) {
      const ma = String(o.thuocTinh.nguon_stt ?? "");
      if (ma && thay.has(ma)) continue;
      const b = khungBao(o.phan.flatMap((p) => p[0] ?? []));
      if (!b || !cham(b, kg)) continue;
      if (ma) thay.add(ma);
      const d = laDuong(o), p = !d && !!diemCuaLo(o), h = o.phan.map((a) => a.map((r) => r.map(f)));
      lo.push({ ...nhomLo(l, o.thuocTinh), vung: d || p ? [] : h, duong: d ? h.flat() : [], diem: p });
    }
  }
  return { ten: l.ten, lo };
}

/** Các loại có trong xã của một bản đồ, để người dùng chọn. */
export async function loaiQuanhXa(n: NguonKhu, xa: RanhXa, he: HeToaDo, kho: KhoGoi): Promise<LoaiCo[]> {
  const m = new Map<string, LoaiCo>();
  for (const l of (await docNguon(n, khungXa(xa, he, 0), he, kho)).lo) { const c = m.get(l.khoa); if (c) c.so++; else m.set(l.khoa, { khoa: l.khoa, nhan: l.nhan, mau: l.mau, so: 1 }); }
  return [...m.values()].sort((a, b) => b.so - a.so);
}

/** Độ dốc nội suy về tâm từng ô của lưới tìm. */
function docTheoO(l: Luoi, d: DoCaoLuoi): Float32Array {
  const s = doDoc(d), ra = new Float32Array(l.nx * l.ny);
  for (let r = 0; r < l.ny; r++) for (let c = 0; c < l.nx; c++) {
    const x = Math.min(d.nx - 1.001, Math.max(0, (l.x0 + (c + 0.5) * l.o - d.x0) / d.o)), y = Math.min(d.ny - 1.001, Math.max(0, (l.y0 + (r + 0.5) * l.o - d.y0) / d.o)), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, k = j * d.nx + i;
    ra[r * l.nx + c] = (s[k]! * (1 - a) + s[k + 1]! * a) * (1 - b) + (s[k + d.nx]! * (1 - a) + s[k + d.nx + 1]! * a) * b;
  }
  return ra;
}

export async function timKhu(xa: RanhXa, he: HeToaDo, tc: TieuChiKhu, cao: DoCaoLuoi | null, kho: KhoGoi): Promise<KetQuaTimKhu> {
  if (laHeDiaLy(he)) throw new Error("Cần hệ phẳng (mét) để tính diện tích: chọn Hệ làm việc là VN-2000 hoặc UTM.");
  if (tc.docToiDa !== null && !cao) throw new Error("Thiếu dữ liệu độ cao để xét độ dốc.");
  const l = taoLuoi(khungXa(xa, he, 0), tc.dtToiThieu), n = l.nx * l.ny, dat = new Uint8Array(n), f = hamDoi(WGS84, he), ghiChu: string[] = [], conLai: KetQuaTimKhu["conLai"] = [];
  const dem = (ten: string) => { let s = 0; for (let i = 0; i < n; i++) s += dat[i]!; conLai.push({ ten, dt: s * l.o * l.o }); };
  for (const v of xa.vung) toVung(l, v.map((r) => r.map(f)), dat);
  dem(xa.ten);
  for (const k of tc.dieuKien) {
    const chon = new Set(k.khoa), noi = k.kieu === "gan" ? k.cach! : 0, r = await docNguon(k.nguon, khungXa(xa, he, noi), he, kho), lo = r.lo.filter((x) => chon.has(x.khoa)), diem = lo.filter((x) => x.diem).length;
    if (diem) ghiChu.push(`${r.ten}: ${diem} đối tượng chỉ có điểm, không có ranh nên không xét được.`);
    const loai = [...new Set(lo.map((x) => x.nhan))], ten = `${{ trong: "Nằm trong", tranh: "Tránh", gan: `Cách không quá ${k.cach} m tới` }[k.kieu]} ${r.ten}${loai.length ? `: ${loai.slice(0, 4).join(", ")}${loai.length > 4 ? ` và ${loai.length - 4} loại khác` : ""}` : ""}`;
    if (k.kieu === "gan") {
      // lưới rộng thêm `cach` về mỗi phía để thấy cả đường nằm ngoài xã
      const b = Math.ceil(noi / l.o) + 1, L: Luoi = { x0: l.x0 - b * l.o, y0: l.y0 - b * l.o, o: l.o, nx: l.nx + 2 * b, ny: l.ny + 2 * b };
      if (L.nx * L.ny > 4 * 6_000_000) throw new Error("Khoảng cách quá lớn so với xã, giảm bớt rồi tính lại.");
      const m = new Uint8Array(L.nx * L.ny);
      for (const x of lo) { x.duong.forEach((d) => toDuong(L, d, m)); for (const v of x.vung) toVung(L, v, m), v.forEach((d) => toDuong(L, d, m, true)); }
      const kc = khoangCachO(m, L.nx, L.ny), gh = (noi / l.o) ** 2;
      for (let y = 0; y < l.ny; y++) for (let c = 0; c < l.nx; c++) if (kc[(y + b) * L.nx + c + b]! > gh) dat[y * l.nx + c] = 0;
    } else {
      const m = k.kieu === "trong" ? phuVung(l, lo.flatMap((x) => x.vung)) : new Uint8Array(n);
      if (k.kieu === "tranh") for (const x of lo) {
        for (const v of x.vung) toVung(l, v, m), v.forEach((d) => toDuong(l, d, m, true));
        x.duong.forEach((d) => toDuong(l, d, m));
      }
      for (let i = 0; i < n; i++) if (dat[i] && (k.kieu === "trong" ? !m[i] : m[i])) dat[i] = 0;
      if (k.kieu === "tranh") ghiChu.push(`${r.ten}: chỗ bản đồ này không có dữ liệu được coi là không vướng.`);
    }
    dem(ten);
  }
  const doc = cao ? docTheoO(l, cao) : null;
  if (tc.docToiDa !== null) {
    for (let i = 0; i < n; i++) if (dat[i] && doc![i]! > tc.docToiDa) dat[i] = 0;
    dem(`Độ dốc không quá ${tc.docToiDa}°`);
  }
  const r = gomKhu(l, dat, tc, doc);
  conLai.push({ ten: `Liền khu từ ${tc.dtToiThieu.toLocaleString("vi-VN")} m²${tc.rongToiThieu > 0 ? `, rộng từ ${tc.rongToiThieu.toLocaleString("vi-VN")} m` : ""}`, dt: r.tongDt });
  return { ...r, oLuoi: l.o, conLai, ghiChu };
}
