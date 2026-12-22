/** Nạp dữ liệu nguồn (gói theo xã trong máy, lớp của dự án) cho báo cáo hiện trạng — chạy ở luồng nền. */
import { hamDoi, laHeDiaLy, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { doiToaDo, khungBao, moiToaDo, type DoiTuong, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { chuDeCua, locLo, loSangDoiTuong, lopCuaGoi, type ChiMucGoiRung, type LoRung, type MoTaLopGoi } from "../loi/rung/goi-du-lieu";
import { doiHeDoiTuong } from "../loi/phan-tich/chuan-bi";
import { dungNguon, type KetQuaHienTrang, type LoVao, type NguonVao } from "../loi/phan-tich/hien-trang";

export type ChonNguon = { loai: "goi"; chuDe: string; ma: string } | { loai: "lop"; lop: LopDuLieu; truong: string };
/** `he`: hệ riêng của ranh (đối chiếu nhiều lớp khác hệ); không ghi thì theo hệ chung truyền vào. */
export interface RanhVao { ten: string; doiTuong: DoiTuong[]; he?: HeToaDo }
export interface RanhXa { ten: string; vung: ToaDo[][][] }

/** Trường đưa vào danh sách lô (chỉ các trường mô tả lô; bỏ mã nội bộ). */
const COT = ["tk", "khoanh", "lo_rs", "ddanh", "LDLR_23", "namtr", "TK", "KHOANH", "LO", "DIADANH", "LDLR", "MDSD", "NAMTR", "ten_level", "nhan", "loai_dat", "giai_doan", "MA", "TEN", "LOAI_KS", "MUC", "DT_BIEU", "TINH_TRANG", "GHI_CHU", "CAN_KT"];

/** Khóa + tên nhóm của một lô. Bản đồ CAD tô theo màu (không có bảng loại): nhóm theo chữ trong vùng + màu, không tự diễn giải. */
export function nhomLo(l: MoTaLopGoi, tt: Record<string, string | number>): { khoa: string; nhan: string; mau: string } {
  const gt = String(tt[l.truongMau] ?? ""), b = l.bang[gt];
  if (l.truongMau === "mau") {
    const chu = String(tt.nhan ?? "").trim(), lv = String(tt.ten_level ?? "").trim();
    return { khoa: `${lv}|${chu}|${gt}`, nhan: `${lv ? `${lv}: ` : ""}${chu ? `ký hiệu "${chu}"` : "không có ký hiệu chữ"}, màu ${gt}`, mau: /^#[0-9a-f]{6}$/i.test(gt) ? gt : "#9e9e9e" };
  }
  return { khoa: gt, nhan: (b?.nhan ?? (gt || "Không ghi")).replace(/\s*\(chỉ vẽ viền\)/, ""), mau: b?.mau ?? l.mauKhac ?? "#9e9e9e" };
}

export interface KhoGoi { cacGoi(): Promise<ChiMucGoiRung[]>; xa(chuDe: string, ma: string): Promise<LoRung[]> }

export async function tinhHienTrang(ranh: RanhVao[], heRanh: HeToaDo, he: HeToaDo, chon: ChonNguon[], ranhXa: RanhXa[], kho: KhoGoi): Promise<KetQuaHienTrang[]> {
  if (laHeDiaLy(he)) throw new Error("Cần hệ phẳng (mét) để tính diện tích — chọn Hệ làm việc là VN-2000 hoặc UTM.");
  const R = ranh.map((r) => ({ ten: r.ten, doiTuong: doiHeDoiTuong(r.doiTuong.filter((d) => d.loai === "vung"), r.he ?? heRanh, he) }));
  const dsPv = R.map((r) => khungBao(r.doiTuong.flatMap((d) => [...moiToaDo(d)]))).filter((k) => !!k);
  if (!dsPv.length) throw new Error("Ranh dự án không có vùng nào.");
  /** Khung từng ranh trong hệ khác, nới 50 m vì khung chữ nhật không giữ nguyên khi đổi hệ. */
  const pvTrong = (h: HeToaDo) => dsPv.map((pv): [number, number, number, number] => {
    const f = hamDoi(he, h), n = 20, p: ToaDo[] = [];
    for (let i = 0; i <= n; i++) {
      const x = pv[0] + ((pv[2] - pv[0]) * i) / n, y = pv[1] + ((pv[3] - pv[1]) * i) / n;
      p.push(f([x, pv[1]]), f([x, pv[3]]), f([pv[0], y]), f([pv[2], y]));
    }
    const k = khungBao(p)!, d = laHeDiaLy(h) ? 0.0005 : 50;
    return [k[0] - d, k[1] - d, k[2] + d, k[3] + d];
  });
  const chamMot = (a: readonly number[], ds: readonly (readonly number[])[]) => ds.some((b) => cham(a, b));
  const cham = (a: readonly number[], b: readonly number[]) => a[0]! <= b[2]! && a[2]! >= b[0]! && a[1]! <= b[3]! && a[3]! >= b[1]!;
  const nguon: NguonVao[] = [];
  const cacGoi = chon.some((c) => c.loai === "goi") ? await kho.cacGoi() : [];
  const goiCan = new Map<ChiMucGoiRung, MoTaLopGoi[]>();
  for (const c of chon) {
    if (c.loai !== "goi") continue;
    const g = cacGoi.find((x) => chuDeCua(x) === c.chuDe), l = g && lopCuaGoi(g).find((x) => x.ma === c.ma);
    if (!g || !l) throw new Error(`Gói dữ liệu "${c.chuDe}" không còn trong máy — nạp lại gói.`);
    (goiCan.get(g) ?? goiCan.set(g, []).get(g)!).push(l);
  }
  const daCo = new Map<string, LoVao[]>();
  for (const [g, ls] of goiCan) {
    const cd = chuDeCua(g), k = pvTrong(g.he), f = hamDoi(g.he, he), thay = new Set<string>();
    for (const l of ls) daCo.set(`${cd}:${l.ma}`, []);
    for (const x of g.xa) {
      if (!chamMot(x.khung, k)) continue;
      const lo = (await kho.xa(cd, x.ma)).filter((o) => {
        // gói quy hoạch tỉnh: một vùng có mặt ở nhiều xã → chỉ lấy một lần
        const ma = String(o.thuocTinh.nguon_stt ?? "");
        if (ma && thay.has(ma)) return false;
        const b = khungBao(o.phan.flatMap((p) => p[0] ?? []));
        if (!b || !chamMot(b, k)) return false;
        if (ma) thay.add(ma);
        return true;
      });
      // số thứ tự lấy trước khi lọc theo lớp: hai lớp lọc khác nhau không được trùng mã lô
      const stt = new Map(lo.map((o, i) => [o, i]));
      for (const l of ls)
        for (const o of locLo(lo, l)) {
          const n = nhomLo(l, o.thuocTinh), maLo = `${cd}:${o.thuocTinh.nguon_stt ?? `${x.ma}-${stt.get(o)}`}`;
          for (const d of loSangDoiTuong([o], maLo, l.truongNhan)) daCo.get(`${cd}:${l.ma}`)!.push({ ...n, maLo, d: doiToaDo(d, f) });
        }
    }
  }
  for (const c of chon) {
    if (c.loai === "goi") {
      const g = cacGoi.find((x) => chuDeCua(x) === c.chuDe)!, l = lopCuaGoi(g).find((x) => x.ma === c.ma)!;
      nguon.push({ ma: `${c.chuDe}:${c.ma}`, ten: l.ten, moTa: `gói "${g.tenChuDe ?? "Bản đồ rừng 75 xã"}" lập ${g.ngayTao.slice(0, 10).split("-").reverse().join("/")} từ tệp ${g.nguon.tep}; hệ gốc ${g.moTaHe}. Phân nhóm: ${g.canCuPhanNhom}`, lo: daCo.get(`${c.chuDe}:${c.ma}`)!, cot: COT.filter((t) => g.truong.includes(t)) });
      continue;
    }
    const { lop, truong } = c;
    if (!lop.he) throw new Error(`Lớp "${lop.ten}" chưa khai báo hệ tọa độ.`);
    const mt = lop.kieu.mauTheo?.truong === truong ? lop.kieu.mauTheo : null;
    const lo = doiHeDoiTuong(lop.doiTuong.filter((d) => d.loai === "vung"), lop.he, he).map((d): LoVao => {
      const gt = truong ? String(d.thuocTinh[truong] ?? "") : "";
      return { d, khoa: gt, nhan: truong ? (mt?.nhan?.[gt] ?? (gt || "Không ghi")) : lop.ten, mau: mt?.bang[gt] ?? mt?.khac ?? lop.kieu.mau, maLo: `lop:${lop.id}:${d.id}` };
    });
    const cot = new Set<string>();
    for (const d of lo.slice(0, 2000)) for (const t in d.d.thuocTinh) if (cot.size < 12) cot.add(t);
    nguon.push({ ma: `lop:${lop.id}`, ten: lop.ten, moTa: `lớp "${lop.ten}" trong dự án${lop.tenTep && !lop.tenTep.startsWith("rung-xa:") ? `, tệp ${lop.tenTep}` : ""}${truong ? `; phân nhóm theo trường ${truong}` : ""}`, lo, cot: [...cot] });
  }
  const fx = hamDoi(WGS84, he), kx = pvTrong(WGS84);
  const xa = ranhXa.filter((x) => chamMot(khungBao(x.vung.flatMap((v) => v[0] ?? []))!, kx)).map((x) => ({ ten: x.ten, doiTuong: x.vung.map((v, i): DoiTuong => ({ id: `${i}`, loai: "vung", toaDo: v[0]!.map(fx), ...(v.length > 1 ? { lo: v.slice(1).map((r) => r.map(fx)) } : {}), thuocTinh: {} })) }));
  const tinh = dungNguon(nguon, xa);
  if (R.length === 1) return [tinh(R[0]!.ten, R[0]!.doiTuong)];
  return R.map((r) => {
    try {
      return tinh(r.ten, r.doiTuong);
    } catch (e) {
      return { ten: r.ten, dienTich: 0, soVung: 0, chongRanh: 0, soVungSua: 0, xa: [], ngoaiXa: 0, nguon: [], ghiChu: [], loi: e instanceof Error ? e.message : String(e) };
    }
  });
}
