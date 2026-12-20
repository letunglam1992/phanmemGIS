/**
 * Gọi hàm chạy ở luồng nền (nen.worker.ts). Không có Worker (kiểm thử Node) → chạy trực tiếp.
 * Lỗi nghiệp vụ (LoiNhap, LoiChuanBi, LoiMapInfo) được dựng lại đúng lớp để giao diện xử lý như cũ.
 */
import type { HamNen } from "./ham-nen";
import { LoiNhap } from "../loi/nhap/tep";
import { LoiMapInfo } from "../loi/nhap/mapinfo";
import { LoiChuanBi } from "../loi/phan-tich/chuan-bi";

type Cho = { ok: (v: unknown) => void; loi: (e: Error) => void; dau?: { kq: { doiTuong: unknown[] } }; conGoi?: number };
let w: Worker | null = null;
let dem = 0;
const cho = new Map<number, Cho>();

function dungLoi(l: { ten: string; thongBao: string }): Error {
  if (l.ten === "LoiNhap") return new LoiNhap(l.thongBao);
  if (l.ten === "LoiChuanBi") return new LoiChuanBi(l.thongBao);
  if (l.ten === "LoiMapInfo") return new LoiMapInfo(l.thongBao);
  return new Error(l.thongBao);
}

function layWorker(): Worker | null {
  if (typeof Worker === "undefined" || typeof window === "undefined") return null;
  if (!w) {
    w = new Worker(new URL("./nen.worker.ts", import.meta.url), { type: "module", name: "ban-ve-nen" });
    w.onmessage = (e: MessageEvent<{ id: number; kq?: unknown; loi?: { ten: string; thongBao: string }; soGoi?: number; goi?: unknown[] }>) => {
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
      else c.ok(e.data.kq);
    };
    w.onerror = (e) => {
      // Luồng nền sập (thường do hết bộ nhớ với tệp quá lớn): báo mọi lệnh đang chờ, lần sau tạo luồng mới.
      const loi = new Error(`Luồng xử lý nền dừng đột ngột${e.message ? ` (${e.message})` : ""} — thường do tệp quá lớn so với bộ nhớ. Thử mở từng tệp, hoặc tách bản đồ thành phần nhỏ hơn.`);
      for (const c of cho.values()) c.loi(loi);
      cho.clear();
      w?.terminate();
      w = null;
    };
  }
  return w;
}

/** Dừng mọi việc nền đang chạy (nút Hủy). */
export function huyViecNen() {
  if (!w) return;
  w.terminate();
  w = null;
  const loi = new Error("Đã hủy theo yêu cầu.");
  for (const c of cho.values()) c.loi(loi);
  cho.clear();
}

export async function goiNen<K extends keyof HamNen>(ham: K, doiSo: Parameters<HamNen[K]>, chuyenGiao: Transferable[] = []): Promise<Awaited<ReturnType<HamNen[K]>>> {
  const wk = layWorker();
  if (!wk) {
    const { HAM } = await import("./ham-nen");
    return (await (HAM[ham] as (...a: unknown[]) => unknown)(...doiSo)) as Awaited<ReturnType<HamNen[K]>>;
  }
  return new Promise<Awaited<ReturnType<HamNen[K]>>>((ok, loi) => {
    const id = ++dem;
    cho.set(id, { ok: ok as (v: unknown) => void, loi });
    wk.postMessage({ id, ham, doiSo }, chuyenGiao);
  });
}
