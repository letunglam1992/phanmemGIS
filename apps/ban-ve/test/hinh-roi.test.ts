/** Hình hỏng nặng (cung tròn quấn hàng chục vòng) từng làm "Quét mọi bản đồ" ăn hàng GB bộ nhớ tới treo máy. */
import { describe, expect, it } from "vitest";
import type { DoiTuong, ToaDo } from "../src/loi/kieu";
import { chiLay, dungHinh, giaoHinh, giaoVoiRanh, quaRoi, vungHopLe } from "../src/loi/phan-tich/hinh-hoc";
import { hinhRanh } from "../src/loi/danh-muc";
import { quetGoi } from "../src/nen/quet-nen";
import { ganCan, taoCauChi } from "../src/nen/cau-chi-bo-nho";

const he = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 } as const;
const X = 500_000, Y = 2_350_000;
const vung = (toaDo: ToaDo[], them: Partial<DoiTuong> = {}): DoiTuong => ({ id: "a", loai: "vung", toaDo, thuocTinh: {}, ...them });
/** vòng tròn quấn `n` vòng, bán kính rung nhẹ nên các vòng cắt nhau */
const cuon = (n: number): ToaDo[] => Array.from({ length: n * 160 }, (_, i): ToaDo => { const g = (i / 160) * 2 * Math.PI * 1.003, r = 50 + 3 * Math.sin(i * 2.399); return [X + 100 + r * Math.cos(g), Y + 100 + r * Math.sin(g)]; });
const o = (x: number, y: number, c: number): ToaDo[] => [[x, y], [x + c, y], [x + c, y + c], [x, y + c]];
const lo = (v: ToaDo[], stt: string) => ({ phan: [[v]], thuocTinh: { nguon_stt: stt, LOAI: "1" } });

describe("hình hỏng nặng", () => {
  it("nhận ra và bỏ ngay, không dựng lại", () => {
    const d = vung(cuon(60)), t = performance.now(), r = vungHopLe(d);
    expect(r).toMatchObject({ g: null, daSua: true, quaRoi: true });
    expect(performance.now() - t).toBeLessThan(5000);
  });
  it("vùng tự cắt thường gặp vẫn được dựng lại như cũ", () => {
    const no = vung([[X, Y], [X + 10, Y + 10], [X + 10, Y], [X, Y + 10]]);
    expect(quaRoi(no)).toBe(false);
    expect(vungHopLe(no).g!.getArea()).toBeCloseTo(50, 6);
  });
  it("ranh hỏng thì dừng và nói rõ, không đo thiếu", () => {
    expect(() => hinhRanh([vung(o(X, Y, 10)), vung(cuon(60), { id: "b" })], he, he)).toThrow(/Ranh có vùng bị hỏng nặng/);
  });
  it("quét: vẫn ra các loại khác, kèm câu báo số thứ tự hình hỏng", async () => {
    const tien: string[] = [];
    const goi = { ngayTao: "2026-01-01", he, truong: ["LOAI"], nguon: { tep: "thu" }, chuDe: "thu", tenChuDe: "Gói thử", lop: [{ ma: "a", ten: "Gói thử", truongMau: "LOAI", bang: { 1: { nhan: "Loại 1", mau: "#ff0000" } } }], xa: [{ ma: "1", ten: "Xã thử", soLo: 2, khung: [X, Y, X + 300, Y + 300] }] };
    const [k] = await quetGoi([{ id: "r", ten: "r", doiTuong: [vung(o(X, Y, 200))], he }], he, { canManh: true },
      { cacGoi: async () => [goi] as never, xa: async () => [lo(o(X + 150, Y, 100), "7"), lo(cuon(60), "38165")] as never }, (s) => tien.push(s));
    expect(k!.lop[0]!.muc[0]!.dienTich).toBeCloseTo(5000, 4);
    expect(k!.luuY).toHaveLength(1);
    expect(k!.luuY![0]).toMatch(/1 vùng.*KHÔNG có trong kết quả.*38165/);
    expect(tien.join()).toMatch(/Xã thử/);
  });
});

it("giao với ranh nhiều đỉnh: nhanh nhưng bằng đúng phép giao thường", () => {
  const n = 720, tron = (r: number): ToaDo[] => Array.from({ length: n }, (_, i): ToaDo => { const g = (i / n) * 2 * Math.PI, q = r * (1 + 0.15 * Math.sin(9 * g)); return [X + q * Math.cos(g), Y + q * Math.sin(g)]; });
  const ranh = dungHinh(vung(tron(1000), { lo: [tron(300)] }))!, f = giaoVoiRanh(ranh);
  let cat = 0;
  for (let x = -1300; x < 1300; x += 137) for (let y = -1300; y < 1300; y += 137) {
    const h = dungHinh(vung([[X + x, Y + y], [X + x + 150, Y + y + 20], [X + x + 120, Y + y + 160], [X + x - 10, Y + y + 110]]))!;
    const a = chiLay(f(h), "Polygon").getArea(), b = chiLay(giaoHinh(ranh, h), "Polygon").getArea();
    expect(Math.abs(a - b)).toBeLessThan(1e-3);
    if (b > 0 && b < h.getArea() - 1) cat++;
  }
  expect(cat).toBeGreaterThan(20);
});

describe("cầu chì bộ nhớ", () => {
  const G = 2 ** 30, b = (trong: number, capPhat = 8 * G) => ({ tong: 16 * G, trong, capPhat });
  it("chỉ dừng khi gần cạn hai lần liền và chính việc này đã chiếm nhiều", () => {
    const c = taoCauChi();
    expect([b(6 * G), b(0.5 * G), b(3 * G), b(0.5 * G), b(0.4 * G)].map(c)).toEqual([false, false, false, false, true]);
  });
  it("máy đã cạn sẵn vì phần mềm khác thì không dừng việc", () => {
    const c = taoCauChi();
    expect([b(0.6 * G), b(0.5 * G), b(0.5 * G)].map(c)).toEqual([false, false, false]);
  });
  it("cạn cả tệp tráo cũng là cạn", () => expect(ganCan(b(3 * G, 0.3 * G))).toBe(true));
});
