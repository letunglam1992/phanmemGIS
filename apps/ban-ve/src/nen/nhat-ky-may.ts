/**
 * Nhật ký máy (bản cài): ghi xuống đĩa việc nặng trước khi bắt đầu, rồi 5 giây một dòng tốc độ vẽ 3D, số lớp, số đối tượng, bộ nhớ.
 * Máy sập thì lần mở sau biết lúc đó đang làm gì. Chỉ ghi số đếm và tên chức năng: không tên lớp, tên tệp, tên xã, tọa độ.
 * Trình duyệt không có phần này (không ghi được đĩa).
 */
import { hoiBoNho } from "./cau-chi-bo-nho";

export interface LanTruoc { viec: string; cuoi: string; mayKhoiDongLai: boolean }
/** Số đo 3D từ lần đọc trước. */
export interface SoDo3D { hinh: number; /** ms vẽ lâu nhất */ lauNhat: number; /** ô ảnh và MB đang nằm trên card */ o: number; mb: number }
export interface SoLieuBanVe { lop: number; lopHien: number; doiTuong: number; lop75Xa: boolean }

const NHIP = 5000;
/** Chờ ghi xuống đĩa tối đa ngần này rồi vẫn làm việc: nhật ký không được làm phần mềm chậm hay đứng. */
const CHO_GHI = 400;
/** Chức năng nặng, ghi tên trước khi chạy. Việc không có ở đây chạy bình thường, chỉ không ghi. */
export const TEN_VIEC: Readonly<Record<string, string>> = {
  quetGoi: "Quét mọi bản đồ", hienTrang: "Hiện trạng dự án", phieu: "Kiểm tra vị trí", doiChieuVung: "Đối chiếu vùng biến động", soGoiMo: "So hai bản của gói",
  phanTichLop: "Tìm chồng lấn", kiemTraLop: "Kiểm tra lỗi hình", suaLopHinh: "Sửa lỗi hình", xuLyLop: "Xử lý không gian", thuHoi: "Thống kê thu hồi", soRanh: "So hai ranh", chiTieu: "Chỉ tiêu sử dụng đất",
  timKhu: "Tìm khu đất", kiemHoSo: "Kiểm hồ sơ", kiemNiem: "Tính lại tệp niêm phong", bienDongMo: "Tìm vùng biến động", bienDongNgay: "Đọc ảnh vệ tinh", bienDongKhoanh: "Khoanh vùng biến động",
  nhapTep: "Mở tệp bản vẽ", docLopMif: "Đọc lớp bản đồ từ tệp", moDuAn: "Mở dự án", luuDuAn: "Lưu dự án", banVe: "Xuất bản vẽ", banIn: "In bản đồ", soDoPdf: "Sơ đồ khu đất", dienThoai: "Bản đồ điện thoại",
  rungPhanTich: "Phân tích rừng", rungDungLop: "Dựng lớp rừng", rungTongHopRanh: "Tổng hợp rừng theo ranh", baoCaoChongLan: "Báo cáo chồng lấn",
};

const laBan = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const goi = async <T>(lenh: string, ts: Record<string, unknown>) => (await import("@tauri-apps/api/core")).invoke<T>(lenh, ts);
const hai = (n: number) => String(n).padStart(2, "0");
const gio = (d = new Date()) => `${d.getFullYear()}-${hai(d.getMonth() + 1)}-${hai(d.getDate())} ${hai(d.getHours())}:${hai(d.getMinutes())}:${hai(d.getSeconds())}`;
const so = (v: number, le = 0) => v.toLocaleString("vi-VN", { maximumFractionDigits: le });
const GB = 2 ** 30;

let hang: Promise<unknown> = Promise.resolve();
let nguon: (() => SoLieuBanVe) | null = null, doc3D: (() => SoDo3D) | null = null, hen = 0, nghi = false;
const dangLam = new Map<number, { ten: string; luc: number; buoc: number }>();
let dem = 0;

/** Việc đang làm, để báo nếu máy sập ngay lúc này. */
const viec = () => [...new Set([...[...dangLam.values()].map((x) => x.ten), ...(doc3D ? ["Xem 3D"] : [])])].join(", ");
/** Ghi một dòng, lần lượt theo thứ tự gọi; không bao giờ báo lỗi ra ngoài. */
function ghi(s: string): Promise<unknown> {
  if (!laBan()) return hang;
  const ts = { dong: `${gio()}  ${s}`, viec: viec() };
  return (hang = hang.then(() => goi("nhat_ky_ghi", ts)).catch(() => undefined));
}

/** Một dòng số đo. Tách riêng để kiểm thử. */
export function dongSoDo(v: { giay: number; viec: { ten: string; giay: number; buoc: number }[]; d3: SoDo3D | null; ban: SoLieuBanVe | null; ram: { tong: number; trong: number } | null; js: number | null }): string {
  return [
    ...v.viec.map((x) => `${x.ten}: ${so(x.giay)} giây${x.buoc ? `, bước ${x.buoc}` : ""}`),
    v.d3 && `3D: ${so(v.d3.hinh / v.giay, 1)} hình/giây, lâu nhất ${so(v.d3.lauNhat)} ms, ${so(v.d3.o)} ô ảnh, ảnh trên card ${so(v.d3.mb)} MB`,
    v.ban && `${v.ban.lopHien}/${v.ban.lop} lớp hiện, ${so(v.ban.doiTuong)} đối tượng${v.ban.lop75Xa ? ", bản đồ 75 xã" : ""}`,
    v.ram && `RAM trống ${so(v.ram.trong / GB, 1)}/${so(v.ram.tong / GB, 1)} GB`,
    v.js !== null && `giao diện dùng ${so(v.js / 2 ** 20)} MB`,
  ].filter(Boolean).join("; ");
}

let lucDo = 0;
async function do1() {
  const nay = performance.now(), d3 = doc3D?.() ?? null, giay = Math.max(0.1, (nay - lucDo) / 1000);
  lucDo = nay;
  // 3D đứng yên: ghi một dòng rồi thôi, tới khi vẽ lại
  const yen = !dangLam.size && !d3?.hinh;
  if (yen && nghi) return;
  nghi = yen;
  const js = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null;
  const ds = [...dangLam.values()].map((x) => ({ ten: x.ten, giay: (nay - x.luc) / 1000, buoc: x.buoc }));
  void ghi((yen ? "3D đứng yên. " : "") + dongSoDo({ giay, viec: ds, d3, ban: nguon?.() ?? null, ram: await hoiBoNho(), js }));
}
function canhNhip() {
  const can = laBan() && (dangLam.size > 0 || !!doc3D);
  if (can && !hen) (lucDo = performance.now()), (nghi = false), (hen = window.setInterval(() => void do1(), NHIP));
  else if (!can && hen) clearInterval(hen), (hen = 0);
}

/** Ghi tên việc nặng xuống đĩa rồi mới cho chạy; trả hàm gọi khi xong. null: việc nhẹ hoặc không phải bản cài, chạy luôn. */
export function batDauViec(ham: string): { ghiXong: Promise<unknown>; xong(ket: "xong" | "khong-xong"): void } | null {
  const ten = TEN_VIEC[ham];
  if (!ten || !laBan()) return null;
  const id = ++dem, luc = performance.now();
  dangLam.set(id, { ten, luc, buoc: 0 });
  const g = ghi(`Bắt đầu: ${ten}`);
  canhNhip();
  return {
    ghiXong: Promise.race([g, new Promise((ok) => setTimeout(ok, CHO_GHI))]),
    xong(ket) {
      if (!dangLam.delete(id)) return;
      void ghi(`${ket === "xong" ? "Xong" : "Không xong"}: ${ten}, ${so((performance.now() - luc) / 1000, 1)} giây`);
      canhNhip();
    },
  };
}
/** Luồng nền vừa sang bước khác (chỉ đếm, không ghi nội dung vì có tên xã, tên bản đồ). */
export const themBuoc = () => dangLam.forEach((x) => x.buoc++);
export const ghiSuKien = (s: string) => void ghi(s);

/** Mở 3D: ghi tên card đang vẽ, rồi đo 5 giây một lần tới khi đóng. */
export function batDau3D(card: string, doc: () => SoDo3D): () => void {
  doc3D = doc;
  void ghi(`Mở 3D. Card đang vẽ: ${card || "không đọc được"}`);
  canhNhip();
  return () => {
    if (doc3D !== doc) return;
    doc3D = null;
    void ghi("Đóng 3D");
    canhNhip();
  };
}
export const datNguonSoLieu = (f: (() => SoLieuBanVe) | null) => void (nguon = f);

let truoc: Promise<LanTruoc | null> = Promise.resolve(null);
/** Gọi một lần khi giao diện khởi động. */
export function moNhatKy(phienBan: string, nhe: boolean): void {
  if (!laBan()) return;
  truoc = (async () => {
    const r = await hoiBoNho(), wv = /Edg\/([\d.]+)/.exec(navigator.userAgent)?.[1];
    const s = `${gio()}  Mở phần mềm ${phienBan}; ${r ? `RAM trống ${so(r.trong / GB, 1)}/${so(r.tong / GB, 1)} GB; ` : ""}${navigator.hardwareConcurrency} luồng; màn hình ${screen.width} × ${screen.height}, tỷ lệ ${so(devicePixelRatio * 100)}%; đồ họa nhẹ ${nhe ? "bật" : "tắt"}${wv ? `; WebView2 ${wv}` : ""}`;
    return goi<LanTruoc | null>("nhat_ky_mo", { dong: s });
  })().catch(() => null);
  hang = truoc;
}
/** Lần tắt đột ngột trước đó; chỉ trả một lần. */
export function layLanTruoc(): Promise<LanTruoc | null> {
  const t = truoc;
  truoc = Promise.resolve(null);
  return t;
}
/** Câu báo cho người dùng; null nếu lúc đó không làm việc nặng (thường là tắt máy, đăng xuất khi phần mềm còn mở). */
export function cauLanTruoc(x: LanTruoc | null): string | null {
  if (!x?.viec) return null;
  const luc = /^(\d+)-(\d+)-(\d+) (\d+:\d+)/.exec(x.cuoi);
  return `Lần trước phần mềm tắt đột ngột${luc ? ` lúc ${luc[4]} ngày ${luc[3]}/${luc[2]}/${luc[1]}` : ""}, khi đang: ${x.viec}.${x.mayKhoiDongLai ? " Sau đó máy đã khởi động lại." : ""}`;
}
/** Các dòng cuối của nhật ký, để kèm tệp báo lỗi. */
export const docNhatKyMay = async (dong: number): Promise<string> => (laBan() ? goi<string>("nhat_ky_doc", { so: dong }).catch(() => "") : "");
