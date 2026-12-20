/**
 * Gán lô rừng vào đơn vị hành chính theo RANH GIỚI (vd. 75 xã, phường mới) — dùng khi trường xã trong dữ liệu là xã cũ.
 *
 * Quy tắc (không sửa hình học gốc, mỗi lô thuộc đúng một đơn vị → không đếm trùng diện tích):
 *  - "dien-tich-lon-nhat" (mặc định): lô thuộc đơn vị chứa phần diện tích lớn nhất của lô;
 *  - "diem-dai-dien": lô thuộc đơn vị chứa điểm đại diện (ST_PointOnSurface) của lô.
 * Lô có khung bao chạm cạnh ranh được tính diện tích giao chính xác (GEOS) và ghi `ty_le_ngoai` (% diện tích lô nằm ngoài
 * đơn vị được gán). Lô không giao đơn vị nào → nhóm NGOÀI RANH (không tự gán).
 *
 * Ranh giới GeoJSON: theo RFC 7946 tọa độ là kinh độ, vĩ độ WGS-84; chuyển sang hệ của bảng rừng bằng hệ đã xác nhận
 * (VN-2000 dùng 7 tham số QĐ 05/2007 trong `he-toa-do`). Tệp có khai "crs" khác thì từ chối — không đoán.
 */
import type { ToaDo } from "../kieu";

export type Vanh = number[]; // [x0, y0, x1, y1, …] hệ của bảng rừng
export interface DonViRanh {
  /** Chỉ số 0…n-1 */
  i: number;
  ma: string;
  ten: string;
  /** Các vùng; mỗi vùng: vành ngoài, các lỗ */
  vung: Vanh[][];
  khung: [number, number, number, number];
  dienTichM2: number;
}

export type QuyTacGan = "dien-tich-lon-nhat" | "diem-dai-dien";
export const TEN_QUY_TAC: Record<QuyTacGan, string> = {
  "dien-tich-lon-nhat": "Nguyên lô vào đơn vị chứa phần diện tích lớn nhất của lô",
  "diem-dai-dien": "Nguyên lô vào đơn vị chứa điểm đại diện (điểm nằm trong lô) của lô",
};

const dtVanh = (v: Vanh) => {
  let s = 0;
  for (let k = 0, n = v.length; k < n; k += 2) {
    const j = (k + 2) % n;
    s += v[k]! * v[j + 1]! - v[j]! * v[k + 1]!;
  }
  return s / 2;
};

/** Đọc GeoJSON ranh giới; `doi` chuyển [kinh độ, vĩ độ] → hệ của bảng rừng. */
export function docRanhGeoJson(vanBan: string, doi: (d: ToaDo) => ToaDo, truongTen?: string, truongMa?: string): { ds: DonViRanh[]; truong: string[]; canhBao: string[] } {
  const g = JSON.parse(vanBan) as { type?: string; crs?: { properties?: { name?: string } }; features?: { properties?: Record<string, unknown>; geometry?: { type: string; coordinates: unknown } | null }[] };
  if (g.type !== "FeatureCollection" || !Array.isArray(g.features)) throw new Error("Tệp ranh giới không phải GeoJSON FeatureCollection.");
  const crs = g.crs?.properties?.name;
  if (crs && !/(CRS84|EPSG:+4326|EPSG::4326)/i.test(crs)) throw new Error(`Tệp ranh giới khai hệ "${crs}" — phần mềm chỉ nhận GeoJSON kinh độ/vĩ độ WGS-84 (RFC 7946). Hãy xuất lại ranh giới theo WGS-84.`);
  const truong = [...new Set(g.features.flatMap((f) => Object.keys(f.properties ?? {})))];
  const tTen = truongTen ?? truong.find((t) => /^(ten|name|ten_?xa|tenxa)$/i.test(t)) ?? truong[0];
  const tMa = truongMa ?? truong.find((t) => /^(ma|ma_?xa|maxa|stt|id|code)$/i.test(t)) ?? tTen;
  const canhBao: string[] = [];
  const ds: DonViRanh[] = [];
  for (const [k, f] of g.features.entries()) {
    const ge = f.geometry;
    if (!ge || (ge.type !== "Polygon" && ge.type !== "MultiPolygon")) {
      canhBao.push(`Đối tượng ${k + 1} không phải vùng (${ge?.type ?? "không hình"}) — bỏ qua.`);
      continue;
    }
    const nhieu = (ge.type === "Polygon" ? [ge.coordinates] : ge.coordinates) as number[][][][];
    const vung: Vanh[][] = nhieu.map((p) => p.map((r) => {
      const v: number[] = [];
      for (const c of r) {
        const [x, y] = doi([c[0]!, c[1]!]);
        v.push(x, y);
      }
      if (v.length >= 4 && v[0] === v[v.length - 2] && v[1] === v[v.length - 1]) v.length -= 2;
      return v;
    }));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, dt = 0;
    for (const p of vung) {
      for (const [j, v] of p.entries()) {
        dt += j === 0 ? Math.abs(dtVanh(v)) : -Math.abs(dtVanh(v));
        for (let q = 0; q < v.length; q += 2) (x0 = Math.min(x0, v[q]!)), (x1 = Math.max(x1, v[q]!)), (y0 = Math.min(y0, v[q + 1]!)), (y1 = Math.max(y1, v[q + 1]!));
      }
    }
    const p = f.properties ?? {};
    ds.push({ i: ds.length, ma: String(p[tMa!] ?? k + 1), ten: String(p[tTen!] ?? `Đơn vị ${k + 1}`), vung, khung: [x0, y0, x1, y1], dienTichM2: dt });
  }
  const trungMa = ds.map((d) => d.ma).filter((m, i, a) => a.indexOf(m) !== i);
  if (trungMa.length) canhBao.push(`Trường mã "${tMa}" bị trùng: ${[...new Set(trungMa)].slice(0, 10).join(", ")} — kiểm tra lại tệp ranh giới.`);
  return { ds, truong, canhBao };
}

/** Chỉ mục cạnh ranh theo lưới đều: tìm đơn vị chứa điểm (tia), kiểm tra khung lô có chạm cạnh ranh. */
export class ChiMucRanh {
  private o: number;
  private nx: number;
  private ny: number;
  private x0: number;
  private y0: number;
  /** ô → danh sách cạnh [đơn vị, x1, y1, x2, y2] */
  private canh: Map<number, number[]> = new Map();

  constructor(readonly ds: DonViRanh[], kichO = 2000) {
    this.o = kichO;
    this.x0 = Math.min(...ds.map((d) => d.khung[0])) - 1;
    this.y0 = Math.min(...ds.map((d) => d.khung[1])) - 1;
    this.nx = Math.ceil((Math.max(...ds.map((d) => d.khung[2])) + 1 - this.x0) / kichO);
    this.ny = Math.ceil((Math.max(...ds.map((d) => d.khung[3])) + 1 - this.y0) / kichO);
    for (const d of ds)
      for (const p of d.vung)
        for (const v of p)
          for (let k = 0, n = v.length; k < n; k += 2) {
            const j = (k + 2) % n;
            const ax = v[k]!, ay = v[k + 1]!, bx = v[j]!, by = v[j + 1]!;
            const [c0, r0] = this.oCua(Math.min(ax, bx), Math.min(ay, by)), [c1, r1] = this.oCua(Math.max(ax, bx), Math.max(ay, by));
            for (let r = r0; r <= r1; r++)
              for (let c = c0; c <= c1; c++) {
                const key = r * this.nx + c;
                let a = this.canh.get(key);
                if (!a) this.canh.set(key, (a = []));
                a.push(d.i, ax, ay, bx, by);
              }
          }
  }

  private oCua(x: number, y: number): [number, number] {
    return [Math.min(this.nx - 1, Math.max(0, Math.floor((x - this.x0) / this.o))), Math.min(this.ny - 1, Math.max(0, Math.floor((y - this.y0) / this.o)))];
  }

  /** Đơn vị chứa điểm (đếm giao của tia sang phải, theo từng đơn vị), -1 nếu ngoài mọi đơn vị. */
  tim(x: number, y: number): number {
    if (x < this.x0 || y < this.y0) return -1;
    const [c, r] = this.oCua(x, y);
    if ((x - this.x0) / this.o >= this.nx || (y - this.y0) / this.o >= this.ny) return -1;
    const dem = new Map<number, number>();
    for (let cc = c; cc < this.nx; cc++) {
      const a = this.canh.get(r * this.nx + cc);
      if (!a) continue;
      for (let k = 0; k < a.length; k += 5) {
        const ay = a[k + 2]!, by = a[k + 4]!;
        if (ay > y === by > y) continue;
        const ax = a[k + 1]!, bx = a[k + 3]!;
        const xc = ax + ((y - ay) * (bx - ax)) / (by - ay);
        if (xc <= x) continue;
        // cạnh nằm ở nhiều ô: chỉ đếm ở ô chứa giao điểm để không đếm lặp
        if (Math.min(this.nx - 1, Math.floor((xc - this.x0) / this.o)) !== cc) continue;
        dem.set(a[k]!, (dem.get(a[k]!) ?? 0) + 1);
      }
    }
    for (const [i, n] of dem) if (n % 2 === 1) return i;
    return -1;
  }

  /** Khung [x0,y0,x1,y1] có cắt hoặc chứa một phần cạnh ranh nào không. */
  chamRanh(x0: number, y0: number, x1: number, y1: number): boolean {
    const [c0, r0] = this.oCua(x0, y0), [c1, r1] = this.oCua(x1, y1);
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const a = this.canh.get(r * this.nx + c);
        if (!a) continue;
        for (let k = 0; k < a.length; k += 5) if (doanCatKhung(a[k + 1]!, a[k + 2]!, a[k + 3]!, a[k + 4]!, x0, y0, x1, y1)) return true;
      }
    return false;
  }
}

/** Đoạn thẳng có điểm chung với hình chữ nhật (Liang–Barsky). */
export function doanCatKhung(ax: number, ay: number, bx: number, by: number, x0: number, y0: number, x1: number, y1: number): boolean {
  if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(ay, by) < y0 || Math.min(ay, by) > y1) return false;
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]] as [number, number][]) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
  }
  return true;
}

export interface ViTriLo {
  stt: number;
  khung: [number, number, number, number];
  diem: [number, number] | null;
  /** diện tích hình học m² */
  dt: number;
}

/** Đọc CSV "stt,x0,y0,x1,y1,px,py,dt" do GDAL xuất (lượt vị trí, `viTriLo`). */
export function docViTri(csv: string): ViTriLo[] {
  const ra: ViTriLo[] = [];
  for (const dong of csv.split(/\r?\n/).slice(1)) {
    if (!dong) continue;
    const c = dong.split(",");
    if (c[1] === "") continue; // không có hình
    const px = c[5] === "" ? NaN : Number(c[5]), py = c[6] === "" ? NaN : Number(c[6]);
    ra.push({ stt: Number(c[0]), khung: [Number(c[1]), Number(c[2]), Number(c[3]), Number(c[4])], diem: Number.isFinite(px) && Number.isFinite(py) ? [px, py] : null, dt: Number(c[7]) || 0 });
  }
  return ra;
}

export interface KetQuaGanSoBo {
  /** stt → chỉ số đơn vị theo điểm đại diện (-1: ngoài ranh) */
  theoDiem: Map<number, number>;
  /** lô có khung chạm cạnh ranh (hoặc không có điểm đại diện) → cần tính diện tích giao */
  canTinh: number[];
}

export function ganSoBo(vt: ViTriLo[], cm: ChiMucRanh): KetQuaGanSoBo {
  const theoDiem = new Map<number, number>();
  const canTinh: number[] = [];
  for (const l of vt) {
    const i = l.diem ? cm.tim(l.diem[0], l.diem[1]) : -1;
    theoDiem.set(l.stt, i);
    if (!l.diem || cm.chamRanh(...l.khung)) canTinh.push(l.stt);
  }
  return { theoDiem, canTinh };
}

export interface GanLo {
  /** chỉ số đơn vị, -1 = ngoài ranh */
  i: number;
  /** % diện tích lô nằm ngoài đơn vị được gán (0 khi lô nằm trọn) */
  tyLeNgoai: number;
  /** số đơn vị lô giao */
  soDonVi: number;
}

/**
 * Kết hợp: `giao` = stt → [chỉ số đơn vị (-1 = diện tích hình đã chỉnh), diện tích giao m²][] (GEOS) cho lô cần tính; `dienTich` = stt → diện tích lô m².
 * Lô không cần tính: nằm trọn trong đơn vị theo điểm.
 */
/** GeoJSON (hệ của bảng rừng) của các đơn vị, thuộc tính `i` = chỉ số — để GDAL tính diện tích giao. */
export function ranhSangGeoJson(ds: DonViRanh[]): string {
  const vanh = (v: Vanh) => {
    const r: number[][] = [];
    for (let k = 0; k < v.length; k += 2) r.push([v[k]!, v[k + 1]!]);
    if (r.length) r.push(r[0]!);
    return r;
  };
  return JSON.stringify({ type: "FeatureCollection", features: ds.map((d) => ({ type: "Feature", properties: { i: d.i }, geometry: { type: "MultiPolygon", coordinates: d.vung.map((p) => p.map(vanh)) } })) });
}

export function ganCuoi(sb: KetQuaGanSoBo, giao: Map<number, [number, number][]>, dienTich: Map<number, number>, quyTac: QuyTacGan): Map<number, GanLo> {
  const ra = new Map<number, GanLo>();
  for (const [stt, i] of sb.theoDiem) ra.set(stt, { i, tyLeNgoai: 0, soDonVi: i >= 0 ? 1 : 0 });
  for (const stt of sb.canTinh) {
    const tat = giao.get(stt) ?? [];
    const g = tat.filter((x) => x[0] >= 0 && x[1] > 0).sort((a, b) => b[1] - a[1]);
    // i = -1: diện tích hình đã chỉnh của lô tự cắt (xem dienTichGiaoRanh) — ưu tiên hơn ST_Area hình gốc
    const dt = tat.find((x) => x[0] < 0)?.[1] ?? dienTich.get(stt) ?? g.reduce((s, x) => s + x[1], 0);
    const diem = sb.theoDiem.get(stt) ?? -1;
    const i = g.length === 0 ? -1 : quyTac === "diem-dai-dien" && diem >= 0 ? diem : g[0]![0];
    const trong = g.find((x) => x[0] === i)?.[1] ?? 0;
    ra.set(stt, { i, tyLeNgoai: i >= 0 && dt > 0 ? Math.max(0, Math.min(100, (1 - trong / dt) * 100)) : i >= 0 ? 0 : 100, soDonVi: g.length });
  }
  return ra;
}
