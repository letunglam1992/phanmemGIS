/**
 * Xử lý không gian, kết quả là đối tượng MỚI (lớp gốc giữ nguyên): cắt theo vùng, giao (thuộc tính cả hai lớp), trừ, gộp theo
 * trường, vùng đệm. Đầu vào đã cùng một hệ phẳng mét. Diện tích, chu vi, chiều dài tính trên mặt phẳng chiếu của hệ đó.
 * Vùng không hợp lệ được dựng lại (hinh-hoc.ts) trước khi tính và được nêu trong ghi chú.
 */
import STRtree from "jsts/org/locationtech/jts/index/strtree/STRtree.js";
import { cacPhan, chiLay, demHinh, dungHinh, giaoHinh, hopHinh, tachVung, truHinh, vungHopLe, type Hinh } from "./hinh-hoc";
import { cacPhanVung, chieuDai, dienTichDoiTuong, hinhTuPhan, taoId, vanhCua, type DoiTuong, type ToaDo } from "../kieu";

export type PhepXuLy = "cat" | "giao" | "tru" | "gop" | "dem";

export interface TuyChonXuLy {
  phep: PhepXuLy;
  /** Tên trường để gộp ("" = gộp tất cả thành một). */
  truongGop?: string;
  /** Bán kính vùng đệm (m); số âm = thu vào (chỉ với vùng). */
  banKinh?: number;
  /** Vùng đệm: gộp các vùng đệm chồng nhau. */
  gopDem?: boolean;
  /** Bỏ mảnh vụn nhỏ hơn mức này (m²). */
  boManh: number;
}

export interface KetQuaXuLy {
  doiTuong: DoiTuong[];
  /** Tổng diện tích vùng của lớp vào và kết quả (m²). */
  dienTichVao: number;
  dienTichRa: number;
  ghiChu: string[];
}

export class LoiXuLy extends Error {}
export const TRUONG_DIEN_TICH = "dien_tich_m2";

interface Muc {
  g: Hinh;
  d: DoiTuong;
}
const LOAI_JTS = { vung: "Polygon", duong: "LineString", diem: "Point", chu: "Point" } as const;
const tron = (v: number, d: number) => Number(v.toFixed(d));

function dung(ds: DoiTuong[], ghiChu: string[], ten: string): Muc[] {
  const kq: Muc[] = [];
  let sua = 0, bo = 0;
  for (const d of ds) {
    if (d.loai === "vung") {
      const { g, daSua } = vungHopLe(d);
      if (daSua) sua++;
      if (g) kq.push({ g, d });
      else bo++;
    } else {
      const g = dungHinh(d);
      if (g) kq.push({ g, d });
      else bo++;
    }
  }
  if (sua) ghiChu.push(`${sua} vùng tự cắt của lớp "${ten}" đã được dựng lại phần kín trước khi tính — nên chạy "Kiểm tra lỗi hình" và đối chiếu.`);
  if (bo) ghiChu.push(`${bo} đối tượng của lớp "${ten}" bị bỏ qua (thiếu đỉnh hoặc tọa độ hỏng).`);
  return kq;
}

function chiMuc(ds: Muc[]) {
  const cay = new STRtree();
  ds.forEach((m, i) => cay.insert(m.g.getEnvelopeInternal() as never, i as never));
  return (g: Hinh): Muc[] => {
    if (!ds.length) return [];
    const q = cay.query(g.getEnvelopeInternal() as never) as unknown as { toArray?: () => number[] } | number[];
    return (Array.isArray(q) ? q : (q.toArray?.() ?? [])).sort((a, b) => a - b).map((i) => ds[i]!);
  };
}

/** Ghi diện tích, chu vi tính lại của vùng vào thuộc tính. */
export const voiKichThuoc = (d: DoiTuong): DoiTuong => ({ ...d, thuocTinh: { ...d.thuocTinh, [TRUONG_DIEN_TICH]: tron(dienTichDoiTuong(d), 4), chu_vi_m: tron(vanhCua(d).reduce((s, v) => s + chieuDai(v, true), 0), 3) } });

/** Vùng nhiều phần → mỗi phần một đối tượng (cột `phan`); đối tượng khác giữ nguyên. */
export function tachPhan(ds: DoiTuong[]): { doiTuong: DoiTuong[]; soDoi: number } {
  let soDoi = 0;
  const doiTuong = ds.flatMap((d): DoiTuong[] => {
    if (!d.phanThem?.length) return [{ ...d, id: taoId() }];
    soDoi++;
    return cacPhanVung(d).map((p, i) => ({ id: taoId(), loai: "vung", ...p, ...(d.nhan ? { nhan: d.nhan } : {}), thuocTinh: { ...d.thuocTinh, phan: i + 1 } }));
  });
  return { doiTuong, soDoi };
}

/** Hình JSTS → đối tượng của phần mềm: vùng nhiều phần là MỘT đối tượng, đường nhiều phần mỗi phần một đối tượng (cột `phan`); ghi diện tích/chu vi/chiều dài tính lại. */
function ra(g: Hinh, loai: "vung" | "duong" | "diem" | "chu", tt: Record<string, string | number>, nhan: string | undefined, boManh: number): DoiTuong[] {
  const phan = cacPhan(g, LOAI_JTS[loai]).filter((p) => loai !== "vung" || p.getArea() > Math.max(boManh, 1e-9)).filter((p) => loai !== "duong" || p.getLength() > 1e-9);
  if (loai === "vung") {
    if (!phan.length) return [];
    const h = hinhTuPhan(phan.map((p) => tachVung(p)!));
    return [voiKichThuoc({ id: taoId(), loai, ...h, ...(nhan ? { nhan } : {}), thuocTinh: tt })];
  }
  return phan.map((p, i) => {
    const them: Record<string, string | number> = phan.length > 1 ? { phan: i + 1 } : {};
    const td = p.getCoordinates().map((c) => [c.x, c.y] as ToaDo);
    return { id: taoId(), loai, toaDo: td, ...(nhan ? { nhan } : {}), thuocTinh: { ...tt, ...them, ...(loai === "duong" ? { chieu_dai_m: tron(p.getLength(), 3) } : {}) } };
  });
}

const dtVung = (ds: DoiTuong[]) => ds.reduce((s, d) => s + dienTichDoiTuong(d), 0);

/** Thuộc tính lớp B trùng tên với lớp A: thêm hậu tố _2 để không ghi đè. */
function ghepThuocTinh(a: Record<string, string | number>, b: Record<string, string | number>): Record<string, string | number> {
  const kq = { ...a };
  for (const [k, v] of Object.entries(b)) {
    let t = k;
    for (let i = 2; t in kq; i++) t = `${k}_${i}`;
    kq[t] = v;
  }
  return kq;
}

export function xuLyKhongGian(a: { ten: string; doiTuong: DoiTuong[] }, b: { ten: string; doiTuong: DoiTuong[] } | null, tc: TuyChonXuLy): KetQuaXuLy {
  const ghiChu: string[] = [];
  const A = dung(a.doiTuong.filter((d) => tc.phep === "cat" || tc.phep === "tru" || d.loai !== "chu"), ghiChu, a.ten);
  const kq: DoiTuong[] = [];
  const canB = tc.phep === "cat" || tc.phep === "giao" || tc.phep === "tru";
  if (canB && !b) throw new LoiXuLy("Chọn lớp thứ hai.");
  const B = canB ? dung(b!.doiTuong.filter((d) => d.loai === "vung"), ghiChu, b!.ten) : [];
  if (canB && !B.length) throw new LoiXuLy(`Lớp "${b!.ten}" không có vùng nào — cần lớp vùng để cắt/giao/trừ. Nếu ranh là đường khép kín, dùng "Đường khép kín → vùng" trước.`);

  if (tc.phep === "cat" || tc.phep === "tru") {
    const tim = chiMuc(B);
    for (const { g, d } of A) {
      const gan = tim(g).map((m) => m.g);
      if (!gan.length) {
        // dùng hình đã dựng (g), không dùng lại đối tượng gốc: vùng tự cắt trả nguyên sẽ sai diện tích
        if (tc.phep === "tru") kq.push(...ra(g, d.loai, d.thuocTinh, d.nhan, tc.boManh));
        continue;
      }
      const vung = chiLay(hopHinh(gan), "Polygon");
      const h = tc.phep === "cat" ? giaoHinh(g, vung) : truHinh(g, vung);
      kq.push(...ra(h, d.loai, d.thuocTinh, d.nhan, tc.boManh));
    }
  } else if (tc.phep === "giao") {
    const tim = chiMuc(B);
    let nhieu = 0;
    for (const { g, d } of A) {
      const ds = tim(g).flatMap((m) => ra(giaoHinh(g, m.g), d.loai, ghepThuocTinh(d.thuocTinh, m.d.thuocTinh), [d.nhan, m.d.nhan].filter(Boolean).join(" ∩ ") || undefined, tc.boManh));
      if (ds.length > 1) nhieu++;
      kq.push(...ds);
    }
    if (nhieu) ghiChu.push(`${nhieu} đối tượng lớp "${a.ten}" bị chia thành nhiều mảnh theo lớp "${b!.ten}".`);
  } else if (tc.phep === "gop") {
    const nhom = new Map<string, Muc[]>();
    const V = A.filter((m) => m.d.loai === "vung");
    if (!V.length) throw new LoiXuLy(`Lớp "${a.ten}" không có vùng để gộp.`);
    if (V.length < A.length) ghiChu.push(`Bỏ qua ${A.length - V.length} đối tượng không phải vùng.`);
    for (const m of V) {
      const k = tc.truongGop ? String(m.d.thuocTinh[tc.truongGop] ?? "") : "";
      const n = nhom.get(k);
      if (n) n.push(m);
      else nhom.set(k, [m]);
    }
    for (const [k, ds] of nhom) {
      const tt: Record<string, string | number> = { ...(tc.truongGop ? { [tc.truongGop]: ds[0]!.d.thuocTinh[tc.truongGop] ?? "" } : {}), so_doi_tuong: ds.length };
      kq.push(...ra(hopHinh(ds.map((m) => m.g)), "vung", tt, k || undefined, tc.boManh));
    }
  } else {
    const r = tc.banKinh ?? 0;
    if (!Number.isFinite(r) || r === 0) throw new LoiXuLy("Nhập bán kính vùng đệm khác 0.");
    if (r < 0 && A.some((m) => m.d.loai !== "vung")) throw new LoiXuLy("Bán kính âm (thu vào) chỉ dùng được với lớp toàn vùng.");
    const dem = A.map((m) => ({ g: demHinh(m.g, r), d: m.d })).filter((m) => !m.g.isEmpty());
    if (tc.gopDem) kq.push(...ra(hopHinh(dem.map((m) => m.g)), "vung", { ban_kinh_dem_m: r, so_doi_tuong: dem.length }, undefined, tc.boManh));
    else for (const m of dem) kq.push(...ra(m.g, "vung", { ...m.d.thuocTinh, ban_kinh_dem_m: r }, m.d.nhan, tc.boManh));
    ghiChu.push("Cung tròn của vùng đệm được xấp xỉ bằng đa giác (32 cạnh/vòng): diện tích nhỏ hơn hình tròn thật khoảng 0,6%.");
  }
  return { doiTuong: kq, dienTichVao: A.reduce((t, m) => t + (m.d.loai === "vung" ? m.g.getArea() : 0), 0), dienTichRa: dtVung(kq), ghiChu };
}

/** Đường khép kín (hở không quá `saiSo` m) → vùng, các đường khác giữ nguyên. */
export function duongThanhVung(ds: DoiTuong[], saiSo: number): { doiTuong: DoiTuong[]; soDoi: number } {
  let soDoi = 0;
  const doiTuong = ds.map((d): DoiTuong => {
    const n = d.toaDo.length;
    if (d.loai !== "duong" || n < 4 || Math.hypot(d.toaDo[0]![0] - d.toaDo[n - 1]![0], d.toaDo[0]![1] - d.toaDo[n - 1]![1]) > saiSo) return { ...d, id: taoId() };
    soDoi++;
    return { ...d, id: taoId(), loai: "vung", toaDo: d.toaDo.slice(0, -1) };
  });
  return { doiTuong, soDoi };
}
