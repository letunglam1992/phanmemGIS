/**
 * Phân tích bản đồ rừng MapInfo theo thuộc tính: nhận diện trường (không giả định tên trường), thống kê giá trị,
 * phân loại theo cấu hình mã NGƯỜI DÙNG XÁC NHẬN (quy hoạch 03 loại rừng A1–A3; hiện trạng rừng tự nhiên/rừng trồng
 * B1–B2), đếm và cộng diện tích trước/sau tách, phát hiện bản ghi bị bỏ sót hoặc thuộc hai nhóm, bản ghi cần kiểm tra.
 *
 * Diện tích ở đây là diện tích ghi trong trường thuộc tính (vd. `dtich`, ha) — diện tích hình học trên mặt phẳng chiếu
 * do GDAL tính riêng (xem `gdal-rung.ts`) để đối chiếu; phần mềm không tự chọn một trong hai làm số liệu chính thức.
 */
import type { MaHoaMapInfo } from "../nhap/mapinfo";
import { duyetDat, giaTri, type DauDat, type DauTab, type GiaTriMI, type NguonByte, type TruongMI } from "./dat";

/** Thống kê giá trị một trường (giữ tối đa 200 giá trị khác nhau). */
export interface ThongKeTruong {
  ten: string;
  kieu: TruongMI["kieu"];
  soRong: number;
  khacNhau: number;
  vuotGioiHan: boolean;
  giaTri: { v: GiaTriMI; n: number }[];
}

export type VaiTro = "quyHoach3LR" | "hienTrang" | "nguonGoc" | "dienTich" | "tieuKhu" | "khoanh" | "lo" | "xa" | "huyen";

export const TEN_VAI_TRO: Record<VaiTro, string> = {
  quyHoach3LR: "Quy hoạch 03 loại rừng",
  hienTrang: "Hiện trạng (loại đất, loại rừng)",
  nguonGoc: "Nguồn gốc rừng",
  dienTich: "Diện tích (thuộc tính)",
  tieuKhu: "Tiểu khu",
  khoanh: "Khoảnh",
  lo: "Lô",
  xa: "Xã",
  huyen: "Huyện",
};

export interface UngVien {
  truong: string;
  diem: number;
  lyDo: string;
}

const MAU_TEN: Record<VaiTro, RegExp> = {
  quyHoach3LR: /lr3|3lr|loai_?rung|malr|qh3|3loai/i,
  hienTrang: /ldlr|hien_?trang|trang_?thai|loaidat/i,
  nguonGoc: /ng_?goc|nguon_?goc|nggoc/i,
  dienTich: /^dt(ich)?$|dien_?tich|^area$|^dt_/i,
  tieuKhu: /^tk$|tieu_?khu|^tieukhu/i,
  khoanh: /^khoanh|^kh$/i,
  lo: /^lo$|^lo_|^malo|^so_?lo/i,
  xa: /^xa$|^ten_?xa|^tenxa/i,
  huyen: /^huyen$|^ten_?huyen/i,
};

const MA_HIEN_TRANG = /^(TX|HG|RT|DT|TL|NUA|VAU|LK|RK|TN|DNN|DKH|MN|NN)/i;

/** Gợi ý trường cho từng vai trò, có lý do; người dùng chọn lại trong giao diện. */
export function nhanDienTruong(tk: ThongKeTruong[]): Record<VaiTro, UngVien[]> {
  const kq = {} as Record<VaiTro, UngVien[]>;
  for (const vt of Object.keys(MAU_TEN) as VaiTro[]) {
    const ds: UngVien[] = [];
    for (const t of tk) {
      let diem = 0;
      const ly: string[] = [];
      if (MAU_TEN[vt].test(t.ten)) (diem += 2), ly.push("tên trường");
      const so = t.giaTri.filter((g) => typeof g.v === "number");
      if (vt === "quyHoach3LR") {
        const nho = !t.vuotGioiHan && t.khacNhau >= 2 && t.khacNhau <= 6 && so.length === t.giaTri.length && so.every((g) => Number.isInteger(g.v) && (g.v as number) >= 0 && (g.v as number) <= 9);
        const chu = !t.vuotGioiHan && t.giaTri.some((g) => typeof g.v === "string" && /^(DD|ĐD|PH|SX)$/i.test(g.v));
        if (nho) (diem += 2), ly.push(`${t.khacNhau} giá trị nguyên nhỏ (${t.giaTri.map((g) => g.v).join(", ")})`);
        if (chu) (diem += 3), ly.push("có giá trị ĐD/PH/SX");
        if (!nho && !chu) diem = 0;
      } else if (vt === "hienTrang") {
        const chu = t.giaTri.filter((g) => typeof g.v === "string" && MA_HIEN_TRANG.test(g.v));
        if (chu.length >= 3) (diem += 3), ly.push(`mã dạng ${chu.slice(0, 4).map((g) => g.v).join(", ")}`);
        else if (!/ldlr/i.test(t.ten)) diem = 0;
      } else if (vt === "nguonGoc") {
        if (t.khacNhau > 10) diem = 0;
      } else if (vt === "dienTich") {
        if (t.kieu !== "Decimal" && t.kieu !== "Float") diem = 0;
      } else if (diem && t.khacNhau < 2) diem = 0;
      if (diem > 0) ds.push({ truong: t.ten, diem, lyDo: ly.join("; ") });
    }
    kq[vt] = ds.sort((a, b) => b.diem - a.diem);
  }
  return kq;
}

/** Khoảng mã số [từ, đến] (gồm hai đầu) hoặc danh sách giá trị. */
export interface TapMa {
  khoang?: [number, number][];
  giaTri?: (string | number)[];
}

export function thuocTap(v: GiaTriMI, t: TapMa): boolean {
  if (v === null || v === "") return false;
  if (t.giaTri?.some((g) => (typeof g === "string" && typeof v === "string" ? g.toUpperCase() === v.toUpperCase() : g === v))) return true;
  if (typeof v === "number" && t.khoang?.some(([a, b]) => v >= a && v <= b)) return true;
  return false;
}

export const NHOM_A = [
  { ma: "A1", ten: "RUNG_DAC_DUNG", nhan: "Rừng đặc dụng", mau: "#1b5e20" },
  { ma: "A2", ten: "RUNG_PHONG_HO", nhan: "Rừng phòng hộ", mau: "#1565c0" },
  { ma: "A3", ten: "RUNG_SAN_XUAT", nhan: "Rừng sản xuất", mau: "#9ccc65" },
] as const;
export const NHOM_B = [
  { ma: "B1", ten: "RUNG_TU_NHIEN", nhan: "Rừng tự nhiên", mau: "#2e7d32" },
  { ma: "B2", ten: "RUNG_TRONG", nhan: "Rừng trồng", mau: "#c6e43a" },
] as const;
export type MaNhom = "A1" | "A2" | "A3" | "B1" | "B2";

export interface CauHinhRung {
  /** Trường quy hoạch 03 loại rừng dùng để tách A1–A3. */
  truong3LR: string;
  maA: Record<"A1" | "A2" | "A3", TapMa>;
  /** Giá trị nghĩa là "ngoài quy hoạch 03 loại rừng" (không đưa vào A1–A3, không coi là lỗi). */
  maNgoaiQH: TapMa;
  /** Trường quy hoạch khác để lập bảng biến động (tùy chọn). */
  truongSoSanh: string | null;
  /** Trường hiện trạng (mã số) dùng để tách B1–B2. */
  truongHT: string | null;
  maB: Record<"B1" | "B2", TapMa>;
  /** Mã hiện trạng nghĩa là đất chưa có rừng/đất khác (không phải lỗi). */
  maChuaCoRung: TapMa;
  /** Trường mã chữ hiện trạng đi kèm (vd. LDLR_23) — chỉ để ghi chú lỗi chính tả mã. */
  truongHTChu: string | null;
  truongDienTich: string | null;
  truongTieuKhu: string | null;
  truongKhoanh: string | null;
  truongLo: string | null;
  truongXa: string | null;
  truongHuyen: string | null;
  /** Ghi chú căn cứ xác nhận mã (ai, khi nào, dựa vào đâu). */
  canCu: string;
}

/**
 * Cấu hình đã được người dùng xác nhận (20/12/2026) cho lớp SONLA_RUNG của bộ "Ban do 3 loai rung" tỉnh Sơn La.
 * Căn cứ: lớp chú dẫn Sonla_chudan2_QH (thứ tự ô màu mã 1→2→3 trùng chữ "Đất rừng phòng hộ / đặc dụng / sản xuất"),
 * tệp SonLa_QH.wor tô màu theo MALR3_QD326; nhóm mã MALDLR_23 do người dùng chọn. Chỉ tự áp dụng khi bảng có đủ các
 * trường này — bảng khác phải khai báo mã trong giao diện.
 */
export const CAU_HINH_SONLA_RUNG: CauHinhRung = {
  truong3LR: "MALR3_QD326",
  maA: { A1: { giaTri: [2] }, A2: { giaTri: [1] }, A3: { giaTri: [3] } },
  maNgoaiQH: { giaTri: [0] },
  truongSoSanh: "malr3_QD3248",
  truongHT: "MALDLR_23",
  maB: { B1: { khoang: [[1, 61]] }, B2: { khoang: [[65, 76]] } },
  maChuaCoRung: { khoang: [[77, 98]] },
  truongHTChu: "LDLR_23",
  truongDienTich: "dtich",
  truongTieuKhu: "tk",
  truongKhoanh: "khoanh",
  truongLo: "lo_rs",
  truongXa: "xa",
  truongHuyen: "huyen",
  canCu: "Người dùng xác nhận ngày 20/12/2026: MALR3_QD326 1 = phòng hộ, 2 = đặc dụng, 3 = sản xuất, 0 = ngoài quy hoạch (đối chiếu lớp chú dẫn Sonla_chudan2_QH); MALDLR_23 1–61 rừng tự nhiên, 65–76 rừng trồng, 77–98 đất chưa có rừng/đất khác.",
};

export function cauHinhMau(truong: string[]): CauHinhRung | null {
  const c = CAU_HINH_SONLA_RUNG;
  const can = [c.truong3LR, c.truongHT!, c.truongDienTich!];
  return can.every((t) => truong.includes(t)) ? { ...c, truongSoSanh: truong.includes(c.truongSoSanh!) ? c.truongSoSanh : null } : null;
}

export interface DongThongKe {
  so: number;
  dienTich: number;
}

export type LoaiVanDe = "da-xoa" | "ma-3lr-la" | "ma-ht-la" | "ma-ht-trong" | "dien-tich" | "ma-chu-thuong" | "trung-ma-lo";

export const TEN_VAN_DE: Record<LoaiVanDe, string> = {
  "da-xoa": "Bản ghi đã xóa trong .DAT (MapInfo chưa Pack) — không tính",
  "ma-3lr-la": "Mã quy hoạch 03 loại rừng không thuộc mã đã khai báo → Chờ kiểm tra",
  "ma-ht-la": "Mã hiện trạng không thuộc nhóm đã khai báo → Chờ kiểm tra",
  "ma-ht-trong": "Mã hiện trạng trống/0 → Chờ kiểm tra",
  "dien-tich": "Diện tích thuộc tính trống hoặc ≤ 0",
  "ma-chu-thuong": "Mã chữ hiện trạng viết thường (txp, dt2…) — đã phân loại theo mã số",
  "trung-ma-lo": "Trùng tiểu khu + khoảnh + lô + xã",
};

export interface VanDe {
  stt: number;
  loai: LoaiVanDe;
  chiTiet: string;
}

export interface KetQuaRung {
  tongBanGhi: number;
  soDaXoa: number;
  hopLe: DongThongKe;
  nhomA: Record<"A1" | "A2" | "A3" | "ngoaiQH" | "choKiemTra", DongThongKe>;
  nhomB: Record<"B1" | "B2" | "chuaCoRung" | "choKiemTra", DongThongKe>;
  /** A × B: khóa "A1|B1"… */
  cheoAB: Record<string, DongThongKe>;
  /** Biến động trường so sánh → trường chính: khóa "giá trị cũ→giá trị mới". */
  bienDong: Record<string, DongThongKe>;
  theoHuyen: Record<string, Record<string, DongThongKe>>;
  vanDe: VanDe[];
  demVanDe: Record<LoaiVanDe, number>;
  /** Số bản ghi rơi vào hơn một nhóm A (hoặc B) — khác 0 nghĩa là mã khai báo chồng nhau. */
  trungNhom: number;
  /** Danh sách STT theo nhóm (để tạo lớp/kiểm tra). */
  stt: Record<MaNhom | "A_cho" | "B_cho", number[]>;
}

const rong = (): DongThongKe => ({ so: 0, dienTich: 0 });
const cong = (d: DongThongKe, a: number) => ((d.so += 1), (d.dienTich += a));

/** Thống kê một lượt giá trị các trường (dùng cho nhận diện + bảng báo cáo cấu trúc). */
export async function thongKeTruong(nguon: NguonByte, dau: DauDat, ma: MaHoaMapInfo, boQuaTuDo = 60): Promise<{ truong: ThongKeTruong[]; soDaXoa: number }> {
  const maps = dau.truong.map(() => new Map<GiaTriMI, number>());
  const soRong = dau.truong.map(() => 0);
  const tran = dau.truong.map(() => false);
  let soDaXoa = 0;
  await duyetDat(nguon, dau, (_s, xoa, r, dv) => {
    if (xoa) return void soDaXoa++;
    dau.truong.forEach((t, i) => {
      if (t.kieu === "Char" && t.doDai > boQuaTuDo && tran[i]) return;
      const v = giaTri(r, dv, t, ma);
      if (v === null || v === "") soRong[i]!++;
      const m = maps[i]!;
      if (m.size >= 200 && !m.has(v)) return void (tran[i] = true);
      m.set(v, (m.get(v) ?? 0) + 1);
    });
  });
  return {
    soDaXoa,
    truong: dau.truong.map((t, i) => ({
      ten: t.ten,
      kieu: t.kieu,
      soRong: soRong[i]!,
      khacNhau: maps[i]!.size,
      vuotGioiHan: tran[i]!,
      giaTri: [...maps[i]!].map(([v, n]) => ({ v, n })).sort((a, b) => b.n - a.n),
    })),
  };
}

/** Phân loại toàn bộ bảng theo cấu hình; mỗi bản ghi thuộc đúng một nhóm A và một nhóm B (kể cả "chờ kiểm tra"). */
export async function phanLoaiRung(nguon: NguonByte, dau: DauDat, ma: MaHoaMapInfo, ch: CauHinhRung, gioiHanVanDe = 20000): Promise<KetQuaRung> {
  const tim = (ten: string | null) => (ten ? dau.truong.find((t) => t.ten === ten) ?? null : null);
  const t3 = tim(ch.truong3LR);
  if (!t3) throw new Error(`Không có trường "${ch.truong3LR}" trong bảng.`);
  const tSS = tim(ch.truongSoSanh), tHT = tim(ch.truongHT), tHTChu = tim(ch.truongHTChu), tDT = tim(ch.truongDienTich);
  const tTK = tim(ch.truongTieuKhu), tKh = tim(ch.truongKhoanh), tLo = tim(ch.truongLo), tXa = tim(ch.truongXa), tH = tim(ch.truongHuyen);
  const kq: KetQuaRung = {
    tongBanGhi: dau.soBanGhi, soDaXoa: 0, hopLe: rong(),
    nhomA: { A1: rong(), A2: rong(), A3: rong(), ngoaiQH: rong(), choKiemTra: rong() },
    nhomB: { B1: rong(), B2: rong(), chuaCoRung: rong(), choKiemTra: rong() },
    cheoAB: {}, bienDong: {}, theoHuyen: {}, vanDe: [], trungNhom: 0,
    demVanDe: { "da-xoa": 0, "ma-3lr-la": 0, "ma-ht-la": 0, "ma-ht-trong": 0, "dien-tich": 0, "ma-chu-thuong": 0, "trung-ma-lo": 0 },
    stt: { A1: [], A2: [], A3: [], B1: [], B2: [], A_cho: [], B_cho: [] },
  };
  const ghi = (stt: number, loai: LoaiVanDe, chiTiet: string) => {
    kq.demVanDe[loai]++;
    if (kq.vanDe.length < gioiHanVanDe) kq.vanDe.push({ stt, loai, chiTiet });
  };
  const daThay = new Map<string, number>();
  await duyetDat(nguon, dau, (stt, xoa, r, dv) => {
    if (xoa) return void (kq.soDaXoa++, kq.demVanDe["da-xoa"]++);
    const dt = tDT ? Number(giaTri(r, dv, tDT, ma) ?? NaN) : 0;
    const a = Number.isFinite(dt) ? dt : 0;
    if (tDT && !(dt > 0)) ghi(stt, "dien-tich", `${tDT.ten} = ${Number.isFinite(dt) ? dt : "trống"}`);
    cong(kq.hopLe, a);
    // Nhóm A
    const v3 = giaTri(r, dv, t3, ma);
    const trungA = (["A1", "A2", "A3"] as const).filter((k) => thuocTap(v3, ch.maA[k]));
    if (trungA.length > 1) kq.trungNhom++;
    let khoaA: string;
    if (trungA.length >= 1) (khoaA = trungA[0]!), cong(kq.nhomA[trungA[0]!], a), kq.stt[trungA[0]!].push(stt);
    else if (thuocTap(v3, ch.maNgoaiQH)) (khoaA = "ngoaiQH"), cong(kq.nhomA.ngoaiQH, a);
    else (khoaA = "choKiemTra"), cong(kq.nhomA.choKiemTra, a), kq.stt.A_cho.push(stt), ghi(stt, "ma-3lr-la", `${t3.ten} = ${v3 === "" || v3 === null ? "trống" : v3}`);
    // Nhóm B
    let khoaB = "-";
    if (tHT) {
      const vh = giaTri(r, dv, tHT, ma);
      const trungB = (["B1", "B2"] as const).filter((k) => thuocTap(vh, ch.maB[k]));
      if (trungB.length > 1) kq.trungNhom++;
      if (trungB.length >= 1) (khoaB = trungB[0]!), cong(kq.nhomB[trungB[0]!], a), kq.stt[trungB[0]!].push(stt);
      else if (thuocTap(vh, ch.maChuaCoRung)) (khoaB = "chuaCoRung"), cong(kq.nhomB.chuaCoRung, a);
      else {
        khoaB = "choKiemTra";
        cong(kq.nhomB.choKiemTra, a);
        kq.stt.B_cho.push(stt);
        if (vh === null || vh === "" || vh === 0) ghi(stt, "ma-ht-trong", `${tHT.ten} = ${vh === null || vh === "" ? "trống" : vh}`);
        else ghi(stt, "ma-ht-la", `${tHT.ten} = ${vh}`);
      }
      if (tHTChu) {
        const c = giaTri(r, dv, tHTChu, ma);
        if (typeof c === "string" && c && c !== c.toUpperCase()) ghi(stt, "ma-chu-thuong", `${tHTChu.ten} = "${c}"`);
      }
    }
    const kAB = `${khoaA}|${khoaB}`;
    cong((kq.cheoAB[kAB] ??= rong()), a);
    if (tSS) {
      const vs = giaTri(r, dv, tSS, ma);
      cong((kq.bienDong[`${vs}→${v3}`] ??= rong()), a);
    }
    if (tH) {
      const h = String(giaTri(r, dv, tH, ma) ?? "") || "(trống)";
      const m = (kq.theoHuyen[h] ??= {});
      cong((m[khoaA] ??= rong()), a);
    }
    if (tTK && tKh && tLo) {
      const k = [tTK, tKh, tLo, tXa].map((t) => (t ? String(giaTri(r, dv, t, ma) ?? "") : "")).join("|");
      if (!k.split("|").slice(0, 3).some((x) => x === "" || x === "0")) {
        const cu = daThay.get(k);
        if (cu) ghi(stt, "trung-ma-lo", `Trùng với bản ghi ${cu}: TK ${k.split("|")[0]}, khoảnh ${k.split("|")[1]}, lô ${k.split("|")[2]}`);
        else daThay.set(k, stt);
      }
    }
  });
  return kq;
}

/** Kiểm tra không sót, không trùng: tổng các nhóm A (và B) bằng tổng bản ghi hợp lệ. */
export function kiemTraCanDoi(kq: KetQuaRung): { a: boolean; b: boolean; chiTiet: string[] } {
  const tong = (o: Record<string, DongThongKe>) => Object.values(o).reduce((s, d) => ({ so: s.so + d.so, dienTich: s.dienTich + d.dienTich }), rong());
  const ta = tong(kq.nhomA), tb = tong(kq.nhomB);
  const lech = (x: DongThongKe) => x.so !== kq.hopLe.so || Math.abs(x.dienTich - kq.hopLe.dienTich) > 1e-6 * Math.max(1, kq.hopLe.dienTich);
  const coB = kq.nhomB.B1.so + kq.nhomB.B2.so + kq.nhomB.chuaCoRung.so + kq.nhomB.choKiemTra.so > 0;
  return {
    a: !lech(ta) && kq.trungNhom === 0,
    b: !coB || !lech(tb),
    chiTiet: [
      `Nhóm A: ${ta.so} bản ghi / ${kq.hopLe.so} hợp lệ${lech(ta) ? " — LỆCH" : ""}`,
      coB ? `Nhóm B: ${tb.so} bản ghi / ${kq.hopLe.so} hợp lệ${lech(tb) ? " — LỆCH" : ""}` : "Nhóm B: chưa khai báo trường hiện trạng",
      kq.trungNhom ? `${kq.trungNhom} bản ghi khớp hơn một nhóm — mã khai báo chồng nhau, cần sửa cấu hình` : "Không bản ghi nào khớp hai nhóm",
    ],
  };
}

/** Điều kiện SQL (OGR SQL/SQLite) cho một tập mã — dùng khi GDAL trích lớp theo nhóm. */
export function sqlTap(truong: string, t: TapMa): string {
  const q = `"${truong.replace(/"/g, '""')}"`;
  const phan: string[] = [];
  const so = (t.giaTri ?? []).filter((g): g is number => typeof g === "number");
  const chu = (t.giaTri ?? []).filter((g): g is string => typeof g === "string");
  if (so.length) phan.push(`${q} IN (${so.join(", ")})`);
  if (chu.length) phan.push(`UPPER(${q}) IN (${chu.map((c) => `'${c.toUpperCase().replace(/'/g, "''")}'`).join(", ")})`);
  for (const [a, b] of t.khoang ?? []) phan.push(`(${q} >= ${a} AND ${q} <= ${b})`);
  return phan.length ? `(${phan.join(" OR ")})` : "(1 = 0)";
}

export function sqlNhom(ch: CauHinhRung, nhom: MaNhom | "A_cho" | "B_cho"): string {
  if (nhom === "A1" || nhom === "A2" || nhom === "A3") return sqlTap(ch.truong3LR, ch.maA[nhom]);
  if (nhom === "B1" || nhom === "B2") return sqlTap(ch.truongHT!, ch.maB[nhom]);
  if (nhom === "A_cho") return `NOT (${[ch.maA.A1, ch.maA.A2, ch.maA.A3, ch.maNgoaiQH].map((t) => sqlTap(ch.truong3LR, t)).join(" OR ")})`;
  return `NOT (${[ch.maB.B1, ch.maB.B2, ch.maChuaCoRung].map((t) => sqlTap(ch.truongHT!, t)).join(" OR ")})`;
}

export function moTaTap(t: TapMa): string {
  return [...(t.giaTri ?? []).map(String), ...(t.khoang ?? []).map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`))].join(", ") || "(chưa khai báo)";
}

/** Đọc chuỗi khai báo mã kiểu "1-61, 63" hoặc "PH, ph" thành TapMa. */
export function docTapMa(s: string): TapMa {
  const t: TapMa = { khoang: [], giaTri: [] };
  for (const p of s.split(/[,;]+/).map((x) => x.trim()).filter(Boolean)) {
    const k = /^(-?\d+)\s*[-–]\s*(-?\d+)$/.exec(p);
    if (k) t.khoang!.push([Number(k[1]), Number(k[2])]);
    else if (/^-?\d+(\.\d+)?$/.test(p)) t.giaTri!.push(Number(p));
    else t.giaTri!.push(p);
  }
  return t;
}

export type { DauTab };
