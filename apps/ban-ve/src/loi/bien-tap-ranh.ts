/**
 * Lệnh biên tập làm trực tiếp trên ranh thửa: giữ ranh chung khi dời, xoay; cắt, kéo dài vùng; kéo giãn; sao chép dãy; chép thuộc tính.
 * Hàm thuần, tọa độ phẳng của lớp (mét). Đỉnh không đổi giữ đúng tọa độ gốc; không làm được thì ném LoiBienTap kèm lý do.
 */
import Polygonizer from "jsts/org/locationtech/jts/operation/polygonize/Polygonizer.js";
import { bienHinh, cham, cheo, cong, dv, ganNhat, giaoDoan, kc, LoiBienTap, trai, tru, type Doan, type PhepBien } from "./bien-tap";
import { doiVanh, hinhTuPhan, khungBao, moiToaDo, taoId, vanhCua, type DoiTuong, type ToaDo } from "./kieu";
import { boDinhTrung } from "./sua-dinh";
import { cacPhan, dungHinh, hopHinh, khoangCachHinh, loiHinh, tachVung, truHinh, type Hinh } from "./phan-tich/hinh-hoc";

/** Hai đỉnh, đỉnh và cạnh cách nhau không quá mức này là trùng (m). */
const SAI = 1e-3;
type Khung = [number, number, number, number];
const khungCua = (d: DoiTuong): Khung => khungBao(moiToaDo(d))! as Khung;
const cham2 = (a: Khung, b: Khung, e = SAI) => a[0] <= b[2] + e && a[2] >= b[0] - e && a[1] <= b[3] + e && a[3] >= b[1] - e;
const hopKhung = (ds: Khung[]): Khung => ds.reduce((k, x) => [Math.min(k[0], x[0]), Math.min(k[1], x[1]), Math.max(k[2], x[2]), Math.max(k[3], x[3])], [Infinity, Infinity, -Infinity, -Infinity]);

/** Tập điểm xếp theo trục Đông để hỏi nhanh các điểm trong một khung. */
function xepDiem<T extends { p: ToaDo }>(ds: T[]) {
  const s = [...ds].sort((a, b) => a.p[0] - b.p[0]);
  return (k: Khung): T[] => {
    let lo = 0, hi = s.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (s[m]!.p[0] < k[0]) lo = m + 1; else hi = m; }
    const ra: T[] = [];
    for (let i = lo; i < s.length && s[i]!.p[0] <= k[2]; i++) if (s[i]!.p[1] >= k[1] && s[i]!.p[1] <= k[3]) ra.push(s[i]!);
    return ra;
  };
}
const khungDoan = (a: ToaDo, b: ToaDo): Khung => [Math.min(a[0], b[0]) - SAI, Math.min(a[1], b[1]) - SAI, Math.max(a[0], b[0]) + SAI, Math.max(a[1], b[1]) + SAI];
/** Chèn vào cạnh các điểm nằm trên cạnh mà đối tượng chưa có đỉnh ở đó (hình không đổi). */
function chenDinh(d: DoiTuong, hoi: (k: Khung) => { p: ToaDo }[]): DoiTuong {
  if (d.loai !== "vung" && d.loai !== "duong") return d;
  let co = false;
  const r = doiVanh(d, (v) => {
    const ra: ToaDo[] = [], n = v.length;
    for (let i = 0; i < n; i++) {
      const a = v[i]!, b = v[(i + 1) % n]!;
      ra.push(a);
      if (i === n - 1 && d.loai === "duong") break;
      const h = tru(b, a), l2 = cham(h, h);
      if (!l2) continue;
      const tim = hoi(khungDoan(a, b)).flatMap(({ p }) => { const t = cham(tru(p, a), h) / l2; return kc(p, a) > SAI && kc(p, b) > SAI && t > 0 && t < 1 && kc(cong(a, h, t), p) <= SAI ? [{ t, p }] : []; }).sort((x, y) => x.t - y.t);
      for (const x of tim) if (kc(ra[ra.length - 1]!, x.p) > SAI) (co = true), ra.push([x.p[0], x.p[1]]);
    }
    return ra;
  });
  return co ? r : d;
}

/* ---------------------------------------------------------------- giữ ranh chung */
/**
 * Biến hình các đối tượng `chon` và kéo theo phần ranh chung của đối tượng bên trong cùng lớp: mọi đỉnh của thửa bên nằm trên ranh thửa
 * được chọn đi theo đúng phép biến hình; cạnh nối ra phía ngoài co giãn theo. Trả về mọi đối tượng đã đổi.
 */
export function bienGiuRanh(ds: DoiTuong[], chon: ReadonlySet<string>, ph: PhepBien): Map<string, DoiTuong> {
  const ra = new Map<string, DoiTuong>(), goc = ds.filter((d) => chon.has(d.id));
  if (!goc.length) return ra;
  const dinh: { p: ToaDo; q: ToaDo }[] = [], canh: Doan[] = [], khungs = goc.map(khungCua);
  for (const d of goc) {
    const m = bienHinh(d, ph), vs = vanhCua(d), vm = vanhCua(m);
    ra.set(d.id, m);
    vs.forEach((v, k) => v.forEach((p, i) => {
      dinh.push({ p, q: vm[k]![i]! });
      if ((d.loai === "vung" || d.loai === "duong") && (d.loai === "vung" || i < v.length - 1)) canh.push([p, v[(i + 1) % v.length]!]);
    }));
  }
  const K = hopKhung(khungs), ben = ds.filter((d) => !chon.has(d.id) && d.loai !== "chu" && cham2(khungCua(d), K));
  if (!ben.length) return ra;
  const hoiDinh = xepDiem(dinh), KB = hopKhung(ben.map(khungCua));
  // đỉnh của mọi thửa quanh đó: chèn vào thửa bên để ranh giữa hai thửa bên vẫn khít khi một đầu cạnh bị kéo đi
  const hoiMoi = xepDiem([...dinh, ...ds.filter((d) => !chon.has(d.id) && d.loai === "vung" && cham2(khungCua(d), KB)).flatMap((d) => [...moiToaDo(d)].map((p) => ({ p })))]);
  const f = (p: ToaDo) => bienHinh({ id: "", loai: "diem", toaDo: [p], thuocTinh: {} }, ph).toaDo[0]!;
  // cạnh của thửa được chọn, tra theo ô lưới
  const o = Math.max(1, Math.max(K[2] - K[0], K[3] - K[1]) / 200), luoi = new Map<string, Doan[]>();
  for (const c of canh) {
    const k = khungDoan(...c);
    for (let x = Math.floor(k[0] / o); x <= Math.floor(k[2] / o); x++) for (let y = Math.floor(k[1] / o); y <= Math.floor(k[3] / o); y++) { const m = `${x},${y}`, a = luoi.get(m); if (a) a.push(c); else luoi.set(m, [c]); }
  }
  const doi = (p: ToaDo): ToaDo | null => {
    const t = hoiDinh([p[0] - SAI, p[1] - SAI, p[0] + SAI, p[1] + SAI]).find((x) => kc(x.p, p) <= SAI);
    if (t) return [t.q[0], t.q[1]];
    return luoi.get(`${Math.floor(p[0] / o)},${Math.floor(p[1] / o)}`)?.some((c) => ganNhat(c, p).d <= SAI) ? f(p) : null;
  };
  for (const d of ben) {
    let co = false;
    const coDinh = [...moiToaDo(chenDinh(d, hoiDinh))].some((p) => doi(p));
    if (!coDinh) continue;
    const r = doiVanh(chenDinh(d, hoiMoi), (v) => { const m = v.map((p) => { const q = doi(p); if (q) co = true; return q ?? p; }); return boDinhTrung(m, 1e-6, d.loai === "vung"); });
    if (co) ra.set(d.id, r);
  }
  return ra;
}

/* ---------------------------------------------------------------- cắt, kéo dài vùng */
interface CucBo { g: Hinh; o: ToaDo; ve(v: ToaDo[]): ToaDo[]; gocCo(p: ToaDo): boolean }
function cucBo(d: DoiTuong, them: ToaDo[] = []): CucBo {
  const o: ToaDo = [d.toaDo[0]![0], d.toaDo[0]![1]], g = dungHinh(doiVanh(d, (v) => v.map((p) => tru(p, o))));
  if (!g || loiHinh(g)) throw new LoiBienTap(`"${d.nhan ?? "Vùng không nhãn"}" đang tự cắt hoặc hỏng, sửa trước khi cắt, kéo dài.`);
  const khoa = (p: ToaDo) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`, m = new Map<string, ToaDo>();
  for (const p of [...them, ...moiToaDo(d)]) m.set(khoa(tru(p, o)), p);
  return { g, o, ve: (v) => v.map((p): ToaDo => { const q = m.get(khoa(p)); return q ? [q[0], q[1]] : cong(p, o); }), gocCo: (p) => m.has(khoa(p)) };
}
/** Bỏ các đỉnh thẳng hàng do phép cắt sinh ra; `giu`: đỉnh phải để nguyên. */
function boThangHang(v: ToaDo[], giu: (p: ToaDo) => boolean): ToaDo[] {
  let r = v;
  for (let i = 0; i < r.length && r.length > 3; ) {
    const a = r[(i - 1 + r.length) % r.length]!, b = r[i]!, c = r[(i + 1) % r.length]!, l = kc(a, c);
    if (!giu(b) && l > 1e-9 && Math.abs(cheo(tru(c, a), tru(b, a))) / l < 1e-5 && cham(tru(b, a), tru(c, b)) > 0) r = r.filter((_, j) => j !== i);
    else i++;
  }
  return r;
}
/** Các mặt khép kín tạo bởi các đoạn (tọa độ cục bộ). */
function cacMat(doan: Doan[]): Hinh[] {
  const p = new Polygonizer() as unknown as { add(g: Hinh): void; getPolygons(): { toArray(): Hinh[] } };
  p.add(hopHinh(doan.filter(([a, b]) => kc(a, b) > 1e-9).map(([a, b]) => dungHinh({ id: "", loai: "duong", toaDo: [a, b], thuocTinh: {} })!)));
  return p.getPolygons().toArray();
}
const canhVanh = (d: DoiTuong): Doan[] => vanhCua(d).flatMap((v) => v.map((p, i): Doan => [p, v[(i + 1) % v.length]!]));
const TOI_DA_BIEN = 20_000;
/** Đường quanh vùng, về tọa độ cục bộ; bỏ đoạn chạy trùng ranh của chính vùng (ranh chung với thửa bên). */
function locBien(bien: Doan[], k: Khung, ranh: Doan[], o: ToaDo): Doan[] {
  const gan = bien.filter(([a, b]) => cham2(khungDoan(a, b), k));
  if (gan.length > TOI_DA_BIEN) throw new LoiBienTap("Quá nhiều đường quanh vùng này. Ẩn bớt lớp rồi làm lại.");
  const trung = (a: ToaDo, b: ToaDo) => ranh.some((r) => ganNhat(r, a).d <= SAI && ganNhat(r, b).d <= SAI);
  return gan.filter(([a, b]) => !trung(a, b)).map(([a, b]): Doan => [tru(a, o), tru(b, o)]);
}
/** Mặt nằm trong vùng. Phần còn lại, phần kéo dài ghép từ các mặt này: chung nút nên không sinh khe, gai. */
const trongVung = (m: Hinh, g: Hinh) => truHinh(m, g).getArea() < Math.min(0.005, m.getArea() / 2);
const diemHinh = (p: ToaDo) => dungHinh({ id: "", loai: "diem", toaDo: [p], thuocTinh: {} })!;

/** Đầu đường vừa chạm ranh (sai số làm tròn) thì cho lố ra 5 mm để chắc chắn cắt qua ranh. */
const lo = (c: Doan, ranh: Doan[]): Doan => {
  const h = dv(tru(c[1], c[0])), ra = (p: ToaDo, k: number) => (ranh.some((r) => ganNhat(r, p).d <= SAI) ? cong(p, h, k * 5e-3) : p);
  return [ra(c[0], -1), ra(c[1], 1)];
};
/** Cắt bỏ phần vùng ở chỗ bấm, giới hạn bởi các đường cắt ngang vùng. Mỗi phần còn lại là một vùng; phần lớn nhất giữ id cũ. */
export function catVung(d: DoiTuong, p: ToaDo, bien: Doan[]): DoiTuong[] {
  const b = cucBo(d), ranh = canhVanh(d), ranhO = ranh.map(([x, y]): Doan => [tru(x, b.o), tru(y, b.o)]), cat = locBien(bien, khungCua(d), ranh, b.o).filter(([x, y]) => kc(x, y) > SAI).map((c) => lo(c, ranhO)), S = b.g.getArea(), q = diemHinh(tru(p, b.o));
  const nho = cacMat([...ranhO, ...cat]).filter((m) => trongVung(m, b.g)), mat = nho.filter((m) => m.getArea() > 0.01);
  if (mat.length < 2) throw new LoiBienTap("Không có đường đang hiện nào cắt ngang hẳn qua vùng này nên không có chỗ để cắt.");
  const bo = mat.reduce((a, m) => (khoangCachHinh(m, q) < khoangCachHinh(a, q) - 1e-9 ? m : a));
  const con = cacPhan(hopHinh(nho.filter((m) => m !== bo)), "Polygon").filter((x) => x.getArea() > 0.01);
  if (!con.length || Math.abs(con.reduce((s, x) => s + x.getArea(), 0) + bo.getArea() - S) > 0.02) throw new LoiBienTap("Tổng diện tích sau khi cắt không khớp vùng gốc nên không cắt. Thử dùng Tách thửa.");
  return con.sort((x, y) => y.getArea() - x.getArea()).map((x, i) => {
    const t = tachVung(x)!, sach = (v: ToaDo[]) => b.ve(boThangHang(v, b.gocCo));
    const { lo: _l, phanThem: _p, ...d0 } = d;
    return { ...d0, id: i ? taoId() : d.id, ...hinhTuPhan([{ ngoai: sach(t.ngoai), lo: t.lo.map(sach) }]) };
  });
}
/** Kéo cạnh gần chỗ bấm ra tới đường gần nhất: hai cạnh kề kéo dài theo hướng của chúng, phần mới khép theo đúng đường gặp phải. */
export function keoDaiVung(d: DoiTuong, p: ToaDo, bien: Doan[]): DoiTuong {
  const vs = vanhCua(d), gan = vs.map((v, k) => ({ k, ...ganNhat(v, p, true) })).reduce((a, x) => (x.d < a.d ? x : a)), v = vs[gan.k]!, n = v.length;
  // cạnh gồm nhiều đoạn thẳng hàng tính là một cạnh
  const thang = (a: ToaDo, b: ToaDo, c: ToaDo) => Math.abs(cheo(dv(tru(b, a)), dv(tru(c, b)))) < 1e-4 && cham(tru(b, a), tru(c, b)) > 0;
  let i = gan.i, j = (gan.i + 1) % n;
  for (let s = 0; s < n && thang(v[(i - 1 + n) % n]!, v[i]!, v[(i + 1) % n]!); s++) i = (i - 1 + n) % n;
  for (let s = 0; s < n && thang(v[(j - 1 + n) % n]!, v[j]!, v[(j + 1) % n]!); s++) j = (j + 1) % n;
  const A = v[i]!, B = v[j]!, A0 = v[(i - 1 + n) % n]!, B0 = v[(j + 1) % n]!, b = cucBo(d), ranh = canhVanh(d), moi = [...bien, ...ranh.filter((c) => !c.includes(A) && !c.includes(B))];
  const toi = (a: ToaDo, m: ToaDo): ToaDo => {
    const l = kc(a, m);
    let tot: { s: number; q: ToaDo } | null = null;
    for (const [c, e] of moi) { const g = giaoDoan(a, m, c, e); if (g && (g.s - 1) * l > SAI && (!tot || g.s < tot.s)) tot = g; }
    if (!tot) throw new LoiBienTap("Phía trước cạnh này không có đường nào đang hiện trong khung nhìn để kéo tới. Bấm gần giữa cạnh cần kéo.");
    return tot.q;
  };
  const HA = toi(A0, A), HB = toi(B0, B), x = giaoDoan(A, HA, B, HB);
  if (x && x.s > 1e-9 && x.s < 1 - 1e-9) throw new LoiBienTap("Hai cạnh bên gặp nhau trước khi tới đường phía trước nên không kéo dài được cạnh này.");
  const L = (a: ToaDo) => tru(a, b.o), giua = cong(A, tru(B, A), 0.5), u = trai(dv(tru(B, A))), ngoai = [1, -1].map((k) => L(cong(giua, u, k * 2e-3))).find((q) => khoangCachHinh(diemHinh(q), b.g) > 1e-4);
  if (!ngoai) throw new LoiBienTap("Cạnh này nằm sát phần khác của vùng, không kéo dài được.");
  const k0 = khungCua({ ...d, loai: "duong", toaDo: [A, B, HA, HB], lo: undefined, phanThem: undefined }), noi = Math.max(k0[2] - k0[0], k0[3] - k0[1]) * 2 + 10, K: Khung = [k0[0] - noi, k0[1] - noi, k0[2] + noi, k0[3] + noi];
  // tách các đường tại đúng điểm chạm để hai cạnh kéo dài nối liền với đường phía trước
  const chia = (ds: Doan[], q: ToaDo) => ds.flatMap((c): Doan[] => (ganNhat(c, q).d <= 1e-4 && kc(c[0], q) > 1e-9 && kc(c[1], q) > 1e-9 ? [[c[0], q], [q, c[1]]] : [c]));
  const mat = cacMat([...chia(chia([...ranh.map(([c, e]): Doan => [L(c), L(e)]), ...locBien(bien, K, ranh, b.o)], L(HA)), L(HB)), [L(A), L(HA)], [L(B), L(HB)]]), trong = mat.filter((m) => trongVung(m, b.g)), qn = diemHinh(ngoai), them = mat.find((m) => khoangCachHinh(m, qn) < 1e-9);
  if (!them || truHinh(them, b.g).getArea() < them.getArea() - 0.01) throw new LoiBienTap("Các đường phía trước không nối liền nhau nên không khép được phần kéo dài.");
  if (Math.abs(trong.reduce((s, m) => s + m.getArea(), 0) - b.g.getArea()) > 0.01) throw new LoiBienTap("Không khép được phần kéo dài với vùng gốc.");
  const hop = cacPhan(hopHinh([...trong, them]), "Polygon").map((g) => tachVung(g)!), m = cucBo(d, bien.flat().filter((q) => cham2([q[0], q[1], q[0], q[1]], K)));
  const boc = (r: ToaDo[]) => m.ve(boThangHang(r, (q) => b.gocCo(q) && kc(q, L(A)) > 1e-4 && kc(q, L(B)) > 1e-4));
  const { lo: _l, phanThem: _p, ...d0 } = d;
  return { ...d0, ...hinhTuPhan(hop.map((r) => ({ ngoai: boc(r.ngoai), lo: r.lo.map(boc) }))) };
}

/* ---------------------------------------------------------------- kéo giãn, sao chép dãy */
/** Dời mọi đỉnh nằm trong khung a–b (hệ của lớp) một đoạn `v`; thửa hai bên ranh cùng đổi nên ranh chung vẫn khít. */
export function keoGian(ds: DoiTuong[], a: ToaDo, b: ToaDo, v: ToaDo): Map<string, DoiTuong> {
  const k: Khung = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], trong = (p: ToaDo) => p[0] >= k[0] && p[0] <= k[2] && p[1] >= k[1] && p[1] <= k[3];
  if (Math.hypot(...v) < 1e-6) throw new LoiBienTap("Điểm tới trùng điểm gốc.");
  const gan = ds.filter((d) => cham2(khungCua(d), k)), dinh = gan.filter((d) => d.loai === "vung" || d.loai === "duong").flatMap((d) => [...moiToaDo(d)].filter(trong).map((p) => ({ p }))), hoi = xepDiem(dinh), ra = new Map<string, DoiTuong>();
  for (const d of gan) {
    const x = d.loai === "vung" ? chenDinh(d, hoi) : d;
    if (![...moiToaDo(x)].some(trong)) continue;
    const r = doiVanh(x, (r) => boDinhTrung(r.map((p) => (trong(p) ? cong(p, v) : p)), 1e-6, d.loai === "vung"));
    if (d.loai === "vung" && vanhCua(r).some((w) => w.length < 3)) throw new LoiBienTap(`"${d.nhan ?? "Vùng không nhãn"}" bị ép mất hình. Giảm khoảng kéo.`);
    ra.set(d.id, r);
  }
  if (!ra.size) throw new LoiBienTap("Khung không chứa đỉnh nào của lớp đang sửa.");
  return ra;
}
export const TOI_DA_BAN_SAO = 5000;
/** Bản sao thứ (cột i, hàng j) dời i × `buoc` theo hướng vẽ và j × `cachHang` về bên trái hướng đó. Không gồm bản gốc. */
export function saoChepDay(ds: DoiTuong[], buoc: ToaDo, cot: number, hang: number, cachHang: number): DoiTuong[] {
  if (!Number.isInteger(cot) || !Number.isInteger(hang) || cot < 1 || hang < 1 || cot * hang < 2) throw new LoiBienTap("Số cột, số hàng là số nguyên từ 1 và có ít nhất hai vị trí.");
  if (Math.hypot(...buoc) < 1e-6) throw new LoiBienTap("Hai điểm trùng nhau, chưa có hướng và khoảng cách cột.");
  if (hang > 1 && !cachHang) throw new LoiBienTap("Nhập khoảng cách hàng khác 0.");
  if ((cot * hang - 1) * ds.length > TOI_DA_BAN_SAO) throw new LoiBienTap(`Mỗi lần tạo tối đa ${TOI_DA_BAN_SAO.toLocaleString("vi-VN")} đối tượng.`);
  const n = trai(dv(buoc)), ra: DoiTuong[] = [];
  for (let j = 0; j < hang; j++) for (let i = 0; i < cot; i++) if (i || j) for (const d of ds) ra.push({ ...bienHinh(d, { kieu: "doi", d: [buoc[0] * i + n[0] * cachHang * j, buoc[1] * i + n[1] * cachHang * j] }), id: taoId() });
  return ra;
}

/* ---------------------------------------------------------------- chép thuộc tính */
/** Cột kỹ thuật phần mềm tự ghi cho từng hình: không cho chép. */
const COT_KY_THUAT = new Set(["chieuCao", "gocXoay", "kich_thuoc", "gop_tu", "tach_tu", "tep", "ban_ghi", "nguon", "phan"]);
export const cotChepDuoc = (d: DoiTuong) => Object.keys(d.thuocTinh).filter((c) => !COT_KY_THUAT.has(c));
/** Cột thường khác nhau ở từng thửa (diện tích, chu vi, số thứ tự, số thửa): để người dùng tự tích nếu cần. */
export const cotRieng = (c: string) => /^(dien_?tich|dt_|chu_?vi|chieu_?dai|shape_|stt$|tt$|fid$|id$|objectid|so_?thua|thua|ten$|sothua)/i.test(c);
export function chepThuocTinh(dich: DoiTuong[], nguon: DoiTuong, cot: string[], nhan: boolean): Map<string, DoiTuong> {
  if (!cot.length && !nhan) throw new LoiBienTap("Chọn ít nhất một cột để chép.");
  const them = Object.fromEntries(cot.filter((c) => c in nguon.thuocTinh).map((c) => [c, nguon.thuocTinh[c]!]));
  return new Map(dich.filter((d) => d.id !== nguon.id).map((d) => [d.id, { ...d, thuocTinh: { ...d.thuocTinh, ...them }, ...(nhan && nguon.nhan !== undefined ? { nhan: nguon.nhan } : {}) }]));
}
