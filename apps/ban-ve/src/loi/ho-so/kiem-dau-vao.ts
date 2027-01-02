/**
 * Kiểm hồ sơ ranh đất ngay khi nhận: đảo X/Y, nghi sai kinh tuyến trục, ranh không khép, diện tích ghi khác diện tích tính,
 * chiều dài cạnh khác tọa độ, các tệp trong hồ sơ không khớp nhau. Chỉ nêu nghi vấn trên bản sao, KHÔNG sửa số liệu của hồ sơ.
 */
import { chuoiProj, hamDoi, laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../he-toa-do";
import { dienTichDoiTuong, moiToaDo, taoId, type DoiTuong, type ToaDo } from "../kieu";
import { docDiemTuBang, docSo, goiYCot, khongDau, soChuSoThapPhan, taoDoiTuong, TU_X, TU_Y, type O } from "../nhap/bang";
import { doiHeDoiTuong } from "../phan-tich/chuan-bi";
import { vungCuaRanh } from "../phan-tich/hien-trang";
import { giaoHinh, khoangCachHinh, quaRoi, type Hinh } from "../phan-tich/hinh-hoc";
import { kiemTraHinh } from "../phan-tich/kiem-tra-hinh";
import { doiToaDoDs } from "../hinh-gon";
import { trongXa, type RanhMa } from "../phan-tich/vi-tri-xa";
import { duongThanhVung } from "../phan-tich/xu-ly";

export type MaNghi = "DAO_XY" | "KINH_TUYEN" | "NGOAI_DIA_BAN" | "MOT_PHAN_NGOAI" | "THIEU_HE" | "TOA_DO_LA" | "KHONG_KHEP" | "LOI_HINH" | "THIEU_SO" | "CANH" | "DIEN_TICH" | "KHAC_TEP" | "KHONG_DOC";
export const TEN_NGHI: Record<MaNghi, string> = {
  DAO_XY: "Nghi đảo X, Y", KINH_TUYEN: "Nghi sai kinh tuyến trục", NGOAI_DIA_BAN: "Khu đất không nằm trong địa bàn đã khai", MOT_PHAN_NGOAI: "Một phần nằm ngoài địa bàn đã khai", THIEU_HE: "Không rõ hệ tọa độ", TOA_DO_LA: "Tọa độ không thuộc hệ đã khai",
  KHONG_KHEP: "Ranh không khép kín", LOI_HINH: "Hình ranh có lỗi", THIEU_SO: "Bảng tọa độ thiếu hoặc sai số", CANH: "Chiều dài cạnh không khớp tọa độ", DIEN_TICH: "Diện tích ghi khác diện tích tính", KHAC_TEP: "Các tệp trong hồ sơ không khớp nhau", KHONG_DOC: "Tệp chưa đọc được",
};
export interface NghiVan {
  ma: MaNghi;
  /** lam-ro: đưa vào văn bản yêu cầu; luu-y: cán bộ tự xem, mặc định không đưa vào văn bản */
  muc: "lam-ro" | "luu-y";
  tep: string;
  noiDung: string;
  /** Câu đề nghị trong văn bản gửi chủ đầu tư. */
  yeuCau: string;
}
export interface MucHinh {
  id: string;
  tep: string;
  /** tên bảng, lớp trong tệp */
  ten: string;
  loai: "bang" | "ban-ve" | "gis";
  /** hệ tệp tự ghi; null: theo hệ khai trong hồ sơ */
  he: HeToaDo | null;
  /** [Đông, Bắc] hoặc [kinh độ, vĩ độ] đọc đúng theo tiêu đề cột, chưa đổi gì */
  ds: DoiTuong[];
  /** nghi vấn thấy ngay khi đọc bảng */
  nghi: NghiVan[];
}
export interface VanBanDoc { tep: string; doan: string[] }
export interface KhaiHoSo { he: HeToaDo | null; xa: string | null; dtGhi: number | null; /** m² */ lechDt: number }
export interface KetQuaMuc { id: string; tep: string; ten: string; he: string; soVung: number; dienTich: number | null; viTri: string }
export interface KetQuaHoSo { nghi: NghiVan[]; muc: KetQuaMuc[]; dtTrongVanBan: { tep: string; chu: string }[]; lop: { ten: string; he: HeToaDo | null; ds: DoiTuong[] }[] }

const f = (v: number, d = 1) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const giua = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]!;
const TU_CANH = /^(s|canh|chieu dai|chieu dai canh|canh \(?m\)?|chieu dai \(?m\)?|chieu dai canh \(?m\)?|s \(?m\)?|khoang cach|khoang cach \(?m\)?|kc)$/;
const chuO = (o: O | undefined) => (typeof o === "string" ? khongDau(o).replace(/[.:]/g, "").replace(/\s+/g, " ") : "");
const soO = (o: O | undefined) => docSo(o ?? null);
/** Các kinh tuyến trục địa phương đang dùng ở các tỉnh; chỉ để thử xem tọa độ khớp với kinh tuyến nào, không dùng để gán hệ. */
const KTT_THU = [103, 104, 104.5, 104.75, 105, 105.5, 105.75, 106, 106.25, 106.5, 107, 107.25, 107.5, 107.75, 108, 108.25, 108.5];
/** Bắc, Đông hợp lý của VN-2000/UTM trên đất liền Việt Nam. */
const laBac = (v: number) => v > 900_000 && v < 2_700_000, laDong = (v: number) => v > 100_000 && v < 900_000;

/** Bảng chia nhiều khối cột cạnh nhau (TT X Y | TT X Y) → xếp các khối nối tiếp nhau. */
export function noiKhoiCot(bang: O[][]): O[][] {
  for (let r = 0; r < Math.min(bang.length, 20); r++) {
    const c = bang[r]!.map(chuO), xs = c.flatMap((t, i) => (TU_X.test(t) ? [i] : [])), ys = c.flatMap((t, i) => (TU_Y.test(t) ? [i] : []));
    if (!xs.length || !ys.length) continue;
    if (xs.length < 2 || xs.length !== ys.length) return bang;
    const b = xs[1]! - xs[0]!;
    if (xs.some((x, i) => x !== xs[0]! + i * b || ys[i] !== ys[0]! + i * b)) return bang;
    const than = bang.slice(r + 1), kq = [...bang.slice(0, r), bang[r]!.slice(0, b)];
    for (let i = 0; i < xs.length; i++) for (const h of than) { const p = Array.from({ length: b }, (_, j) => h[i * b + j] ?? null); if (i === 0 || p.some((o) => o !== null)) kq.push(p); }
    return kq;
  }
  return bang;
}

/** Một bảng → ranh; null nếu không phải bảng tọa độ. */
export function mucTuBang(tep: string, ten: string, goc: O[][]): MucHinh | null {
  const bang = noiKhoiCot(goc).map((h) => [...h]), g = goiYCot(bang);
  if (g.cotX < 0 || g.cotY < 0) return null;
  // Word hay ghi 2.350.000 và 499.000: cột kia đã dùng dấu chấm phân cách hàng nghìn thì "499.000" cũng là hàng nghìn, không phải 499
  if (bang.some((h) => [g.cotX, g.cotY].some((c) => /^\s*\d{1,3}(\.\d{3}){2}(,\d+)?\s*$/.test(String(h[c] ?? "")))))
    for (const h of bang) for (const c of [g.cotX, g.cotY]) if (/^\s*\d{1,3}\.\d{3}\s*$/.test(String(h[c] ?? "")) && typeof h[c] === "string") h[c] = Number((h[c] as string).replace(".", ""));
  const dau = g.dongTieuDe === null ? 0 : g.dongTieuDe + 1, than = bang.slice(dau), gt = than.map((h) => [soO(h[g.cotX]), soO(h[g.cotY])] as const);
  const du = gt.filter((x): x is readonly [number, number] => x[0] !== null && x[1] !== null);
  if (du.length < 3) return null;
  const tx = giua(du.map((x) => Math.abs(x[0]))), ty = giua(du.map((x) => Math.abs(x[1]))), diaLy = tx <= 180 && ty <= 180;
  // hai cột số nhỏ, không có tiêu đề tọa độ: không phải bảng tọa độ (dự toán, danh sách thửa…)
  const coTieuDe = g.dongTieuDe !== null && TU_X.test(chuO(bang[g.dongTieuDe]![g.cotX])) && TU_Y.test(chuO(bang[g.dongTieuDe]![g.cotY]));
  if (!diaLy && (tx < 10_000 || ty < 10_000) && !coTieuDe) return null;
  if (diaLy && g.thuTu !== "KINH_VI" && g.thuTu !== "VI_KINH") return null;
  if (g.dongTieuDe === null && !(diaLy ? Math.max(tx, ty) > 100 && Math.min(tx, ty) > 7 && Math.min(tx, ty) < 24 : (laBac(tx) && laDong(ty)) || (laDong(tx) && laBac(ty)))) return null;
  const nghi: NghiVan[] = [], noi = `${ten ? `bảng "${ten}"` : "bảng tọa độ"}`;
  if (g.dongTieuDe !== null && g.thuTu === "X_DONG" && laDong(tx) && laBac(ty)) nghi.push({ ma: "DAO_XY", muc: "lam-ro", tep, noiDung: `${noi}: cột X đang ghi tọa độ Đông (khoảng ${f(tx, 0)}), cột Y ghi tọa độ Bắc (khoảng ${f(ty, 0)}); quy ước VN-2000 là X hướng Bắc, Y hướng Đông`, yeuCau: `Kiểm tra lại thứ tự cột X (hướng Bắc), Y (hướng Đông) tại ${noi} trong tệp ${tep}.` });
  const cotCanh = g.dongTieuDe === null ? -1 : bang[g.dongTieuDe]!.findIndex((o, i) => i !== g.cotX && i !== g.cotY && TU_CANH.test(chuO(o)));
  // Dòng không có tọa độ: chỉ có số (chiều dài cạnh ghi xen giữa hai điểm) thì bỏ dòng, giữ số; có chữ (tên thửa, diện tích) thì ngắt vùng.
  const giu: O[][] = bang.slice(0, dau), canhDong = new Map<number, O>();
  than.forEach((h, i) => {
    const [x, y] = gt[i]!, trong = (o: O | undefined) => o === null || o === undefined || String(o).trim() === "";
    if (x !== null && y !== null) {
      if (!diaLy && tx > 1000 && Math.abs(x) < 1000 && Math.abs(y) < 1000) return; // dòng đánh số cột (1) (2) (3)
      giu.push(h);
      if (cotCanh >= 0 && soO(h[cotCanh]) !== null) canhDong.set(giu.length - 1, h[cotCanh]!);
    } else if (trong(h[g.cotX]) && trong(h[g.cotY])) {
      if (cotCanh >= 0 && soO(h[cotCanh]) !== null && h.every((o, j) => j === cotCanh || trong(o) || soO(o) !== null)) canhDong.set(giu.length - 1, h[cotCanh]!);
      else if (!h.every((o) => trong(o) || soO(o) !== null) || h.every(trong)) giu.push([]);
    } else if (x === null && y === null) giu.push([]);
    else giu.push(h), nghi.push({ ma: "THIEU_SO", muc: "lam-ro", tep, noiDung: `${noi}, dòng ${dau + i + 1}: ${x === null ? `X "${h[g.cotX] ?? ""}"` : `Y "${h[g.cotY] ?? ""}"`} không phải là số hoặc bị trống`, yeuCau: `Bổ sung, sửa tọa độ còn thiếu hoặc ghi sai tại dòng ${dau + i + 1} của ${noi}.` });
  });
  const r = docDiemTuBang(giu, g);
  // điểm trùng điểm đầu của nhóm: vòng đã khép, điểm sau thuộc vùng mới
  let vong = 0, dauV: ToaDo | null = null, dem = 0, nhomTr: string | null = null;
  for (const d of r.diem) {
    const n = d.nhom;
    if (n !== nhomTr) (nhomTr = n), (dauV = null);
    if (!dauV) (dauV = d.toaDo), (dem = 0), vong++;
    dem++;
    d.nhom = `${n.startsWith("__trong_") || !n ? "" : `${n} `}#${vong}`;
    if (dem > 3 && d.toaDo[0] === dauV[0] && d.toaDo[1] === dauV[1]) dauV = null;
  }
  const { doiTuong } = taoDoiTuong(r.diem, "vung");
  doiTuong.forEach((d, i) => (d.nhan = doiTuong.length > 1 ? `${ten || "Vùng"} ${i + 1}` : ten || "Ranh theo bảng"));
  // chiều dài cạnh ghi trong bảng
  if (canhDong.size >= 3) {
    const theoDong = new Map(r.diem.map((d, i) => [d.dong - 1, i])), dai = (i: number) => { const a = r.diem[i], b = r.diem[i + 1]; return a && b && (a.nhom === b.nhom) ? Math.hypot(a.toaDo[0] - b.toaDo[0], a.toaDo[1] - b.toaDo[1]) : null; };
    const xet = (lech: 0 | -1) => [...canhDong].flatMap(([dg, o]) => { const i = theoDong.get(dg), t = i === undefined ? null : dai(i + lech), v = soO(o)!; return t === null ? [] : [{ i: i! + lech, ghi: v, t, ok: Math.abs(v - t) <= 0.02 + 0.5 * 10 ** -soChuSoThapPhan(o) }]; });
    const a = xet(0), b = xet(-1), so = (k: typeof a) => k.filter((x) => x.ok).length, t = so(b) > so(a) ? b : a, sai = t.filter((x) => !x.ok), tenD = (i: number) => r.diem[i]!.ten || r.diem[i]!.stt || `dòng ${r.diem[i]!.dong}`;
    if (sai.length && !diaLy) nghi.push({ ma: "CANH", muc: "lam-ro", tep, noiDung: `${noi}: ${sai.length}/${t.length} cạnh ghi khác chiều dài tính từ tọa độ: ${sai.slice(0, 6).map((x) => `cạnh ${tenD(x.i)}–${tenD(x.i + 1)} ghi ${f(x.ghi, 2)} m, tính ${f(x.t, 2)} m`).join("; ")}${sai.length > 6 ? "…" : ""}`, yeuCau: `Rà soát tọa độ và chiều dài cạnh tại ${noi}: ${sai.slice(0, 6).map((x) => `cạnh ${tenD(x.i)}–${tenD(x.i + 1)}`).join(", ")}${sai.length > 6 ? " và các cạnh khác" : ""}.` });
  }
  return doiTuong.length ? { id: taoId(), tep, ten, loai: "bang", he: diaLy ? WGS84 : null, ds: doiTuong, nghi } : null;
}

/** Diện tích có đơn vị ghi trong các câu nói về diện tích. Số kiểu "2.345" hiểu được hai cách thì giữ cả hai. */
export function dienTichTrongChu(s: string): { chu: string; m2: number[]; lam: number }[] {
  if (!/diện\s*tích/i.test(s)) return [];
  const kq: { chu: string; m2: number[]; lam: number }[] = [];
  for (const m of s.matchAll(/(\d{1,3}(?:[ .,]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)\s*(m2|m²|m\s?vuông|ha|héc\s*ta|hecta)(?![\p{L}\d])/giu)) {
    const c = m[1]!, he = /^m/i.test(m[2]!) ? 1 : 10_000, t = docSo(c);
    if (t === null) continue;
    const nghin = /^\d{1,3}([.,]\d{3})+$/.test(c) ? Number(c.replace(/[.,]/g, "")) : null, ds = [...new Set([t, ...(nghin !== null ? [nghin] : [])])];
    kq.push({ chu: `${c} ${m[2]}`, m2: ds.map((v) => v * he), lam: 0.5 * 10 ** -(nghin !== null && he === 1 ? 0 : soChuSoThapPhan(c)) * he });
  }
  return kq;
}
/** Kinh tuyến trục ghi trong văn bản (độ). */
export function kinhTuyenTrongChu(s: string): number[] {
  return [...s.matchAll(/kinh\s*tuyến(?:\s*trục)?[^\d]{0,30}(1\d{2})(?:\s*[°oº0]?\s*(\d{2})\s*['’′]|[.,](\d{1,2}))?/giu)].map((m) => Number(m[1]) + (m[2] ? Number(m[2]) / 60 : m[3] ? Number(`0.${m[3]}`) : 0)).filter((v) => v >= 100 && v <= 112);
}
const chuDo = (v: number) => { const d = Math.floor(v + 1e-9), p = Math.round((v - d) * 60); return p ? `${d}°${String(p).padStart(2, "0")}'` : `${d}°`; };

export function kiemHoSo(muc: MucHinh[], vanBan: VanBanDoc[], hong: { ten: string; loi: string }[], kh: KhaiHoSo, ranhTinh: RanhMa[]): KetQuaHoSo {
  const nghi: NghiVan[] = [], kq: KetQuaMuc[] = [], lop: KetQuaHoSo["lop"] = [], vung: { m: MucHinh; ten: string; g: Hinh; dt: number }[] = [];
  const them = (ma: MaNghi, mucDo: NghiVan["muc"], tep: string, noiDung: string, yeuCau: string) =>
    // nghi vấn đã đứng dưới tên tệp: bỏ đường dẫn lặp ở đầu câu
    nghi.push({ ma, muc: mucDo, tep, noiDung: noiDung.startsWith(`${tep} (`) ? noiDung.slice(tep.length + 2).replace("):", ":") : noiDung.startsWith(`${tep}: `) ? noiDung.slice(tep.length + 2) : noiDung, yeuCau });
  const xaKhai = kh.xa ? ranhTinh.filter((x) => x.ten === kh.xa) : [], dich = xaKhai.length ? xaKhai : ranhTinh, tenDich = xaKhai.length ? kh.xa! : "tỉnh Sơn La";
  const hePhang = kh.he && !laHeDiaLy(kh.he) ? kh.he : null;

  const dtVanBan = vanBan.flatMap((v) => v.doan.flatMap((d) => dienTichTrongChu(d).map((x) => ({ tep: v.tep, ...x }))));
  if (kh.he?.loai === "VN2000") for (const v of vanBan) {
    const k = [...new Set(v.doan.flatMap(kinhTuyenTrongChu))].filter((x) => Math.abs(x - (kh.he as { kinhTuyenTruc: number }).kinhTuyenTruc) > 1e-6);
    if (k.length) them("KINH_TUYEN", "lam-ro", v.tep, `Văn bản ghi kinh tuyến trục ${k.map(chuDo).join(", ")}, khác hệ khai để kiểm tra (${tenHe(kh.he)})`, `Thống nhất kinh tuyến trục giữa thuyết minh và bảng tọa độ, bản vẽ.`);
  }

  for (const m of muc) {
    nghi.push(...m.nghi);
    const ten = `${m.tep}${m.ten && m.ten !== m.tep ? ` (${m.ten})` : ""}`;
    let ds = m.ds, he = m.he ?? kh.he;
    const diem = ds.flatMap((d) => [...moiToaDo(d)]), e = giua(diem.map((p) => p[0])), n = giua(diem.map((p) => p[1])), dong: KetQuaMuc = { id: m.id, tep: m.tep, ten: m.ten, he: he ? tenHe(he) : "chưa rõ", soVung: 0, dienTich: null, viTri: "" };
    kq.push(dong);
    // 1. Đảo X, Y: miền giá trị của Bắc và Đông trên đất Việt Nam không giao nhau
    const doDiaLy = Math.abs(e) <= 180 && Math.abs(n) <= 180, dao = doDiaLy ? e > 7 && e < 24 && n > 100 && n < 118 : laBac(e) && laDong(n);
    if (dao) {
      them("DAO_XY", "lam-ro", m.tep, m.loai === "bang" ? `${ten}: cột X đang ghi tọa độ ${doDiaLy ? "kinh độ" : "Đông"}, cột Y ghi tọa độ ${doDiaLy ? "vĩ độ" : "Bắc"} (X khoảng ${f(n, 0)}); quy ước VN-2000 là X hướng Bắc, Y hướng Đông` : `${ten}: hình vẽ đang ở phương Đông ${f(e, 0)}, phương Bắc ${f(n, 0)}, đúng vị trí khi đổi chỗ hai số`, `Kiểm tra lại thứ tự cột X (hướng Bắc), Y (hướng Đông) tại ${ten}.`);
      ds = doiToaDoDs(ds, ([a, b]) => [b, a]);
    } else if (!doDiaLy && !(laDong(e) && laBac(n))) {
      them("TOA_DO_LA", "lam-ro", m.tep, `${ten}: tọa độ khoảng Đông ${f(e, 0)}, Bắc ${f(n, 0)} không nằm trong khoảng tọa độ VN-2000 của Việt Nam, có thể là tọa độ giả định hoặc bản vẽ chưa đưa về hệ VN-2000`, `Cung cấp lại ${ten} theo hệ tọa độ VN-2000, ghi rõ kinh tuyến trục và múi chiếu.`);
      lop.push({ ten, he: null, ds });
      continue;
    }
    if (doDiaLy && he && !laHeDiaLy(he)) he = WGS84;
    // 2. Vị trí theo hệ khai, thử kinh tuyến trục khác khi không trúng địa bàn
    const p0 = ds.flatMap((d) => [...moiToaDo(d)]), buoc = Math.max(1, Math.ceil(p0.length / 400)), mau = p0.filter((_, i) => i % buoc === 0);
    const w = (h: HeToaDo) => mau.map(hamDoi(h, WGS84)), tyLe = (q: ToaDo[], xa: RanhMa[]) => q.filter((p) => xa.some((x) => trongXa(p, x))).length / q.length;
    const thuKtt = (mui: 3 | 6) => KTT_THU.filter((k) => tyLe(w({ loai: "VN2000", kinhTuyenTruc: k, mui }), dich) >= 0.5);
    if (!he) {
      const u = thuKtt(3);
      them("THIEU_HE", "lam-ro", m.tep, `${m.ten ? `${m.ten[0]!.toUpperCase()}${m.ten.slice(1)}` : "Tệp"} không ghi hệ tọa độ, hồ sơ cũng chưa khai hệ${u.length ? `; thử múi 3° thì khu đất nằm trong ${tenDich} với kinh tuyến trục ${u.map(chuDo).join(", ")}` : ""}. Phần mềm không tự gán hệ`, `Ghi rõ hệ tọa độ, kinh tuyến trục, múi chiếu của ${ten}.`);
      lop.push({ ten, he: null, ds });
      continue;
    }
    if (ranhTinh.length) {
      const q = w(he), t = tyLe(q, dich), o = [...new Set(q.flatMap((p) => ranhTinh.find((x) => trongXa(p, x))?.ten ?? "ngoài tỉnh"))];
      dong.viTri = o.slice(0, 4).join("; ");
      const cho = o.every((x) => x === "ngoài tỉnh") ? "ngoài tỉnh Sơn La" : `ở ${o.filter((x) => x !== "ngoài tỉnh").slice(0, 3).join(", ")}`;
      if (t < 0.5) {
        const u = he.loai === "VN2000" ? thuKtt(he.mui).filter((k) => k !== (he as { kinhTuyenTruc: number }).kinhTuyenTruc) : [];
        if (u.length) them("KINH_TUYEN", "lam-ro", m.tep, `${ten}: theo hệ khai (${tenHe(he)}) khu đất nằm ${cho}; với kinh tuyến trục ${u.map(chuDo).join(" hoặc ")} thì nằm trong ${tenDich}`, `Xác nhận kinh tuyến trục, múi chiếu của ${ten}; nếu ghi sai thì cung cấp lại tọa độ đúng.`);
        else them("NGOAI_DIA_BAN", "lam-ro", m.tep, `${ten}: khu đất nằm ${cho}, không nằm trong ${tenDich}`, `Làm rõ vị trí khu đất tại ${ten} so với địa điểm thực hiện dự án nêu trong hồ sơ.`);
      } else if (t < 1) them("MOT_PHAN_NGOAI", "luu-y", m.tep, `${ten}: khoảng ${f((1 - t) * 100)}% số đỉnh ranh nằm ngoài ${tenDich} (${cho}); có thể do ranh giới xã trên bản đồ lệch với ranh đo`, `Làm rõ phần ranh nằm ngoài ${tenDich} tại ${ten}.`);
    }
    lop.push({ ten, he, ds });
    // 3. Hình ranh, trên hệ phẳng
    const hp = laHeDiaLy(he) ? (hePhang ?? { loai: "UTM", mui: 48 } as HeToaDo) : he, dsP = chuoiProj(hp) === chuoiProj(he) ? ds : doiHeDoiTuong(ds, he, hp), v = duongThanhVung(dsP, 0.01).doiTuong, coVung = v.filter((d) => d.loai === "vung"), duong = v.filter((d) => d.loai === "duong");
    dong.soVung = coVung.length;
    if (!coVung.length) {
      const ho = duong.flatMap((d) => { const a = d.toaDo[0]!, b = d.toaDo[d.toaDo.length - 1]!, k = Math.hypot(a[0] - b[0], a[1] - b[1]), dai = d.toaDo.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - d.toaDo[i]![0], p[1] - d.toaDo[i]![1]), 0); return d.toaDo.length > 2 && k < dai * 0.1 ? [k] : []; });
      if (duong.length) them("KHONG_KHEP", "lam-ro", m.tep, ho.length ? `${ten}: đường ranh chưa khép kín, điểm cuối cách điểm đầu ${f(Math.max(...ho), 3)} m` : `${ten}: ranh vẽ bằng ${duong.length} đường rời, chưa thành vùng khép kín`, `Cung cấp ranh khu đất tại ${ten} dưới dạng vùng khép kín.`);
      else them("KHONG_KHEP", "luu-y", m.tep, `${ten}: chỉ có điểm, chưa có đường ranh`, `Cung cấp ranh khu đất tại ${ten} dưới dạng vùng khép kín.`);
      continue;
    }
    const LOI = new Set(["TU_CAT", "THIEU_DINH", "TRUNG_DOI_TUONG", "GAI", "CHONG_TRONG_LOP", "TOA_DO_HONG"]);
    const l = coVung.length <= 2000 ? kiemTraHinh(coVung, { kheToiDa: 0, vungNho: 0, chongToiThieu: Math.max(0.01, kh.lechDt) }).loi : [];
    for (const [cao, x] of [[true, l.filter((q) => LOI.has(q.loai))], [false, l.filter((q) => q.loai === "DINH_TRUNG")]] as const)
      if (x.length) them("LOI_HINH", cao ? "lam-ro" : "luu-y", m.tep, `${ten}: ${x.slice(0, 4).map((q) => `${q.nhan ? `${q.nhan}: ` : ""}${q.moTa[0]!.toLowerCase()}${q.moTa.slice(1)}`).join("; ")}${x.length > 4 ? ` và ${x.length - 4} lỗi khác` : ""}`, `Kiểm tra thứ tự các điểm góc ranh và lỗi hình học tại ${ten}.`);
    if (coVung.length > 500) continue;
    if (coVung.some(quaRoi)) continue; // hình hỏng nặng: đã báo ở lỗi hình, không đo được
    const r = vungCuaRanh(coVung);
    if (!r.g) continue;
    dong.dienTich = hp === he || hePhang ? r.g.getArea() : null;
    if (dong.dienTich === null) continue;
    // 4. Diện tích ghi ở cột thuộc tính của từng vùng (m² hoặc ha)
    const saiCot = coVung.flatMap((d) => {
      const c = Object.keys(d.thuocTinh).find((k) => /^(dien ?_?tich|dt|dtich|dt_?ve|area|shape_?area|dien_tich_m2|dien_tich_ha)(\s*\(?(m2|m²|ha)\)?)?$/.test(khongDau(k))), t = c ? soO(d.thuocTinh[c] as O) : null, s = dienTichDoiTuong(d), lam = c ? 0.5 * 10 ** -soChuSoThapPhan(d.thuocTinh[c] as O) : 0;
      return t && Math.abs(t - s) > Math.max(kh.lechDt, lam) && Math.abs(t * 1e4 - s) > Math.max(kh.lechDt, lam * 1e4) ? [`${d.nhan || "vùng"} ghi ${t.toLocaleString("vi-VN")}, tính ${f(s)} m²`] : [];
    });
    if (saiCot.length) them("DIEN_TICH", "lam-ro", m.tep, `${ten}: diện tích ở cột thuộc tính khác diện tích tính từ ranh: ${saiCot.slice(0, 4).join("; ")}${saiCot.length > 4 ? ` và ${saiCot.length - 4} vùng khác` : ""}`, `Thống nhất diện tích ghi và ranh tại ${ten}.`);
    vung.push({ m, ten, g: hePhang && chuoiProj(hp) !== chuoiProj(hePhang) ? vungCuaRanh(doiHeDoiTuong(coVung, hp, hePhang)).g! : r.g, dt: dong.dienTich });
  }

  // 5. Diện tích khai và diện tích trong văn bản
  if (kh.dtGhi !== null) {
    for (const v of vung) if (Math.abs(v.dt - kh.dtGhi) > kh.lechDt) them("DIEN_TICH", "lam-ro", v.m.tep, `Hồ sơ ghi ${f(kh.dtGhi)} m²; ${v.ten} tính được ${f(v.dt)} m², chênh ${f(v.dt - kh.dtGhi)} m²`, `Làm rõ chênh lệch giữa diện tích ghi trong hồ sơ (${f(kh.dtGhi)} m²) và diện tích tính theo ranh tại ${v.ten} (${f(v.dt)} m²).`);
  } else if (dtVanBan.length && vung.length && !vung.some((v) => dtVanBan.some((x) => x.m2.some((a) => Math.abs(a - v.dt) <= Math.max(kh.lechDt, x.lam)))))
    them("DIEN_TICH", "lam-ro", [...new Set(dtVanBan.map((x) => x.tep))].join(", "), `Văn bản ghi các diện tích ${[...new Set(dtVanBan.map((x) => x.chu))].slice(0, 6).join("; ")}; không số nào khớp diện tích tính theo ranh (${vung.slice(0, 3).map((v) => `${v.ten}: ${f(v.dt)} m²`).join("; ")})`, `Làm rõ chênh lệch giữa diện tích ghi trong thuyết minh và diện tích tính theo ranh (${vung.slice(0, 3).map((v) => `${v.ten}: ${f(v.dt)} m²`).join("; ")}).`);

  // 6. So ranh giữa các tệp (chỉ khi có hệ phẳng chung)
  if (hePhang) for (let i = 0; i < vung.length; i++) for (let j = i + 1; j < vung.length; j++) {
    const a = vung[i]!, b = vung[j]!, chung = giaoHinh(a.g, b.g).getArea(), khac = a.g.getArea() + b.g.getArea() - 2 * chung;
    if (chung > 0 && chung / (chung + khac) > 0.5) {
      if (khac > kh.lechDt) them("KHAC_TEP", "lam-ro", `${a.m.tep}, ${b.m.tep}`, `Ranh ở ${a.ten} (${f(a.dt)} m²) và ${b.ten} (${f(b.dt)} m²) khác nhau, phần không trùng nhau ${f(khac)} m²`, `Thống nhất ranh khu đất giữa ${a.ten} và ${b.ten}.`);
    } else if (chung <= 0) {
      const k = khoangCachHinh(a.g, b.g);
      if (k > 1) them("KHAC_TEP", "luu-y", `${a.m.tep}, ${b.m.tep}`, `Ranh ở ${a.ten} và ${b.ten} không nằm cùng chỗ, cách nhau ${k >= 1000 ? `${f(k / 1000)} km` : `${f(k)} m`}`, `Làm rõ quan hệ giữa ranh tại ${a.ten} và ${b.ten}.`);
    }
  }
  for (const h of hong) them("KHONG_DOC", "luu-y", h.ten, h.loi, `Cung cấp lại tệp ${h.ten} ở định dạng đọc được.`);
  nghi.sort((a, b) => Number(a.muc === "luu-y") - Number(b.muc === "luu-y"));
  return { nghi, muc: kq, dtTrongVanBan: dtVanBan.map(({ tep, chu }) => ({ tep, chu })), lop };
}
