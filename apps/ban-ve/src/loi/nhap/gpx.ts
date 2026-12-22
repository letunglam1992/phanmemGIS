/** Đọc GPX (máy định vị cầm tay, ứng dụng điện thoại): điểm (wpt), tuyến (rte), vết (trk). GPX luôn là WGS-84. */
import { DOMParser } from "@xmldom/xmldom";
import { taoId, type DoiTuong, type ToaDo } from "../kieu";
import type { KetQuaKml } from "./kml";

const ten = (e: Element) => (e.localName ?? e.nodeName).replace(/^.*:/, "");
const con = (e: Element, t: string): Element[] => {
  const ra: Element[] = [];
  for (let n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 1 && ten(n as Element) === t) ra.push(n as Element);
  return ra;
};
const chu = (e: Element, t: string) => con(e, t)[0]?.textContent?.trim() ?? "";

export function docGpx(xml: string): KetQuaKml {
  const loi: string[] = [];
  let goc: Element | null;
  try {
    goc = new DOMParser({ errorHandler: { warning: () => undefined, error: (m: string) => void loi.push(m), fatalError: (m: string) => { throw new Error(m); } } } as never).parseFromString(xml, "text/xml").documentElement as unknown as Element | null;
  } catch (e) {
    throw new Error(`Tệp GPX bị hỏng hoặc bị cắt cụt, không đọc được (${(e as Error).message.slice(0, 120)}).`);
  }
  if (!goc || ten(goc) !== "gpx") throw new Error("Không phải tệp GPX hợp lệ.");
  const canhBao: string[] = [], doiTuong: DoiTuong[] = [];
  if (loi.length || !/<\/(\w+:)?gpx>\s*$/.test(xml.slice(-200))) canhBao.push("TỆP GPX CÓ LỖI CẤU TRÚC (có thể bị cắt cụt): có thể THIẾU điểm — chép lại tệp từ máy định vị rồi đối chiếu.");
  let hong = 0, ngan = 0;
  const toaDo = (e: Element): ToaDo | null => {
    const a = e.getAttribute("lon"), b = e.getAttribute("lat"), lon = a ? Number(a) : NaN, lat = b ? Number(b) : NaN;
    return Math.abs(lon) <= 180 && Math.abs(lat) <= 90 ? [lon, lat] : (hong++, null);
  };
  const thuocTinh = (e: Element, loai: string) => {
    const tt: Record<string, string | number> = { loai };
    const t = chu(e, "name"), m = chu(e, "desc") || chu(e, "cmt"), h = chu(e, "ele"), g = chu(e, "time");
    if (t) tt.ten = t;
    if (m) tt.moTa = m;
    if (h && Number.isFinite(Number(h))) tt.do_cao_gps_m = Number(h);
    if (g) tt.thoi_gian = g;
    return tt;
  };
  const them = (loai: DoiTuong["loai"], td: ToaDo[], tt: Record<string, string | number>) => doiTuong.push({ id: taoId(), loai, toaDo: td, nhan: tt.ten === undefined ? undefined : String(tt.ten), thuocTinh: tt });
  const duong = (ds: Element[], tt: Record<string, string | number>) => {
    const td = ds.map(toaDo).filter((p): p is ToaDo => !!p);
    if (td.length < 2) return void ngan++;
    const dau = chu(ds[0]!, "time"), cuoi = chu(ds.at(-1)!, "time");
    them("duong", td, { ...tt, so_diem: td.length, ...(dau ? { bat_dau: dau } : {}), ...(cuoi ? { ket_thuc: cuoi } : {}) });
  };
  for (const w of con(goc, "wpt")) {
    const p = toaDo(w);
    if (p) them("diem", [p], thuocTinh(w, "Điểm GPS"));
  }
  for (const r of con(goc, "rte")) duong(con(r, "rtept"), thuocTinh(r, "Tuyến GPS"));
  for (const t of con(goc, "trk")) {
    const doan = con(t, "trkseg");
    doan.forEach((s, i) => duong(con(s, "trkpt"), { ...thuocTinh(t, "Vết GPS"), ...(doan.length > 1 ? { doan: i + 1 } : {}) }));
  }
  if (hong) canhBao.push(`${hong} điểm thiếu hoặc sai kinh, vĩ độ: đã bỏ qua, vết có thể thiếu điểm.`);
  if (ngan) canhBao.push(`${ngan} tuyến/vết dưới 2 điểm: đã bỏ qua.`);
  if (!doiTuong.length) throw new Error("Tệp GPX không có điểm, tuyến hay vết nào đọc được.");
  canhBao.push("Tọa độ từ máy định vị cầm tay, điện thoại thường lệch vài mét: chỉ dùng tham khảo, khảo sát.");
  return { ten: con(goc, "metadata")[0] ? chu(con(goc, "metadata")[0]!, "name") : "", doiTuong, canhBao };
}
