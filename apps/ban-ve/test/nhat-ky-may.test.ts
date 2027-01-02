import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { noiDungBaoLoi } from "../src/loi/bao-loi";

const lenh: [string, Record<string, unknown>][] = [];
let cham = 0;
vi.mock("@tauri-apps/api/core", () => ({ invoke: async (l: string, t: Record<string, unknown>) => {
  if (l === "bo_nho_may") return { tong: 16 * 2 ** 30, trong: 4 * 2 ** 30, capPhat: 8 * 2 ** 30 };
  if (cham) await new Promise((ok) => setTimeout(ok, cham));
  lenh.push([l, t]);
  return null;
} }));
const nap = async () => (vi.resetModules(), import("../src/nen/nhat-ky-may"));
beforeEach(() => { lenh.length = 0; cham = 0; vi.stubGlobal("window", Object.assign(globalThis, { __TAURI_INTERNALS__: {} })); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete (globalThis as Record<string, unknown>).__TAURI_INTERNALS__; });

describe("nhật ký máy", () => {
  it("ghi tên việc nặng xong mới cho chạy; việc nhẹ không ghi", async () => {
    const m = await nap();
    expect(m.batDauViec("viTriXa")).toBeNull();
    cham = 30;
    const v = m.batDauViec("quetGoi")!;
    expect(lenh).toHaveLength(0);
    await v.ghiXong;
    expect(lenh[0]![1]).toMatchObject({ dong: expect.stringMatching(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d {2}Bắt đầu: Quét mọi bản đồ$/), viec: "Quét mọi bản đồ" });
    v.xong("xong");
    v.xong("xong");
    await vi.waitFor(() => expect(lenh).toHaveLength(2));
    expect(lenh[1]![1]).toMatchObject({ dong: expect.stringMatching(/Xong: Quét mọi bản đồ, .* giây$/), viec: "" });
  });
  it("đĩa chậm thì không giữ việc lại quá nửa giây", async () => {
    const m = await nap(), t = performance.now();
    cham = 3000;
    const v = m.batDauViec("quetGoi")!;
    await v.ghiXong;
    expect(performance.now() - t).toBeLessThan(900);
    v.xong("khong-xong");
  });
  it("3D: 5 giây một dòng, đứng yên thì một dòng rồi thôi, đóng thì hết", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
    const m = await nap();
    let hinh = 100;
    m.datNguonSoLieu(() => ({ lop: 12, lopHien: 5, doiTuong: 45000, lop75Xa: false }));
    const thoi = m.batDau3D("Card thử", () => ({ hinh, lauNhat: 80, o: 150, mb: 210 }));
    const nhip = async () => { vi.advanceTimersByTime(5000); await new Promise((ok) => setTimeout(ok, 15)); };
    await nhip();
    hinh = 0;
    for (let i = 0; i < 4; i++) await nhip();
    hinh = 50;
    await nhip();
    thoi();
    await nhip();
    const d = lenh.map((x) => String(x[1].dong).slice(21));
    expect(d[0]).toBe("Mở 3D. Card đang vẽ: Card thử");
    expect(d[1]).toMatch(/^3D: 20 hình\/giây, lâu nhất 80 ms, 150 ô ảnh, ảnh trên card 210 MB; 5\/12 lớp hiện, 45\.000 đối tượng; RAM trống 4\/16 GB/);
    expect(d[2]).toMatch(/^3D đứng yên/);
    expect(d[3]).toMatch(/^3D: 10 hình/);
    expect(d[4]).toBe("Đóng 3D");
    expect(d).toHaveLength(5);
    expect(lenh.map((x) => x[1].viec)).toEqual(["Xem 3D", "Xem 3D", "Xem 3D", "Xem 3D", ""]);
  });
  it("câu báo lần trước tắt đột ngột", async () => {
    const m = await nap(), cuoi = "2027-01-02 17:05:09  3D: 20 hình/giây";
    expect(m.cauLanTruoc({ viec: "Xem 3D", cuoi, mayKhoiDongLai: true })).toBe("Lần trước phần mềm tắt đột ngột lúc 17:05 ngày 02/01/2027, khi đang: Xem 3D. Sau đó máy đã khởi động lại.");
    expect(m.cauLanTruoc({ viec: "", cuoi, mayKhoiDongLai: true })).toBeNull();
    expect(m.cauLanTruoc(null)).toBeNull();
  });
  it("tên việc đều là hàm nền có thật", async () => {
    const [m, { HAM }] = [await nap(), await import("../src/nen/ham-nen")];
    expect(Object.keys(m.TEN_VIEC).filter((k) => !(k in HAM))).toEqual([]);
  });
});
it("tệp báo lỗi kèm nhật ký máy, chỉ khi có", () => {
  const m = { phienBan: "1", ngayDung: "", heThong: "", manHinh: "", trangThai: [] };
  expect(noiDungBaoLoi(m, [], [], new Date(), "a\nb")).toMatch(/NHẬT KÝ MÁY \(các dòng cuối\)\r\na\r\nb$/);
  expect(noiDungBaoLoi(m, [], [], new Date())).not.toMatch(/NHẬT KÝ MÁY/);
});
