/**
 * Tệp niêm phong (.gisnp): gói số liệu đầu vào, tham số, các bước tính và kết quả của một lần tính, để mở lại là tính ra đúng số đó.
 * Mỗi phần có mã băm SHA-256 ghi trong niem-phong.json; mã niêm phong in trên báo cáo là mã băm của chính niem-phong.json.
 * Mã chỉ chứng minh tệp đúng là tệp đã lập kèm báo cáo, không phải chữ ký số.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export const DUOI_NIEM = "gisnp";
export class LoiNiemPhong extends Error {}
export type LoaiNiem = "chong-lan" | "hien-trang";
/** Một con số của kết quả. `dv`: đơn vị; so khớp theo số ghi. */
export interface SoNiem { nhan: string; gt: number | null; dv: "m²" | "m" | "" }
export interface BienBanNiem {
  dinhDang: "gis-son-la-niem-phong";
  phienBan: 1;
  loai: LoaiNiem;
  ten: string;
  phanMem: string;
  luc: string;
  /** hệ tọa độ dùng để tính */
  he: string;
  /** nguồn từng bản đồ: tên, tệp, ngày lập, hệ gốc */
  nguon: string[];
  buoc: string[];
  so: SoNiem[];
  tep: Record<string, string>;
}
const TEN_BB = "niem-phong.json";

export async function bam(u8: Uint8Array): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", u8.slice().buffer as ArrayBuffer);
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
/** 20 ký tự đầu của mã băm, chia nhóm 4 để in và gõ lại. */
export const maNgan = (b: string) => b.slice(0, 20).toUpperCase().match(/.{4}/g)!.join("-");
export const chuanMa = (s: string) => s.toUpperCase().replace(/[^0-9A-F]/g, "");

export async function dongNiem(bb: Omit<BienBanNiem, "tep" | "dinhDang" | "phienBan">, tep: Record<string, Uint8Array>): Promise<{ u8: Uint8Array; ma: string }> {
  const m: Record<string, string> = {};
  for (const [t, u] of Object.entries(tep)) m[t] = await bam(u);
  const chu = strToU8(JSON.stringify({ dinhDang: "gis-son-la-niem-phong", phienBan: 1, ...bb, tep: m } satisfies BienBanNiem, null, 1));
  return { u8: zipSync({ [TEN_BB]: chu, ...tep }, { level: 6 }), ma: maNgan(await bam(chu)) };
}

export async function moNiem(u8: Uint8Array): Promise<{ bb: BienBanNiem; ma: string; tep: Record<string, Uint8Array>; hong: string[] }> {
  let z: Record<string, Uint8Array>;
  try {
    z = unzipSync(u8);
  } catch {
    throw new LoiNiemPhong("Tệp không đọc được: không phải tệp niêm phong, hoặc bị hỏng khi chép.");
  }
  const chu = z[TEN_BB];
  if (!chu) throw new LoiNiemPhong("Không phải tệp niêm phong của GIS Sơn La.");
  let bb: BienBanNiem;
  try {
    bb = JSON.parse(strFromU8(chu)) as BienBanNiem;
  } catch {
    throw new LoiNiemPhong("Biên bản trong tệp niêm phong bị hỏng.");
  }
  if (bb.dinhDang !== "gis-son-la-niem-phong") throw new LoiNiemPhong("Không phải tệp niêm phong của GIS Sơn La.");
  if (bb.phienBan !== 1) throw new LoiNiemPhong("Tệp niêm phong do bản phần mềm mới hơn lập. Cập nhật phần mềm rồi mở lại.");
  const hong: string[] = [];
  for (const [t, m] of Object.entries(bb.tep)) if (!z[t]) hong.push(`thiếu phần "${t}"`); else if ((await bam(z[t]!)) !== m) hong.push(`phần "${t}" đã bị sửa sau khi niêm phong`);
  return { bb, ma: maNgan(await bam(chu)), tep: z, hong };
}

/** Coi là khớp khi lệch không quá nửa đơn vị ở chữ số thập phân thứ hai (0,005). */
export const LECH_KHOP = 0.005;
export interface DongSoSanh { nhan: string; dv: string; ghi: number | null; tinh: number | null | undefined; khop: boolean }
export function soSanhSo(ghi: SoNiem[], tinh: SoNiem[]): DongSoSanh[] {
  const con = new Map<string, SoNiem[]>();
  for (const x of tinh) (con.get(x.nhan) ?? con.set(x.nhan, []).get(x.nhan)!).push(x);
  const kq = ghi.map((g): DongSoSanh => {
    const t = con.get(g.nhan)?.shift();
    return { nhan: g.nhan, dv: g.dv, ghi: g.gt, tinh: t?.gt, khop: !!t && (g.gt === null || t.gt === null ? g.gt === t.gt : Math.abs(g.gt - t.gt) <= LECH_KHOP) };
  });
  for (const ds of con.values()) for (const t of ds) kq.push({ nhan: t.nhan, dv: t.dv, ghi: null, tinh: t.gt, khop: false });
  return kq;
}
