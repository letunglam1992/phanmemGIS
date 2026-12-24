/**
 * Thao tác biên tập kiểu CAD trên bản đồ 2D: chọn nhiều, bắt điểm, xem trước, nhập bằng bàn phím. Mọi điểm tính trong hệ phẳng của lớp
 * đang sửa; bắt điểm vào lớp cùng hệ lấy đúng tọa độ gốc. Chỉ báo thay đổi ra ngoài, không tự sửa dữ liệu.
 */
import type OlMap from "ol/Map";
import type { MapBrowserEvent } from "ol";
import Feature from "ol/Feature";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import { LineString, MultiPolygon, Point, Polygon, type Geometry, type SimpleGeometry } from "ol/geom";
import { Circle as CircleStyle, Fill, RegularShape, Stroke, Style, Text } from "ol/style";
import { fromLonLat, toLonLat } from "ol/proj";
import { beDuong, bienHinh, boGoc, catDuong, chuNhat, cungBaDiem, diemTheoPhuongVi, doanCua, docNhap, ganNhat, giaoDoan, hinhTron, kc, keoDai, khoaHuong, kichThuoc, phuongViCua, songSong, type Doan, type PhepBien } from "../loi/bien-tap";
import { bienGiuRanh, catVung, keoDaiVung, keoGian, saoChepDay } from "../loi/bien-tap-ranh";
import { hamDoi, laHeDiaLy, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { cacPhanVung, chieuDai, dienTichVanh, taoId, vanhCua, type DoiTuong, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { boDinhTrung } from "../loi/sua-dinh";
import { chuGoc } from "../loi/xuat/toa-do-thua";
import { tra, vanhQuanh, type LopHien } from "./sua-dinh-ban-do";

export type CongCu = "chon" | "di-chuyen" | "sao-chep" | "xoay" | "ti-le" | "doi-xung" | "keo-gian" | "day" | "chep-tt" | "song-song" | "cat" | "keo-dai" | "be" | "bo-goc" | "duong" | "vung" | "chu-nhat" | "tron" | "cung" | "chu" | "kich-thuoc";
export interface ThamSo { cach: number; r: number; vat: boolean; ho: number; kinVung: boolean; cao: number; giuGoc: boolean; noiDung: string; /** thửa bên đổi theo ranh chung */ giuRanh: boolean; cot: number; hang: number; cachHang: number }
/** `thay`: id → các đối tượng thay vào chỗ đó (rỗng = xóa). `ghiChu`: chữ, kích thước để ở lớp ghi chú riêng. */
export interface ThayDoi { moTa: string; lopId: string | null; thay: Map<string, DoiTuong[]>; them: DoiTuong[]; ghiChu?: boolean }
export interface CauHinhBienTap {
  lopHien(): LopHien[];
  lopSua: LopDuLieu | null;
  /** Hệ phẳng của các điểm đang vẽ, nhập; null = chưa chọn hệ nên chưa vẽ được. */
  he: HeToaDo | null;
  congCu: CongCu;
  thamSo: ThamSo;
  tap: ReadonlySet<string>;
  batDiem: boolean;
  khoa: boolean;
  /** Lý do lớp không sửa được; null = sửa được. */
  lyDo(l: LopDuLieu): string | null;
  onTap(lopId: string, ids: string[]): void;
  onThayDoi(t: ThayDoi): void;
  /** Chép thuộc tính: đối tượng nguồn vừa bấm. */
  onNguon(lopId: string, id: string): void;
  onNhac(s: string): void;
  onBao(s: string): void;
}
export interface BienTapApi {
  /** Nhận một dòng nhập; trả lý do khi không hiểu. */
  nhap(s: string): string | null;
  xong(): void;
  /** Bỏ thao tác dở; false = không có gì đang dở. */
  huy(): boolean;
  boDiem(): boolean;
  veLai(): void;
  go(): void;
}
type Xy = [number, number];
type Bat = { p: ToaDo; c: Xy; kieu: "dinh" | "giua" | "giao" | "vuong-goc" | "canh" | null };
const BIEN_DOI = new Set<CongCu>(["di-chuyen", "sao-chep", "xoay", "ti-le", "doi-xung", "day"]), CAN_CHON = new Set<CongCu>([...BIEN_DOI, "chep-tt"]), GIU_RANH = new Set<CongCu>(["di-chuyen", "xoay", "ti-le"]), BAM_HINH = new Set<CongCu>(["song-song", "cat", "keo-dai", "be", "bo-goc"]);
const TEN_BAT = { dinh: "Đỉnh", giua: "Trung điểm", giao: "Giao điểm", "vuong-goc": "Vuông góc", canh: "Trên cạnh" } as const;
const so = (v: number, le: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: le, maximumFractionDigits: le });
const cung = (a: HeToaDo | null, b: HeToaDo | null) => JSON.stringify(a) === JSON.stringify(b);
const DOAN_TOI_DA = 300_000;

export function ganBienTap(map: OlMap, lay: () => CauHinhBienTap): BienTapApi {
  const net = (mau: string, rong: number, dut?: number[], nen?: string) => new Style({ stroke: new Stroke({ color: mau, width: rong, ...(dut ? { lineDash: dut } : {}) }), ...(nen ? { fill: new Fill({ color: nen }) } : {}), image: new CircleStyle({ radius: 6, stroke: new Stroke({ color: mau, width: 2.5 }) }) });
  const KIEU = { tap: net("#00e5ff", 3.5, undefined, "rgba(0,229,255,.18)"), xem: net("#ffd54f", 2, [7, 5], "rgba(255,213,79,.12)"), trong: net("#42a5f5", 1.5, undefined, "rgba(66,165,245,.15)"), cham: net("#66bb6a", 1.5, [6, 5], "rgba(102,187,106,.15)") };
  const sTap = new VectorSource(), sVe = new VectorSource();
  const lTap = new VectorLayer({ source: sTap, zIndex: 970, style: KIEU.tap }), lVe = new VectorLayer({ source: sVe, zIndex: 985, style: KIEU.xem });
  map.addLayer(lTap);
  map.addLayer(lVe);
  let diem: ToaDo[] = [], goc3857: Xy | null = null, dangChon = false, cuoi: Bat | null = null, conTro: Xy | null = null, congCuCu: CongCu | null = null, heCu = "", lopCu: string | null = null;
  const res = () => map.getView().getResolution() ?? 1;
  const con = (s: string) => (map.getTargetElement()!.style.cursor = s);
  const raMap = (he: HeToaDo) => { const f = hamDoi(he, WGS84); return (p: ToaDo) => fromLonLat(f(p)) as Xy; };
  const vaoHe = (c: Xy, he: HeToaDo) => hamDoi(WGS84, he)(toLonLat(c) as ToaDo);
  const hinh = (d: DoiTuong, m: (p: ToaDo) => Xy): Geometry => {
    if (d.loai === "diem" || d.loai === "chu") return new Point(m(d.toaDo[0]!));
    if (d.loai === "duong") return new LineString(d.toaDo.map(m));
    const kin = (v: ToaDo[]) => { const r = v.map(m); return [...r, r[0]!]; }, ph = cacPhanVung(d).map((x) => [x.toaDo, ...(x.lo ?? [])].map(kin));
    return ph.length > 1 ? new MultiPolygon(ph) : new Polygon(ph[0]!);
  };
  const them = (g: Geometry, st?: Style) => { const f = new Feature(g); if (st) f.setStyle(st); sVe.addFeature(f); };
  const doiTuongTap = (): DoiTuong[] => { const c = lay(); if (!c.lopSua || !c.tap.size) return []; const m = tra(c.lopSua); return [...c.tap].flatMap((id) => m.get(id) ?? []); };

  /* ---------------------------------------------------------------- bắt điểm */
  const bat = (c: Xy): Bat => {
    const ch = lay(), he = ch.he!, p0 = vaoHe(c, he), m = raMap(he), truoc = diem[diem.length - 1] ?? null, r3 = 11 * res();
    const kq = (p: ToaDo, kieu: Bat["kieu"]): Bat => ({ p, c: m(p), kieu });
    let canh: Bat | null = null;
    if (ch.batDiem) {
      const r = kc(p0, vaoHe([c[0] + r3, c[1]], he)), doan: Doan[] = [];
      let tot: { p: ToaDo; d: number; kieu: Bat["kieu"] } | null = null;
      const xet = (p: ToaDo, kieu: Bat["kieu"], lui = 0) => { const d = kc(p, p0); if (d <= r && (!tot || d + lui < tot.d - 1e-6)) tot = { p, d: d + lui, kieu }; };
      const gan = (a: ToaDo, b: ToaDo) => { if (doan.length < 60 && ganNhat([a, b], p0).d <= r) doan.push([a, b]); };
      for (const l of ch.lopHien()) {
        if (!l.lop.he) continue;
        const f = cung(l.lop.he, he) ? null : hamDoi(l.lop.he, he);
        for (const v of vanhQuanh(l, c, r3)) {
          const xyz = (i: number): Xy => { const k = v.dau + (i % v.goc.length) * 2; return [v.phang[k]!, v.phang[k + 1]!]; }, n = v.goc.length, ve = (i: number): ToaDo => { const g = v.goc[i % n]!; return f ? f(g) : [g[0], g[1]]; };
          for (let i = 0; i < n; i++) {
            const a = xyz(i);
            if (Math.abs(a[0] - c[0]) <= r3 && Math.abs(a[1] - c[1]) <= r3) xet(ve(i), "dinh");
            if (n < 2 || (i === n - 1 && !v.kin)) continue;
            const b = xyz(i + 1);
            if (Math.min(a[0], b[0]) <= c[0] + r3 && Math.max(a[0], b[0]) >= c[0] - r3 && Math.min(a[1], b[1]) <= c[1] + r3 && Math.max(a[1], b[1]) >= c[1] - r3) gan(ve(i), ve(i + 1));
          }
        }
      }
      // hình đang vẽ dở: bắt lại điểm đầu, các cạnh đã vẽ
      diem.slice(0, -1).forEach((p) => xet(p, "dinh"));
      for (const [a, b] of doan) xet([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], "giua", r * 0.15);
      for (let i = 0; i < doan.length; i++) for (let j = 0; j < i; j++) { const g = giaoDoan(...doan[i]!, ...doan[j]!); if (g && g.s >= 0 && g.s <= 1) xet(g.q, "giao", r * 0.05); }
      if (tot) return kq((tot as { p: ToaDo }).p, (tot as { kieu: Bat["kieu"] }).kieu);
      if (truoc) for (const [a, b] of doan) { const l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = l2 ? ((truoc[0] - a[0]) * (b[0] - a[0]) + (truoc[1] - a[1]) * (b[1] - a[1])) / l2 : -1; if (t >= 0 && t <= 1) xet([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], "vuong-goc"); }
      if (tot) return kq((tot as { p: ToaDo }).p, "vuong-goc");
      let d = r;
      for (const x of doan) { const g = ganNhat(x, p0); if (g.d <= d) (d = g.d), (canh = kq(g.q, "canh")); }
    }
    if (ch.khoa && truoc) return kq(khoaHuong(truoc, p0, diem[diem.length - 2] ?? null), null);
    return canh ?? { p: p0, c, kieu: null };
  };

  /* ---------------------------------------------------------------- hình theo các điểm */
  const moi = (loai: DoiTuong["loai"], toaDo: ToaDo[]): DoiTuong => ({ id: taoId(), loai, toaDo, thuocTinh: { nguon: "vẽ trong phần mềm" } });
  const phep = (cc: CongCu, p: ToaDo[]): PhepBien | null => {
    if (cc === "di-chuyen" || cc === "sao-chep" || cc === "day") return p.length > 1 ? { kieu: "doi", d: [p[1]![0] - p[0]![0], p[1]![1] - p[0]![1]] } : null;
    if (cc === "doi-xung") return p.length > 1 && kc(p[0]!, p[1]!) > 1e-6 ? { kieu: "doi-xung", a: p[0]!, b: p[1]! } : null;
    if (p.length < 3 || kc(p[0]!, p[1]!) < 1e-6 || kc(p[0]!, p[2]!) < 1e-6) return null;
    return cc === "xoay" ? { kieu: "xoay", tam: p[0]!, goc: phuongViCua(p[0]!, p[2]!) - phuongViCua(p[0]!, p[1]!) } : { kieu: "ti-le", tam: p[0]!, k: kc(p[0]!, p[2]!) / kc(p[0]!, p[1]!) };
  };
  /** Hình tạo bởi các điểm (đủ điểm thì là kết quả, chưa đủ thì là đường nối để xem trước). */
  const dung = (cc: CongCu, p: ToaDo[], rong?: number): DoiTuong[] => {
    const ts = lay().thamSo;
    if (cc === "vung" && p.length > 2) return [moi("vung", p)];
    if (cc === "chu-nhat" && p.length > 2) return [moi("vung", chuNhat(p[0]!, p[1]!, p[2]!, rong))];
    if (cc === "tron" && p.length > 1) return [moi("vung", hinhTron(p[0]!, rong ?? kc(p[0]!, p[1]!)))];
    if (cc === "cung" && p.length > 2) return [moi("duong", cungBaDiem(p[0]!, p[1]!, p[2]!))];
    if (cc === "kich-thuoc" && p.length > 2) return kichThuoc(p[0]!, p[1]!, p[2]!, ts.cao);
    if (cc === "chu") return p[0] ? [{ ...moi("chu", [p[0]]), nhan: ts.noiDung.trim(), thuocTinh: { chieuCao: ts.cao, gocXoay: 0 } }] : [];
    return p.length > 1 ? [moi("duong", p)] : [];
  };
  const CAN: Partial<Record<CongCu, number>> = { "di-chuyen": 2, "sao-chep": 2, "doi-xung": 2, day: 2, "keo-gian": 4, xoay: 3, "ti-le": 3, "chu-nhat": 3, tron: 2, cung: 3, chu: 1, "kich-thuoc": 3 };
  const TEN_HINH: Partial<Record<CongCu, string>> = { duong: "Vẽ đường", vung: "Vẽ vùng", "chu-nhat": "Vẽ hình chữ nhật", tron: "Vẽ hình tròn", cung: "Vẽ cung tròn", chu: "Ghi chữ", "kich-thuoc": "Ghi kích thước" };

  /** Đối tượng sau phép biến hình; `giuRanh`: kèm các thửa bên đổi theo. */
  const sauPhep = (ph: PhepBien): Map<string, DoiTuong> => {
    const c = lay();
    return GIU_RANH.has(c.congCu) && c.thamSo.giuRanh && !(c.congCu !== "di-chuyen" && c.thamSo.giuGoc) ? bienGiuRanh(c.lopSua!.doiTuong, c.tap, ph) : new Map(doiTuongTap().map((d) => [d.id, bienHinh(d, ph)]));
  };
  const day = (ph: PhepBien) => { const t = lay().thamSo; return saoChepDay(doiTuongTap(), (ph as { d: ToaDo }).d, t.cot, t.hang, t.cachHang); };
  const nhac = () => {
    const c = lay(), n = diem.length, sl = `Đã chọn ${c.tap.size}. `;
    const s: Partial<Record<CongCu, string[]>> = {
      duong: ["Bấm hoặc nhập điểm đầu", "Điểm tiếp theo; Enter hoặc bấm đúp để kết thúc"], vung: ["Bấm hoặc nhập góc đầu", "Góc tiếp theo", "Góc tiếp theo; Enter hoặc bấm đúp để khép vùng"],
      "chu-nhat": ["Góc thứ nhất", "Góc thứ hai của cạnh, hoặc nhập chiều dài cạnh", "Phía và bề rộng, hoặc nhập bề rộng"], tron: ["Tâm hình tròn", "Bấm một điểm trên đường tròn, hoặc nhập bán kính"], cung: ["Điểm đầu cung", "Điểm giữa cung", "Điểm cuối cung"],
      chu: ["Bấm vị trí đặt chữ"], "kich-thuoc": ["Điểm đầu", "Điểm cuối", "Vị trí đường kích thước"],
      "di-chuyen": ["Điểm gốc", "Điểm tới, hoặc nhập @ΔX ΔY, chiều dài<phương vị"], "sao-chep": ["Điểm gốc", "Điểm đặt bản sao; Enter để thôi"], "keo-gian": ["Góc thứ nhất của khung chứa các đỉnh cần kéo", "Góc đối diện của khung", "Điểm gốc", "Điểm tới, hoặc nhập @ΔX ΔY, chiều dài<phương vị"], day: ["Điểm gốc", "Vị trí cột thứ hai: hướng và khoảng cách cột, hoặc nhập khoảng cách<phương vị"],
      "chep-tt": ["Bấm đối tượng mẫu để lấy thuộc tính (lớp nào đang hiện cũng được)"], "doi-xung": ["Điểm đầu trục đối xứng", "Điểm cuối trục đối xứng"],
      xoay: ["Tâm xoay", "Nhập góc (độ, dương là theo chiều kim đồng hồ), hoặc bấm điểm làm hướng gốc", "Hướng mới"], "ti-le": ["Tâm thu phóng", "Nhập tỷ lệ (2 là gấp đôi), hoặc bấm điểm làm chiều dài gốc", "Chiều dài mới"],
      "song-song": ["Bấm vào đường hoặc ranh vùng, lệch về phía cần tạo song song"], cat: ["Bấm vào phần đường hoặc ranh vùng cần cắt bỏ"], "keo-dai": ["Bấm gần đầu mút của đường, hoặc giữa cạnh của vùng cần kéo dài"], be: ["Bấm điểm bẻ trên đường"], "bo-goc": ["Bấm gần góc cần bo"],
    };
    if (!c.he) return c.onNhac("Chưa có hệ tọa độ phẳng. Chọn Hệ làm việc VN-2000 của dự án ở thanh phía trên.");
    if (c.congCu === "chon") return c.onNhac(goc3857 ? "Bấm góc đối diện của khung (trái sang phải: nằm trọn trong khung; phải sang trái: chạm khung)" : c.tap.size ? `${sl}Chọn lệnh, hoặc giữ Shift để chọn thêm, bỏ bớt` : "Bấm đối tượng để chọn, bấm chỗ trống để kéo khung chọn");
    if (CAN_CHON.has(c.congCu) && dangChon) return c.onNhac(goc3857 ? "Bấm góc đối diện của khung chọn" : `${c.tap.size ? sl : ""}Bấm các đối tượng cần chọn, Enter hoặc bấm chuột phải để tiếp tục`);
    const ds = s[c.congCu]!;
    c.onNhac(ds[Math.min(n, ds.length - 1)]!);
  };

  /* ---------------------------------------------------------------- vẽ xem trước */
  const veLai = () => {
    const c = lay();
    // đổi lệnh, đổi lớp hoặc đổi hệ: điểm đang dở không còn nghĩa
    const heMoi = JSON.stringify(c.he);
    if (c.congCu !== congCuCu || heMoi !== heCu || (c.lopSua?.id ?? null) !== lopCu) {
      const doiLenh = c.congCu !== congCuCu;
      (congCuCu = c.congCu), (heCu = heMoi), (diem = []), (goc3857 = null);
      if (doiLenh) dangChon = CAN_CHON.has(c.congCu) && !c.tap.size;
      lopCu = c.lopSua?.id ?? null;
    }
    sTap.clear();
    if (c.lopSua?.he) { const m = raMap(c.lopSua.he); sTap.addFeatures(doiTuongTap().slice(0, 3000).map((d) => new Feature(hinh(d, m)))); }
    con(c.congCu === "chon" || dangChon ? "" : "crosshair");
    xemTruoc();
    nhac();
  };
  const xemTruoc = () => {
    sVe.clear();
    const c = lay();
    if (goc3857 && conTro) {
      const [a, b] = [goc3857, conTro];
      return them(new Polygon([[a, [b[0], a[1]], b, [a[0], b[1]], a]]), b[0] >= a[0] ? KIEU.trong : KIEU.cham);
    }
    if (!c.he || !cuoi || c.congCu === "chon" || dangChon) return;
    const m = raMap(c.he);
    if (BAM_HINH.has(c.congCu)) {
      const t = timHinh(conTro!);
      if (!t) return;
      them(hinh(t.d, raMap(t.lop.he!)));
      try {
        const v = c.congCu === "song-song" ? [songSong(t.d, c.thamSo.cach, t.p)] : c.congCu === "bo-goc" ? [boGoc(t.d, t.p, c.thamSo.r, c.thamSo.vat)] : t.d.loai === "vung" && (c.congCu === "cat" || c.congCu === "keo-dai") ? xemVung(t) : [];
        for (const d of v) them(hinh(d, raMap(t.lop.he!)), KIEU.tap);
      } catch { /* chưa làm được ở chỗ này: chỉ tô đường đang trỏ */ }
      return;
    }
    if (c.congCu === "chep-tt") return;
    const p = [...diem, cuoi.p], can = CAN[c.congCu] ?? 99;
    try {
      const ph = BIEN_DOI.has(c.congCu) ? phep(c.congCu, p) : null;
      if (BIEN_DOI.has(c.congCu)) {
        let dinh = 0;
        const ds = !ph ? [] : c.congCu === "day" ? day(ph) : c.thamSo.giuRanh && c.lopSua!.doiTuong.length <= 5000 ? [...sauPhep(ph).values()] : doiTuongTap().map((d) => bienHinh(d, ph));
        for (const d of ds) { dinh += vanhCua(d).reduce((s, v) => s + v.length, 0); if (dinh > 8000) break; them(hinh(d, m)); }
        if (diem.length) them(new LineString([m(p[p.length - 1]!), m(diem[0]!)]));
      } else if (c.congCu === "keo-gian") {
        const [a, b] = [p[0]!, p[1]];
        if (b) them(new Polygon([[a, [b[0], a[1]] as ToaDo, b, [a[0], b[1]] as ToaDo, a].map(m)]), KIEU.cham);
        if (p[3]) { for (const d of [...keoGian(c.lopSua?.doiTuong ?? [], a, b!, [p[3][0] - p[2]![0], p[3][1] - p[2]![1]]).values()].slice(0, 500)) them(hinh(d, m)); them(new LineString([m(p[2]!), m(p[3])])); }
      } else for (const d of dung(c.congCu, p.slice(0, can))) them(hinh(d, m));
    } catch { if (p.length > 1) them(new LineString(p.map(m))); }
    if (cuoi.kieu) {
      const st = new Stroke({ color: "#ff4081", width: 2.5 }), hinhBat = { dinh: { points: 4, radius: 8, angle: Math.PI / 4 }, giua: { points: 3, radius: 8 }, giao: { points: 4, radius: 9, radius2: 0, angle: Math.PI / 4 }, "vuong-goc": { points: 4, radius: 9, radius2: 0 }, canh: { points: 4, radius: 7 } }[cuoi.kieu];
      them(new Point(cuoi.c), new Style({ image: new RegularShape({ ...hinhBat, stroke: st }), text: chuNho(TEN_BAT[cuoi.kieu], -16) }));
    }
    const t = diem[diem.length - 1];
    if (t && kc(t, cuoi.p) > 1e-6) {
      const vg = c.congCu === "vung" && p.length > 2 ? `\nS = ${so(dienTichVanh(p), 1)} m²` : "";
      them(new Point(cuoi.c), new Style({ text: chuNho(`${so(kc(t, cuoi.p), 2)} m · ${chuGoc(phuongViCua(t, cuoi.p))}${vg}`, vg ? 30 : 22) }));
    }
  };
  const chuNho = (s: string, dy: number) => new Text({ text: s, offsetX: 14, offsetY: dy, textAlign: "left", font: "600 12px 'Be Vietnam Pro', sans-serif", fill: new Fill({ color: "#fff" }), stroke: new Stroke({ color: "rgba(0,0,0,.85)", width: 3.5 }) });

  /* ---------------------------------------------------------------- chọn */
  /** Đường, ranh gần con trỏ nhất ở lớp sửa được; ưu tiên lớp đang sửa. */
  const timHinh = (c: Xy): { lop: LopDuLieu; d: DoiTuong; p: ToaDo } | null => {
    const ch = lay(), r3 = 10 * res();
    let tot: { lop: LopDuLieu; d: DoiTuong; p: ToaDo; k: number } | null = null;
    for (const l of ch.lopHien()) {
      if (ch.lyDo(l.lop)) continue;
      const vs = vanhQuanh(l, c, r3);
      if (!vs.length) continue;
      const he = l.lop.he!, p = vaoHe(c, he), r = kc(p, vaoHe([c[0] + r3, c[1]], he));
      for (const v of vs) {
        if (v.goc.length < 2) continue;
        const k = ganNhat(v.goc, p, v.kin).d;
        if (k > r) continue;
        const diemUuTien = k + (l.lop.id === ch.lopSua?.id ? 0 : r);
        if (!tot || diemUuTien < tot.k) tot = { lop: l.lop, d: tra(l.lop).get(v.dtId)!, p, k: diemUuTien };
      }
    }
    return tot;
  };
  const bamChon = (e: MapBrowserEvent, congThem: boolean) => {
    const c = lay(), at = e.coordinate as Xy;
    if (goc3857) {
      const l = c.lopHien().find((x) => x.lop.id === c.lopSua?.id), [a, b] = [goc3857, at], k = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], trong = b[0] >= a[0], ids: string[] = [];
      goc3857 = null;
      l?.source.forEachFeatureInExtent(k, (f) => {
        const g = f.getGeometry() as SimpleGeometry, x = g.getExtent();
        if (trong ? x[0]! >= k[0]! && x[1]! >= k[1]! && x[2]! <= k[2]! && x[3]! <= k[3]! : g.intersectsExtent(k)) ids.push(String(f.getId()));
      });
      if (l) c.onTap(l.lop.id, congThem ? [...new Set([...c.tap, ...ids])] : ids);
      return veLai();
    }
    const thay: { lopId: string; id: string }[] = [], ly = new Map(c.lopHien().map((l) => [l.lop.id, l.lop]));
    map.forEachFeatureAtPixel(e.pixel, (f) => { const lopId = f.get("lopId") as string | undefined; if (lopId) thay.push({ lopId, id: String(f.getId()) }); }, { hitTolerance: 5 });
    const x = thay.find((t) => t.lopId === c.lopSua?.id) ?? thay.find((t) => { const l = ly.get(t.lopId); return l && !c.lyDo(l); });
    if (!x) {
      if (thay.length) return c.onBao(c.lyDo(ly.get(thay[0]!.lopId)!)!);
      if (!c.lopSua) return c.onBao("Bấm vào đối tượng của lớp cần sửa trước, hoặc chọn lớp ở ô Lớp đang sửa.");
      (goc3857 = at), (conTro = at);
      return veLai();
    }
    const cungLop = x.lopId === c.lopSua?.id;
    c.onTap(x.lopId, cungLop && congThem ? (c.tap.has(x.id) ? [...c.tap].filter((i) => i !== x.id) : [...c.tap, x.id]) : [x.id]);
  };

  /* ---------------------------------------------------------------- thực hiện lệnh */
  const thu = (f: () => void): string | null => {
    try { f(); return null; } catch (e) { return (e as Error).message; }
  };
  /** Các đoạn của lớp đang hiện trong khung (hệ `he`), dùng làm đường giới hạn khi cắt, kéo dài. */
  const layBien = (he: HeToaDo, khung: number[], bo: string, toiDa = DOAN_TOI_DA): Doan[] => {
    const ra: Doan[] = [];
    for (const l of lay().lopHien()) {
      if (!l.lop.he) continue;
      const f = cung(l.lop.he, he) ? null : hamDoi(l.lop.he, he), m = tra(l.lop);
      for (const ft of l.source.getFeaturesInExtent(khung)) {
        const d = m.get(String(ft.getId()));
        if (!d || d.id === bo || d.thuocTinh.kich_thuoc) continue;
        for (const [a, b] of doanCua(d)) ra.push(f ? [f(a), f(b)] : [a, b]);
        if (ra.length > toiDa) throw new Error("Quá nhiều đường trong khung nhìn. Phóng gần thêm hoặc ẩn bớt lớp.");
      }
    }
    return ra;
  };
  const BIEN_XEM = 4000;
  /** Kết quả cắt, kéo dài vùng để xem trước; quanh đó quá nhiều đường thì thôi. */
  const xemVung = (t: { lop: LopDuLieu; d: DoiTuong; p: ToaDo }): DoiTuong[] => {
    const he = t.lop.he!, cat = lay().congCu === "cat", bien = layBien(he, cat ? hinh(t.d, raMap(he)).getExtent() : map.getView().calculateExtent(map.getSize()), t.d.id, BIEN_XEM);
    return cat ? catVung(t.d, t.p, bien) : [keoDaiVung(t.d, t.p, bien)];
  };
  const bamHinh = (at: Xy) => {
    const c = lay(), t = timHinh(at), ts = c.thamSo, cc = c.congCu;
    if (!t) return c.onBao("Không có đường hoặc ranh vùng của lớp sửa được ở chỗ bấm.");
    // điểm bẻ lấy theo điểm bắt; các lệnh khác lấy chỗ bấm
    const he = t.lop.he!, p = cc === "be" ? (() => { const b = bat(at); return cung(c.he, he) ? b.p : hamDoi(c.he!, he)(b.p); })() : t.p, ten = t.d.nhan ? ` "${t.d.nhan}"` : "";
    const loi = thu(() => {
      const khung = cc === "cat" ? hinh(t.d, raMap(he)).getExtent() : map.getView().calculateExtent(map.getSize());
      const bien = cc === "cat" || cc === "keo-dai" ? layBien(he, khung, t.d.id) : [];
      const kq: { moTa: string; thay?: DoiTuong[]; them?: DoiTuong[] } =
        cc === "song-song" ? { moTa: `Tạo song song${ten} cách ${so(ts.cach, 2)} m`, them: [songSong(t.d, ts.cach, t.p)] }
        : cc === "cat" ? { moTa: `Cắt ${t.d.loai === "vung" ? "vùng" : "đường"}${ten}`, thay: (t.d.loai === "vung" ? catVung : catDuong)(t.d, p, bien) }
        : cc === "keo-dai" ? { moTa: `Kéo dài ${t.d.loai === "vung" ? "vùng" : "đường"}${ten}`, thay: [(t.d.loai === "vung" ? keoDaiVung : keoDai)(t.d, p, bien)] }
        : cc === "be" ? { moTa: `Bẻ đường${ten}`, thay: beDuong(t.d, p) }
        : { moTa: `${ts.vat ? "Vát" : "Bo"} góc${ten} ${so(ts.r, 2)} m`, thay: [boGoc(t.d, t.p, ts.r, ts.vat)] };
      c.onThayDoi({ moTa: kq.moTa, lopId: t.lop.id, thay: new Map(kq.thay ? [[t.d.id, kq.thay]] : []), them: kq.them ?? [] });
    });
    if (loi) c.onBao(loi);
  };
  const apPhep = (ph: PhepBien) => {
    const c = lay(), ds = doiTuongTap();
    if (c.congCu === "day") { const them = day(ph); return c.onThayDoi({ moTa: `Sao chép dãy ${c.thamSo.cot} × ${c.thamSo.hang}: thêm ${them.length} đối tượng`, lopId: c.lopSua!.id, thay: new Map(), them }); }
    const chep = c.congCu === "sao-chep" || (c.congCu !== "di-chuyen" && c.thamSo.giuGoc), sau = sauPhep(ph), ben = sau.size - ds.length, m = chep ? ds.map((d) => ({ ...sau.get(d.id)!, id: taoId() })) : [];
    const ten = { "di-chuyen": "Di chuyển", "sao-chep": "Sao chép", xoay: "Xoay", "ti-le": "Thu phóng", "doi-xung": "Đối xứng" }[c.congCu as "xoay"], them_ = ph.kieu === "xoay" ? ` ${so(ph.goc, 4)}°` : ph.kieu === "ti-le" ? ` ${so(ph.k, 4)} lần` : ph.kieu === "doi" ? ` ${so(Math.hypot(...ph.d), 3)} m` : "";
    c.onThayDoi({ moTa: `${ten} ${ds.length} đối tượng${them_}${ben > 0 ? `, ${ben} thửa bên đổi theo ranh chung` : ""}`, lopId: c.lopSua!.id, thay: new Map(chep ? [] : [...sau].map(([id, d]) => [id, [d]])), them: m });
  };
  const ketThuc = (rong?: number): string | null => {
    const c = lay(), cc = c.congCu, p = diem;
    const loi = thu(() => {
      if (BIEN_DOI.has(cc)) {
        const ph = phep(cc, p);
        if (!ph) throw new Error("Hai điểm trùng nhau.");
        apPhep(ph);
        return;
      }
      if (cc === "keo-gian") {
        if (!c.lopSua) throw new Error("Chọn lớp đang sửa trước.");
        const r = keoGian(c.lopSua.doiTuong, p[0]!, p[1]!, [p[3]![0] - p[2]![0], p[3]![1] - p[2]![1]]);
        return c.onThayDoi({ moTa: `Kéo giãn ${r.size} đối tượng ${so(kc(p[2]!, p[3]!), 3)} m`, lopId: c.lopSua.id, thay: new Map([...r].map(([id, d]) => [id, [d]])), them: [] });
      }
      if (cc === "chu" && !c.thamSo.noiDung.trim()) throw new Error("Nhập nội dung chữ trước khi bấm vị trí.");
      if (cc === "chu" && !(c.thamSo.cao > 0)) throw new Error("Cỡ chữ phải lớn hơn 0.");
      const v = cc === "duong" || cc === "vung" ? boDinhTrung(p, 1e-3, cc === "vung") : p;
      if (cc === "duong" && v.length < 2) throw new Error("Đường cần ít nhất hai điểm khác nhau.");
      if (cc === "vung" && v.length < 3) throw new Error("Vùng cần ít nhất ba góc khác nhau.");
      const ds = dung(cc, v, rong), ghiChu = cc === "chu" || cc === "kich-thuoc";
      c.onThayDoi({ moTa: `${TEN_HINH[cc]}${cc === "duong" ? ` ${so(chieuDai(v), 2)} m` : ""}`, lopId: c.lopSua?.id ?? null, thay: new Map(), them: ds, ghiChu });
    });
    // sao chép: giữ điểm gốc để đặt tiếp bản sau; lỗi thì bỏ điểm cuối để bấm lại
    if (loi) diem = cc === "duong" || cc === "vung" ? diem : diem.slice(0, -1);
    else diem = cc === "sao-chep" ? diem.slice(0, 1) : [];
    veLai();
    return loi;
  };
  const themDiem = (p: ToaDo): string | null => {
    const c = lay();
    diem = [...diem, p];
    if (diem.length >= (CAN[c.congCu] ?? Infinity)) return ketThuc();
    veLai();
    return null;
  };

  /* ---------------------------------------------------------------- sự kiện */
  const bam = (e: MapBrowserEvent) => {
    const c = lay(), at = e.coordinate as Xy;
    conTro = at;
    c.onBao(""); // sang bước mới: bỏ thông báo của bước trước
    if (c.congCu === "chon" || dangChon) return bamChon(e, dangChon || (e.originalEvent as MouseEvent).shiftKey);
    if (!c.he) return c.onBao("Chọn Hệ làm việc VN-2000 của dự án ở thanh phía trên trước khi vẽ, sửa.");
    if (BAM_HINH.has(c.congCu)) return bamHinh(at);
    if (c.congCu === "chep-tt") {
      let x: { lopId: string; id: string } | null = null;
      map.forEachFeatureAtPixel(e.pixel, (f) => { const lopId = f.get("lopId") as string | undefined; if (!lopId || (lopId === c.lopSua?.id && c.tap.has(String(f.getId())))) return; x = { lopId, id: String(f.getId()) }; return true; }, { hitTolerance: 5 });
      const n = x as { lopId: string; id: string } | null;
      return n ? c.onNguon(n.lopId, n.id) : c.onBao("Không có đối tượng nào khác ở chỗ bấm để lấy thuộc tính.");
    }
    cuoi = c.congCu === "keo-gian" && diem.length < 2 ? { p: vaoHe(at, c.he), c: at, kieu: null } : bat(at);
    const loi = themDiem(cuoi.p);
    if (loi) c.onBao(loi);
  };
  const bamDup = (e: MapBrowserEvent) => {
    const cc = lay().congCu, n = diem.length;
    if ((cc === "duong" || cc === "vung") && n > 1) {
      // lần bấm thứ hai của bấm đúp sinh thêm một điểm sát điểm trước
      const m = raMap(lay().he!), [a, b] = [m(diem[n - 1]!), m(diem[n - 2]!)];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= 6 * res()) diem = diem.slice(0, -1);
      const loi = ketThuc();
      if (loi) lay().onBao(loi);
    }
    e.stopPropagation(); // không phóng bản đồ khi bấm đúp
  };
  const re = (e: MapBrowserEvent) => {
    if (e.dragging) return;
    conTro = e.coordinate as Xy;
    const c = lay();
    if (c.he && c.congCu !== "chon" && !dangChon) cuoi = BAM_HINH.has(c.congCu) && c.congCu !== "be" ? { p: vaoHe(conTro, c.he), c: conTro, kieu: null } : c.congCu === "keo-gian" && diem.length < 2 ? { p: vaoHe(conTro, c.he), c: conTro, kieu: null } : bat(conTro);
    xemTruoc();
  };
  const xong = () => {
    const c = lay();
    if (dangChon) { if (c.tap.size) dangChon = false; else return c.onBao("Chưa chọn đối tượng nào."); }
    else if (c.congCu === "duong" || c.congCu === "vung") { if (diem.length) { const loi = ketThuc(); if (loi) c.onBao(loi); } }
    else diem = [];
    veLai();
  };
  const phai = (e: MouseEvent) => (e.preventDefault(), xong());
  map.on("click", bam);
  map.on("dblclick", bamDup);
  map.on("pointermove", re);
  const vp = map.getViewport()!;
  vp.addEventListener("contextmenu", phai);
  veLai();

  return {
    nhap(s) {
      const c = lay(), cc = c.congCu, truoc = diem[diem.length - 1] ?? null;
      if (cc === "chon" || dangChon) return dangChon ? "Đang chọn đối tượng: bấm trên bản đồ, Enter để tiếp tục." : "Chọn một lệnh vẽ hoặc sửa trước khi nhập số.";
      if (!c.he) return "Chưa chọn Hệ làm việc phẳng của dự án.";
      if (BAM_HINH.has(cc) || cc === "chep-tt") return "Lệnh này cần bấm trực tiếp vào đường trên bản đồ.";
      const n = docNhap(s, truoc);
      if ("loi" in n) {
        // góc xoay viết kiểu độ-phút-giây
        const g = cc === "xoay" && diem.length === 1 ? docNhap(`1<${s}`, [0, 0]) : null;
        if (!g || "loi" in g) return n.loi;
        const m = /^\s*[+-]?\d+/.exec(s)!, d = s.trim().startsWith("-") ? -1 : 1, ph = s.trim().replace(/^[+-]/, "").split(/[-°'′"″\s]+/).filter(Boolean).map((x) => Number(x.replace(",", ".")));
        return m ? xoaySo(d * ((ph[0] ?? 0) + (ph[1] ?? 0) / 60 + (ph[2] ?? 0) / 3600)) : n.loi;
      }
      if (n.kieu === "diem") return laHopLy(n.p) ? themDiem(n.p) : "Tọa độ nằm ngoài phạm vi của hệ đang dùng. Thứ tự nhập là X (Bắc) rồi Y (Đông).";
      if (cc === "xoay" && diem.length === 1) return xoaySo(n.v);
      if (cc === "ti-le" && diem.length === 1) { const l = thu(() => apPhep({ kieu: "ti-le", tam: diem[0]!, k: n.v })); if (!l) diem = []; veLai(); return l; }
      if (!truoc) return "Bấm hoặc nhập điểm đầu tiên theo dạng X Y.";
      if (n.v <= 0) return "Chiều dài phải lớn hơn 0.";
      if (cc === "tron") { diem = [...diem, truoc]; return ketThuc(n.v); }
      const huong = cuoi && kc(truoc, cuoi.p) > 1e-6 ? cuoi.p : null;
      if (!huong) return "Đưa con trỏ về hướng cần đi rồi nhập chiều dài.";
      if (cc === "chu-nhat" && diem.length === 2) { diem = [...diem, huong]; return ketThuc(n.v); }
      return themDiem(diemTheoPhuongVi(truoc, n.v, phuongViCua(truoc, huong)));
    },
    xong,
    huy() {
      if (!diem.length && !goc3857) return false;
      (diem = []), (goc3857 = null);
      veLai();
      return true;
    },
    boDiem() {
      if (!diem.length) return false;
      diem = diem.slice(0, -1);
      veLai();
      return true;
    },
    veLai,
    go() {
      map.un("click", bam);
      map.un("dblclick", bamDup);
      map.un("pointermove", re);
      vp.removeEventListener("contextmenu", phai);
      map.removeLayer(lTap);
      map.removeLayer(lVe);
      con("");
    },
  };
  function xoaySo(goc: number): string | null {
    const l = thu(() => apPhep({ kieu: "xoay", tam: diem[0]!, goc }));
    if (!l) diem = [];
    veLai();
    return l;
  }
  /** Điểm nhập tay phải rơi vào vùng lãnh thổ Việt Nam: bắt lỗi gõ ngược X, Y. */
  function laHopLy(p: ToaDo): boolean {
    const [lon, lat] = hamDoi(lay().he!, WGS84)(p);
    return lon! > 100 && lon! < 118 && lat! > 6 && lat! < 25;
  }
}
export const heVe = (lop: LopDuLieu | null, heDuAn: HeToaDo | null): HeToaDo | null => (lop ? (lop.he && !laHeDiaLy(lop.he) ? lop.he : null) : heDuAn && !laHeDiaLy(heDuAn) ? heDuAn : null);
