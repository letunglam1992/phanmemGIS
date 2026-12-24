/**
 * Tài khoản lưu trên máy (localStorage), dùng được khi không có mạng. Mật khẩu và mã khôi phục chỉ lưu dạng băm PBKDF2-SHA256.
 *
 * GIỚI HẠN: đăng nhập để tách dự án tự lưu, cài đặt của từng người dùng chung máy. Dữ liệu trên máy không mã hóa:
 * người vào được cùng tài khoản Windows vẫn có thể đọc ngoài phần mềm.
 */
export interface MaBam {
  muoi: string;
  vongLap: number;
  bam: string;
}
export interface TaiKhoan {
  /** Tên đăng nhập (khóa), chữ thường không dấu. */
  ten: string;
  hoTen: string;
  donVi: string;
  matKhau: MaBam;
  khoiPhuc: MaBam;
  /** Tài khoản đầu tiên trên máy: dùng tiếp dữ liệu, cài đặt có từ trước khi có đăng nhập. */
  chuCu: boolean;
  taoLuc: string;
}
export class LoiTaiKhoan extends Error {}

const KHOA = "bvtd-tai-khoan", KHOA_PHIEN = "bvtd-phien-dang-nhap", KHOA_NHO = "bvtd-nho-dang-nhap", KHOA_GAN = "bvtd-ten-gan-nhat", VONG_LAP = 210_000;
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const tuHex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((x) => parseInt(x, 16)));

async function pbkdf2(chu: string, muoi: Uint8Array, vongLap: number): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(chu.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: muoi as Uint8Array<ArrayBuffer>, iterations: vongLap }, k, 256));
}
export async function bamChu(chu: string, vongLap = VONG_LAP): Promise<MaBam> {
  const muoi = crypto.getRandomValues(new Uint8Array(16));
  return { muoi: hex(muoi), vongLap, bam: await pbkdf2(chu, muoi, vongLap) };
}
export async function khopBam(chu: string, m: MaBam): Promise<boolean> {
  const b = await pbkdf2(chu, tuHex(m.muoi), m.vongLap);
  let khac = b.length ^ m.bam.length;
  for (let i = 0; i < Math.min(b.length, m.bam.length); i++) khac |= b.charCodeAt(i) ^ m.bam.charCodeAt(i);
  return khac === 0;
}

export const chuanTen = (ten: string) => ten.trim().toLowerCase();
export function loiTen(ten: string): string | null {
  return /^[a-z0-9._-]{3,32}$/.test(chuanTen(ten)) ? null : "Tên đăng nhập dài 3–32 ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch.";
}
export function loiMatKhau(mk: string, ten = ""): string | null {
  if (mk.length < 8) return "Mật khẩu cần ít nhất 8 ký tự.";
  if (!/\p{L}/u.test(mk) || !/\d/.test(mk)) return "Mật khẩu cần có cả chữ và số.";
  if (ten && mk.toLowerCase().includes(chuanTen(ten))) return "Mật khẩu không được chứa tên đăng nhập.";
  return null;
}
/** Mã khôi phục 4 nhóm × 5 ký tự (100 bit), bỏ các chữ dễ nhầm I, O, 0, 1. */
export function taoMaKhoiPhuc(): string {
  const bang = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const c = [...crypto.getRandomValues(new Uint8Array(20))].map((x) => bang[x % 32]).join("");
  return c.match(/.{5}/g)!.join("-");
}
const chuanMa = (ma: string) => ma.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function docTaiKhoan(): TaiKhoan[] {
  const s = globalThis.localStorage?.getItem(KHOA);
  if (!s) return [];
  try {
    const d = JSON.parse(s) as TaiKhoan[];
    return Array.isArray(d) ? d.filter((t) => t && typeof t.ten === "string" && !!t.matKhau?.bam) : [];
  } catch {
    return [];
  }
}
const luu = (ds: TaiKhoan[]) => localStorage.setItem(KHOA, JSON.stringify(ds));
const thay = (tk: TaiKhoan) => (luu(docTaiKhoan().map((x) => (x.ten === tk.ten ? tk : x))), tk);

export async function dangKy(v: { ten: string; hoTen: string; donVi: string; matKhau: string }, vongLap = VONG_LAP): Promise<{ tk: TaiKhoan; ma: string }> {
  const ten = chuanTen(v.ten);
  if (!v.hoTen.trim()) throw new LoiTaiKhoan("Chưa nhập họ và tên.");
  const loi = loiTen(ten) ?? loiMatKhau(v.matKhau, ten);
  if (loi) throw new LoiTaiKhoan(loi);
  const ma = taoMaKhoiPhuc();
  const [matKhau, khoiPhuc] = await Promise.all([bamChu(v.matKhau, vongLap), bamChu(chuanMa(ma), vongLap)]);
  const ds = docTaiKhoan(); // đọc lại sau khi băm: không ghi đè tài khoản vừa tạo ở cửa sổ khác
  if (ds.some((x) => x.ten === ten)) throw new LoiTaiKhoan(`Tên đăng nhập "${ten}" đã có trên máy này.`);
  const tk: TaiKhoan = { ten, hoTen: v.hoTen.trim(), donVi: v.donVi.trim(), matKhau, khoiPhuc, chuCu: !ds.length, taoLuc: new Date().toISOString() };
  luu([...ds, tk]);
  return { tk, ma };
}
export async function dangNhap(ten: string, matKhau: string): Promise<TaiKhoan> {
  const tk = docTaiKhoan().find((x) => x.ten === chuanTen(ten));
  if (!tk || !(await khopBam(matKhau, tk.matKhau))) throw new LoiTaiKhoan("Tên đăng nhập hoặc mật khẩu chưa đúng.");
  return tk;
}
export async function doiMatKhau(ten: string, cu: string, moi: string, vongLap = VONG_LAP): Promise<TaiKhoan> {
  const tk = docTaiKhoan().find((x) => x.ten === ten);
  if (!tk || !(await khopBam(cu, tk.matKhau))) throw new LoiTaiKhoan("Mật khẩu hiện tại chưa đúng.");
  const loi = loiMatKhau(moi, ten);
  if (loi) throw new LoiTaiKhoan(loi);
  const nho = taiKhoanDaNho()?.ten === ten, moiTk = thay({ ...tk, matKhau: await bamChu(moi, vongLap) });
  if (nho) nhoDangNhap(moiTk, true);
  return moiTk;
}
/** Đặt lại mật khẩu bằng mã khôi phục; mã cũ hết hiệu lực, trả về mã mới. */
export async function khoiPhucMatKhau(ten: string, ma: string, moi: string, vongLap = VONG_LAP): Promise<{ tk: TaiKhoan; ma: string }> {
  const tk = docTaiKhoan().find((x) => x.ten === chuanTen(ten));
  if (!tk || !(await khopBam(chuanMa(ma), tk.khoiPhuc))) throw new LoiTaiKhoan("Tên đăng nhập hoặc mã khôi phục chưa đúng.");
  const loi = loiMatKhau(moi, tk.ten);
  if (loi) throw new LoiTaiKhoan(loi);
  const maMoi = taoMaKhoiPhuc();
  return { tk: thay({ ...tk, matKhau: await bamChu(moi, vongLap), khoiPhuc: await bamChu(chuanMa(maMoi), vongLap) }), ma: maMoi };
}
export function suaThongTin(ten: string, v: { hoTen: string; donVi: string }): TaiKhoan {
  const tk = docTaiKhoan().find((x) => x.ten === ten);
  if (!tk) throw new LoiTaiKhoan("Không tìm thấy tài khoản trên máy.");
  if (!v.hoTen.trim()) throw new LoiTaiKhoan("Chưa nhập họ và tên.");
  return thay({ ...tk, hoTen: v.hoTen.trim(), donVi: v.donVi.trim() });
}

/* Phiên đăng nhập: giữ tới khi đóng phần mềm (sessionStorage), tải lại trang không phải đăng nhập lại. */
export function phienHienTai(): TaiKhoan | null {
  const ten = globalThis.sessionStorage?.getItem(KHOA_PHIEN);
  return (ten && docTaiKhoan().find((x) => x.ten === ten)) || null;
}
export const moPhien = (tk: TaiKhoan) => (sessionStorage.setItem(KHOA_PHIEN, tk.ten), localStorage.setItem(KHOA_GAN, tk.ten));
/** Đăng xuất: lần mở sau phải nhập lại mật khẩu, kể cả đang nhớ đăng nhập. */
export const dongPhien = () => (sessionStorage.removeItem(KHOA_PHIEN), localStorage.removeItem(KHOA_NHO));

/* Nhớ đăng nhập: chỉ ghi tên đăng nhập và dấu của mật khẩu đang dùng (muối băm), không ghi mật khẩu. Đổi mật khẩu nơi khác, xóa tài khoản thì dấu hết khớp. */
export const nhoDangNhap = (tk: TaiKhoan, nho: boolean) => (nho ? localStorage.setItem(KHOA_NHO, JSON.stringify({ ten: tk.ten, dau: tk.matKhau.muoi })) : localStorage.removeItem(KHOA_NHO));
export function taiKhoanDaNho(): TaiKhoan | null {
  try {
    const x = JSON.parse(globalThis.localStorage?.getItem(KHOA_NHO) ?? "null") as { ten: string; dau: string } | null;
    return (x && docTaiKhoan().find((t) => t.ten === x.ten && t.matKhau.muoi === x.dau)) || null;
  } catch {
    return null;
  }
}
/** Tên đăng nhập dùng gần nhất, điền sẵn ở màn hình đăng nhập. */
export const tenGanNhat = (): string => { const t = globalThis.localStorage?.getItem(KHOA_GAN); return (t && docTaiKhoan().find((x) => x.ten === t)?.ten) || ""; };
/** Đưa tài khoản từ tệp sao lưu vào máy mới (giữ mật khẩu, mã khôi phục cũ). Máy đã có tên đăng nhập này thì từ chối. */
export function nhanTaiKhoan(t: TaiKhoan): TaiKhoan {
  const ds = docTaiKhoan(), ten = chuanTen(String(t?.ten ?? ""));
  if (loiTen(ten) || !t.matKhau?.bam || !t.khoiPhuc?.bam) throw new LoiTaiKhoan("Tệp sao lưu không có thông tin tài khoản hợp lệ.");
  if (ds.some((x) => x.ten === ten)) throw new LoiTaiKhoan(`Máy này đã có tài khoản "${ten}". Hãy đăng nhập rồi khôi phục trong mục Tài khoản.`);
  const tk: TaiKhoan = { ten, hoTen: String(t.hoTen ?? ten), donVi: String(t.donVi ?? ""), matKhau: t.matKhau, khoiPhuc: t.khoiPhuc, chuCu: !ds.length, taoLuc: String(t.taoLuc ?? new Date().toISOString()) };
  luu([...ds, tk]);
  return tk;
}
export const khoaCua = (khoa: string, tk: Pick<TaiKhoan, "ten" | "chuCu">) => (tk.chuCu ? khoa : `${khoa}:${tk.ten}`);
/** Tên khóa lưu trữ riêng của tài khoản đang dùng; tài khoản đầu tiên giữ khóa cũ nên không mất dữ liệu đã có. */
export function khoaRieng(khoa: string): string {
  const tk = phienHienTai();
  return tk ? khoaCua(khoa, tk) : khoa;
}
