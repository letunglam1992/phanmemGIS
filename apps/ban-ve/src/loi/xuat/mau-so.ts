/** Khối đầu và khối ký của báo cáo theo mẫu Sở (Nghị định 30/2020/NĐ-CP). Ô chưa điền để trống đúng chỗ, không tự đặt số, ngày, tên người. */
import type { DongKhung, Khoi } from "./docx";

export interface MauBaoCao {
  chuQuan: string;
  /** mỗi dòng của tên cơ quan một dòng */
  coQuan: string;
  kyHieu: string;
  so: string;
  diaDanh: string;
  /** yyyy-mm-dd; trống: chừa ngày, giữ tháng và năm lúc lập */
  ngay: string;
  trichYeu: string;
  /** văn bản giao nhiệm vụ, vd. "Công văn số … ngày … của … về việc …" */
  canCu: string;
  noiDeNghi: string;
  chucDanh: string;
  nguoiKy: string;
  noiNhan: string;
}
export const MAU_GOC: MauBaoCao = {
  chuQuan: "UBND TỈNH SƠN LA", coQuan: "SỞ NÔNG NGHIỆP\nVÀ MÔI TRƯỜNG", kyHieu: "BC-SNNMT", so: "", diaDanh: "Sơn La", ngay: "", trichYeu: "", canCu: "", noiDeNghi: "",
  chucDanh: "GIÁM ĐỐC", nguoiKy: "", noiNhan: "- UBND tỉnh (b/c);\n- Ban Giám đốc Sở;\n- Lưu: VT, KH-TC.",
};
const hai = (n: number) => String(n).padStart(2, "0");
/** Ngày 1–9 và tháng 1, 2 có số 0 đứng trước (Phụ lục I Nghị định 30/2020/NĐ-CP). */
export function dongNgay(m: MauBaoCao, luc: Date): string {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(m.ngay), thang = d ? Number(d[2]) : luc.getMonth() + 1;
  return `${m.diaDanh}, ngày ${d ? hai(Number(d[3])) : "     "} tháng ${thang < 3 ? hai(thang) : thang} năm ${d ? d[1] : luc.getFullYear()}`;
}
const dong = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export function khoiDau(m: MauBaoCao, tieuDe: string, luc: Date): Khoi[] {
  const coQuan = dong(m.coQuan);
  return [
    {
      loai: "khung", cot: [80, 110], lui: -16,
      o: [
        [...dong(m.chuQuan).map((chu): DongKhung => ({ chu, co: 13 })), ...coQuan.map((chu): DongKhung => ({ chu, co: 13, dam: true })), { gach: 16 }, { chu: `Số: ${m.so.trim() || "        "}/${m.kyHieu}`, co: 13 }],
        [{ chu: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", co: 13, dam: true }, { chu: "Độc lập - Tự do - Hạnh phúc", co: 14, dam: true }, { gach: 60 }, { chu: "", co: 13 }, { chu: dongNgay(m, luc), co: 14, nghieng: true }],
      ],
    },
    { loai: "doan", chu: "BÁO CÁO", dam: true, giua: true, co: 14 },
    { loai: "doan", chu: tieuDe, dam: true, giua: true, co: 14, sat: true },
    { loai: "gach", dai: 40 },
    { loai: "doan", chu: "", giua: true, co: 8, sat: true },
  ];
}
export function khoiKy(m: MauBaoCao): Khoi[] {
  return [
    { loai: "doan", chu: "", giua: true, co: 8, sat: true },
    {
      loai: "khung", cot: [82, 78], lui: 0,
      o: [
        [{ chu: "Nơi nhận:", co: 12, dam: true, nghieng: true, trai: true }, ...dong(m.noiNhan).map((chu): DongKhung => ({ chu, co: 11, trai: true }))],
        [...dong(m.chucDanh).map((chu): DongKhung => ({ chu, co: 13, dam: true })), ...Array.from({ length: 5 }, (): DongKhung => ({ chu: "", co: 13 })), { chu: m.nguoiKy.trim(), co: 14, dam: true }],
      ],
    },
  ];
}
