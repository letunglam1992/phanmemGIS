/** Đợt 24: màu theo loại và khung nhìn khi xuất CAD, lưu dự án ghi dần, diện tích đã trừ phần chồng, chú giải theo màu. */
import { describe, expect, it } from "vitest";
import { docDgn, docDxf, vaxDouble } from "@gpmb/gis";
import { ghiDgn } from "../src/loi/xuat/dgn";
import { ghiDxf, mauAci } from "../src/loi/xuat/dxf";
import { ghiDwg } from "../src/loi/xuat/dwg";
import { ghiKml } from "../src/loi/xuat/kml";
import type { DoiTuong } from "../src/loi/kieu";
import type { LopXuat } from "../src/loi/xuat/chung";
import { docDuAn, duAnMoi, ghiDuAn, ghiDuAnDan, nenKhoi } from "../src/loi/du-an";
import { giaiMaPhang, laNhanToaDo, lopCuaGoi, maHoaXa, sachNhanToaDo, type ChiMucGoiRung } from "../src/loi/rung/goi-du-lieu";
import { dienTichQuet } from "../src/nen/dien-tich-quet";
import { thongKeXa } from "../src/nen/thong-ke-xa";
import { lapBang } from "../src/giao-dien/HopThongKeXa";
import type { ToaDo } from "../src/loi/kieu";

const X0 = 500_000, Y0 = 2_350_000;
const o = (i: number, loai: string): DoiTuong => ({ id: `${i}`, loai: "vung", toaDo: [[X0 + i * 100, Y0], [X0 + i * 100 + 90, Y0], [X0 + i * 100 + 90, Y0 + 80], [X0 + i * 100, Y0 + 80]], thuocTinh: { loai } });
const lop: LopXuat = { ten: "Rừng", mau: "#123456", mauTheo: { truong: "loai", bang: { A: "#fff0b4", B: "#b4ffb4", C: "none" }, khac: "#d2d2d2" }, doiTuong: [o(0, "A"), o(1, "B"), o(2, "C"), o(3, "?"), o(4, "A")] };
const int32 = (b: Uint8Array, p: number) => (((b[p + 1]! << 8) | b[p]!) << 16) | (b[p + 3]! << 8) | b[p + 2]!;

describe("DGN: màu theo loại, khung nhìn", () => {
  const u8 = ghiDgn([lop], { hienNhan: false }), ban = docDgn(u8);
  it("mỗi vùng mang đúng mã màu của loại, tra qua bảng màu ghi trong tệp", () => {
    // bản ghi bảng màu: kiểu 5, level 1; màu nền ở byte 38, màu số i ở byte 41 + 3i
    let p = 0;
    while (!((u8[p + 1]! & 127) === 5 && (u8[p]! & 63) === 1)) p += 4 + 2 * (u8[p + 2]! | (u8[p + 3]! << 8));
    expect(4 + 2 * (u8[p + 2]! | (u8[p + 3]! << 8))).toBe(806);
    const mau = (i: number) => `#${[0, 1, 2].map((k) => u8[p + 41 + i * 3 + k]!.toString(16).padStart(2, "0")).join("")}`;
    const v = ban.phanTu.filter((x) => x.loai === "VUNG");
    expect(v.map((x) => mau(x.mau))).toEqual(["#fff0b4", "#b4ffb4", "#123456", "#d2d2d2", "#fff0b4"]);
    expect([0, 1, 2, 3].map(mau)).toEqual(["#ffffff", "#0000ff", "#00ff00", "#ff0000"]);
    expect(ban.canhBao).toEqual([]);
  });
  it("cả 8 khung nhìn chứa trọn dữ liệu và ở giữa", () => {
    const dv = new DataView(u8.buffer, u8.byteOffset), kb = [X0, Y0, X0 + 490, Y0 + 80], uor = 10_000, gx = -vaxDouble(dv, 1240) / uor, gy = -vaxDouble(dv, 1248) / uor;
    for (let v = 0; v < 8; v++) {
      const q = 46 + v * 118, x = int32(u8, q + 10) / uor + gx, y = int32(u8, q + 14) / uor + gy, dx = int32(u8, q + 22) / uor, dy = int32(u8, q + 26) / uor;
      expect(x < kb[0]! && y < kb[1]! && x + dx > kb[2]! && y + dy > kb[3]!).toBe(true);
      expect(x + dx / 2).toBeCloseTo((kb[0]! + kb[2]!) / 2, 2);
      expect(dx).toBeLessThan(490 * 1.2);
      expect([0, 4, 8, 1].map((i) => vaxDouble(dv, q + 34 + i * 8))).toEqual([1, 1, 1, 0]);
    }
  });
  it("trên 247 màu khác nhau vẫn ghi được, màu thừa lấy màu gần nhất", () => {
    const ds = Array.from({ length: 400 }, (_, i) => o(i, `L${i}`)), bang = Object.fromEntries(ds.map((_, i) => [`L${i}`, `#${(0x404040 + i * 1973).toString(16)}`]));
    const b = docDgn(ghiDgn([{ ...lop, mauTheo: { truong: "loai", bang }, doiTuong: ds }], { hienNhan: false }));
    const so = b.phanTu.filter((x) => x.loai === "VUNG").map((x) => x.mau);
    expect(so).toHaveLength(400);
    expect(Math.max(...so)).toBeLessThan(255);
  });
});

describe("DXF, DWG, KML: màu theo loại", () => {
  it("DXF: đối tượng khác màu lớp có mã 62 riêng", () => {
    const v = docDxf(new TextEncoder().encode(ghiDxf([lop], { hienNhan: false }))).phanTu.filter((x) => x.loai === "VUNG");
    expect(v.map((x) => x.mau)).toEqual(["#fff0b4", "#b4ffb4", "#123456", "#d2d2d2", "#fff0b4"].map(mauAci));
  });
  it("DWG: ghi được, có màu riêng", async () => {
    const { DwgReader } = await import("@node-projects/acad-ts");
    const u = ghiDwg([lop], { hienNhan: false });
    const doc = DwgReader.readFromStream(u.buffer.slice(u.byteOffset, u.byteOffset + u.length) as ArrayBuffer);
    const mau = [...doc.modelSpace!.entities].map((e) => (e.color.isByLayer ? mauAci(lop.mau) : e.color.index));
    expect(mau).toEqual(["#fff0b4", "#b4ffb4", "#123456", "#d2d2d2", "#fff0b4"].map(mauAci));
  });
  it("KML: mỗi loại một kiểu, loại chỉ vẽ viền không tô nền", () => {
    const x = ghiKml("t", [{ ten: "Rừng", mau: lop.mau, doDuc: 1, doDucNen: 1, netDay: 1, mauTheo: lop.mauTheo, doiTuong: lop.doiTuong }]);
    const kieu = [...x.matchAll(/<styleUrl>#(.*?)<\/styleUrl>/g)].map((m) => new RegExp(`<Style id="${m[1]}">.*?<PolyStyle><color>(.*?)</color><fill>(.)`).exec(x)!.slice(1, 3).join(" "));
    expect(kieu).toEqual(["ffb4f0ff 1", "ffb4ffb4 1", "ff563412 0", "ffd2d2d2 1", "ffb4f0ff 1"]);
  });
});

const vu = (x: number, y: number, a: number, b = a): ToaDo[] => [[x, y], [x + a, y], [x + a, y + b], [x, y + b]];
describe("diện tích hợp trong ranh bằng quét dải", () => {
  const ranh = [vu(0, 0, 100)];
  it("chồng nhau tính một lần, phần ngoài ranh bỏ, lỗ trừ ra", () => {
    const r = dienTichQuet([[vu(10, 10, 20)], [vu(20, 20, 20)], [vu(90, 90, 40)], [vu(50, 50, 20), vu(55, 55, 5)], [vu(200, 0, 10)]], ranh);
    expect(r.cong).toBeCloseTo(400 + 400 + 100 + 375, 6);
    expect(r.hop).toBeCloseTo(700 + 100 + 375, 6);
  });
  it("cạnh xiên cắt nhau giữa dải: hai tam giác chéo", () => {
    // (0,0)-(100,0)-(0,100) và (100,0)-(100,100)-(0,0)... phần chung là tam giác đáy 100 cao 50
    const r = dienTichQuet([[[[0, 0], [100, 0], [0, 100]]], [[[0, 0], [100, 0], [100, 100]]]], ranh);
    expect(r.cong).toBeCloseTo(10_000, 6);
    expect(r.hop).toBeCloseTo(7500, 0);
  });
  it("ranh có lỗ, vùng trùng khít nhau, vùng rỗng", () => {
    expect(dienTichQuet([[vu(0, 0, 100)], [vu(0, 0, 100)]], [vu(0, 0, 100), vu(40, 40, 20)])).toEqual({ hop: expect.closeTo(9600, 6), cong: expect.closeTo(19_200, 6) });
    expect(dienTichQuet([], ranh)).toEqual({ hop: 0, cong: 0 });
  });
  it("chia ô khi nhiều đỉnh: vẫn đúng", () => {
    const tron = (x: number, y: number, r: number, n: number) => Array.from({ length: n }, (_, i): ToaDo => [x + r * Math.cos((i * 2 * Math.PI) / n), y + r * Math.sin((i * 2 * Math.PI) / n)]);
    const n = 4000, s = (n / 2) * Math.sin((2 * Math.PI) / n) * 30 * 30, r = dienTichQuet([[tron(50, 50, 30, n)], [tron(50, 50, 30, n)]], ranh);
    expect(r.hop).toBeCloseTo(s, 4);
    expect(r.cong).toBeCloseTo(2 * s, 4);
  });
});

describe("thống kê theo xã: cột đối chiếu, ghi chú xã vắng", () => {
  const he = { loai: "vn2000", ktt: 104, mui: 3 } as never;
  const lo = (x: number, a: number, l: string) => ({ phan: [[vu(x, 0, a, 100)]], thuocTinh: { l } });
  const khoi = giaiMaPhang(maHoaXa([lo(0, 100, "A"), lo(50, 100, "A")] as never, ["l"], { luoi: 100 } as never));
  const lop = { ma: "q", ten: "Lớp", bang: { A: { nhan: "A", mau: "#fff000" } }, truongMau: "l" } as never;
  const o = new Set<string>();
  for (let x = -2; x < 3; x++) for (let y = -2; y < 3; y++) o.add(`${x},${y}`);
  const ranh = { vanh: [vu(0, 0, 120, 100)], o, g: null } as never;
  it("gói cộng nguyên lô: cột cũ giữ nguyên, thêm phần nằm trong ranh", () => {
    const k = thongKeXa("1", khoi, [lop], ranh, false)[0]!;
    expect(k.loai["A"]).toEqual([2, expect.closeTo(20_000, 3)]);
    expect(k.trong).toBeCloseTo(10_000 + 7000, 3);
    expect(k.hop).toBeUndefined();
  });
  it("ghi chú nêu xã không có đối tượng và xã chỉ có điểm", () => {
    const xa = new Map(["1", "2", "3"].map((m) => [m, { ten: `Xã ${m}`, vung: [] }]));
    const g = { quyTacGan: "không cắt theo ranh", he, nguon: { tep: "t" }, ngayTao: "2026-01-01" } as never;
    const b = lapBang({ g, l: lop } as never, [{ ma: "1", lop: "q", loai: { A: [1, 5000] }, soLoi: 0, hop: 4000, khongVung: false }, { ma: "2", lop: "q", loai: {}, soLoi: 0, hop: 0, khongVung: true }], xa);
    expect(b.cotDoi).toBe("Đã trừ phần chồng");
    expect(b.dong.map((d) => [d.ma, d.doi])).toEqual([["1", 4000]]);
    expect(b.ghiChu.join("\n")).toContain("1 xã, phường không có đối tượng nào trong gói dữ liệu này: Xã 3.");
    expect(b.ghiChu.join("\n")).toContain("1 xã, phường chỉ có điểm hoặc đường trong gói, không có vùng để tính diện tích: Xã 2.");
    // chỉ tính một xã: không kể các xã ngoài phạm vi
    expect(lapBang({ g, l: lop } as never, [{ ma: "1", lop: "q", loai: { A: [1, 5000] }, soLoi: 0, hop: 4000, khongVung: false }], xa, ["1"]).ghiChu.join()).not.toContain("Xã 3");
  });
});

describe("chú giải: bỏ nhãn là tọa độ", () => {
  it("chỉ bỏ cặp tọa độ, giữ mã loại đất và tên", () => {
    expect(["448306.61,2368109.50", "xy=474800.83,2378584.66"].map(laNhanToaDo)).toEqual([true, true]);
    expect(["CAN", "RPH,HNK", "Khu du lịch 1330ha", "220KV"].map(laNhanToaDo)).toEqual([false, false, false, false]);
    expect(sachNhanToaDo("Màu #ff5046 (170 vùng) — nhãn thường gặp: CAN; 448306.61,2368109.50; RPH,HNK")).toBe("Màu #ff5046 (170 vùng) — nhãn thường gặp: CAN; RPH,HNK");
    expect(sachNhanToaDo("Màu #1 (1 vùng) — nhãn thường gặp: 448306.61,2368109.50")).toBe("Màu #1 (1 vùng)");
    const c = { lop: [{ ma: "a", bang: { x: { nhan: "Đất ở", mau: "#fff" } } }] } as unknown as ChiMucGoiRung;
    expect(lopCuaGoi(c)[0]).toBe(c.lop![0]);
    expect(lopCuaGoi(c)).toBe(lopCuaGoi(c));
  });
});

describe("lưu dự án ghi dần", () => {
  const da = { ...duAnMoi("Thử"), lop: [{ id: "l", ten: "L", hien: true, khoa: false, he: null, kieu: {} as never, doiTuong: Array.from({ length: 60 }, (_, i) => o(i, `T${i}`)) }] } as never as Parameters<typeof ghiDuAn>[0];
  it("ghi từng khối theo thứ tự, đọc lại đúng như ghi một lần", async () => {
    const manh: Uint8Array[] = [], td: number[] = [];
    let cung = 0, nhieu = 0;
    await ghiDuAnDan(da, async (b) => void manh.push(b.slice()), { nguong: 1, tienDo: (x) => td.push(x), nen: async (b) => { nhieu = Math.max(nhieu, ++cung); await new Promise((r) => setTimeout(r, 1)); const k = await nenKhoi(b); cung--; return k; } });
    const lai = await docDuAn(new Uint8Array(Buffer.concat(manh)));
    expect(lai.lop[0]!.doiTuong.map((d) => [d.id, d.toaDo])).toEqual(da.lop[0]!.doiTuong.map((d) => [d.id, d.toaDo]));
    expect(td.at(-1)).toBe(1);
    expect(nhieu).toBeLessThanOrEqual(3);
  });
  it("dự án nhỏ ghi một lần; lỗi ghi đĩa được báo ra", async () => {
    const manh: Uint8Array[] = [];
    await ghiDuAnDan(da, (b) => void manh.push(b));
    expect(manh).toHaveLength(1);
    expect((await docDuAn(manh[0]!)).lop[0]!.doiTuong).toHaveLength(60);
    await expect(ghiDuAnDan(da, () => Promise.reject(new Error("đầy ổ")), { nguong: 1 })).rejects.toThrow("đầy ổ");
  });
});
