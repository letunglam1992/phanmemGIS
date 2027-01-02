/** Cài đặt mặc định của phần mềm, lưu trên máy (localStorage). Chỉ áp cho dự án, lớp tạo về sau; không đổi dữ liệu đã có. */
import type { HeToaDo } from "./he-toa-do";
import { khoaRieng } from "./tai-khoan";

export interface CaiDat {
  /** Hệ làm việc của dự án mới và hệ điền sẵn khi nhập tọa độ, bản vẽ. null: hỏi như trước. */
  heMacDinh: HeToaDo | null;
  donViDt: "ca-hai" | "m2" | "ha";
  soLeM2: number;
  soLeHa: number;
  nen: "ngoai-tuyen" | "ve-tinh" | "ban-do" | "dia-hinh" | "khong";
  /** Kiểu của lớp mới nhập. */
  netDay: number;
  doDucNen: number;
  hienNhan: boolean;
  nhanXa: boolean;
  tuBatXa: boolean;
  hienTaiXuong: boolean;
  /** Mở tệp bản vẽ khi tab đang làm đã có dữ liệu, hoặc mở nhiều tệp một lúc. */
  moTepVao: "hoi" | "tab-nay" | "tab-moi";
  /** Chế độ đồ họa nhẹ: bỏ hiệu ứng, 3D bớt chi tiết và khử răng cưa, xin card tiết kiệm điện, vẽ bản đồ ở độ nét thường, ít luồng vẽ, không giữ sẵn hình của lớp đang ẩn. */
  mayYeu: boolean;
}
export const CAI_DAT_GOC: CaiDat = { heMacDinh: null, donViDt: "ca-hai", soLeM2: 2, soLeHa: 4, nen: "ve-tinh", netDay: 2, doDucNen: 0.25, hienNhan: true, nhanXa: true, tuBatXa: false, hienTaiXuong: true, moTepVao: "hoi", mayYeu: false };
const KHOA = "bvtd-cai-dat";
export const SU_KIEN_CAI_DAT = "bvtd-doi-cai-dat";

const trong = (v: unknown, a: number, b: number, goc: number) => (typeof v === "number" && Number.isFinite(v) && v >= a && v <= b ? v : goc);
/** Bỏ giá trị lạ (bản cũ, sửa tay) để không làm hỏng giao diện. */
export function lamSachCaiDat(x: unknown): CaiDat {
  const o = (x && typeof x === "object" ? x : {}) as Partial<CaiDat>, g = CAI_DAT_GOC;
  const bool = (k: "hienNhan" | "nhanXa" | "tuBatXa" | "hienTaiXuong" | "mayYeu") => (typeof o[k] === "boolean" ? o[k]! : g[k]);
  return {
    heMacDinh: o.heMacDinh && typeof o.heMacDinh === "object" && typeof o.heMacDinh.loai === "string" ? o.heMacDinh : null,
    donViDt: o.donViDt === "m2" || o.donViDt === "ha" ? o.donViDt : "ca-hai",
    soLeM2: Math.round(trong(o.soLeM2, 0, 3, g.soLeM2)),
    soLeHa: Math.round(trong(o.soLeHa, 2, 6, g.soLeHa)),
    nen: (["ngoai-tuyen", "ve-tinh", "ban-do", "dia-hinh", "khong"] as const).find((n) => n === o.nen) ?? g.nen,
    netDay: trong(o.netDay, 0.5, 10, g.netDay),
    doDucNen: trong(o.doDucNen, 0, 1, g.doDucNen),
    hienNhan: bool("hienNhan"), nhanXa: bool("nhanXa"), tuBatXa: bool("tuBatXa"), hienTaiXuong: bool("hienTaiXuong"), mayYeu: bool("mayYeu"),
    moTepVao: o.moTepVao === "tab-nay" || o.moTepVao === "tab-moi" ? o.moTepVao : "hoi",
  };
}
let nho: CaiDat | null = null;
export function docCaiDat(): CaiDat {
  if (nho) return nho;
  try {
    nho = lamSachCaiDat(JSON.parse(globalThis.localStorage?.getItem(khoaRieng(KHOA)) ?? "{}"));
  } catch {
    nho = CAI_DAT_GOC;
  }
  return nho;
}
export function luuCaiDat(c: CaiDat): void {
  nho = lamSachCaiDat(c);
  localStorage.setItem(khoaRieng(KHOA), JSON.stringify(nho));
  window.dispatchEvent(new Event(SU_KIEN_CAI_DAT));
}

const so = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
/** Diện tích (m²) → chữ theo đơn vị đã chọn trong Cài đặt. */
export function chuDienTich(m2: number, c: CaiDat = docCaiDat()): string {
  const a = `${so(m2, c.soLeM2)} m²`, b = `${so(m2 / 10_000, c.soLeHa)} ha`;
  return c.donViDt === "m2" ? a : c.donViDt === "ha" ? b : `${a} (${b})`;
}
