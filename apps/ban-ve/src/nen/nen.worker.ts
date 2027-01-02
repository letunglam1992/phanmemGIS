/**
 * Luồng nền (Web Worker): đọc tệp bản vẽ lớn, đọc MIF/MID, chiếu hình để vẽ, chuẩn bị + phân tích chồng lấn —
 * để giao diện không bị treo khi mở bản đồ nặng (hàng trăm MB, hàng trăm nghìn đối tượng).
 */
import { HAM, kenhTienDo, type HamNen } from "./ham-nen";
import { LoiNhap } from "../loi/nhap/tep";
import { LoiMapInfo } from "../loi/nhap/mapinfo";
import { LoiChuanBi } from "../loi/phan-tich/chuan-bi";
import { boDemGoi, dongGoi, moGoi } from "../loi/hinh-gon";

const GOI = 20_000;
kenhTienDo.gui = (tienDo) => (self as unknown as Worker).postMessage({ id: 0, tienDo });

/** Tìm ArrayBuffer trong kết quả để chuyển giao (không sao chép). */
function layBoDem(x: unknown, ra: Set<ArrayBuffer>, sau = 0): Set<ArrayBuffer> {
  if (sau > 4 || !x || typeof x !== "object") return ra;
  if (ArrayBuffer.isView(x)) {
    if (x.buffer instanceof ArrayBuffer) ra.add(x.buffer);
    return ra;
  }
  if (Array.isArray(x)) return ra;
  for (const v of Object.values(x)) layBoDem(v, ra, sau + 1);
  return ra;
}

self.onmessage = async (e: MessageEvent<{ id: number; ham: keyof HamNen; doiSo: unknown[] }>) => {
  const { id, ham } = e.data;
  try {
    const doiSo = moGoi(e.data.doiSo);
    const kq = dongGoi(await (HAM[ham as keyof HamNen] as (...a: unknown[]) => unknown)(...doiSo), true);
    const w = self as unknown as Worker;
    // Mảng đối tượng lớn (kq.kq.doiTuong của DGN/DXF/KML): gửi thành nhiều gói để luồng giao diện
    // giải tuần tự hóa từng phần, xen kẽ vẽ — không đứng hình vài giây khi nhận một khối lớn.
    const ds = (kq as { kq?: { doiTuong?: unknown[] } } | null)?.kq?.doiTuong;
    if (Array.isArray(ds) && ds.length > GOI) {
      const dau = { ...(kq as object), kq: { ...(kq as { kq: object }).kq, doiTuong: [] } };
      w.postMessage({ id, kq: dau, soGoi: Math.ceil(ds.length / GOI) });
      for (let i = 0; i < ds.length; i += GOI) w.postMessage({ id, goi: ds.slice(i, i + GOI) });
      return;
    }
    w.postMessage({ id, kq }, [...boDemGoi(kq, layBoDem(kq, new Set()))]);
  } catch (err) {
    const loi = err as Error;
    (self as unknown as Worker).postMessage({ id, loi: { ten: err instanceof LoiNhap ? "LoiNhap" : err instanceof LoiChuanBi ? "LoiChuanBi" : err instanceof LoiMapInfo ? "LoiMapInfo" : "Error", thongBao: loi?.message ?? String(err) } });
  }
};
