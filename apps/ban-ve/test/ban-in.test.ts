import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { boCuc, chuanBiIn, KHO_GIAY, MM, mucChuGiai, phamViKhung, soTron, tyLeVua, xuatBanIn, type KhoGiay, type TuyChonIn } from "../src/loi/xuat/ban-in";
import { taoLop, type LopDuLieu, type ToaDo } from "../src/loi/kieu";
import type { HeToaDo } from "../src/loi/he-toa-do";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const doc = (f: string) => new Uint8Array(readFileSync(new URL(`../tai-nguyen/phong/${f}`, import.meta.url)));
const PHONG = { thuong: doc("LiberationSerif-Regular.ttf"), dam: doc("LiberationSerif-Bold.ttf") };
const o = (e: number, n: number, w: number, h = w): ToaDo[] => [[e, n], [e + w, n], [e + w, n + h], [e, n + h]];
const tc = (them: Partial<TuyChonIn> = {}): TuyChonIn => ({ kho: "A3", ngang: true, tyLe: 2000, tam: [480200, 2350200], he: HE, tieuDe: "BẢN ĐỒ THỬ", luoi: null, nhan: true, chuGiai: true, khungTen: { donVi: "Đơn vị", duAn: "Dự án", nguoiLap: "", nguoiKiem: "", ngay: "22/12/2026", ghiChu: "" }, ...them });
const lop = (): LopDuLieu => taoLop("Thửa", "ve", HE, [{ id: "a", loai: "vung", toaDo: o(480100, 2350100, 200), lo: [o(480150, 2350150, 20)], nhan: "Thửa 1", thuocTinh: {} }]);
const noiDung = (pdf: Uint8Array) => {
  const b = Buffer.from(pdf), ra: string[] = [];
  for (let i = b.indexOf("stream\n"); i >= 0; i = b.indexOf("stream\n", i + 7)) {
    if (b.subarray(i - 3, i).toString() === "end") continue;
    try {
      ra.push(inflateSync(b.subarray(i + 7)).toString("latin1"));
    } catch { /* luồng không nén */ }
  }
  return ra;
};

describe("trang in bản đồ", () => {
  it("cạnh 200 m ở 1:2000 dài đúng 100 mm trên giấy, tâm khung đúng tọa độ", async () => {
    const t = tc(), cb = chuanBiIn([lop()], t), v = cb.lop[0]!.hinh[0]!.v[0]!, { khung } = boCuc(t);
    expect(Math.hypot(v[1]![0] - v[0]![0], v[1]![1] - v[0]![1])).toBeCloseTo(100, 9);
    expect((v[0]![0] + v[1]![0]) / 2).toBeCloseTo(khung.x + khung.w / 2, 9);
    const { pdf } = await xuatBanIn([lop()], t, PHONG, null);
    const form = noiDung(pdf).find((s) => s.includes("B*"))!;
    const d = [...form.matchAll(/^([\d.]+) ([\d.]+) [ml]$/gm)].map((m) => [Number(m[1]), Number(m[2])]);
    expect((d[1]![0]! - d[0]![0]!) / MM).toBeCloseTo(100, 2);
    expect(form.match(/^h$/gm)).toHaveLength(2); // vành ngoài + lỗ trong cùng một phép tô chẵn–lẻ
  });
  it("mọi khổ giấy: đúng kích thước trang, khung không chồng bảng và nằm trong giấy", async () => {
    for (const kho of Object.keys(KHO_GIAY) as KhoGiay[])
      for (const ngang of [true, false]) {
        const b = boCuc({ kho, ngang });
        expect(ngang ? b.khung.x + b.khung.w < b.bang.x : b.khung.y > b.bang.y + b.bang.h).toBe(true);
        expect(b.khung.x > 0 && b.khung.y > 0 && b.khung.x + b.khung.w < b.W && b.khung.y + b.khung.h < b.H).toBe(true);
        const { pdf } = await xuatBanIn([lop()], tc({ kho, ngang }), PHONG, null);
        const m = /MediaBox \[ ?0 0 ([\d.]+) ([\d.]+)/.exec(Buffer.from(pdf).toString("latin1"))!;
        expect(Number(m[1]) / MM).toBeCloseTo(b.W, 1);
        expect(Number(m[2]) / MM).toBeCloseTo(b.H, 1);
      }
  });
  it("tỷ lệ tự chọn chứa trọn dữ liệu và là tỷ lệ chuẩn", () => {
    const pv: [number, number, number, number] = [480000, 2350000, 481234, 2350800], t = tyLeVua(pv, "A4", false);
    const k = phamViKhung({ kho: "A4", ngang: false, tyLe: t, tam: [480617, 2350400] });
    expect(k[0] <= pv[0] && k[1] <= pv[1] && k[2] >= pv[2] && k[3] >= pv[3]).toBe(true);
    expect(t).toBe(10000);
    expect([0.3, 1, 35, 70, 180].map(soTron)).toEqual([0.5, 1, 50, 100, 200]);
  });
  it("lớp khác hệ được đổi sang hệ in; lớp chưa khai hệ bị loại và báo; hệ địa lý bị từ chối", () => {
    const wgs = taoLop("WGS", "kml", { loai: "WGS84" }, [{ id: "p", loai: "diem", toaDo: [[103.808, 21.245]], thuocTinh: {} }]);
    const r = chuanBiIn([wgs, { ...lop(), he: null }], tc({ tyLe: 100000 }));
    expect(r.lop).toHaveLength(1);
    expect(r.canhBao[0]).toMatch(/chưa khai báo hệ/);
    expect(() => chuanBiIn([lop()], tc({ he: { loai: "WGS84" } }))).toThrow(/hệ phẳng/);
  });
  it("chú giải gộp cùng loại của nhiều xã, chỉ gồm nhóm có trong khung", () => {
    const l = (xa: string, e: number, gt: string) => {
      const x = taoLop(`QH 3 loại rừng · ${xa}`, "mapinfo", HE, [{ id: xa, loai: "vung", toaDo: o(e, 2350100, 50), thuocTinh: { m: gt } }]);
      x.kieu = { ...x.kieu, mauTheo: { truong: "m", bang: { A: "#111111", B: "#222222", C: "#333333" }, nhan: { A: "Đặc dụng", B: "Phòng hộ", C: "Sản xuất" } } };
      return x;
    };
    const m = mucChuGiai(chuanBiIn([l("X", 480100, "A"), l("Y", 480200, "A"), l("Z", 480160, "B"), l("Xa", 580000, "C")], tc()).lop);
    expect(m).toHaveLength(1);
    expect(m[0]!.muc.map((x) => x.ten).sort()).toEqual(["Phòng hộ", "Đặc dụng"].sort());
  });
  it("chú giải dài sang trang phụ, không mất mục", async () => {
    const x = taoLop("Loại đất", "mapinfo", HE, Array.from({ length: 180 }, (_, i) => ({ id: `d${i}`, loai: "vung" as const, toaDo: o(480000 + (i % 20) * 15, 2350100 + Math.floor(i / 20) * 15, 10), thuocTinh: { m: `L${i}` } })));
    x.kieu = { ...x.kieu, mauTheo: { truong: "m", bang: Object.fromEntries(Array.from({ length: 180 }, (_, i) => [`L${i}`, "#336699"])) } };
    const { pdf } = await xuatBanIn([x], tc({ kho: "A4" }), PHONG, null);
    const trang = Buffer.from(pdf).toString("latin1").match(/\/Type \/Page\b/g)!.length;
    expect(trang).toBeGreaterThan(1);
    expect(noiDung(pdf).filter((s) => s.startsWith("/G")).map((s) => s.match(/B\*/g)!.length).reduce((a, b) => a + b, 0)).toBe(180);
  });
});
