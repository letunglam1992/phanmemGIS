/**
 * Dựng gói "Mỏ khoáng sản" (.gpmbrung, phiên bản 2) từ shapefile khu vực mỏ (KV_MO_VUNG: vùng, KV_MO_DIEM: điểm; .dbf UTF-8).
 *   npx tsx tools/dong-goi-mo-ks.mts <thư mục VN2000_KTT104_mui3> <ranh75.geojson> <ra.gpmbrung> <ngày dữ liệu dd/mm/yyyy>
 * - Gán xã theo hình: mỏ chạm ranh xã nào (giao > 1 m², hoặc điểm nằm trong) thì có trong gói của xã đó, nguyên hình, không cắt;
 *   nguon_stt giống nhau giữa các xã nên báo cáo chỉ tính một lần. Mỏ không chạm xã nào → "Ngoài ranh giới".
 * - Hệ: VN-2000 KTT 104° múi 3°, kiểm theo .prj; khác thì dừng.
 * - Tọa độ lưu theo lưới 1 mm; giải mã lại và so từng điểm, từng thuộc tính.
 * Không đưa dữ liệu thật hay gói ra kho mã.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { diemCuaLo, dongGoi, giaiMaXa, maHoaXa, type ChiMucGoiRung, type LoRung, type XaTrongGoi } from "../src/loi/rung/goi-du-lieu";
import { hinhTuPhan, khungBao, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { hamDoi, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import { chiLay, diemThuocVung, giaoHinh, vungHopLe, type Hinh } from "../src/loi/phan-tich/hinh-hoc";

const [thuMuc, tepRanh, tepRa, ngayDl] = process.argv.slice(2);
if (!thuMuc || !tepRanh || !tepRa || !ngayDl) throw new Error("Cách dùng: dong-goi-mo-ks.mts <thư mục shapefile> <ranh75.geojson> <ra.gpmbrung> <ngày dữ liệu>");
const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const LUOI = 1000, NGOAI = "NGOAI_RANH";
const TRUONG = ["MA", "TEN", "LOAI_KS", "PHU_LUC", "MUC", "XA_BIEU", "XA_TOADO", "DT_BIEU", "DT_TINH", "LECH_PT", "SO_KHU", "SO_DIEM", "TINH_TRANG", "GHI_CHU", "DA_SUA", "CAN_KT"];

/** Màu theo loại khoáng sản (trường LOAI_KS của dữ liệu). Loại chưa có trong bảng → dừng để bổ sung, không gộp ngầm. */
const MAU: Record<string, string> = {
  "Đá làm VLXD thông thường": "#e53935", "Cát, sỏi": "#fdd835", "Đất san lấp": "#a1662f", "Đất sét làm gạch ngói": "#ff8a65", "Đá làm cát nhân tạo": "#fb8c00",
  "Nguyên liệu xi măng": "#78909c", "Đá ốp lát": "#d81b60", "Đá mỹ nghệ, serpentinit": "#00695c",
  "Than": "#212121", "Than bùn": "#5d4037", "Nước khoáng, nước nóng": "#1e88e5",
  "Vàng": "#ffb300", "Đồng": "#00897b", "Sắt": "#8e2430", "Niken": "#43a047", "Chì – kẽm": "#5c6bc0", "Antimon": "#7e57c2", "Mangan": "#6d1b7b", "Wolfram": "#3949ab", "Đa kim": "#c2185b", "Đất hiếm": "#d500f9", "Alit": "#bf360c", "Pyrit": "#afb42b",
  "Talc": "#80cbc4", "Dolomit, magnezit": "#9575cd", "Felspat": "#f48fb1", "Thạch anh": "#4dd0e1", "Cao lanh (kaolin)": "#ffe0b2", "Phosphorit, apatit": "#7cb342", "Amiăng (asbest)": "#90a4ae", "Thạch cao": "#b3e5fc",
  "Khác": "#9e9e9e",
};

function docDbf(tep: string): Record<string, string | number>[] {
  if (!/utf-?8/i.test(readFileSync(`${tep}.cpg`, "utf8"))) throw new Error(`${tep}: bảng mã không phải UTF-8.`);
  const b = readFileSync(`${tep}.dbf`), so = b.readUInt32LE(4), dau = b.readUInt16LE(8), dai = b.readUInt16LE(10), f: { ten: string; kieu: string; vt: number; dai: number }[] = [];
  for (let o = 32, vt = 1; b[o] !== 0x0d; o += 32) {
    f.push({ ten: b.subarray(o, o + 11).toString("latin1").replace(/\0.*$/, ""), kieu: String.fromCharCode(b[o + 11]!), vt, dai: b[o + 16]! });
    vt += b[o + 16]!;
  }
  const thieu = TRUONG.filter((t) => !f.some((x) => x.ten === t));
  if (thieu.length) throw new Error(`${tep}.dbf thiếu trường: ${thieu.join(", ")}`);
  return Array.from({ length: so }, (_, i) => {
    const r: Record<string, string | number> = {};
    for (const x of f) {
      if (!TRUONG.includes(x.ten)) continue;
      const s = b.subarray(dau + i * dai + x.vt, dau + i * dai + x.vt + x.dai).toString("utf8").replace(/\0/g, "").trim();
      if (!s || /^\*+$/.test(s)) continue;
      const n = Number(s);
      r[x.ten] = (x.kieu === "N" || x.kieu === "F") && Number.isFinite(n) ? n : s;
    }
    return r;
  });
}
function docShp(tep: string, kieu: 1 | 5): ToaDo[][][] {
  const prj = readFileSync(`${tep}.prj`, "utf8").replace(/\s/g, "");
  if (!/VN-2000/i.test(prj) || !/"central_meridian",104[\],.]/i.test(prj) || !/"scale_factor",0\.9999\]/i.test(prj)) throw new Error(`${tep}.prj không phải VN-2000 KTT 104° múi 3°.`);
  const b = readFileSync(`${tep}.shp`), ra: ToaDo[][][] = [];
  if (b.readInt32BE(0) !== 9994 || b.readInt32LE(32) !== kieu) throw new Error(`${tep}.shp không đúng kiểu ${kieu}.`);
  for (let o = 100; o < b.length; o += 8 + b.readInt32BE(o + 4) * 2) {
    const q = o + 8;
    if (b.readInt32LE(q) !== kieu) throw new Error(`${tep}.shp bản ghi ${ra.length + 1} không có hình.`);
    const diem = (p: number): ToaDo => [b.readDoubleLE(p), b.readDoubleLE(p + 8)];
    if (kieu === 1) ra.push([[diem(q + 4)]]);
    else {
      const np = b.readInt32LE(q + 36), nd = b.readInt32LE(q + 40), dau = Array.from({ length: np }, (_, i) => b.readInt32LE(q + 44 + 4 * i)).concat(nd);
      ra.push(Array.from({ length: np }, (_, i) => Array.from({ length: dau[i + 1]! - dau[i]! }, (_, j) => diem(q + 44 + 4 * np + 16 * (dau[i]! + j)))));
    }
  }
  return ra;
}
const dienTich = (r: ToaDo[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + (q[0] - p[0]) * (q[1] + p[1]); }, 0) / 2;

// ---- ranh 75 xã trong hệ của gói
const f = hamDoi(WGS84, HE);
const boLap = (r: ToaDo[]) => (r[0]![0] === r.at(-1)![0] && r[0]![1] === r.at(-1)![1] ? r.slice(0, -1) : r);
const vung = (phan: ToaDo[][][]): DoiTuong => ({ id: "v", loai: "vung", ...hinhTuPhan(phan.map((v) => ({ ngoai: boLap(v[0]!), lo: v.slice(1).map(boLap) }))), thuocTinh: {} });
const dsXa = (JSON.parse(readFileSync(tepRanh, "utf8")) as { features: { properties: { ten: string; stt: number }; geometry: { type: string; coordinates: unknown } }[] }).features.map((x) => {
  const p = (x.geometry.type === "Polygon" ? [x.geometry.coordinates] : x.geometry.coordinates) as number[][][][];
  const d = p.map((v) => v.map((r) => r.map((c) => f([c[0]!, c[1]!]))));
  return { ma: String(x.properties.stt), ten: x.properties.ten, g: vungHopLe(vung(d)).g!, khung: khungBao(d.flatMap((v) => v[0]!))! };
});
const cham = (a: readonly number[], b: readonly number[]) => a[0]! <= b[2]! && a[2]! >= b[0]! && a[1]! <= b[3]! && a[3]! >= b[1]!;

// ---- đọc mỏ, gán xã
const theoXa = new Map<string, LoRung[]>(), khacXa: string[] = [];
let soVung = 0, soDiem = 0, nhieuXa = 0, ngoai = 0;
const loaiCo = { vung: new Set<string>(), diem: new Set<string>() };
for (const [ten, kieu, hinh] of [["KV_MO_VUNG", 5, "vung"], ["KV_MO_DIEM", 1, "diem"]] as const) {
  const tt = docDbf(`${thuMuc}/${ten}`), hs = docShp(`${thuMuc}/${ten}`, kieu);
  if (tt.length !== hs.length) throw new Error(`${ten}: .shp ${hs.length} bản ghi, .dbf ${tt.length}.`);
  hs.forEach((vanh, i) => {
    const t = tt[i]!, loai = String(t.LOAI_KS ?? "");
    if (!MAU[loai]) throw new Error(`${ten} bản ghi ${i + 1}: loại khoáng sản "${loai}" chưa có màu.`);
    if (hinh === "vung" && vanh.some((r) => dienTich(r) <= 0)) throw new Error(`${ten} ${t.MA}: có vành lỗ — công cụ chưa dựng cho trường hợp này.`);
    loaiCo[hinh].add(loai);
    const phan = vanh.map((r) => [r]), k = khungBao(vanh.flat())!, gan = new Set<string>();
    let g: Hinh | null = null;
    if (hinh === "vung") {
      g = vungHopLe(vung(phan)).g;
      if (!g) throw new Error(`${ten} ${t.MA}: không dựng được vùng.`);
      const s = vanh.reduce((a, r) => a + dienTich(r), 0) / 1e4;
      if (Math.abs(s - Number(t.DT_TINH)) > 0.001) throw new Error(`${t.MA}: diện tích hình ${s} ha ≠ DT_TINH ${t.DT_TINH}.`);
      soVung++;
    } else soDiem++;
    for (const x of dsXa) if (cham(k, x.khung) && (g ? chiLay(giaoHinh(g, x.g), "Polygon").getArea() > 1 : diemThuocVung(vanh[0]![0]!, x.g))) gan.add(x.ma);
    if (gan.size > 1) nhieuXa++;
    if (!gan.size) (gan.add(NGOAI), ngoai++);
    if (t.XA_TOADO && !dsXa.some((x) => gan.has(x.ma) && x.ten === t.XA_TOADO)) khacXa.push(`${t.MA} (${t.XA_TOADO})`);
    const lo: LoRung = { phan, thuocTinh: { nguon_stt: `${hinh === "vung" ? "V" : "D"}${i + 1}`, hinh, ...t } };
    for (const m of gan) (theoXa.get(m) ?? theoXa.set(m, []).get(m)!).push(lo);
  });
}

// ---- mã hóa, kiểm lại
const truong = ["nguon_stt", "hinh", ...TRUONG], saiSo = { max: 0 }, khoi: Record<string, Uint8Array> = {}, xa: XaTrongGoi[] = [];
for (const [ma, lo] of [...theoXa].sort((a, b) => (Number(a[0]) || 1e9) - (Number(b[0]) || 1e9))) {
  const b = maHoaXa(lo, truong, { luoi: LUOI, lamTron: true, saiSo }), lai = giaiMaXa(b), dinh: ToaDo[] = [];
  lai.forEach((l, i) => {
    const g = lo[i]!, a = l.phan.flat(2), c = g.phan.flat(2);
    if (JSON.stringify(truong.map((t) => l.thuocTinh[t] ?? null)) !== JSON.stringify(truong.map((t) => g.thuocTinh[t] ?? null))) throw new Error(`Xã ${ma} mỏ ${i}: thuộc tính lệch.`);
    if (a.length !== c.length || l.phan.length !== g.phan.length || !!diemCuaLo(l) !== (g.thuocTinh.hinh === "diem")) throw new Error(`Xã ${ma} mỏ ${i}: hình lệch.`);
    a.forEach((p, k) => { if (Math.hypot(p[0] - c[k]![0], p[1] - c[k]![1]) > 0.00072) throw new Error(`Xã ${ma} mỏ ${i}: điểm lệch.`); });
    dinh.push(...a);
  });
  if (lai.length !== lo.length) throw new Error(`Xã ${ma}: số mỏ lệch.`);
  khoi[`xa/${ma}.bin`] = b;
  xa.push({ ma, ten: dsXa.find((x) => x.ma === ma)?.ten ?? "Ngoài ranh giới", soLo: lo.length, dienTich: Math.round(lo.reduce((s, l) => s + (Number(l.thuocTinh.DT_TINH) || 0), 0) * 100) / 100, tep: `xa/${ma}.bin`, khung: khungBao(dinh)! });
}
const bang = (co: Set<string>) => Object.fromEntries(Object.entries(MAU).filter(([k]) => co.has(k)).map(([k, mau]) => [k, { nhan: k, mau }]));
const lopChung = { truongMau: "LOAI_KS", truongNhan: ["MA", "LOAI_KS"], hienNhan: true, veChamNho: true };
const chiMuc: ChiMucGoiRung = {
  loai: "du-lieu-rung-theo-xa", phienBan: 2, chuDe: "mo-khoang-san", tenChuDe: "Mỏ khoáng sản",
  ngayTao: new Date().toISOString(),
  nguon: { tep: "KV_MO_VUNG.shp, KV_MO_DIEM.shp", soBanGhi: soVung + soDiem },
  he: HE, moTaHe: "VN-2000, KTT 104°00′, múi 3°, theo tệp .prj của dữ liệu", luoi: LUOI, saiSoLuoi: saiSo.max,
  canCuPhanNhom: "Theo loại khoáng sản ghi trong dữ liệu (trường LOAI_KS).",
  quyTacGan: "Mỏ chạm ranh xã nào thì có trong xã đó, giữ nguyên hình",
  truong,
  lop: [
    { ma: "vung", ten: "Mỏ khoáng sản – khu vực mỏ (có ranh)", tenNgan: "Khu vực mỏ", bang: bang(loaiCo.vung), doDucNen: 0.45, loc: { truong: "hinh", giaTri: ["vung"] }, ...lopChung },
    { ma: "diem", ten: "Mỏ khoáng sản – điểm mỏ (chưa có ranh)", tenNgan: "Điểm mỏ", bang: bang(loaiCo.diem), doDucNen: 0.9, loc: { truong: "hinh", giaTri: ["diem"] }, ...lopChung },
  ],
  xa,
  ghiChu: [
    `Dữ liệu ngày ${ngayDl}: ${soVung} khu vực mỏ có ranh, ${soDiem} điểm mỏ chỉ có tọa độ điểm.`,
    `${nhieuXa} mỏ nằm trên nhiều xã, có mặt ở mọi xã đó. ${ngoai} mỏ không chạm ranh xã nào.`,
    "Mỏ chưa có tọa độ trong Biểu thì không có trên bản đồ. Không thấy mỏ trên bản đồ không có nghĩa là khu đất không có khoáng sản.",
    "Cột CAN_KT ghi nội dung cần kiểm tra lại của từng mỏ, cột DA_SUA ghi tọa độ đã điều chỉnh.",
  ],
};
const ra = dongGoi(chiMuc, khoi);
writeFileSync(tepRa, ra);
console.log(`Gói ${tepRa}: ${(ra.length / 1e3).toFixed(0)} KB, ${xa.length} xã, ${[...theoXa.values()].reduce((s, l) => s + l.length, 0)} lượt mỏ, sai số lưới ${(saiSo.max * 1000).toFixed(3)} mm`);
console.log(chiMuc.ghiChu.join("\n"));
console.log("Xã theo tọa độ khác XA_TOADO:", khacXa.join(", ") || "không có");
