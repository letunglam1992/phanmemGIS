/**
 * Lệnh biên tập bản vẽ kiểu CAD, MicroStation: hàm thuần trên tọa độ phẳng [Đông, Bắc] của lớp, đơn vị mét.
 * Chỉ các đỉnh thật sự đổi mới có số mới; đỉnh không đụng tới giữ đúng tọa độ gốc. Không làm được thì ném LoiBienTap kèm lý do.
 */
import BufferOp from "jsts/org/locationtech/jts/operation/buffer/BufferOp.js";
import BufferParameters from "jsts/org/locationtech/jts/operation/buffer/BufferParameters.js";
import { cacPhanVung, dienTichVanh, doiVanh, hinhTuPhan, moiToaDo, taoId, vanhCua, type DoiTuong, type ToaDo } from "./kieu";
import { boDinhTrung } from "./sua-dinh";
import { cacPhan, diemThuocVung, dungHinh, hopHinh, loiHinh, tachVung, type Hinh } from "./phan-tich/hinh-hoc";

export class LoiBienTap extends Error {}
export type Doan = [ToaDo, ToaDo];
const E = 1e-6;
export const tru = (a: ToaDo, b: ToaDo): ToaDo => [a[0] - b[0], a[1] - b[1]];
export const cong = (a: ToaDo, b: ToaDo, k = 1): ToaDo => [a[0] + b[0] * k, a[1] + b[1] * k];
export const kc = (a: ToaDo, b: ToaDo) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const cheo = (a: ToaDo, b: ToaDo) => a[0] * b[1] - a[1] * b[0];
export const cham = (a: ToaDo, b: ToaDo) => a[0] * b[0] + a[1] * b[1];
export const dv = (a: ToaDo): ToaDo => { const l = Math.hypot(a[0], a[1]); return [a[0] / l, a[1] / l]; };
export const trai = (a: ToaDo): ToaDo => [-a[1], a[0]];
const rad = Math.PI / 180;
/** Phương vị (độ) từ a tới b: từ hướng Bắc, theo chiều kim đồng hồ. */
export const phuongViCua = (a: ToaDo, b: ToaDo) => (Math.atan2(b[0] - a[0], b[1] - a[1]) / rad + 360) % 360;
export const diemTheoPhuongVi = (a: ToaDo, dai: number, pv: number): ToaDo => [a[0] + dai * Math.sin(pv * rad), a[1] + dai * Math.cos(pv * rad)];

/* ---------------------------------------------------------------- nhập bằng bàn phím */
/** Số kiểu Việt Nam hoặc quốc tế: có cả hai dấu thì dấu sau cùng là dấu thập phân; một dấu xuất hiện một lần là dấu thập phân. */
export function docSo(s: string): number | null {
  let t = s.trim();
  if (!/^[+-]?[\d.,]*\d[\d.,]*$/.test(t)) return null;
  const c = t.lastIndexOf(","), d = t.lastIndexOf(".");
  if (c >= 0 && d >= 0) t = c > d ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (c >= 0) t = t.split(",").length > 2 ? t.replace(/,/g, "") : t.replace(",", ".");
  else if (t.split(".").length > 2) t = t.replace(/\./g, "");
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}
/** Góc: "45,5" hoặc "45-30-15", "45°30'15\"" (độ, phút, giây). */
export function docGoc(s: string): number | null {
  const so = docSo(s);
  if (so !== null) return so;
  const m = /^([+-]?)(\d+)\s*[-°]\s*(\d+)(?:\s*[-'′]\s*(\d+(?:[.,]\d+)?)?)?\s*["″]?$/.exec(s.trim());
  if (!m || Number(m[3]) >= 60) return null;
  const g = m[4] ? Number(m[4].replace(",", ".")) : 0;
  return g >= 60 ? null : (m[1] === "-" ? -1 : 1) * (Number(m[2]) + Number(m[3]) / 60 + g / 3600);
}
export type Nhap = { kieu: "diem"; p: ToaDo } | { kieu: "so"; v: number } | { loi: string };
/**
 * "X Y" (Bắc, Đông; cách nhau bằng dấu cách hoặc ;), "@ΔX ΔY" so với điểm trước, "dài<phương vị" so với điểm trước, hoặc một số.
 */
export function docNhap(s: string, truoc: ToaDo | null): Nhap {
  const t = s.trim(), tuongDoi = t.startsWith("@"), u = tuongDoi ? t.slice(1).trim() : t;
  if (u.includes("<")) {
    const [a, b, ...du] = u.split("<"), dai = docSo(a!), pv = docGoc(b!);
    if (du.length || dai === null || pv === null) return { loi: "Nhập chiều dài<phương vị, ví dụ 25,5<90 hoặc 25,5<45-30-00." };
    return truoc ? { kieu: "diem", p: diemTheoPhuongVi(truoc, dai, pv) } : { loi: "Chưa có điểm trước để tính chiều dài và phương vị." };
  }
  const ph = u.split(/[;\s]+/).filter(Boolean).map(docSo);
  if (ph.some((x) => x === null) || !ph.length || ph.length > 2) return { loi: "Nhập X Y (Bắc, Đông), @ΔX ΔY, hoặc chiều dài<phương vị." };
  if (ph.length === 1) return tuongDoi ? { loi: "Sau @ cần hai số ΔX ΔY." } : { kieu: "so", v: ph[0]! };
  if (!tuongDoi) return { kieu: "diem", p: [ph[1]!, ph[0]!] };
  return truoc ? { kieu: "diem", p: [truoc[0] + ph[1]!, truoc[1] + ph[0]!] } : { loi: "Chưa có điểm trước để cộng ΔX ΔY." };
}
/** Khóa hướng: theo trục Bắc, Đông hoặc song song, vuông góc với cạnh vừa vẽ, lấy hướng gần con trỏ nhất. */
export function khoaHuong(truoc: ToaDo, p: ToaDo, truocNua: ToaDo | null): ToaDo {
  const v = tru(p, truoc), huong: ToaDo[] = [[0, 1], [1, 0]];
  if (truocNua && kc(truocNua, truoc) > E) { const h = dv(tru(truoc, truocNua)); huong.push(h, trai(h)); }
  const tot = huong.reduce((a, h) => (Math.abs(cham(v, h)) > Math.abs(cham(v, a)) + 1e-9 ? h : a));
  return cong(truoc, tot, cham(v, tot));
}

/* ---------------------------------------------------------------- di chuyển, xoay, thu phóng, đối xứng */
export type PhepBien = { kieu: "doi"; d: ToaDo } | { kieu: "xoay"; tam: ToaDo; goc: number } | { kieu: "ti-le"; tam: ToaDo; k: number } | { kieu: "doi-xung"; a: ToaDo; b: ToaDo };
/** `goc`: độ, dương là theo chiều kim đồng hồ (cùng chiều phương vị). Chữ không bị lật ngược khi đối xứng. */
export function bienHinh(d: DoiTuong, ph: PhepBien): DoiTuong {
  let f: (p: ToaDo) => ToaDo, xoayChu = (g: number) => g, k = 1;
  if (ph.kieu === "doi") f = (p) => cong(p, ph.d);
  else if (ph.kieu === "xoay") {
    // góc chẵn 90° dùng đúng 0, ±1 để không sinh số lẻ
    const q = ((ph.goc % 360) + 360) % 360, chan = q % 90 === 0, c = chan ? [1, 0, -1, 0][q / 90]! : Math.cos(q * rad), s = chan ? [0, 1, 0, -1][q / 90]! : Math.sin(q * rad);
    f = (p) => { const [x, y] = tru(p, ph.tam); return [ph.tam[0] + x * c + y * s, ph.tam[1] - x * s + y * c]; };
    xoayChu = (g) => g - ph.goc;
  } else if (ph.kieu === "ti-le") {
    if (!(ph.k > 0)) throw new LoiBienTap("Tỷ lệ phải lớn hơn 0.");
    k = ph.k;
    f = (p) => cong(ph.tam, tru(p, ph.tam), k);
  } else {
    if (kc(ph.a, ph.b) < E) throw new LoiBienTap("Hai điểm của trục đối xứng trùng nhau.");
    const h = dv(tru(ph.b, ph.a));
    f = (p) => { const v = tru(p, ph.a), t = cham(v, h); return [ph.a[0] + 2 * t * h[0] - v[0], ph.a[1] + 2 * t * h[1] - v[1]]; };
    xoayChu = (g) => 2 * (Math.atan2(h[1], h[0]) / rad) - g;
  }
  const r = doiVanh(d, (v) => v.map(f));
  if (d.loai !== "chu") return r;
  let g = xoayChu(Number(d.thuocTinh.gocXoay) || 0);
  if (ph.kieu === "doi-xung") g = ((((g + 90) % 180) + 180) % 180) - 90; // giữ chữ đọc xuôi
  const cao = Number(d.thuocTinh.chieuCao);
  return { ...r, thuocTinh: { ...d.thuocTinh, ...(g || "gocXoay" in d.thuocTinh ? { gocXoay: Number((((g % 360) + 360) % 360).toFixed(6)) } : {}), ...(cao > 0 && k !== 1 ? { chieuCao: cao * k } : {}) } };
}

/* ---------------------------------------------------------------- song song */
/** Đường, vùng song song cách `r` mét về phía điểm `phia`. */
export function songSong(d: DoiTuong, r: number, phia: ToaDo): DoiTuong {
  if (!(r > 0)) throw new LoiBienTap("Nhập khoảng cách song song lớn hơn 0.");
  const o = d.toaDo[0]!, cb = (p: ToaDo) => tru(p, o);
  if (d.loai === "vung") {
    const g0 = dungHinh(doiVanh(d, (v) => v.map(cb)));
    if (!g0 || loiHinh(g0)) throw new LoiBienTap("Vùng đang tự cắt hoặc hỏng, sửa trước khi tạo đường song song.");
    const ts = new (BufferParameters as unknown as new (q: number, c: number, j: number, m: number) => unknown)(8, 2, 2, 10); // góc nhọn giữ nhọn
    const g = (BufferOp.bufferOp as unknown as (g: Hinh, d: number, p: unknown) => Hinh)(g0, diemThuocVung(cb(phia), g0) ? -r : r, ts);
    const phan = cacPhan(g, "Polygon").map((x) => tachVung(x)!).filter(Boolean);
    if (!phan.length) throw new LoiBienTap("Thu vào quá sâu, vùng không còn.");
    const ve = (v: ToaDo[]) => v.map((p) => cong(p, o));
    // ranh song song không phải thửa: không mang số thửa, chủ sử dụng, diện tích theo
    return { id: taoId(), loai: "vung", thuocTinh: { nguon: `song song cách ${r} m` }, ...hinhTuPhan(phan.map((x) => ({ ngoai: ve(x.ngoai), lo: x.lo.map(ve) }))) };
  }
  if (d.loai !== "duong") throw new LoiBienTap("Chỉ tạo song song được cho đường và vùng.");
  const v = boDinhTrung(d.toaDo.map(cb), E, false), kin = v.length > 3 && kc(v[0]!, v[v.length - 1]!) <= E;
  if (v.length < 2) throw new LoiBienTap("Đường không đủ hai đỉnh khác nhau.");
  // phía: theo đoạn gần điểm bấm nhất
  const g = ganNhat(v, cb(phia)), dau = cheo(tru(v[g.i + 1]!, v[g.i]!), tru(cb(phia), v[g.i]!)) >= 0 ? 1 : -1;
  const n = v.length - 1, h = Array.from({ length: n }, (_, i) => dv(tru(v[i + 1]!, v[i]!)));
  const dich = (i: number, p: ToaDo) => cong(p, trai(h[i]!), dau * r);
  const goc = (i: number, j: number, p: ToaDo): ToaDo[] => {
    const m = cheo(h[i]!, h[j]!), a = dich(i, p), b = dich(j, p);
    if (Math.abs(m) < 1e-9) return cham(h[i]!, h[j]!) > 0 ? [a] : [a, b];
    const x = cong(a, h[i]!, cheo(tru(b, a), h[j]!) / m);
    return kc(x, p) > 10 * r ? [a, b] : [x];
  };
  const dinh: ToaDo[][] = v.map((p, i) => (i === 0 ? (kin ? goc(n - 1, 0, p) : [dich(0, p)]) : i === n ? (kin ? goc(n - 1, 0, p) : [dich(n - 1, p)]) : goc(i - 1, i, p)));
  for (let i = 0; i < n; i++) if (cham(tru(dinh[i + 1]![0]!, dinh[i]![dinh[i]!.length - 1]!), h[i]!) <= 0) throw new LoiBienTap(`Khoảng cách ${r} m quá lớn so với đoạn gấp khúc của đường (đoạn ${i + 1}).`);
  const ra = dinh.flat();
  if (kin) ra[ra.length - 1] = ra[0]!;
  return { ...d, id: taoId(), toaDo: ra.map((p) => cong(p, o)) };
}

/* ---------------------------------------------------------------- cắt, kéo dài, bẻ, bo góc */
/** Chỗ gần `p` nhất trên đường: đoạn i, vị trí t (0–1), điểm q, khoảng cách d. */
export function ganNhat(v: ToaDo[], p: ToaDo, kin = false): { i: number; t: number; q: ToaDo; d: number } {
  let tot = { i: 0, t: 0, q: v[0]!, d: Infinity };
  for (let i = 0; i < v.length - (kin ? 0 : 1); i++) {
    const a = v[i]!, h = tru(v[(i + 1) % v.length]!, a), l2 = cham(h, h), t = l2 ? Math.max(0, Math.min(1, cham(tru(p, a), h) / l2)) : 0, q = cong(a, h, t), d = kc(q, p);
    if (d < tot.d) tot = { i, t, q, d };
  }
  return tot;
}
/** Giao điểm của tia/đoạn a→b với đoạn c–d: vị trí s trên a→b (không giới hạn), u trên c–d trong [0,1]; null khi song song hoặc ngoài c–d. */
export function giaoDoan(a: ToaDo, b: ToaDo, c: ToaDo, d: ToaDo): { s: number; u: number; q: ToaDo } | null {
  const h = tru(b, a), k = tru(d, c), m = cheo(h, k), lh = Math.hypot(...h), lk = Math.hypot(...k);
  if (Math.abs(m) <= 1e-10 * lh * lk || !lh || !lk) return null;
  const w = tru(c, a), s = cheo(w, k) / m, u = cheo(w, h) / m, sai = 1e-4 / lk; // 0,1 mm
  if (u < -sai || u > 1 + sai) return null;
  return { s, u, q: Math.abs(u) <= sai ? c : Math.abs(u - 1) <= sai ? d : cong(a, h, s) };
}
export const doanCua = (d: DoiTuong): Doan[] => (d.loai === "vung" ? vanhCua(d).flatMap((v) => v.map((p, i): Doan => [p, v[(i + 1) % v.length]!])) : d.loai === "duong" ? d.toaDo.slice(1).map((p, i): Doan => [d.toaDo[i]!, p]) : []);

const phaiLaDuong = (d: DoiTuong, viec: string) => {
  if (d.loai !== "duong") throw new LoiBienTap(`Chỉ ${viec} được đường${viec === "bẻ" ? `. Vùng thì dùng "Phá hình" để đổi ranh thành đường trước, hoặc dùng Tách thửa` : " và vùng"}.`);
};
/** Mỗi điểm giao trên đường: vị trí w = chỉ số đoạn + t. */
function cacGiao(v: ToaDo[], bien: Doan[]): { w: number; q: ToaDo }[] {
  const ra: { w: number; q: ToaDo }[] = [];
  for (let i = 0; i < v.length - 1; i++) {
    const [a, b] = [v[i]!, v[i + 1]!], l = kc(a, b), [x0, x1, y0, y1] = [Math.min(a[0], b[0]) - 1e-3, Math.max(a[0], b[0]) + 1e-3, Math.min(a[1], b[1]) - 1e-3, Math.max(a[1], b[1]) + 1e-3];
    if (!l) continue;
    const thu = (c: ToaDo, d: ToaDo) => {
      if (Math.max(c[0], d[0]) < x0 || Math.min(c[0], d[0]) > x1 || Math.max(c[1], d[1]) < y0 || Math.min(c[1], d[1]) > y1) return;
      const g = giaoDoan(a, b, c, d), sai = 1e-4 / l;
      if (g && g.s >= -sai && g.s <= 1 + sai) ra.push({ w: i + Math.max(0, Math.min(1, g.s)), q: g.q });
    };
    for (const [c, d] of bien) thu(c, d);
    for (let j = 0; j < v.length - 1; j++) if (Math.abs(i - j) > 1 && !(kc(v[0]!, v[v.length - 1]!) <= E && Math.abs(i - j) === v.length - 2)) thu(v[j]!, v[j + 1]!);
  }
  return ra.sort((x, y) => x.w - y.w);
}
const daiToi = (v: ToaDo[], w: number) => { const i = Math.min(Math.floor(w), v.length - 2); let s = 0; for (let j = 0; j < i; j++) s += kc(v[j]!, v[j + 1]!); return s + kc(v[i]!, v[i + 1]!) * (w - i); };
/** Phần đường từ w0 tới w1, đầu mút lấy đúng điểm cho trước. */
const phanDuong = (v: ToaDo[], a: { w: number; q: ToaDo } | null, b: { w: number; q: ToaDo } | null): ToaDo[] => boDinhTrung([...(a ? [a.q] : []), ...v.filter((_, i) => (!a || i > a.w + 1e-9) && (!b || i < b.w - 1e-9)), ...(b ? [b.q] : [])], 1e-4, false);

/** Cắt bỏ phần đường ở chỗ bấm, giữa hai giao điểm gần nhất (hoặc tới đầu mút). Trả các phần còn lại. */
export function catDuong(d: DoiTuong, p: ToaDo, bien: Doan[]): DoiTuong[] {
  phaiLaDuong(d, "cắt");
  const v = d.toaDo, g = ganNhat(v, p), w = g.i + g.t, L = daiToi(v, v.length - 1), kin = kc(v[0]!, v[v.length - 1]!) <= E;
  const gd = cacGiao(v, bien).filter((x) => kin || (daiToi(v, x.w) > 1e-3 && daiToi(v, x.w) < L - 1e-3));
  let a = gd.filter((x) => x.w <= w).pop() ?? null, b = gd.find((x) => x.w > w) ?? null;
  if (!a && !b) throw new LoiBienTap("Đường này không giao với đường nào đang hiện nên không có chỗ để cắt.");
  let con: ToaDo[][];
  if (kin) {
    // đường khép kín: phần còn lại chạy vòng từ b về a
    a ??= gd[gd.length - 1]!, (b ??= gd[0]!);
    if (kc(a.q, b.q) <= 1e-4) throw new LoiBienTap("Đường khép kín chỉ giao tại một điểm, cần ít nhất hai giao điểm để cắt.");
    con = [a.w < b.w ? boDinhTrung([...phanDuong(v, b, null), ...phanDuong(v, null, a)], 1e-4, false) : phanDuong(v, b, a)];
  } else con = [...(a ? [phanDuong(v, null, a)] : []), ...(b ? [phanDuong(v, b, null)] : [])];
  return con.filter((x) => x.length >= 2).map((toaDo, i) => ({ ...d, id: i ? taoId() : d.id, toaDo }));
}
/** Kéo dài đầu mút gần chỗ bấm tới đường gần nhất theo hướng đoạn cuối. */
export function keoDai(d: DoiTuong, p: ToaDo, bien: Doan[]): DoiTuong {
  phaiLaDuong(d, "kéo dài");
  const v = d.toaDo, cuoi = daiToi(v, ganNhat(v, p).i + ganNhat(v, p).t) > daiToi(v, v.length - 1) / 2;
  if (kc(v[0]!, v[v.length - 1]!) <= E) throw new LoiBienTap("Đường đã khép kín, không có đầu mút để kéo dài.");
  const b = cuoi ? v[v.length - 1]! : v[0]!, a = cuoi ? [...v].reverse().find((x) => kc(x, b) > E)! : v.find((x) => kc(x, b) > E)!, l = kc(a, b);
  let tot: { s: number; q: ToaDo } | null = null;
  for (const [c, e] of bien) {
    const g = giaoDoan(a, b, c, e);
    if (g && (g.s - 1) * l > 1e-3 && (!tot || g.s < tot.s)) tot = g;
  }
  if (!tot) throw new LoiBienTap("Phía trước đầu mút này không có đường nào đang hiện trong khung nhìn để kéo tới.");
  return { ...d, toaDo: cuoi ? [...v.slice(0, -1), tot.q] : [tot.q, ...v.slice(1)] };
}
/** Bẻ đường tại điểm bấm thành hai đường. */
export function beDuong(d: DoiTuong, p: ToaDo): DoiTuong[] {
  phaiLaDuong(d, "bẻ");
  const v = d.toaDo, g = ganNhat(v, p), m = { w: g.i + g.t, q: g.d <= 1e-3 ? p : g.q }, L = daiToi(v, v.length - 1), s = daiToi(v, m.w);
  if (s < 1e-3 || s > L - 1e-3) throw new LoiBienTap("Điểm bẻ trùng đầu mút của đường.");
  return [{ ...d, toaDo: phanDuong(v, null, m) }, { ...d, id: taoId(), toaDo: phanDuong(v, m, null) }];
}
/** Bo tròn bán kính r, hoặc vát cách đỉnh r mỗi bên, tại đỉnh gần chỗ bấm nhất. */
export function boGoc(d: DoiTuong, p: ToaDo, r: number, vat: boolean): DoiTuong {
  if (!(r > 0)) throw new LoiBienTap(vat ? "Nhập khoảng vát lớn hơn 0." : "Nhập bán kính bo lớn hơn 0.");
  if (d.loai !== "duong" && d.loai !== "vung") throw new LoiBienTap("Chỉ bo góc được đường và vùng.");
  const vs = vanhCua(d), dongDau = d.loai === "duong" && d.toaDo.length > 3 && kc(d.toaDo[0]!, d.toaDo[d.toaDo.length - 1]!) <= E;
  let tot = { k: 0, i: 0, d: Infinity };
  vs.forEach((v, k) => v.forEach((q, i) => { if ((d.loai === "vung" || (i > 0 && i < v.length - 1)) && kc(q, p) < tot.d) tot = { k, i, d: kc(q, p) }; }));
  if (tot.d === Infinity) throw new LoiBienTap(dongDau ? "Không có góc ở đây." : "Đường chỉ có một đoạn, không có góc để bo.");
  return doiVanh(d, (v, k) => {
    if (k !== tot.k) return v;
    const n = v.length, i = tot.i, B = v[i]!, A = v[(i - 1 + n) % n]!, C = v[(i + 1) % n]!, h1 = dv(tru(A, B)), h2 = dv(tru(C, B));
    const goc = Math.acos(Math.max(-1, Math.min(1, cham(h1, h2))));
    if (Math.PI - goc < 1e-4) throw new LoiBienTap("Hai cạnh tại đỉnh này thẳng hàng, không có góc để bo.");
    const t = vat ? r : r / Math.tan(goc / 2), toiDa = Math.min(kc(A, B), kc(B, C));
    if (t > toiDa + 1e-9) throw new LoiBienTap(`Cạnh kề ngắn nhất dài ${toiDa.toFixed(2)} m, không đủ để ${vat ? "vát" : "bo"} (cần ${t.toFixed(2)} m). Giảm ${vat ? "khoảng vát" : "bán kính"}.`);
    const P = cong(B, h1, t), Q = cong(B, h2, t);
    const giua = vat ? [P, Q] : cungTron(cong(B, dv(cong(h1, h2)), r / Math.sin(goc / 2)), P, Q, cheo(h1, h2) > 0 ? 1 : -1);
    return boDinhTrung([...v.slice(0, i), ...giua, ...v.slice(i + 1)], 1e-6, d.loai === "vung");
  });
}

/* ---------------------------------------------------------------- cung, tròn, chữ nhật, kích thước */
/** Số đoạn để dây cung lệch cung thật không quá 2 mm. */
const soDoan = (r: number, goc: number) => Math.max(2, Math.min(720, Math.ceil(goc / (2 * Math.acos(Math.max(0, 1 - 0.002 / Math.max(r, 0.002)))))));
/** Cung tâm O từ a tới b; chieu 1: theo chiều kim đồng hồ, -1: ngược lại. Hai đầu lấy đúng a, b. */
function cungTron(O: ToaDo, a: ToaDo, b: ToaDo, chieu: 1 | -1): ToaDo[] {
  const r = kc(O, a), g0 = Math.atan2(a[1] - O[1], a[0] - O[0]);
  let g = (Math.atan2(b[1] - O[1], b[0] - O[0]) - g0) * -chieu;
  while (g <= 1e-12) g += 2 * Math.PI;
  while (g > 2 * Math.PI) g -= 2 * Math.PI;
  const n = soDoan(r, g);
  return Array.from({ length: n + 1 }, (_, i): ToaDo => (i === 0 ? a : i === n ? b : [O[0] + r * Math.cos(g0 - (chieu * g * i) / n), O[1] + r * Math.sin(g0 - (chieu * g * i) / n)]));
}
/** Cung qua ba điểm. */
export function cungBaDiem(a: ToaDo, b: ToaDo, c: ToaDo): ToaDo[] {
  const p = tru(b, a), q = tru(c, a), m = 2 * cheo(p, q);
  if (Math.abs(m) < 1e-9 * (cham(p, p) + cham(q, q))) throw new LoiBienTap("Ba điểm thẳng hàng, không dựng được cung.");
  const O: ToaDo = [a[0] + (q[1] * cham(p, p) - p[1] * cham(q, q)) / m, a[1] + (p[0] * cham(q, q) - q[0] * cham(p, p)) / m], ch = m > 0 ? -1 : 1;
  return [...cungTron(O, a, b, ch), ...cungTron(O, b, c, ch).slice(1)];
}
export function hinhTron(tam: ToaDo, r: number): ToaDo[] {
  if (!(r > 0)) throw new LoiBienTap("Bán kính phải lớn hơn 0.");
  const n = Math.max(24, soDoan(r, 2 * Math.PI));
  return Array.from({ length: n }, (_, i): ToaDo => [tam[0] + r * Math.sin((2 * Math.PI * i) / n), tam[1] + r * Math.cos((2 * Math.PI * i) / n)]);
}
/** Chữ nhật: cạnh a–b, bề rộng theo phía điểm c. `rong`: nhập số thì lấy số đó. */
export function chuNhat(a: ToaDo, b: ToaDo, c: ToaDo, rong?: number): ToaDo[] {
  if (kc(a, b) < E) throw new LoiBienTap("Hai điểm của cạnh trùng nhau.");
  const n = trai(dv(tru(b, a))), w = cham(tru(c, a), n), x = rong === undefined ? w : (w < 0 ? -1 : 1) * rong;
  if (Math.abs(x) < E) throw new LoiBienTap("Bề rộng phải lớn hơn 0.");
  return [a, b, cong(b, n, x), cong(a, n, x)];
}
export const chuDaiVn = (v: number, le = 2) => (v + 1e-7).toFixed(le).replace(".", ",");
/** Ghi kích thước a–b: đường kích thước đi qua c, hai đường gióng, chữ chiều dài. */
export function kichThuoc(a: ToaDo, b: ToaDo, c: ToaDo, cao: number): DoiTuong[] {
  const dai = kc(a, b);
  if (dai < E) throw new LoiBienTap("Hai điểm cần ghi kích thước trùng nhau.");
  if (!(cao > 0)) throw new LoiBienTap("Cỡ chữ phải lớn hơn 0.");
  const h = dv(tru(b, a)), n = trai(h), w = cham(tru(c, a), n), dau = w < 0 ? -1 : 1, A = cong(a, n, w), B = cong(b, n, w), nhom = taoId("kt"), tt = { kich_thuoc: nhom };
  const duong = (toaDo: ToaDo[]): DoiTuong => ({ id: taoId(), loai: "duong", toaDo, thuocTinh: { ...tt } });
  let g = Math.atan2(h[1], h[0]) / rad;
  if (g > 90.001 || g <= -89.999) g += g > 0 ? -180 : 180;
  const s = chuDaiVn(dai), hx: ToaDo = [Math.cos(g * rad), Math.sin(g * rad)], giua = cong(A, tru(B, A), 0.5), goc = cong(cong(giua, hx, -s.length * cao * 0.3), trai(hx), cao * 0.35);
  const gach = (p: ToaDo) => { const t = dv(cong(h, n)); return duong([cong(p, t, -cao * 0.5), cong(p, t, cao * 0.5)]); };
  return [duong([A, B]), ...(Math.abs(w) > cao ? [a, b].map((p) => duong([cong(p, n, dau * cao * 0.4), cong(p, n, w + dau * cao * 0.4)])) : []), gach(A), gach(B), { id: taoId(), loai: "chu", toaDo: [goc], nhan: s, thuocTinh: { ...tt, chieuCao: cao, gocXoay: Number(((g + 360) % 360).toFixed(6)) } }];
}

/* ---------------------------------------------------------------- nối, phá, gộp */
/** Nối các đường có đầu mút cách nhau không quá `ho` mét; khép kín thì thành vùng khi `kinThanhVung`. */
export function noiDuong(ds: DoiTuong[], ho: number, kinThanhVung: boolean): { bo: string[]; them: DoiTuong[] } {
  const con = ds.filter((d) => d.loai === "duong" && d.toaDo.length >= 2);
  if (!con.length) throw new LoiBienTap("Chọn các đường cần nối.");
  if (!(ho >= 0)) throw new LoiBienTap("Khoảng hở tối đa phải từ 0 trở lên.");
  const sai = Math.max(ho, 1e-3), bo: string[] = [], them: DoiTuong[] = [];
  while (con.length) {
    const d = con.shift()!;
    let v = d.toaDo;
    const id = [d.id];
    for (;;) {
      if (v.length > 3 && kc(v[0]!, v[v.length - 1]!) <= 1e-3) break;
      let tot: { j: number; d: number; dau: boolean; dao: boolean } | null = null;
      con.forEach((x, j) => {
        const u = x.toaDo, [p, q] = [u[0]!, u[u.length - 1]!];
        for (const [k, dau, dao] of [[kc(v[v.length - 1]!, p), false, false], [kc(v[v.length - 1]!, q), false, true], [kc(v[0]!, q), true, false], [kc(v[0]!, p), true, true]] as const) if (k <= sai && (!tot || k < tot.d)) tot = { j, d: k, dau, dao };
      });
      const t = tot as { j: number; d: number; dau: boolean; dao: boolean } | null;
      if (!t) break;
      const x = con.splice(t.j, 1)[0]!, u = t.dao ? [...x.toaDo].reverse() : x.toaDo;
      id.push(x.id);
      v = boDinhTrung(t.dau ? [...u, ...v] : [...v, ...u], 1e-3, false);
    }
    const kin = v.length > 3 && kc(v[0]!, v[v.length - 1]!) <= sai;
    if (id.length === 1 && !(kin && kinThanhVung)) continue;
    bo.push(...id);
    them.push(kin && kinThanhVung ? { ...d, loai: "vung", toaDo: kc(v[0]!, v[v.length - 1]!) <= 1e-3 ? v.slice(0, -1) : v } : { ...d, toaDo: v });
  }
  if (!bo.length) throw new LoiBienTap(`Không có hai đầu mút nào cách nhau dưới ${chuDaiVn(sai, 3)} m.`);
  return { bo, them };
}
/** Vùng → các đường ranh khép kín; đường → từng đoạn. */
export function phaHinh(d: DoiTuong): DoiTuong[] {
  const { thuocTinh, nhan } = d, moi = (toaDo: ToaDo[]): DoiTuong => ({ id: taoId(), loai: "duong", toaDo, thuocTinh: { ...thuocTinh }, ...(nhan ? { nhan } : {}) });
  if (d.loai === "vung") return vanhCua(d).map((v) => moi([...v, v[0]!]));
  if (d.loai === "duong" && d.toaDo.length > 2) return doanCua(d).map((x) => moi([...x]));
  return [d];
}
/** Gộp các vùng thành một; giữ thuộc tính của vùng đầu danh sách, đỉnh cũ giữ đúng tọa độ. */
export function gopVung(ds: DoiTuong[]): DoiTuong {
  const v = ds.filter((d) => d.loai === "vung");
  if (v.length < 2) throw new LoiBienTap("Chọn ít nhất hai vùng để gộp.");
  const o = v[0]!.toaDo[0]!, g = v.map((d) => dungHinh(doiVanh(d, (r) => r.map((p) => tru(p, o)))));
  const xau = v.find((_, i) => !g[i] || loiHinh(g[i]!));
  if (xau) throw new LoiBienTap(`"${xau.nhan ?? "Vùng không nhãn"}" đang tự cắt hoặc hỏng, sửa trước khi gộp.`);
  const khoa = (p: ToaDo) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`, goc = new Map<string, ToaDo>();
  for (const d of v) for (const p of moiToaDo(d)) goc.set(khoa(tru(p, o)), p);
  const ve = (r: ToaDo[]) => r.map((p): ToaDo => goc.get(khoa(p)) ?? cong(p, o));
  const phan = cacPhan(hopHinh(g as Hinh[]), "Polygon").map((x) => tachVung(x)!).filter(Boolean);
  const { lo: _l, phanThem: _p, ...d0 } = v[0]!;
  return { ...d0, ...hinhTuPhan(phan.map((x) => ({ ngoai: ve(x.ngoai), lo: x.lo.map(ve).filter((r) => dienTichVanh(r) > 1e-6) }))), thuocTinh: { ...d0.thuocTinh, gop_tu: v.map((d) => d.nhan ?? d.id).join("; ") } };
}
export const soPhan = (d: DoiTuong) => cacPhanVung(d).length;
