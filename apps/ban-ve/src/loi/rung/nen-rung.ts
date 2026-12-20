/**
 * Các bước phân tích bản đồ rừng chạy ở luồng nền (gọi qua `goiNen`): bảng .DAT đọc theo khối từ File (không nạp cả tệp
 * vào luồng chính), hình học lấy từ GDAL rồi ghép thuộc tính đọc thẳng từ .DAT theo số thứ tự bản ghi (giữ đúng bảng mã
 * tiếng Việt TCVN3/Windows-1258 — GDAL đổi chữ sang UTF-8 theo charset khai báo nên có thể làm hỏng chữ TCVN3).
 */
import type { MaHoaMapInfo } from "../nhap/mapinfo";
import { docLopMif } from "../nhap/gdal-mapinfo";
import type { DoiTuong } from "../kieu";
import { docDauTab, docDauDatTu, duyetDat, giaTri, type DauDat, type GiaTriMI, type NguonByte } from "./dat";
import { cauHinhMau, nhanDienTruong, NHOM_A, NHOM_B, phanLoaiRung, thongKeTruong, thuocTap, type CauHinhRung, type ThongKeTruong, type UngVien, type VaiTro } from "./phan-tich";
import { docCsvHinhHoc } from "./gdal-rung";
import type { DoiChieuHinhHoc } from "./bao-cao-rung";
import { docWor, type KetQuaWor } from "./wor";
import { csvThuocTinh, lietKeDonVi, type CotThem } from "./tach-xa";
import { ChiMucRanh, docViTri, ganSoBo, type DonViRanh } from "./ranh-xa";

const dauDat = async (tabVB: string, dat: NguonByte) => docDauDatTu(dat, docDauTab(tabVB));

export interface KetQuaPhanTichRung {
  dau: DauDat;
  truong: ThongKeTruong[];
  soDaXoa: number;
  nhanDien: Record<VaiTro, UngVien[]>;
  mau: CauHinhRung | null;
  wor: (KetQuaWor & { tenTep: string })[];
}

export async function rungPhanTich(tabVB: string, dat: NguonByte, ma: MaHoaMapInfo, tenBang: string, dsWor: { ten: string; vanBan: string }[]): Promise<KetQuaPhanTichRung> {
  const dau = await dauDat(tabVB, dat);
  const tk = await thongKeTruong(dat, dau, ma);
  const nhanDien = nhanDienTruong(tk.truong);
  const wor = dsWor.map((w) => ({ ...docWor(w.vanBan), tenTep: w.ten }));
  // Trường đang được tô chuyên đề trong WOR cho đúng bảng này → cộng điểm gợi ý (vẫn phải xác nhận mã).
  for (const w of wor)
    for (const c of w.chuyenDe)
      if (c.bang?.toLowerCase() === tenBang.toLowerCase()) {
        const u = nhanDien.quyHoach3LR.find((x) => x.truong.toLowerCase() === c.truong.toLowerCase());
        if (u) (u.diem += 3), (u.lyDo += `; được tô chuyên đề trong ${w.tenTep}`);
        nhanDien.quyHoach3LR.sort((a, b) => b.diem - a.diem);
      }
  return { dau, truong: tk.truong, soDaXoa: tk.soDaXoa, nhanDien, mau: cauHinhMau(dau.truong.map((t) => t.ten)), wor };
}

export async function rungPhanLoai(tabVB: string, dat: NguonByte, ma: MaHoaMapInfo, ch: CauHinhRung) {
  return phanLoaiRung(dat, await dauDat(tabVB, dat), ma, ch);
}

/** Đọc một số cột của mọi bản ghi, chỉ số theo STT (1…n). */
async function docCot(dat: NguonByte, dau: DauDat, ma: MaHoaMapInfo, ten: string[]): Promise<Map<string, GiaTriMI[]>> {
  const ds = ten.map((t) => dau.truong.find((x) => x.ten === t)).filter((t): t is NonNullable<typeof t> => !!t);
  const kq = new Map(ds.map((t) => [t.ten, new Array<GiaTriMI>(dau.soBanGhi + 1).fill(null)]));
  await duyetDat(dat, dau, (stt, xoa, r, dv) => {
    if (xoa) return;
    for (const t of ds) kq.get(t.ten)![stt] = giaTri(r, dv, t, ma);
  });
  return kq;
}

/** Dựng đối tượng của lớp hiển thị: hình học từ MIF GDAL tạo, thuộc tính đọc thẳng từ .DAT theo `nguon_stt`. */
export async function rungDungLop(mif: Uint8Array, mid: Uint8Array | null, tenLop: string, tabVB: string, dat: NguonByte, ma: MaHoaMapInfo, truong: string[], truongNhan: string[], tenTep: string): Promise<{ kq: { doiTuong: DoiTuong[]; canhBao: string[] } }> {
  const r = docLopMif(mif, mid, tenLop, "utf-8");
  const dau = await dauDat(tabVB, dat);
  const cot = await docCot(dat, dau, ma, [...new Set([...truong, ...truongNhan])]);
  const goc = tenTep.replace(/\.[^.]+$/, "");
  const doiTuong = r.doiTuong.map((d) => {
    const stt = Number(d.thuocTinh.nguon_stt);
    const tt: Record<string, string | number> = { ma_doi_tuong: `${goc}#${stt}`, nguon_tep: tenTep, nguon_stt: stt };
    for (const [t, v] of cot) {
      const x = v[stt];
      if (x !== null && x !== undefined) tt[t] = x;
    }
    const nhan = truongNhan.map((t) => cot.get(t)?.[stt]).filter((x) => x !== null && x !== undefined && x !== "").join("/");
    return { ...d, thuocTinh: tt, nhan: nhan || undefined };
  });
  return { kq: { doiTuong, canhBao: r.canhBao } };
}

export interface DongTim {
  stt: number;
  giaTri: Record<string, GiaTriMI>;
}

/** Tìm bản ghi theo tiểu khu/khoảnh/lô/mã… (so khớp đúng, không phân biệt hoa thường; bỏ trống = không lọc). */
export async function rungTim(tabVB: string, dat: NguonByte, ma: MaHoaMapInfo, dieuKien: Record<string, string>, hienThi: string[], gioiHan = 500): Promise<{ ds: DongTim[]; tong: number }> {
  const dau = await dauDat(tabVB, dat);
  const loc = Object.entries(dieuKien).filter(([, v]) => v.trim() !== "").map(([t, v]) => ({ t: dau.truong.find((x) => x.ten === t), v: v.trim().toUpperCase() })).filter((x) => x.t);
  const hien = hienThi.map((t) => dau.truong.find((x) => x.ten === t)).filter((t): t is NonNullable<typeof t> => !!t);
  const ds: DongTim[] = [];
  let tong = 0;
  await duyetDat(dat, dau, (stt, xoa, r, dv) => {
    if (xoa) return;
    for (const { t, v } of loc) if (String(giaTri(r, dv, t!, ma) ?? "").trim().toUpperCase() !== v) return;
    tong++;
    if (ds.length < gioiHan) ds.push({ stt, giaTri: Object.fromEntries(hien.map((t) => [t.ten, giaTri(r, dv, t, ma)])) });
  });
  return { ds, tong };
}

/** Đối chiếu diện tích hình học (CSV GDAL) với thuộc tính, cộng theo nhóm, liệt kê vùng lỗi/mảnh nhỏ/lệch. */
export async function rungDoiChieu(tabVB: string, dat: NguonByte, ma: MaHoaMapInfo, ch: CauHinhRung, csv: string, nguongNhoM2: number, nguongLechPhanTram: number): Promise<DoiChieuHinhHoc> {
  const hh = docCsvHinhHoc(csv);
  const dau = await dauDat(tabVB, dat);
  const cot = await docCot(dat, dau, ma, [ch.truongDienTich, ch.truong3LR, ch.truongHT].filter((t): t is string => !!t));
  const dt = ch.truongDienTich ? cot.get(ch.truongDienTich) : null;
  const v3 = cot.get(ch.truong3LR)!, vh = ch.truongHT ? cot.get(ch.truongHT) : null;
  const kq: DoiChieuHinhHoc = { nguongLechPhanTram, nguongNhoM2, soDoiTuong: hh.length, loi: [], nho: [], lech: [], theoNhom: {}, kieuHinhHoc: {} };
  for (const x of hh) {
    kq.kieuHinhHoc[x.kieu || "(không có hình học)"] = (kq.kieuHinhHoc[x.kieu || "(không có hình học)"] ?? 0) + 1;
    if (!x.hopLe || !Number.isFinite(x.dienTichM2)) kq.loi.push({ stt: x.stt, lyDo: !Number.isFinite(x.dienTichM2) ? "Không có hình học" : "Vùng không hợp lệ (tự cắt, vành sai…) — hình gốc giữ nguyên" });
    const m2 = Number.isFinite(x.dienTichM2) ? x.dienTichM2 : 0;
    if (m2 > 0 && m2 < nguongNhoM2) kq.nho.push({ stt: x.stt, dienTichM2: m2 });
    const a = dt ? Number(dt[x.stt]) : NaN;
    if (dt && Number.isFinite(a) && a > 0 && Math.abs(m2 / 1e4 - a) / a * 100 > nguongLechPhanTram) kq.lech.push({ stt: x.stt, thuocTinhHa: a, hinhHocHa: m2 / 1e4 });
    for (const n of NHOM_A) if (thuocTap(v3[x.stt] ?? null, ch.maA[n.ma])) kq.theoNhom[`${n.ma} – ${n.nhan}`] = (kq.theoNhom[`${n.ma} – ${n.nhan}`] ?? 0) + m2 / 1e4;
    if (vh) for (const n of NHOM_B) if (thuocTap(vh[x.stt] ?? null, ch.maB[n.ma])) kq.theoNhom[`${n.ma} – ${n.nhan}`] = (kq.theoNhom[`${n.ma} – ${n.nhan}`] ?? 0) + m2 / 1e4;
  }
  kq.lech.sort((p, q) => Math.abs(q.hinhHocHa - q.thuocTinhHa) - Math.abs(p.hinhHocHa - p.thuocTinhHa));
  return kq;
}

/** Tách theo xã — lượt 1: liệt kê đơn vị (một lần đọc .DAT). */
export async function rungLietKeDonVi(tabVB: string, dat: NguonByte, ma: MaHoaMapInfo, ch: CauHinhRung, truongMa: string, truongTen: string | null) {
  return lietKeDonVi(dat, await dauDat(tabVB, dat), ma, ch, truongMa, truongTen);
}

/** Tách theo xã — bảng thuộc tính (CSV UTF-8) của một đơn vị. */
export async function rungCsvDonVi(tabVB: string, dat: NguonByte, ma: MaHoaMapInfo, ch: CauHinhRung, truongMa: string, maGoc: string[], pham: [number, number], tenTep: string, sttChon?: number[], them?: CotThem) {
  return csvThuocTinh(dat, await dauDat(tabVB, dat), ma, ch, truongMa, maGoc, pham, tenTep, sttChon, them);
}

/** Chia theo ranh giới — gán sơ bộ theo điểm đại diện, tìm lô chạm ranh (luồng nền). */
export async function rungGanSoBo(csvViTri: string, ranh: DonViRanh[]) {
  const vt = docViTri(csvViTri);
  const sb = ganSoBo(vt, new ChiMucRanh(ranh));
  const n = vt.length;
  const stt = new Int32Array(n), iDiem = new Int32Array(n), khung = new Float64Array(n * 4), dt = new Float64Array(n);
  vt.forEach((l, k) => {
    stt[k] = l.stt;
    iDiem[k] = sb.theoDiem.get(l.stt) ?? -1;
    khung.set(l.khung, k * 4);
    dt[k] = l.dt;
  });
  return { stt, iDiem, khung, dt, canTinh: Int32Array.from(sb.canTinh), khongDiem: vt.filter((l) => !l.diem).length };
}

/**
 * Chia theo ranh giới — tổng hợp theo .DAT: `gan[stt]` = chỉ số đơn vị (≥ 0), -1 ngoài ranh, -2 không có hình.
 * Trả số lô, diện tích thuộc tính, khoảng stt mỗi đơn vị (chỉ số n = nhóm ngoài ranh/không hình) và bảng chéo xã cũ → đơn vị.
 */
export async function rungTongHopRanh(tabVB: string, dat: NguonByte, ma: MaHoaMapInfo, ch: CauHinhRung, truongMa: string, truongTen: string | null, gan: Int32Array, soDonVi: number) {
  const dau = await dauDat(tabVB, dat);
  const t = dau.truong.find((x) => x.ten === truongMa), tTen = truongTen ? dau.truong.find((x) => x.ten === truongTen) : undefined;
  const tDT = ch.truongDienTich ? dau.truong.find((x) => x.ten === ch.truongDienTich) : undefined;
  const dv = Array.from({ length: soDonVi + 1 }, () => ({ soLo: 0, dienTich: 0, sttTu: Infinity, sttDen: 0, khongHinh: 0 }));
  const cheo = new Map<string, { maCu: string; tenCu: string; i: number; soLo: number }>();
  const sttKhongHinh: number[] = [];
  await duyetDat(dat, dau, (stt, xoa, r, v) => {
    if (xoa) return;
    const g = gan[stt] ?? -2;
    const k = g >= 0 ? g : soDonVi;
    const d = dv[k]!;
    d.soLo++;
    if (g === -2) d.khongHinh++, sttKhongHinh.push(stt);
    const a = tDT ? Number(giaTri(r, v, tDT, ma)) : 0;
    if (Number.isFinite(a)) d.dienTich += a;
    d.sttTu = Math.min(d.sttTu, stt);
    d.sttDen = Math.max(d.sttDen, stt);
    if (t) {
      const mc = String(giaTri(r, v, t, ma) ?? "").trim();
      const khoa = `${mc}|${k}`;
      const c = cheo.get(khoa);
      if (c) c.soLo++;
      else cheo.set(khoa, { maCu: mc, tenCu: tTen ? String(giaTri(r, v, tTen, ma) ?? "").trim() : "", i: k, soLo: 1 });
    }
  });
  return { dv, cheo: [...cheo.values()], sttKhongHinh };
}
