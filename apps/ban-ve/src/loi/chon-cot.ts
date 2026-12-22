/** Gợi ý cột theo tên trường thường gặp (gCadas, ViLIS, MapInfo, Excel tự lập). Chỉ gợi ý; người dùng chọn lại được. */
import { khongDau } from "./nhap/bang";
import { tenCot } from "./ten-cot";

export type VaiCot = "to" | "thua" | "chu" | "loai" | "dtHoSo";
const MAU: Record<VaiCot, RegExp> = {
  to: /^(so ?)?(hieu ?)?to( ?ban ?do| ?bd)?( so)?$|^sh ?b(an)? ?do$|^sh ?to$|^so ?to ?(bd|bando)$/,
  thua: /^(so ?)?(hieu ?)?thua( ?dat)?( so| ?d)?$|^sh ?thua$|^thua ?so$/,
  chu: /^chu( ?(su dung|sd|so huu|dat|ho|hộ))?( dat)?$|^ten ?chu( ?(su dung|sd|ho))?( dat)?$|^csd$|^chu ?su ?dung ?dat$|^nguoi su dung( dat)?$/,
  loai: /^(ma ?)?loai ?dat$|^mdsd(d)?$|^muc dich su dung( dat)?$|^mld$|^ky ?hieu ?(loai ?)?dat$/,
  dtHoSo: /^(dien ?tich|dt) ?(theo )?(gcn|giay|phap ?ly|ho ?so|cap)/,
};
const chuan = (s: string) => khongDau(s).toLowerCase().replace(/\(.*?\)/g, "").replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
export function goiYCot(cot: string[], vai: VaiCot): string {
  return cot.find((c) => MAU[vai].test(chuan(c)) || MAU[vai].test(chuan(tenCot(c)))) ?? "";
}
