/**
 * Xuất trọn bộ hồ sơ một dự án: gọi lại đúng các phép tính và hàm xuất đang dùng ở từng hộp riêng, gom thành nhiều tệp kèm danh mục.
 * Mục nào không làm được thì ghi lý do vào danh mục, các mục khác vẫn chạy.
 */
import { goiYCot } from "../loi/chon-cot";
import { ghiDuAn } from "../loi/du-an";
import { laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { khungBao, moiToaDo, type DuAn, type DoiTuong, type LopDuLieu } from "../loi/kieu";
import { TUY_CHON_MAC_DINH } from "../loi/phan-tich/chong-lan";
import { doiHeDoiTuong } from "../loi/phan-tich/chuan-bi";
import { duongThanhVung } from "../loi/phan-tich/xu-ly";
import type { CotThua } from "../loi/phan-tich/thu-hoi";
import { chuDeCua, type ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { xuatBaoCaoExcel, xuatBaoCaoPdf } from "../loi/xuat/bao-cao";
import { VI_TRI, xuatHienTrangWord, type ThongTinHT } from "../loi/xuat/bao-cao-hien-trang";
import { tyLeVua, type KhoGiay } from "../loi/xuat/ban-in";
import { TUY_CHON_BAN_VE, type LopXuat } from "../loi/xuat/chung";
import { ghiDocx, type Khoi } from "../loi/xuat/docx";
import type { DinhDangGis, GdalGhi } from "../loi/xuat/gis";
import { timKe, type Khu } from "../loi/xuat/so-do";
import { chuNguon, coChuGoiY, lapBangDo } from "../loi/xuat/toa-do-thua";
import { goiNen } from "../nen/may-nen";
import { anhViTri } from "./anh-ban-do";
import { docPhongPdf, phamViLop } from "./HopBanIn";
import { anhNguon } from "./HopHienTrang";
import { docMauBaoCao } from "./HopMauBaoCao";
import { taiRanh } from "./ranh-xa";

export const TAI_LIEU = {
  "ht-word": "Báo cáo hiện trạng dự án (Word)",
  "ht-excel": "Bảng số liệu hiện trạng (Excel)",
  "th-excel": "Thống kê thu hồi theo thửa (Excel)",
  "th-gpmb": "Tệp nhập hồ sơ cho phần mềm GPMB (Excel)",
  "cl-excel": "Kiểm tra chồng lấn ranh với các lớp (Excel)",
  "cl-pdf": "Kiểm tra chồng lấn ranh với các lớp (PDF)",
  "toa-do": "Bảng tọa độ góc ranh (Excel)",
  "so-do": "Sơ đồ khu đất (PDF)",
  "ban-do": "Bản đồ dự án (PDF)",
  dgn: "Bản vẽ MicroStation (DGN)",
  dwg: "Bản vẽ AutoCAD (DWG)",
  dxf: "Bản vẽ trao đổi (DXF)",
  kmz: "Google Earth (KMZ)",
  gpkg: "Dữ liệu GIS (GeoPackage)",
  shp: "Dữ liệu GIS (Shapefile, ZIP)",
  "du-an": "Dự án GIS Sơn La (.bvtd)",
} as const;
export type MaTaiLieu = keyof typeof TAI_LIEU;
/** Phần lưu được thành mẫu: không gồm lớp, vì mỗi dự án có lớp riêng. */
export interface MauHoSo { chon: MaTaiLieu[]; nguonTat: Record<string, boolean>; mauSo: boolean; kho: KhoGiay; ngang: boolean; donVi: string; nguoiLap: string; nguoiKiem: string; boManh: number; le: number }
export interface YeuCauHoSo extends MauHoSo { duAn: DuAn; ten: string; ranh: LopDuLieu; thua: LopDuLieu | null; cot: CotThua; /** các lớp đưa vào bản đồ, bản vẽ, chồng lấn (thứ tự dưới → trên) */ lop: LopDuLieu[]; nguon: { khoa: string; g: ChiMucGoiRung; ma: string; ten: string }[] }
export interface TepHoSo { ten: string; u8: Uint8Array }
export interface DongDanhMuc { ma: MaTaiLieu; tep: string; trangThai: "xong" | "bo-qua" | "loi"; ghiChu: string }

export const tepAn = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").replace(/[. ]+$/, "").trim().slice(0, 80) || "ho-so";
export const doanCot = (l: LopDuLieu | null): CotThua => {
  const c = l ? [...new Set(l.doiTuong.slice(0, 5000).flatMap((d) => Object.keys(d.thuocTinh)))] : [];
  return { to: goiYCot(c, "to"), thua: goiYCot(c, "thua"), chu: goiYCot(c, "chu"), loai: goiYCot(c, "loai"), dtHoSo: goiYCot(c, "dtHoSo") };
};
/** Mục cần thêm điều kiện mới có ý nghĩa: báo trước khi chạy. */
export function thieuDieuKien(ma: MaTaiLieu, y: Pick<YeuCauHoSo, "thua" | "ranh" | "lop" | "nguon" | "nguonTat">): string {
  if (ma.startsWith("ht-")) return !y.nguon.length ? "Máy chưa nạp gói bản đồ nào của tỉnh." : y.nguon.every((n) => y.nguonTat[n.khoa]) ? "Chưa tích bản đồ nào để đối chiếu." : "";
  if (ma.startsWith("th-")) return y.thua ? "" : "Chưa chọn lớp thửa đất.";
  if (ma.startsWith("cl-")) return y.lop.some((l) => l.id !== y.ranh.id && l.id !== y.thua?.id) ? "" : "Không có lớp nào khác ngoài ranh và thửa để kiểm tra.";
  return "";
}
class BoQua extends Error {}
const TOI_DA_SO_DO = 200, TOI_DA_THUA = 1000;

export async function lapHoSo(y: YeuCauHoSo, tienDo: (s: string) => void, daHuy: () => boolean): Promise<{ tep: TepHoSo[]; muc: DongDanhMuc[]; he: HeToaDo }> {
  const { duAn, ranh, thua } = y, he = duAn.heLamViec && !laHeDiaLy(duAn.heLamViec) ? duAn.heLamViec : ranh.he && !laHeDiaLy(ranh.he) ? ranh.he : null;
  if (!he) throw new Error("Chọn Hệ làm việc của dự án là hệ phẳng (VN-2000, UTM) trước khi lập hồ sơ.");
  // ranh thành vùng khép kín trong hệ của ranh, đặt tên khi chưa có nhãn
  const vungGoc = duongThanhVung(ranh.doiTuong, laHeDiaLy(ranh.he!) ? 1e-7 : 0.01).doiTuong.filter((d) => d.loai === "vung");
  if (!vungGoc.length) throw new Error("Lớp ranh không có vùng khép kín nào.");
  const ranhVung = vungGoc.map((d, i): DoiTuong => ({ ...d, nhan: d.nhan?.trim() || (vungGoc.length === 1 ? y.ten : `Khu ${i + 1}`) }));
  const lopRanh: LopDuLieu = { ...ranh, doiTuong: ranhVung }, ranhHe = doiHeDoiTuong(ranhVung, ranh.he!, he);
  const goc = tepAn(y.ten), ngay = new Date(), tep: TepHoSo[] = [], muc: DongDanhMuc[] = [];
  const nho = <T,>(f: () => Promise<T>) => { let p: Promise<T> | undefined; return () => (p ??= f()); };
  const phong = nho(docPhongPdf);
  const lop = y.lop.filter((l) => l.he && !l.anh && l.doiTuong.length);
  const theoHe = (l: LopDuLieu, den: HeToaDo) => doiHeDoiTuong(l.doiTuong, l.he!, den);
  let hongRanh: Set<string> | null = null;
  const canRanhLanh = async () => {
    hongRanh ??= new Set(await goiNen("vungHong", [ranhHe]));
    if (hongRanh.size) throw new BoQua(`Ranh tự cắt: ${ranhHe.filter((d) => hongRanh!.has(d.id)).map((d) => d.nhan).join(", ")}. Sửa ranh rồi xuất lại.`);
  };
  const hienTrang = nho(async () => {
    const xa = (await taiRanh()).map((x) => ({ ten: x.ten, vung: x.vung })), nguon = y.nguon.filter((n) => !y.nguonTat[n.khoa]);
    const [kq] = await goiNen("hienTrang", [[{ ten: y.ten, doiTuong: ranhVung, he: ranh.he! }], ranh.he!, he, nguon.map((n) => ({ loai: "goi" as const, chuDe: chuDeCua(n.g), ma: n.ma })), xa]);
    if (kq!.loi) throw new Error(kq!.loi);
    const tt: ThongTinHT = { he, luc: ngay, nguonRanh: `lớp "${ranh.ten}"${ranh.tenTep ? ` (tệp ${ranh.tenTep})` : ""}` };
    return { kq: kq!, tt };
  });
  const thuHoi = nho(async () => {
    const { he: heTinh, ...k } = await goiNen("thuHoi", [thua!, lopRanh, he, { cot: y.cot, boManh: y.boManh, le: y.le }]);
    if (!k.dong.length) throw new BoQua("Không có thửa nào nằm trong ranh.");
    return { k, tt: { duAn: y.ten, lopThua: thua!.ten, lopRanh: ranh.ten, he: heTinh, boManh: y.boManh, le: y.le, ngay: ngay.toLocaleDateString("vi-VN") } };
  });
  const chongLan = nho(async () => {
    const ds = [lopRanh, ...lop.filter((l) => l.id !== ranh.id && l.id !== thua?.id)], tc = { ...TUY_CHON_MAC_DINH, capLop: ds.slice(1).map((l): [string, string] => [ranh.id, l.id]) };
    const r = await goiNen("phanTichLop", [ds, he, tc, null]);
    return { r, tt: { tenDuAn: y.ten, he: r.he, nguong: tc.nguong, nguongDienTich: tc.nguongDienTich, phamVi: `Ranh "${ranh.ten}" với ${ds.length - 1} lớp`, dsLop: ds.map((l) => ({ ten: l.ten, ...(l.tenTep ? { tenTep: l.tenTep } : {}), soDoiTuong: l.doiTuong.length })), ngay: ngay.toLocaleString("vi-VN") } };
  });
  const cad = (): LopXuat[] => lop.map((l, i) => ({ ten: l.ten, mau: l.kieu.mau, level: Math.min(63, i + 1), doDucNen: l.kieu.doDucNen, netDay: l.kieu.netDay, kieuNet: l.kieu.kieuNet, doiTuong: theoHe(l, he) }));
  const coLop = () => { if (!lop.length) throw new BoQua("Chưa chọn lớp nào để đưa vào bản vẽ."); };
  const gis = async (dd: DinhDangGis) => {
    coLop();
    const { layGdalTrinhDuyet } = await import("../loi/nhap/gdal-mapinfo"), { xuatGis } = await import("../loi/xuat/gis");
    const r = await xuatGis((await layGdalTrinhDuyet()) as unknown as GdalGhi, (t, u8) => new File([u8 as BlobPart], t), lop.map((l) => ({ ten: l.ten, he, doiTuong: theoHe(l, he) })), dd, goc);
    return { u8: r.bytes, ghiChu: r.ghiChu.join(" ") };
  };
  const heGhi = `Hệ ${tenHe(he)}`;
  type Ra = { u8: Uint8Array; ghiChu: string };
  const LAM: Record<MaTaiLieu, [duoi: string, f: () => Promise<Ra>]> = {
    "ht-word": ["Hien-trang.docx", async () => {
      const { kq, tt } = await hienTrang(), anh = [], vt = await anhViTri(ranhHe, he);
      if (vt) anh.push({ ma: VI_TRI, ...vt });
      for (const n of kq.nguon) if (n.manh.length) anh.push(await anhNguon(n, ranhHe, he));
      return { u8: xuatHienTrangWord(kq, tt, anh, y.mauSo ? docMauBaoCao() : null), ghiChu: `Đối chiếu ${kq.nguon.length} bản đồ. ${kq.ghiChu.join(" ")}` };
    }],
    "ht-excel": ["Hien-trang.xlsx", async () => { const { kq, tt } = await hienTrang(); return { u8: await goiNen("hienTrangExcel", [kq, tt]), ghiChu: `Đối chiếu ${kq.nguon.length} bản đồ` }; }],
    "th-excel": ["Thong-ke-thu-hoi.xlsx", async () => { const { k, tt } = await thuHoi(); return { u8: await goiNen("thuHoiExcel", [k, tt]), ghiChu: `${k.dong.length} thửa, bỏ mảnh từ ${y.boManh.toLocaleString("vi-VN")} m² trở xuống` }; }],
    "th-gpmb": ["Nhap-GPMB.xlsx", async () => {
      const { k } = await thuHoi(), r = await goiNen("nhapGpmb", [k.dong]), t = r.thieu, thieu = [t.chu && `${t.chu} thửa chưa có chủ`, t.to && `${t.to} chưa có số tờ`, t.thua && `${t.thua} chưa có số thửa`, t.loai && `${t.loai} chưa có loại đất`].filter(Boolean).join(", ");
      return { u8: r.u8, ghiChu: thieu ? `Còn thiếu: ${thieu}` : `${k.dong.length} thửa` };
    }],
    "cl-excel": ["Kiem-tra-chong-lan.xlsx", async () => { const { r, tt } = await chongLan(); return { u8: await xuatBaoCaoExcel(r.ketQua, r.thongKe, tt), ghiChu: `${r.ketQua.length} kết quả` }; }],
    "cl-pdf": ["Kiem-tra-chong-lan.pdf", async () => { const { r, tt } = await chongLan(); return { u8: await xuatBaoCaoPdf(r.ketQua, r.thongKe, tt, await phong()), ghiChu: `${r.ketQua.length} kết quả` }; }],
    "toa-do": ["Toa-do-ranh.xlsx", async () => {
      await canRanhLanh();
      if (ranhHe.length > TOI_DA_THUA) throw new BoQua(`Lớp ranh có ${ranhHe.length} vùng, mỗi lần tối đa ${TOI_DA_THUA}.`);
      const b = lapBangDo(ranhHe, { he, tienTo: "M", le: 3, nguon: chuNguon(ranh.nguon, ranh.tenTep), duAn: y.ten });
      return { u8: await goiNen("doThua", ["xlsx", b, ranhHe, coChuGoiY(b)]), ghiChu: `${b.moc.length} góc. ${b.nguon}` };
    }],
    "so-do": ["So-do-khu-dat.pdf", async () => {
      await canRanhLanh();
      if (ranhHe.length > TOI_DA_SO_DO) throw new BoQua(`Lớp ranh có ${ranhHe.length} vùng, mỗi lần tối đa ${TOI_DA_SO_DO}. Dùng Sơ đồ khu đất để in từng phần.`);
      const hop = new Map(ranhHe.map((d) => [d.id, khungBao(moiToaDo(d))])), khu: Khu[] = ranhHe.map((d) => ({ d, ke: timKe(d, ranhHe, hop), tuCat: false }));
      const r = await goiNen("soDoPdf", [khu, { he, tieuDe: "SƠ ĐỒ KHU ĐẤT", danhSo: "tay-bac", hienCanh: true, hienKe: true, tyLe: null, ngay: "", cot: [], donVi: y.donVi, nguoiLap: y.nguoiLap, nguoiKiem: y.nguoiKiem, ghiChu: chuNguon(ranh.nguon, ranh.tenTep) }, await phong()]);
      return { u8: r.pdf, ghiChu: `${khu.length} khu. ${r.canhBao.join(" ")}` };
    }],
    "ban-do": ["Ban-do.pdf", async () => {
      coLop();
      const pv = phamViLop([lopRanh], he)!, tl = tyLeVua(pv, y.kho, y.ngang);
      const r = await goiNen("banIn", [lop, { kho: y.kho, ngang: y.ngang, tyLe: tl, tam: [(pv[0] + pv[2]) / 2, (pv[1] + pv[3]) / 2], he, tieuDe: y.ten.toUpperCase(), luoi: null, nhan: true, chuGiai: true, khungTen: { donVi: y.donVi, duAn: y.ten, nguoiLap: y.nguoiLap, nguoiKiem: y.nguoiKiem, ngay: ngay.toLocaleDateString("vi-VN"), ghiChu: "" } }, await phong(), null]);
      return { u8: r.pdf, ghiChu: `Khổ ${y.kho}, tỷ lệ 1:${tl.toLocaleString("vi-VN")}. ${r.canhBao.join(" ")}` };
    }],
    dgn: ["Ban-ve.dgn", async () => { coLop(); return { u8: (await import("../loi/xuat/dgn")).ghiDgn(cad(), { ...TUY_CHON_BAN_VE }), ghiChu: heGhi }; }],
    dwg: ["Ban-ve.dwg", async () => { coLop(); return { u8: (await import("../loi/xuat/dwg")).ghiDwg(cad(), { ...TUY_CHON_BAN_VE }, "2000"), ghiChu: heGhi }; }],
    dxf: ["Ban-ve.dxf", async () => { coLop(); return { u8: new TextEncoder().encode((await import("../loi/xuat/dxf")).ghiDxf(cad(), { ...TUY_CHON_BAN_VE })), ghiChu: heGhi }; }],
    kmz: ["Google-Earth.kmz", async () => {
      coLop();
      const { ghiKmz } = await import("../loi/xuat/kml");
      return { u8: ghiKmz(y.ten, lop.map((l) => ({ ten: l.ten, mau: l.kieu.mau, doDuc: l.kieu.doDuc, doDucNen: l.kieu.doDucNen, netDay: l.kieu.netDay, doiTuong: theoHe(l, WGS84), goc: l.doiTuong, tenHeGoc: tenHe(l.he) }))), ghiChu: "Hệ WGS-84" };
    }],
    gpkg: ["Du-lieu-GIS.gpkg", () => gis("gpkg").then((r) => ({ ...r, ghiChu: `${heGhi}. ${r.ghiChu}` }))],
    shp: ["Du-lieu-GIS_shp.zip", () => gis("shp").then((r) => ({ ...r, ghiChu: `${heGhi}. ${r.ghiChu}` }))],
    "du-an": ["Du-an.bvtd", async () => ({ u8: await ghiDuAn(duAn), ghiChu: `${duAn.lop.length} lớp, mở bằng GIS Sơn La` })],
  };
  const ds = (Object.keys(TAI_LIEU) as MaTaiLieu[]).filter((m) => y.chon.includes(m));
  for (const [i, ma] of ds.entries()) {
    if (daHuy()) throw new Error("Đã dừng.");
    tienDo(`${i + 1}/${ds.length}: ${TAI_LIEU[ma]}`);
    await new Promise((ok) => setTimeout(ok, 0));
    const [duoi, f] = LAM[ma], thieu = thieuDieuKien(ma, y);
    if (thieu) { muc.push({ ma, tep: "", trangThai: "bo-qua", ghiChu: thieu }); continue; }
    try {
      const r = await f(), ten = `${String(tep.length + 1).padStart(2, "0")}_${duoi}`;
      tep.push({ ten, u8: r.u8 });
      muc.push({ ma, tep: ten, trangThai: "xong", ghiChu: r.ghiChu.trim() });
    } catch (e) {
      if (daHuy()) throw new Error("Đã dừng.");
      muc.push({ ma, tep: "", trangThai: e instanceof BoQua ? "bo-qua" : "loi", ghiChu: thongDiepLoi(e) });
    }
  }
  if (tep.length) tep.unshift({ ten: "00_Danh-muc-ho-so.docx", u8: danhMuc(y, muc, he, ngay) });
  return { tep, muc, he };
}

export const TEN_TT: Record<DongDanhMuc["trangThai"], string> = { xong: "Đã xuất", "bo-qua": "Không xuất", loi: "Lỗi" };
export function danhMuc(y: Pick<YeuCauHoSo, "ten" | "ranh" | "thua" | "lop">, muc: DongDanhMuc[], he: HeToaDo, luc: Date): Uint8Array {
  const k: Khoi[] = [
    { loai: "doan", chu: "DANH MỤC TỆP HỒ SƠ", dam: true, giua: true, co: 14 },
    { loai: "doan", chu: y.ten, dam: true, giua: true },
    { loai: "doan", chu: `Lập lúc ${luc.toLocaleString("vi-VN")} bằng phần mềm GIS Sơn La. Hệ tọa độ tính toán: ${tenHe(he)}.` },
    { loai: "doan", chu: `Ranh dự án: lớp "${y.ranh.ten}"${y.ranh.tenTep ? `, tệp ${y.ranh.tenTep}` : ""}. ${chuNguon(y.ranh.nguon, y.ranh.tenTep)}` },
    ...(y.thua ? [{ loai: "doan" as const, chu: `Thửa đất: lớp "${y.thua.ten}"${y.thua.tenTep ? `, tệp ${y.thua.tenTep}` : ""}.` }] : []),
    { loai: "bang", cot: [10, 58, 48, 22, 32], dau: ["STT", "Tài liệu", "Tệp", "Kết quả", "Ghi chú"], dong: muc.map((m, i) => [String(i + 1), TAI_LIEU[m.ma], m.tep || "-", TEN_TT[m.trangThai], m.ghiChu]) },
    { loai: "doan", chu: "Các lớp đưa vào bản đồ và bản vẽ", dam: true },
    { loai: "bang", cot: [10, 90, 70], dau: ["STT", "Lớp", "Nguồn"], dong: [...y.lop].reverse().map((l, i) => [String(i + 1), l.ten, chuNguon(l.nguon, l.tenTep)]) },
    { loai: "doan", chu: "Số liệu tính từ dữ liệu trong dự án, cần được người có chuyên môn kiểm tra trước khi sử dụng.", nghieng: true },
  ];
  return ghiDocx(k, { tieuDe: `Danh mục hồ sơ ${y.ten}`, taoLuc: luc });
}
