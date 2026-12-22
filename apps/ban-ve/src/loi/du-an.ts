/**
 * Dự án làm việc: lưu/mở tệp dự án (.bvtd — JSON, mã UTF-8, nén gzip), lịch sử hoàn tác/làm lại, nhật ký thao tác.
 * Tệp dự án chứa toàn bộ dữ liệu đã nhập (tọa độ gốc, thuộc tính, hệ tọa độ, kiểu hiển thị) — mở lại không cần tệp gốc.
 * Kiểm tra toàn vẹn khi mở: mã băm SHA-256 phần dữ liệu ghi trong tệp; lệch → báo tệp hỏng.
 */
import { gzipSync, gunzipSync, strToU8, strFromU8 } from "fflate";
import { moiToaDo, type DuAn, type LopDuLieu } from "./kieu";

export const DUOI_DU_AN = "bvtd";
const CHU_KY = "BVTD1";

export function duAnMoi(ten = "Dự án mới"): DuAn {
  const t = new Date().toISOString();
  return { phienBan: 1, ten, heLamViec: null, lop: [], taoLuc: t, suaLuc: t };
}

async function sha256(u8: Uint8Array): Promise<string> {
  const g = globalThis.crypto?.subtle;
  if (!g) return "";
  const h = await g.digest("SHA-256", u8 as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function ghiDuAn(da: DuAn): Promise<Uint8Array> {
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
  const dau = strFromU8(u8.subarray(0, 80));
  if (!dau.startsWith(`${CHU_KY}\n`)) throw new LoiDuAn("Không phải tệp dự án Bản vẽ – Tọa độ (.bvtd)");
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
  constructor(private toiDa = 60) {}
  ghi(cu: T, moTa: string) {
    this.truoc.push({ tt: cu, moTa });
    if (this.truoc.length > this.toiDa) this.truoc.shift();
    this.sau = [];
  }
  hoanTac(hienTai: T): { tt: T; moTa: string } | null {
    const b = this.truoc.pop();
    if (!b) return null;
    this.sau.push({ tt: hienTai, moTa: b.moTa });
    return b;
  }
  lamLai(hienTai: T): { tt: T; moTa: string } | null {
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
