/**
 * Sao lưu, chuyển máy: một tệp .gisluu (ZIP) gồm tài khoản đang dùng, cài đặt, dự án tự lưu, danh mục dự án, gói bản đồ.
 * Mật khẩu chỉ có dạng băm. Khóa AI không đưa vào trừ khi người dùng tích chọn. Không có dữ liệu của tài khoản khác trên máy.
 */
import { goiGhi, moDuAnNen } from "../nen/may-nen";
import type { DuAnDanhMuc } from "../loi/danh-muc";
import type { ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { chuDeCua } from "../loi/rung/goi-du-lieu";
import { khoaCua, nhanTaiKhoan, phienHienTai, type TaiKhoan } from "../loi/tai-khoan";
import { docChuZip, docMucZip, mucLucZip, moZipGhi, type MucZip, type NguonDoan } from "../loi/zip-doan";
import { taiXuongDan } from "../tai-xuong";
import { CSDL_DANH_MUC, docDanhMuc, ghiDanhMuc } from "./kho-danh-muc";
import { CSDL, datBanTuLuu, docBanTuLuu, dsTuLuu, type BanTuLuu } from "./kho-du-an";
import { docCacGoiRung, docKhoiXa, ghiGoiTheoXa } from "./kho-rung";

export const DUOI_SAO_LUU = "gisluu";
const LOAI = "sao-luu-gis-son-la";
/** Khóa cài đặt riêng tài khoản và khóa dùng chung của máy. Nhật ký tải xuống không đưa vào (đường dẫn của máy cũ). */
const KHOA_RIENG = ["bvtd-cai-dat", "bvtd-ban-in", "bvtd-mau-bao-cao", "bvtd-phieu", "bvtd-mau-kieu", "bvtd-mau-ban-in", "bvtd-mau-so-do", "bvtd-mau-ho-so", "bvtd-mau-tim-khu", "bvtd-du-an-gan-day"], KHOA_AI = "bvtd-cau-hinh-ai";
const KHOA_CHUNG = ["bvtd-rung-xa-lop", "bvtd-bat-diem", "bvtd-hien-ban-do-xa", "bvtd-nhom-goi"];

export interface ChiMucSaoLuu {
  loai: typeof LOAI; phienBan: 1; phanMem: string; luc: string;
  taiKhoan: { ten: string; hoTen: string };
  coKhoaAi: boolean;
  duAn: { tep: string; ten: string; luc: string; soLop: number }[];
  soDanhMuc: number;
  goi: { chuDe: string; ten: string; ngayTao: string; co: number }[];
}
const chuZ = (s: unknown) => new TextEncoder().encode(JSON.stringify(s));

export async function saoLuu(tc: { goi: string[]; khoaAi: boolean }, bao: (s: string) => void): Promise<string | null> {
  const tk = phienHienTai();
  if (!tk) throw new Error("Chưa đăng nhập.");
  const d = new Date(), hai = (n: number) => String(n).padStart(2, "0");
  const tep = await taiXuongDan(`Sao-luu-GIS-Son-La_${tk.ten}_${d.getFullYear()}-${hai(d.getMonth() + 1)}-${hai(d.getDate())}.${DUOI_SAO_LUU}`);
  if (!tep) return null;
  try {
    const z = moZipGhi((b) => tep.ghi(b));
    bao("Đang ghi tài khoản, cài đặt, dự án…");
    const rieng: Record<string, string> = {}, chung: Record<string, string> = {};
    for (const k of [...KHOA_RIENG, ...(tc.khoaAi ? [KHOA_AI] : [])]) { const v = localStorage.getItem(khoaCua(k, tk)); if (v !== null) rieng[k] = v; }
    for (const k of KHOA_CHUNG) { const v = localStorage.getItem(k); if (v !== null) chung[k] = v; }
    await z.them("tai-khoan.json", chuZ(tk));
    await z.them("cai-dat.json", chuZ({ rieng, chung }));
    const duAn: ChiMucSaoLuu["duAn"] = [];
    for (const [i, m] of (await dsTuLuu()).entries()) {
      const b = await docBanTuLuu(m.khoa);
      if (!b) throw new Error(`Không đọc được bản tự lưu của dự án "${m.duAn.ten}".`);
      const ten = `du-an/${i + 1}.bvtd`;
      await z.them(ten, await goiGhi("luuDuAn", [b.duAn]));
      duAn.push({ tep: ten, ten: b.duAn.ten, luc: b.luc, soLop: b.duAn.lop.length });
    }
    const dm = await docDanhMuc();
    await z.them("danh-muc.json", chuZ(dm));
    const goi: ChiMucSaoLuu["goi"] = [];
    for (const g of await docCacGoiRung()) {
      const cd = chuDeCua(g);
      if (!tc.goi.includes(cd)) continue;
      let co = 0;
      await z.them(`goi/${cd}/chi-muc.json`, chuZ(g));
      for (const [i, x] of g.xa.entries()) {
        const b = await docKhoiXa(cd, x.ma);
        co += b.length;
        await z.them(`goi/${cd}/${x.ma}.bin`, b);
        if (i % 5 === 0) bao(`Đang ghi gói "${g.tenChuDe ?? "Bản đồ rừng"}": ${i + 1}/${g.xa.length} xã…`);
      }
      goi.push({ chuDe: cd, ten: g.tenChuDe ?? "Bản đồ rừng (3 loại rừng, hiện trạng)", ngayTao: g.ngayTao, co });
    }
    const cm: ChiMucSaoLuu = { loai: LOAI, phienBan: 1, phanMem: __PHIEN_BAN__, luc: d.toISOString(), taiKhoan: { ten: tk.ten, hoTen: tk.hoTen }, coKhoaAi: tc.khoaAi && KHOA_AI in rieng, duAn, soDanhMuc: dm.length, goi };
    await z.them("chi-muc.json", chuZ(cm)); // ghi cuối: tệp ghi dở không có chỉ mục
    await z.xong();
    return await tep.xong();
  } catch (e) {
    await tep.huy().catch(() => {});
    throw e;
  }
}

export interface TepSaoLuu { cm: ChiMucSaoLuu; n: NguonDoan; ml: Map<string, MucZip> }
export async function moSaoLuu(n: NguonDoan): Promise<TepSaoLuu> {
  const ml = await mucLucZip(n), s = await docChuZip(n, ml, "chi-muc.json"), cm = s ? (JSON.parse(s) as ChiMucSaoLuu) : null;
  if (cm?.loai !== LOAI) throw new Error("Đây không phải tệp sao lưu của GIS Sơn La.");
  if (cm.phienBan > 1) throw new Error("Tệp sao lưu do phiên bản phần mềm mới hơn tạo. Cập nhật phần mềm rồi khôi phục.");
  return { cm, n, ml };
}
export interface ChonKhoiPhuc { caiDat: boolean; duAn: boolean; danhMuc: boolean; goi: string[] }

/**
 * Khôi phục. Đang đăng nhập: đưa dữ liệu vào tài khoản đang dùng, không đổi mật khẩu. Ở màn hình đăng nhập: tạo tài khoản như trong tệp.
 * Thứ tự: đọc và kiểm hết phần nhỏ trước khi ghi, gói bản đồ ghi sau cùng.
 */
export async function khoiPhucSaoLuu(t: TepSaoLuu, c: ChonKhoiPhuc, bao: (s: string) => void): Promise<{ tk: TaiKhoan; xong: string[] }> {
  bao("Đang kiểm tra tệp sao lưu…");
  const doc = async <T,>(ten: string): Promise<T> => {
    const s = await docChuZip(t.n, t.ml, ten);
    if (s === null) throw new Error(`Tệp sao lưu thiếu phần ${ten}.`);
    return JSON.parse(s) as T;
  };
  const cd = c.caiDat ? await doc<{ rieng: Record<string, string>; chung: Record<string, string> }>("cai-dat.json") : null;
  const dm = c.danhMuc ? await doc<DuAnDanhMuc[]>("danh-muc.json") : [];
  const da: BanTuLuu[] = [];
  if (c.duAn) for (const x of t.cm.duAn) {
    const m = t.ml.get(x.tep);
    if (!m) throw new Error(`Tệp sao lưu thiếu dự án "${x.ten}".`);
    da.push({ duAn: await moDuAnNen(await docMucZip(t.n, m)), luc: x.luc });
  }
  for (const g of c.goi) if (!t.ml.has(`goi/${g}/chi-muc.json`)) throw new Error(`Tệp sao lưu thiếu gói ${g}.`);
  const xong: string[] = [];
  const dang = phienHienTai(), tk = dang ?? nhanTaiKhoan(await doc<TaiKhoan>("tai-khoan.json"));
  if (!dang) xong.push(`tài khoản "${tk.ten}"`);
  if (cd) {
    for (const k of [...KHOA_RIENG, KHOA_AI]) if (typeof cd.rieng[k] === "string") localStorage.setItem(khoaCua(k, tk), cd.rieng[k]!);
    for (const k of KHOA_CHUNG) if (typeof cd.chung[k] === "string") localStorage.setItem(k, cd.chung[k]!);
    xong.push("cài đặt");
  }
  if (dm.length) {
    await ghiDanhMuc(dm, khoaCua(CSDL_DANH_MUC, tk));
    xong.push(`${dm.length} dự án trong danh mục`);
  }
  if (da.length) {
    await datBanTuLuu(da, khoaCua(CSDL, tk));
    xong.push(`${da.length} dự án tự lưu`);
  }
  for (const g of c.goi) {
    const cm = await doc<ChiMucGoiRung>(`goi/${g}/chi-muc.json`), ten = cm.tenChuDe ?? "Bản đồ rừng";
    await ghiGoiTheoXa(cm, (x) => {
      const m = t.ml.get(`goi/${g}/${x.ma}.bin`);
      if (!m) throw new Error(`Tệp sao lưu thiếu dữ liệu ${x.ten} của gói "${ten}".`);
      return docMucZip(t.n, m);
    }, (i, n) => i % 5 === 0 && bao(`Đang nạp gói "${ten}": ${i}/${n} xã…`));
    xong.push(`gói "${ten}"`);
  }
  return { tk, xong };
}
