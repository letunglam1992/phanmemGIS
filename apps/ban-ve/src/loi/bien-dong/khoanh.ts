/**
 * So chỉ số thực vật (NDVI) hai mốc ảnh và khoanh vùng thay đổi. Chỉ để gợi ý chỗ cần kiểm tra.
 * Mỗi mốc ghép từ vài ngày ít mây: ở từng điểm ảnh lấy ngày có NDVI đứng giữa, nên mây, sương bỏ sót ít làm sai.
 */
import type { ToaDo } from "../kieu";
import type { Khung } from "./sentinel";

/** Lớp phân loại SCL không dùng được: không có ảnh, lỗi, bóng mây, mây vừa, mây dày, mây ti, tuyết. */
const BO = new Set([0, 1, 3, 8, 9, 10, 11]);
export const dungDuoc = (scl: number) => !BO.has(scl);
const NUOC = 6;

export interface Luot { do: Uint16Array; can: Uint16Array; scl: Uint16Array }
export interface Moc {
  /** −10000…10000; KHONG = không có ngày nào quang mây */
  ndvi: Int16Array;
  do: Uint16Array;
  can: Uint16Array;
  nuoc: Uint8Array;
  /** số ngày dùng được ở từng điểm */
  so: Uint8Array;
}
export const KHONG = -32768;

export function ghepMoc(ds: Luot[], n: number): Moc {
  const m: Moc = { ndvi: new Int16Array(n).fill(KHONG), do: new Uint16Array(n), can: new Uint16Array(n), nuoc: new Uint8Array(n), so: new Uint8Array(n) };
  const gt = new Float64Array(ds.length), vt = new Int32Array(ds.length);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < ds.length; j++) {
      const l = ds[j]!, a = l.do[i]!, b = l.can[i]!;
      if (!dungDuoc(l.scl[i]!) || a + b <= 0) continue;
      const v = (b - a) / (b + a);
      let k = s++;
      for (; k > 0 && gt[k - 1]! > v; k--) (gt[k] = gt[k - 1]!), (vt[k] = vt[k - 1]!);
      (gt[k] = v), (vt[k] = j);
    }
    m.so[i] = s;
    if (!s) continue;
    // số ngày chẵn: lấy giá trị cao hơn trong hai giá trị giữa (mây mỏng luôn kéo NDVI xuống)
    const g = s >> 1, l = ds[vt[g]!]!;
    m.ndvi[i] = Math.round(gt[g]! * 10000);
    m.do[i] = l.do[i]!;
    m.can[i] = l.can[i]!;
    m.nuoc[i] = l.scl[i]! === NUOC ? 1 : 0;
  }
  return m;
}

/** Điểm ảnh có tâm nằm trong các vùng (tọa độ UTM), theo quy tắc chẵn lẻ. */
export function matNa(vung: ToaDo[][][], k: Khung): Uint8Array {
  const rong = (k[2] - k[0]) / 10, cao = (k[3] - k[1]) / 10, ra = new Uint8Array(rong * cao);
  for (const phan of vung) {
    const cat: number[][] = Array.from({ length: cao }, () => []);
    for (const v of phan)
      for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
        const [xa, ya] = v[j]!, [xb, yb] = v[i]!;
        if (ya === yb) continue;
        const r0 = Math.max(0, Math.ceil((k[3] - Math.max(ya, yb)) / 10 - 0.5)), r1 = Math.min(cao - 1, Math.floor((k[3] - Math.min(ya, yb)) / 10 - 0.5));
        for (let r = r0; r <= r1; r++) {
          const y = k[3] - r * 10 - 5;
          if (ya > y !== yb > y) cat[r]!.push(xa + ((y - ya) * (xb - xa)) / (yb - ya));
        }
      }
    for (let r = 0; r < cao; r++) {
      const c = cat[r]!.sort((a, b) => a - b);
      for (let q = 0; q + 1 < c.length; q += 2)
        for (let x = Math.max(0, Math.ceil((c[q]! - k[0]) / 10 - 0.5)); x < rong && k[0] + x * 10 + 5 < c[q + 1]!; x++) ra[r * rong + x] = 1;
    }
  }
  return ra;
}

export type LoaiDoi = "giam" | "tang" | "ngap" | "can";
export const TEN_LOAI: Record<LoaiDoi, string> = { giam: "Giảm thực vật", tang: "Tăng thực vật", ngap: "Thành mặt nước", can: "Hết mặt nước" };
export const MAU_LOAI: Record<LoaiDoi, string> = { giam: "#e53935", tang: "#43a047", ngap: "#1e88e5", can: "#fb8c00" };
export interface VungDoi { loai: LoaiDoi; phan: { ngoai: ToaDo[]; lo: ToaDo[][] }; soO: number; truoc: number; sau: number }
export interface KetQuaKhoanh { vung: VungDoi[]; oTrong: number; oSo: number; /** điểm chỉ có một ngày dùng được ở ít nhất một mốc */ oMotNgay: number }

/** `nguong`: mức chênh NDVI (0…1). `toiThieu`: số điểm ảnh 10 × 10 m nhỏ nhất của một vùng. */
export function khoanhVung(a: Moc, b: Moc, trong: Uint8Array, k: Khung, nguong: number, toiThieu: number): KetQuaKhoanh {
  const w = (k[2] - k[0]) / 10, h = (k[3] - k[1]) / 10, n = w * h, ng = Math.round(nguong * 10000);
  const tho = new Uint8Array(n), LOAI: LoaiDoi[] = ["giam", "tang", "ngap", "can"];
  let oTrong = 0, oSo = 0, oMotNgay = 0;
  for (let i = 0; i < n; i++) {
    if (!trong[i]) continue;
    oTrong++;
    const x = a.ndvi[i]!, y = b.ndvi[i]!;
    if (x === KHONG || y === KHONG) continue;
    oSo++;
    if (a.so[i] === 1 || b.so[i] === 1) oMotNgay++;
    if (Math.abs(x - y) < ng) continue;
    tho[i] = a.nuoc[i] !== b.nuoc[i] ? (b.nuoc[i] ? 3 : 4) : a.nuoc[i] ? 0 : x > y ? 1 : 2;
  }
  // bỏ điểm lẻ: giữ nhãn khi có ít nhất 5 trong 9 điểm quanh nó cùng nhãn; điểm trống được 5 điểm vây quanh thì lấp
  const nhan = new Uint8Array(n), dem = new Uint8Array(5);
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      const i = r * w + c;
      if (!trong[i]) continue;
      dem.fill(0);
      for (let y = Math.max(0, r - 1); y <= Math.min(h - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(w - 1, c + 1); x++) dem[tho[y * w + x]!]!++;
      for (let t = 1; t <= 4; t++) if (dem[t]! >= 5) nhan[i] = t;
    }
  const cum = new Int32Array(n), cho = new Int32Array(n), vung: VungDoi[] = [];
  let so = 0;
  for (let s = 0; s < n; s++) {
    if (!nhan[s] || cum[s]) continue;
    const t = nhan[s]!;
    let dau = 0, cuoi = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, tong1 = 0, tong2 = 0, co = 0;
    cum[s] = ++so;
    cho[cuoi++] = s;
    while (dau < cuoi) {
      const i = cho[dau++]!, x = i % w, y = (i / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (a.ndvi[i] !== KHONG && b.ndvi[i] !== KHONG) (tong1 += a.ndvi[i]!), (tong2 += b.ndvi[i]!), co++;
      const them = (j: number) => { if (nhan[j] === t && !cum[j]) (cum[j] = so), (cho[cuoi++] = j); };
      if (x) them(i - 1);
      if (x < w - 1) them(i + 1);
      if (y) them(i - w);
      if (y < h - 1) them(i + w);
    }
    if (cuoi < toiThieu || !co) continue;
    vung.push({ loai: LOAI[t - 1]!, soO: cuoi, truoc: tong1 / co / 10000, sau: tong2 / co / 10000, phan: vienCum(cum, so, w, x0, y0, x1, y1, k) });
  }
  return { vung: vung.sort((x, y) => y.soO - x.soO), oTrong, oSo, oMotNgay };
}

/** Viền của một cụm theo cạnh điểm ảnh: vùng nằm bên phải hướng đi; chỗ chạm góc tách thành hai vành nên vành không tự cắt. */
function vienCum(cum: Int32Array, so: number, w: number, x0: number, y0: number, x1: number, y1: number, k: Khung): { ngoai: ToaDo[]; lo: ToaDo[][] } {
  const W = w + 1, di = new Map<number, number[]>(), co = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && cum[y * w + x] === so;
  const them = (a: number, b: number) => void (di.get(a)?.push(b) ?? di.set(a, [b]));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (!co(x, y)) continue;
      const g = y * W + x;
      if (!co(x, y - 1)) them(g, g + 1);
      if (!co(x + 1, y)) them(g + 1, g + 1 + W);
      if (!co(x, y + 1)) them(g + 1 + W, g + W);
      if (!co(x - 1, y)) them(g + W, g);
    }
  const vanh: number[][] = [];
  for (const [dau] of di) {
    while (di.get(dau)?.length) {
      const v = [dau];
      let truoc = dau, nay = di.get(dau)!.pop()!;
      while (nay !== dau) {
        v.push(nay);
        const ds = di.get(nay)!, huong = nay - truoc;
        // ở góc có hai lối: rẽ trái, bám theo cùng một khoảng trống, nên lỗ và vành ngoài tách riêng
        const trai = huong === 1 ? -W : huong === W ? 1 : huong === -1 ? W : -1, q = ds.length > 1 ? Math.max(0, ds.indexOf(nay + trai)) : 0;
        truoc = nay;
        nay = ds.splice(q, 1)[0]!;
      }
      vanh.push(v);
    }
  }
  const T = (g: number): ToaDo => [k[0] + (g % W) * 10, k[3] - Math.floor(g / W) * 10];
  const gon = (v: number[]) => v.filter((p, i) => p - v[(i + v.length - 1) % v.length]! !== v[(i + 1) % v.length]! - p).map(T);
  const dt = (v: ToaDo[]) => Math.abs(v.reduce((s, p, i) => { const q = v[(i + 1) % v.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
  const ds = vanh.map(gon).sort((p, q) => dt(q) - dt(p));
  return { ngoai: ds[0]!, lo: ds.slice(1) };
}
