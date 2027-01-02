/** Bản 1.1.13: quét ranh với mọi gói, so tác động khi thay gói, lọc vùng đỏ, đọc bảng tọa độ trong PDF. */
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { describe, expect, it } from "vitest";
import type { HeToaDo } from "../src/loi/he-toa-do";
import { taoLop, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import type { ChiMucGoiRung, LoRung } from "../src/loi/rung/goi-du-lieu";
import { quetGoi } from "../src/nen/quet-nen";
import { tinhHienTrang, type KhoGoi } from "../src/nen/hien-trang-nen";
import { soTacDong } from "../src/loi/tac-dong";
import { phanTichChongLan } from "../src/loi/phan-tich/chong-lan";
import { cacLoaiLoc, LOC_TRONG, locKetQua, traLoai } from "../src/loi/phan-tich/loc-ket-qua";
import { docPdf } from "../src/loi/ho-so/doc-pdf";
import { mucTuBang } from "../src/loi/ho-so/kiem-dau-vao";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const X = 500000, Y = 2350000;
const o = (x: number, y: number, r: number, c = r): ToaDo[] => [[X + x, Y + y], [X + x + r, Y + y], [X + x + r, Y + y + c], [X + x, Y + y + c]];
const vung = (id: string, v: ToaDo[], thuocTinh: DoiTuong["thuocTinh"] = {}): DoiTuong => ({ id, loai: "vung", toaDo: v, thuocTinh });
const lo = (v: ToaDo[], thuocTinh: LoRung["thuocTinh"]): LoRung => ({ thuocTinh, phan: [[v]] }) as LoRung;
const cm = (chuDe: string, xa: string[], them: Partial<ChiMucGoiRung> = {}): ChiMucGoiRung => ({
  loai: "du-lieu-rung-theo-xa", phienBan: 3, chuDe, tenChuDe: `Gói ${chuDe}`, ngayTao: "2026-12-01T00:00:00Z", nguon: { tep: "t", soBanGhi: 1 }, he: HE, moTaHe: "", canCuPhanNhom: "", quyTacGan: "", ghiChu: [],
  truong: ["nguon_stt", "loai"], xa: xa.map((ma) => ({ ma, ten: `Xã ${ma}`, soLo: 1, dienTich: 0, tep: "", khung: [X - 5000, Y - 5000, X + 5000, Y + 5000] })),
  lop: [{ ma: "v", ten: `Lớp ${chuDe}`, tenNgan: chuDe, truongMau: "loai", bang: { A: { nhan: "Loại A", mau: "#111111" }, B: { nhan: "Loại B", mau: "#222222" } } }], ...them,
});
const kho = (ds: [ChiMucGoiRung, Record<string, LoRung[]>][]): KhoGoi & { doc: string[] } => ({ doc: [], async cacGoi() { return ds.map((d) => d[0]); }, async xa(cd, ma) { this.doc.push(`${cd}:${ma}`); return ds.find((d) => d[0].chuDe === cd)![1][ma] ?? []; } });

const GOI = (): [ChiMucGoiRung, Record<string, LoRung[]>][] => [
  // lô 1 có mặt ở hai xã: chỉ tính một lần; lô 2, 3 cùng loại B chồng nhau 10×10
  [cm("qh", ["1", "2"]), { "1": [lo(o(0, 0, 50, 100), { nguon_stt: 1, loai: "A" })], "2": [lo(o(0, 0, 50, 100), { nguon_stt: 1, loai: "A" }), lo(o(50, 0, 30), { nguon_stt: 2, loai: "B" }), lo(o(70, 20, 30), { nguon_stt: 3, loai: "B" })] }],
  [cm("xa-khac", ["3"]), { "3": [lo(o(3000, 3000, 10), { nguon_stt: 1, loai: "A" })] }],
  [cm("mo", ["1"], { truong: ["nguon_stt", "MA", "TEN", "hinh", "loai"] }), { "1": [{ thuocTinh: { nguon_stt: 1, MA: "ĐA.1", TEN: "Mỏ đá", loai: "A" }, phan: [[[[X + 5, Y + 5]]]] } as LoRung, { thuocTinh: { nguon_stt: 2, loai: "B", hinh: "duong" }, phan: [[[[X - 50, Y + 50], [X + 150, Y + 50]]]] } as LoRung] }],
];
const RANH = { id: "r", ten: "Ranh", doiTuong: [vung("r", o(0, 0, 100))], he: HE };

describe("quét ranh với mọi gói", () => {
  it("diện tích từng loại, chỗ trùng tính một lần, điểm và đường tính riêng", async () => {
    const [k] = await quetGoi([RANH], HE, { canManh: true }, kho(GOI())), l = (m: string) => k!.lop.find((x) => x.chuDe === m)!;
    expect(k!.dienTich).toBeCloseTo(10000, 6);
    expect(l("qh").muc.map((m) => [m.nhan, Math.round(m.dienTich * 100) / 100, m.so])).toEqual([["Loại A", 5000, 1], ["Loại B", 1700, 2]]);
    expect(l("qh").khong).toBeCloseTo(3300, 6);
    expect(l("xa-khac").muc).toEqual([]);
    const mo = l("mo").muc;
    expect(mo.find((m) => m.nhan === "Loại A")).toMatchObject({ soDiem: 1, dienTich: 0, ten: ["ĐA.1 Mỏ đá"] });
    expect(mo.find((m) => m.nhan === "Loại B")!.dai).toBeCloseTo(100, 6);
    expect(l("mo").khong).toBeNull();
    expect(k!.manh!.map((d) => d.thuocTinh.dien_tich_m2)).toEqual([5000, 1700]);
  });
  it("khớp với Hiện trạng dự án ở loại không tự chồng, và phần không có dữ liệu", async () => {
    const d = kho(GOI()), [k] = await quetGoi([RANH], HE, {}, d), [h] = await tinhHienTrang([{ ten: "r", doiTuong: RANH.doiTuong }], HE, HE, [{ loai: "goi", chuDe: "qh", ma: "v" }], [], d);
    expect(k!.lop[0]!.muc[0]!.dienTich).toBeCloseTo(h!.nguon[0]!.nhom.find((n) => n.nhan === "Loại A")!.dienTich, 6);
    expect(k!.lop[0]!.khong).toBeCloseTo(h!.nguon[0]!.khong, 6);
  });
  it("nhiều ranh: mỗi xã đọc một lần; ranh hỏng không làm hỏng ranh khác; chỉ chạm cạnh thì không kể", async () => {
    const d = kho(GOI()), k = await quetGoi([RANH, { ...RANH, id: "b", doiTuong: [vung("b", o(-20, 0, 20))] }, { ...RANH, id: "c", doiTuong: [] }], HE, { chuDe: ["qh"] }, d);
    expect(d.doc).toEqual(["qh:1", "qh:2"]);
    expect(k.map((x) => [x.id, x.lop[0]?.muc.length ?? 0, !!x.loi])).toEqual([["r", 2, false], ["b", 0, false], ["c", 0, true]]);
  });
});

describe("tác động khi thay gói", () => {
  it("nêu loại tăng, giảm, mất, thêm; lệch làm tròn bỏ qua", async () => {
    const cu = GOI(), moi = GOI();
    moi[0]![1]["1"] = [lo(o(0, 0, 50, 60), { nguon_stt: 1, loai: "A" }), lo(o(0, 60, 50, 40), { nguon_stt: 9, loai: "C" })];
    moi[0]![1]["2"] = moi[0]![1]["2"]!.slice(1);
    const ranh = [RANH, { ...RANH, id: "xa", ten: "Ngoài", doiTuong: [vung("x", o(1000, 0, 20))] }, { ...RANH, id: "h", ten: "Hỏng", doiTuong: [] }];
    const t = soTacDong(await quetGoi(ranh, HE, { chuDe: ["qh"] }, kho(cu)), await quetGoi(ranh, HE, { chuDe: ["qh"] }, kho(moi)));
    expect(t.soXet).toBe(3);
    expect(t.hong).toEqual(["Hỏng"]);
    expect(t.duAn.map((d) => d.ten)).toEqual(["Ranh"]);
    expect(t.duAn[0]!.doi.map((d) => [d.nhan, Math.round(d.cu), Math.round(d.moi)]).sort()).toEqual([["C", 0, 2000], ["Loại A", 5000, 3000]]);
    expect(soTacDong(await quetGoi(ranh, HE, { chuDe: ["qh"] }, kho(cu)), await quetGoi(ranh, HE, { chuDe: ["qh"] }, kho(GOI()))).duAn).toEqual([]);
  });
});

describe("lọc vùng đỏ", () => {
  const r = taoLop("Ranh", "ve", HE, [vung("r", o(0, 0, 100))], 0), t = taoLop("Rừng", "ve", HE, [vung("t1", o(0, 0, 50), { l: "TN" }), vung("t2", o(90, 90, 20), { l: "TR" }), vung("t3", o(60, 0, 1), { l: "TN" }), vung("t4", o(-10, 50, 10), { l: "TR" })], 1);
  t.kieu.mauTheo = { truong: "l", bang: { TN: "#1", TR: "#2" }, nhan: { TN: "Rừng tự nhiên", TR: "Rừng trồng" } } as never;
  const { ketQua } = phanTichChongLan([r, t].map((l) => ({ id: l.id, ten: l.ten, doiTuong: l.doiTuong })), { nguong: 0.05, nguongDienTich: 0.01 } as never), loai = traLoai(ketQua, [r, t]);
  const ma = (ds: typeof ketQua) => ds.flatMap((k) => [k.a.doiTuongId, k.b.doiTuongId]).filter((x) => x !== "r").sort();
  it("theo loại lấy từ cột tô màu của lớp", () => {
    expect(cacLoaiLoc(ketQua, loai).map((x) => [x.nhan, x.so])).toEqual([["Rừng tự nhiên", 2], ["Rừng trồng", 2]]);
    expect(ma(locKetQua(ketQua, { ...LOC_TRONG, an: [`${t.id}|Rừng trồng`] }, loai))).toEqual(["t1", "t3"]);
  });
  it("theo diện tích: ẩn cả chỗ chỉ chạm cạnh; không lọc thì trả đúng mảng cũ", () => {
    expect(ma(locKetQua(ketQua, { ...LOC_TRONG, tu: 50 }, loai))).toEqual(["t1", "t2"]);
    expect(locKetQua(ketQua, LOC_TRONG, loai)).toBe(ketQua);
  });
  it("hai lớp không chia loại: lọc theo cặp lớp", () => {
    const k = cacLoaiLoc(ketQua, () => null);
    expect(k).toHaveLength(1);
    expect(k[0]!.nhan).toMatch(/Ranh|Rừng/);
  });
});

describe("PDF có chữ", () => {
  const DIEM = Array.from({ length: 30 }, (_, i) => { const g = (i / 30) * 2 * Math.PI; return [i + 1, (2350100 + 100 * Math.sin(g)).toFixed(3), (499900 + 120 * Math.cos(g)).toFixed(3), (20 + i / 10).toFixed(2)] as const; });
  const XC = [70, 140, 260, 380];
  async function tao(ve: (d: PDFDocument, chu: (t: ReturnType<PDFDocument["addPage"]>, s: string, x: number, y: number) => void) => void | Promise<void>) {
    const d = await PDFDocument.create(), p = await d.embedFont(StandardFonts.Helvetica);
    await ve(d, (t, s, x, y) => t.drawText(s, { x, y, size: 11, font: p }));
    return d.save();
  }
  const so = (m: ReturnType<typeof mucTuBang>) => m!.ds.flatMap((d) => d.toaDo.map((t) => [t[1].toFixed(3), t[0].toFixed(3)]));
  it("bảng sang trang được nối, đủ điểm, đúng X Y", async () => {
    const u8 = await tao((d, chu) => {
      for (const [a, b] of [[0, 18], [18, 30]] as const) {
        const t = d.addPage([595, 842]);
        if (!a) chu(t, "BANG TOA DO RANH GIOI KHU DAT, dien tich 37.400 m2", 70, 790);
        ["So hieu", "X (m)", "Y (m)", "Canh (m)"].forEach((s, c) => chu(t, s, XC[c]!, 760));
        DIEM.slice(a, b).forEach((h, i) => h.forEach((v, c) => chu(t, String(v), XC[c]!, 740 - i * 18)));
      }
    });
    const k = await docPdf(u8);
    expect(k.bang).toHaveLength(1);
    expect(k.trangAnh).toEqual([]);
    expect(k.doan.join("\n")).toContain("37.400 m2");
    const m = mucTuBang("a.pdf", "trang 1", k.bang[0]!.bang);
    expect(so(m).slice(0, 30)).toEqual(DIEM.map((h) => [h[1], h[2]]));
  });
  it("trang sau chỉ còn một, hai dòng vẫn nối; bảng của khu khác thì tách", async () => {
    const ve = (soCuoi: number, lap: boolean) => tao((d, chu) => {
      let t = d.addPage([595, 842]);
      const dau = () => ["TT", "X (m)", "Y (m)", "Canh"].forEach((s, c) => chu(t, s, XC[c]!, 760)), dong = (h: readonly (string | number)[], i: number) => h.forEach((v, c) => chu(t, String(v), XC[c]!, 740 - i * 18));
      dau(), DIEM.slice(0, 20).forEach(dong);
      t = d.addPage([595, 842]), chu(t, "2", 300, 820);
      if (lap) chu(t, "Khu thu hai", 70, 790), dau();
      DIEM.slice(lap ? 0 : 20, lap ? 12 : 20 + soCuoi).forEach(dong);
    });
    for (const n of [1, 2, 5]) {
      const k = await docPdf(await ve(n, false));
      expect(k.bang.map((b) => b.bang.length), `${n}`).toEqual([21 + n]);
    }
    expect((await docPdf(await ve(0, true))).bang.map((b) => [b.trang, b.bang.length])).toEqual([[1, 21], [2, 13]]);
  });
  it("trang xoay ngang và chữ xoay trên trang dọc", async () => {
    for (const cach of ["trang", "chu"]) {
      const u8 = await tao(async (d) => {
        const t = d.addPage([595, 842]), p = await d.embedFont(StandardFonts.Helvetica);
        if (cach === "trang") t.setRotation(degrees(90));
        const ve = (s: string, x: number, y: number) => t.drawText(s, { x: 595 - y, y: x, size: 11, font: p, rotate: degrees(90) });
        ["TT", "X (m)", "Y (m)", "Canh"].forEach((s, c) => ve(s, XC[c]!, 560));
        DIEM.slice(0, 20).forEach((h, i) => h.forEach((v, c) => ve(String(v), XC[c]!, 540 - i * 18)));
      });
      expect(so(mucTuBang("a", "", (await docPdf(u8)).bang[0]!.bang)).slice(0, 20), cach).toEqual(DIEM.slice(0, 20).map((h) => [h[1], h[2]]));
    }
  });
  it("trang chỉ có ảnh chụp thì báo số trang, không bịa chữ; trang trắng không tính", async () => {
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    const k = await docPdf(await tao(async (d) => { d.addPage(); const t = d.addPage(); t.drawImage(await d.embedPng(png), { x: 0, y: 0, width: 500, height: 700 }); }));
    expect(k).toMatchObject({ soTrang: 2, trangAnh: [2], doan: [], bang: [] });
  });
  it("tệp không phải PDF: báo lỗi dễ hiểu", async () => {
    await expect(docPdf(new TextEncoder().encode("khong phai pdf"))).rejects.toThrow(/hỏng/);
  });
});
