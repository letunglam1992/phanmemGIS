/** So hai bản của gói bản đồ: đối chiếu với số tính tay. */
import { describe, expect, it } from "vitest";
import type { HeToaDo } from "../src/loi/he-toa-do";
import { hamDoi, WGS84 } from "../src/loi/he-toa-do";
import type { ToaDo } from "../src/loi/kieu";
import type { ChiMucGoiRung, LoRung } from "../src/loi/rung/goi-du-lieu";
import { KHONG_CO, SoGoi, type GoiSo } from "../src/nen/so-goi-nen";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const X = 490000, Y = 2350000;
const o = (x: number, y: number, w: number, h: number): ToaDo[] => [[X + x, Y + y], [X + x + w, Y + y], [X + x + w, Y + y + h], [X + x, Y + y + h], [X + x, Y + y]];
const lo = (stt: string, loai: string, ...v: [number, number, number, number]): LoRung => ({ phan: [[o(...v)]], thuocTinh: { nguon_stt: stt, loai } });
const goi = (xa: Record<string, LoRung[]>, them: object = {}): GoiSo => ({
  chiMuc: {
    loai: "du-lieu-rung-theo-xa", phienBan: 2, chuDe: "t", tenChuDe: "T", ngayTao: "2026-01-01", nguon: { tep: "", soBanGhi: 0 }, he: HE, moTaHe: "", canCuPhanNhom: "", quyTacGan: "", truong: ["nguon_stt", "loai"], ghiChu: [],
    lop: [{ ma: "a", ten: "Rừng", tenNgan: "Rừng", truongMau: "loai", bang: { PH: { nhan: "Phòng hộ", mau: "#00aa00" }, SX: { nhan: "Sản xuất", mau: "#aaaa00" } } }, { ma: "d", ten: "Đường điện", tenNgan: "Đ", truongMau: "loai", bang: {}, hinh: "duong" as const }],
    xa: Object.keys(xa).map((ma) => ({ ma, ten: `Xã ${ma}`, soLo: xa[ma]!.length, dienTich: 0, tep: "", khung: [X, Y, X + 1000, Y + 1000] })), ...them,
  } as ChiMucGoiRung,
  xa: async (ma) => xa[ma]!,
});
const so = async (a: GoiSo, b: GoiSo, ranh: Parameters<SoGoi["ketThuc"]>[0] = []) => { const s = new SoGoi(a, b); for (const x of s.xa) await s.soXa(x.ma); return s.ketThuc(ranh); };
const gon = (k: Awaited<ReturnType<typeof so>>) => k.dong.map((d) => [d.xa, d.tu, d.den, Math.round(d.dienTich * 100) / 100]);

describe("so hai bản của gói bản đồ", () => {
  it("không đổi gì thì không báo", async () => {
    const g = () => goi({ "1": [lo("1", "PH", 0, 0, 100, 100), lo("2", "SX", 100, 0, 100, 100)] });
    const k = await so(g(), g());
    expect(k.dong).toEqual([]);
    expect(k.khongSo).toEqual(["Đường điện (không phải vùng)"]);
  });
  it("đổi loại, dời ranh, thêm và bỏ vùng: đúng diện tích", async () => {
    const k = await so(goi({ "1": [lo("1", "PH", 0, 0, 100, 100), lo("2", "SX", 100, 0, 100, 100), lo("3", "SX", 0, 200, 50, 50)] }),
      // ô 1 mở rộng 20 m sang ô 2; ô 3 bỏ; ô 4 mới
      goi({ "1": [lo("1", "PH", 0, 0, 120, 100), lo("2", "SX", 120, 0, 80, 100), lo("4", "PH", 300, 300, 10, 10)] }));
    expect(gon(k)).toEqual([["Xã 1", "Sản xuất", KHONG_CO, 2500], ["Xã 1", "Sản xuất", "Phòng hộ", 2000], ["Xã 1", KHONG_CO, "Phòng hộ", 100]]);
    expect(k.manh.reduce((s, d) => s + Number(d.thuocTinh.dien_tich_m2), 0)).toBeCloseTo(4600, 1);
  });
  it("giữ hình, đổi loại; tách vùng mà loại giữ nguyên thì không tính là đổi", async () => {
    const k = await so(goi({ "1": [lo("1", "PH", 0, 0, 100, 100), lo("2", "SX", 200, 0, 100, 100)] }), goi({ "1": [lo("1", "SX", 0, 0, 100, 100), lo("2a", "SX", 200, 0, 50, 100), lo("2b", "SX", 250, 0, 50, 100)] }));
    expect(gon(k)).toEqual([["Xã 1", "Phòng hộ", "Sản xuất", 10000]]);
  });
  it("vùng nằm trên hai xã: mỗi xã chỉ nhận phần của mình", async () => {
    const f = hamDoi(HE, WGS84), ranh = [{ ten: "Xã 1", vung: [[o(-500, -500, 560, 1000).map(f)]] }, { ten: "Xã 2", vung: [[o(60, -500, 500, 1000).map(f)]] }];
    const v = (loai: string) => [lo("1", loai, 0, 0, 100, 100)];
    const k = await so(goi({ "1": v("PH"), "2": v("PH") }), goi({ "1": v("SX"), "2": v("SX") }), ranh);
    expect(k.dong.map((d) => [d.xa, Math.round(d.dienTich)])).toEqual([["Xã 1", 6000], ["Xã 2", 4000]]);
  });
  it("bản đồ vẽ chồng nhiều vùng: chỉ kê loại thật sự thêm, bớt", async () => {
    const nen = lo("9", "SX", 0, 0, 200, 200);
    const k = await so(goi({ "1": [nen, lo("1", "PH", 0, 0, 50, 50)] }), goi({ "1": [nen, lo("1", "PH", 0, 0, 60, 50), lo("2", "DD", 100, 100, 10, 10)] }));
    expect(gon(k)).toEqual([["Xã 1", KHONG_CO, "Phòng hộ", 500], ["Xã 1", KHONG_CO, "DD", 100]]);
    // hai vùng trùng hình đổi chỗ cho nhau: không có gì đổi
    const d = (a: string, b: string) => goi({ "1": [lo("1", a, 0, 0, 50, 50), lo("2", b, 0, 0, 50, 50)] });
    expect((await so(d("PH", "SX"), d("SX", "PH"))).dong).toEqual([]);
  });
  it("hai gói không cùng bản đồ: báo rõ", () => {
    expect(() => new SoGoi(goi({ "1": [] }), goi({ "1": [] }, { lop: [{ ma: "z", ten: "Khác", tenNgan: "K", truongMau: "loai", bang: {} }] }))).toThrow(/không có lớp vùng nào giống nhau/);
  });
});
