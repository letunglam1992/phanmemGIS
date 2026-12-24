/**
 * Gói dữ liệu rừng theo xã (.gpmbrung) — dựng sẵn một lần từ bản đồ rừng MapInfo toàn tỉnh, nạp vào phần mềm bằng một nút,
 * sau đó bật/tắt từng xã (lớp Quy hoạch 3 loại rừng, lớp Hiện trạng rừng, ranh xã).
 *
 * Tệp .gpmbrung là ZIP (không nén lại): `chi-muc.json` + `xa/<ma>.bin` (mỗi xã một khối đã nén deflate).
 * Khối xã sau khi giải nén: "GRX1" | u32 độ dài JSON | JSON thuộc tính (theo cột) | dòng varint hình học.
 * Hình học: tọa độ bản đồ rừng gốc nằm đúng lưới 1 cm (kiểm từng điểm khi dựng gói — lệch là dừng), nên lưu số nguyên
 * cm, hiệu số liên tiếp, zigzag-varint: giải mã ra đúng giá trị gốc (n/100), không đơn giản hóa hình.
 * Thuộc tính: CHỈ các trường trong `TRUONG_GIU` (số hiệu lô, loại đất loại rừng, mã quy hoạch, diện tích…) —
 * không có tên chủ rừng, người nhận khoán, ngày sinh hay thông tin cá nhân nào khác.
 */
import { deflateSync, inflateSync, unzipSync, zipSync } from "fflate";
import { dienTichVanh, hinhTuPhan, type DoiTuong, type ToaDo } from "../kieu";
import { taoGon, taoKho } from "../hinh-gon";
import type { HeToaDo } from "../he-toa-do";

/** Trường được giữ trong gói (danh sách cho phép; trường nào không có ở đây thì không vào gói). */
export const TRUONG_GIU = [
  "nguon_stt", "tk", "khoanh", "lo_rs", "ddanh", "dtich", "MALDLR_23", "LDLR_23", "namtr", "captuoi",
  "MALR3_QD326", "malr3_QD3248", "nhom_3lr", "nhom_hien_trang", "xa", "huyen", "ty_le_ngoai_dv",
] as const;

export const NHOM_QUY_HOACH: Record<string, { nhan: string; mau: string }> = {
  A1: { nhan: "Rừng đặc dụng", mau: "#1b5e20" },
  A2: { nhan: "Rừng phòng hộ", mau: "#1565c0" },
  A3: { nhan: "Rừng sản xuất", mau: "#9ccc65" },
  NGOAI_QH: { nhan: "Ngoài quy hoạch 3 loại rừng (chỉ vẽ viền)", mau: "none" },
  CHO_KIEM_TRA: { nhan: "Chưa xác định (chờ kiểm tra)", mau: "#ff9800" },
};
export const NHOM_HIEN_TRANG: Record<string, { nhan: string; mau: string }> = {
  B1: { nhan: "Rừng tự nhiên", mau: "#2e7d32" },
  B2: { nhan: "Rừng trồng", mau: "#c6e43a" },
  CHUA_CO_RUNG: { nhan: "Chưa có rừng / đất khác (chỉ vẽ viền)", mau: "none" },
  CHO_KIEM_TRA: { nhan: "Chưa xác định (chờ kiểm tra)", mau: "#ffb74d" },
};

export interface XaTrongGoi {
  ma: string;
  ten: string;
  soLo: number;
  /** ha, cộng trường diện tích của bảng gốc */
  dienTich: number;
  tep: string;
  /** [E min, N min, E max, N max] theo hệ của gói */
  khung: [number, number, number, number];
}

/** Mô tả một lớp hiển thị của gói (gói phiên bản 2). Gói phiên bản 1 không có → hai lớp QH 3 loại rừng + Hiện trạng. */
export interface MoTaLopGoi {
  /** mã ngắn, dùng trong tenTep lớp: rung-xa:<mã xã>:<chủ đề>:<mã lớp> */
  ma: string;
  ten: string;
  /** tên ngắn hiện trên bảng lớp (kèm tên xã) */
  tenNgan: string;
  /** trường tô màu theo nhóm */
  truongMau: string;
  bang: Record<string, { nhan: string; mau: string }>;
  /** màu khi giá trị không có trong bảng (mặc định xám) */
  mauKhac?: string;
  /** trường ghép thành nhãn đối tượng (mặc định tk/khoanh/lo_rs) */
  truongNhan?: string[];
  doDucNen?: number;
  /** chỉ lấy đối tượng có `truong` thuộc `giaTri` (nguoc: không thuộc) — nhiều lớp dùng chung một khối dữ liệu xã */
  loc?: { truong: string; giaTri: (string | number)[]; nguoc?: boolean };
  /** hiện nhãn đối tượng khi phóng gần (mặc định tắt) */
  hienNhan?: boolean;
  /** gói ít đối tượng, hình nhỏ (mỏ khoáng sản): bản đồ cả tỉnh vẽ từ hình gốc ở mọi mức phóng, hình quá nhỏ thay bằng chấm */
  veChamNho?: boolean;
  /** lớp chỉ có đường hoặc điểm (tuyến điện, ký hiệu du lịch): không đưa vào bảng diện tích. Không ghi = vùng */
  hinh?: "duong" | "diem";
  /** lớp không được chọn sẵn ở bảng (người dùng tự tích) */
  macDinhTat?: boolean;
}

/** Lọc lô theo `loc` của lớp. */
export const locLo = (ds: LoRung[], l: MoTaLopGoi): LoRung[] =>
  l.loc ? ds.filter((x) => l.loc!.giaTri.includes(x.thuocTinh[l.loc!.truong] as string | number) !== !!l.loc!.nguoc) : ds;

export interface ChiMucGoiRung {
  loai: "du-lieu-rung-theo-xa";
  /** 3: gói có hình đường (cột "hinh" = "duong"), cần phần mềm từ 1.0.11 */
  phienBan: 1 | 2 | 3;
  /** chủ đề của gói; nạp nhiều gói khác chủ đề cùng lúc được. Không ghi = "rung-qh-ht" (gói phiên bản 1). */
  chuDe?: string;
  tenChuDe?: string;
  /** số ô lưới trên 1 m của tọa độ lưu (100 = cm, 1000 = mm). Không ghi = 100. */
  luoi?: number;
  /** sai số lớn nhất do đưa tọa độ về lưới (m); 0 = nguyên giá trị */
  saiSoLuoi?: number;
  lop?: MoTaLopGoi[];
  ngayTao: string;
  nguon: { tep: string; soBanGhi: number; ngayTach?: string };
  he: HeToaDo;
  moTaHe: string;
  canCuPhanNhom: string;
  quyTacGan: string;
  truong: string[];
  xa: XaTrongGoi[];
  ghiChu: string[];
}

export interface LoRung {
  /** các phần của lô (đa vùng); mỗi phần: vành ngoài + lỗ, mỗi vành giữ nguyên số điểm như nguồn. Vành một đỉnh = đối tượng điểm. */
  phan: ToaDo[][][];
  thuocTinh: Record<string, string | number>;
}

const CHU_KY = [0x47, 0x52, 0x58, 0x31]; // "GRX1"

class Ghi {
  b = new Uint8Array(1 << 16);
  n = 0;
  dam(k: number) {
    if (this.n + k <= this.b.length) return;
    let m = this.b.length * 2;
    while (m < this.n + k) m *= 2;
    const c = new Uint8Array(m);
    c.set(this.b.subarray(0, this.n));
    this.b = c;
  }
  uv(v: number) {
    this.dam(10);
    while (v >= 0x80) {
      this.b[this.n++] = (v % 0x80) | 0x80;
      v = Math.floor(v / 0x80);
    }
    this.b[this.n++] = v;
  }
  sv(v: number) {
    this.uv(v < 0 ? -2 * v - 1 : 2 * v);
  }
  byte(u8: Uint8Array) {
    this.dam(u8.length);
    this.b.set(u8, this.n);
    this.n += u8.length;
  }
}

/** Đổi tọa độ (m) sang số nguyên cm; ném lỗi nếu điểm không nằm đúng lưới 1 cm (để không âm thầm làm tròn). */
export function sangCm(v: number): number {
  const n = Math.round(v * 100);
  if (n / 100 !== v) throw new Error(`Tọa độ ${v} không nằm đúng lưới 1 cm — không đóng gói để tránh làm tròn số liệu gốc.`);
  return n;
}

/** Tùy chọn lưới khi mã hóa: mặc định 1 cm và bắt buộc đúng lưới; `lamTron` cho phép đưa về lưới, ghi sai số lớn nhất vào `saiSo.max`. */
export interface TuyChonLuoi {
  luoi?: number;
  lamTron?: boolean;
  saiSo?: { max: number };
}
function hamLuoi(tc: TuyChonLuoi): (v: number) => number {
  const k = tc.luoi ?? 100;
  if (!tc.lamTron) {
    if (k === 100) return sangCm;
    return (v) => {
      const n = Math.round(v * k);
      if (n / k !== v) throw new Error(`Tọa độ ${v} không nằm đúng lưới 1/${k} m — không đóng gói để tránh làm tròn số liệu gốc.`);
      return n;
    };
  }
  const ss = tc.saiSo ?? { max: 0 };
  return (v) => {
    const n = Math.round(v * k);
    const e = Math.abs(n / k - v);
    if (e > ss.max) ss.max = e;
    return n;
  };
}

/** Mã hóa các lô của một xã → khối đã nén. */
export function maHoaXa(dsLo: LoRung[], truong: string[], tc: TuyChonLuoi = {}): Uint8Array {
  const cot: Record<string, (string | number | null)[]> = {};
  for (const t of truong) cot[t] = dsLo.map((l) => (l.thuocTinh[t] ?? null) as string | number | null);
  const luoi = tc.luoi ?? 100;
  const sangLuoi = hamLuoi(tc);
  const json = new TextEncoder().encode(JSON.stringify({ soLo: dsLo.length, truong, cot, ...(luoi !== 100 ? { luoi } : {}) }));
  const g = new Ghi();
  g.byte(Uint8Array.from(CHU_KY));
  g.byte(new Uint8Array(new Uint32Array([json.length]).buffer));
  g.byte(json);
  let px = 0, py = 0;
  for (const l of dsLo) {
    g.uv(l.phan.length);
    for (const vanh of l.phan) {
      g.uv(vanh.length);
      for (const r of vanh) {
        g.uv(r.length);
        for (const [x, y] of r) {
          const cx = sangLuoi(x), cy = sangLuoi(y);
          g.sv(cx - px);
          g.sv(cy - py);
          px = cx;
          py = cy;
        }
      }
    }
  }
  return deflateSync(g.b.subarray(0, g.n), { level: 6 });
}

/** Giải mã khối xã → các lô. */
export function giaiMaXa(khoi: Uint8Array): LoRung[] {
  const b = inflateSync(khoi);
  if (CHU_KY.some((c, i) => b[i] !== c)) throw new Error("Khối dữ liệu xã không đúng định dạng (thiếu chữ ký GRX1).");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const dai = dv.getUint32(4, true);
  const { soLo, truong, cot, luoi = 100 } = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + dai))) as { soLo: number; truong: string[]; cot: Record<string, (string | number | null)[]>; luoi?: number };
  let p = 8 + dai;
  const uv = () => {
    let v = 0, nhan = 1, c: number;
    do {
      c = b[p++]!;
      v += (c & 0x7f) * nhan;
      nhan *= 0x80;
    } while (c & 0x80);
    return v;
  };
  const sv = () => {
    const u = uv();
    return u % 2 ? -(u + 1) / 2 : u / 2;
  };
  let px = 0, py = 0;
  const ra: LoRung[] = [];
  for (let i = 0; i < soLo; i++) {
    const phan: ToaDo[][][] = [];
    const np = uv();
    for (let a = 0; a < np; a++) {
      const vanh: ToaDo[][] = [];
      const nv = uv();
      for (let v = 0; v < nv; v++) {
        const n = uv();
        const r: ToaDo[] = new Array(n);
        for (let k = 0; k < n; k++) {
          px += sv();
          py += sv();
          r[k] = [px / luoi, py / luoi];
        }
        vanh.push(r);
      }
      phan.push(vanh);
    }
    const thuocTinh: Record<string, string | number> = {};
    for (const t of truong) {
      const v = cot[t]![i];
      if (v !== null && v !== undefined) thuocTinh[t] = v;
    }
    ra.push({ phan, thuocTinh });
  }
  if (p !== b.length) throw new Error("Khối dữ liệu xã thừa/thiếu byte — gói có thể bị hỏng.");
  return ra;
}

/** Hình của một xã ở dạng mảng phẳng (để vẽ nhanh, không tạo mảng con cho từng đỉnh). Cùng dữ liệu với `giaiMaXa`. */
export interface XaPhang {
  soLo: number;
  /** x, y xen kẽ, theo hệ của gói */
  toaDo: Float64Array;
  /** vành j chiếm toaDo[(j ? ketThuc[j-1] : 0) .. ketThuc[j]) */
  ketThuc: Uint32Array;
  /** lô i có các vành loDau[i] .. loDau[i+1]-1 (mọi phần, vành ngoài lẫn lỗ: tô theo luật chẵn lẻ) */
  loDau: Uint32Array;
  /** vành j là vành ngoài (mở đầu một phần), không phải lỗ */
  vanhNgoai: boolean[];
  cot: Record<string, (string | number | null)[]>;
  truong: string[];
}
export function giaiMaPhang(khoi: Uint8Array): XaPhang {
  const b = inflateSync(khoi);
  if (CHU_KY.some((c, i) => b[i] !== c)) throw new Error("Khối dữ liệu xã không đúng định dạng (thiếu chữ ký GRX1).");
  const dai = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(4, true);
  const { soLo, truong, cot, luoi = 100 } = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + dai))) as { soLo: number; truong: string[]; cot: XaPhang["cot"]; luoi?: number };
  let p = 8 + dai, n = 0, px = 0, py = 0;
  // mỗi đỉnh ít nhất 2 byte → số byte còn lại là cận trên của số tọa độ
  const toaDo = new Float64Array(b.length - p), ketThuc: number[] = [], vanhNgoai: boolean[] = [], loDau = new Uint32Array(soLo + 1);
  const uv = () => {
    let v = 0, nhan = 1, c: number;
    do {
      c = b[p++]!;
      v += (c & 0x7f) * nhan;
      nhan *= 0x80;
    } while (c & 0x80);
    return v;
  };
  const sv = () => {
    const u = uv();
    return u % 2 ? -(u + 1) / 2 : u / 2;
  };
  for (let i = 0; i < soLo; i++) {
    loDau[i] = ketThuc.length;
    for (let np = uv(); np > 0; np--)
      for (let nv = uv(), dau = true; nv > 0; nv--, dau = false) {
        vanhNgoai.push(dau);
        for (let k = uv(); k > 0; k--) {
          px += sv();
          py += sv();
          toaDo[n++] = px / luoi;
          toaDo[n++] = py / luoi;
        }
        ketThuc.push(n);
      }
  }
  loDau[soLo] = ketThuc.length;
  if (p !== b.length) throw new Error("Khối dữ liệu xã thừa/thiếu byte — gói có thể bị hỏng.");
  return { soLo, toaDo: toaDo.slice(0, n), ketThuc: Uint32Array.from(ketThuc), loDau, vanhNgoai, cot, truong };
}

/** Bỏ điểm cuối lặp điểm đầu (quy ước DoiTuong vùng). */
const boLap = (r: ToaDo[]): ToaDo[] => (r.length > 1 && r[0]![0] === r[r.length - 1]![0] && r[0]![1] === r[r.length - 1]![1] ? r.slice(0, -1) : r);

/** Lô là một điểm (điểm mỏ chưa khép được vùng) → tọa độ điểm. */
export const diemCuaLo = (l: LoRung): ToaDo | null => (l.phan.length === 1 && l.phan[0]!.length === 1 && l.phan[0]![0]!.length === 1 ? l.phan[0]![0]![0]! : null);

/** Gói phiên bản 3: lô là đường nét (tuyến điện, đường bộ): các vành là các đoạn đường hở, không khép, không có diện tích. */
export const COT_HINH = "hinh";
export const HINH_DUONG = "duong";
export const laDuong = (l: LoRung): boolean => l.thuocTinh[COT_HINH] === HINH_DUONG;
/** Gói lập cho phần mềm mới hơn: từ chối thay vì vẽ sai. */
export function kiemPhienBanGoi(c: ChiMucGoiRung): void {
  if (!(c.phienBan <= 3)) throw new Error("Gói này cần bản phần mềm mới hơn. Cập nhật phần mềm rồi nạp lại.");
}

/** Lô → đối tượng vùng (hoặc điểm, đường) của phần mềm; vùng nhiều phần là một đối tượng. */
export function loSangDoiTuong(dsLo: LoRung[], tienTo: string, truongNhan: string[] = ["tk", "khoanh", "lo_rs"]): DoiTuong[] {
  const ra: DoiTuong[] = [];
  dsLo.forEach((l, i) => {
    const nhan = truongNhan.map((t) => l.thuocTinh[t]).filter((v) => v !== undefined && v !== "").join("/");
    const diem = diemCuaLo(l);
    if (diem) return void ra.push({ id: `${tienTo}-${i}`, loai: "diem", toaDo: [diem], thuocTinh: { ...l.thuocTinh }, ...(nhan ? { nhan } : {}) });
    if (laDuong(l)) {
      const doan = l.phan.flatMap((v) => v).filter((r) => r.length >= 2);
      doan.forEach((r, k) => ra.push({ id: `${tienTo}-${i}${k ? `-${k}` : ""}`, loai: "duong", toaDo: r, thuocTinh: { ...l.thuocTinh }, ...(nhan ? { nhan } : {}) }));
      return;
    }
    const phan = l.phan.filter((v) => v[0] && v[0].length >= 3).map((v) => ({ ngoai: boLap(v[0]!), lo: v.slice(1).map(boLap) }));
    if (phan.length) ra.push({ id: `${tienTo}-${i}`, loai: "vung", ...hinhTuPhan(phan), thuocTinh: { ...l.thuocTinh }, ...(nhan ? { nhan } : {}) });
  });
  return ra;
}

/**
 * Các lớp của một xã ở dạng gọn, cùng nội dung với `loSangDoiTuong(locLo(giaiMaXa(khoi), l), …)`: các lớp của một gói dùng chung một kho tọa độ
 * và chung thuộc tính nên thêm lớp không tốn thêm bộ nhớ hình.
 */
export function lopXaGon(khoi: Uint8Array, lop: { l: MoTaLopGoi; tienTo: string }[]): DoiTuong[][] {
  const x = giaiMaPhang(khoi), t = x.toaDo;
  const so = new Float64Array(t.length), dau: number[] = [0];
  let p = 0;
  const them = (j: number, bo: boolean) => {
    const a = j ? x.ketThuc[j - 1]! : 0;
    let b = x.ketThuc[j]!;
    if (bo && b - a > 2 && t[a] === t[b - 2] && t[a + 1] === t[b - 1]) b -= 2;
    so.set(t.subarray(a, b), p);
    p += b - a;
    dau.push(p);
  };
  const dai = (j: number) => (x.ketThuc[j]! - (j ? x.ketThuc[j - 1]! : 0)) / 2;
  const dtVanh = (j: number) => {
    const a = j ? x.ketThuc[j - 1]! : 0, b = x.ketThuc[j]!, r: ToaDo[] = [];
    for (let q = a; q < b; q += 2) r.push([t[q]!, t[q + 1]!]);
    return dienTichVanh(boLap(r));
  };
  type Muc = { loai: DoiTuong["loai"]; v: number; lo: number; phan?: number[] };
  const thuocTinh: Record<string, string | number>[] = [], hinh: Muc[][] = [];
  for (let i = 0; i < x.soLo; i++) {
    const tt: Record<string, string | number> = {};
    for (const k of x.truong) {
      const v = x.cot[k]![i];
      if (v !== null && v !== undefined) tt[k] = v;
    }
    thuocTinh.push(tt);
    const v0 = x.loDau[i]!, v1 = x.loDau[i + 1]!, ra: Muc[] = [];
    hinh.push(ra);
    if (v1 - v0 === 1 && dai(v0) === 1) {
      ra.push({ loai: "diem", v: dau.length - 1, lo: 0 });
      them(v0, false);
      continue;
    }
    if (tt[COT_HINH] === HINH_DUONG) {
      for (let j = v0; j < v1; j++) if (dai(j) >= 2) ra.push({ loai: "duong", v: dau.length - 1, lo: 0 }), them(j, false);
      continue;
    }
    let phan: number[][] = [];
    for (let j = v0; j < v1; j++) x.vanhNgoai[j] ? phan.push([j]) : phan[phan.length - 1]!.push(j);
    phan = phan.filter((v) => dai(v[0]!) >= 3);
    if (!phan.length) continue;
    if (phan.length > 1) phan = phan.map((v) => ({ v, s: dtVanh(v[0]!) })).sort((a, b) => b.s - a.s).map((z) => z.v);
    ra.push({ loai: "vung", v: dau.length - 1, lo: phan[0]!.length - 1, ...(phan.length > 1 ? { phan: phan.slice(1).map((v) => v.length - 1) } : {}) });
    for (const v of phan) for (const j of v) them(j, true);
  }
  const k = taoKho(so.slice(0, p), Uint32Array.from(dau));
  return lop.map(({ l, tienTo }) => {
    const nhanTheo = l.truongNhan ?? ["tk", "khoanh", "lo_rs"], ra: DoiTuong[] = [];
    let i = -1;
    thuocTinh.forEach((tt, q) => {
      if (l.loc && l.loc.giaTri.includes(tt[l.loc.truong] as string | number) === !!l.loc.nguoc) return;
      i++;
      const nhan = nhanTheo.map((f) => tt[f]).filter((v) => v !== undefined && v !== "").join("/");
      hinh[q]!.forEach((h, n) => ra.push(taoGon({ id: `${tienTo}-${i}${n ? `-${n}` : ""}`, loai: h.loai, thuocTinh: tt, ...(nhan ? { nhan } : {}) }, { k, v: h.v, lo: h.lo, ...(h.phan ? { phan: h.phan } : {}) })));
    });
    return ra;
  });
}

export const CHU_DE_MAC_DINH = "rung-qh-ht";
export const chuDeCua = (c: ChiMucGoiRung) => c.chuDe ?? CHU_DE_MAC_DINH;

/** Các lớp của gói; gói phiên bản 1 → QH 3 loại rừng + Hiện trạng rừng (mã qh, ht như trước). */
/** Chữ trên bản vẽ là cặp tọa độ ("448306.61,2368109.50", "xy=474800.83,2378584.66"), không phải tên hay loại đất. */
export const laNhanToaDo = (s: string) => /^\s*(xy\s*=\s*)?\d{5,7}([.,]\d+)?\s*[,;\s]\s*\d{6,7}([.,]\d+)?\s*$/i.test(s);
const TIEN_NHAN = " — nhãn thường gặp: ";
/** Chú giải của gói đã phát hành còn lẫn nhãn tọa độ: bỏ nhãn đó khi hiển thị. */
export function sachNhanToaDo(nhan: string): string {
  const [dau, duoi] = nhan.split(TIEN_NHAN);
  if (!duoi) return nhan;
  const giu = duoi.split("; ").filter((s) => !laNhanToaDo(s));
  return giu.length ? dau + TIEN_NHAN + giu.join("; ") : dau!;
}
const lopDaSach = new WeakMap<MoTaLopGoi[], MoTaLopGoi[]>();
export function lopCuaGoi(c: ChiMucGoiRung): MoTaLopGoi[] {
  if (c.lop?.length) {
    let r = lopDaSach.get(c.lop);
    if (!r) lopDaSach.set(c.lop, (r = c.lop.map((l) => (Object.values(l.bang).some((v) => sachNhanToaDo(v.nhan) !== v.nhan) ? { ...l, bang: Object.fromEntries(Object.entries(l.bang).map(([k, v]) => [k, { ...v, nhan: sachNhanToaDo(v.nhan) }])) } : l))));
    return r;
  }
  return [
    { ma: "qh", ten: "Quy hoạch 3 loại rừng", tenNgan: "QH 3 loại rừng", truongMau: "nhom_3lr", bang: NHOM_QUY_HOACH },
    { ma: "ht", ten: "Hiện trạng rừng", tenNgan: "Hiện trạng rừng", truongMau: "nhom_hien_trang", bang: NHOM_HIEN_TRANG },
  ];
}

/** Đóng gói: chỉ mục + khối từng xã → bytes .gpmbrung (ZIP lưu thẳng, khối đã nén sẵn). */
export function dongGoi(chiMuc: ChiMucGoiRung, khoi: Record<string, Uint8Array>): Uint8Array {
  const tep: Record<string, [Uint8Array, { level: 0 }]> = { "chi-muc.json": [new TextEncoder().encode(JSON.stringify(chiMuc, null, 1)), { level: 0 }] };
  for (const [ten, b] of Object.entries(khoi)) tep[ten] = [b, { level: 0 }];
  return zipSync(tep);
}

/** Mở gói .gpmbrung → chỉ mục + khối từng xã (chưa giải mã). Kiểm định dạng và đủ tệp. */
export function moGoi(u8: Uint8Array): { chiMuc: ChiMucGoiRung; khoi: Record<string, Uint8Array> } {
  let t: Record<string, Uint8Array>;
  try {
    t = unzipSync(u8);
  } catch {
    throw new Error("Tệp không phải gói dữ liệu rừng .gpmbrung (không đọc được ZIP).");
  }
  const cm = t["chi-muc.json"];
  if (!cm) throw new Error("Gói thiếu chi-muc.json.");
  const chiMuc = JSON.parse(new TextDecoder().decode(cm)) as ChiMucGoiRung;
  if (chiMuc.loai !== "du-lieu-rung-theo-xa") throw new Error("chi-muc.json không phải gói dữ liệu rừng theo xã.");
  kiemPhienBanGoi(chiMuc);
  const thieu = chiMuc.xa.filter((x) => !t[x.tep]).map((x) => x.ten);
  if (thieu.length) throw new Error(`Gói thiếu dữ liệu của ${thieu.length} xã: ${thieu.slice(0, 5).join(", ")}…`);
  const khoi: Record<string, Uint8Array> = {};
  for (const x of chiMuc.xa) khoi[x.ma] = t[x.tep]!;
  return { chiMuc, khoi };
}
