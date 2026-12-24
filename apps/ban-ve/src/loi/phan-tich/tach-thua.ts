/**
 * Tách một vùng: theo đường vẽ, hoặc theo diện tích cho trước (đường tách song song / vuông góc với một cạnh, dò vị trí bằng chia đôi).
 * Tính trong hệ phẳng của lớp. Đỉnh cũ giữ đúng tọa độ gốc; chỉ các giao điểm mới là số tính ra.
 */
import Polygonizer from "jsts/org/locationtech/jts/operation/polygonize/Polygonizer.js";
import InteriorPointArea from "jsts/org/locationtech/jts/algorithm/InteriorPointArea.js";
import { cacPhanVung, dienTichDoiTuong, hinhTuPhan, khungBao, moiToaDo, taoId, vanhCua, type DoiTuong, type ToaDo } from "../kieu";
import { chenDinhTrenCanh } from "../sua-dinh";
import { cacPhan, chiLay, dungHinh, giaoHinh, hopHinh, loiHinh, tachVung, trongVanhKin, truHinh, type Hinh } from "./hinh-hoc";
import { voiKichThuoc } from "./xu-ly";

export class LoiTachThua extends Error {}
export type HuongTach = "song-song" | "vuong-goc-dau" | "vuong-goc-cuoi";

type Phan = { ngoai: ToaDo[]; lo: ToaDo[][] };

function hinhGoc(d: DoiTuong): { g: Hinh; o: ToaDo; dd: DoiTuong } {
  if (d.loai !== "vung") throw new LoiTachThua("Chỉ tách được vùng (thửa).");
  const o: ToaDo = [d.toaDo[0]![0], d.toaDo[0]![1]];
  const dich = (v: ToaDo[]) => v.map(([x, y]): ToaDo => [x - o[0], y - o[1]]);
  const dd: DoiTuong = { ...d, ...hinhTuPhan(cacPhanVung(d).map((p) => ({ ngoai: dich(p.toaDo), lo: (p.lo ?? []).map(dich) }))) };
  const g = dungHinh(dd);
  if (!g || loiHinh(g)) throw new LoiTachThua('Vùng đang tự cắt hoặc hỏng — chạy "Kiểm tra lỗi hình" để sửa trước khi tách.');
  return { g, o, dd };
}

/** Phần (tọa độ cục bộ) → tọa độ của lớp: đỉnh nào trùng đỉnh gốc thì lấy đúng số gốc. */
function veGoc(phan: Phan[], d: DoiTuong, o: ToaDo): Phan[] {
  const khoa = (x: number, y: number) => `${Math.round(x * 1e5)},${Math.round(y * 1e5)}`;
  const m = new Map<string, ToaDo>();
  for (const p of moiToaDo(d)) m.set(khoa(p[0] - o[0], p[1] - o[1]), p);
  const ve = (v: ToaDo[]) => v.map(([x, y]): ToaDo => {
    const g = m.get(khoa(x, y));
    return g ? [g[0], g[1]] : [x + o[0], y + o[1]];
  }).filter((p, i, a) => !i || p[0] !== a[i - 1]![0] || p[1] !== a[i - 1]![1]);
  return phan.map((p) => ({ ngoai: ve(p.ngoai), lo: p.lo.map(ve) }));
}

const conCua = (d: DoiTuong, nhom: Phan[][]): DoiTuong[] =>
  nhom.map((ph, i) => voiKichThuoc({ id: taoId(), loai: "vung", ...hinhTuPhan(ph), nhan: `${d.nhan ?? d.thuocTinh.ten ?? "Thửa"} (${i + 1})`, thuocTinh: { ...d.thuocTinh, tach_tu: d.nhan ?? d.id } }));

/** Tách theo đường (tọa độ của lớp). Đầu đường trùng đỉnh ranh thì giữ nguyên; không thì dời ra 5 cm theo hướng đường để điểm bắt vào cạnh chắc chắn cắt qua ranh. */
export function tachTheoDuong(d: DoiTuong, duong: ToaDo[]): DoiTuong[] {
  const { g, o, dd } = hinhGoc(d);
  const v = duong.map(([x, y]): ToaDo => [x - o[0], y - o[1]]).filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1]![0], p[1] - a[i - 1]![1]) > 1e-9);
  if (v.length < 2) throw new LoiTachThua("Đường tách cần ít nhất hai điểm khác nhau.");
  const dinhRanh = [...moiToaDo(dd)];
  const keo = (a: ToaDo, b: ToaDo): ToaDo => {
    const g = dinhRanh.find((q) => Math.hypot(q[0] - b[0], q[1] - b[1]) <= 1e-6);
    if (g) return g;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [b[0] + ((b[0] - a[0]) / l) * 0.05, b[1] + ((b[1] - a[1]) / l) * 0.05];
  };
  const day: DoiTuong = { id: "", loai: "duong", toaDo: [keo(v[1]!, v[0]!), ...v.slice(1, -1), keo(v[v.length - 2]!, v[v.length - 1]!)], thuocTinh: {} };
  const canh = [...vanhCua(dd).map((r): DoiTuong => ({ id: "", loai: "duong", toaDo: [...r, r[0]!], thuocTinh: {} })), day].map((x) => dungHinh(x)!);
  const p = new Polygonizer() as unknown as { add(g: Hinh): void; getPolygons(): { toArray(): Hinh[] } };
  p.add(hopHinh(canh));
  const phanGoc = cacPhanVung(dd);
  const mat = p.getPolygons().toArray().flatMap((m) => {
    const c = (InteriorPointArea.getInteriorPoint as unknown as (g: Hinh) => { x: number; y: number } | null)(m);
    if (!c) return [];
    const t: ToaDo = [c.x, c.y], thuoc = phanGoc.findIndex((q) => trongVanhKin(t, q.toaDo) && !(q.lo ?? []).some((l) => trongVanhKin(t, l)));
    return thuoc < 0 ? [] : [{ thuoc, v: tachVung(m)!, s: m.getArea() }];
  });
  const cat = phanGoc.map((_, i) => mat.filter((m) => m.thuoc === i));
  if (!cat.some((x) => x.length > 1)) throw new LoiTachThua("Đường vẽ không cắt rời được thửa: cần đi từ ngoài ranh (hoặc từ một điểm trên ranh) qua thửa tới điểm ranh khác.");
  if (Math.abs(mat.reduce((s, m) => s + m.s, 0) - g.getArea()) > 0.001) throw new LoiTachThua("Tổng diện tích sau tách không khớp thửa gốc — không tách. Thử vẽ lại đường tách.");
  // vùng nhiều phần: các phần không bị cắt gộp thành một thửa còn lại
  const nguyen = cat.filter((x) => x.length === 1).map((x) => x[0]!.v), roi = cat.filter((x) => x.length > 1).flatMap((x) => x.sort((a, b) => b.s - a.s).map((m) => [m.v]));
  return conCua(d, [...roi, ...(nguyen.length ? [nguyen] : [])].map((x) => veGoc(x, d, o)));
}

export interface TuyChonDienTich {
  /** diện tích phần thứ nhất (m²) */
  dienTich: number;
  /** cạnh i: từ đỉnh i tới đỉnh i+1 của vành ngoài phần 1 (đếm từ 0) */
  canh: number;
  huong: HuongTach;
}

/** Tách phần có diện tích cho trước, tính từ cạnh đã chọn (song song) hoặc từ một đầu cạnh (vuông góc). */
export function tachTheoDienTich(d: DoiTuong, tc: TuyChonDienTich): { doiTuong: DoiTuong[]; saiSo: number } {
  const { g, o, dd } = hinhGoc(d);
  const S = g.getArea(), F = tc.dienTich;
  if (!(F > 0) || F >= S) throw new LoiTachThua(`Diện tích tách phải lớn hơn 0 và nhỏ hơn diện tích thửa (${S.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} m²).`);
  const v = cacPhanVung(dd)[0]!.toaDo, n = v.length, a = v[tc.canh]!, b = v[(tc.canh + 1) % n]!;
  if (!a || !b) throw new LoiTachThua("Chọn cạnh làm chuẩn.");
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l < 1e-6) throw new LoiTachThua("Cạnh đã chọn có độ dài bằng 0.");
  const u: ToaDo = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  // hướng tiến của đường tách
  let h: ToaDo;
  if (tc.huong === "song-song") {
    let s = 0;
    for (let i = 0; i < n; i++) s += v[i]![0] * v[(i + 1) % n]![1] - v[(i + 1) % n]![0] * v[i]![1];
    h = s > 0 ? [-u[1], u[0]] : [u[1], -u[0]]; // vào phía trong thửa
  } else h = tc.huong === "vuong-goc-dau" ? u : [-u[0], -u[1]];
  const chieu = [...moiToaDo(dd)].map((p) => p[0] * h[0] + p[1] * h[1]);
  let t0 = Math.min(...chieu), t1 = Math.max(...chieu);
  const kb = khungBao(moiToaDo(dd))!, R = Math.hypot(kb[2] - kb[0], kb[3] - kb[1]) * 2 + 10, w: ToaDo = [-h[1], h[0]], dau = t0;
  // Nửa mặt phẳng {p·h ≤ t} trong phạm vi thửa, dạng hình chữ nhật; tâm lấy theo thửa để cạnh vuông góc phủ hết
  const c = ((kb[0] + kb[2]) / 2) * w[0] + ((kb[1] + kb[3]) / 2) * w[1];
  const diem = (t: number, k: number): ToaDo => [h[0] * t + w[0] * (c + k), h[1] * t + w[1] * (c + k)];
  const nua = (t: number) => dungHinh({ id: "", loai: "vung", toaDo: [diem(dau - 10, -R), diem(dau - 10, R), diem(t, R), diem(t, -R)], thuocTinh: {} })!;
  for (let i = 0; i < 80 && t1 - t0 > 1e-10; i++) {
    const t = (t0 + t1) / 2;
    if (chiLay(giaoHinh(g, nua(t)), "Polygon").getArea() < F) t0 = t;
    else t1 = t;
  }
  const N = nua((t0 + t1) / 2);
  const A = chiLay(giaoHinh(g, N), "Polygon"), B = chiLay(truHinh(g, N), "Polygon");
  const phan = (x: Hinh) => cacPhan(x, "Polygon").filter((p) => p.getArea() > 1e-6).map((p) => tachVung(p)!);
  const kq = conCua(d, [phan(A), phan(B)].map((x) => veGoc(x, d, o)));
  if (kq.some((x) => !x.toaDo)) throw new LoiTachThua("Không tách được theo diện tích này.");
  return { doiTuong: kq, saiSo: dienTichDoiTuong(kq[0]!) - F };
}

/** Thay thửa gốc bằng các thửa con trong lớp; thửa bên được chèn các đỉnh mới nằm trên cạnh chung (hình thửa bên không đổi). */
export function thayBangThuaCon(ds: DoiTuong[], gocId: string, con: DoiTuong[], saiSo: number): { doiTuong: DoiTuong[]; soThuaBen: number } {
  const goc = ds.find((d) => d.id === gocId)!;
  const cu = new Set([...moiToaDo(goc)].map((p) => p.join())), moi = [...new Map(con.flatMap((d) => [...moiToaDo(d)]).filter((p) => !cu.has(p.join())).map((p) => [p.map((x) => x.toFixed(5)).join(), p])).values()];
  const khac = chenDinhTrenCanh(ds.filter((d) => d.id !== gocId), moi, { saiSo, chi: null });
  const i = ds.findIndex((d) => d.id === gocId);
  return { doiTuong: [...khac.doiTuong.slice(0, i), ...con, ...khac.doiTuong.slice(i)], soThuaBen: khac.doi.length };
}

export const canhCua = (d: DoiTuong): { i: number; dai: number }[] => d.toaDo.map((p, i) => ({ i, dai: Math.hypot(d.toaDo[(i + 1) % d.toaDo.length]![0] - p[0], d.toaDo[(i + 1) % d.toaDo.length]![1] - p[1]) }));
