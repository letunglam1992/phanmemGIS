/**
 * Bản đồ của một khu cho điện thoại, xem không cần mạng.
 * - HTML: một tệp, mở bằng trình duyệt trên Android; ảnh, lớp, thuộc tính nằm hết trong tệp, trang không gọi mạng.
 * - KMZ: cùng nội dung cho Google Earth và ứng dụng bản đồ đọc KMZ.
 * Tọa độ trong HTML là hệ phẳng của bản vẽ, làm tròn 1 cm. Vị trí GPS đổi sang hệ đó bằng đa thức bậc ba khớp
 * trên khu (`khopDaThuc`), sai số lớn nhất được tính và trả về.
 */
import { gzipSync, strToU8 } from "fflate";
import { hamDoi, laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../he-toa-do";
import { chieuDai, cacPhanVung, dienTichDoiTuong, khungBao, type DoiTuong, type LopDuLieu, type ToaDo } from "../kieu";
import { khungCua } from "../hinh-gon";
import { doiHeDoiTuong } from "../phan-tich/chuan-bi";
import { chiLay, dungHinh, hopHinh, khoangCachHinh, lamHopLe, type Hinh } from "../phan-tich/hinh-hoc";
import { tenCacCot } from "../ten-cot";
import { mauDoiTuong, nhanDiem } from "./chung";
import { ghiKmz, xmlThoat, type AnhKml } from "./kml";

type Khung = [number, number, number, number];
export interface AnhKhu { khung: Khung; jpg: Uint8Array }
export interface VaoDienThoai {
  ten: string;
  /** mã của bản đồ này: ghi chú trên điện thoại giữ riêng theo mã, nạp về máy tính thì gộp đúng lớp */
  ma: string;
  he: HeToaDo;
  /** ranh khu ở hệ `he`; null = lấy cả khung chữ nhật */
  ranh: DoiTuong[] | null;
  khung: Khung;
  lop: LopDuLieu[];
  thuocTinh: boolean;
  anh: AnhKhu[];
  ghiChu: string[];
}
export interface KetQuaDienThoai { tep: Uint8Array; soDoiTuong: number; soDinh: number; saiGps: number }

/** Đa thức bậc ba hai biến khớp bình phương nhỏ nhất với phép đổi `f` trên khung `k`. */
export interface DaThuc { a0: number; b0: number; sa: number; sb: number; x: number[]; y: number[] }
const CO_SO = (p: number, q: number) => [1, p, q, p * p, p * q, q * q, p * p * p, p * p * q, p * q * q, q * q * q];
export function khopDaThuc(k: Khung, f: (p: ToaDo) => ToaDo): DaThuc {
  const a0 = (k[0] + k[2]) / 2, b0 = (k[1] + k[3]) / 2, sa = 2 / (k[2] - k[0]), sb = 2 / (k[3] - k[1]), n = 10, M = Array.from({ length: n }, () => new Array<number>(n + 2).fill(0));
  const diem = [-1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1];
  const [gx, gy] = f([a0, b0]);
  for (const p of diem) for (const q of diem) {
    const w = CO_SO(p, q), [x, y] = f([a0 + p / sa, b0 + q / sb]);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) M[i]![j]! += w[i]! * w[j]!;
      M[i]![n]! += w[i]! * (x - gx);
      M[i]![n + 1]! += w[i]! * (y - gy);
    }
  }
  for (let c = 0; c < n; c++) {
    let t = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(M[i]![c]!) > Math.abs(M[t]![c]!)) t = i;
    [M[c], M[t]] = [M[t]!, M[c]!];
    for (let i = 0; i < n; i++) if (i !== c) { const h = M[i]![c]! / M[c]![c]!; for (let j = c; j < n + 2; j++) M[i]![j]! -= h * M[c]![j]!; }
  }
  const x = M.map((r, i) => r[n]! / r[i]!), y = M.map((r, i) => r[n + 1]! / r[i]!);
  x[0]! += gx;
  y[0]! += gy;
  return { a0, b0, sa, sb, x, y };
}
export function tinhDaThuc(d: DaThuc, a: number, b: number): ToaDo {
  const w = CO_SO((a - d.a0) * d.sa, (b - d.b0) * d.sb);
  return [w.reduce((s, v, i) => s + v * d.x[i]!, 0), w.reduce((s, v, i) => s + v * d.y[i]!, 0)];
}

/** Đối tượng chạm khu, giữ nguyên hình (không cắt), ở hệ `he`. */
export function locTheoKhu(lop: LopDuLieu[], he: HeToaDo, khung: Khung, ranh: DoiTuong[] | null): { lop: LopDuLieu; dt: DoiTuong[]; goc: DoiTuong[] }[] {
  const g = ranh?.length ? hopHinh(ranh.map((d) => lamHopLe(d)).filter((x): x is Hinh => !!x).map((x) => chiLay(x, "Polygon"))) : null;
  return lop.filter((l) => l.he && !l.anh).map((l) => {
    const dt: DoiTuong[] = [], goc: DoiTuong[] = [], doi = doiHeDoiTuong(l.doiTuong, l.he!, he);
    doi.forEach((d, i) => {
      const k = khungCua(d);
      if (!(k[0] <= khung[2] && k[2] >= khung[0] && k[1] <= khung[3] && k[3] >= khung[1])) return;
      if (g) {
        const h = d.loai === "vung" ? lamHopLe(d) : dungHinh(d);
        if (h && khoangCachHinh(h, g) > 0) return;
      }
      dt.push(d), goc.push(l.doiTuong[i]!);
    });
    return { lop: l, dt, goc };
  }).filter((x) => x.dt.length);
}

const gonSo = (v: string | number) => (typeof v === "number" ? Number(v.toFixed(4)) : v);
const b64 = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 32766) s += btoa(String.fromCharCode(...u.subarray(i, i + 32766)));
  return s;
};

export function lapHtml(v: VaoDienThoai, mau: { html: string; ma: string }): KetQuaDienThoai {
  if (laHeDiaLy(v.he)) throw new Error("Bản đồ cho điện thoại cần hệ tọa độ phẳng.");
  const [x0, y0, x1, y1] = v.khung, mauDs: { m: string; trong: boolean }[] = [], mauSo = new Map<string, number>();
  let soDoiTuong = 0, soDinh = 0;
  const maMau = (m: string, trong: boolean) => {
    const k = `${m}|${trong}`;
    if (!mauSo.has(k)) mauSo.set(k, mauDs.push({ m, trong }) - 1);
    return mauSo.get(k)!;
  };
  const vanh = (r: ToaDo[], chieu: 0 | 1 | -1) => {
    // vành ngoài một chiều, lỗ chiều ngược lại: máy tô đúng lỗ khi gộp nhiều thửa vào một nét vẽ
    const dau = chieu ? Math.sign(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + (p[0] - x0) * (q[1] - y0) - (q[0] - x0) * (p[1] - y0); }, 0)) : 0;
    const ds = chieu && dau && dau !== chieu ? [...r].reverse() : r, ra: number[] = [];
    let a = 0, b = 0;
    for (const p of ds) {
      const x = Math.round((p[0] - x0) * 100), y = Math.round((y1 - p[1]) * 100);
      if (ra.length && x === a && y === b) continue;
      ra.push(x - a, y - b), (a = x), (b = y), soDinh++;
    }
    return ra;
  };
  const lop = locTheoKhu(v.lop, v.he, v.khung, v.ranh).map(({ lop: l, dt }) => {
    const cot = v.thuocTinh ? [...dt.reduce((s, d) => (Object.keys(d.thuocTinh).forEach((c) => s.add(c)), s), new Set<string>())] : [], mt = l.kieu.mauTheo;
    return {
      id: l.id, ten: l.ten, hien: l.hien, mau: l.kieu.mau, net: l.kieu.netDay, duc: l.kieu.doDuc, nen: l.kieu.doDucNen, nhan: l.kieu.hienNhan, cot: tenCacCot(cot),
      dt: dt.map((d) => {
        soDoiTuong++;
        const diem = d.loai === "diem" || d.loai === "chu", n = d.nhan || (diem ? nhanDiem(d) : "");
        const trong = !!mt && (mt.bang[String(d.thuocTinh[mt.truong] ?? "")] ?? mt.khac) === "none", s = d.loai === "vung" ? dienTichDoiTuong(d) : d.loai === "duong" ? chieuDai(d.toaDo) : 0;
        return {
          i: d.id, l: diem ? "p" : d.loai === "duong" ? "d" : "v", m: maMau(mauDoiTuong({ mau: l.kieu.mau, mauTheo: mt }, d), trong),
          v: d.loai === "vung" ? cacPhanVung(d).flatMap((p) => [vanh(p.toaDo, 1), ...(p.lo ?? []).map((x) => vanh(x, -1))]) : [vanh(d.toaDo, 0)],
          ...(n ? { n } : {}), ...(s ? { s: Number(s.toFixed(2)) } : {}),
          ...(cot.length ? { t: cot.map((c) => (d.thuocTinh[c] === undefined ? null : gonSo(d.thuocTinh[c]!))) } : {}),
        };
      }),
    };
  });
  const ve = hamDoi(v.he, WGS84), vao = hamDoi(WGS84, v.he);
  // khớp rộng hơn khu để người đứng ngoài mép vẫn thấy đúng hướng
  const noi = Math.max(2000, (x1 - x0) * 0.1, (y1 - y0) * 0.1), kR: Khung = [x0 - noi, y0 - noi, x1 + noi, y1 + noi];
  const kL = khungBao(([[kR[0], kR[1]], [kR[2], kR[1]], [kR[2], kR[3]], [kR[0], kR[3]], [(kR[0] + kR[2]) / 2, kR[1]], [(kR[0] + kR[2]) / 2, kR[3]]] as ToaDo[]).map(ve))!;
  const dVao = khopDaThuc(kL, vao), dRa = khopDaThuc(kR, ve);
  let saiGps = 0;
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
    const a = kL[0] + ((kL[2] - kL[0]) * i) / 12, b = kL[1] + ((kL[3] - kL[1]) * j) / 12, [p, q] = vao([a, b]), [r, t] = tinhDaThuc(dVao, a, b);
    saiGps = Math.max(saiGps, Math.hypot(p - r, q - t));
  }
  const dl = {
    ten: v.ten, ma: v.ma, he: v.he, goc: [x0, y1], rong: [x1 - x0, y1 - y0], mau: mauDs, lop, vao: dVao, ra: dRa,
    ghiChu: [`Tọa độ X, Y: ${tenHe(v.he)}.`, ...v.ghiChu],
    anh: v.anh.map((a) => ({ k: [a.khung[0] - x0, y1 - a.khung[3], a.khung[2] - x0, y1 - a.khung[1]], src: `data:image/jpeg;base64,${b64(a.jpg)}` })),
  };
  // hàm thay thế: nội dung có ký hiệu $ cũng giữ nguyên
  const html = mau.html.replace("__TEN__", () => xmlThoat(v.ten)).replace("__MA__", () => mau.ma).replace("__DU_LIEU__", () => b64(gzipSync(strToU8(JSON.stringify(dl)), { level: 6 })));
  return { tep: strToU8(html), soDoiTuong, soDinh, saiGps };
}

/** `v.anh` của KMZ: khung theo kinh, vĩ độ. */
export function lapKmz(v: VaoDienThoai): KetQuaDienThoai {
  const ds = locTheoKhu(v.lop, v.he, v.khung, v.ranh);
  const anh: AnhKml[] = v.anh.map((a, i) => ({ ten: `Ảnh nền ${i + 1}`, tep: `anh/${i + 1}.jpg`, khung: a.khung, noiDung: a.jpg }));
  const lop = ds.map(({ lop: l, dt, goc }) => ({
    ten: l.ten, mau: l.kieu.mau, doDuc: l.kieu.doDuc, doDucNen: l.kieu.doDucNen, netDay: l.kieu.netDay, ...(l.kieu.mauTheo ? { mauTheo: l.kieu.mauTheo } : {}), hien: l.hien,
    doiTuong: doiHeDoiTuong(goc, l.he!, WGS84), ...(v.thuocTinh ? { goc, tenHeGoc: tenHe(l.he) } : { boThuocTinh: true }),
  }));
  return { tep: ghiKmz(v.ten, lop, { anh, ghiChu: v.ghiChu }), soDoiTuong: ds.reduce((s, x) => s + x.dt.length, 0), soDinh: 0, saiGps: 0 };
}
