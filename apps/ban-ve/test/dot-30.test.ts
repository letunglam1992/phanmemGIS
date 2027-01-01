import { describe, expect, it } from "vitest";
import { dongToaDo } from "../src/giao-dien/BangDuoi";
import { lapBang, doDoiTuong } from "../src/loi/bang-thuoc-tinh";
import { CAI_DAT_GOC, lamSachCaiDat } from "../src/loi/cai-dat";
import { chuKetQuaDo, tongHopKhung } from "../src/loi/do-toc-do";
import { soDinhCua, uocBoNho } from "../src/loi/hinh-gon";
import { vanhCua, type DoiTuong, type ToaDo } from "../src/loi/kieu";

const vuong = (x: number, c: number): ToaDo[] => [[x, 0], [x + c, 0], [x + c, c], [x, c]];
const ds: DoiTuong[] = [
  { id: "a", loai: "vung", toaDo: vuong(0, 10), lo: [vuong(2, 3)], thuocTinh: { ten: "A" } },
  { id: "r", loai: "duong", toaDo: [], thuocTinh: {} },
  { id: "b", loai: "diem", toaDo: [[5, 6]], thuocTinh: {} },
  { id: "c", loai: "vung", toaDo: vuong(20, 4), phanThem: [{ toaDo: vuong(30, 2), lo: [vuong(30.5, 1)] }], thuocTinh: {} },
];
const dau = new Float64Array(ds.length + 1);
ds.forEach((d, i) => (dau[i + 1] = dau[i]! + soDinhCua(d)));
const du = ds.flatMap((d, iDt) => vanhCua(d).flatMap((v, vanh) => v.map(([x, y], dinh) => ({ iDt, vanh, dinh, x, y }))));

describe("bảng tọa độ chỉ dựng trang đang xem", () => {
  it("mọi cách cắt trang đều cho đúng các dòng của bảng đầy đủ", () => {
    expect(dau[4]).toBe(du.length);
    for (let co = 1; co <= du.length + 1; co++)
      for (let tu = 0; tu < du.length; tu += co)
        expect(dongToaDo(ds, dau, tu, tu + co).map(({ iDt, vanh, dinh, x, y }) => ({ iDt, vanh, dinh, x, y }))).toEqual(du.slice(tu, tu + co));
  });
  it("ghi đúng vành lỗ, phần", () => {
    expect([...new Set(dongToaDo(ds, dau, 0, 99).map((r) => `${r.iDt}${r.ten}`))]).toEqual(["0", "0 (lỗ 1)", "2", "3 (phần 1)", "3 (phần 2)", "3 (phần 2, lỗ 1)"]);
  });
});
it("bảng dữ liệu: diện tích đo khi hỏi tới bằng đúng đo ngay", () => {
  const he = { loai: "vn2000", ktt: 104, mui: 3 } as never, { dong, cot } = lapBang(ds, he, null);
  expect(cot).toEqual(["ten"]);
  dong.forEach((r, i) => expect({ dienTich: r.dienTich, dai: r.dai }).toEqual(doDoiTuong(ds[i]!, he, he)));
  expect(dong[0]!.dienTich).toBe(91);
});
it("cài đặt máy yếu: mặc định tắt, bỏ giá trị lạ", () => {
  expect(CAI_DAT_GOC.mayYeu).toBe(false);
  expect(lamSachCaiDat({ mayYeu: "có" }).mayYeu).toBe(false);
  expect(lamSachCaiDat({ mayYeu: true }).mayYeu).toBe(true);
});
it("đo tốc độ: tính đúng số hình/giây, không kết luận khi quá ít khung", () => {
  expect(tongHopKhung([16, 16])).toBeNull();
  const k = tongHopKhung([20, 20, 20, 20, 120])!;
  expect(k).toEqual({ hinhGiay: 25, chamNhat: 120, khung: 1, soKhung: 5 });
  const s = chuKetQuaDo({ phienBan: "1", luc: new Date(0), nhan: 4, ram: 8, doHoa: "X", cuaSo: [1, 2], tyLeManHinh: 1.25, mayYeu: false, soLop: 3, lopHien: 2, doiTuong: 10, dinh: 20, boNho: null, tinh: 5, docGoi: null, keo: k, phong: null, veXong: null });
  expect(s).toContain("Kéo bản đồ: 25 hình/giây; khung chậm nhất 120 ms; 1/5 khung lâu hơn 50 ms");
  expect(s).toContain("quá 15 giây");
  expect(s).toContain("máy chưa nạp gói nào");
});
it("ước tính bộ nhớ: cộng dồn, bớt lớp, lặp lại đều bằng tính từ đầu", () => {
  const lop = (n: number) => ({ doiTuong: Array.from({ length: n }, (_, i): DoiTuong => ({ id: `${n}-${i}`, loai: "vung", toaDo: vuong(i, 1), thuocTinh: {} })) });
  const [a, b, c] = [lop(2), lop(3), lop(5)], tinh = (n: number) => n * (4 * 75 + 1500);
  expect([uocBoNho([a]), uocBoNho([a, b]), uocBoNho([a, b]), uocBoNho([b]), uocBoNho([c, b, a]), uocBoNho([a, a]), uocBoNho([])]).toEqual([2, 5, 5, 3, 10, 2, 0].map(tinh));
});
