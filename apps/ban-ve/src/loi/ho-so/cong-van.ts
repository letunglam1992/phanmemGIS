/** Dự thảo công văn yêu cầu bổ sung, làm rõ hồ sơ và bảng kiểm tra hồ sơ. Số, ngày, thời hạn, căn cứ để trống cho người soạn điền. */
import { ghiDocx, type DongKhung, type Khoi } from "../xuat/docx";
import { dongNgay, khoiKy, MAU_GOC, type MauBaoCao } from "../xuat/mau-so";
import type { NghiVan } from "./kiem-dau-vao";

export interface ThongTinCongVan { mau: MauBaoCao; kyHieu: string; kinhGui: string; tenHoSo: string; vanBanNop: string }
const dong = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const hoa = (s: string) => s.slice(0, 1).toLocaleUpperCase("vi") + s.slice(1);
const cham = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

/** Mỗi tệp một mục, mỗi nghi vấn một gạch đầu dòng gồm điều thấy được và đề nghị. */
export function congVan(ds: NghiVan[], tt: ThongTinCongVan, luc: Date): Uint8Array {
  const m = tt.mau, ten = tt.tenHoSo.trim() || "………", kg = tt.kinhGui.trim() || "………";
  const nhom = new Map<string, NghiVan[]>();
  for (const x of ds) (nhom.get(x.tep) ?? nhom.set(x.tep, []).get(x.tep)!).push(x);
  const coQuan = m.coQuan === MAU_GOC.coQuan ? "Sở Nông nghiệp và Môi trường" : dong(m.coQuan).join(" ");
  let i = 0;
  const khoi: Khoi[] = [
    {
      loai: "khung", cot: [80, 110], lui: -16,
      o: [
        [...dong(m.chuQuan).map((chu): DongKhung => ({ chu, co: 13 })), ...dong(m.coQuan).map((chu): DongKhung => ({ chu, co: 13, dam: true })), { gach: 16 }, { chu: `Số: ${m.so.trim() || "        "}/${tt.kyHieu}`, co: 13 }, { chu: `V/v bổ sung, làm rõ hồ sơ ranh giới khu đất ${ten}`, co: 12 }],
        [{ chu: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", co: 13, dam: true }, { chu: "Độc lập - Tự do - Hạnh phúc", co: 14, dam: true }, { gach: 60 }, { chu: "", co: 13 }, { chu: dongNgay(m, luc), co: 14, nghieng: true }],
      ],
    },
    { loai: "doan", chu: "", giua: true, co: 8, sat: true },
    { loai: "doan", chu: `Kính gửi: ${kg}`, giua: true, co: 14 },
    { loai: "doan", chu: `${tt.vanBanNop.trim() ? `Sau khi nghiên cứu ${tt.vanBanNop.trim()}` : "Sau khi nghiên cứu hồ sơ kèm theo Văn bản số ……… ngày ………"} về ${ten}, qua kiểm tra ranh giới, tọa độ và diện tích khu đất, ${coQuan} đề nghị ${kg} bổ sung, làm rõ các nội dung sau:`, co: 14 },
    ...[...nhom].flatMap(([tep, x]): Khoi[] => [
      { loai: "doan", chu: `${++i}. Tệp ${tep}`, dam: true, co: 14, giuVoiSau: true },
      ...x.map((n): Khoi => ({ loai: "doan", chu: `- ${cham(hoa(n.noiDung))} ${cham(n.yeuCau)}`, co: 14 })),
    ]),
    { loai: "doan", chu: `Đề nghị ${kg} rà soát, giải trình hoặc nộp lại tài liệu trước ngày ……… để có cơ sở xem xét theo quy định./.`, co: 14 },
    ...khoiKy({ ...m, noiNhan: `- Như trên;\n${dong(m.noiNhan).filter((x) => /^-?\s*lưu/i.test(x)).join("\n") || "- Lưu: VT."}` }),
  ];
  return ghiDocx(khoi, { tieuDe: `Bổ sung, làm rõ hồ sơ ${ten}`, taoLuc: luc, hanhChinh: true });
}
