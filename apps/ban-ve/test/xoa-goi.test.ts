import { beforeEach, describe, expect, it, vi } from "vitest";
import { docThuMucGoi, ghiDaXoaGoi, luuThuMucGoi } from "../src/giao-dien/tu-nap-goi";

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
});
describe("xóa gói bản đồ", () => {
  it("gói đã xóa không bị thư mục tự nạp lại; gói chủ đề khác và bản mới hơn giữ nguyên", () => {
    const t = (chuDe: string, ngayTao: string) => ({ co: 1, sua: 1, chuDe, ten: chuDe, ngayTao });
    luuThuMucGoi({ duongDan: "D:/goi", tu: true, tep: { a: t("pk-1", "2026-12-01"), b: t("pk-1", "2026-12-20"), c: t("pk-2", "2026-12-01") } });
    ghiDaXoaGoi("pk-1", "2026-12-01");
    const s = docThuMucGoi();
    expect([s.tep.a!.daNap, s.tep.b!.daNap, s.tep.c!.daNap]).toEqual([true, undefined, undefined]);
    expect([s.duongDan, s.tu]).toEqual(["D:/goi", true]);
  });
});
