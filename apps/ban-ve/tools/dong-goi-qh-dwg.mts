/**
 * Dựng gói "Quy hoạch sử dụng đất Khu du lịch quốc gia Mộc Châu" (.gpmbrung, phiên bản 2) từ bản vẽ QH 05A (AutoCAD).
 *   NODE_OPTIONS="--max-old-space-size=6000" npx tsx tools/dong-goi-qh-dwg.mts <Xref_SDD_bao00.dwg> <ranh75.geojson> <ra.gpmbrung> <KTT> <múi> <Xref_SDD_00.dwg>
 * - Nguồn: đường bao khu đất (LWPOLYLINE khép kín) trong tệp Xref_SDD_bao00.dwg. Tệp Xref_SDD_00.dwg chứa vùng dạng
 *   MPOLYGON: chỉ lấy thêm các vùng ở lớp DAT_… (440 vùng, khoảng 2.472 ha) mà tệp đường bao không có; các vùng còn lại trùng tệp đường bao.
 *   Lớp DAT_… không mang tiền tố giai đoạn, chú giải cũng không giải thích: ghi "Không ghi giai đoạn", không suy diễn.
 * - Loại đất và giai đoạn lấy từ tên lớp: [HT|QHDD|QHDH]_DAT_…_<loại>. Tên loại, màu, tên giai đoạn chép từ khung chú giải của bản vẽ
 *   chính (khối gh360: ba cột HIỆN TRẠNG – QUY HOẠCH – DÀI HẠN). Lớp có hậu tố không có trong chú giải thì ghi kèm hậu tố, không suy diễn.
 * - Lỗ thủng: bản vẽ vẽ vành ngoài theo chiều kim đồng hồ, vành lỗ ngược chiều, cùng lớp với vùng chứa nó.
 * - Hệ tọa độ bắt buộc nhập: đã đối chiếu ranh xã trong bản vẽ với ranh xã của phần mềm.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { DwgReader } from "@node-projects/acad-ts";
import { moRongBulge } from "@gpmb/gis";
import { giaiMaXa, maHoaXa, dongGoi, type ChiMucGoiRung, type LoRung, type XaTrongGoi } from "../src/loi/rung/goi-du-lieu";
import { hamDoi, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import { cacPhanVung, khungBao, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { nhapCad } from "../src/loi/nhap/cad";
import { docDwg } from "../src/loi/nhap/dwg";
import { giaoHinh, lamHopLe, trongVanhKin, type Hinh } from "../src/loi/phan-tich/hinh-hoc";

const [tepDwg, tepRanh, tepRa, kttS, muiS, tepVung] = process.argv.slice(2);
if (!tepDwg || !tepRanh || !tepRa || !kttS || !muiS || !tepVung) throw new Error("Cách dùng: dong-goi-qh-dwg.mts <tệp .dwg> <ranh75.geojson> <ra.gpmbrung> <KTT> <múi 3|6> <Xref_SDD_00.dwg>");
const he: HeToaDo = { loai: "VN2000", kinhTuyenTruc: Number(kttS), mui: Number(muiS) === 6 ? 6 : 3 };
const LUOI = 1000;
const t0 = Date.now(), giay = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;

/** Chú giải của bản vẽ: hậu tố tên lớp → tên loại đất, màu (ACI của ô mẫu). */
const LOAI: Record<string, [string, string]> = {
  Dancudothi: ["Phát triển dân cư đô thị", "#ff7f00"],
  Dancunongthon: ["Phát triển dân cư nông thôn", "#4c4c26"],
  Honhop: ["Phát triển hỗn hợp", "#a52900"],
  Dichvucongcong: ["Dịch vụ - công cộng", "#ff0000"],
  CayxanhCC: ["Cây xanh sử dụng công cộng", "#52a500"],
  CayxanhSDHC: ["Cây xanh sử dụng hạn chế", "#007f00"],
  CayxanhCD: ["Cây xanh chuyên dụng", "#004c39"],
  Congnghiep: ["Phát triển sản xuất công nghiệp, kho tàng", "#a50052"],
  Daotao: ["Trung tâm đào tạo nghiên cứu", "#005f7f"],
  Coquantruso: ["Cơ quan, trụ sở đô thị", "#7f3f00"],
  Yte: ["Trung tâm y tế", "#ff00bf"],
  Vanhoathethao: ["Trung tâm văn hóa, thể dục thể thao", "#007f00"],
  Dulich: ["Dịch vụ, du lịch", "#ff00ff"],
  Ditich: ["Di tích, tôn giáo", "#4c0000"],
  Anninh: ["An ninh", "#5f7f00"],
  Quocphong: ["Quốc phòng", "#1c2613"],
  Giaothong: ["Giao thông", "#808080"],
  HTKTkhac: ["Hạ tầng kỹ thuật khác", "#5f3f7f"],
  Nongnghiep: ["Sản xuất nông nghiệp", "#00ff00"],
  Rungdacdung: ["Rừng đặc dụng", "#001c26"],
  Rungphongho: ["Rừng phòng hộ", "#135858"],
  Rungsanxuat: ["Rừng sản xuất", "#264c2f"],
  Thuysan: ["Nuôi trồng thủy sản", "#007fff"],
  Chuasudung: ["Chưa sử dụng", "#c0c0c0"],
  Honuoc: ["Hồ, ao, đầm", "#003f7f"],
  Songsuoi: ["Sông, suối, kênh, rạch", "#0052a5"],
};
const GIAI_DOAN: Record<string, string> = { HT: "Hiện trạng", QHDD: "Quy hoạch", QHDH: "Dài hạn", "": "Không ghi giai đoạn" };
function docLop(l: string): { gd: string; loai: string; mau: string } | null {
  const m = /^(?:(HT|QHDD|QHDH)_)?DAT_(?:KXD|NNK)_(.+)$/.exec(l);
  if (!m) return null;
  const [goc, ...sau] = m[2]!.split("-");
  const c = LOAI[goc!] ?? LOAI[goc!.replace(/^D(?=Giaothong)/, "")];
  if (!c) return null;
  const phu = LOAI[goc!] ? sau.join("-") : m[2]!;
  return { gd: GIAI_DOAN[m[1] ?? ""]!, loai: phu ? `${c[0]} (lớp ${phu})` : c[0], mau: c[1] };
}

/** > 0: vẽ ngược chiều kim đồng hồ. */
const dienTichCoDau = (r: ToaDo[]) => {
  let s = 0;
  const [ox, oy] = r[0]!;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j]![0] - ox) * (r[i]![1] - oy) - (r[i]![0] - ox) * (r[j]![1] - oy);
  return s / 2;
};

const u = readFileSync(tepDwg);
const doc = DwgReader.readFromStream(u.buffer.slice(u.byteOffset, u.byteOffset + u.length) as ArrayBuffer);
interface Vanh { stt: number; l: string; r: ToaDo[]; dt: number; k: [number, number, number, number]; lo: ToaDo[][]; coCung: boolean; phanThem?: DoiTuong["phanThem"] }
const ngoai: Vanh[] = [], trongLo: Vanh[] = [];
let ngan = 0, khacLop = 0, stt = 0;
for (const e of doc.entities as Iterable<any>) {
  if (e.constructor.name !== "LwPolyline" || !e.isClosed) continue;
  stt++;
  const l = String(e.layer?.name ?? "");
  if (!docLop(l)) { khacLop++; continue; }
  const v = [...e.vertices].map((p: any) => ({ d: { x: p.location.x as number, y: p.location.y as number }, bulge: (p.bulge as number) || 0 }));
  const r = moRongBulge(v, true).map((p): ToaDo => [p.x, p.y]);
  if (r.length > 1 && r[0]![0] === r[r.length - 1]![0] && r[0]![1] === r[r.length - 1]![1]) r.pop();
  if (r.length < 3) { ngan++; continue; }
  const s = dienTichCoDau(r);
  (s <= 0 ? ngoai : trongLo).push({ stt, l, r, dt: Math.abs(s), k: khungBao(r)!, lo: [], coCung: v.some((p) => p.bulge) });
}
console.log(`Đọc ${stt} đường kín: ${ngoai.length} vành ngoài, ${trongLo.length} vành lỗ; bỏ ${ngan} đường dưới 3 đỉnh, ${khacLop} đường ở lớp khác (${giay()})`);

// ---- gán lỗ: vành ngoài cùng lớp nhỏ nhất, lớn hơn lỗ, chứa quá nửa số đỉnh thử của lỗ
const theoLop = new Map<string, Vanh[]>();
for (const v of ngoai) (theoLop.get(v.l) ?? theoLop.set(v.l, []).get(v.l)!).push(v);
for (const ds of theoLop.values()) ds.sort((a, b) => a.dt - b.dt);
let moCoi = 0;
for (const h of trongLo) {
  const buoc = Math.max(1, Math.floor(h.r.length / 15)), thu = h.r.filter((_, i) => i % buoc === 0);
  const me = (theoLop.get(h.l) ?? []).find((v) => v.dt > h.dt * (1 + 1e-7) + 0.01 && v.k[0] <= h.k[0] + 0.01 && v.k[1] <= h.k[1] + 0.01 && v.k[2] >= h.k[2] - 0.01 && v.k[3] >= h.k[3] - 0.01 && thu.filter((p) => trongVanhKin(p, v.r)).length > thu.length / 2);
  if (me) me.lo.push(h.r); else moCoi++;
}

// ---- vùng MPOLYGON ở lớp không ghi giai đoạn, tệp đường bao không có. nguon_stt nối tiếp sau các đường của tệp đường bao (mã phải khác nhau).
const mp = docDwg(new Uint8Array(readFileSync(tepVung)));
const themVung = nhapCad(mp.dxf, tepVung, mp.vungNgoai).doiTuong.filter((d) => d.loai === "vung" && String(d.thuocTinh.lop).startsWith("DAT_"));
let themKhac = 0, themHa = 0, soThem = 0;
themVung.forEach((d, i) => {
  const l = String(d.thuocTinh.lop);
  if (!docLop(l)) { themKhac++; return; }
  const phan = cacPhanVung(d), v: Vanh = { stt: stt + 1 + i, l, r: d.toaDo, dt: 0, k: khungBao(phan.flatMap((p) => p.toaDo))!, lo: d.lo ?? [], coCung: false, phanThem: d.phanThem };
  for (const p of phan) themHa += (Math.abs(dienTichCoDau(p.toaDo)) - (p.lo ?? []).reduce((s, r) => s + Math.abs(dienTichCoDau(r)), 0)) / 1e4;
  ngoai.push(v);
  (theoLop.get(l) ?? theoLop.set(l, []).get(l)!).push(v);
  soThem++;
});
if (themKhac) throw new Error(`Vùng bổ sung: ${themKhac} vùng ở lớp ngoài chú giải — xem lại trước khi đóng gói`);
console.log(`Bổ sung ${soThem} vùng, ${themHa.toFixed(2)} ha (${giay()})`);

// ---- gán xã
const doi = hamDoi(WGS84, he);
const ranh = JSON.parse(readFileSync(tepRanh, "utf8")) as { features: { properties: { ten: string; stt: number }; geometry: { type: string; coordinates: never } }[] };
const vung = (toaDo: ToaDo[], lo?: ToaDo[][]): DoiTuong => ({ id: "", loai: "vung", toaDo, lo, thuocTinh: {} });
const dsXa = ranh.features.map((f) => {
  const ps = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as ToaDo[][][];
  const vs = ps.map((p) => p.map((r) => r.map((q) => doi(q))));
  return { ma: String(f.properties.stt), ten: f.properties.ten, k: khungBao(vs.flatMap((v) => v[0]!))!, g: vs.map((v) => lamHopLe(vung(v[0]!, v.slice(1)))!) };
});
const theoXa = new Map<string, LoRung[]>(), dtXa = new Map<string, number>();
let hong = 0, ngoaiXa = 0;
ngoai.forEach((v, i) => {
  if (i % 4000 === 0) console.log(`  gán xã ${i}/${ngoai.length} (${giay()})`);
  const g: Hinh | null = lamHopLe({ ...vung(v.r, v.lo), phanThem: v.phanThem }), dt = g?.getArea() ?? 0;
  if (!g || dt <= 0) { hong++; return; }
  const gan: [string, number][] = [];
  for (const x of dsXa) {
    if (x.k[0] > v.k[2] || x.k[2] < v.k[0] || x.k[1] > v.k[3] || x.k[3] < v.k[1]) continue;
    let a = 0;
    for (const p of x.g) a += giaoHinh(g, p)?.getArea() ?? 0;
    if (a > 0) gan.push([x.ma, a]);
  }
  if (!gan.length) { ngoaiXa++; gan.push(["NGOAI_RANH", 0]); }
  const c = docLop(v.l)!;
  for (const [ma, a] of gan) {
    (theoXa.get(ma) ?? theoXa.set(ma, []).get(ma)!).push({ phan: [[v.r, ...v.lo], ...(v.phanThem ?? []).map((p) => [p.toaDo, ...(p.lo ?? [])])], thuocTinh: { nguon_stt: v.stt, nhom: v.l, loai_dat: c.loai, giai_doan: c.gd, dien_tich_ha: Math.round(dt) / 1e4, so_xa: gan[0]![0] === "NGOAI_RANH" ? 0 : gan.length, ty_le_trong_xa: Math.round((a / dt) * 1000) / 10 } });
    dtXa.set(ma, (dtXa.get(ma) ?? 0) + a / 1e4);
  }
});

const bang: Record<string, { nhan: string; mau: string }> = {};
const thuTuGd = Object.keys(GIAI_DOAN), thuTuLoai = Object.keys(LOAI);
const hang = (l: string) => { const m = /^(?:([A-Z]+)_)?DAT_\w{3}_D?([A-Za-z]+)/.exec(l)!; return thuTuLoai.findIndex((x) => x === m[2] || `D${m[2]}` === x || x.toLowerCase() === m[2]!.toLowerCase()) * 10 + thuTuGd.indexOf(m[1] ?? ""); };
for (const l of [...theoLop.keys()].sort((a, b) => hang(a) - hang(b) || a.localeCompare(b))) { const c = docLop(l)!; bang[l] = { nhan: `${c.loai} – ${c.gd.toLowerCase()}`, mau: c.mau }; }

const truong = ["nguon_stt", "nhom", "loai_dat", "giai_doan", "dien_tich_ha", "so_xa", "ty_le_trong_xa"];
const saiSo = { max: 0 }, khoi: Record<string, Uint8Array> = {}, xa: XaTrongGoi[] = [];
let tongDiem = 0;
for (const ma of [...theoXa.keys()].sort((a, b) => (Number(a) || 1e9) - (Number(b) || 1e9))) {
  const lo = theoXa.get(ma)!, b = maHoaXa(lo, truong, { luoi: LUOI, lamTron: true, saiSo });
  giaiMaXa(b).forEach((l, k) => {
    for (const t of truong) if (l.thuocTinh[t] !== lo[k]!.thuocTinh[t]) throw new Error(`xã ${ma} vùng ${k}: thuộc tính ${t} lệch`);
    l.phan.forEach((ph, h) => ph.forEach((r, j) => r.forEach((p, q) => {
      const g = lo[k]!.phan[h]![j]![q]!;
      if (Math.abs(p[0] - g[0]) > 0.0005 + 1e-9 || Math.abs(p[1] - g[1]) > 0.0005 + 1e-9) throw new Error(`xã ${ma} vùng ${k}: điểm lệch > 0,5 mm`);
      tongDiem++;
    })));
  });
  khoi[`xa/${ma}.bin`] = b;
  xa.push({ ma, ten: dsXa.find((x) => x.ma === ma)?.ten ?? "Ngoài ranh giới 75 xã, phường", soLo: lo.length, dienTich: Math.round(dtXa.get(ma)! * 100) / 100, tep: `xa/${ma}.bin`, khung: khungBao(lo.flatMap((l) => l.phan.flatMap((p) => p[0]!)))! });
}
const vn = (n: number) => n.toLocaleString("vi-VN");
const TEN = "Quy hoạch sử dụng đất Khu du lịch quốc gia Mộc Châu";
const chiMuc: ChiMucGoiRung = {
  loai: "du-lieu-rung-theo-xa", phienBan: 2, chuDe: "qh-kdl-moc-chau", tenChuDe: TEN,
  ngayTao: new Date().toISOString(), nguon: { tep: `QH05A – ${tepDwg.split(/[\\/]/).pop()!}, ${tepVung.split(/[\\/]/).pop()!}`, soBanGhi: stt + soThem }, he,
  moTaHe: `VN-2000, KTT ${he.kinhTuyenTruc}°00′, múi ${he.mui}° (DWG không ghi hệ; xác định bằng đối chiếu ranh xã trong bản vẽ với ranh 75 xã, phường)`,
  luoi: LUOI, saiSoLuoi: saiSo.max,
  canCuPhanNhom: "Loại đất, màu và giai đoạn (hiện trạng, quy hoạch, dài hạn) theo tên lớp và khung chú giải của bản vẽ QH 05A \"Bản đồ quy hoạch sử dụng đất theo các giai đoạn quy hoạch\". Khung tên của bản vẽ để trống số, ngày quyết định phê duyệt: đối chiếu hồ sơ được duyệt trước khi dùng làm căn cứ.",
  quyTacGan: "Vùng giao ranh xã nào (diện tích giao > 0) thì có trong xã đó, giữ nguyên hình (không cắt theo ranh); cột ty_le_trong_xa = % diện tích vùng nằm trong xã",
  truong,
  lop: [
    { ma: "sdd", ten: TEN, tenNgan: "QH SDĐ KDL Mộc Châu", truongMau: "nhom", bang, truongNhan: ["loai_dat"], doDucNen: 0.5 },
    { ma: "moi", ten: `${TEN} – chỉ phần quy hoạch và dài hạn`, tenNgan: "KDL Mộc Châu, phần QH", truongMau: "nhom", bang, truongNhan: ["loai_dat"], doDucNen: 0.6, loc: { truong: "giai_doan", giaTri: ["Hiện trạng", "Không ghi giai đoạn"], nguoc: true }, macDinhTat: true },
  ],
  xa,
  ghiChu: [
    `${vn(stt)} đường kín: ${vn(ngoai.length - soThem)} vùng, ${vn(trongLo.length)} lỗ thủng (${moCoi} lỗ không có vùng chứa); bỏ ${ngan} đường dưới 3 đỉnh, ${khacLop} đường ở lớp khác, ${hong} vùng không có diện tích, ${ngoaiXa} vùng nằm ngoài ranh 75 xã, phường (mục "Ngoài ranh giới"). ${vn(tongDiem)} điểm (tính cả vùng lặp ở nhiều xã).`,
    `${vn(ngoai.filter((v) => v.coCung).length)} vùng có cung tròn, đưa về đoạn thẳng (sai lệch 1 mm, cung bán kính trên 100 m tới khoảng 1/100.000 bán kính). Lưới lưu 1 mm, không đơn giản hóa hình.`,
    `Bổ sung ${vn(soThem)} vùng (${vn(Math.round(themHa * 100) / 100)} ha) từ tệp vùng tô: nằm ở các lớp DAT_… KHÔNG GHI GIAI ĐOẠN, bản vẽ và chú giải không cho biết là hiện trạng, quy hoạch hay dài hạn. Các vùng này không có trong lớp "chỉ phần quy hoạch và dài hạn". Phải hỏi đơn vị lập quy hoạch trước khi dùng làm căn cứ.`,
    "Bản vẽ không vẽ vùng đất cho các dải tuyến đường: trong ranh lập quy hoạch còn khoảng 3.080 ha dải trống, dải lớn nhất dài 30 km, rộng tới khoảng 220 m. Nơi báo \"Không có dữ liệu\" không có nghĩa là đất không có quy hoạch: phải xem bản vẽ gốc.",
    "Chưa đưa vào: phân khu, sân golf, giao thông, tuyến điện, khoáng sản, điểm du lịch, địa hình (nằm ở các tệp vẽ khác của QH 05A).",
    "Đây là bản vẽ quy hoạch chung xây dựng (CAD); dùng tra cứu, không thay hồ sơ quy hoạch được duyệt.",
  ],
};
const ra = dongGoi(chiMuc, khoi);
writeFileSync(tepRa, ra);
console.log(`Gói ${tepRa}: ${(ra.length / 1e6).toFixed(1)} MB, ${xa.length} đơn vị (${giay()})\n${chiMuc.ghiChu.join("\n")}`);
console.log(xa.map((x) => `${x.ten}: ${x.soLo} vùng, ${x.dienTich} ha`).join("\n"));
