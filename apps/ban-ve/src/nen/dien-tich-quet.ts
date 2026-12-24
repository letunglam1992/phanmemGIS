/**
 * Diện tích hợp của nhiều vùng trong một ranh, tính bằng quét dải ngang, không dựng hình hợp.
 * Cắt mặt phẳng tại tung độ của mọi đỉnh: trong một dải không cạnh nào bắt đầu hay kết thúc, bề rộng phần được phủ thay đổi đều
 * theo tung độ nên bề rộng ở giữa dải × chiều cao dải là diện tích đúng; dải có hai cạnh cắt nhau thì chia đôi tiếp.
 * Hình vẽ sai (tự cắt) hoặc nhiều nghìn cạnh trùng nhau không gây lỗi như phép hợp hình của JSTS.
 */
import { khungBao, type ToaDo } from "../loi/kieu";

/** Chia đôi dải có cạnh cắt nhau tối đa ngần này lần (sai số còn lại giảm 4 lần mỗi lượt). */
const SAU = 8;
const SAI = 1e-6;

/** Phần của vành nằm trong nửa mặt phẳng dau × tọa độ[truc] ≤ dau × moc (Sutherland–Hodgman); phần ngoài dồn lên đường cắt, diện tích bên trong giữ nguyên. */
function catNua(r: ToaDo[], truc: 0 | 1, moc: number, dau: 1 | -1): ToaDo[] {
  const ra: ToaDo[] = [], trong = (p: ToaDo) => dau * p[truc] <= dau * moc;
  for (let i = 0, a = r[r.length - 1]!; i < r.length; a = r[i++]!) {
    const b = r[i]!, ta = trong(a), tb = trong(b);
    if (ta !== tb) {
      const t = (moc - a[truc]) / (b[truc] - a[truc]), c = a[1 - truc]! + t * (b[1 - truc]! - a[1 - truc]!);
      ra.push(truc ? [c, moc] : [moc, c]);
    }
    if (tb) ra.push(b);
  }
  return ra;
}
const catKhung = (r: ToaDo[], [x0, y0, x1, y1]: readonly number[]): ToaDo[] => {
  const k = khungBao(r);
  if (!k) return r;
  if (k[0]! < x0!) r = catNua(r, 0, x0!, -1);
  if (k[2]! > x1!) r = catNua(r, 0, x1!, 1);
  if (k[1]! < y0!) r = catNua(r, 1, y0!, -1);
  return k[3]! > y1! ? catNua(r, 1, y1!, 1) : r;
};

/**
 * `vung[k]`: một phần vùng [vành ngoài, ...lỗ], trong/ngoài xét chẵn–lẻ riêng từng phần.
 * `hop`: diện tích được ít nhất một vùng phủ; `cong`: tổng diện tích các vùng (chỗ chồng tính đủ số lần); cả hai chỉ tính trong `ranh`.
 */
export function dienTichQuet(vung: ToaDo[][][], ranh: ToaDo[][]): { hop: number; cong: number } {
  const khung = khungBao(ranh.flat());
  // vùng quy hoạch có thể trải ra nhiều xã: chỉ giữ phần trong khung của ranh
  return khung ? chiaO(vung, ranh, khung, 0) : { hop: 0, cong: 0 };
}
/** Nhiều đỉnh thì chia đôi khung rồi cộng: mỗi dải chỉ còn phải xét các cạnh trong ô của mình. */
const DINH_O = 3000;
function chiaO(vung: ToaDo[][][], ranh: ToaDo[][], khung: readonly number[], sau: number): { hop: number; cong: number } {
  const cat = (ds: ToaDo[][]) => ds.map((r) => catKhung(r, khung)).filter((r) => r.length > 2);
  vung = vung.map(cat).filter((p) => p.length);
  ranh = cat(ranh);
  if (!vung.length || !ranh.length) return { hop: 0, cong: 0 };
  if (sau < 14 && [...vung.flat(), ...ranh].reduce((s, r) => s + r.length, 0) > DINH_O) {
    const [a, b, c, d] = khung as [number, number, number, number], ngang = c - a > d - b, g = ngang ? (a + c) / 2 : (b + d) / 2;
    const p = chiaO(vung, ranh, ngang ? [a, b, g, d] : [a, b, c, g], sau + 1), q = chiaO(vung, ranh, ngang ? [g, b, c, d] : [a, g, c, d], sau + 1);
    return { hop: p.hop + q.hop, cong: p.cong + q.cong };
  }
  return quet(vung, ranh);
}
function quet(vung: ToaDo[][][], ranh: ToaDo[][]): { hop: number; cong: number } {
  const kr = khungBao(ranh.flat())!, kv = khungBao(vung.flat(2))!;
  // chỉ quét khoảng tung độ mà cả vùng và ranh cùng có
  const day = Math.max(kr[1], kv[1]), dinh = Math.min(kr[3], kv[3]);
  const canh: { y0: number; y1: number; x: number; m: number; k: number }[] = [], cao: number[] = [];
  if (!(dinh > day)) return { hop: 0, cong: 0 };
  const gocX = ranh[0]![0]![0];
  const them = (r: ToaDo[], k: number) => {
    for (let i = 0; i < r.length; i++) {
      let a = r[i]!, b = r[(i + 1) % r.length]!;
      if (a[1] > day && a[1] < dinh) cao.push(a[1] - day);
      if (a[1] === b[1]) continue;
      if (a[1] > b[1]) [a, b] = [b, a];
      if (b[1] <= day || a[1] >= dinh) continue;
      const m = (b[0] - a[0]) / (b[1] - a[1]);
      // x = hoành độ của cạnh tại đáy ranh (y = 0)
      canh.push({ y0: a[1] - day, y1: b[1] - day, x: a[0] - gocX - m * (a[1] - day), m, k });
    }
  };
  vung.forEach((p, k) => p.forEach((r) => them(r, k)));
  ranh.forEach((r) => them(r, -1));
  cao.push(0, dinh - day);
  const moc = Float64Array.from(cao).sort();
  canh.sort((a, b) => a.y0 - b.y0);

  const trong = new Uint8Array(vung.length);
  let dang: typeof canh = [], x = new Float64Array(1024), hop = 0, cong = 0, ke = 0;
  const xep = (y: number) => {
    if (x.length < dang.length) x = new Float64Array(dang.length * 2);
    // danh sách gần như đã đúng thứ tự từ dải trước nên chèn dần là đủ nhanh
    for (let i = 0; i < dang.length; i++) {
      const c = dang[i]!, v = c.x + c.m * y;
      let j = i;
      while (j > 0 && x[j - 1]! > v) (x[j] = x[j - 1]!), (dang[j] = dang[j - 1]!), j--;
      x[j] = v;
      dang[j] = c;
    }
  };
  const dai = (a: number, b: number, sau: number): void => {
    xep((a + b) / 2);
    if (sau < SAU)
      for (let i = 1; i < dang.length; i++) {
        const t = dang[i - 1]!, s = dang[i]!;
        if (t.x + t.m * a - s.x - s.m * a > SAI || t.x + t.m * b - s.x - s.m * b > SAI) {
          const g = (a + b) / 2;
          return dai(a, g, sau + 1), dai(g, b, sau + 1);
        }
      }
    let phu = 0, oRanh = false, h = 0, c = 0;
    for (let i = 0; i < dang.length; i++) {
      if (i && oRanh && phu) {
        const d = x[i]! - x[i - 1]!;
        (h += d), (c += d * phu);
      }
      const k = dang[i]!.k;
      if (k < 0) oRanh = !oRanh;
      else phu += (trong[k] = trong[k] ? 0 : 1) ? 1 : -1;
    }
    hop += h * (b - a);
    cong += c * (b - a);
  };
  for (let i = 1; i < moc.length; i++) {
    const a = moc[i - 1]!, b = moc[i]!;
    if (!(b > a)) continue;
    let bo = false;
    for (const c of dang) if (c.y1 <= a) bo = true;
    if (bo) dang = dang.filter((c) => c.y1 > a);
    while (ke < canh.length && canh[ke]!.y0 <= a) {
      const c = canh[ke++]!;
      if (c.y1 > a) dang.push(c);
    }
    if (dang.length > 1) dai(a, b, 0);
  }
  return { hop, cong };
}
