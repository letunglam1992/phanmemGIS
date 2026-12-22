/**
 * Hình phẳng của phần tử REGION: AutoCAD lưu mô hình ACIS/ASM, dạng chữ (SAT, xáo ký tự trong DXF) hoặc nhị phân (SAB).
 * Đọc chuỗi mặt → vành → cạnh có hướng → cạnh → đường (thẳng, tròn/elip) → đỉnh → điểm, trả các vành khép kín trên mặt bằng.
 * Liên kết nhận theo LOẠI bản ghi được trỏ tới, không theo thứ tự cột, vì mỗi đời ACIS thêm bớt cột khác nhau.
 * Không đoán: gặp đường cong tự do, cạnh không khép với cạnh sau, hoặc bản ghi thiếu → null (bộ đọc báo số REGION không dựng được).
 */
import type { Diem } from "./dgn.js";

type O = number | string | { tro: number };
interface BanGhi { ten: string; o: O[] }
type V3 = [number, number, number];

/** SAT trong DXF: mỗi ký tự c (trừ dấu cách) ghi thành 159 − c; "^ " là dấu ^ . */
export const giaiSat = (s: string): string => [...s.replace(/\^ /g, "^")].map((c) => { const m = c.charCodeAt(0); return m > 32 && m < 127 ? String.fromCharCode(159 - m) : c; }).join("");

function docSat(chu: string): BanGhi[] {
  const than = chu.split(/\r?\n/).slice(3).join(" ");
  return than.split("#").map((r) => r.trim()).filter((r) => r && !r.startsWith("End-of-")).map((r) => {
    const [ten, ...o] = r.split(/\s+/);
    return { ten: ten!, o: o.map((x): O => (/^\$-?\d+$/.test(x) ? { tro: Number(x.slice(1)) } : /^[-+]?[\d.]/.test(x) && Number.isFinite(Number(x)) ? Number(x) : x)) };
  });
}

function docSab(u8: Uint8Array): BanGhi[] | null {
  const dau = new TextDecoder("latin1").decode(u8.subarray(0, 15));
  if (!/^(ACIS|ASM) BinaryFile/.test(dau)) return null;
  // số nguyên 8 byte khi ký hiệu cỡ là "8", còn lại 4 byte
  const co = dau[14] === "8" ? 8 : 4;
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 15 + co * 4; // phiên bản, số bản ghi, số thực thể, cờ
  const nguyen = () => { const x = co === 8 ? Number(v.getBigInt64(p, true)) : v.getInt32(p, true); p += co; return x; };
  const thuc = () => { const x = v.getFloat64(p, true); p += 8; return x; };
  const chuoi = (n: number) => { if (p + n > u8.length) throw new RangeError("SAB"); const s = new TextDecoder("latin1").decode(u8.subarray(p, p + n)); p += n; return s; };
  const ra: BanGhi[] = [];
  let ten = "", o: O[] = [], daDau = false;
  // phần đầu: 3 chuỗi + 3 số thực, rồi tới các bản ghi
  for (let k = 0; k < 6; k++) {
    const t = v.getUint8(p++);
    if (t === 7) chuoi(v.getUint8(p++));
    else if (t === 6) thuc();
    else return null;
  }
  while (p < u8.length) {
    const t = v.getUint8(p++);
    switch (t) {
      case 2: o.push(v.getInt8(p++)); break;
      case 3: o.push(v.getInt16(p, true)); p += 2; break;
      case 4: case 0x15: o.push(nguyen()); break;
      case 5: o.push(v.getFloat32(p, true)); p += 4; break;
      case 6: o.push(thuc()); break;
      case 7: o.push(chuoi(v.getUint8(p++))); break;
      case 8: { const n = v.getUint16(p, true); p += 2; o.push(chuoi(n)); break; }
      case 9: case 0x12: { const n = v.getUint32(p, true); p += 4; o.push(chuoi(n)); break; }
      case 0x0a: o.push("reversed"); break;
      case 0x0b: o.push("forward"); break;
      case 0x0c: o.push({ tro: nguyen() }); break;
      case 0x0d: case 0x0e: {
        const s = chuoi(v.getUint8(p++));
        if (daDau) o.push(s);
        else {
          ten += (ten ? "-" : "") + s;
          if (t === 0x0d) daDau = true;
        }
        break;
      }
      case 0x0f: case 0x10: o.push(t === 0x0f ? "{" : "}"); break;
      case 0x11:
        ra.push({ ten, o });
        if (/^End-of-/.test(ten)) return ra;
        (ten = ""), (o = []), (daDau = false);
        break;
      case 0x13: case 0x14: o.push(thuc(), thuc(), thuc()); break;
      case 0x16: o.push(thuc(), thuc()); break;
      case 0x17: o.push(Number(v.getBigInt64(p, true))); p += 8; break;
      default: return ra.length ? ra : null;
    }
  }
  return ra;
}

/** Các vành khép kín (không lặp đỉnh đầu) của mọi mặt trong mô hình; null = không dựng được chắc chắn. */
export function vanhAcis(duLieu: string | Uint8Array): Diem[][] | null {
  try {
    const ds = typeof duLieu === "string" ? docSat(duLieu) : docSab(duLieu);
    return ds ? dungVanh(ds) : null;
  } catch {
    return null;
  }
}

function dungVanh(ds: BanGhi[]): Diem[][] | null {
  const troToi = (b: BanGhi, loai: string): number[] => b.o.flatMap((x) => (typeof x === "object" && ds[x.tro]?.ten.split("-").includes(loai) && !ds[x.tro]!.ten.endsWith("attrib") ? [x.tro] : []));
  const soCua = (b: BanGhi) => b.o.filter((x): x is number => typeof x === "number");
  /** Hai cột cuối của đỉnh/điểm có thể đứng sau các số phụ: tọa độ là 3 số thực cuối. */
  const diemCua = (b: BanGhi): V3 | null => { const s = soCua(b); return s.length >= 3 ? (s.slice(-3) as V3) : null; };
  const huong = (b: BanGhi) => b.o.filter((x) => x === "forward" || x === "reversed");
  // phép đặt của khối: 9 số xoay, 3 số dời, hệ số
  let dat = (p: V3): V3 => p;
  const than = ds.find((b) => b.ten === "body");
  const iT = than ? troToi(than, "transform")[0] : undefined;
  if (iT !== undefined) {
    const s = soCua(ds[iT]!), m = s.slice(s.length >= 13 ? s.length - 13 : 0);
    if (m.length < 13) return null;
    const k = m[12]!;
    dat = ([x, y, z]) => [0, 1, 2].map((c) => (x * m[c]! + y * m[3 + c]! + z * m[6 + c]!) * k + m[9 + c]!) as V3;
  }
  const ra: Diem[][] = [];
  for (const mat of ds) {
    if (mat.ten !== "face") continue;
    const iMat = troToi(mat, "surface")[0];
    if (iMat === undefined || !ds[iMat]!.ten.startsWith("plane")) return null;
    const daVanh = new Set<number>();
    let iV = troToi(mat, "loop")[0];
    if (iV === undefined) return null;
    while (iV !== undefined && !daVanh.has(iV)) {
      daVanh.add(iV);
      const vanh = motVanh(ds, troToi(ds[iV]!, "coedge")[0], troToi, soCua, diemCua, huong);
      if (!vanh) return null;
      ra.push(vanh.map((q) => { const [x, y] = dat(q); return { x, y }; }));
      iV = troToi(ds[iV]!, "loop").find((x) => !daVanh.has(x));
    }
  }
  return ra.length ? ra : null;
}

function motVanh(ds: BanGhi[], dau: number | undefined, troToi: (b: BanGhi, l: string) => number[], soCua: (b: BanGhi) => number[], diemCua: (b: BanGhi) => V3 | null, huong: (b: BanGhi) => O[]): V3[] | null {
  if (dau === undefined) return null;
  const vanh: V3[] = [], da = new Set<number>();
  let i = dau;
  const xa = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  while (!da.has(i)) {
    da.add(i);
    const c = ds[i]!, sau = troToi(c, "coedge")[0], iC = troToi(c, "edge")[0];
    if (iC === undefined || sau === undefined) return null;
    const canh = ds[iC]!, dinh = troToi(canh, "vertex"), iD = troToi(canh, "curve")[0];
    if (!dinh.length || iD === undefined) return null;
    const lay = (k: number) => { const p = troToi(ds[k]!, "point")[0]; return p === undefined ? null : diemCua(ds[p]!); };
    const a = lay(dinh[0]!), b = lay(dinh[1] ?? dinh[0]!);
    if (!a || !b) return null;
    const doan = canhThanhDiem(ds[iD]!, a, b, huong(canh).at(-1) === "reversed", soCua);
    if (!doan) return null;
    if (huong(c).at(-1) === "reversed") doan.reverse();
    const cuoi = vanh.at(-1);
    if (cuoi && xa(cuoi, doan[0]!) > 1e-6 * Math.max(1, xa(doan[0]!, doan.at(-1)!))) return null;
    vanh.push(...(cuoi ? doan.slice(1) : doan));
    i = sau;
  }
  if (i !== dau || vanh.length < 4 || xa(vanh[0]!, vanh.at(-1)!) > 1e-6 * Math.max(1, xa(vanh[0]!, vanh[1]!))) return null;
  vanh.pop();
  return vanh;
}

/** Điểm từ a tới b dọc theo đường; `nguoc` = cạnh đi ngược chiều tham số của đường. */
function canhThanhDiem(d: BanGhi, a: V3, b: V3, nguoc: boolean, soCua: (b: BanGhi) => number[]): V3[] | null {
  if (d.ten.startsWith("straight")) return [a, b];
  if (!d.ten.startsWith("ellipse")) return null;
  // tâm (3), pháp tuyến (3), bán trục lớn (3), tỷ lệ; đời mới có thêm số phụ ở đầu → lấy bộ đầu tiên hợp lý
  const s = soCua(d);
  for (let g = 0; g + 10 <= s.length && g < 3; g++) {
    const [tam, n, u, tl] = [s.slice(g, g + 3) as V3, s.slice(g + 3, g + 6) as V3, s.slice(g + 6, g + 9) as V3, s[g + 9]!];
    const r = Math.hypot(...u);
    if (Math.abs(Math.hypot(...n) - 1) > 1e-6 || r <= 0 || tl <= 0 || tl > 1 + 1e-9 || Math.abs(n[0] * u[0] + n[1] * u[1] + n[2] * u[2]) > 1e-6 * r) continue;
    const w: V3 = [(n[1] * u[2] - n[2] * u[1]) * tl, (n[2] * u[0] - n[0] * u[2]) * tl, (n[0] * u[1] - n[1] * u[0]) * tl];
    const r2 = r * tl;
    const tai = (t: number): V3 => [0, 1, 2].map((k) => tam[k]! + Math.cos(t) * u[k]! + Math.sin(t) * w[k]!) as V3;
    const goc = (p: V3) => {
      const q = [p[0] - tam[0], p[1] - tam[1], p[2] - tam[2]];
      return Math.atan2((q[0]! * w[0] + q[1]! * w[1] + q[2]! * w[2]) / (r2 * r2), (q[0]! * u[0] + q[1]! * u[1] + q[2]! * u[2]) / (r * r));
    };
    const khop = (p: V3) => { const q = tai(goc(p)); return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) <= 1e-6 * Math.max(1, r); };
    if (!khop(a) || !khop(b)) return null;
    const t0 = goc(a);
    let quet = goc(b) - t0;
    const kin = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-9 * Math.max(1, r);
    if (nguoc) { if (quet >= 0 || kin) quet = kin ? -2 * Math.PI : quet - 2 * Math.PI; }
    else if (quet <= 0 || kin) quet = kin ? 2 * Math.PI : quet + 2 * Math.PI;
    const m = Math.max(2, Math.ceil(Math.abs(quet) / (Math.PI / 60))), kq: V3[] = [a];
    for (let k = 1; k < m; k++) kq.push(tai(t0 + (quet * k) / m));
    kq.push(b);
    return kq;
  }
  return null;
}
