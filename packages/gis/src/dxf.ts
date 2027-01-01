/**
 * Bộ đọc tệp AutoCAD DXF dạng chữ (ASCII), mọi phiên bản R12–2018 — đưa về cùng cấu trúc với bộ đọc DGN
 * (KetQuaDocDgn) để dựng thửa, ranh, so sánh, ghép tờ như tệp DGN.
 *
 * - Lớp (layer) DXF là tên: tên là số ("10", "Level 10", "LV10" — thường gặp khi xuất từ MicroStation/Famis) giữ đúng số
 *   đó; tên khác được đánh số từ 1000 theo thứ tự tên (A→Z) — tên gốc trả trong `tenLop` để hiển thị ở cấu hình lớp.
 * - Phần tử: LINE, LWPOLYLINE/POLYLINE (có cung — bulge), CIRCLE, ARC, ELLIPSE, SPLINE, HATCH (vành ranh của nền tô), MPOLYGON, REGION (acis.ts),
 *   SOLID/TRACE, 3DFACE (hình chiếu bằng), LEADER, MULTILEADER, MLINE, TEXT, MTEXT, ATTRIB;
 *   INSERT được bung từ định nghĩa khối (BLOCKS) theo điểm chèn, tỷ lệ, góc xoay; DIMENSION lấy từ khối hình vẽ sẵn của nó.
 *   Bỏ qua 3DSOLID, XLINE, RAY, ảnh… (có cảnh báo số lượng). Phần tử vẽ trên mặt lật (hướng Z âm) được đổi về tọa độ bản vẽ.
 * - Chữ: tệp R2007 trở lên lưu UTF-8; bản cũ lưu theo bảng mã của máy vẽ — chữ Việt TCVN3 (.VnTime) giữ nguyên byte
 *   để giải mã như DGN; chữ Unicode (có \U+xxxx hoặc ký tự tiếng Việt dựng sẵn) dùng trực tiếp.
 * - Tọa độ: lấy nguyên giá trị trong tệp (bản đồ địa chính VN-2000 vẽ theo mét); $INSUNITS khác mét thì cảnh báo.
 * Tệp DXF nhị phân và tệp DWG không đọc được (định dạng đóng) — báo cách lưu sang DXF.
 */
import { giaiSat, vanhAcis } from "./acis.js";
import { xapXiCung, LoiDgn, type Diem, type KetQuaDocDgn, type PhanTu, type PhanTuChu, type PhanTuHinh } from "./dgn.js";

export interface KetQuaDocDxf extends KetQuaDocDgn {
  /** Số lớp → tên lớp gốc trong tệp DXF */
  tenLop?: Record<number, string>;
}

/** Nhận dạng tệp DXF chữ: có nhóm "0 / SECTION" ở đầu tệp (bỏ khoảng trắng, chú thích 999). */
export function laDxf(u8: Uint8Array): boolean {
  const dau = new TextDecoder("latin1").decode(u8.subarray(0, Math.min(u8.length, 4096)));
  return /^\s*(999\r?\n[^\n]*\r?\n\s*)?0\s*\r?\n\s*SECTION\s*\r?\n/.test(dau);
}
export const laDxfNhiPhan = (u8: Uint8Array) => new TextDecoder("latin1").decode(u8.subarray(0, 22)) === "AutoCAD Binary DXF\r\n\x1a\0";
/** Tệp DWG bắt đầu bằng mã phiên bản "AC10xx" (AC1012…AC1032). */
export const laDwg = (u8: Uint8Array) => /^AC10\d\d/.test(new TextDecoder("latin1").decode(u8.subarray(0, 6)));

export const HUONG_DAN_DWG =
  "Tệp DWG là định dạng đóng của AutoCAD, phần mềm chưa đọc trực tiếp được. Lưu sang DXF rồi nạp lại: trong AutoCAD (hoặc phần mềm CAD khác) chọn Save As → AutoCAD DXF (*.dxf); hoặc dùng ODA File Converter (miễn phí) đổi DWG → DXF. MicroStation: File → Save As → DXF, hoặc giữ tệp DGN.";

type Nhom = [number, string];

/** Bảng màu AutoCAD (ACI 0–255); sinh theo cách AutoCAD dựng bảng, đã đối chiếu với ezdxf. ACI 7 (trắng/đen) tô đen trên nền sáng. */
export function bangMauAci(): string[] {
  const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.floor(Math.max(0, Math.min(255, v)) + 1e-6).toString(16).padStart(2, "0")).join("")}`;
  const hsv = (h: number, s: number, v: number) => {
    const f = (n: number) => {
      const k = (n + h / 60) % 6;
      return v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)));
    };
    return hex(f(5) * 255, f(3) * 255, f(1) * 255);
  };
  const out: string[] = ["#000000", "#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff", "#202020", "#808080", "#c0c0c0"];
  const V = [255, 255, 165, 165, 127, 127, 76, 76, 38, 38].map((v) => v / 255);
  for (let i = 10; i < 250; i++) {
    const j = (i - 10) % 10;
    out.push(hsv(Math.floor((i - 10) / 10) * 15, j % 2 ? 0.5 : 1, V[j]!));
  }
  for (const g of [51, 80, 105, 130, 190, 255]) out.push(hex(g, g, g));
  return out;
}

/** Ký tự Windows-1252 vùng 0x80–0x9F → byte (để giữ byte TCVN3 khi tệp UTF-8 đã đổi theo bảng 1252). */
const CP1252: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e,
  0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
/** Chữ tiếng Việt Unicode dựng sẵn (ă â đ ê ô ơ ư và các chữ có dấu vùng 1EA0–1EF9). */
const RE_VIET = /[ăâđêôơưĂÂĐÊÔƠƯẠ-ỹ]/;

/** Bỏ mã định dạng MTEXT, đổi \U+xxxx, %%c/%%d/%%p; trả các dòng (\P). */
export function chuMtext(s: string): string[] {
  const t = s
    .replace(/\\U\+([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\[Pp]/g, "\n")
    .replace(/\\[ACcFfHhQqTtWw][^;\\{}]*;/g, "")
    .replace(/\\[LlOoKkNn]/g, "")
    .replace(/\\S([^;]*);/g, (_, x: string) => x.replace(/[#^/]/, "/"))
    .replace(/\\~/g, " ")
    .replace(/\\([\\{}])/g, "$1")
    .replace(/[{}]/g, "")
    .replace(/%%[cC]/g, "Ø").replace(/%%[dD]/g, "°").replace(/%%[pP]/g, "±").replace(/%%%/g, "%");
  return t.split("\n");
}
const chuText = (s: string) => chuMtext(s.replace(/%%[uUoO]/g, ""))[0] ?? "";

/** Byte gốc của chữ (giữ TCVN3) hoặc chữ Unicode. */
function maChu(s: string, utf8: boolean): Pick<PhanTuChu, "byteChu" | "chuUnicode"> {
  if (RE_VIET.test(s) || [...s].some((c) => c.charCodeAt(0) > 0xff && CP1252[c.charCodeAt(0)] === undefined)) return { byteChu: new Uint8Array(), chuUnicode: s };
  const b = new Uint8Array([...s].map((c) => CP1252[c.charCodeAt(0)] ?? c.charCodeAt(0)));
  // Tệp UTF-8 không có byte > 0x7F: chữ thường (không dấu) — dùng trực tiếp
  if (utf8 && b.every((x) => x < 0x80)) return { byteChu: b, chuUnicode: s };
  return { byteChu: b };
}

/** Số lớp từ tên lớp: "10", "Level 10", "LV_10", "L10" → 10. */
const soTuTen = (ten: string): number | null => {
  const m = /^(?:level|lv|l)?[\s_-]*(\d{1,6})$/i.exec(ten.trim());
  return m ? Number(m[1]) : null;
};

interface DinhNghiaKhoi {
  goc: Diem;
  nhom: Nhom[][];
}

/** `vungNgoai`: ranh các MPOLYGON do bộ đọc DWG giao thẳng (mỗi vành là dãy x, y liên tiếp), HATCH mang tên mẫu MAU_MPOLYGON + số thứ tự trỏ tới. */
export function docDxf(duLieu: ArrayBuffer | Uint8Array, vungNgoai: Float64Array[][] = []): KetQuaDocDxf {
  const u8 = duLieu instanceof Uint8Array ? duLieu : new Uint8Array(duLieu);
  if (laDxfNhiPhan(u8)) throw new LoiDgn("Tệp DXF dạng nhị phân chưa đọc được — lưu lại dạng DXF chữ (ASCII) rồi nạp.");
  // Phiên bản: R2007 (AC1021) trở lên lưu UTF-8
  const latin = new TextDecoder("latin1").decode(u8);
  const ver = /\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d{4})/.exec(latin.slice(0, 20000))?.[1] ?? "AC1009";
  const utf8 = ver >= "AC1021";
  const chu = utf8 ? new TextDecoder("utf-8").decode(u8) : latin;
  const dong = chu.split(/\r?\n/);
  const nhom: Nhom[] = [];
  let laRegion = false;
  for (let i = 0; i + 1 < dong.length; i += 2) {
    const ma = Number(dong[i]!.trim());
    if (!Number.isInteger(ma)) throw new LoiDgn(`Tệp DXF hỏng: dòng ${i + 1} không phải mã nhóm.`);
    const v = dong[i + 1]!;
    if (ma === 0) laRegion = v.trim() === "REGION";
    // mô hình ACIS cắt dòng 255 ký tự giữa chừng: dấu cách ở đầu, cuối dòng là một phần dữ liệu
    nhom.push([ma, laRegion && (ma === 1 || ma === 3) ? v : v.replace(/^\s+/, "").replace(/\s+$/, "")]);
  }
  const canhBao: string[] = [];
  const insUnits = /\$INSUNITS\s*\r?\n\s*70\s*\r?\n\s*(\d+)/.exec(latin.slice(0, 40000))?.[1];
  if (insUnits && !["0", "6"].includes(insUnits)) canhBao.push(`Đơn vị bản vẽ ($INSUNITS = ${insUnits}) không phải mét — diện tích tính theo đơn vị trong tệp; kiểm tra với số liệu trích đo.`);

  // Tách phần tử theo nhóm 0, theo SECTION
  let thucThe: Nhom[][] = [];
  const khoi = new Map<string, DinhNghiaKhoi>();
  const mauLop = new Map<string, number>();
  /** R2013 trở lên: mô hình ACIS của REGION nằm ở phần ACDSDATA, nối bằng mã phần tử (nhóm 320 ↔ nhóm 5). */
  const acisTheoMa = new Map<string, string>();
  let i = 0;
  const motPhanTu = (): Nhom[] => {
    const pt: Nhom[] = [nhom[i]!];
    i++;
    while (i < nhom.length && nhom[i]![0] !== 0) pt.push(nhom[i++]!);
    return pt;
  };
  while (i < nhom.length) {
    const [ma, gt] = nhom[i]!;
    if (ma === 0 && gt === "SECTION") {
      const ten = nhom[i + 1]?.[1] ?? "";
      i += 2;
      while (i < nhom.length && !(nhom[i]![0] === 0 && nhom[i]![1] === "ENDSEC")) {
        if (nhom[i]![0] !== 0) { i++; continue; }
        const pt = motPhanTu();
        if (ten === "ENTITIES") thucThe.push(pt);
        else if (ten === "ACDSDATA" && pt[0]![1] === "ACDSRECORD") {
          const ma = pt.find((x) => x[0] === 320)?.[1], hex = noiHex(pt);
          if (ma && hex) acisTheoMa.set(ma.toUpperCase(), hex);
        }
        else if (ten === "TABLES" && pt[0]![1] === "LAYER") {
          const t = pt.find((x) => x[0] === 2)?.[1];
          const m = Number(pt.find((x) => x[0] === 62)?.[1] ?? 7);
          if (t) mauLop.set(t, Math.abs(m));
        } else if (ten === "BLOCKS" && pt[0]![1] === "BLOCK") {
          const t = pt.find((x) => x[0] === 2)?.[1] ?? "";
          const goc = { x: so(pt, 10), y: so(pt, 20) };
          const ds: Nhom[][] = [];
          while (i < nhom.length && !(nhom[i]![0] === 0 && (nhom[i]![1] === "ENDBLK" || nhom[i]![1] === "ENDSEC"))) {
            if (nhom[i]![0] !== 0) { i++; continue; }
            ds.push(motPhanTu());
          }
          if (nhom[i]?.[1] === "ENDBLK") motPhanTu();
          khoi.set(t, { goc, nhom: ds });
        }
      }
      i++;
    } else i++;
  }
  // Trang in (Layout, nhóm 67 = 1): khung tên, chú giải theo mm giấy, tọa độ gần gốc 0,0 — không phải nội dung bản đồ. Vẫn giữ phần tử ở trang in mang tọa độ cỡ bản đồ (có người vẽ thẳng ở đó), và giữ hết khi bản vẽ không có gì ở mô hình.
  let trongGiay = false, soGiay = 0;
  const moHinh = thucThe.filter((pt) => {
    if (!["VERTEX", "SEQEND", "ATTRIB"].includes(pt[0]![1])) {
      trongGiay = gt(pt, 67)?.trim() === "1" && !(Math.abs(Number(gt(pt, 10))) > 1e5 && Math.abs(Number(gt(pt, 20))) > 1e5) && !gt(pt, 2)?.startsWith(MAU_MPOLYGON);
      if (trongGiay && pt[0]![1] !== "VIEWPORT") soGiay++;
    }
    return !trongGiay;
  });
  if (moHinh.length && soGiay) canhBao.push(`${soGiay} phần tử ở trang in (Layout: khung tên, chú giải) không đưa lên bản đồ vì vẽ theo tọa độ trang giấy.`);
  if (moHinh.length) thucThe = moHinh;
  if (!thucThe.length && !khoi.size) throw new LoiDgn("Tệp DXF không có phần ENTITIES — không có phần tử để đọc.");

  // Đánh số lớp
  const tenDung = new Set<string>();
  const ghiLop = (ds: Nhom[][]) => ds.forEach((pt) => tenDung.add(pt.find((x) => x[0] === 8)?.[1] ?? "0"));
  ghiLop(thucThe);
  for (const k of khoi.values()) ghiLop(k.nhom);
  const soLop = new Map<string, number>();
  const daSo = new Set<number>();
  for (const t of tenDung) {
    const n = soTuTen(t);
    if (n !== null && !daSo.has(n)) {
      soLop.set(t, n);
      daSo.add(n);
    }
  }
  let tiep = 1000;
  for (const t of [...tenDung].filter((x) => !soLop.has(x)).sort((a, b) => a.localeCompare(b))) {
    while (daSo.has(tiep)) tiep++;
    soLop.set(t, tiep);
    daSo.add(tiep++);
  }
  const tenLop: Record<number, string> = {};
  for (const [t, n] of soLop) tenLop[n] = t;

  const phanTu: PhanTu[] = [];
  const boQua = new Map<string, number>();
  let nut = 0;
  let nguonDxf: PhanTu["tuDxf"];
  type BienDoi = (d: Diem) => Diem;
  const dongNhat: BienDoi = (d) => d;

  const doc = (pt: Nhom[], bien0: BienDoi, xoayThem: number, tyLe: number, lopCha: string | null, mauCha: number | null, sau: Nhom[][], vt: { i: number }) => {
    const loai = pt[0]![1];
    // Mặt vẽ lật (vector pháp tuyến 0,0,-1): tọa độ trong tệp theo trục X ngược
    const lat = HE_DOI_TUONG.has(loai) && Number([...pt].reverse().find((x) => x[0] === 230)?.[1] ?? 1) < -0.999999;
    const bien: BienDoi = lat ? (d) => bien0({ x: -d.x, y: d.y }) : bien0;
    let lopTen = pt.find((x) => x[0] === 8)?.[1] ?? "0";
    if (lopTen === "0" && lopCha) lopTen = lopCha; // phần tử khối trên lớp 0 lấy lớp của INSERT
    const mau0 = Number(pt.find((x) => x[0] === 62)?.[1] ?? 256);
    const mau = mau0 === 256 ? mauLop.get(lopTen) ?? 7 : mau0 === 0 ? mauCha ?? 7 : Math.abs(mau0);
    const co = { stt: phanTu.length, kieu: 0, lop: soLop.get(lopTen) ?? 0, mau, netDay: 0, kieuNet: 0, laThanhPhan: false, ...(nguonDxf ? { tuDxf: nguonDxf } : {}) };
    const hinh = (l: PhanTuHinh["loai"], diem: Diem[]) => diem.length >= 2 && phanTu.push({ ...co, loai: l, diem: diem.map(bien) });
    const chuPt = (s: string, goc: Diem, cao: number, xoay: number, n?: number) => {
      if (!s.trim()) return;
      phanTu.push({ ...co, loai: "CHU", goc: bien(goc), ...maChu(s, utf8), chieuCao: cao * tyLe, gocXoay: (lat && loai !== "MTEXT" ? 180 - xoay : xoay) + xoayThem, font: 0, ...(n !== undefined ? { nut: n } : {}) });
    };
    switch (loai) {
      case "LINE":
        hinh("DUONG", [{ x: so(pt, 10), y: so(pt, 20) }, { x: so(pt, 11), y: so(pt, 21) }]);
        break;
      case "LWPOLYLINE": {
        const kin = (Number(gt(pt, 70) ?? 0) & 1) === 1;
        const dinh: { d: Diem; bulge: number }[] = [];
        for (const [m, v] of pt) {
          if (m === 10) dinh.push({ d: { x: Number(v), y: 0 }, bulge: 0 });
          else if (m === 20 && dinh.length) dinh[dinh.length - 1]!.d.y = Number(v);
          else if (m === 42 && dinh.length) dinh[dinh.length - 1]!.bulge = Number(v);
        }
        const d = moRongBulge(dinh, kin);
        hinh(kin ? "VUNG" : "DUONG_GAP", d);
        break;
      }
      case "POLYLINE": {
        const co70 = Number(gt(pt, 70) ?? 0);
        const dinh: { d: Diem; bulge: number }[] = [];
        while (vt.i < sau.length && sau[vt.i]![0]![1] === "VERTEX") {
          const v = sau[vt.i++]!;
          if (!(Number(gt(v, 70) ?? 0) & 16)) dinh.push({ d: { x: so(v, 10), y: so(v, 20) }, bulge: so(v, 42) });
        }
        if (sau[vt.i]?.[0]?.[1] === "SEQEND") vt.i++;
        if (co70 & (16 | 64)) {
          boQua.set("POLYLINE lưới 3D", (boQua.get("POLYLINE lưới 3D") ?? 0) + 1);
          break;
        }
        const kin = (co70 & 1) === 1;
        hinh(kin ? "VUNG" : "DUONG_GAP", moRongBulge(dinh, kin));
        break;
      }
      case "CIRCLE": {
        const r = so(pt, 40);
        if (r > 0) hinh("ELIP", xapXiCung({ x: so(pt, 10), y: so(pt, 20) }, r, r, 0, 0, 360));
        break;
      }
      case "ARC": {
        const r = so(pt, 40), a = so(pt, 50), b = so(pt, 51);
        if (r > 0) hinh("CUNG", xapXiCung({ x: so(pt, 10), y: so(pt, 20) }, r, r, 0, a, ((b - a) % 360 + 360) % 360 || 360));
        break;
      }
      case "ELLIPSE": {
        const mx = so(pt, 11), my = so(pt, 21), a = Math.hypot(mx, my), tl = so(pt, 40) || 1;
        const t0 = (so(pt, 41) * 180) / Math.PI, t1 = (Number(gt(pt, 42) ?? Math.PI * 2) * 180) / Math.PI;
        const quet = ((t1 - t0) % 360 + 360) % 360 || 360;
        if (a > 0) hinh(quet >= 359.99 ? "ELIP" : "CUNG", xapXiCung({ x: so(pt, 10), y: so(pt, 20) }, a, a * tl, (Math.atan2(my, mx) * 180) / Math.PI, t0, quet));
        break;
      }
      case "TEXT":
      case "ATTRIB": {
        const canh = Number(gt(pt, 72) ?? 0) !== 0 || Number(gt(pt, loai === "TEXT" ? 73 : 74) ?? 0) !== 0;
        const goc = canh && gt(pt, 11) !== undefined ? { x: so(pt, 11), y: so(pt, 21) } : { x: so(pt, 10), y: so(pt, 20) };
        if (!(Number(gt(pt, 70) ?? 0) & 1)) chuPt(chuText(gt(pt, 1) ?? ""), goc, so(pt, 40), so(pt, 50));
        break;
      }
      case "MTEXT": {
        const s = pt.filter((x) => x[0] === 3).map((x) => x[1]).join("") + (gt(pt, 1) ?? "");
        const dx = gt(pt, 11), xoay = dx !== undefined ? (Math.atan2(so(pt, 21), so(pt, 11)) * 180) / Math.PI : so(pt, 50);
        const cac = chuMtext(s).map((x) => x.trim()).filter(Boolean);
        const n = cac.length > 1 ? 1_000_000 + nut++ : undefined;
        const cao = so(pt, 40);
        cac.forEach((c, k) => chuPt(c, { x: so(pt, 10), y: so(pt, 20) - k * cao * 1.5 }, cao, xoay, n));
        break;
      }
      case "INSERT": {
        const k = khoi.get(gt(pt, 2) ?? "");
        const sx = Number(gt(pt, 41) ?? 1), sy = Number(gt(pt, 42) ?? 1), goc = (so(pt, 50) * Math.PI) / 180;
        const p0 = { x: so(pt, 10), y: so(pt, 20) };
        if (k) {
          const c = Math.cos(goc), s = Math.sin(goc);
          const bienK: BienDoi = (d) => {
            const x = (d.x - k.goc.x) * sx, y = (d.y - k.goc.y) * sy;
            return bien({ x: p0.x + x * c - y * s, y: p0.y + x * s + y * c });
          };
          const vk = { i: 0 };
          while (vk.i < k.nhom.length) {
            const con = k.nhom[vk.i++]!;
            if (con[0]![1] === "ATTDEF") continue; // giá trị thật ở ATTRIB của INSERT
            doc(con, bienK, xoayThem + (goc * 180) / Math.PI, tyLe * Math.abs(sy), lopTen, mau, k.nhom, vk);
          }
        }
        // ATTRIB theo sau INSERT (cờ 66): tọa độ đã là tọa độ bản vẽ
        if (Number(gt(pt, 66) ?? 0) === 1) {
          while (vt.i < sau.length && sau[vt.i]![0]![1] === "ATTRIB") doc(sau[vt.i++]!, bien, xoayThem, tyLe, lopCha, mauCha, sau, vt);
          if (sau[vt.i]?.[0]?.[1] === "SEQEND") vt.i++;
        }
        break;
      }
      case "SPLINE": {
        const kin = (Number(gt(pt, 70) ?? 0) & 1) === 1;
        const lay = (mx: number) => capDiem(pt, mx);
        const dk = lay(10), qua = lay(11);
        const d = dk.length >= 2 ? diemNurbs(so(pt, 71) || 3, pt.filter((x) => x[0] === 40).map((x) => Number(x[1])), dk, pt.filter((x) => x[0] === 41).map((x) => Number(x[1]))) : quaDiem(qua);
        if (!d || d.length < 2) {
          boQua.set("SPLINE hỏng", (boQua.get("SPLINE hỏng") ?? 0) + 1);
          break;
        }
        if (dk.length < 2) soQuaDiem++;
        const [a, b] = [d[0]!, d[d.length - 1]!];
        const kinThat = kin && Math.hypot(a.x - b.x, a.y - b.y) <= 1e-6 * Math.max(1, Math.hypot(d[Math.floor(d.length / 2)]!.x - a.x, d[Math.floor(d.length / 2)]!.y - a.y));
        hinh(kinThat ? "VUNG" : "DUONG_GAP", d);
        break;
      }
      case "MPOLYGON":
      case "HATCH": {
        // MPOLYGON trong DWG được dwg.ts chuyển thành HATCH mang tên mẫu riêng, ranh giao thẳng qua vungNgoai
        const mau2 = gt(pt, 2) ?? "", ngoai = mau2.startsWith(MAU_MPOLYGON) ? vungNgoai[Number(mau2.slice(MAU_MPOLYGON.length))] : undefined;
        const laVung = loai === "MPOLYGON" || !!ngoai, ten = laVung ? "MPOLYGON" : "HATCH";
        const vanh = ngoai ? ngoai.filter((v) => v.length >= 6).map((v) => Array.from({ length: v.length >> 1 }, (_, k): Diem => ({ x: v[2 * k]!, y: v[2 * k + 1]! }))) : vanhHatch(pt);
        if (!vanh.length) {
          boQua.set(`${ten} không có ranh`, (boQua.get(`${ten} không có ranh`) ?? 0) + 1);
          break;
        }
        if (laVung) {
          const [v0, ...them] = vanh.map((v) => v.map(bien));
          phanTu.push({ ...co, loai: "VUNG", diem: v0!, ...(them.length ? { vanhThem: them } : {}) });
          break;
        }
        soHatch++;
        const [v0, ...them] = vanh.map((v) => v.map(bien));
        phanTu.push({ ...co, loai: "VUNG", diem: v0!, ...(them.length ? { vanhThem: them } : {}), tuDxf: "HATCH" });
        break;
      }
      case "DIMENSION": {
        // Khối ẩn danh *D… chứa sẵn nét gióng, nét kích thước, chữ số đã ở tọa độ bản vẽ
        const k = khoi.get(gt(pt, 2) ?? "");
        if (!k?.nhom.length) {
          boQua.set("DIMENSION không có hình vẽ sẵn", (boQua.get("DIMENSION không có hình vẽ sẵn") ?? 0) + 1);
          break;
        }
        soKichThuoc++;
        const truoc = nguonDxf;
        nguonDxf = "DIMENSION";
        const vk = { i: 0 };
        while (vk.i < k.nhom.length) {
          const con = k.nhom[vk.i++]!;
          if (con[0]![1] === "SOLID" || con[0]![1] === "INSERT" || con[0]![1] === "POINT") continue; // mũi tên, điểm phụ
          doc(con, bien0, xoayThem, tyLe, lopTen, mau, k.nhom, vk);
        }
        nguonDxf = truoc;
        break;
      }
      case "REGION": {
        const sat = pt.filter((x) => x[0] === 1 || x[0] === 3).reduce((s, [m, v]) => s + (m === 1 && s ? "\n" : "") + v, "");
        const hex = noiHex(pt) || acisTheoMa.get((gt(pt, 5) ?? "").toUpperCase());
        const vanh = sat ? vanhAcis(giaiSat(sat)) : hex ? vanhAcis(tuHex(hex)) : null;
        if (!vanh) {
          boQua.set("REGION không dựng được ranh", (boQua.get("REGION không dựng được ranh") ?? 0) + 1);
          break;
        }
        const [v0, ...them] = vanh.map((v) => v.map(bien));
        phanTu.push({ ...co, loai: "VUNG", diem: v0!, ...(them.length ? { vanhThem: them } : {}) });
        break;
      }
      case "TRACE":
      case "SOLID":
      case "3DFACE": {
        const [a, b, c, d] = [0, 1, 2, 3].map((k) => ({ x: so(pt, 10 + k), y: so(pt, 20 + k) })) as [Diem, Diem, Diem, Diem];
        // SOLID, TRACE ghi góc 3, 4 theo đường chéo; 3DFACE ghi theo vòng. Thiếu góc 4 = tam giác.
        const du4 = gt(pt, 13) !== undefined, v = loai === "3DFACE" ? [a, b, c, ...(du4 ? [d] : [])] : [a, b, ...(du4 ? [d] : []), c];
        const r = v.filter((p, k) => { const q = v[(k + v.length - 1) % v.length]!; return p.x !== q.x || p.y !== q.y; });
        const s = r.reduce((t, p, k) => { const q = r[(k + 1) % r.length]!; return t + (p.x - r[0]!.x) * (q.y - r[0]!.y) - (q.x - r[0]!.x) * (p.y - r[0]!.y); }, 0);
        if (r.length < 3 || Math.abs(s) < 1e-12) boQua.set(`${loai} không có diện tích trên mặt bằng`, (boQua.get(`${loai} không có diện tích trên mặt bằng`) ?? 0) + 1);
        else {
          if (loai === "3DFACE") soMat++;
          else soTo++;
          phanTu.push({ ...co, loai: "VUNG", diem: r.map(bien), tuDxf: loai === "3DFACE" ? "3DFACE" : "SOLID" });
        }
        break;
      }
      case "LEADER": {
        const d = capDiem(pt, 10);
        if (d.length < 2) break;
        soDan++;
        phanTu.push({ ...co, loai: "DUONG_GAP", diem: (gt(pt, 72) === "1" ? quaDiem(d) : d).map(bien), tuDxf: "LEADER" });
        break;
      }
      case "MULTILEADER":
      case "MLEADER": {
        const { duong, chu: noiDung, goc, cao, xoay } = docMultiLeader(pt);
        if (!duong.length && !noiDung) {
          boQua.set(loai, (boQua.get(loai) ?? 0) + 1);
          break;
        }
        soDan++;
        for (const d of duong) phanTu.push({ ...co, loai: "DUONG_GAP", diem: d.map(bien), tuDxf: "LEADER" });
        const truoc = nguonDxf;
        nguonDxf = "LEADER";
        co.tuDxf = "LEADER";
        chuMtext(noiDung).map((x) => x.trim()).filter(Boolean).forEach((c, k) => chuPt(c, { x: goc.x, y: goc.y - k * cao * 1.5 }, cao, xoay));
        nguonDxf = truoc;
        break;
      }
      case "MLINE": {
        const { net, kin } = docMline(pt);
        if (!net.length) boQua.set("MLINE hỏng", (boQua.get("MLINE hỏng") ?? 0) + 1);
        for (const d of net) hinh(kin ? "VUNG" : "DUONG_GAP", kin ? [...d, { ...d[0]! }] : d);
        break;
      }
      case "VERTEX":
      case "SEQEND":
        break;
      case "POINT": {
        // Điểm = đoạn dài 0 (cùng quy ước với DGN); bộ gọi nhận ra và dựng đối tượng điểm. Lớp DEFPOINTS là điểm phụ của ghi kích thước, không in.
        const d = { x: so(pt, 10), y: so(pt, 20) };
        if (lopTen.toUpperCase() !== "DEFPOINTS") hinh("DUONG", [d, d]);
        break;
      }
      default:
        boQua.set(loai, (boQua.get(loai) ?? 0) + 1);
    }
  };
  let soHatch = 0, soKichThuoc = 0, soQuaDiem = 0, soTo = 0, soMat = 0, soDan = 0;
  const vt = { i: 0 };
  while (vt.i < thucThe.length) doc(thucThe[vt.i++]!, dongNhat, 0, 1, null, null, thucThe, vt);
  if (soHatch) canhBao.push(`${soHatch} nền tô (HATCH) đọc thành vùng, để ở lớp riêng "… (nền tô)" — thường trùng với đường ranh đã vẽ, đừng cộng diện tích hai lần.`);
  if (soKichThuoc) canhBao.push(`${soKichThuoc} ghi kích thước (DIMENSION) đọc thành nét và chữ, để ở lớp riêng "… (kích thước)".`);
  if (soTo) canhBao.push(`${soTo} mảng tô đặc (SOLID, TRACE) đọc thành vùng, để ở lớp riêng "… (tô đặc)" — thường là mũi tên, ký hiệu, nền tô.`);
  if (soMat) canhBao.push(`${soMat} mặt 3DFACE đọc theo hình chiếu bằng, để ở lớp riêng "… (mặt 3D)" — diện tích là diện tích chiếu, không phải diện tích mặt nghiêng.`);
  if (soDan) canhBao.push(`${soDan} đường dẫn ghi chú (LEADER, MULTILEADER) đọc thành nét và chữ, để ở lớp riêng "… (đường dẫn)".`);
  if (soQuaDiem) canhBao.push(`${soQuaDiem} đường cong SPLINE chỉ có điểm đi qua: dựng lại xấp xỉ, đoạn giữa các điểm có thể lệch so với bản vẽ gốc.`);
  if (boQua.size) canhBao.push(`Bỏ qua phần tử chưa hỗ trợ: ${[...boQua].map(([k, n]) => `${k} (${n})`).join(", ")}.`);
  if (!phanTu.length) canhBao.push("Không đọc được phần tử hình học, chữ nào trong tệp DXF.");
  return {
    tcb: { soChieu: 2, suTrenMu: 1, uorTrenSu: 1, donViChinh: "m", donViPhu: "", gocX: 0, gocY: 0, heSo: 1 },
    phanTu,
    bangMau: bangMauAci(),
    canhBao,
    tenLop,
  };
}

/** Đầu tên mẫu tô dwg.ts gắn cho MPOLYGON đọc từ DWG (thư viện ghi DXF không có loại phần tử này); theo sau là thứ tự trong `vungNgoai`. */
export const MAU_MPOLYGON = "*GIS-MPOLYGON*";
const noiHex = (pt: Nhom[]) => pt.filter((x) => x[0] === 310).map((x) => x[1]).join("");
const tuHex = (h: string) => Uint8Array.from({ length: h.length >> 1 }, (_, k) => parseInt(h.substr(k * 2, 2), 16));

/** MULTILEADER: các đường dẫn (kèm đoạn tới điểm bắt chữ) và nội dung chữ trong khối CONTEXT_DATA. */
function docMultiLeader(pt: Nhom[]) {
  const duong: Diem[][] = [];
  let chu = "", goc: Diem = { x: 0, y: 0 }, cao = 0, xoay = 0;
  const khoi: string[] = [];
  let bat: Diem | null = null, huong: Diem = { x: 0, y: 0 }, daiMoc = 0, dan: Diem[][] = [], net: Diem[] = [];
  let truc: Diem | null = null;
  for (const [m, v] of pt) {
    if (m >= 300 && m <= 309 && v.endsWith("{")) {
      khoi.push(v);
      if (v.startsWith("LEADER_LINE")) net = [];
      else if (v.startsWith("LEADER")) (bat = null), (dan = []), (huong = { x: 0, y: 0 }), (daiMoc = 0);
      continue;
    }
    if (m >= 300 && m <= 309 && v === "}") {
      const k = khoi.pop() ?? "";
      if (k.startsWith("LEADER_LINE")) dan.push(net);
      else if (k.startsWith("LEADER")) for (const d of dan) { const r = bat ? [...d, bat, ...(daiMoc > 0 && (huong.x || huong.y) ? [{ x: bat.x + huong.x * daiMoc, y: bat.y + huong.y * daiMoc }] : [])] : d; if (r.length > 1) duong.push(r); }
      truc = null;
      continue;
    }
    const o = khoi[khoi.length - 1] ?? "", n = Number(v);
    if (m === 10 && o.startsWith("LEADER_LINE")) net.push((truc = { x: n, y: 0 }));
    else if (m === 10 && o.startsWith("LEADER")) truc = bat = { x: n, y: 0 };
    else if (m === 20 && o.startsWith("LEADER") && truc) truc.y = n;
    else if (m === 11 && o.startsWith("LEADER{")) huong = { x: n, y: 0 };
    else if (m === 21 && o.startsWith("LEADER{")) huong.y = n;
    else if (m === 40 && o.startsWith("LEADER{")) daiMoc = n; // đoạn ngang nối tới chữ
    else if (o.startsWith("CONTEXT")) {
      if (m === 304) chu = v;
      else if (m === 12) goc = { x: n, y: goc.y };
      else if (m === 22) goc = { x: goc.x, y: n };
      else if (m === 41) cao = n;
      else if (m === 42) xoay = (n * 180) / Math.PI;
    }
  }
  return { duong, chu, goc, cao, xoay };
}

/** MLINE: mỗi nét song song là một đường, cách trục theo tham số đầu của nét trên hướng xiên (mitre) tại từng đỉnh. */
function docMline(pt: Nhom[]): { net: Diem[][]; kin: boolean } {
  const soNet = so(pt, 73), kin = (so(pt, 71) & 2) !== 0, net: Diem[][] = Array.from({ length: Math.max(0, Math.min(16, soNet)) }, () => []);
  let p: Diem | null = null, x: Diem = { x: 0, y: 0 }, k = 0, cho = false;
  for (const [m, v] of pt) {
    const n = Number(v);
    if (m === 11) (p = { x: n, y: 0 }), (k = 0);
    else if (m === 21 && p) p.y = n;
    else if (m === 13) x = { x: n, y: 0 };
    else if (m === 23) x.y = n;
    else if (m === 74) cho = n > 0;
    else if (m === 41 && cho && p) (net[k]?.push({ x: p.x + x.x * n, y: p.y + x.y * n })), (cho = false);
    else if (m === 75) k++;
  }
  const dai = net[0]?.length ?? 0;
  return { net: dai >= 2 && net.every((d) => d.length === dai && d.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y))) ? net : [], kin };
}

function gt(pt: Nhom[], ma: number): string | undefined {
  return pt.find((x) => x[0] === ma)?.[1];
}
function so(pt: Nhom[], ma: number): number {
  const v = Number(gt(pt, ma) ?? 0);
  return Number.isFinite(v) ? v : 0;
}

/** Phần tử lưu tọa độ theo mặt vẽ riêng (OCS); LINE, POINT, ELLIPSE, SPLINE, MTEXT lưu thẳng tọa độ bản vẽ. */
const HE_DOI_TUONG = new Set(["LWPOLYLINE", "POLYLINE", "CIRCLE", "ARC", "TEXT", "ATTRIB", "INSERT", "HATCH", "MPOLYGON", "SOLID", "TRACE"]);

/** Các cặp x (mã mx) – y (mã mx + 10) liên tiếp. */
function capDiem(pt: Nhom[], mx: number): Diem[] {
  const ra: Diem[] = [];
  for (const [m, v] of pt) {
    if (m === mx) ra.push({ x: Number(v), y: 0 });
    else if (m === mx + 10 && ra.length) ra[ra.length - 1]!.y = Number(v);
  }
  return ra;
}

/** Đường cong NURBS → dãy điểm (de Boor, ít nhất 24 đoạn mỗi khoảng nút, 200 đoạn cả đường; bậc 1: đúng các đỉnh). Dữ liệu sai cỡ → null. */
function diemNurbs(bac: number, nut: number[], dk: Diem[], trong: number[]): Diem[] | null {
  const n = dk.length;
  if (bac < 1 || n <= bac || nut.length !== n + bac + 1 || nut.some((v, i) => !Number.isFinite(v) || (i > 0 && v < nut[i - 1]!))) return null;
  const w = trong.length === n && trong.every((x) => x > 0) ? trong : null;
  // tính tương đối theo điểm đầu để không mất số lẻ ở tọa độ hàng triệu mét
  const g = dk[0]!;
  const tai = (u: number, k: number): Diem => {
    const d = Array.from({ length: bac + 1 }, (_, j) => {
      const i = j + k - bac, ww = w?.[i] ?? 1;
      return [(dk[i]!.x - g.x) * ww, (dk[i]!.y - g.y) * ww, ww] as [number, number, number];
    });
    for (let r = 1; r <= bac; r++)
      for (let j = bac; j >= r; j--) {
        const i = j + k - bac, mau = nut[i + bac - r + 1]! - nut[i]!, a = mau ? (u - nut[i]!) / mau : 0;
        for (let c = 0; c < 3; c++) d[j]![c] = (1 - a) * d[j - 1]![c]! + a * d[j]![c]!;
      }
    const [x, y, z] = d[bac]!;
    return { x: g.x + x / z, y: g.y + y / z };
  };
  const ra: Diem[] = [], khoang = nut.slice(bac, n).filter((a, i) => nut[bac + i + 1]! > a).length;
  const buoc = bac === 1 ? 1 : Math.min(200, Math.max(24, Math.ceil(200 / Math.max(1, khoang))));
  for (let k = bac; k < n; k++) {
    const [a, b] = [nut[k]!, nut[k + 1]!];
    if (b <= a) continue;
    for (let i = ra.length ? 1 : 0; i <= buoc; i++) ra.push(tai(a + ((b - a) * i) / buoc, k));
  }
  return ra;
}

/** SPLINE chỉ có điểm đi qua: đường bậc ba tự nhiên qua các điểm, tham số theo độ dài dây. */
function quaDiem(p: Diem[]): Diem[] {
  const d = p.filter((x, i) => !i || x.x !== p[i - 1]!.x || x.y !== p[i - 1]!.y), n = d.length;
  if (n < 3) return d;
  const t = [0];
  for (let i = 1; i < n; i++) t.push(t[i - 1]! + Math.hypot(d[i]!.x - d[i - 1]!.x, d[i]!.y - d[i - 1]!.y));
  const h = t.slice(1).map((x, i) => x - t[i]!);
  const hai = (f: number[]): number[] => {
    // hệ ba đường chéo cho đạo hàm bậc hai, hai đầu bằng 0
    const c = new Array<number>(n).fill(0), e = new Array<number>(n).fill(0), m = new Array<number>(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const b = 2 * (h[i - 1]! + h[i]!) - h[i - 1]! * c[i - 1]!;
      c[i] = h[i]! / b;
      e[i] = (6 * ((f[i + 1]! - f[i]!) / h[i]! - (f[i]! - f[i - 1]!) / h[i - 1]!) - h[i - 1]! * e[i - 1]!) / b;
    }
    for (let i = n - 2; i > 0; i--) m[i] = e[i]! - c[i]! * m[i + 1]!;
    return m;
  };
  const x = d.map((q) => q.x), y = d.map((q) => q.y), mx = hai(x), my = hai(y), ra: Diem[] = [d[0]!];
  for (let i = 0; i < n - 1; i++)
    for (let k = 1; k <= 24; k++) {
      if (k === 24) { ra.push(d[i + 1]!); break; }
      const b = k / 24, a = 1 - b, s = (h[i]! * h[i]!) / 6;
      const v = (f: number[], m: number[]) => a * f[i]! + b * f[i + 1]! + ((a * a * a - a) * m[i]! + (b * b * b - b) * m[i + 1]!) * s;
      ra.push({ x: v(x, mx), y: v(y, my) });
    }
  return ra;
}

/** Các vành ranh của HATCH: vành polyline (có cung) hoặc chuỗi cạnh (đoạn, cung tròn, cung elip, spline). */
function vanhHatch(pt: Nhom[]): Diem[][] {
  let i = pt.findIndex((x) => x[0] === 91);
  if (i < 0) return [];
  const soVanh = Number(pt[i++]![1]);
  const ra: Diem[][] = [];
  /** đọc nhóm kế tiếp nếu đúng mã; không đúng thì giữ nguyên vị trí */
  const nhan = (ma: number, md = 0): number => (pt[i]?.[0] === ma ? Number(pt[i++]![1]) : md);
  const diem = (mx: number): Diem => ({ x: nhan(mx), y: nhan(mx + 10) });
  for (let v = 0; v < soVanh && i < pt.length; v++) {
    if (pt[i]![0] !== 92) break;
    const co = nhan(92);
    let vanh: Diem[] = [];
    if (co & 2) {
      while (pt[i]?.[0] === 72 || pt[i]?.[0] === 73) i++; // HATCH ghi 72 rồi 73, MPOLYGON ghi ngược lại
      const n = nhan(93), dinh: { d: Diem; bulge: number }[] = [];
      for (let k = 0; k < n && pt[i]?.[0] === 10; k++) {
        const d = diem(10);
        dinh.push({ d, bulge: nhan(42) });
      }
      vanh = moRongBulge(dinh, true);
    } else {
      const n = nhan(93);
      for (let k = 0; k < n && pt[i]?.[0] === 72; k++) {
        let c: Diem[] = [];
        const kieu = nhan(72);
        if (kieu === 1) c = [diem(10), diem(11)];
        else if (kieu === 2 || kieu === 3) {
          const tam = diem(10), truc = kieu === 3 ? diem(11) : null, r = nhan(40), a0 = nhan(50), a1 = nhan(51), nguoc = nhan(73, 1) === 1;
          let quet = a1 - a0;
          if (Math.abs(quet) > 360) quet %= 360;
          if (quet <= 0) quet += 360;
          // cạnh cùng chiều kim đồng hồ lưu góc đổi dấu
          const dau = nguoc ? 1 : -1;
          if (truc) {
            const a = Math.hypot(truc.x, truc.y);
            // góc lưu là góc nhìn từ tâm; đổi sang tham số của elip
            const ts = (g: number) => {
              const q = (g * Math.PI) / 180, t = Math.atan2(Math.sin(q) / r, Math.cos(q));
              return ((t + Math.round((q - t) / (2 * Math.PI)) * 2 * Math.PI) * 180) / Math.PI;
            };
            const t0 = ts(a0), t1 = quet >= 360 - 1e-9 ? t0 + 360 : ts(a0 + quet);
            if (a > 0 && r > 0) c = xapXiCung(tam, a, a * r, (Math.atan2(truc.y, truc.x) * 180) / Math.PI, dau * t0, dau * (t1 - t0));
          } else if (r > 0) c = xapXiCung(tam, r, r, 0, dau * a0, dau * quet);
        } else if (kieu === 4) {
          const bac = nhan(94), huuTy = nhan(73);
          nhan(74);
          const soNut = nhan(95), soDk = nhan(96), nut: number[] = [], dk: Diem[] = [], w: number[] = [];
          for (let q = 0; q < soNut; q++) nut.push(nhan(40));
          for (let q = 0; q < soDk; q++) {
            dk.push(diem(10));
            if (pt[i]?.[0] === 42) w.push(nhan(42));
          }
          // R2010 trở lên: số điểm đi qua + tiếp tuyến (chỉ có khi còn cạnh sau hoặc theo sau là 11/12/13)
          if (pt[i]?.[0] === 97 && pt[i + 1]?.[0] !== 330) {
            i++;
            while (pt[i] && [11, 21, 12, 22, 13, 23].includes(pt[i]![0])) i++;
          }
          c = diemNurbs(bac, nut, dk, huuTy ? w : []) ?? dk;
        } else return []; // kiểu cạnh lạ: không đoán
        if (!c.length) continue;
        const cuoi = vanh[vanh.length - 1];
        if (cuoi) {
          const kc = (a: Diem) => Math.hypot(a.x - cuoi.x, a.y - cuoi.y);
          if (kc(c[c.length - 1]!) < kc(c[0]!) - 1e-9) c.reverse();
          if (kc(c[0]!) < 1e-6) c = c.slice(1);
        }
        vanh.push(...c);
      }
    }
    if (pt[i]?.[0] === 97) {
      const n = nhan(97);
      for (let k = 0; k < n && pt[i]?.[0] === 330; k++) i++;
    }
    if (vanh.length >= 3 && vanh.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y))) ra.push(vanh);
  }
  return ra;
}

/** Đỉnh polyline kèm độ phồng (bulge = tan(góc ở tâm / 4)) → dãy điểm, cung xấp xỉ bằng đoạn thẳng. */
export function moRongBulge(dinh: { d: Diem; bulge: number }[], kin: boolean): Diem[] {
  const out: Diem[] = [];
  const n = dinh.length;
  for (let k = 0; k < n; k++) {
    const { d: a, bulge } = dinh[k]!;
    out.push(a);
    const coTiep = k + 1 < n || kin;
    if (!coTiep || !bulge) continue;
    const b = dinh[(k + 1) % n]!.d;
    const goc = 4 * Math.atan(bulge);
    const dai = Math.hypot(b.x - a.x, b.y - a.y);
    if (dai === 0) continue;
    const r = dai / (2 * Math.sin(Math.abs(goc) / 2));
    const giua = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const h = Math.sqrt(Math.max(0, r * r - (dai / 2) ** 2));
    const ux = (b.x - a.x) / dai, uy = (b.y - a.y) / dai;
    // tâm nằm bên trái dây cung khi bulge > 0 và |góc| < 180°
    const ben = (bulge > 0 ? 1 : -1) * (Math.abs(goc) < Math.PI ? 1 : -1);
    const tam = { x: giua.x - uy * h * ben, y: giua.y + ux * h * ben };
    const t0 = (Math.atan2(a.y - tam.y, a.x - tam.x) * 180) / Math.PI;
    const cung = xapXiCung(tam, r, r, 0, t0, (goc * 180) / Math.PI);
    out.push(...cung.slice(1, -1));
  }
  if (kin && out.length > 2) {
    const [f, l] = [out[0]!, out[out.length - 1]!];
    if (f.x !== l.x || f.y !== l.y) out.push({ ...f });
  }
  return out;
}
