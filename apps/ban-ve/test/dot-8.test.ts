/** Lỗi tìm thấy ở lần rà soát sau bản 1.0.7. */
import { DOMParser } from "@xmldom/xmldom";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { LichSu } from "../src/loi/du-an";
import { phanTichChongLan } from "../src/loi/phan-tich/chong-lan";
import { tinhHienTrang, type KhoGoi } from "../src/nen/hien-trang-nen";
import { sangSo } from "../src/loi/bang-thuoc-tinh";
import { boDinhTrung, doiDinh } from "../src/loi/sua-dinh";
import type { HeToaDo } from "../src/loi/he-toa-do";
import type { ChiMucGoiRung, LoRung } from "../src/loi/rung/goi-du-lieu";
import { taoLop, type DoiTuong, type ToaDo } from "../src/loi/kieu";
import { xuatBangToaDo } from "../src/loi/xuat/bao-cao";
import { ghiKml } from "../src/loi/xuat/kml";

const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const o = (e: number, n: number, w: number, h = w): ToaDo[] => [[480000 + e, 2350000 + n], [480000 + e + w, 2350000 + n], [480000 + e + w, 2350000 + n + h], [480000 + e, 2350000 + n + h]];
const v = (id: string, t: ToaDo[]): DoiTuong => ({ id, loai: "vung", toaDo: t, thuocTinh: {}, nhan: id });
const d = (id: string, t: ToaDo[]): DoiTuong => ({ id, loai: "duong", toaDo: t, thuocTinh: {}, nhan: id });

describe("hoàn tác khi gõ, kéo liên tục", () => {
  it("cùng một việc trong ít giây chỉ là một bước, trả về trạng thái trước khi gõ", () => {
    const ls = new LichSu<string>();
    ls.ghi("", "Xóa lớp", undefined, 0);
    const chu = "Khu tái định cư bản Lùn, phường Tô Hiệu, tỉnh Sơn La, giai đoạn 2026-2030";
    for (let i = 0; i < chu.length; i++) ls.ghi(chu.slice(0, i), "Đổi tên dự án", "ten", 5000 + i * 200);
    expect(ls.hoanTac(chu)).toEqual({ tt: "", moTa: "Đổi tên dự án" });
    expect(ls.hoanTac("")?.moTa).toBe("Xóa lớp");
    expect(ls.lamLai("")?.moTa).toBe("Xóa lớp");
    expect(ls.lamLai("")?.tt).toBe(chu);
  });
  it("việc khác, việc cách xa, hoặc sau khi hoàn tác thì là bước riêng", () => {
    const ls = new LichSu<number>();
    expect(ls.ghi(0, "a", "a", 0)).toBe(true);
    expect(ls.ghi(1, "a", "a", 500)).toBe(false);
    expect(ls.ghi(2, "b", "b", 600)).toBe(true);
    expect(ls.ghi(3, "b", "b", 9000)).toBe(true);
    expect(ls.hoanTac(4)?.tt).toBe(3);
    expect(ls.ghi(3, "b", "b", 9100)).toBe(true);
    expect(ls.hoanTac(5)?.tt).toBe(3);
    // việc thường (vẽ, xóa…) làm liền nhau không bao giờ bị gộp
    expect([ls.ghi(1, "Vẽ", undefined, 1), ls.ghi(2, "Vẽ", undefined, 2)]).toEqual([true, true]);
  });
});

describe("kiểm tra chồng lấn", () => {
  it("lớp là bản sao của nhau (trùng mã đối tượng): không bỏ sót cặp nào", () => {
    const kq = phanTichChongLan([
      { id: "L1", ten: "Gốc", doiTuong: [v("x", o(0, 0, 100)), v("y", o(200, 0, 100))] },
      { id: "L2", ten: "Bản sao đã dời", doiTuong: [v("x", o(250, 0, 100)), v("y", o(50, 0, 100))] },
      { id: "L3", ten: "Bản sao", doiTuong: [v("x", o(0, 0, 100)), v("y", o(200, 0, 100))] },
    ]);
    const cap = kq.ketQua.filter((k) => k.dienTich).map((k) => [`${k.a.lopId}.${k.a.doiTuongId}`, `${k.b.lopId}.${k.b.doiTuongId}`].sort().join("-")).sort();
    expect(cap).toEqual(["L1.x-L2.y", "L1.x-L3.x", "L1.y-L2.x", "L1.y-L3.y", "L2.x-L3.y", "L2.y-L3.x"]);
    expect(kq.thongKe.soDoiTuongLienQuan).toBe(6);
  });
  it("hai đường cắt chéo là giao cắt, không phải gần trùng; đường song song sát nhau vẫn là gần trùng", () => {
    const loai = (a: ToaDo[], b: ToaDo[]) => phanTichChongLan([{ id: "1", ten: "1", doiTuong: [d("a", a)] }, { id: "2", ten: "2", doiTuong: [d("b", b)] }]).ketQua.map((k) => k.loai);
    for (const goc of [90, 60, 45, 30, 15]) {
      const r = (goc * Math.PI) / 180;
      expect(loai([[0, 0], [100, 0]], [[50 - 40 * Math.cos(r), -40 * Math.sin(r)], [50 + 40 * Math.cos(r), 40 * Math.sin(r)]]), `${goc}°`).toEqual(["GIAO_CAT"]);
    }
    expect(loai([[0, 0], [100, 0]], [[0, 0.02], [100, 0.03]])).toEqual(["TRUNG_DUONG"]);
    expect(loai([[0, 0], [100, 0]], [[0, 0.02], [100, -0.02]])).toEqual(["TRUNG_DUONG"]);
  });
});

it("hiện trạng: hai bản đồ lọc khác nhau từ một gói không dùng lẫn diện tích phủ của nhau", async () => {
  const lo = (x: ToaDo[], nhom: string): LoRung => ({ phan: [[x]], thuocTinh: { nhom } });
  const goi: ChiMucGoiRung = {
    loai: "du-lieu-rung-theo-xa", phienBan: 2, chuDe: "thu", ngayTao: "2026-12-22T00:00:00Z", nguon: { tep: "thu", soBanGhi: 2 }, he: HE, moTaHe: "thử", canCuPhanNhom: "thử", quyTacGan: "thử", truong: ["nhom"], ghiChu: [],
    xa: [{ ma: "1", ten: "Xã 1", soLo: 2, dienTich: 0, tep: "", khung: [480000, 2350000, 480100, 2350100] }],
    lop: ["A", "B"].map((k) => ({ ma: k, ten: k, tenNgan: k, truongMau: "nhom", bang: {}, loc: { truong: "nhom", giaTri: [k] } })),
  };
  const kho: KhoGoi = { cacGoi: async () => [goi], xa: async () => [lo(o(0, 0, 70, 100), "A"), lo(o(70, 0, 10, 100), "B")] };
  const [kq] = await tinhHienTrang([{ ten: "D", doiTuong: [v("r", o(0, 0, 100))] }], HE, HE, [{ loai: "goi", chuDe: "thu", ma: "A" }, { loai: "goi", chuDe: "thu", ma: "B" }], [], kho);
  expect(kq!.nguon.map((n) => [Math.round(n.phu), Math.round(n.khong)])).toEqual([[7000, 3000], [1000, 9000]]);
});

it("số có từ hai dấu phân nhóm nghìn đọc được, số thường giữ nguyên", () => {
  expect(["1.234.567", "1,234,567", "12.345.678,9", "1.234,5", "1234.5", "1.234", "-1.000.000", "1.23.4", "10.4.26"].map(sangSo)).toEqual([1234567, 1234567, 12345678.9, 1234.5, 1234.5, 1.234, -1000000, null, null]);
});

describe("đỉnh trùng", () => {
  const V = o(0, 0, 10), tc = { saiSo: 0.001, chi: null };
  it("dời đỉnh trùng vào đỉnh kề: nhập làm một, thửa bên vẫn khít", () => {
    const r = doiDinh([v("a", V), v("b", o(10, 0, 10))], V[1]!, V[2]!, tc);
    expect(r.doiTuong.map((d) => d.toaDo.length)).toEqual([3, 3]);
    expect(r.doi).toEqual(["a", "b"]);
  });
  it("tam giác không cho nhập còn 2 đỉnh; danh sách giữ nguyên", () => {
    const ds = [v("t", V.slice(0, 3))], r = doiDinh(ds, V[0]!, V[1]!, tc);
    expect(r.loi).toMatch(/tối thiểu/);
    expect(r.doiTuong).toBe(ds);
  });
  it("bỏ đỉnh bấm hai lần khi vẽ, không đụng hình không có đỉnh trùng", () => {
    expect(boDinhTrung(V, 0.001, true)).toBe(V);
    expect(boDinhTrung([V[0]!, V[1]!, V[1]!, V[2]!, V[0]!], 0.001, true)).toEqual(V.slice(0, 3));
    expect(boDinhTrung([V[0]!, V[1]!, V[0]!], 0.001, false)).toHaveLength(3);
  });
});

describe("xuất tệp", () => {
  it("bảng tọa độ: lớp trùng tên, tên dài giống nhau, tên có ký tự cấm vẫn ra đủ trang", async () => {
    const ten = ["Thửa", "thửa", "'nháy'", "History", "Quy hoạch sử dụng đất khu du lịch 1", "Quy hoạch sử dụng đất khu du lịch 2", "a/b:c", ""];
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await xuatBangToaDo(ten.map((t) => ({ ...taoLop("x", "ve", HE, [v("1", o(0, 0, 10))], 0), ten: t })))).slice().buffer);
    const trang = wb.worksheets.map((w) => w.name);
    expect(new Set(trang.map((t) => t.toLowerCase())).size).toBe(ten.length);
    expect(trang.every((t) => t.length > 0 && t.length <= 31)).toBe(true);
    expect(trang.slice(0, 3)).toEqual(["Thửa", "thửa 2", "nháy"]);
    expect(wb.worksheets[1]!.getCell("E5").value).toBe(2350000);
  });
  it("KML: chữ lẫn ký tự điều khiển vẫn là XML hợp lệ", () => {
    const loi: string[] = [];
    const x = ghiKml("D", [{ ten: "L", mau: "#ff0000", doDuc: 1, doDucNen: 0.2, netDay: 1, doiTuong: [{ id: "1", loai: "diem", toaDo: [[103.9, 21.3]], thuocTinh: { "ghi chú": "a\u0000b\u001f<c>" }, nhan: "Mốc\u0007 1" }] }]);
    expect(x).not.toMatch(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/);
    const d = new DOMParser({ errorHandler: (_m: string, s: string) => void loi.push(s) }).parseFromString(x, "text/xml");
    expect(loi).toEqual([]);
    expect(d.getElementsByTagName("Placemark")[0]!.getElementsByTagName("name")[0]!.textContent).toBe("Mốc 1");
  });
});
