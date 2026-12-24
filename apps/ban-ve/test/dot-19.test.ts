/** Ảnh vệ tinh kèm tệp xuất: khung ảnh, JGW, trang ảnh trong Excel, nền sơ đồ khu đất. */
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import type { HeToaDo } from "../src/loi/he-toa-do";
import type { DoiTuong } from "../src/loi/kieu";
import { khungAnh, rongAnhNen, tepJgw } from "../src/loi/xuat/anh-thua";
import { choAnhNen, hinhSoDo, khungNenSoDo } from "../src/loi/xuat/so-do";
import { excelDoThua, lapBangDo } from "../src/loi/xuat/toa-do-thua";

const HE = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 } as HeToaDo, X = 490000, Y = 2350000;
const o = (id: string, x: number, y: number, w: number, h: number): DoiTuong => ({ id, loai: "vung", nhan: id, thuocTinh: {}, toaDo: [[X + x, Y + y], [X + x + w, Y + y], [X + x + w, Y + y + h], [X + x, Y + y + h]] });
const bang = lapBangDo([o("A", 0, 0, 40, 50), o("B", 40, 0, 200, 20)], { he: HE, tienTo: "", le: 3, nguon: "Nguồn thử", duAn: "Thử" });
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

describe("ảnh vệ tinh kèm thửa", () => {
  it("khung 4:3, phủ thửa, chừa đủ lề", () => {
    for (const i of [undefined, 0, 1]) {
      const k = khungAnh(bang, i), t = i === 0 ? [0, 0, 40, 50] : i === 1 ? [40, 0, 240, 20] : [0, 0, 240, 50];
      expect((k[2] - k[0]) / (k[3] - k[1])).toBeCloseTo(4 / 3, 9);
      expect([k[0] <= X + t[0]! - 10, k[1] <= Y + t[1]! - 10, k[2] >= X + t[2]! + 10, k[3] >= Y + t[3]! + 10]).toEqual([true, true, true, true]);
    }
  });
  it("JGW ghi tâm điểm ảnh trên cùng bên trái; cỡ ảnh có giới hạn", () => {
    expect(tepJgw([1000, 2000, 1400, 2300], 800).trim().split("\r\n").map(Number)).toEqual([0.5, 0, 0, -0.5, 1000.25, 2299.75]);
    expect([rongAnhNen([0, 0, 30, 20]), rongAnhNen([0, 0, 300, 200]), rongAnhNen([0, 0, 9000, 6000])]).toEqual([800, 2000, 4000]);
  });
  it("Excel: có ảnh thì thêm trang Ảnh vệ tinh, không thì như cũ", async () => {
    const mo = async (u: Uint8Array) => { const w = new ExcelJS.Workbook(); await w.xlsx.load(u.buffer as ArrayBuffer); return w; };
    expect((await mo(await excelDoThua(bang))).worksheets.map((w) => w.name)).toEqual(["Tọa độ thửa", "Danh sách mốc", "Tổng hợp"]);
    const w = await mo(await excelDoThua(bang, [{ ten: "Toàn khu", jpg: JPG, rong: 1600, cao: 1240, ghiChu: "g" }, { ten: "A", jpg: JPG, rong: 1200, cao: 930, ghiChu: "h" }]));
    expect(w.getWorksheet("Ảnh vệ tinh")!.getImages()).toHaveLength(2);
  });
  it("sơ đồ: ảnh nền phủ kín khung PDF, Word ở mọi chiều cao, đặt đúng tọa độ; ghi nguồn trên hình", () => {
    for (const d of [o("A", 0, 0, 40, 50), o("B", 0, 0, 200, 20), o("C", 0, 0, 12, 300)]) for (const tl of [null, 500]) {
      const khung = khungNenSoDo(d, tl);
      for (const [W, H] of [[178, 105], [178, 128], [178, 150], [160, 110]] as const) {
        const h = hinhSoDo({ d, ke: [], tuCat: false, anh: { khung, nguon: "Ảnh: thử" } }, { danhSo: "goc", tyLe: tl, hienCanh: true, hienKe: false }, W, H), c = choAnhNen(h, khung);
        expect([c.x <= 0, c.y <= 0, c.x + c.w >= W, c.y + c.h >= H]).toEqual([true, true, true, true]);
        // điểm góc thửa: vị trí trên ảnh trùng vị trí nét vẽ
        const p = d.toaDo[0]!, v = h.vung[0]![0]!;
        expect(c.x + ((p[0] - khung[0]) / (khung[2] - khung[0])) * c.w).toBeCloseTo(v[0], 6);
        expect(c.y + ((p[1] - khung[1]) / (khung[3] - khung[1])) * c.h).toBeCloseTo(v[1], 6);
        expect(h.chu.some((x) => x.t === "Ảnh: thử")).toBe(true);
      }
    }
  });
});
