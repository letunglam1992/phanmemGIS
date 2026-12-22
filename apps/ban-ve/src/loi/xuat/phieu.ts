/** Phiếu kiểm tra nhanh vị trí ra Word (A4 dọc). Chỉ nêu số đo và nguồn dữ liệu. */
import { ghiDocx, type Khoi, type O } from "./docx";
import { hamDoi, laHeDiaLy, tenHe, WGS84 } from "../he-toa-do";
import type { KetQuaPhieu, MucPhieu, NguonPhieu } from "../../nen/phieu-nen";

const f = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
/** Khoảng cách cần xét do người dùng nhập, kèm căn cứ. */
export interface KhoangXet { m: number; canCu: string }
export const chuKc = (m: number) => (m >= 1000 ? `${f(m / 1000, 2)} km` : `${f(m, 1)} m`);
export function viTriSoVoi(m: Pick<MucPhieu, "kc" | "dienTich" | "laDiem">, laVung: boolean): string {
  if (m.kc > 0) return `cách ${chuKc(m.kc)}`;
  return laVung ? (m.dienTich > 0.05 ? `chồng ${f(m.dienTich / 1e4, 4)} ha` : m.laDiem ? "nằm trong ranh" : "tiếp giáp ranh") : "nằm trong";
}
/** Các dòng đáng nêu của một bản đồ: mỏ kê từng khu; loại thì mỗi loại một dòng. */
export const TOI_DA_MUC = 15;
export const tenMuc = (n: NguonPhieu, m: MucPhieu) => (n.cach === "khu" ? `${m.ma ? `${m.ma} – ` : ""}${m.ten} (${m.nhom})` : `${m.nhom}${n.cach === "loai" && m.ten ? `; lô ${m.ten}` : ""}`);
export function dongVuot(kq: KetQuaPhieu, x: KhoangXet | null): string[] {
  if (!x) return [];
  const v = kq.dienTich > 0, ds: string[] = [];
  for (const n of kq.nguon) if (n.cach === "khu") for (const m of n.muc) if (m.kc <= x.m) ds.push(`${tenMuc(n, m)}: ${viTriSoVoi(m, v)}`);
  for (const d of kq.duAn) if (d.kc <= x.m) ds.push(`Dự án ${d.ten}: ${viTriSoVoi({ kc: d.kc, dienTich: d.chong }, v)}`);
  return ds;
}
export const chuXet = (x: KhoangXet) => `Khoảng cách cần xét ${f(x.m, 0)} m, ${x.canCu.trim() ? `căn cứ: ${x.canCu.trim()}` : "chưa ghi căn cứ"}`;

export function xuatPhieuWord(kq: KetQuaPhieu, tt: { nguon: string; luc: Date; xet: KhoangXet | null }, anh: { png: Uint8Array; tyLeCao: number } | null): Uint8Array {
  const v = kq.dienTich > 0, w = hamDoi(kq.he, WGS84)(kq.tam);
  const doan = (chu: string, them: object = {}): Khoi => ({ loai: "doan", chu, ...them }) as Khoi;
  const vuot = dongVuot(kq, tt.xet), nen = "FFF2CC";
  const k: Khoi[] = [
    doan("PHIẾU KIỂM TRA NHANH VỊ TRÍ", { dam: true, giua: true, co: 14 }),
    doan(kq.ten, { dam: true, giua: true }),
    {
      loai: "bang", cot: [45, 115], dau: ["Nội dung", "Kết quả"],
      dong: [
        ["Nguồn vị trí", tt.nguon],
        [v ? "Một điểm trong khu vực" : kq.diem.length > 1 ? `Điểm thứ nhất trong ${kq.diem.length} điểm` : "Vị trí điểm", `${laHeDiaLy(kq.he) ? "" : `X = ${f(kq.tam[1], 2)} m; Y = ${f(kq.tam[0], 2)} m (${tenHe(kq.he)}). `}WGS-84: ${f(w[1], 6)}° Bắc; ${f(w[0], 6)}° Đông`],
        ...(v ? [["Diện tích theo ranh", `${f(kq.dienTich, 1)} m² (${f(kq.dienTich / 1e4, 4)} ha), ${kq.soVung} vùng`] as O[]] : []),
        ["Xã, phường", kq.xa.length ? kq.xa.map((x) => (v ? `${x.ten}: ${f(x.dienTich / 1e4, 4)} ha` : x.ten)).join("; ") : "Ngoài ranh 75 xã, phường của tỉnh"],
      ],
    },
  ];
  if (tt.xet) k.push(doan(`${chuXet(tt.xet)}: ${vuot.length ? `có ${vuot.length} khu mỏ, dự án trong khoảng này: ${vuot.slice(0, 10).join("; ")}${vuot.length > 10 ? "; …" : ""}.` : "không có khu mỏ, dự án nào của các bản đồ dưới đây trong khoảng này."}`, { dam: vuot.length > 0 }));
  const dong: O[][] = [];
  for (const n of kq.nguon) {
    const ds = n.muc.slice(0, TOI_DA_MUC);
    if (!ds.length) dong.push([n.ten, "Không có", n.cach === "trong" ? "tại vị trí này" : `trong ${chuKc(kq.banKinh)}`]);
    ds.forEach((m, i) => dong.push([i ? "" : n.ten, tenMuc(n, m), { chu: viTriSoVoi(m, v), dam: m.kc === 0, ...(tt.xet && n.cach === "khu" && m.kc <= tt.xet.m ? { nen } : {}) }]));
    if (n.muc.length > ds.length) dong.push(["", `… còn ${n.muc.length - ds.length} mục nữa`, ""]);
    if (v && n.khong > 0.05 && n.khong < kq.dienTich - 0.05) dong.push(["", "Không có dữ liệu trên bản đồ này", `${f(n.khong / 1e4, 4)} ha`]);
  }
  if (kq.soDanhMuc) {
    if (!kq.duAn.length) dong.push([`Danh mục dự án (${kq.soDanhMuc})`, "Không có", `trong ${chuKc(kq.banKinh)}`]);
    kq.duAn.slice(0, TOI_DA_MUC).forEach((d, i) => dong.push([i ? "" : `Danh mục dự án (${kq.soDanhMuc})`, [d.ten, d.chuDauTu, d.tinhTrang].filter(Boolean).join("; "), { chu: viTriSoVoi({ kc: d.kc, dienTich: d.chong }, v), dam: d.kc === 0, ...(tt.xet && d.kc <= tt.xet.m ? { nen } : {}) }]));
  }
  k.push({ loai: "bang", cot: [45, 80, 35], dau: ["Bản đồ", "Loại, đối tượng gần nhất của từng loại", "Vị trí"], dong });
  if (anh) {
    const cao = Math.min(160 * anh.tyLeCao, 95);
    k.push({ loai: "anh", png: anh.png, rongMm: cao / anh.tyLeCao, caoMm: cao, moTa: "Bản đồ vị trí" }, doan("Vị trí kiểm tra (màu đỏ) trong địa giới xã, phường", { nghieng: true, giua: true, co: 11 }));
  }
  for (const s of [...kq.ghiChu, ...kq.nguon.map((n) => `${n.ten}: ${n.moTa}.`), "Phiếu chỉ nêu số liệu đo trên các bản đồ đã nạp trong máy, không kết luận pháp lý."]) k.push(doan(s, { co: 10, nghieng: true }));
  k.push(doan(`Lập lúc ${tt.luc.toLocaleString("vi-VN")} bằng phần mềm GIS Sơn La.`, { co: 10 }));
  return ghiDocx(k, { tieuDe: `Phiếu kiểm tra nhanh vị trí - ${kq.ten}`, taoLuc: tt.luc });
}
