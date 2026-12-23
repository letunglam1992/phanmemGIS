/**
 * Phần xử lý hình học bản đồ rừng qua GDAL (gdal3.js — chạy trên máy, đọc thẳng bộ TAB gốc, không sửa tệp gốc):
 * - xuất GeoPackage nhiều lớp (A1–A3, B1–B2, chờ kiểm tra, lỗi hình học, lớp gốc gộp) — giữ toàn bộ thuộc tính, KHÔNG
 *   làm tròn tọa độ, không sửa hình học; thêm mã đối tượng duy nhất và truy vết nguồn (tên tệp, số thứ tự bản ghi);
 * - tạo lớp hiển thị cho bản đồ chính (có thể đơn giản hóa hình học CHỈ để vẽ — số liệu, xuất tệp dùng hình gốc);
 * - tính diện tích hình học trên mặt phẳng chiếu của lớp (mét vuông) và kiểm tra hình học hợp lệ (GEOS: ST_IsValid).
 * Kiểm tra trên dữ liệu thật (bản đồ rừng Sơn La 300.347 lô): xuất GPKG lớp đặc dụng 2 s; kiểm tra hợp lệ toàn tỉnh ~60 s.
 */
import type { GdalJs, GdalMemfs, LopGdal } from "../nhap/gdal-mapinfo";
import { sqlNhom, NHOM_A, NHOM_B, type CauHinhRung, type MaNhom } from "./phan-tich";

export type LopXuatRung = MaNhom | "A_cho" | "B_cho" | "LOI_HINH_HOC" | "GOC";

export const TEN_LOP_XUAT: Record<LopXuatRung, string> = {
  A1: "A1_RUNG_DAC_DUNG",
  A2: "A2_RUNG_PHONG_HO",
  A3: "A3_RUNG_SAN_XUAT",
  B1: "B1_RUNG_TU_NHIEN",
  B2: "B2_RUNG_TRONG",
  A_cho: "CHO_KIEM_TRA_QUY_HOACH",
  B_cho: "CHO_KIEM_TRA_HIEN_TRANG",
  LOI_HINH_HOC: "LOI_HINH_HOC",
  GOC: "GOC_TONG_HOP",
};

export const NHAN_LOP_XUAT: Record<LopXuatRung, string> = {
  ...(Object.fromEntries([...NHOM_A, ...NHOM_B].map((n) => [n.ma, `${n.ma} – ${n.nhan}`])) as Record<MaNhom, string>),
  A_cho: "Chưa xác định / chờ kiểm tra (quy hoạch)",
  B_cho: "Chưa xác định / chờ kiểm tra (hiện trạng)",
  LOI_HINH_HOC: "Lỗi hình học (vùng không hợp lệ, rỗng)",
  GOC: "Lớp gốc tổng hợp (toàn bộ bản ghi)",
};

const qTen = (s: string) => `"${s.replace(/"/g, '""')}"`;
const qChu = (s: string) => `'${s.replace(/'/g, "''")}'`;

export function dieuKien(ch: CauHinhRung, lop: LopXuatRung): string {
  if (lop === "GOC") return "1 = 1";
  if (lop === "LOI_HINH_HOC") return "(GEOMETRY IS NULL OR NOT ST_IsValid(GEOMETRY))";
  return sqlNhom(ch, lop);
}

/** Câu lệnh SQLite: mọi trường gốc + mã duy nhất + truy vết nguồn. `rowid` = số thứ tự bản ghi MapInfo (FID). */
export function cauLenhLop(tenBang: string, tenTep: string, ch: CauHinhRung, lop: LopXuatRung): string {
  const goc = tenTep.replace(/\.[^.]+$/, "");
  return `SELECT *, ${qChu(tenTep)} AS nguon_tep, rowid AS nguon_stt, ${qChu(`${goc}#`)} || rowid AS ma_doi_tuong, ${qChu(TEN_LOP_XUAT[lop])} AS lop_tach FROM ${qTen(tenBang)} WHERE ${dieuKien(ch, lop)}`;
}

export interface TuyChonGpkg {
  tenBang: string;
  tenTep: string;
  cauHinh: CauHinhRung;
  lop: LopXuatRung[];
  /** Chuỗi PROJ của hệ đã xác nhận — chỉ GÁN hệ (không chuyển tọa độ); null = giữ hệ khai trong tệp. */
  projGan: string | null;
  tienDo?: (lop: LopXuatRung, i: number, n: number) => void;
}

const KHOI_GHI = 8 * 1024 * 1024, TEN_RA = "ban-do-rung";
type GdalXuat = GdalJs & Partial<Pick<GdalMemfs, "moDia" | "layDia" | "boDia" | "docDoan" | "xoa">>;

/**
 * Xuất một tệp .gpkg nhiều lớp, đưa ra `ghi` từng khối. Trả cỡ tệp và số đối tượng mỗi lớp (đếm lại từ tệp kết quả).
 * Bảng toàn tỉnh cho tệp 2–3 GB: tệp đang ghi nằm trên đĩa (`moDia`), không gom vào bộ nhớ. Tệp tạm luôn được dọn, kể cả khi lỗi.
 */
export async function xuatGpkgRung(gdal: GdalXuat, ds: unknown, o: TuyChonGpkg, ghi: (b: Uint8Array) => Promise<void>): Promise<{ co: number; soDoiTuong: Record<string, number> }> {
  if (!o.lop.length) throw new Error("Chưa chọn lớp nào để xuất.");
  let duongDan: string | null = null;
  const trenDia = !!(await gdal.moDia?.(`${TEN_RA}.gpkg`));
  try {
    for (let i = 0; i < o.lop.length; i++) {
      const lop = o.lop[i]!;
      o.tienDo?.(lop, i, o.lop.length);
      const args: string[] = ["-f", "GPKG", ...(duongDan ? ["-update"] : []), "-dialect", "SQLite", "-sql", cauLenhLop(o.tenBang, o.tenTep, o.cauHinh, lop), "-nln", TEN_LOP_XUAT[lop], "-nlt", "PROMOTE_TO_MULTI"];
      if (o.projGan) args.push("-a_srs", o.projGan);
      const ra: { local: string } = await gdal.ogr2ogr(ds, args, TEN_RA);
      duongDan = ra.local;
    }
    const soDoiTuong: Record<string, number> = {};
    if (gdal.ogrinfo) {
      const g = (await gdal.open(duongDan!)) as { datasets: unknown[] };
      const inf = (await gdal.ogrinfo(g.datasets[0], ["-so"])) as { layers?: { name: string; featureCount: number }[] };
      for (const l of inf.layers ?? []) soDoiTuong[l.name] = l.featureCount;
      await gdal.close(g.datasets[0]);
    }
    let co = 0;
    const dua = async (b: Uint8Array) => ((co += b.length), void (await ghi(b)));
    if (trenDia) {
      const f = await gdal.layDia!();
      for (let tu = 0; tu < f.size; tu += KHOI_GHI) await dua(new Uint8Array(await f.slice(tu, tu + KHOI_GHI).arrayBuffer()));
    } else if (gdal.docDoan) {
      for (let b = await gdal.docDoan(duongDan!, 0, KHOI_GHI); b.length; b = await gdal.docDoan(duongDan!, co, KHOI_GHI)) await dua(b);
    } else await dua(await gdal.getFileBytes(duongDan!));
    return { co, soDoiTuong };
  } finally {
    if (trenDia) await gdal.boDia?.();
    else await gdal.xoa?.([`/output/${TEN_RA}.gpkg`]);
  }
}

export interface TuyChonHienThi {
  tenBang: string;
  tenTep: string;
  cauHinh: CauHinhRung;
  lop: LopXuatRung;
  /** Dung sai đơn giản hóa (m) chỉ để vẽ; 0 = hình gốc. */
  donGianHoa: number;
  /** Trường giữ lại ở lớp hiển thị (tìm theo tiểu khu/khoảnh/lô, nhãn). */
  truong: string[];
  /** Chỉ lấy trong khung [xmin, ymin, xmax, ymax] (hệ của lớp) — dùng cho phân tích chồng lấn hình gốc theo vùng. */
  khung?: [number, number, number, number];
  /** Điều kiện SQL riêng thay cho điều kiện của nhóm (vd. "rowid IN (5, 9)" khi nạp lô tìm được) và tên lớp. */
  dieuKienRieng?: { sql: string; ten: string };
}

/** Trích một lớp ra MIF/MID trong bộ nhớ (để bộ đọc MIF của phần mềm dựng lớp). */
export async function lopHienThi(gdal: GdalJs, ds: unknown, o: TuyChonHienThi): Promise<LopGdal> {
  const chon = [...new Set(o.truong)].map(qTen).join(", ");
  const ten = o.dieuKienRieng?.ten ?? TEN_LOP_XUAT[o.lop];
  const sql = `SELECT ${chon ? `${chon}, ` : ""}rowid AS nguon_stt, GEOMETRY FROM ${qTen(o.tenBang)} WHERE ${o.dieuKienRieng?.sql ?? dieuKien(o.cauHinh, o.lop)}`;
  const args = ["-f", "MapInfo File", "-dsco", "FORMAT=MIF", "-dialect", "SQLite", "-sql", sql, "-nln", ten];
  if (o.donGianHoa > 0) args.push("-simplify", String(o.donGianHoa));
  if (o.khung) args.push("-spat", ...o.khung.map(String));
  const out = await gdal.ogr2ogr(ds, args, `hien-thi-${ten}`);
  const tep = out.all?.length ? out.all : [out];
  const mif = tep.find((f) => /\.mif$/i.test(f.local)), mid = tep.find((f) => /\.mid$/i.test(f.local));
  if (!mif) throw new Error("GDAL không tạo được lớp hiển thị.");
  return { tenLop: ten, mif: await gdal.getFileBytes(mif.local), mid: mid ? await gdal.getFileBytes(mid.local) : null };
}

export interface HinhHocLo {
  stt: number;
  dienTichM2: number;
  hopLe: boolean;
  soPhan: number;
  kieu: string;
}

/** Diện tích hình học (m², trên mặt phẳng chiếu của lớp) + kiểm tra hợp lệ cho mọi đối tượng. */
export async function kiemTraHinhHoc(gdal: GdalJs, ds: unknown, tenBang: string): Promise<HinhHocLo[]> {
  return docCsvHinhHoc(await csvHinhHoc(gdal, ds, tenBang));
}

/** Như `kiemTraHinhHoc` nhưng trả CSV thô (chuyển sang luồng nền đọc — tránh dựng 300 nghìn đối tượng ở luồng chính). */
export async function csvHinhHoc(gdal: GdalJs, ds: unknown, tenBang: string): Promise<string> {
  const sql = `SELECT rowid AS stt, ST_Area(GEOMETRY) AS dt, ST_IsValid(GEOMETRY) AS hl, ST_NumGeometries(GEOMETRY) AS sp, ST_GeometryType(GEOMETRY) AS kh FROM ${qTen(tenBang)}`;
  const out = await gdal.ogr2ogr(ds, ["-f", "CSV", "-dialect", "SQLite", "-sql", sql], "hinh-hoc");
  return new TextDecoder().decode(await gdal.getFileBytes(out.local));
}

export function docCsvHinhHoc(csv: string): HinhHocLo[] {
  const dong = csv.split(/\r?\n/);
  const kq: HinhHocLo[] = [];
  for (let i = 1; i < dong.length; i++) {
    const p = dong[i]!.split(",");
    if (p.length < 4 || p[0] === "") continue;
    kq.push({ stt: Number(p[0]), dienTichM2: p[1] === "" ? NaN : Number(p[1]), hopLe: p[2] === "1", soPhan: p[3] === "" ? 0 : Number(p[3]), kieu: p[4] ?? "" });
  }
  return kq;
}
