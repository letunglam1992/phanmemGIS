/**
 * Gọi hàm chạy ở luồng nền (nen.worker.ts). Không có Worker (kiểm thử Node) → chạy trực tiếp.
 * Lỗi nghiệp vụ (LoiNhap, LoiChuanBi, LoiMapInfo) được dựng lại đúng lớp để giao diện xử lý như cũ.
 */
import type { HamNen } from "./ham-nen";
import type { GhiGpkg } from "../loi/xuat/gis";
import type { DoiTuong } from "../loi/kieu";
import { docCaiDat } from "../loi/cai-dat";
import { LoiNhap } from "../loi/nhap/loi-nhap";
import { LoiMapInfo } from "../loi/nhap/mapinfo";
import { LoiChuanBi } from "../loi/phan-tich/chuan-bi";
import { dongGoi, moGoi } from "../loi/hinh-gon";
import { batDauViec, ghiSuKien, themBuoc } from "./nhat-ky-may";
import { hoiBoNho, LOI_CAN_BO_NHO, taoCauChi } from "./cau-chi-bo-nho";

type Cho = { ok: (v: unknown) => void; loi: (e: Error) => void; dau?: { kq: { doiTuong: unknown[] } }; conGoi?: number };
/** `chinh`: tính toán, nút Hủy dừng được. `ghi`: lưu dự án, xuất tệp; chạy riêng để không phải chờ và không bị hủy theo việc tính toán. */
type Kenh = "chinh" | "ghi" | `doc${number}`;
type MayNen = { w: Worker | null; cho: Map<number, Cho>; hen?: ReturnType<typeof setTimeout> };
/** `doc…`: đọc nhiều xã của gói bản đồ cùng lúc. */
const may: { chinh: MayNen; ghi: MayNen } & Partial<Record<Kenh, MayNen>> = { chinh: { w: null, cho: new Map() }, ghi: { w: null, cho: new Map() } };
let dem = 0;
const nghe = new Set<(chu: string) => void>();
/** Nghe luồng nền báo đang làm tới đâu; trả hàm thôi nghe. */
export const ngheTienDo = (f: (chu: string) => void) => (nghe.add(f), () => void nghe.delete(f));
/** Luồng ghi rảnh quá lâu thì đóng để trả bộ nhớ. */
const NGHI_GHI = 20_000;

function dungLoi(l: { ten: string; thongBao: string }): Error {
  if (l.ten === "LoiNhap") return new LoiNhap(l.thongBao);
  if (l.ten === "LoiChuanBi") return new LoiChuanBi(l.thongBao);
  if (l.ten === "LoiMapInfo") return new LoiMapInfo(l.thongBao);
  return new Error(l.thongBao);
}

function layWorker(kenh: Kenh): Worker | null {
  if (typeof Worker === "undefined" || typeof window === "undefined") return null;
  const m = (may[kenh] ??= { w: null, cho: new Map() }), cho = m.cho;
  if (!m.w) {
    const w = (m.w = new Worker(new URL("./nen.worker.ts", import.meta.url), { type: "module", name: "ban-ve-nen" }));
    w.onmessage = (e: MessageEvent<{ id: number; kq?: unknown; loi?: { ten: string; thongBao: string }; soGoi?: number; goi?: unknown[]; tienDo?: string }>) => {
      if (e.data.tienDo) return themBuoc(), nghe.forEach((f) => f(e.data.tienDo!));
      const c = cho.get(e.data.id);
      if (!c) return;
      if (e.data.soGoi) {
        // Kết quả lớn gửi thành nhiều gói: giữ phần đầu, nối các gói sau.
        c.dau = e.data.kq as { kq: { doiTuong: unknown[] } };
        c.conGoi = e.data.soGoi;
        return;
      }
      if (e.data.goi && c.dau) {
        for (const x of e.data.goi) c.dau.kq.doiTuong.push(x);
        if (--c.conGoi! > 0) return;
        cho.delete(e.data.id);
        return c.ok(c.dau);
      }
      cho.delete(e.data.id);
      if (e.data.loi) c.loi(dungLoi(e.data.loi));
      else c.ok(moGoi(e.data.kq));
      if (kenh !== "chinh" && !cho.size) m.hen = setTimeout(() => dongMay(kenh), NGHI_GHI);
    };
    w.onerror = (e) => {
      // Luồng nền sập (thường do hết bộ nhớ với tệp quá lớn): báo mọi lệnh đang chờ, lần sau tạo luồng mới.
      const loi = new Error(`Luồng xử lý nền dừng đột ngột${e.message ? ` (${e.message})` : ""} — thường do tệp quá lớn so với bộ nhớ. Thử mở từng tệp, hoặc tách bản đồ thành phần nhỏ hơn.`);
      for (const c of cho.values()) c.loi(loi);
      cho.clear();
      dongMay(kenh);
    };
  }
  clearTimeout(m.hen);
  return m.w;
}
function dongMay(kenh: Kenh) {
  const m = may[kenh];
  m?.w?.terminate();
  if (m) m.w = null;
}

function dungKenh(kenh: Kenh, loi: Error) {
  const m = may[kenh];
  if (!m?.w) return;
  dongMay(kenh);
  for (const c of m.cho.values()) c.loi(loi);
  m.cho.clear();
}
/** Dừng mọi việc nền đang chạy (nút Hủy). */
export const huyViecNen = () => dungKenh("chinh", new Error("Đã hủy theo yêu cầu."));

/** Kênh dừng được khi máy cạn bộ nhớ. Không bao giờ gồm "ghi": lưu dự án, xuất tệp phải chạy cho xong. */
const kenhDung = () => (Object.keys(may) as Kenh[]).filter((k) => k !== "ghi" && may[k]!.cho.size);
const NHIP_DO = 1500;
let dangCanh = false;
async function canhBoNho() {
  if (dangCanh) return;
  dangCanh = true;
  try {
    for (const cauChi = taoCauChi(); kenhDung().length; await new Promise((ok) => setTimeout(ok, NHIP_DO))) {
      const b = await hoiBoNho();
      if (!b) return;
      if (!cauChi(b)) continue;
      ghiSuKien("Tự dừng việc nền vì máy sắp hết RAM");
      for (const k of kenhDung()) dungKenh(k, new Error(LOI_CAN_BO_NHO));
    }
  } finally {
    dangCanh = false;
  }
}

export async function goiNen<K extends keyof HamNen>(ham: K, doiSo: Parameters<HamNen[K]>, chuyenGiao: Transferable[] = [], kenh: Kenh = "chinh"): Promise<Awaited<ReturnType<HamNen[K]>>> {
  const wk = layWorker(kenh);
  if (!wk) {
    const { HAM } = await import("./ham-nen");
    return (await (HAM[ham] as (...a: unknown[]) => unknown)(...doiSo)) as Awaited<ReturnType<HamNen[K]>>;
  }
  return new Promise<Awaited<ReturnType<HamNen[K]>>>((ok, loi) => {
    const id = ++dem;
    const cho = may[kenh]!.cho, nk = batDauViec(ham), gui = () => wk.postMessage({ id, ham, doiSo: dongGoi(doiSo) }, chuyenGiao);
    if (!nk) cho.set(id, { ok: ok as (v: unknown) => void, loi }), gui();
    else {
      cho.set(id, { ok: (v) => (nk.xong("xong"), ok(v as Awaited<ReturnType<HamNen[K]>>)), loi: (e) => (nk.xong("khong-xong"), loi(e)) });
      // tên việc phải nằm trên đĩa trước khi máy bắt đầu nặng; trong lúc chờ mà bị hủy thì thôi, không gửi
      void nk.ghiXong.then(() => {
        try {
          if (cho.has(id)) gui();
        } catch (e) {
          const c = cho.get(id);
          cho.delete(id);
          c?.loi(e as Error);
        }
      });
    }
    if (kenh !== "ghi") void canhBoNho();
  });
}
/** Lưu dự án, xuất tệp: luồng riêng, không bị nút Hủy của việc tính toán dừng theo. */
export const goiGhi = <K extends keyof HamNen>(ham: K, doiSo: Parameters<HamNen[K]>) => goiNen(ham, doiSo, [], "ghi");
/** Cầu nối GeoJSON cho `xuatGis`, dựng ở luồng ghi. */
export const gisTam = (ds: DoiTuong[], doiTen?: Map<string, string>) => goiGhi("gisTam", [ds, doiTen ? [...doiTen] : null]);
/** Ghi thẳng GeoPackage cho `xuatGis`, ở luồng ghi. */
export const gpkgNen: GhiGpkg = {
  mo: (mau) => goiGhi("gpkgMo", [mau]),
  them: (p, ten, bangMau, ds) => goiGhi("gpkgThem", [p, ten, bangMau, ds]),
  xong: (p) => goiGhi("gpkgXong", [p]),
  bo: (p) => goiGhi("gpkgBo", [p]),
};
/** Nén một khối của dự án đang lưu; khối chuyển hẳn sang luồng ghi, không sao chép. */
export const nenKhoiNen = (tho: Uint8Array) => goiNen("nenKhoi", [tho], [tho.buffer as ArrayBuffer], "ghi");
export const moDuAnNen = (u8: Uint8Array) => goiGhi("moDuAn", [u8]);
/** Việc chỉ đọc gói bản đồ: chia đều cho vài luồng, chừa nhân máy cho giao diện và luồng vẽ. Một việc lẻ dùng chung luồng ghi nếu luồng đó đang rảnh. */
export function goiDoc<K extends keyof HamNen>(ham: K, doiSo: Parameters<HamNen[K]>): Promise<Awaited<ReturnType<HamNen[K]>>> {
  const nhieu = docCaiDat().mayYeu ? 1 : Math.min(3, Math.max(1, (globalThis.navigator?.hardwareConcurrency || 2) - 2));
  const ds: Kenh[] = ["ghi", ...Array.from({ length: nhieu - 1 }, (_, i): Kenh => `doc${i}`)];
  const soCho = (k: Kenh) => may[k]?.cho.size ?? 0;
  return goiNen(ham, doiSo, [], ds.reduce((a, b) => (soCho(b) < soCho(a) ? b : a)));
}
