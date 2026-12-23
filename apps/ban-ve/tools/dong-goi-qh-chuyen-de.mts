/**
 * Dựng gói "Khu du lịch quốc gia Mộc Châu – phân khu, giao thông, điện, du lịch, khoáng sản" (.gpmbrung, phiên bản 3) từ bộ bản vẽ QH 05A.
 *   NODE_OPTIONS="--max-old-space-size=6000" npx tsx tools/dong-goi-qh-chuyen-de.mts <thư mục bản vẽ> <ranh75.geojson> <ra.gpmbrung> <KTT> <múi>
 * - Loại ký hiệu lấy từ khung chú giải của bản vẽ chính: tên khối ký hiệu trong chú giải ↔ tên khối trên bản đồ; cột HIỆN TRẠNG / QUY HOẠCH
 *   của chú giải cho biết giai đoạn. Khối không có trong chú giải thì không đưa vào (đếm, ghi vào ghi chú).
 * - Lớp vẽ đường (GB…) không được chú giải giải thích: chỉ ghi "Đường bộ (nét vẽ)" kèm tên lớp vẽ, không diễn giải cấp đường.
 * - Tên gần ký hiệu là chữ trên bản vẽ ở gần nhất hai chiều, ghi kèm khoảng cách: chỉ để tham khảo.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deserialize, serialize } from "node:v8";
import { DwgReader } from "@node-projects/acad-ts";
import { dongGoi, giaiMaXa, HINH_DUONG, maHoaXa, type ChiMucGoiRung, type LoRung, type XaTrongGoi } from "../src/loi/rung/goi-du-lieu";
import { hamDoi, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import { cacPhanVung, chieuDai, dienTichDoiTuong, dienTichVanh, khungBao, vanhCua, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { nhapCad } from "../src/loi/nhap/cad";
import { docDwg } from "../src/loi/nhap/dwg";
import { dungHinh, giaoHinh, khoangCachHinh, lamHopLe, type Hinh } from "../src/loi/phan-tich/hinh-hoc";

const [thuMuc, tepRanh, tepRa, kttS, muiS] = process.argv.slice(2);
if (!thuMuc || !tepRanh || !tepRa || !kttS || !muiS) throw new Error("Cách dùng: dong-goi-qh-chuyen-de.mts <thư mục bản vẽ> <ranh75.geojson> <ra.gpmbrung> <KTT> <múi 3|6>");
const he: HeToaDo = { loai: "VN2000", kinhTuyenTruc: Number(kttS), mui: Number(muiS) === 6 ? 6 : 3 };
const LUOI = 1000, t0 = Date.now(), giay = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;
const CHINH = "QH05A_BAN DO QUY HOACH SU DUNG DAT THEO CAC GD.dwg", GT = "Xref_GT0.dwg", DIEN = "Tuyen dien 110-500KV.dwg", KS_QH = "Xref_KhoangSan.dwg", KS_HT = "NN_KS.dwg";
const doc = (t: string) => new Uint8Array(readFileSync(join(thuMuc, t)));
const hinhVe = (t: string) => { const k = docDwg(doc(t)); return nhapCad(k.dxf, t, k.vungNgoai).doiTuong; };
interface Khoi { ten: string; lop: string; p: ToaDo; chu: string[] }
const khoiVe = (t: string): Khoi[] => {
  const u = doc(t), ra: Khoi[] = [];
  for (const e of DwgReader.readFromStream(u.buffer.slice(u.byteOffset, u.byteOffset + u.length) as ArrayBuffer).entities as Iterable<any>)
    if (e.constructor.name === "Insert") ra.push({ ten: String(e.block?.name ?? ""), lop: String(e.layer?.name ?? ""), p: [e.insertPoint.x, e.insertPoint.y], chu: [...(e.attributes ?? [])].map((a: any) => String(a.value ?? "").trim()).filter(Boolean) });
  return ra;
};
/** Khung chú giải nằm ngoài vùng bản đồ, về phía tây. */
const X_CHU_GIAI = 528_500;
const lopCua = (d: DoiTuong) => String(d.thuocTinh.lop ?? "");

// ---- chú giải: tên khối → loại, giai đoạn (cột trái hiện trạng, cột phải quy hoạch)
/** BO_DEM=<thư mục>: giữ kết quả đọc bản vẽ để chạy lại nhanh khi sửa công cụ. */
const buoc = <T,>(ten: string, f: () => T): T => {
  const tep = process.env.BO_DEM && join(process.env.BO_DEM, `${ten}.v8`);
  if (tep && existsSync(tep)) return deserialize(readFileSync(tep)) as T;
  const k = f();
  if (tep) writeFileSync(tep, serialize(k));
  console.log(`  ${ten} (${giay()})`); return k; };
const chinh = buoc("bản vẽ chính", () => hinhVe(CHINH)), kChinh = buoc("ký hiệu bản vẽ chính", () => khoiVe(CHINH)), gt = buoc("giao thông", () => hinhVe(GT)), kGt = buoc("ký hiệu giao thông", () => khoiVe(GT)), dien = buoc("tuyến điện", () => hinhVe(DIEN)), ksQh = buoc("khoáng sản quy hoạch", () => hinhVe(KS_QH)), ksHt = buoc("khoáng sản hiện trạng", () => hinhVe(KS_HT));
console.log(`Đọc xong 5 bản vẽ (${giay()})`);
const chuGiai = chinh.filter((d) => d.loai === "chu" && d.toaDo[0]![0] > 527_500 && d.toaDo[0]![0] < X_CHU_GIAI).map((d) => ({ y: d.toaDo[0]![1], t: String(d.nhan ?? "").trim() }));
const nghia = new Map<string, { loai: string; cot: Set<string> }>();
for (const k of kChinh) {
  if (k.p[0] < 527_200 || k.p[0] > 527_500) continue;
  // hàng chú giải cách nhau khoảng 50 m bản vẽ, chữ lệch ký hiệu dưới 25 m
  const g = chuGiai.map((c) => ({ ...c, d: Math.abs(c.y - k.p[1]) })).sort((a, b) => a.d - b.d)[0]!;
  if (g.d > 25) continue;
  const n = nghia.get(k.ten) ?? nghia.set(k.ten, { loai: g.t, cot: new Set() }).get(k.ten)!;
  if (n.loai !== g.t) throw new Error(`Khối "${k.ten}" ứng với hai mục chú giải: ${n.loai}, ${g.t}`);
  n.cot.add(k.p[0] < 527_340 ? "Hiện trạng" : "Quy hoạch");
}
// "đường tỉnh" gõ bằng phông TCVN3
const TEN_LOAI: Record<string, string> = { "§\u00adêng tØnh": "đường tỉnh" };
const hoaDau = (s: string) => { const t = (TEN_LOAI[s] ?? s).normalize("NFC").toLowerCase().replace(/\bthpt\b/, "THPT").replace(/\bdldv\b/, "DLDV"); return t.charAt(0).toUpperCase() + t.slice(1); };
console.log([...nghia].map(([k, v]) => `  ${k} = ${hoaDau(v.loai)} (${[...v.cot].join(", ")})`).join("\n"));

type Muc = "phan-khu" | "giao-thong" | "so-hieu" | "dien" | "du-lich" | "khoang-san";
interface Vao { muc: Muc; nhom: string; giaiDoan: string; lopVe: string; ten?: string; cach?: number; d: DoiTuong }
const vao: Vao[] = [], boQua = new Map<string, number>();
const bo = (ly: string, n = 1) => boQua.set(ly, (boQua.get(ly) ?? 0) + n);
const diem = (p: ToaDo): DoiTuong => ({ id: "", loai: "diem", toaDo: [p], thuocTinh: {} });
/** Đường vẽ kín (điểm cuối trùng điểm đầu, sai dưới 1 m) là vùng; hở thì giữ là đường. */
const khepNeuKin = (d: DoiTuong): DoiTuong => {
  const t = d.toaDo, a = t[0]!, b = t[t.length - 1]!;
  return d.loai === "duong" && t.length >= 4 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1 ? { ...d, loai: "vung", toaDo: t.slice(0, -1) } : d;
};
const daCo = new Set<string>();
/** Cùng một hình vẽ hai lần (hoặc có ở hai tệp) thì lấy một. */
const trung = (muc: string, d: DoiTuong) => {
  const v = vanhCua(d).flat(), k = `${muc}|${d.loai}|${v.length}|${Math.round(v.reduce((s, p) => s + p[0], 0) / v.length * 10)}|${Math.round(v.reduce((s, p) => s + p[1], 0) / v.length * 10)}`;
  if (daCo.has(k)) return true;
  daCo.add(k);
  return false;
};
function them(ds: DoiTuong[], lop: string, muc: Muc, nhom: string, giaiDoan: string) {
  let n = 0;
  for (const x of ds) {
    if (lopCua(x) !== lop || (x.loai !== "vung" && x.loai !== "duong") || x.toaDo[0]![0] < X_CHU_GIAI) continue;
    const d = khepNeuKin(x);
    if (d.loai === "vung" ? dienTichDoiTuong(d) < 100 : chieuDai(d.toaDo) < 1) { bo(`hình vẽ có diện tích dưới 100 m² hoặc dài dưới 1 m (${muc})`); continue; }
    if (trung(muc, d)) { bo(`hình vẽ lặp lại (${muc})`); continue; }
    vao.push({ muc, nhom, giaiDoan, lopVe: lop, d });
    n++;
  }
  if (!n) throw new Error(`Không có hình nào ở lớp "${lop}"`);
}
them(chinh, "ranh phan vung", "phan-khu", "Phân khu nội thị", "Quy hoạch");
them(chinh, "0-R-khu chuc nang ngoai thi", "phan-khu", "Khu chức năng khu ngoại thị", "Quy hoạch");
for (const l of [...new Set(gt.filter((d) => /^GB\d+$/.test(lopCua(d)) && d.loai === "duong").map(lopCua))].sort()) them(gt.filter((d) => d.loai === "duong"), l, "giao-thong", "Đường bộ (nét vẽ)", "Bản vẽ không ghi");
them(gt, "Ali cao toc", "giao-thong", "Tim tuyến cao tốc", "Quy hoạch");
them(gt.filter((d) => d.loai === "duong"), "1-cap treo", "giao-thong", "Tuyến cáp treo", "Quy hoạch");
them(dien, "500KV", "dien", "Đường dây 500 kV", "Bản vẽ không ghi");
them(dien, "110KV GĐ1", "dien", "Đường dây 110 kV", "Bản vẽ ghi \"GĐ1\"");
them(ksHt, "0-ranh HT khoang san", "khoang-san", "Ranh khoáng sản, hiện trạng", "Hiện trạng");
them(ksQh, "QHDD_DAT_KXD_Mo", "khoang-san", "Đất mỏ, quy hoạch", "Quy hoạch");
// ký hiệu
const SO_HIEU: Record<string, string> = { "KH-TL": "Đường tỉnh", QL: "Quốc lộ", "KH-QL": "Quốc lộ" };
for (const k of kGt) {
  if (k.p[0] < X_CHU_GIAI) continue;
  if (SO_HIEU[k.ten] && k.chu[0]) {
    const ct = k.chu[0].toUpperCase() === "CT";
    vao.push({ muc: "so-hieu", nhom: ct ? "Cao tốc" : SO_HIEU[k.ten]!, giaiDoan: "Bản vẽ không ghi", lopVe: k.lop, ten: ct ? "CT" : k.ten === "KH-TL" ? k.chu[0] : `QL${k.chu[0]}`, d: diem(k.p) });
  } else if (nghia.has(k.ten)) vao.push({ muc: "so-hieu", nhom: hoaDau(nghia.get(k.ten)!.loai), giaiDoan: [...nghia.get(k.ten)!.cot].join(", "), lopVe: k.lop, d: diem(k.p) });
}
for (const [x, y] of new Map(gt.filter((d) => lopCua(d) === "1-cap treo" && d.loai === "vung").map((d) => { const k = khungBao(d.toaDo)!; return [`${Math.round(k[0])}|${Math.round(k[1])}`, [(k[0] + k[2]) / 2, (k[1] + k[3]) / 2] as ToaDo]; })).values())
  vao.push({ muc: "so-hieu", nhom: "Ga cáp treo", giaiDoan: "Quy hoạch", lopVe: "1-cap treo", d: diem([x, y]) });
for (const k of kChinh) {
  if (k.p[0] < X_CHU_GIAI) continue;
  if (k.ten === "san golf") { vao.push({ muc: "du-lich", nhom: "Sân golf (chỉ ký hiệu, bản vẽ không vẽ ranh)", giaiDoan: "Bản vẽ không ghi", lopVe: k.lop, d: diem(k.p) }); continue; }
  const n = nghia.get(k.ten);
  if (!n) { bo(`ký hiệu không có trong chú giải (khối "${k.ten}")`); continue; }
  vao.push({ muc: "du-lich", nhom: hoaDau(n.loai), giaiDoan: n.cot.size > 1 ? "Chú giải ghi cả hiện trạng và quy hoạch" : [...n.cot][0]!, lopVe: k.lop, d: diem(k.p) });
}

// ---- chữ gần nhất, hai chiều (chữ này gần ký hiệu này nhất và ngược lại)
interface Chu { t: string; p: ToaDo }
const gonChu = (ds: DoiTuong[], loc: (t: string, l: string) => boolean): Chu[] => {
  const ra: Chu[] = [];
  for (const d of ds) {
    const t = String(d.nhan ?? "").replace(/\s+/g, " ").trim().normalize("NFC"), p = d.toaDo[0]!;
    if (d.loai === "chu" && t && p[0] > X_CHU_GIAI && loc(t, lopCua(d)) && !ra.some((c) => c.t === t && Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) < 5)) ra.push({ t, p });
  }
  return ra;
};
const cachHinh = (d: DoiTuong, p: ToaDo) => { const g = dungHinh(d); return g ? khoangCachHinh(g, dungHinh(diem(p))!) : Infinity; };
function ganTen(ds: Vao[], chu: Chu[], toiDa: number) {
  const m = ds.map((v) => chu.map((c) => (v.d.loai === "diem" ? Math.hypot(v.d.toaDo[0]![0] - c.p[0], v.d.toaDo[0]![1] - c.p[1]) : cachHinh(v.d, c.p))));
  let n = 0;
  ds.forEach((v, i) => {
    const j = m[i]!.indexOf(Math.min(...m[i]!));
    if (j < 0 || m[i]![j]! > toiDa || m.some((r) => r[j]! < m[i]![j]!)) return;
    v.ten = chu[j]!.t;
    v.cach = Math.round(m[i]![j]!);
    n++;
  });
  console.log(`  gán tên ${n}/${ds.length} (${chu.length} chữ)`);
}
const KHONG_PHAI_DIEM_DL = /^(MỎ|Mỏ|Điểm mỏ|NN-CNC|CCN|KCN|SX |kết hợp)/;
ganTen(vao.filter((v) => v.muc === "du-lich"), gonChu(chinh, (t, l) => (l === ".Layout" || l === "text dulich") && !KHONG_PHAI_DIEM_DL.test(t)), 500);
const mo = vao.filter((v) => v.muc === "khoang-san");
ganTen(mo, gonChu(ksQh, (t, l) => l === "0" && /^Mỏ/.test(t)), 300);
ganTen(mo.filter((v) => !v.ten), gonChu([...ksHt, ...ksQh], (t, l) => l === ".Layout" && /^(MỎ|Mỏ|Điểm mỏ)/.test(t)), 300);

// ---- gán xã
const doi = hamDoi(WGS84, he);
const ranh = JSON.parse(readFileSync(tepRanh, "utf8")) as { features: { properties: { ten: string; stt: number }; geometry: { type: string; coordinates: never } }[] };
const dsXa = ranh.features.map((f) => {
  const vs = ((f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as ToaDo[][][][]).map((p) => p.map((r) => r.map((q) => doi(q))));
  return { ma: String(f.properties.stt), ten: f.properties.ten, k: khungBao(vs.flatMap((v) => v[0]!))!, g: vs.map((v) => lamHopLe({ id: "", loai: "vung", toaDo: v[0]!, lo: v.slice(1), thuocTinh: {} })!) };
});
const truong = ["nguon_stt", "muc", "hinh", "nhom", "ten", "ten_cach_m", "giai_doan", "lop_ve", "dien_tich_ha", "chieu_dai_km"];
const theoXa = new Map<string, LoRung[]>(), dt = new Map<string, number>();
let ngoaiXa = 0;
vao.forEach((v, i) => {
  const { d } = v, k = khungBao(vanhCua(d).flat())!, g: Hinh | null = d.loai === "vung" ? lamHopLe(d) : dungHinh(d);
  if (!g) throw new Error(`Hình ${i} (${v.lopVe}) không dựng được`);
  const xa: string[] = [];
  for (const x of dsXa) {
    if (x.k[0] > k[2] || x.k[2] < k[0] || x.k[1] > k[3] || x.k[3] < k[1]) continue;
    const co = d.loai === "vung" ? x.g.some((p) => (giaoHinh(g, p)?.getArea() ?? 0) > 0) : x.g.some((p) => khoangCachHinh(g, p) === 0);
    if (co) xa.push(x.ma);
    if (d.loai === "diem" && co) break;
  }
  if (!xa.length) { ngoaiXa++; xa.push("NGOAI_RANH"); }
  const s = d.loai === "vung" ? cacPhanVung(d).reduce((a, p) => a + dienTichVanh(p.toaDo) - (p.lo ?? []).reduce((b, r) => b + dienTichVanh(r), 0), 0) : 0;
  const thuocTinh: Record<string, string | number> = { nguon_stt: i + 1, muc: v.muc, nhom: v.nhom, giai_doan: v.giaiDoan, lop_ve: v.lopVe };
  if (d.loai === "duong") Object.assign(thuocTinh, { hinh: HINH_DUONG, chieu_dai_km: Math.round(chieuDai(d.toaDo)) / 1000 });
  if (d.loai === "vung") thuocTinh.dien_tich_ha = Math.round(s) / 1e4;
  if (v.ten) thuocTinh.ten = v.ten;
  if (v.cach !== undefined) thuocTinh.ten_cach_m = v.cach;
  for (const ma of xa) {
    (theoXa.get(ma) ?? theoXa.set(ma, []).get(ma)!).push({ phan: cacPhanVung(d).map((p) => [p.toaDo, ...(p.lo ?? [])]), thuocTinh });
    dt.set(ma, (dt.get(ma) ?? 0) + s / 1e4);
  }
});
const saiSo = { max: 0 }, khoi: Record<string, Uint8Array> = {}, xa: XaTrongGoi[] = [];
for (const ma of [...theoXa.keys()].sort((a, b) => (Number(a) || 1e9) - (Number(b) || 1e9))) {
  const lo = theoXa.get(ma)!, b = maHoaXa(lo, truong, { luoi: LUOI, lamTron: true, saiSo });
  giaiMaXa(b).forEach((l, k) => {
    for (const t of truong) if (l.thuocTinh[t] !== lo[k]!.thuocTinh[t]) throw new Error(`xã ${ma} hình ${k}: thuộc tính ${t} lệch`);
    l.phan.forEach((ph, h) => ph.forEach((r, j) => { if (r.length !== lo[k]!.phan[h]![j]!.length || r.some((p, q) => Math.hypot(p[0] - lo[k]!.phan[h]![j]![q]![0], p[1] - lo[k]!.phan[h]![j]![q]![1]) > 0.0008)) throw new Error(`xã ${ma} hình ${k}: điểm lệch`); }));
  });
  khoi[`xa/${ma}.bin`] = b;
  xa.push({ ma, ten: dsXa.find((x) => x.ma === ma)?.ten ?? "Ngoài ranh giới 75 xã, phường", soLo: lo.length, dienTich: Math.round(dt.get(ma)! * 100) / 100, tep: `xa/${ma}.bin`, khung: khungBao(lo.flatMap((l) => l.phan.flatMap((p) => p[0]!)))! });
}
const MAU: Record<string, string> = {
  "Phân khu nội thị": "#ff6d00", "Khu chức năng khu ngoại thị": "#d500f9",
  "Đường bộ (nét vẽ)": "#ffd600", "Tim tuyến cao tốc": "#d50000", "Tuyến cáp treo": "#00b8d4",
  "Đường dây 500 kV": "#aa00ff", "Đường dây 110 kV": "#2979ff", "Cao tốc": "#d50000", "Quốc lộ": "#c62828", "Đường tỉnh": "#ef6c00",
  "Ranh khoáng sản, hiện trạng": "#6d4c41", "Đất mỏ, quy hoạch": "#ff3d00", "Sân golf (chỉ ký hiệu, bản vẽ không vẽ ranh)": "#00c853",
};
const BANG_MAU = ["#e91e63", "#3f51b5", "#009688", "#795548", "#8bc34a", "#ff9800", "#607d8b", "#9c27b0", "#00bcd4", "#cddc39", "#f44336", "#673ab7", "#4caf50"];
let im = 0;
const bangCua = (muc: Muc) => Object.fromEntries([...new Set(vao.filter((v) => v.muc === muc).map((v) => v.nhom))].map((n) => [n, { nhan: n, mau: MAU[n] ?? BANG_MAU[im++ % BANG_MAU.length]! }]));
const TEN = "KDL Mộc Châu: phân khu, giao thông, điện, du lịch, khoáng sản";
const lop = (ma: Muc, ten: string, tenNgan: string, them2: object = {}) => ({ ma, ten: `KDL Mộc Châu – ${ten}`, tenNgan, truongMau: "nhom", bang: bangCua(ma), truongNhan: ["ten"], loc: { truong: "muc", giaTri: [ma] }, veChamNho: true, ...them2 });
const vn = (n: number) => n.toLocaleString("vi-VN"), dem = (f: (v: Vao) => boolean) => vn(vao.filter(f).length);
const chiMuc: ChiMucGoiRung = {
  loai: "du-lieu-rung-theo-xa", phienBan: 3, chuDe: "qh-kdl-moc-chau-chuyen-de", tenChuDe: TEN, ngayTao: new Date().toISOString(),
  nguon: { tep: `QH05A – ${[CHINH, GT, DIEN, KS_QH, KS_HT].join(", ")}`, soBanGhi: vao.length }, he,
  moTaHe: `VN-2000, KTT ${he.kinhTuyenTruc}°00′, múi ${he.mui}° (cùng hệ với bản vẽ sử dụng đất QH 05A)`, luoi: LUOI, saiSoLuoi: saiSo.max,
  canCuPhanNhom: "Loại ký hiệu và giai đoạn theo khung chú giải của bản vẽ QH 05A (đối chiếu tên khối ký hiệu); phân khu, đường dây, khoáng sản theo tên lớp vẽ. Khung tên của bản vẽ để trống số, ngày quyết định phê duyệt: đối chiếu hồ sơ được duyệt trước khi dùng làm căn cứ.",
  quyTacGan: "Hình giao hoặc chạm ranh xã nào thì có trong xã đó, giữ nguyên hình (không cắt theo ranh)", truong,
  lop: [
    lop("phan-khu", "Phân khu, khu chức năng", "Phân khu KDL Mộc Châu", { doDucNen: 0.3, veChamNho: false }),
    lop("giao-thong", "Giao thông (nét vẽ)", "Giao thông KDL Mộc Châu", { hinh: "duong" }),
    lop("so-hieu", "Số hiệu đường, nút giao, ga cáp treo", "Số hiệu đường KDL Mộc Châu", { hinh: "diem", hienNhan: true, macDinhTat: true }),
    lop("dien", "Đường dây điện 110 kV, 500 kV", "Đường dây điện KDL Mộc Châu", { hinh: "duong" }),
    lop("du-lich", "Điểm du lịch, sân golf, công trình", "Du lịch, công trình KDL Mộc Châu", { hinh: "diem", hienNhan: true }),
    lop("khoang-san", "Khoáng sản", "Khoáng sản KDL Mộc Châu", { doDucNen: 0.35, hienNhan: true }),
  ],
  xa,
  ghiChu: [
    `${vn(vao.length)} đối tượng: ${dem((v) => v.muc === "phan-khu")} hình phân khu, ${dem((v) => v.muc === "giao-thong")} nét đường, ${dem((v) => v.muc === "so-hieu")} ký hiệu số hiệu đường, nút giao, ga cáp treo, ${dem((v) => v.muc === "dien")} đoạn đường dây, ${dem((v) => v.muc === "du-lich")} ký hiệu du lịch, công trình, ${dem((v) => v.muc === "khoang-san")} hình khoáng sản. ${ngoaiXa} đối tượng nằm ngoài ranh 75 xã, phường.`,
    "Bản vẽ chỉ có ranh, không ghi tên từng phân khu.",
    "Nét đường: một con đường có thể gồm nhiều nét song song (mép đường, tim đường). Bản vẽ không giải thích các lớp vẽ GB…, cột lop_ve ghi nguyên tên lớp. Không dùng để tính chiều dài tuyến, hành lang an toàn.",
    "Ký hiệu du lịch, công trình, sân golf đặt gần đúng chỗ trên bản vẽ, không phải ranh khu đất. Khoảng cách tính tới ký hiệu chỉ để tham khảo.",
    "Cột ten là chữ trên bản vẽ gần ký hiệu nhất (cột ten_cach_m: cách bao nhiêu mét), có thể không phải tên của ký hiệu đó. Không có chữ gần thì để trống.",
    ...(boQua.size ? [`Không đưa vào: ${[...boQua].map(([k, n]) => `${n} ${k}`).join("; ")}.`] : []),
    "Hình vẽ hở (không khép kín) giữ là đường, không tự khép thành vùng.",
    "Đây là bản vẽ quy hoạch chung xây dựng (CAD); dùng tra cứu, không thay hồ sơ quy hoạch được duyệt.",
  ],
};
const ra = dongGoi(chiMuc, khoi);
writeFileSync(tepRa, ra);
console.log(`Gói ${tepRa}: ${(ra.length / 1e6).toFixed(2)} MB, ${xa.length} đơn vị (${giay()})\n${chiMuc.ghiChu.join("\n")}`);
const tk = new Map<string, number>();
for (const v of vao) { const k = `${v.muc} | ${v.nhom} | ${v.giaiDoan}`; tk.set(k, (tk.get(k) ?? 0) + 1); }
console.log([...tk].map(([k, n]) => `${n}\t${k}`).join("\n"));
