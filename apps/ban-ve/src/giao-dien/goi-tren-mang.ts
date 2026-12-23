/**
 * Gói bản đồ trên trang phát hành: so ngày lập với gói trong máy, báo gói cũ, tải và thay ngay trong phần mềm (chỉ bản cài).
 * Danh mục `danh-muc-goi.json` do GitHub Actions lập cùng lúc với gói. Không gửi dữ liệu dự án.
 */
import { chuDeCua, type ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { docCacGoiRung } from "./kho-rung";
import { napGoiNen } from "./kho-nen";
import { napTuThuMuc, tenGoi } from "./tu-nap-goi";

export interface GoiMang { tep: string; chuDe: string; ten: string; ngayTao: string; co: number; sha256: string; soXa: number }
export type TinhTrangGoi = "moi-hon" | "chua-co" | "moi-nhat" | "may-moi-hon" | "khong-co-tren-mang";
export const TEN_TINH_TRANG: Record<TinhTrangGoi, string> = {
  "moi-hon": "Có bản mới", "chua-co": "Chưa có trong máy", "moi-nhat": "Đang dùng bản mới nhất", "may-moi-hon": "Gói trong máy mới hơn", "khong-co-tren-mang": "Không có trên trang tải, nạp từ tệp",
};
export interface DongGoi { chuDe: string; ten: string; trongMay?: string; mang?: GoiMang; tt: TinhTrangGoi }

export function docDanhMucGoi(chu: string): GoiMang[] {
  if (!chu.trim()) return [];
  const x = JSON.parse(chu) as { goi?: unknown };
  if (!Array.isArray(x.goi)) throw new Error("Danh mục gói trên trang tải không đúng định dạng.");
  return (x.goi as GoiMang[]).filter((g) => typeof g?.tep === "string" && g.tep.endsWith(".gpmbrung") && typeof g.chuDe === "string" && !Number.isNaN(Date.parse(g.ngayTao)) && g.co > 0 && /^[0-9a-f]{64}$/i.test(g.sha256));
}
/** Gói nền ngoại tuyến ghi ở mục riêng "nen" (bản phần mềm cũ bỏ qua mục này). */
export interface GoiNenMang { tep: string; ten: string; ngayTao: string; co: number; sha256: string }
export function docMucNen(chu: string): GoiNenMang | null {
  if (!chu.trim()) return null;
  const g = (JSON.parse(chu) as { nen?: GoiNenMang }).nen;
  return g && typeof g.tep === "string" && g.tep.endsWith(".gisnen") && !Number.isNaN(Date.parse(g.ngayTao)) && g.co > 0 && /^[0-9a-f]{64}$/i.test(g.sha256) ? g : null;
}
export function soSanhGoi(trongMay: ChiMucGoiRung[], mang: GoiMang[]): DongGoi[] {
  const kq: DongGoi[] = trongMay.map((g) => {
    const cd = chuDeCua(g), m = mang.find((x) => x.chuDe === cd);
    return { chuDe: cd, ten: tenGoi(g), trongMay: g.ngayTao, ...(m ? { mang: m } : {}), tt: !m ? "khong-co-tren-mang" : Date.parse(m.ngayTao) > Date.parse(g.ngayTao) ? "moi-hon" : m.ngayTao === g.ngayTao ? "moi-nhat" : "may-moi-hon" };
  });
  for (const m of mang) if (!kq.some((d) => d.chuDe === m.chuDe)) kq.push({ chuDe: m.chuDe, ten: m.ten, mang: m, tt: "chua-co" });
  const hang: TinhTrangGoi[] = ["moi-hon", "chua-co", "may-moi-hon", "moi-nhat", "khong-co-tren-mang"];
  return kq.sort((a, b) => hang.indexOf(a.tt) - hang.indexOf(b.tt));
}

const goi = async <T,>(lenh: string, ts: Record<string, unknown> = {}) => (await import("@tauri-apps/api/core")).invoke<T>(lenh, ts);
export async function kiemTraGoiMang(): Promise<{ ds: DongGoi[]; nen: GoiNenMang | null }> {
  const chu = await goi<string>("goi_mang_danh_muc");
  return { ds: soSanhGoi(await docCacGoiRung(), docDanhMucGoi(chu)), nen: docMucNen(chu) };
}
/** Tải về thư mục tạm (đúng cỡ, đúng SHA-256), gọi `nap` đọc từ đó, rồi dọn thư mục tạm. */
async function taiVe(m: { tep: string; ten: string; co: number; sha256: string }, bao: (s: string) => void, nap: (thuMuc: string) => Promise<unknown>): Promise<void> {
  const { listen } = await import("@tauri-apps/api/event");
  const mb = (n: number) => (n / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: m.co > 5e7 ? 0 : 1 });
  bao(`Đang tải "${m.ten}" (${mb(m.co)} MB)…`);
  const bo = await listen<{ da_tai: number; tong: number }>("goi-mang-tien-do", (e) => bao(`Đang tải "${m.ten}": ${mb(e.payload.da_tai)}/${mb(e.payload.tong)} MB…`));
  try {
    await nap(await goi<string>("goi_mang_tai", { ten: m.tep, co: m.co, sha256: m.sha256 }));
  } finally {
    bo();
    void goi("goi_mang_don").catch(() => {});
  }
}
export const taiVaNapNen = (m: GoiNenMang, bao: (s: string) => void) =>
  taiVe(m, bao, (thuMuc) => napGoiNen({ co: m.co, doc: async (tu, dai) => new Uint8Array(await goi<ArrayBuffer>("doc_doan_goi", { thuMuc, ten: m.tep, tu, dai })) }, (i, n) => bao(`Đang nạp "${m.ten}": ${Math.round((i / n) * 100)}%…`)));
/** Tải rồi thay gói cùng chủ đề. Tải dở, sai mã kiểm tra hoặc nạp lỗi thì gói cũ còn nguyên. */
export const taiVaNapGoi = (m: GoiMang, bao: (s: string) => void): Promise<void> =>
  taiVe(m, bao, (d) => napTuThuMuc(d, { tep: m.tep, co: m.co, ten: m.ten, chuDe: m.chuDe, ngayTao: m.ngayTao, tt: "moi" }, (i, n) => bao(`Đang nạp "${m.ten}": ${i}/${n} xã…`)));
export const dungTaiGoi = () => goi("goi_mang_dung");
