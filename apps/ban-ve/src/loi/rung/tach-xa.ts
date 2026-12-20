/**
 * Tách bản đồ rừng MapInfo thành gói theo đơn vị hành chính (xã) — mỗi đơn vị một tệp .gpkg, kèm chỉ mục JSON.
 * Người dùng chỉ bật xã cần dùng → bản đồ nhẹ.
 *
 * Mỗi tệp .gpkg có:
 *  - lớp `lo_rung`: hình học GỐC (không đơn giản hóa, không làm tròn), FID = `nguon_stt` = số thứ tự bản ghi trong .DAT gốc,
 *    kèm các trường số của bảng gốc;
 *  - bảng `thuoc_tinh` (không hình học): MỌI trường gốc, chữ giải mã đúng (TCVN3/1258… → UTF-8) từ .DAT,
 *    cộng `nguon_tep`, `nguon_stt`, `ma_doi_tuong`, `nhom_3lr`, `nhom_hien_trang` theo cấu hình mã đã xác nhận.
 *    (Chữ do GDAL đọc theo "Charset" khai trong .TAB thường sai với dữ liệu TCVN3 → không giữ trường chữ ở `lo_rung`.)
 * Nối hai bảng theo `nguon_stt`.
 *
 * Gộp xã cũ → xã mới: chỉ theo BẢNG GHÉP người dùng nhập (mã xã cũ → tên đơn vị mới); phần mềm không tự suy ra
 * địa giới mới. Xã cũ bị chia cho nhiều xã mới thì ghép theo thuộc tính không tách được — cần ranh giới xã mới (chưa làm).
 */
import type { MaHoaMapInfo } from "../nhap/mapinfo";
import { duyetDat, giaTri, type DauDat, type GiaTriMI, type NguonByte, type TruongMI } from "./dat";
import { thuocTap, type CauHinhRung } from "./phan-tich";
import { dieuKien, type LopXuatRung } from "./gdal-rung";
import type { GdalMemfs } from "../nhap/gdal-mapinfo";
import type { HeToaDo } from "../he-toa-do";

export interface DonViGoc {
  ma: string;
  ten: string;
  huyen: string;
  soLo: number;
  dienTich: number;
  sttTu: number;
  sttDen: number;
}

export interface DonViTach {
  /** Mã đơn vị (mã xã cũ, hoặc tên xã mới khi có bảng ghép). */
  ma: string;
  ten: string;
  huyen: string;
  /** Các giá trị của trường đơn vị thuộc đơn vị này. */
  maGoc: string[];
  soLo: number;
  dienTich: number;
  sttTu: number;
  sttDen: number;
  tep: string;
  /** Chia theo ranh giới: số thứ tự bản ghi các lô của đơn vị (không ghi vào chỉ mục). */
  stt?: number[];
}

export interface ChiMucGoi {
  loai: "goi-rung-theo-xa";
  phienBan: 1;
  ngayTao: string;
  nguon: { tep: string; soBanGhiHopLe: number; maHoa: MaHoaMapInfo };
  truongDonVi: string;
  bangGhep: string | null;
  /** Chuỗi PROJ đã gán (theo xác nhận của người dùng) và mô tả hệ. */
  proj: string | null;
  moTaHe: string;
  /** Hệ tọa độ đã xác nhận (để dựng lớp khi mở gói). */
  he: HeToaDo | null;
  cauHinh: CauHinhRung;
  mau: Record<string, string>;
  donVi: (DonViTach & { soDoiTuong?: number; kichThuoc?: number })[];
  /** Cách chia: theo trường (xã cũ, bảng ghép) hoặc theo ranh giới. */
  cachChia?: "truong" | "ranh";
  ranh?: { tep: string; soDonVi: number; quyTac: string; soLoCatRanh: number; soLoNgoaiRanh: number; canhBao: string[]; bangCheo: { maCu: string; tenCu: string; donViMoi: string; soLo: number }[] };
}

export const TEN_CHI_MUC = "chi-muc-goi-rung.json";

const chuoi = (v: GiaTriMI) => (v === null ? "" : String(v).trim());

/** Một lượt đọc .DAT: liệt kê giá trị trường đơn vị, số lô, diện tích, khoảng số thứ tự bản ghi. */
export async function lietKeDonVi(nguon: NguonByte, dau: DauDat, ma: MaHoaMapInfo, ch: CauHinhRung, truongMa: string, truongTen: string | null, tienDo?: (da: number, tong: number) => void): Promise<DonViGoc[]> {
  const t = dau.truong.find((x) => x.ten === truongMa);
  if (!t) throw new Error(`Không có trường "${truongMa}" trong .DAT.`);
  const tTen = truongTen ? dau.truong.find((x) => x.ten === truongTen) : undefined;
  const tHuyen = ch.truongHuyen ? dau.truong.find((x) => x.ten === ch.truongHuyen) : undefined;
  const tDT = ch.truongDienTich ? dau.truong.find((x) => x.ten === ch.truongDienTich) : undefined;
  const m = new Map<string, DonViGoc>();
  await duyetDat(nguon, dau, (stt, xoa, r, dv) => {
    if (xoa) return;
    const k = chuoi(giaTri(r, dv, t, ma));
    let d = m.get(k);
    if (!d) {
      d = { ma: k, ten: tTen ? chuoi(giaTri(r, dv, tTen, ma)) : "", huyen: tHuyen ? chuoi(giaTri(r, dv, tHuyen, ma)) : "", soLo: 0, dienTich: 0, sttTu: stt, sttDen: stt };
      m.set(k, d);
    }
    d.soLo++;
    const a = tDT ? Number(giaTri(r, dv, tDT, ma)) : 0;
    if (Number.isFinite(a)) d.dienTich += a;
    d.sttDen = stt;
  }, tienDo);
  return [...m.values()].sort((a, b) => a.huyen.localeCompare(b.huyen, "vi") || a.ten.localeCompare(b.ten, "vi") || a.ma.localeCompare(b.ma, "vi", { numeric: true }));
}

/** Tên tệp an toàn: bỏ dấu, chỉ chữ số/chữ thường/gạch nối. */
export function tenTepAnToan(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "khong-ten";
}

/**
 * Bảng ghép: mỗi dòng "mã cũ ; tên đơn vị mới" (phân cách ; , tab, hoặc →). Dòng trống, dòng bắt đầu bằng # bỏ qua.
 * Không có bảng ghép → mỗi giá trị trường đơn vị là một gói.
 */
export function ghepDonVi(goc: DonViGoc[], bangGhep: string | null): { donVi: DonViTach[]; canhBao: string[] } {
  const canhBao: string[] = [];
  const anh = new Map<string, string>();
  for (const [i, dong] of (bangGhep ?? "").split(/\r?\n/).entries()) {
    const s = dong.trim();
    if (!s || s.startsWith("#")) continue;
    const m = /^(.+?)\s*(?:;|\t|,|→|->)\s*(.+)$/.exec(s);
    if (!m) {
      canhBao.push(`Dòng ${i + 1} của bảng ghép không đúng dạng "mã cũ ; tên mới": ${s}`);
      continue;
    }
    const cu = m[1]!.trim(), moi = m[2]!.trim();
    if (anh.has(cu) && anh.get(cu) !== moi) canhBao.push(`Mã ${cu} được ghép vào 2 đơn vị ("${anh.get(cu)}", "${moi}") — giữ đơn vị đầu. Xã cũ bị chia cần ranh giới xã mới, không ghép được theo mã.`);
    else anh.set(cu, moi);
  }
  const coBang = anh.size > 0;
  if (coBang) {
    const thua = [...anh.keys()].filter((k) => !goc.some((g) => g.ma === k));
    if (thua.length) canhBao.push(`${thua.length} mã trong bảng ghép không có trong dữ liệu: ${thua.slice(0, 20).join(", ")}${thua.length > 20 ? "…" : ""}`);
  }
  const nhom = new Map<string, DonViTach>();
  const chuaGhep: string[] = [];
  for (const g of goc) {
    const moi = anh.get(g.ma);
    if (coBang && moi === undefined) chuaGhep.push(`${g.ma}${g.ten ? ` (${g.ten})` : ""}`);
    const khoa = moi ?? g.ma;
    let d = nhom.get(khoa);
    if (!d) {
      const ten = moi ?? (g.ten || g.ma || "(trống)");
      d = { ma: khoa, ten, huyen: moi ? "" : g.huyen, maGoc: [], soLo: 0, dienTich: 0, sttTu: g.sttTu, sttDen: g.sttDen, tep: "" };
      nhom.set(khoa, d);
    }
    d.maGoc.push(g.ma);
    d.soLo += g.soLo;
    d.dienTich += g.dienTich;
    d.sttTu = Math.min(d.sttTu, g.sttTu);
    d.sttDen = Math.max(d.sttDen, g.sttDen);
    if (moi && g.huyen && !d.huyen.split(", ").includes(g.huyen)) d.huyen = d.huyen ? `${d.huyen}, ${g.huyen}` : g.huyen;
  }
  if (chuaGhep.length) canhBao.push(`${chuaGhep.length} mã chưa có trong bảng ghép — giữ thành gói riêng: ${chuaGhep.slice(0, 15).join(", ")}${chuaGhep.length > 15 ? "…" : ""}`);
  const dung = new Set<string>();
  const donVi = [...nhom.values()].map((d) => {
    let ten = `xa-${tenTepAnToan(d.ma)}${d.ten && d.ten !== d.ma ? `-${tenTepAnToan(d.ten)}` : ""}`;
    while (dung.has(ten)) ten += "-1";
    dung.add(ten);
    return { ...d, tep: `${ten}.gpkg` };
  });
  return { donVi, canhBao };
}

/** Nhóm 03 loại rừng / hiện trạng của một bản ghi (cùng quy tắc với `phanLoaiRung`). */
export function nhomBanGhi(ch: CauHinhRung, v3: GiaTriMI, vh: GiaTriMI | undefined): { a: string; b: string } {
  const a = (["A1", "A2", "A3"] as const).find((k) => thuocTap(v3, ch.maA[k])) ?? (thuocTap(v3, ch.maNgoaiQH) ? "NGOAI_QH" : "CHO_KIEM_TRA");
  const b = vh === undefined ? "" : (["B1", "B2"] as const).find((k) => thuocTap(vh, ch.maB[k])) ?? (thuocTap(vh, ch.maChuaCoRung) ? "CHUA_CO_RUNG" : "CHO_KIEM_TRA");
  return { a, b };
}

const kieuCsvt = (t: Pick<TruongMI, "kieu">) => (t.kieu === "Integer" || t.kieu === "SmallInt" ? "Integer" : t.kieu === "LargeInt" ? "Integer64" : t.kieu === "Float" || t.kieu === "Decimal" ? "Real" : "String");
const oCsv = (v: GiaTriMI) => (v === null ? "" : typeof v === "number" ? String(v) : `"${v.replace(/"/g, '""')}"`);
export const laTruongSo = (t: Pick<TruongMI, "kieu">) => kieuCsvt(t) !== "String";

/** CSV (UTF-8) + .csvt (kiểu cột) thuộc tính của một đơn vị — đọc .DAT trong khoảng [sttTu, sttDen]. */
export interface CotThem {
  ten: string[];
  kieu: ("String" | "Integer" | "Real")[];
  giaTri: Map<number, (string | number)[]>;
}

/**
 * `sttChon` (chia theo ranh giới): lấy đúng các bản ghi này, bỏ qua `truongMa`/`maGoc`.
 * `them`: cột bổ sung theo stt (vd. đơn vị mới, % diện tích nằm ngoài đơn vị).
 */
export async function csvThuocTinh(nguon: NguonByte, dau: DauDat, ma: MaHoaMapInfo, ch: CauHinhRung, truongMa: string, maGoc: string[], pham: [number, number], tenTep: string, sttChon?: number[], them?: CotThem): Promise<{ csv: string; csvt: string; so: number }> {
  const t = dau.truong.find((x) => x.ten === truongMa);
  if (!t && !sttChon) throw new Error(`Không có trường "${truongMa}".`);
  const chonStt = sttChon ? new Set(sttChon) : null;
  const t3 = dau.truong.find((x) => x.ten === ch.truong3LR);
  const tHT = ch.truongHT ? dau.truong.find((x) => x.ten === ch.truongHT) : undefined;
  const tap = new Set(maGoc);
  const goc = tenTep.replace(/\.[^.]+$/, "");
  const ten = [...dau.truong.map((x) => x.ten), "nguon_tep", "nguon_stt", "ma_doi_tuong", "nhom_3lr", "nhom_hien_trang", ...(them?.ten ?? [])];
  const dong: string[] = [ten.map((x) => `"${x}"`).join(",")];
  const csvt = [...dau.truong.map(kieuCsvt), "String", "Integer", "String", "String", "String", ...(them?.kieu ?? [])].map((x) => `"${x}"`).join(",");
  // Đọc đúng khoảng bản ghi của đơn vị (bản ghi một xã thường liền nhau) — không quét lại cả tệp cho mỗi xã.
  const phu: DauDat = { ...dau, doDaiDau: dau.doDaiDau + (pham[0] - 1) * dau.doDaiBanGhi, soBanGhi: pham[1] - pham[0] + 1 };
  await duyetDat(nguon, phu, (sttPhu, xoa, r, dv) => {
    const stt = sttPhu + pham[0] - 1;
    if (xoa || (chonStt ? !chonStt.has(stt) : !tap.has(chuoi(giaTri(r, dv, t!, ma))))) return;
    const v = dau.truong.map((x) => giaTri(r, dv, x, ma));
    const n = nhomBanGhi(ch, t3 ? giaTri(r, dv, t3, ma) : null, tHT ? giaTri(r, dv, tHT, ma) : undefined);
    dong.push([...v.map(oCsv), oCsv(tenTep), String(stt), oCsv(`${goc}#${stt}`), oCsv(n.a), oCsv(n.b), ...(them ? (them.giaTri.get(stt) ?? them.ten.map(() => null)).map((x) => oCsv(x as GiaTriMI)) : [])].join(","));
  });
  return { csv: dong.join("\n") + "\n", csvt: csvt + "\n", so: dong.length - 1 };
}

const qTen = (s: string) => `"${s.replace(/"/g, '""')}"`;
const qGiaTri = (v: string, so: boolean) => (so && /^-?\d+(\.\d+)?$/.test(v) ? v : `'${v.replace(/'/g, "''")}'`);

/**
 * Khung bao (hệ của lớp) theo giá trị trường đơn vị — một lượt đọc hình học (SQLite dialect, không để lại bộ lọc).
 * Dùng làm `-spat` cho từng xã: GDAL đọc theo chỉ mục không gian của .MAP thay vì quét cả tệp (bảng 550 MB: ~20 s → < 1 s mỗi xã).
 */
export async function khungTheoTruong(gdal: GdalMemfs, ds: unknown, tenBang: string, truongMa: string): Promise<Map<string, [number, number, number, number]>> {
  const sql = `SELECT MbrMinX(GEOMETRY) AS x0, MbrMinY(GEOMETRY) AS y0, MbrMaxX(GEOMETRY) AS x1, MbrMaxY(GEOMETRY) AS y1, ${qTen(truongMa)} AS ma FROM ${qTen(tenBang)}`;
  const out = await gdal.ogr2ogr(ds, ["-f", "CSV", "-dialect", "SQLite", "-sql", sql], `khung-${Date.now()}`);
  const vb = new TextDecoder().decode(await gdal.getFileBytes(out.local));
  await gdal.xoa([out.local]);
  const m = new Map<string, [number, number, number, number]>();
  for (const dong of vb.split(/\r?\n/).slice(1)) {
    if (!dong) continue;
    const c = dong.split(",");
    if (c.length < 5 || c[0] === "") continue;
    const ma = c.slice(4).join(",").replace(/^"|"$/g, "").replace(/""/g, '"').trim();
    const [x0, y0, x1, y1] = c.slice(0, 4).map(Number) as [number, number, number, number];
    const k = m.get(ma);
    if (!k) m.set(ma, [x0, y0, x1, y1]);
    else (k[0] = Math.min(k[0], x0)), (k[1] = Math.min(k[1], y0)), (k[2] = Math.max(k[2], x1)), (k[3] = Math.max(k[3], y1));
  }
  return m;
}

/** Gộp khung các mã gốc của một đơn vị (nới 1 m); null nếu có mã không có khung (vd. toàn bản ghi không hình). */
export function khungDonVi(khung: Map<string, [number, number, number, number]>, maGoc: string[]): [number, number, number, number] | null {
  let k: [number, number, number, number] | null = null;
  for (const m of maGoc) {
    const x = khung.get(m);
    if (!x) return null;
    k = k ? [Math.min(k[0], x[0]), Math.min(k[1], x[1]), Math.max(k[2], x[2]), Math.max(k[3], x[3])] : [...x];
  }
  return k ? [k[0] - 1, k[1] - 1, k[2] + 1, k[3] + 1] : null;
}

export interface TuyChonXuatDonVi {
  tenBang: string;
  truongMa: string;
  truongMaLaSo: boolean;
  maGoc: string[];
  truongSo: string[];
  csv: { csv: string; csvt: string };
  projGan: string | null;
  /** Khung bao của đơn vị (khungDonVi) — tăng tốc; thiếu thì quét cả tệp. */
  khung?: [number, number, number, number] | null;
  /** Chia theo ranh giới: các nhóm FID (nhomFid) thay cho điều kiện theo trường. */
  nhom?: NhomFid[];
}

export interface NhomFid {
  where: string;
  khung: [number, number, number, number];
  so: number;
}

/**
 * Chia danh sách FID thành nhóm ≤ `toiDa` (bộ phân tích biểu thức OGR hết bộ nhớ với IN vài nghìn phần tử),
 * gộp dãy liên tiếp thành BETWEEN; mỗi nhóm kèm khung bao (từ lượt vị trí) để GDAL đọc theo chỉ mục không gian.
 */
export function nhomFid(stt: number[], khung: Map<number, [number, number, number, number]>, toiDa = 1500): NhomFid[] {
  const ds = [...stt].sort((a, b) => a - b);
  const ra: NhomFid[] = [];
  for (let i = 0; i < ds.length; i += toiDa) {
    const phan = ds.slice(i, i + toiDa);
    const le: number[] = [], day: string[] = [];
    for (let j = 0; j < phan.length; ) {
      let k = j;
      while (k + 1 < phan.length && phan[k + 1] === phan[k]! + 1) k++;
      if (k - j >= 3) day.push(`(FID BETWEEN ${phan[j]} AND ${phan[k]})`);
      else for (let q = j; q <= k; q++) le.push(phan[q]!);
      j = k + 1;
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const f of phan) {
      const b = khung.get(f);
      if (b) (x0 = Math.min(x0, b[0])), (y0 = Math.min(y0, b[1])), (x1 = Math.max(x1, b[2])), (y1 = Math.max(y1, b[3]));
    }
    const where = [...day, ...(le.length ? [`FID IN (${le.join(",")})`] : [])].join(" OR ");
    ra.push({ where, khung: [x0 - 1, y0 - 1, x1 + 1, y1 + 1], so: phan.length });
  }
  return ra;
}

/** Lượt vị trí: mỗi lô một dòng CSV "stt,x0,y0,x1,y1,px,py,dt" (khung, điểm đại diện GEOS, diện tích hình học m²). */
export async function viTriLo(gdal: GdalMemfs, ds: unknown, tenBang: string): Promise<string> {
  const sql = `SELECT rowid AS stt, MbrMinX(GEOMETRY) AS x0, MbrMinY(GEOMETRY) AS y0, MbrMaxX(GEOMETRY) AS x1, MbrMaxY(GEOMETRY) AS y1, ST_X(ST_PointOnSurface(GEOMETRY)) AS px, ST_Y(ST_PointOnSurface(GEOMETRY)) AS py, ST_Area(GEOMETRY) AS dt FROM ${qTen(tenBang)}`;
  const out = await gdal.ogr2ogr(ds, ["-f", "CSV", "-dialect", "SQLite", "-sql", sql], `vi-tri-${Date.now()}`);
  const vb = new TextDecoder().decode(await gdal.getFileBytes(out.local));
  await gdal.xoa([out.local]);
  return vb;
}

/**
 * Diện tích giao (m², GEOS) giữa các lô `nhom` và ranh giới (GeoJSON trong hệ của bảng, trường "i" = chỉ số đơn vị).
 * Lô và ranh được chép vào một GPKG tạm rồi tính bằng SQL trên GPKG (Spatialite). Có dùng `-spat` → gọi `datLaiBoLoc` sau.
 */
export async function dienTichGiaoRanh(gdal: GdalMemfs, ds: unknown, ranhGeoJson: string, nhom: NhomFid[], tienDo?: (s: string) => void): Promise<Map<number, [number, number][]>> {
  const ten = `giao-${Date.now()}`;
  let out: { local: string } | null = null;
  for (const [k, n] of nhom.entries()) {
    tienDo?.(`chép lô chạm ranh ${k + 1}/${nhom.length}`);
    out = await gdal.ogr2ogr(ds, ["-f", "GPKG", ...(out ? ["-update", "-append"] : ["-lco", "GEOMETRY_NAME=geom"]), "-where", n.where, "-spat", ...n.khung.map(String), "-preserve_fid", "-nln", "lo", "-nlt", "PROMOTE_TO_MULTI"], ten);
  }
  const giao = new Map<number, [number, number][]>();
  if (!out) return giao;
  const [pRanh] = await gdal.ghi([new File([ranhGeoJson], `${ten}-ranh.geojson`)]);
  const r = await gdal.open(pRanh!);
  if (!r.datasets.length) throw new Error(`GDAL không đọc được ranh giới: ${r.errors.map((e) => e.message).join("; ")}`);
  await gdal.ogr2ogr(r.datasets[0], ["-f", "GPKG", "-update", "-nln", "ranh", "-lco", "GEOMETRY_NAME=geom", "-nlt", "PROMOTE_TO_MULTI"], ten);
  await gdal.close(r.datasets[0]);
  tienDo?.("tính diện tích giao (GEOS)");
  const g = await gdal.open(out.local);
  // Lô tự cắt (vd. hình nơ) làm GEOS báo lỗi topology. ST_Buffer(…, 0) chỉ giữ thùy có chiều dương nên ghép thêm
  // ST_Buffer(ST_Reverse(…), 0) để giữ đủ các thùy — CHỈ để tính diện tích; hình gốc không đổi.
  // Dòng i = -1: diện tích của chính hình đã chỉnh (thay ST_Area của hình tự cắt, vốn bị các thùy triệt tiêu nhau).
  const sua = "(CASE WHEN ST_IsValid(l.geom) THEN l.geom ELSE ST_Union(ST_Buffer(l.geom, 0), ST_Buffer(ST_Reverse(l.geom), 0)) END)";
  const sql = `SELECT l.fid AS stt, r.i AS i, ST_Area(ST_Intersection(${sua}, r.geom)) AS dt FROM lo l JOIN ranh r ON MbrIntersects(l.geom, r.geom) AND ST_Intersects(l.geom, r.geom) UNION ALL SELECT l.fid, -1, ST_Area(${sua}) FROM lo l WHERE NOT ST_IsValid(l.geom)`;
  const q = await gdal.ogr2ogr(g.datasets[0], ["-f", "CSV", "-sql", sql], `${ten}-kq`);
  const vb = new TextDecoder().decode(await gdal.getFileBytes(q.local));
  await gdal.close(g.datasets[0]);
  await gdal.xoa([out.local, pRanh!, q.local]);
  for (const dong of vb.split(/\r?\n/).slice(1)) {
    if (!dong) continue;
    const [a, b, c] = dong.split(",");
    const dt = Number(c);
    if (!Number.isFinite(dt)) continue;
    const st = Number(a);
    let x = giao.get(st);
    if (!x) giao.set(st, (x = []));
    x.push([Number(b), dt]);
  }
  return giao;
}

/** Xuất .gpkg của một đơn vị. Dọn tệp tạm trong MEMFS sau khi lấy bytes. */
export async function xuatGpkgDonVi(gdal: GdalMemfs, ds: unknown, o: TuyChonXuatDonVi): Promise<{ bytes: Uint8Array; soHinh: number }> {
  if (o.nhom) return xuatGpkgNhom(gdal, ds, o);
  const where = o.maGoc.length === 1 && o.maGoc[0] === "" ? `${qTen(o.truongMa)} IS NULL OR ${qTen(o.truongMa)} = ''` : `${qTen(o.truongMa)} IN (${o.maGoc.map((v) => qGiaTri(v, o.truongMaLaSo)).join(", ")})`;
  const chon = [...new Set(o.truongSo)];
  const args = ["-f", "GPKG", "-where", where, "-preserve_fid", "-lco", "FID=nguon_stt", "-lco", "GEOMETRY_NAME=geom", "-nln", "lo_rung", "-nlt", "PROMOTE_TO_MULTI"];
  if (chon.length) args.push("-select", chon.join(","));
  if (o.projGan) args.push("-a_srs", o.projGan);
  if (o.khung) args.push("-spat", ...o.khung.map(String));
  const ten = `goi-${Date.now()}`;
  const out = await gdal.ogr2ogr(ds, args, ten);
  // Lưu ý: `-spat` để lại bộ lọc trên lớp nguồn — xã sau đặt `-spat` riêng (ghi đè); xong cả lượt phải gọi `datLaiBoLoc`.
  return themThuocTinh(gdal, out, ten, o);
}

async function xuatGpkgNhom(gdal: GdalMemfs, ds: unknown, o: TuyChonXuatDonVi): Promise<{ bytes: Uint8Array; soHinh: number }> {
  const chon = [...new Set(o.truongSo)];
  const ten = `goi-${Date.now()}`;
  let out: { local: string } | null = null;
  for (const n of o.nhom!) {
    const args = ["-f", "GPKG", ...(out ? ["-update", "-append"] : ["-lco", "FID=nguon_stt", "-lco", "GEOMETRY_NAME=geom"]), "-where", n.where, "-spat", ...n.khung.map(String), "-preserve_fid", "-nln", "lo_rung", "-nlt", "PROMOTE_TO_MULTI"];
    // `-append` không nhận `-select` (GDAL ERROR 5): nhóm sau ghi nối vào lớp đã có → chỉ các trường đã tạo ở nhóm đầu được chép.
    if (!out && chon.length) args.push("-select", chon.join(","));
    if (!out && o.projGan) args.push("-a_srs", o.projGan);
    out = await gdal.ogr2ogr(ds, args, ten);
  }
  if (!out) throw new Error("Đơn vị không có lô nào.");
  return themThuocTinh(gdal, out, ten, o);
}

async function themThuocTinh(gdal: GdalMemfs, out: { local: string }, ten: string, o: TuyChonXuatDonVi): Promise<{ bytes: Uint8Array; soHinh: number }> {
  const csvTen = `thuoc_tinh_${Date.now()}`;
  const [pCsv] = await gdal.ghi([new File([o.csv.csv], `${csvTen}.csv`), new File([o.csv.csvt], `${csvTen}.csvt`)]);
  const c = await gdal.open(pCsv!);
  if (!c.datasets.length) throw new Error(`GDAL không đọc được bảng thuộc tính: ${c.errors.map((e) => e.message).join("; ")}`);
  await gdal.ogr2ogr(c.datasets[0], ["-f", "GPKG", "-update", "-nln", "thuoc_tinh"], ten);
  await gdal.close(c.datasets[0]);
  const bytes = await gdal.getFileBytes(out.local);
  let soHinh = -1;
  const g = await gdal.open(out.local);
  if (g.datasets.length) {
    const inf = (await gdal.ogrinfo(g.datasets[0], ["-so"])) as { layers?: { name: string; featureCount: number }[] };
    soHinh = inf.layers?.find((l) => l.name === "lo_rung")?.featureCount ?? -1;
    await gdal.close(g.datasets[0]);
  }
  await gdal.xoa([out.local, pCsv!, pCsv!.replace(/\.csv$/, ".csvt")]);
  return { bytes, soHinh };
}

/**
 * gdal3.js dùng lại lớp nguồn giữa các lệnh: `-spat` không kèm `-sql` để lại bộ lọc không gian trên lớp → các lệnh sau
 * (kể cả SQLite dialect) trả THIẾU đối tượng. Một truy vấn OGR SQL đặt lại bộ lọc (quét cả bảng một lần, ~20 s với bảng 550 MB).
 * Gọi trong `finally` sau lượt tách. Đã kiểm thử ở test/rung.test.ts.
 */
export async function datLaiBoLoc(gdal: GdalMemfs, ds: unknown, tenBang: string): Promise<void> {
  const r = await gdal.ogr2ogr(ds, ["-f", "CSV", "-sql", `SELECT * FROM ${qTen(tenBang)} WHERE FID < 0`], `bo-loc-${Date.now()}`);
  await gdal.xoa([r.local]);
}

/** Câu lệnh lấy lớp hiển thị từ một gói xã: hình `lo_rung` nối thuộc tính `thuoc_tinh` theo `nguon_stt`, lọc theo nhóm. */
export function cauLenhGoi(ch: CauHinhRung, lop: LopXuatRung): string {
  return `SELECT l.geom AS geom, t.* FROM lo_rung l JOIN (SELECT * FROM thuoc_tinh WHERE ${dieuKien(ch, lop)}) t ON t.nguon_stt = l.nguon_stt`;
}
