/**
 * Dự án làm việc: lưu/mở tệp dự án (.bvtd — JSON, mã UTF-8, nén gzip), lịch sử hoàn tác/làm lại, nhật ký thao tác.
 * Tệp dự án chứa toàn bộ dữ liệu đã nhập (tọa độ gốc, thuộc tính, hệ tọa độ, kiểu hiển thị) — mở lại không cần tệp gốc.
 * Kiểm tra toàn vẹn khi mở: mã băm SHA-256 phần dữ liệu ghi trong tệp; lệch → báo tệp hỏng.
 */
import { gzipSync, gunzipSync, strToU8, strFromU8 } from "fflate";
import { moiToaDo, vanhCua, type DoiTuong, type DuAn, type LopDuLieu } from "./kieu";

export const DUOI_DU_AN = "bvtd";
const CHU_KY = "BVTD1";
/**
 * Dự án lớn (từ NGUONG_KHOI đỉnh): định dạng BVTD2, dữ liệu chia khối nhỏ để không vượt độ dài tối đa của một chuỗi (~512 MB).
 *   "BVTD2\n" | khối đầu (dự án, các lớp không kèm đối tượng, số khối) | khối dữ liệu { l: thứ tự lớp, dt: đối tượng[] }…
 *   Mỗi khối: u32 LE độ dài phần nén | 32 byte SHA-256 của phần chưa nén | JSON nén gzip.
 * Dự án nhỏ vẫn ghi BVTD1 để bản phần mềm cũ mở được.
 */
const CHU_KY_2 = "BVTD2";
export const NGUONG_KHOI = 1_000_000;
const DINH_MOI_KHOI = 200_000;

export function duAnMoi(ten = "Dự án mới"): DuAn {
  const t = new Date().toISOString();
  return { phienBan: 1, ten, heLamViec: null, lop: [], taoLuc: t, suaLuc: t };
}

/** Dự án có dữ liệu của người dùng: lớp bản đồ hoặc danh sách tính tiền đất. */
export const coNoiDung = (da: DuAn) => da.lop.length > 0 || !!da.tienDat?.thua.length;

/** Nhường luồng giao diện giữa các khối. */
const nghi = () => new Promise<void>((ok) => setTimeout(ok, 0));

async function bam32(u8: Uint8Array): Promise<Uint8Array> {
  const g = globalThis.crypto?.subtle;
  return g ? new Uint8Array(await g.digest("SHA-256", u8 as Uint8Array<ArrayBuffer>)) : new Uint8Array(32);
}

async function sha256(u8: Uint8Array): Promise<string> {
  const g = globalThis.crypto?.subtle;
  if (!g) return "";
  const h = await g.digest("SHA-256", u8 as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const soDinh = (d: DoiTuong) => vanhCua(d).reduce((s, v) => s + v.length, 0);

async function ghiKhoi(da: DuAn): Promise<Uint8Array> {
  const manh: Uint8Array[] = [strToU8(`${CHU_KY_2}\n`)];
  const them = async (o: unknown) => {
    const tho = strToU8(JSON.stringify(o)), nen = gzipSync(tho, { level: 6 });
    manh.push(new Uint8Array(new Uint32Array([nen.length]).buffer), await bam32(tho), nen);
    await nghi();
  };
  const khoi: { l: number; tu: number; den: number }[] = [];
  da.lop.forEach((lop, l) => {
    let tu = 0, n = 0;
    lop.doiTuong.forEach((d, i) => {
      n += soDinh(d) + 5;
      if (n >= DINH_MOI_KHOI || i === lop.doiTuong.length - 1) khoi.push({ l, tu, den: i + 1 }), (tu = i + 1), (n = 0);
    });
  });
  await them({ ...da, suaLuc: new Date().toISOString(), lop: da.lop.map((l) => ({ ...l, doiTuong: [] })), soKhoi: khoi.length, soDoiTuong: da.lop.map((l) => l.doiTuong.length) });
  for (const k of khoi) await them({ l: k.l, dt: da.lop[k.l]!.doiTuong.slice(k.tu, k.den) });
  const kq = new Uint8Array(manh.reduce((s, m) => s + m.length, 0));
  let p = 0;
  for (const m of manh) kq.set(m, p), (p += m.length);
  return kq;
}

async function docKhoi(u8: Uint8Array): Promise<DuAn> {
  const hong = (s: string) => new LoiDuAn(`Tệp dự án bị hỏng (${s})`);
  let p = CHU_KY_2.length + 1;
  const tiep = async <T,>(): Promise<T> => {
    if (p + 36 > u8.length) throw hong("thiếu dữ liệu ở cuối tệp");
    const dai = new DataView(u8.buffer, u8.byteOffset + p, 4).getUint32(0, true), bam = u8.subarray(p + 4, p + 36);
    p += 36;
    if (p + dai > u8.length) throw hong("thiếu dữ liệu ở cuối tệp");
    let tho: Uint8Array;
    try {
      tho = gunzipSync(u8.subarray(p, p + dai));
    } catch {
      throw hong("không giải nén được");
    }
    p += dai;
    const that = await bam32(tho);
    if (that.some(Boolean) && bam.some(Boolean) && that.some((b, i) => b !== bam[i])) throw hong("mã kiểm tra toàn vẹn không khớp");
    await nghi();
    return JSON.parse(strFromU8(tho)) as T;
  };
  const { soKhoi, soDoiTuong, ...da } = await tiep<DuAn & { soKhoi: number; soDoiTuong: number[] }>();
  if (da.phienBan !== 1 || !Array.isArray(da.lop)) throw new LoiDuAn("Phiên bản tệp dự án không được hỗ trợ");
  for (let i = 0; i < soKhoi; i++) {
    const { l, dt } = await tiep<{ l: number; dt: DoiTuong[] }>();
    for (const d of dt) da.lop[l]!.doiTuong.push(d);
  }
  if (da.lop.some((l, i) => l.doiTuong.length !== soDoiTuong[i])) throw hong("số đối tượng không khớp");
  return da;
}

/** `nguong`: số đỉnh từ đó ghi theo khối (chỉ đổi khi kiểm thử). */
export async function ghiDuAn(da: DuAn, nguong = NGUONG_KHOI): Promise<Uint8Array> {
  let dinh = 0;
  for (const l of da.lop) for (const d of l.doiTuong) dinh += soDinh(d) + 5;
  if (dinh >= nguong) return ghiKhoi(da);
  const duLieu = strToU8(JSON.stringify({ ...da, suaLuc: new Date().toISOString() }));
  const bam = await sha256(duLieu);
  const dau = strToU8(`${CHU_KY}\n${bam}\n`);
  const nen = gzipSync(duLieu, { level: 6 });
  const kq = new Uint8Array(dau.length + nen.length);
  kq.set(dau);
  kq.set(nen, dau.length);
  return kq;
}

export class LoiDuAn extends Error {}

export async function docDuAn(u8: Uint8Array): Promise<DuAn> {
  const dau = strFromU8(u8.subarray(0, 80), true);
  if (dau.startsWith(`${CHU_KY_2}\n`)) return docKhoi(u8);
  if (!dau.startsWith(`${CHU_KY}\n`)) throw new LoiDuAn("Không phải tệp dự án GIS Sơn La (.bvtd)");
  const dong = dau.split("\n");
  const bam = dong[1] ?? "";
  const viTri = CHU_KY.length + 1 + bam.length + 1;
  let duLieu: Uint8Array;
  try {
    duLieu = gunzipSync(u8.subarray(viTri));
  } catch {
    throw new LoiDuAn("Tệp dự án bị hỏng (không giải nén được)");
  }
  const bamThat = await sha256(duLieu);
  if (bam && bamThat && bam !== bamThat) throw new LoiDuAn("Tệp dự án bị hỏng: mã kiểm tra toàn vẹn không khớp");
  const da = JSON.parse(strFromU8(duLieu)) as DuAn;
  if (da.phienBan !== 1 || !Array.isArray(da.lop)) throw new LoiDuAn("Phiên bản tệp dự án không được hỗ trợ");
  return da;
}

/** Lịch sử hoàn tác: lưu ảnh chụp trạng thái (dữ liệu bất biến — các bước chia sẻ lớp không đổi). */
export class LichSu<T> {
  private truoc: { tt: T; moTa: string }[] = [];
  private sau: { tt: T; moTa: string }[] = [];
  /** việc liên tục đang gộp (gõ chữ, kéo thanh trượt) */
  private gop: { khoa: string; luc: number } | null = null;
  constructor(private toiDa = 60) {}
  /**
   * `khoaGop`: việc xảy ra liên tục (gõ tên, kéo thanh trượt, chọn màu); các lần cùng khóa cách nhau dưới 1,5 giây là một bước.
   * Trả false khi đã gộp vào bước trước.
   */
  ghi(cu: T, moTa: string, khoaGop?: string, luc = Date.now()): boolean {
    const noi = khoaGop !== undefined && this.gop?.khoa === khoaGop && luc - this.gop.luc < 1500 && this.truoc.length > 0;
    this.gop = khoaGop === undefined ? null : { khoa: khoaGop, luc };
    this.sau = [];
    if (noi) return false;
    this.truoc.push({ tt: cu, moTa });
    if (this.truoc.length > this.toiDa) this.truoc.shift();
    return true;
  }
  hoanTac(hienTai: T): { tt: T; moTa: string } | null {
    this.gop = null;
    const b = this.truoc.pop();
    if (!b) return null;
    this.sau.push({ tt: hienTai, moTa: b.moTa });
    return b;
  }
  lamLai(hienTai: T): { tt: T; moTa: string } | null {
    this.gop = null;
    const b = this.sau.pop();
    if (!b) return null;
    this.truoc.push({ tt: hienTai, moTa: b.moTa });
    return b;
  }
  get coHoanTac() {
    return this.truoc.length > 0;
  }
  get coLamLai() {
    return this.sau.length > 0;
  }
  get buocHoanTac() {
    return this.truoc[this.truoc.length - 1]?.moTa;
  }
  get buocLamLai() {
    return this.sau[this.sau.length - 1]?.moTa;
  }
}

export interface DongNhatKy {
  thoiGian: string;
  muc: "thong-tin" | "canh-bao" | "loi";
  noiDung: string;
}

export const dongNhatKy = (muc: DongNhatKy["muc"], noiDung: string): DongNhatKy => ({ thoiGian: new Date().toISOString(), muc, noiDung });

/** Kiểm tra toàn vẹn lớp sau chuyển đổi/xuất: số đối tượng, số đỉnh, số thuộc tính giữ nguyên. */
export function soSanhToanVen(goc: LopDuLieu, moi: { doiTuong: LopDuLieu["doiTuong"] }): string[] {
  const loi: string[] = [];
  if (goc.doiTuong.length !== moi.doiTuong.length) loi.push(`Số đối tượng thay đổi: ${goc.doiTuong.length} → ${moi.doiTuong.length}`);
  goc.doiTuong.forEach((d, i) => {
    const m = moi.doiTuong[i];
    if (!m) return;
    const [soD, soM] = [[...moiToaDo(d)].length, [...moiToaDo(m)].length];
    if (soD !== soM) loi.push(`Đối tượng ${d.nhan ?? i + 1}: số đỉnh ${soD} → ${soM}`);
    if (Object.keys(d.thuocTinh).length !== Object.keys(m.thuocTinh).length) loi.push(`Đối tượng ${d.nhan ?? i + 1}: số thuộc tính thay đổi`);
    if ([...moiToaDo(m)].some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y))) loi.push(`Đối tượng ${d.nhan ?? i + 1}: tọa độ không hợp lệ sau chuyển đổi`);
  });
  return loi;
}
