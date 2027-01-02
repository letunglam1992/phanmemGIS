/** Tổng hợp kết quả đo tốc độ thành chữ. Hàm thuần. */
export interface KhungHinh { hinhGiay: number; chamNhat: number; /** số khung lâu hơn 50 ms */ khung: number; soKhung: number }
/** Từ thời gian (ms) của từng khung hình; null khi quá ít khung để kết luận. */
export function tongHopKhung(ms: readonly number[]): KhungHinh | null {
  if (ms.length < 5) return null;
  const tong = ms.reduce((a, b) => a + b, 0);
  return { hinhGiay: (ms.length * 1000) / tong, chamNhat: Math.max(...ms), khung: ms.filter((x) => x > 50).length, soKhung: ms.length };
}
export interface KetQuaDoToc {
  phienBan: string;
  luc: Date;
  nhan: number | null;
  ram: number | null;
  doHoa: string;
  cuaSo: [number, number];
  tyLeManHinh: number;
  mayYeu: boolean;
  soLop: number;
  lopHien: number;
  doiTuong: number;
  dinh: number;
  boNho: number | null;
  tinh: number;
  docGoi: { ms: number; soDoiTuong: number } | null;
  keo: KhungHinh | null;
  phong: KhungHinh | null;
  /** ms từ khi bản đồ dừng tới khi mọi lớp vẽ rõ lại; null = quá 15 giây chưa xong */
  veXong: number | null;
}
const so = (v: number, d = 0) => v.toLocaleString("vi-VN", { maximumFractionDigits: d });
export function chuKetQuaDo(k: KetQuaDoToc): string {
  const hinh = (t: string, x: KhungHinh | null) => `${t}: ${x ? `${so(x.hinhGiay)} hình/giây; khung chậm nhất ${so(x.chamNhat)} ms; ${x.khung}/${x.soKhung} khung lâu hơn 50 ms` : "chưa đo được (đang xem 3D, hoặc bản đồ bị che)"}`;
  return [
    `GIS Sơn La ${k.phienBan}, đo lúc ${k.luc.toLocaleString("vi-VN")}`,
    `Máy: ${k.nhan ?? "?"} luồng xử lý; bộ nhớ ${k.ram ? `${k.ram >= 8 ? "từ " : ""}${k.ram} GB` : "không rõ"}; đồ họa ${k.doHoa}`,
    `Cửa sổ ${k.cuaSo[0]} × ${k.cuaSo[1]}, tỷ lệ màn hình ${so(k.tyLeManHinh * 100)}%; chế độ đồ họa nhẹ: ${k.mayYeu ? "bật" : "tắt"}`,
    `Đang mở: ${k.lopHien}/${k.soLop} lớp hiện, ${so(k.doiTuong)} đối tượng, ${so(k.dinh)} đỉnh${k.boNho ? `; giao diện dùng ${so(k.boNho / 1e6)} MB` : ""}`,
    "",
    hinh("Kéo bản đồ", k.keo),
    hinh("Phóng bản đồ", k.phong),
    ...(k.keo ? [`Dừng kéo tới khi bản đồ rõ lại: ${k.veXong === null ? "quá 15 giây" : `${so(k.veXong)} ms`}`] : []),
    `Đọc một xã trong gói bản đồ: ${k.docGoi ? `${so(k.docGoi.ms)} ms (${so(k.docGoi.soDoiTuong)} đối tượng)` : "máy chưa nạp gói nào"}`,
    `Phép tính chuẩn: ${so(k.tinh)} ms (số nhỏ hơn là máy nhanh hơn)`,
  ].join("\n");
}
