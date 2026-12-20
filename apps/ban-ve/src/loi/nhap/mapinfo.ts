/**
 * Đọc dữ liệu MapInfo (bản đồ hiện trạng rừng, quy hoạch 3 loại rừng… thường lưu ở MapInfo):
 * - MIF/MID (MapInfo Interchange Format — văn bản, đặc tả MapInfo Professional User Guide, phụ lục "MIF File Format"):
 *   đọc trực tiếp ở đây.
 * - TAB "NATIVE" (.TAB + .MAP + .DAT + .ID): hình học nằm trong .MAP nhị phân → gdal-mapinfo.ts dùng GDAL (WebAssembly)
 *   chuyển sang MIF/MID trong bộ nhớ rồi đọc bằng bộ đọc này — tọa độ là số GDAL đọc từ .MAP, không làm tròn thêm.
 * - TAB "RASTER" (ảnh quét đã đăng ký điểm khống chế trong MapInfo): đọc điểm khống chế + hệ tọa độ → nắn ảnh.
 *
 * Hệ tọa độ: đọc mệnh đề CoordSys. Chỉ nhận dạng chắc chắn các trường hợp: VN-2000 (Datum 9999 trên ellipsoid 28 —
 * WGS-84 — với 7 tham số, phép chiếu 8 Transverse Mercator), WGS-84 (Datum 104), UTM WGS-84. Còn lại (NonEarth, Affine,
 * datum lạ…) trả về null + ghi chú nguyên văn CoordSys để người dùng tự khai báo — không đoán.
 */
import { giaiMaTcvn3 } from "@gpmb/gis";
import type { HeToaDo } from "../he-toa-do";
import { dienTichVanh as dienTich, taoId, type DoiTuong, type ToaDo } from "../kieu";
import type { DiemKhongChe } from "./anh";

export class LoiMapInfo extends Error {}

export type MaHoaMapInfo = "utf-8" | "windows-1258" | "tcvn3" | "windows-1252";

export const TEN_MA_HOA: Record<MaHoaMapInfo, string> = {
  "utf-8": "UTF-8",
  "windows-1258": "Windows-1258 (WindowsVietnamese)",
  tcvn3: "TCVN3 (ABC — phông .VnTime)",
  "windows-1252": "Windows-1252 (Latin-1, giữ nguyên byte)",
};

export function giaiMa(u8: Uint8Array, ma: MaHoaMapInfo): string {
  if (ma === "tcvn3") {
    // giaiMaTcvn3 dừng ở byte 0; tệp văn bản không có byte 0 hợp lệ.
    let s = "";
    for (let i = 0; i < u8.length; i += 65536) s += giaiMaTcvn3(u8.subarray(i, i + 65536)).chu;
    return s;
  }
  return new TextDecoder(ma).decode(u8);
}

const laUtf8 = (u8: Uint8Array) => {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(u8);
    return true;
  } catch {
    return false;
  }
};

/** Gợi ý bảng mã từ mệnh đề Charset; "Neutral"/Latin-1 không xác định được TCVN3 hay Windows-1258 → người dùng chọn. */
export function goiYMaHoa(charset: string | null, mau: Uint8Array): { ma: MaHoaMapInfo; chacChan: boolean; lyDo: string } {
  const c = (charset ?? "").toLowerCase();
  if (c === "utf-8" || c === "utf8") return { ma: "utf-8", chacChan: true, lyDo: `Charset "${charset}"` };
  if (c === "windowsvietnamese") return { ma: "windows-1258", chacChan: true, lyDo: `Charset "${charset}"` };
  if (!mau.some((b) => b >= 0x80)) return { ma: "utf-8", chacChan: true, lyDo: "chỉ có ký tự ASCII" };
  if (laUtf8(mau)) return { ma: "utf-8", chacChan: false, lyDo: `Charset "${charset ?? "?"}", dữ liệu hợp lệ UTF-8` };
  return { ma: "tcvn3", chacChan: false, lyDo: `Charset "${charset ?? "?"}" không cho biết bảng mã tiếng Việt — kiểm tra xem trước, đổi sang Windows-1258 nếu chữ sai` };
}

/* ------------------------------------------------------------------ CoordSys */

export interface KetQuaCoordSys {
  he: HeToaDo | null;
  /** Nguyên văn mệnh đề CoordSys. */
  goc: string;
  ghiChu: string[];
}

const KHOP = (a: number, b: number, sai = 1e-6) => Math.abs(a - b) <= sai;

export function docCoordSys(dong: string): KetQuaCoordSys {
  const goc = dong.trim().replace(/\s+/g, " ");
  const ghiChu: string[] = [];
  const thieu = (lyDo: string): KetQuaCoordSys => ({ he: null, goc, ghiChu: [...ghiChu, `${lyDo} — cần khai báo hệ tọa độ cho lớp (CoordSys trong tệp: ${goc}).`] });
  if (/coordsys\s+nonearth/i.test(goc)) return thieu("Tệp dùng hệ phi địa lý (NonEarth)");
  if (/\baffine\b/i.test(goc)) return thieu("CoordSys có phép Affine — chưa hỗ trợ");
  const m = /coordsys\s+earth\s+projection\s+(.*)$/i.exec(goc);
  if (!m) return thieu("Không đọc được mệnh đề CoordSys");
  const than = m[1]!.replace(/\bbounds\b.*$/i, "");
  const ts = [...than.matchAll(/"([^"]*)"|(-?\d+(?:\.\d+)?(?:e[-+]?\d+)?)/gi)].map((x) => (x[1] !== undefined ? x[1] : Number(x[2])));
  const loaiChieu = ts[0];
  const datum = ts[1];
  if (typeof loaiChieu !== "number" || typeof datum !== "number") return thieu("CoordSys thiếu loại phép chiếu/datum");
  let i = 2;
  let towgs: number[] | null = null;
  let ellipsoid: number | null = null;
  if (datum === 9999 || datum === 999) {
    ellipsoid = ts[i++] as number;
    const n = datum === 9999 ? 7 : 3;
    towgs = ts.slice(i, i + n) as number[];
    i += n;
    if (datum === 9999) i++; // kinh tuyến gốc (prime meridian)
    if (towgs.length !== n || towgs.some((v) => typeof v !== "number")) return thieu("Tham số datum không đủ");
  }
  // MapInfo Datum 9999: các góc xoay theo quy ước ngược dấu với +towgs84 của PROJ (position vector) — đã đối chiếu bằng GDAL.
  const thamSo = towgs && towgs.length === 7 ? { dx: towgs[0]!, dy: towgs[1]!, dz: towgs[2]!, rx: -towgs[3]!, ry: -towgs[4]!, rz: -towgs[5]!, ppm: towgs[6]! } : null;
  const laVn2000 = ellipsoid === 28 && !!thamSo && KHOP(thamSo.dx, -191.904, 0.01) && KHOP(thamSo.dy, -39.303, 0.01) && KHOP(thamSo.dz, -111.450, 0.01);
  const laWgs = datum === 104;
  if (!laVn2000 && !laWgs) return thieu(`Datum ${datum}${ellipsoid !== null ? `, ellipsoid ${ellipsoid}` : ""} chưa nhận dạng được`);
  if (laVn2000) ghiChu.push(`Datum VN-2000 theo tham số trong tệp: ΔX ${thamSo!.dx}, ΔY ${thamSo!.dy}, ΔZ ${thamSo!.dz} m; ω ${thamSo!.rx}″, ${thamSo!.ry}″, ${thamSo!.rz}″; k ${thamSo!.ppm} ppm.`);

  if (loaiChieu === 1) return { he: laWgs ? { loai: "WGS84" } : { loai: "VN2000_DIA_LY", thamSo: thamSo! }, goc, ghiChu };
  if (loaiChieu !== 8) return thieu(`Phép chiếu MapInfo loại ${loaiChieu} chưa hỗ trợ`);
  const [donVi, lon0, lat0, k, fe, fn] = ts.slice(i, i + 6);
  if (donVi !== "m") return thieu(`Đơn vị "${String(donVi)}" — chỉ nhận mét`);
  if (typeof lon0 !== "number" || typeof k !== "number" || lat0 !== 0 || fe !== 500000 || fn !== 0) return thieu("Tham số phép chiếu Transverse Mercator khác quy ước VN-2000/UTM");
  if (laWgs) {
    if (KHOP(k, 0.9996) && (lon0 === 105 || lon0 === 111)) return { he: { loai: "UTM", mui: lon0 === 105 ? 48 : 49 }, goc, ghiChu };
    return thieu("Transverse Mercator trên WGS-84 nhưng không phải UTM 48/49");
  }
  if (!KHOP(k, 0.9999) && !KHOP(k, 0.9996)) return thieu(`Hệ số tỷ lệ ${k} không phải múi 3° (0,9999) hay 6° (0,9996)`);
  ghiChu.push(`VN-2000 phẳng, kinh tuyến trục ${lon0}°, múi ${KHOP(k, 0.9999) ? 3 : 6}° — đọc từ tệp.`);
  return { he: { loai: "VN2000", kinhTuyenTruc: lon0, mui: KHOP(k, 0.9999) ? 3 : 6, thamSo: thamSo! }, goc, ghiChu };
}

/* ------------------------------------------------------------------ MIF/MID */

export interface CotMapInfo {
  ten: string;
  kieu: string;
}

export interface KetQuaMif {
  doiTuong: DoiTuong[];
  cot: CotMapInfo[];
  coordSys: KetQuaCoordSys | null;
  charset: string | null;
  canhBao: string[];
  soBanGhi: number;
}

type Tok = { s: string; chuoi: boolean };

function tachTu(vb: string): Tok[] {
  const ds: Tok[] = [];
  const re = /"((?:[^"]|"")*)"|([^\s(),"]+)/g;
  for (let m; (m = re.exec(vb)); ) ds.push(m[1] !== undefined ? { s: m[1].replace(/""/g, '"'), chuoi: true } : { s: m[2]!, chuoi: false });
  return ds;
}

const TU_DOI_TUONG = new Set(["none", "point", "line", "pline", "region", "arc", "text", "rect", "roundrect", "ellipse", "multipoint", "collection"]);
const laSo = (t: Tok | undefined) => !!t && !t.chuoi && /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t.s);

/** Tách dòng MID theo dấu phân cách, có xử lý chuỗi trong ngoặc kép. */
export function tachDongMid(dong: string, phanCach: string): string[] {
  const o: string[] = [];
  let cur = "";
  let trongNgoac = false;
  for (let i = 0; i < dong.length; i++) {
    const c = dong[i]!;
    if (trongNgoac) {
      if (c === '"' && dong[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') trongNgoac = false;
      else cur += c;
    } else if (c === '"') trongNgoac = true;
    else if (c === phanCach) o.push(cur), (cur = "");
    else cur += c;
  }
  o.push(cur);
  return o;
}

function trongVanh(p: ToaDo, v: ToaDo[]): boolean {
  let tr = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const [xi, yi] = v[i]!;
    const [xj, yj] = v[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) tr = !tr;
  }
  return tr;
}
const boDiemCuoi = (v: ToaDo[]) => (v.length > 1 && v[0]![0] === v[v.length - 1]![0] && v[0]![1] === v[v.length - 1]![1] ? v.slice(0, -1) : v);

/**
 * Region MapInfo: tập các vành, vành nằm trong số lẻ vành khác là lỗ (quy tắc chẵn–lẻ của MapInfo).
 * Trả về các vùng (vành ngoài + lỗ của nó).
 */
export function vungTuRegion(vanh: ToaDo[][]): { ngoai: ToaDo[]; lo: ToaDo[][] }[] {
  const ds = vanh.map(boDiemCuoi).filter((v) => v.length >= 3).map((v) => ({ v, s: dienTich(v) })).sort((a, b) => b.s - a.s);
  const kq: { ngoai: ToaDo[]; lo: ToaDo[][]; sau: number }[] = [];
  for (const r of ds) {
    const chua = kq.filter((k) => trongVanh(r.v[0]!, k.ngoai) && !k.lo.some((l) => trongVanh(r.v[0]!, l)));
    const me = chua.sort((a, b) => b.sau - a.sau)[0];
    if (me && me.sau % 2 === 0) me.lo.push(r.v);
    else kq.push({ ngoai: r.v, lo: [], sau: me ? me.sau + 2 : 0 });
  }
  return kq.map(({ ngoai, lo }) => ({ ngoai, lo }));
}

function xapXiEllipse(x1: number, y1: number, x2: number, y2: number, tu = 0, den = 360, n = 72): ToaDo[] {
  const [cx, cy, rx, ry] = [(x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2];
  const ds: ToaDo[] = [];
  const goc = ((den - tu + 360) % 360) || 360;
  const so = Math.max(2, Math.round((n * goc) / 360));
  for (let i = 0; i <= so; i++) {
    const a = ((tu + (goc * i) / so) * Math.PI) / 180;
    ds.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return ds;
}

/** Đọc MIF (+ MID). `mid` = nội dung văn bản đã giải mã (null nếu không có thuộc tính). */
export function docMif(mif: string, mid: string | null, tenTep = "mapinfo.mif"): KetQuaMif {
  const canhBao: string[] = [];
  const iData = mif.search(/^\s*data\s*$/im);
  if (iData < 0) throw new LoiMapInfo(`"${tenTep}" không có dòng "Data" — không phải tệp MIF hợp lệ.`);
  const dau = mif.slice(0, iData).split(/\r?\n/);
  let phanCach = "\t";
  let charset: string | null = null;
  let coordSys: KetQuaCoordSys | null = null;
  const cot: CotMapInfo[] = [];
  for (let i = 0; i < dau.length; i++) {
    const d = dau[i]!.trim();
    let m: RegExpExecArray | null;
    if ((m = /^delimiter\s+"(.)"/i.exec(d))) phanCach = m[1]!;
    else if ((m = /^charset\s+"([^"]*)"/i.exec(d))) charset = m[1]!;
    else if (/^coordsys\b/i.test(d)) coordSys = docCoordSys(d);
    else if ((m = /^columns\s+(\d+)/i.exec(d))) {
      const n = Number(m[1]);
      for (let k = 0; k < n && i + 1 < dau.length; k++) {
        const c = dau[++i]!.trim();
        const mm = /^("?)([^"\s]+|[^"]+)\1\s+(.+)$/.exec(c);
        cot.push({ ten: mm ? mm[2]! : c, kieu: mm ? mm[3]!.trim() : "" });
      }
    } else if (/^transform\b/i.test(d)) canhBao.push(`Tệp có mệnh đề Transform (${d}) — chưa áp dụng; kiểm tra lại tọa độ.`);
  }
  if (!coordSys) coordSys = { he: null, goc: "", ghiChu: ["Tệp MIF không có mệnh đề CoordSys — MapInfo mặc định coi là kinh/vĩ độ, nhưng phần mềm không giả định: cần khai báo hệ tọa độ."] };

  const dongMid = mid === null ? null : mid.split(/\r?\n/).filter((d, i, a) => d.length > 0 || i < a.length - 1);
  const thuocTinhDong = (r: number): Record<string, string | number> => {
    const tt: Record<string, string | number> = { tep: tenTep };
    if (!dongMid) return tt;
    const gt = tachDongMid(dongMid[r] ?? "", phanCach);
    cot.forEach((c, j) => {
      const v = (gt[j] ?? "").trim();
      tt[c.ten] = /^(integer|smallint|largeint|float|decimal)/i.test(c.kieu) && v !== "" && Number.isFinite(Number(v)) ? Number(v) : v;
    });
    return tt;
  };

  const tok = tachTu(mif.slice(iData).replace(/^\s*data\s*/i, ""));
  let p = 0;
  const so = (): number => {
    const t = tok[p++];
    if (!laSo(t)) throw new LoiMapInfo(`MIF "${tenTep}": cần số tại vị trí ${p}, gặp "${t?.s ?? "hết tệp"}".`);
    return Number(t!.s);
  };
  const diem = (): ToaDo => [so(), so()];
  const nDiem = (n: number) => Array.from({ length: n }, diem);
  const doiTuong: DoiTuong[] = [];
  let ban = 0;
  let soEllipse = 0;

  const docMot = (tu: string, tt: Record<string, string | number>, them: (d: Omit<DoiTuong, "id" | "thuocTinh"> & { thuocTinh?: Record<string, string | number> }) => void) => {
    switch (tu) {
      case "none":
        return;
      case "point":
        return them({ loai: "diem", toaDo: [diem()] });
      case "line":
        return them({ loai: "duong", toaDo: nDiem(2) });
      case "pline": {
        if (tok[p]?.s.toLowerCase() === "multiple") {
          p++;
          const k = so();
          for (let i = 0; i < k; i++) them({ loai: "duong", toaDo: nDiem(so()), thuocTinh: { ...tt, phan: i + 1 } });
        } else them({ loai: "duong", toaDo: nDiem(so()) });
        return;
      }
      case "region": {
        const k = so();
        const vanh = Array.from({ length: k }, () => nDiem(so()));
        const vung = vungTuRegion(vanh);
        vung.forEach((v, i) => them({ loai: "vung", toaDo: v.ngoai, ...(v.lo.length ? { lo: v.lo } : {}), thuocTinh: vung.length > 1 ? { ...tt, phan: i + 1 } : tt }));
        return;
      }
      case "multipoint": {
        const k = so();
        for (let i = 0; i < k; i++) them({ loai: "diem", toaDo: [diem()] });
        return;
      }
      case "rect":
      case "roundrect": {
        const [x1, y1, x2, y2] = [so(), so(), so(), so()];
        if (tu === "roundrect" && laSo(tok[p])) p++;
        return them({ loai: "vung", toaDo: [[x1, y1], [x2, y1], [x2, y2], [x1, y2]] });
      }
      case "ellipse": {
        soEllipse++;
        const v = xapXiEllipse(so(), so(), so(), so());
        return them({ loai: "vung", toaDo: v.slice(0, -1) });
      }
      case "arc": {
        soEllipse++;
        const [x1, y1, x2, y2, a, b] = [so(), so(), so(), so(), so(), so()];
        return them({ loai: "duong", toaDo: xapXiEllipse(x1, y1, x2, y2, a, b) });
      }
      case "text": {
        const t = tok[p]?.chuoi ? tok[p++]!.s : "";
        const [x1, y1] = [so(), so()];
        so();
        so();
        return them({ loai: "chu", toaDo: [[x1, y1]], nhan: t.replace(/\\n/g, "\n") });
      }
    }
  };

  while (p < tok.length) {
    const t = tok[p]!;
    const tu = t.s.toLowerCase();
    if (t.chuoi || !TU_DOI_TUONG.has(tu)) {
      // Mệnh đề kiểu (Pen, Brush, Symbol, Font, Center, Smooth, Angle, Spacing, Justify, Label) — bỏ qua tham số.
      p++;
      if (tu === "justify") p++;
      else if (tu === "label") p += 2;
      while (p < tok.length && !TU_DOI_TUONG.has(tok[p]!.s.toLowerCase())) {
        if (!laSo(tok[p]) && !tok[p]!.chuoi) break;
        p++;
      }
      continue;
    }
    p++;
    const tt = thuocTinhDong(ban);
    ban++;
    const them = (d: Omit<DoiTuong, "id" | "thuocTinh"> & { thuocTinh?: Record<string, string | number> }) =>
      doiTuong.push({ ...d, id: taoId(), thuocTinh: { ...(d.thuocTinh ?? tt), ban_ghi: ban } });
    if (tu === "collection") {
      const k = so();
      for (let i = 0; i < k && p < tok.length; i++) {
        while (p < tok.length && !TU_DOI_TUONG.has(tok[p]!.s.toLowerCase())) p++;
        const con = tok[p++]?.s.toLowerCase() ?? "";
        docMot(con, tt, them);
      }
    } else docMot(tu, tt, them);
  }
  if (dongMid && dongMid.length < ban) canhBao.push(`MID có ${dongMid.length} dòng nhưng MIF có ${ban} đối tượng — thuộc tính có thể lệch.`);
  if (soEllipse) canhBao.push(`${soEllipse} đối tượng cung/ellipse được xấp xỉ bằng đa giác/đường gấp khúc 72 cạnh/vòng.`);
  if (!mid && cot.length) canhBao.push("Không có tệp MID đi kèm — đối tượng không có thuộc tính.");
  return { doiTuong, cot, coordSys, charset, canhBao, soBanGhi: ban };
}

/* ------------------------------------------------------------------ TAB */

export type LoaiTab = "native" | "raster" | "khac";

export function loaiTab(vb: string): LoaiTab {
  const m = /\btype\s+"?(\w+)"?/i.exec(vb);
  const t = m?.[1]?.toLowerCase();
  return t === "native" || t === "dbf" ? "native" : t === "raster" ? "raster" : "khac";
}

export interface KetQuaTabRaster {
  tepAnh: string;
  diem: DiemKhongChe[];
  coordSys: KetQuaCoordSys;
}

/** Ảnh đăng ký trong MapInfo: (x,y) (cột,hàng) Label "…" — tọa độ cột/hàng theo pixel, gốc góc trên trái. */
export function docTabRaster(vb: string): KetQuaTabRaster {
  const tepAnh = /\bfile\s+"([^"]+)"/i.exec(vb)?.[1];
  if (!tepAnh) throw new LoiMapInfo("TAB ảnh không có dòng File \"…\".");
  const diem: DiemKhongChe[] = [];
  const re = /\(\s*(-?[\d.]+(?:e[-+]?\d+)?)\s*,\s*(-?[\d.]+(?:e[-+]?\d+)?)\s*\)\s*\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)\s*(?:label\s+"([^"]*)")?/gi;
  for (let m; (m = re.exec(vb)); ) diem.push({ id: taoId("dkc"), thuc: [Number(m[1]), Number(m[2])], anh: [Number(m[3]), Number(m[4])], ten: m[5] ?? `Điểm ${diem.length + 1}` });
  const cs = /^\s*coordsys\b.*$/im.exec(vb)?.[0];
  return { tepAnh: tepAnh.replace(/^.*[\\/]/, ""), diem, coordSys: cs ? docCoordSys(cs) : { he: null, goc: "", ghiChu: ["TAB ảnh không có CoordSys — cần khai báo hệ tọa độ."] } };
}
