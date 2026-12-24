/**
 * Trang in bản đồ (PDF A4–A0) đúng tỷ lệ: khung, lưới tọa độ, mũi tên Bắc, thước tỷ lệ, chú giải, khung tên.
 * Nét, vùng, chữ là vector; chỉ ảnh nền (nếu chọn) là ảnh. 1 mm trên giấy = `tyLe` mm trên MẶT PHẲNG CHIẾU của hệ đã chọn —
 * mọi lớp được đổi sang hệ đó trên bản sao, dữ liệu gốc không đổi.
 * Đơn vị trong tệp này: giấy tính bằng mm, gốc ở góc dưới trái; đổi ra pt khi ghi PDF.
 */
import { PDFDocument, rgb, drawObject, popGraphicsState, pushGraphicsState, setLineWidth, setStrokingRgbColor, setTextRenderingMode, type PDFFont, type PDFPage, type PDFRef } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { vanhCua, type DoiTuong, type LopDuLieu, type ToaDo } from "../kieu";
import { hamDoi, laHeDiaLy, tenHe, type HeToaDo } from "../he-toa-do";
import { diemTrongVung } from "../phan-tich/hinh-hoc";

export const KHO_GIAY = { A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841], A0: [841, 1189] } as const;
export type KhoGiay = keyof typeof KHO_GIAY;
/** Hệ số cỡ chữ, bề rộng bảng theo khổ giấy. */
const HE_SO: Record<KhoGiay, number> = { A4: 1, A3: 1.15, A2: 1.4, A1: 1.7, A0: 2 };
export const MM = 72 / 25.4;

export interface KhungTen {
  donVi: string;
  duAn: string;
  nguoiLap: string;
  nguoiKiem: string;
  ngay: string;
  ghiChu: string;
}
export interface TuyChonIn {
  kho: KhoGiay;
  ngang: boolean;
  tyLe: number;
  /** Tâm khung bản đồ [Đông, Bắc] trong `he`. */
  tam: ToaDo;
  he: HeToaDo;
  tieuDe: string;
  /** Khoảng lưới tọa độ (m); 0 = không vẽ, null = tự chọn. */
  luoi: number | null;
  nhan: boolean;
  /** cỡ chữ nhãn khi vẽ ảnh cho Word (pt trên khổ gốc; mặc định 6,5) */
  coNhanAnh?: number;
  chuGiai: boolean;
  khungTen: KhungTen;
}
interface O { x: number; y: number; w: number; h: number }
export interface BoCuc { W: number; H: number; k: number; khung: O; bang: O; tieuDeY: number }

export function boCuc(tc: Pick<TuyChonIn, "kho" | "ngang">): BoCuc {
  const [a, b] = KHO_GIAY[tc.kho];
  const [W, H] = tc.ngang ? [b, a] : [a, b];
  const k = HE_SO[tc.kho];
  // lề giấy + chỗ ghi số lưới quanh khung
  const le = 7 * k, so = 4.5 * k, tieuDe = 12 * k;
  const trai = le + so, duoi = le + so, tren = H - le - tieuDe - so, phai = W - le;
  if (tc.ngang) {
    const rb = 62 * k;
    const khung = { x: trai, y: duoi, w: phai - rb - 3 * k - so - trai, h: tren - duoi };
    return { W, H, k, khung, bang: { x: phai - rb, y: le, w: rb, h: H - le * 2 - tieuDe }, tieuDeY: H - le - 7 * k };
  }
  const cb = 58 * k;
  const khung = { x: trai, y: duoi + cb + 3 * k, w: phai - so - trai, h: tren - duoi - cb - 3 * k };
  return { W, H, k, khung, bang: { x: le, y: le, w: W - le * 2, h: cb }, tieuDeY: H - le - 7 * k };
}

/** Phạm vi thực địa của khung [E min, N min, E max, N max]. */
export function phamViKhung(tc: Pick<TuyChonIn, "kho" | "ngang" | "tyLe" | "tam">): [number, number, number, number] {
  const { khung } = boCuc(tc), m = tc.tyLe / 1000;
  const [e, n] = tc.tam, w = (khung.w * m) / 2, h = (khung.h * m) / 2;
  return [e - w, n - h, e + w, n + h];
}

const TY_LE = [100, 200, 250, 500, 1000, 1500, 2000, 2500, 5000, 10_000, 15_000, 20_000, 25_000, 50_000, 100_000, 150_000, 200_000, 250_000, 500_000, 1_000_000];
export const TY_LE_CHUAN = TY_LE.filter((t) => t !== 250 && t !== 1500);
/** Tỷ lệ chuẩn lớn nhất mà phạm vi `pv` vẫn nằm trọn trong khung. */
export function tyLeVua(pv: [number, number, number, number], kho: KhoGiay, ngang: boolean): number {
  const { khung } = boCuc({ kho, ngang });
  const can = Math.max((pv[2] - pv[0]) / khung.w, (pv[3] - pv[1]) / khung.h) * 1000 * 1.04;
  return TY_LE_CHUAN.find((t) => t >= can) ?? Math.ceil(can / 100_000) * 100_000;
}
/** Số tròn 1–2–5×10ⁿ không nhỏ hơn v. */
export function soTron(v: number): number {
  const m = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 5, 10].find((x) => x * m >= v * (1 - 1e-9)) ?? 10) * m;
}
export const luoiTuDong = (tyLe: number, k: number) => soTron((tyLe * 35 * k) / 1000);

/* ------------------------------------------------------------------ chuẩn bị hình */
interface HinhIn {
  loai: DoiTuong["loai"];
  /** vành/đường, tọa độ giấy (mm) */
  v: ToaDo[][];
  nhom: number;
  nhan?: { t: string; p: ToaDo };
}
export interface KieuIn { mau: string; doDuc: number; doDucNen: number; net: number; kieuNet: "lien" | "dut" | "cham"; co: number }
export interface LopIn { ten: string; nhom: (KieuIn & { ten: string })[]; hinh: HinhIn[]; theoMau: boolean }

const BOT = 0.03; // mm: bỏ đỉnh cách đỉnh vừa giữ dưới 0,03 mm giấy (nhỏ hơn một chấm của máy in 600 dpi, 0,042 mm); chỉ ở trang in

/** Đưa các lớp đang hiện về mm giấy, bỏ đối tượng ngoài khung. */
/** `bot`: mm giấy; hình xem trước dùng bước thưa hơn (nhỏ hơn một điểm màn hình) cho nhẹ. */
export function chuanBiIn(dsLop: LopDuLieu[], tc: TuyChonIn, bot = BOT): { lop: LopIn[]; canhBao: string[]; soDoiTuong: number; soNgoai: number } {
  if (laHeDiaLy(tc.he)) throw new Error("Trang in cần hệ phẳng (mét) — chọn Hệ làm việc là VN-2000 hoặc UTM.");
  if (!(tc.tyLe > 0) || !Number.isFinite(tc.tyLe)) throw new Error("Tỷ lệ in không hợp lệ.");
  const { khung } = boCuc(tc), pv = phamViKhung(tc), m = 1000 / tc.tyLe;
  const canhBao: string[] = [], lop: LopIn[] = [];
  let soDoiTuong = 0, soNgoai = 0;
  for (const l of dsLop) {
    if (!l.hien || !l.doiTuong.length) continue;
    if (!l.he) {
      canhBao.push(`Lớp "${l.ten}" chưa khai báo hệ tọa độ — không đưa vào bản in.`);
      continue;
    }
    const f = hamDoi(l.he, tc.he), k = l.kieu, mt = k.mauTheo;
    const ra: LopIn = { ten: l.ten, nhom: [], hinh: [], theoMau: !!mt };
    const chiSo = new Map<string, number>();
    const layNhom = (d: DoiTuong) => {
      const gt = mt ? String(d.thuocTinh[mt.truong] ?? "") : "";
      const khoa = mt ? (gt in mt.bang ? gt : "\u0000khac") : "";
      let i = chiSo.get(khoa);
      if (i === undefined) {
        i = ra.nhom.push({ ten: mt ? (gt in mt.bang ? (mt.nhan?.[gt] ?? (gt || "(trống)")) : "Khác") : l.ten, mau: mt ? (mt.bang[gt] ?? mt.khac ?? k.mau) : k.mau, doDuc: k.doDuc, doDucNen: k.doDucNen, net: k.netDay, kieuNet: k.kieuNet, co: k.coKyHieu }) - 1;
        chiSo.set(khoa, i);
      }
      return i;
    };
    for (const d of l.doiTuong) {
      soDoiTuong++;
      const vg = vanhCua(d).map((v) => v.map(f)), goc = vg[0]!;
      let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
      for (const v of vg) for (const [x, y] of v) (a = Math.min(a, x)), (b = Math.min(b, y)), (c = Math.max(c, x)), (e = Math.max(e, y));
      if (!(c >= pv[0] && a <= pv[2] && e >= pv[1] && b <= pv[3])) {
        soNgoai++;
        continue;
      }
      const giay = ([x, y]: ToaDo): ToaDo => [khung.x + (x - pv[0]) * m, khung.y + (y - pv[1]) * m];
      const gon = (v: ToaDo[], b = bot): ToaDo[] => {
        const r: ToaDo[] = [];
        for (const t of v) {
          const p = giay(t), q = r[r.length - 1];
          if (!q || Math.abs(p[0] - q[0]) > b || Math.abs(p[1] - q[1]) > b) r.push(p);
        }
        return r.length < 3 && b > BOT ? gon(v, BOT) : r;
      };
      const vung = d.loai === "vung";
      const v = d.loai === "diem" || d.loai === "chu" ? [[giay(goc[0]!)]] : vung ? vg.map((r) => gon(r)) : [gon(goc)];
      const h: HinhIn = { loai: d.loai, v, nhom: layNhom(d) };
      if (d.nhan && (d.loai === "chu" || (tc.nhan && k.hienNhan))) {
        const p = vung ? diemTrongVung(v[0]!, v.slice(1), [khung.x, khung.y, khung.x + khung.w, khung.y + khung.h]) : d.loai === "duong" ? giuaDuong(v[0]!) : v[0]![0]!;
        if (p) h.nhan = { t: d.nhan.replace(/\s+/g, " "), p };
      }
      ra.hinh.push(h);
    }
    if (ra.hinh.length) lop.push(ra);
  }
  if (soNgoai) canhBao.push(`${soNgoai.toLocaleString("vi-VN")} / ${soDoiTuong.toLocaleString("vi-VN")} đối tượng nằm hoàn toàn ngoài khung in.`);
  return { lop, canhBao, soDoiTuong, soNgoai };
}

function giuaDuong(v: ToaDo[]): ToaDo | null {
  let tong = 0;
  for (let i = 1; i < v.length; i++) tong += Math.hypot(v[i]![0] - v[i - 1]![0], v[i]![1] - v[i - 1]![1]);
  let con = tong / 2;
  for (let i = 1; i < v.length; i++) {
    const d = Math.hypot(v[i]![0] - v[i - 1]![0], v[i]![1] - v[i - 1]![1]);
    if (d >= con && d > 0) return [v[i - 1]![0] + ((v[i]![0] - v[i - 1]![0]) * con) / d, v[i - 1]![1] + ((v[i]![1] - v[i - 1]![1]) * con) / d];
    con -= d;
  }
  return v[0] ?? null;
}

/** Chọn nhãn không đè nhau (thứ tự lớp trên trước); chữ của bản vẽ gốc luôn vẽ. */
export function locNhan(lop: LopIn[], khung: O, rong: (s: string) => number, cao: number): { nhan: { t: string; p: ToaDo; mau: string }[]; boQua: number } {
  const o = 5, luoi = new Map<string, [number, number, number, number][]>(), nhan: { t: string; p: ToaDo; mau: string }[] = [];
  let boQua = 0;
  for (const l of [...lop].reverse())
    for (const h of l.hinh) {
      if (!h.nhan) continue;
      const [x, y] = h.nhan.p;
      if (x < khung.x || y < khung.y || x > khung.x + khung.w || y > khung.y + khung.h) continue;
      const w = rong(h.nhan.t), b: [number, number, number, number] = [x - w / 2, y - cao / 2, x + w / 2, y + cao / 2];
      const o4: string[] = [];
      for (let i = Math.floor(b[0] / o); i <= Math.floor(b[2] / o); i++) for (let j = Math.floor(b[1] / o); j <= Math.floor(b[3] / o); j++) o4.push(`${i},${j}`);
      const dung = o4.some((q) => luoi.get(q)?.some((c) => c[0] < b[2] && c[2] > b[0] && c[1] < b[3] && c[3] > b[1]));
      if (dung && h.loai !== "chu") {
        boQua++;
        continue;
      }
      for (const q of o4) (luoi.get(q) ?? luoi.set(q, []).get(q)!).push(b);
      nhan.push({ t: h.nhan.t, p: [x, h.loai === "diem" ? y + cao * 0.9 : y], mau: h.loai === "chu" && l.nhom[h.nhom]!.mau !== "none" ? l.nhom[h.nhom]!.mau : "#000000" });
    }
  return { nhan, boQua };
}

/** Mục chú giải: gộp các lớp cùng loại của nhiều xã ("QH 3 loại rừng · Mường La", "… · Bắc Yên") thành một nhóm. */
export function mucChuGiai(lop: LopIn[]): { nhom: string | null; muc: { ten: string; loai: "vung" | "duong" | "diem"; k: KieuIn }[] }[] {
  const ra: ReturnType<typeof mucChuGiai> = [], don: ReturnType<typeof mucChuGiai>[number] = { nhom: null, muc: [] };
  for (const l of [...lop].reverse()) {
    const coHinh = l.hinh.filter((h) => h.loai !== "chu");
    if (!coHinh.length) continue;
    const loaiCua = new Map<number, "vung" | "duong" | "diem">();
    for (const h of coHinh) if (!loaiCua.has(h.nhom) || h.loai === "vung") loaiCua.set(h.nhom, h.loai as "vung");
    if (!l.theoMau) {
      don.muc.push({ ten: l.ten, loai: loaiCua.get(0)!, k: l.nhom[0]! });
      continue;
    }
    const ten = l.ten.split(" · ")[0]!;
    let n = ra.find((x) => x.nhom === ten);
    if (!n) ra.push((n = { nhom: ten, muc: [] }));
    l.nhom.forEach((k, i) => loaiCua.has(i) && !n!.muc.some((x) => x.ten === k.ten && x.k.mau === k.mau) && n!.muc.push({ ten: k.ten, loai: loaiCua.get(i)!, k }));
  }
  return don.muc.length ? [don, ...ra] : ra;
}

/* ------------------------------------------------------------------ ghi PDF */
const mau3 = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(n) ? [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [0, 0, 0];
};
const PT_PX = 0.4; // nét 1 px trên màn hình → 0,4 pt trên giấy
const s3 = (v: number) => (Math.round(v * MM * 1000) / 1000).toString();
const soM = (v: number) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
export const soTyLe = (t: number) => `1:${t.toLocaleString("vi-VN")}`;

function duongCheo(h: HinhIn): string {
  let s = "";
  for (const v of h.v) {
    if (!v.length) continue;
    s += `${s3(v[0]![0])} ${s3(v[0]![1])} m\n`;
    for (let i = 1; i < v.length; i++) s += `${s3(v[i]![0])} ${s3(v[i]![1])} l\n`;
    if (h.loai === "vung") s += "h\n";
  }
  return s;
}

export interface AnhNenIn {
  u8: Uint8Array;
  loai: "jpg" | "png";
  ghiNguon: string;
  /** chú giải của các lớp nằm sẵn trong ảnh (bản đồ 75 xã) */
  chuGiai?: { nhom: string; muc: { ten: string; loai: "vung" | "duong" | "diem"; mau: string; doDuc: number }[] }[];
}

export async function xuatBanIn(dsLop: LopDuLieu[], tc: TuyChonIn, phong: { thuong: Uint8Array; dam: Uint8Array }, anhNen: AnhNenIn | null): Promise<{ pdf: Uint8Array; canhBao: string[] }> {
  const cb = chuanBiIn(dsLop, tc), bc = boCuc(tc), { k, khung, bang } = bc, pv = phamViKhung(tc);
  const canhBao = [...cb.canhBao];
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const f = await pdf.embedFont(phong.thuong, { subset: true }), fb = await pdf.embedFont(phong.dam, { subset: true });
  pdf.setTitle(tc.tieuDe || tc.khungTen.duAn || "Bản đồ");
  pdf.setCreator("GIS Sơn La");
  let page: PDFPage = pdf.addPage([bc.W * MM, bc.H * MM]);
  const den = rgb(0, 0, 0);
  const rongChu = (s: string, co: number, ph: PDFFont = f) => ph.widthOfTextAtSize(s, co) / MM;
  const chu = (s: string, x: number, y: number, co: number, o: { ph?: PDFFont; mau?: ReturnType<typeof rgb>; giua?: boolean; phai?: boolean } = {}) => {
    const w = o.giua || o.phai ? rongChu(s, co, o.ph) : 0;
    page.drawText(s, { x: (x - (o.giua ? w / 2 : o.phai ? w : 0)) * MM, y: y * MM, size: co, font: o.ph ?? f, color: o.mau ?? den });
  };
  const ngat = (s: string, co: number, w: number, ph: PDFFont = f): string[] => {
    const ra: string[] = [];
    let cur = "";
    for (let t of s.split(/\s+/).filter(Boolean)) {
      while (rongChu(t, co, ph) > w && t.length > 1) {
        let n = t.length - 1;
        while (n > 1 && rongChu(t.slice(0, n), co, ph) > w) n--;
        if (cur) ra.push(cur), (cur = "");
        ra.push(t.slice(0, n));
        t = t.slice(n);
      }
      const thu = cur ? `${cur} ${t}` : t;
      if (rongChu(thu, co, ph) > w && cur) ra.push(cur), (cur = t);
      else cur = thu;
    }
    if (cur) ra.push(cur);
    return ra;
  };
  const net = (x1: number, y1: number, x2: number, y2: number, day = 0.4, mau = den, opacity = 1) => page.drawLine({ start: { x: x1 * MM, y: y1 * MM }, end: { x: x2 * MM, y: y2 * MM }, thickness: day, color: mau, opacity });
  const hcn = (o: O, day = 0.4) => page.drawRectangle({ x: o.x * MM, y: o.y * MM, width: o.w * MM, height: o.h * MM, borderWidth: day, borderColor: den });

  /* ----- nội dung bản đồ: một form XObject cắt theo khung */
  if (anhNen) {
    const img = anhNen.loai === "jpg" ? await pdf.embedJpg(anhNen.u8) : await pdf.embedPng(anhNen.u8);
    page.drawImage(img, { x: khung.x * MM, y: khung.y * MM, width: khung.w * MM, height: khung.h * MM });
  }
  const gs = new Map<string, { ten: string; ref: PDFRef }>();
  const trangThai = (nen: number, vien: number) => {
    const khoa = `${nen.toFixed(2)}|${vien.toFixed(2)}`;
    let g = gs.get(khoa);
    if (!g) gs.set(khoa, (g = { ten: `G${gs.size}`, ref: pdf.context.register(pdf.context.obj({ Type: "ExtGState", ca: Number(nen.toFixed(2)), CA: Number(vien.toFixed(2)) })) }));
    return g.ten;
  };
  const gomNet = (kieu: KieuIn) => {
    const day = Math.max(0.15, kieu.net * PT_PX) * Math.sqrt(k);
    return `${day.toFixed(3)} w ${kieu.kieuNet === "dut" ? `[${(day * 5).toFixed(2)} ${(day * 3).toFixed(2)}]` : kieu.kieuNet === "cham" ? `[${day.toFixed(2)} ${(day * 2.5).toFixed(2)}]` : "[]"} 0 d\n`;
  };
  const rg = (m: string, op: string) => `${mau3(m).map((v) => v.toFixed(3)).join(" ")} ${op}\n`;
  const kyHieu = (loai: HinhIn["loai"], kieu: KieuIn): string => {
    if (kieu.mau === "none") return `/${trangThai(0, 1)} gs 0.55 0.55 0.55 RG 0.15 w [] 0 d\n`;
    return `/${trangThai(loai === "vung" ? kieu.doDucNen : kieu.doDuc, kieu.doDuc)} gs ${rg(kieu.mau, "RG")}${rg(kieu.mau, "rg")}${gomNet(kieu)}`;
  };
  const cham = (x: number, y: number, r: number) => {
    const c = r * 0.5523, p = (a: number, b: number) => `${s3(x + a)} ${s3(y + b)}`;
    return `${p(r, 0)} m ${p(r, c)} ${p(c, r)} ${p(0, r)} c ${p(-c, r)} ${p(-r, c)} ${p(-r, 0)} c ${p(-r, -c)} ${p(-c, -r)} ${p(0, -r)} c ${p(c, -r)} ${p(r, -c)} ${p(r, 0)} c b\n`;
  };
  const phepVe = (h: HinhIn, kieu: KieuIn) =>
    h.loai === "diem" ? cham(h.v[0]![0]![0], h.v[0]![0]![1], kieu.co * 0.13 * Math.sqrt(k)) : h.loai === "duong" ? `${duongCheo(h)}S\n` : `${duongCheo(h)}${kieu.mau === "none" ? "S" : kieu.doDucNen > 0 ? "B*" : "S"}\n`;
  const veForm = (nd: string[], o: O) => {
    const than = nd.join("");
    const gsDict = pdf.context.obj(Object.fromEntries([...gs.values()].map((g) => [g.ten, g.ref])));
    const xo = pdf.context.flateStream(than, { Type: "XObject", Subtype: "Form", BBox: [o.x * MM, o.y * MM, (o.x + o.w) * MM, (o.y + o.h) * MM], Resources: pdf.context.obj({ ExtGState: gsDict }) });
    page.pushOperators(pushGraphicsState(), drawObject(page.node.newXObject("BanDo", pdf.context.register(xo))), popGraphicsState());
  };
  const nd: string[] = ["1 J 1 j\n"];
  for (const l of cb.lop) {
    let truoc = "";
    for (const h of l.hinh) {
      if (h.loai === "chu") continue;
      const kieu = l.nhom[h.nhom]!, khoa = `${h.nhom}|${h.loai}`;
      if (khoa !== truoc) nd.push(kyHieu(h.loai, kieu)), (truoc = khoa);
      nd.push(phepVe(h, kieu));
    }
  }
  veForm(nd, khung);

  /* ----- lưới tọa độ */
  const buoc = tc.luoi === null ? luoiTuDong(tc.tyLe, k) : tc.luoi, m = 1000 / tc.tyLe, coSo = 6.5 * Math.sqrt(k);
  if (buoc > 0) {
    if (Math.max((pv[2] - pv[0]) / buoc, (pv[3] - pv[1]) / buoc) > 200) throw new Error("Khoảng lưới tọa độ quá nhỏ so với phạm vi in.");
    const luoiMau = rgb(0.25, 0.25, 0.25);
    for (let e = Math.ceil(pv[0] / buoc) * buoc; e <= pv[2]; e += buoc) {
      const x = khung.x + (e - pv[0]) * m;
      net(x, khung.y, x, khung.y + khung.h, 0.2, luoiMau, 0.55);
      if (x - khung.x > 6 * k && khung.x + khung.w - x > 6 * k) chu(soM(e), x, khung.y + khung.h + 1.2 * k, coSo, { giua: true }), chu(soM(e), x, khung.y - 3 * k, coSo, { giua: true });
    }
    for (let n = Math.ceil(pv[1] / buoc) * buoc; n <= pv[3]; n += buoc) {
      const y = khung.y + (n - pv[1]) * m;
      net(khung.x, y, khung.x + khung.w, y, 0.2, luoiMau, 0.55);
      const w = rongChu(soM(n), coSo);
      if (y - khung.y > w / 2 && khung.y + khung.h - y > w / 2)
        for (const x of [khung.x - 1.2 * k, khung.x + khung.w + 3 * k]) page.drawText(soM(n), { x: x * MM, y: (y - w / 2) * MM, size: coSo, font: f, rotate: { type: "degrees", angle: 90 } as never });
    }
  }

  /* ----- nhãn: viền trắng rồi chữ */
  const coNhan = 6.5 * Math.sqrt(k), caoNhan = (coNhan * 0.95) / MM;
  const ln = locNhan(cb.lop, khung, (s) => rongChu(s, coNhan), caoNhan);
  for (const n of ln.nhan) {
    const x = Math.min(Math.max(n.p[0], khung.x + rongChu(n.t, coNhan) / 2), khung.x + khung.w - rongChu(n.t, coNhan) / 2), y = n.p[1] - caoNhan * 0.35;
    page.pushOperators(pushGraphicsState(), setTextRenderingMode(1), setStrokingRgbColor(1, 1, 1), setLineWidth(1.4));
    chu(n.t, x, y, coNhan, { giua: true });
    page.pushOperators(popGraphicsState());
    chu(n.t, x, y, coNhan, { giua: true, mau: rgb(...mau3(n.mau)) });
  }
  if (ln.boQua) canhBao.push(`${ln.boQua.toLocaleString("vi-VN")} nhãn không in vì đè lên nhãn khác — dùng tỷ lệ lớn hơn hoặc khổ giấy lớn hơn để hiện đủ.`);
  if (anhNen?.ghiNguon) {
    const co = 5 * Math.sqrt(k), w = rongChu(anhNen.ghiNguon, co) + 2;
    page.drawRectangle({ x: (khung.x + khung.w - w) * MM, y: khung.y * MM, width: w * MM, height: 2.8 * k * MM, color: rgb(1, 1, 1), opacity: 0.75 });
    chu(anhNen.ghiNguon, khung.x + khung.w - 1, khung.y + 0.8 * k, co, { phai: true });
  }
  hcn(khung, 1);

  /* ----- tiêu đề */
  let coTd = 15 * k;
  while (coTd > 7 && rongChu(tc.tieuDe, coTd, fb) > bc.W - 14 * k) coTd -= 0.5;
  if (tc.tieuDe) chu(tc.tieuDe, bc.W / 2, bc.tieuDeY, coTd, { ph: fb, giua: true });

  /* ----- mũi tên Bắc + tỷ lệ + thước */
  const veBac = (x: number, y: number) => {
    const c = 11 * k;
    page.drawSvgPath(`M 0 ${-c * MM} L ${2.6 * k * MM} 0 L 0 ${-2.2 * k * MM} Z`, { x: x * MM, y: y * MM, color: den, borderColor: den, borderWidth: 0.4 });
    page.drawSvgPath(`M 0 ${-c * MM} L ${-2.6 * k * MM} 0 L 0 ${-2.2 * k * MM} Z`, { x: x * MM, y: y * MM, color: rgb(1, 1, 1), borderColor: den, borderWidth: 0.4 });
    chu("B", x, y + c + 0.8 * k, 10 * k, { ph: fb, giua: true });
  };
  const veThuoc = (x: number, y: number, rong: number) => {
    let doan = soTron((tc.tyLe * rong * 0.16) / 1000);
    while ((doan * 4 * 1000) / tc.tyLe > rong * 0.82) doan = [5, 2, 1, 0.5].map((q) => q * 10 ** Math.floor(Math.log10(doan))).find((v) => v < doan * 0.999)!;
    const w = (doan * 1000) / tc.tyLe, km = doan >= 1000, co = 6.5 * Math.sqrt(k);
    for (let i = 0; i < 4; i++) page.drawRectangle({ x: (x + i * w) * MM, y: y * MM, width: w * MM, height: 1.4 * k * MM, color: i % 2 ? rgb(1, 1, 1) : den, borderColor: den, borderWidth: 0.4 });
    for (const i of [0, 1, 2, 4]) chu(`${((i * doan) / (km ? 1000 : 1)).toLocaleString("vi-VN")}${i === 4 ? (km ? " km" : " m") : ""}`, x + i * w, y + 2.2 * k, co, { giua: i !== 0 });
  };

  /* ----- khung tên */
  const kt = tc.khungTen, coK = 7.5 * k ** 0.8;
  const dongKt: [string, string][] = (
    [
      ["Đơn vị", kt.donVi],
      ["Dự án", kt.duAn],
      ["Tỷ lệ in", `${soTyLe(tc.tyLe)} (khổ ${tc.kho})`],
      ["Hệ tọa độ", tenHe(tc.he)],
      ["Lưới tọa độ", buoc > 0 ? `${soM(buoc)} m` : ""],
      ["Người lập", kt.nguoiLap],
      ["Người kiểm tra", kt.nguoiKiem],
      ["Ngày", kt.ngay],
      ["Ghi chú", kt.ghiChu],
    ] as [string, string][]
  ).filter(([, v]) => v.trim());
  const veKhungTen = (o: { x: number; y: number; w: number; hMax: number }): number => {
    const cot = o.w * 0.3;
    let co = coK, ds: string[][], cao: number[], tong: number;
    for (;;) {
      const dc = (co * 1.2) / MM;
      ds = dongKt.map(([, v]) => ngat(v, co, o.w - cot - 2.4 * k));
      cao = ds.map((d) => d.length * dc + 1.4 * k);
      tong = cao.reduce((a, b) => a + b, 0);
      if (tong <= o.hMax || co < 4.5) break;
      co -= 0.25;
    }
    if (tong > o.hMax) canhBao.push("Nội dung khung tên quá dài so với chỗ trống — rút gọn ghi chú hoặc chọn khổ giấy lớn hơn.");
    const dc = (co * 1.2) / MM;
    let y = o.y + tong;
    hcn({ x: o.x, y: o.y, w: o.w, h: tong }, 0.8);
    net(o.x + cot, o.y, o.x + cot, o.y + tong);
    dongKt.forEach(([t], i) => {
      ngat(t, co, cot - 2 * k, fb).slice(0, Math.max(1, ds[i]!.length)).forEach((s, j) => chu(s, o.x + 1 * k, y - dc * (j + 0.85) - 0.4 * k, co, { ph: fb }));
      ds[i]!.forEach((s, j) => chu(s, o.x + cot + 1.2 * k, y - dc * (j + 0.85) - 0.4 * k, co));
      y -= cao[i]!;
      if (i < dongKt.length - 1) net(o.x, y, o.x + o.w, y, 0.3);
    });
    return tong;
  };

  /* ----- chú giải: chảy theo cột, dư thì sang trang phụ */
  type Dong = { loai: "nhom"; t: string } | { loai: "muc"; t: string; hinh: "vung" | "duong" | "diem"; k: KieuIn };
  const dongCg: Dong[] = tc.chuGiai ? [...mucChuGiai(cb.lop), ...(anhNen?.chuGiai ?? []).map((n): ReturnType<typeof mucChuGiai>[number] => ({ nhom: n.nhom, muc: n.muc.map((x) => ({ ten: x.ten, loai: x.loai, k: { mau: x.mau, doDuc: 1, doDucNen: x.doDuc, net: x.loai === "duong" ? 3 : 1, kieuNet: "lien", co: 6 } })) }))].flatMap((n) => [...(n.nhom ? [{ loai: "nhom" as const, t: n.nhom }] : []), ...n.muc.map((x) => ({ loai: "muc" as const, t: x.ten, hinh: x.loai, k: x.k }))]) : [];
  const veChuGiai = (o: O, tu: number, cot: number): number => {
    const co = 7.5 * k ** 0.8, dc = (co * 1.2) / MM, rc = (o.w - (cot - 1) * 3 * k) / cot, rk = 7 * k;
    const nd: string[] = [];
    let i = tu, c = 0, y = o.y + o.h - 5 * k;
    chu("CHÚ GIẢI", o.x, o.y + o.h - 3 * k, 8.5 * k ** 0.8, { ph: fb });
    for (; i < dongCg.length; i++) {
      const d = dongCg[i]!, ds = ngat(d.t, co, d.loai === "nhom" ? rc : rc - rk - 1.5 * k, d.loai === "nhom" ? fb : f), h = Math.max(ds.length * dc, 3.4 * k) + 0.7 * k;
      // tên nhóm không đứng cuối cột một mình
      if (y - h - (d.loai === "nhom" ? 5 * k : 0) < o.y) {
        if (++c >= cot) break;
        y = o.y + o.h - 5 * k;
      }
      const x = o.x + c * (rc + 3 * k);
      ds.forEach((s, j) => chu(s, x + (d.loai === "nhom" ? 0 : rk + 1.5 * k), y - dc * (j + 0.8), co, { ph: d.loai === "nhom" ? fb : f }));
      if (d.loai === "muc") {
        const yk = y - 1.7 * k, h0 = 2.8 * k;
        nd.push(kyHieu(d.hinh, d.k));
        nd.push(d.hinh === "diem" ? cham(x + rk / 2, yk, Math.min(1.3, d.k.co * 0.13) * Math.sqrt(k)) : phepVe({ loai: d.hinh, nhom: 0, v: [d.hinh === "duong" ? [[x, yk], [x + rk, yk]] : [[x, yk - h0 / 2], [x + rk, yk - h0 / 2], [x + rk, yk + h0 / 2], [x, yk + h0 / 2]]] }, d.k));
      }
      y -= h;
    }
    if (nd.length) veForm(nd, { x: o.x - 1, y: o.y - 2, w: o.w + 2, h: o.h + 2 });
    return i;
  };

  let het = 0;
  if (tc.ngang) {
    const caoKt = veKhungTen({ x: bang.x, y: bang.y, w: bang.w, hMax: bang.h * 0.5 });
    const yT = bang.y + caoKt + 4 * k;
    veThuoc(bang.x + 1 * k, yT, bang.w);
    chu(`TỶ LỆ ${soTyLe(tc.tyLe)}`, bang.x + bang.w / 2, yT + 6.5 * k, 9 * k ** 0.8, { ph: fb, giua: true });
    const yB = yT + 11 * k;
    veBac(bang.x + bang.w / 2, yB);
    const day = yB + 18 * k;
    het = veChuGiai({ x: bang.x, y: day, w: bang.w, h: bang.y + bang.h - day }, 0, 1);
  } else {
    const rKt = Math.max(bang.w * 0.44, 62), xP = bang.x + bang.w - rKt;
    veKhungTen({ x: xP, y: bang.y, w: rKt, hMax: bang.h - 12 * k });
    veThuoc(xP + 1 * k, bang.y + bang.h - 6 * k, rKt - 12 * k);
    chu(`TỶ LỆ ${soTyLe(tc.tyLe)}`, xP + (rKt - 12 * k) / 2, bang.y + bang.h - 0.8 * k, 8 * k ** 0.8, { ph: fb, giua: true });
    veBac(bang.x + bang.w - 4 * k, bang.y + bang.h - 13 * k + 2 * k);
    het = veChuGiai({ x: bang.x, y: bang.y, w: xP - bang.x - 4 * k, h: bang.h }, 0, 2);
  }
  while (het < dongCg.length) {
    page = pdf.addPage([bc.W * MM, bc.H * MM]);
    chu(`${tc.tieuDe || "Bản đồ"} — chú giải (tiếp)`, 12 * k, bc.H - 14 * k, 11 * k ** 0.8, { ph: fb });
    const n = veChuGiai({ x: 12 * k, y: 12 * k, w: bc.W - 24 * k, h: bc.H - 32 * k }, het, tc.ngang ? 4 : 3);
    if (n === het) break;
    het = n;
  }
  return { pdf: await pdf.save({ useObjectStreams: false }), canhBao };
}

/* ------------------------------------------------------------------ vẽ lên canvas (xem trước, ảnh trong báo cáo Word) */
type NguCanh = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Vẽ phần trong khung bản đồ lên canvas rộng `px` điểm ảnh; dùng cùng dữ liệu và ký hiệu với PDF. */
export function veCanvas(g: NguCanh, cb: { lop: LopIn[] }, tc: TuyChonIn, px: number): void {
  const { khung, k } = boCuc(tc), s = px / khung.w, X = (x: number) => (x - khung.x) * s, Y = (y: number) => (khung.y + khung.h - y) * s;
  const pt = s / MM;
  g.lineJoin = g.lineCap = "round";
  for (const l of cb.lop)
    for (const h of l.hinh) {
      if (h.loai === "chu") continue;
      const kieu = l.nhom[h.nhom]!, khong = kieu.mau === "none";
      g.beginPath();
      if (h.loai === "diem") g.arc(X(h.v[0]![0]![0]), Y(h.v[0]![0]![1]), Math.max(1.5, kieu.co * 0.13 * Math.sqrt(k) * s), 0, 7);
      else
        for (const v of h.v) {
          v.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))));
          if (h.loai === "vung") g.closePath();
        }
      g.strokeStyle = g.fillStyle = khong ? "#8c8c8c" : kieu.mau;
      const day = Math.max(0.7, (khong ? 0.15 : kieu.net * PT_PX * Math.sqrt(k)) * pt);
      g.lineWidth = day;
      g.setLineDash(khong || kieu.kieuNet === "lien" ? [] : kieu.kieuNet === "dut" ? [day * 5, day * 3] : [day, day * 2.5]);
      if (h.loai !== "duong" && !khong) {
        g.globalAlpha = h.loai === "diem" ? kieu.doDuc : kieu.doDucNen;
        g.fill("evenodd");
      }
      g.globalAlpha = kieu.doDuc;
      g.stroke();
    }
  g.globalAlpha = 1;
  g.setLineDash([]);
  const co = Math.max(9, (tc.coNhanAnh ?? 6.5) * Math.sqrt(k) * pt);
  g.font = `${co}px "Times New Roman", "Liberation Serif", serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = co * 0.22;
  g.strokeStyle = "#fff";
  for (const n of locNhan(cb.lop, khung, (t) => g.measureText(t).width / s, co / s).nhan) {
    g.strokeText(n.t, X(n.p[0]), Y(n.p[1]));
    g.fillStyle = n.mau;
    g.fillText(n.t, X(n.p[0]), Y(n.p[1]));
  }
}
