/** Phiếu quét một khu đất với các bản đồ đã nạp, ra Word (A4 dọc). Chỉ nêu số đo và nguồn dữ liệu. */
import type { KetQuaQuet, LopQuet, MucQuet } from "../../nen/quet-nen";
import { tenHe, type HeToaDo } from "../he-toa-do";
import { ghiDocx, type Khoi, type O } from "./docx";

const f = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const ngay = (s: string) => s.slice(0, 10).split("-").reverse().join("/");
const tenLop = (l: LopQuet) => (l.ten.includes(l.goi) || l.goi === l.ten ? l.ten : `${l.goi}: ${l.ten}`);
const soDo = (m: MucQuet) => [m.dienTich > 0 && `${f(m.dienTich, 1)} m²`, m.dai > 0 && `${f(m.dai, 1)} m đường`, m.soDiem > 0 && `${m.soDiem} điểm`].filter(Boolean).join("; ");

export function xuatPhieuQuet(k: KetQuaQuet, tt: { nguon: string; he: HeToaDo; luc: Date }, anh: { png: Uint8Array; tyLeCao: number } | null): Uint8Array {
  const doan = (chu: string, them: object = {}): Khoi => ({ loai: "doan", chu, ...them }) as Khoi;
  const cham = k.lop.filter((l) => l.muc.length), khong = k.lop.filter((l) => !l.muc.length);
  const dong: O[][] = cham.flatMap((l): O[][] => [
    ...l.muc.map((m, i): O[] => [i ? "" : `${tenLop(l)} (gói lập ${ngay(l.ngayTao)})`, `${m.nhan}${m.ten.length ? `: ${m.ten.join("; ")}` : ""}`, soDo(m), m.dienTich > 0 ? `${f((m.dienTich / k.dienTich) * 100, 2)}%` : ""]),
    ...(l.khong !== null && l.khong > 0.5 ? [["", "Bản đồ này không có dữ liệu", `${f(l.khong, 1)} m²`, `${f((l.khong / k.dienTich) * 100, 2)}%`]] : []),
  ]);
  const ra: Khoi[] = [
    doan("PHIẾU QUÉT KHU ĐẤT VỚI CÁC BẢN ĐỒ", { dam: true, giua: true, co: 14 }),
    doan(k.ten, { dam: true, giua: true }),
    { loai: "bang", cot: [45, 115], dau: ["Nội dung", "Kết quả"], dong: [["Nguồn ranh", tt.nguon], ["Diện tích theo ranh", `${f(k.dienTich, 1)} m² (${f(k.dienTich / 1e4, 4)} ha), tính trên ${tenHe(tt.he)}`], ["Chạm bản đồ", cham.length ? `${cham.length} trong ${k.lop.length} bản đồ đã nạp` : `Không chạm bản đồ nào trong ${k.lop.length} bản đồ đã nạp`]] },
  ];
  if (dong.length) ra.push({ loai: "bang", cot: [50, 60, 30, 20], dau: ["Bản đồ", "Loại", "Phần trong ranh", "Tỷ lệ"], dong });
  if (khong.length) ra.push(doan(`Bản đồ không chạm ranh: ${khong.map(tenLop).join("; ")}.`));
  for (const y of k.luuY ?? []) ra.push(doan(`Lưu ý: ${y}`, { dam: true }));
  if (anh) {
    const cao = Math.min(160 * anh.tyLeCao, 95);
    ra.push({ loai: "anh", png: anh.png, rongMm: cao / anh.tyLeCao, caoMm: cao, moTa: "Bản đồ vị trí" }, doan("Vị trí khu đất (màu đỏ) trong địa giới xã, phường", { nghieng: true, giua: true, co: 11 }));
  }
  ra.push(doan("Chỗ trùng nhau trong cùng một loại chỉ tính một lần. Phiếu chỉ nêu số liệu đo trên các bản đồ đã nạp trong máy, không kết luận pháp lý.", { nghieng: true, co: 11 }), doan(`Lập lúc ${tt.luc.toLocaleString("vi-VN")} bằng phần mềm GIS Sơn La.`, { co: 10 }));
  return ghiDocx(ra, { tieuDe: `Phiếu quét khu đất - ${k.ten}`, taoLuc: tt.luc });
}
