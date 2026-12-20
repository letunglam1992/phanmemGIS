/**
 * Phạm vi thu hồi khi bản đồ không có ranh GPMB: lớp vùng thửa đã thu hồi (vd. DC5 lớp 40) và lớp chữ
 * hiện trạng GPMB (vd. DC5 lớp 62 "Đã GPMB" / "Chưa GPMB" / "NQH"). Dữ liệu tổng hợp, không dùng tệp thật.
 */
import { describe, expect, test } from "vitest";
import { docDgn, dungThua, goiYCauHinh, loaiHienTrangBanDo, tenLopPl21, tinhDienTichThuHoi, CAU_HINH_CU } from "../src/index.js";
import { ptChu, ptDuong, ptNutChu, vietDgnV8 } from "./viet-dgn-v8.js";

const X0 = 500000, Y0 = 2350000;
const d = (x: number, y: number): [number, number] => [X0 + x, Y0 + y];
/** Thửa i (0..5) là ô 10 × 10 m trong lưới 3 × 2. */
const o = (i: number) => ({ x: (i % 3) * 10, y: Math.floor(i / 3) * 10 });
const HIEN_TRANG = ["Đã GPMB", "Đã GPMB", "Chưa GPMB", "Đã GPMB", "Chưa GPMB", "NQH"];
const THU_HOI = [0, 1, 3]; // thửa 1, 2, 4 đã thu hồi → vùng khép kín trên lớp 40

function banDo(o2: { coLop62?: boolean } = {}) {
  const hinh: Uint8Array[] = [
    ptDuong(6, [d(0, 0), d(30, 0), d(30, 20), d(0, 20), d(0, 0)], { lop: 10 }),
    ptDuong(3, [d(0, 10), d(30, 10)], { lop: 10 }),
    ptDuong(3, [d(10, 0), d(10, 20)], { lop: 10 }),
    ptDuong(3, [d(20, 0), d(20, 20)], { lop: 10 }),
  ];
  for (const i of THU_HOI) {
    const { x, y } = o(i);
    hinh.push(ptDuong(6, [d(x, y), d(x + 10, y), d(x + 10, y + 10), d(x, y + 10), d(x, y)], { lop: 40 }));
  }
  const chu: Uint8Array[] = [];
  for (let i = 0; i < 6; i++) {
    const { x, y } = o(i);
    chu.push(ptNutChu({ lop: 19 }));
    ["7", String(i + 1), "Bản Mé", "CLN", `Chủ ${i + 1}`].forEach((c, k) => chu.push(ptChu(c, X0 + x + 3, Y0 + y + 8 - k, { lop: 19, thanhPhan: true, unicode: true })));
    if (o2.coLop62 !== false) chu.push(ptChu(HIEN_TRANG[i]!, X0 + x + 5, Y0 + y + 1.5, { lop: 62, unicode: true }));
  }
  return docDgn(vietDgnV8([hinh, chu]));
}

describe("Nhãn hiện trạng GPMB trên bản đồ", () => {
  test("phân loại chữ: Đã GPMB / Chưa GPMB / NQH, không phân biệt dấu, hoa thường", () => {
    expect(loaiHienTrangBanDo("Đã GPMB")).toBe("DA");
    expect(loaiHienTrangBanDo("da gpmb")).toBe("DA");
    expect(loaiHienTrangBanDo("Chưa GPMB")).toBe("CHUA");
    expect(loaiHienTrangBanDo("NQH")).toBe("CHUA");
    expect(loaiHienTrangBanDo("CLN")).toBeNull();
    expect(loaiHienTrangBanDo(null)).toBeNull();
  });

  test("gợi ý lớp 62 là nhãn hiện trạng, gắn nhãn vào đúng thửa", () => {
    const ban = banDo();
    const g = goiYCauHinh(ban, CAU_HINH_CU);
    expect(g.cauHinh.nhanHienTrang).toEqual([62]);
    const kq = dungThua(ban, g.cauHinh);
    const theoSo = new Map(kq.thua.map((t) => [t.soThua, t]));
    for (let i = 0; i < 6; i++) expect(theoSo.get(String(i + 1))!.hienTrangBanDo).toBe(HIEN_TRANG[i]);
  });

  test("bản đồ không có lớp hiện trạng: không gợi ý, trường để trống", () => {
    const ban = banDo({ coLop62: false });
    const g = goiYCauHinh(ban, CAU_HINH_CU);
    expect(g.cauHinh.nhanHienTrang ?? []).toEqual([]);
    expect(dungThua(ban, g.cauHinh).thua.every((t) => t.hienTrangBanDo === undefined)).toBe(true);
  });
});

describe("Lớp vùng thửa đã thu hồi (không có ranh GPMB)", () => {
  test("gợi ý lớp 40 làm phạm vi thu hồi, ghi chú yêu cầu cán bộ xác nhận", () => {
    const ban = banDo();
    const g = goiYCauHinh(ban, CAU_HINH_CU);
    expect(g.cauHinh.ranhGpmb).toEqual([40]);
    expect(g.ghiChu.join(" ")).toMatch(/lớp 40 có 3 vùng/);
    expect(g.ghiChu.join(" ")).toMatch(/xác nhận/);
  });

  test("hợp nhiều vùng: đúng 3 thửa thu hồi toàn bộ, 300 m²", () => {
    const ban = banDo();
    const g = goiYCauHinh(ban, CAU_HINH_CU);
    const kq = dungThua(ban, g.cauHinh);
    expect(kq.vungGpmb).toHaveLength(3);
    const th = new Map(tinhDienTichThuHoi(kq.thua, kq.vungGpmb.map((v) => v.vong)).map((x) => [x.ma, x]));
    const trong = kq.thua.filter((t) => {
      const x = th.get(t.ma);
      return x && x.phamVi !== "NGOAI";
    });
    expect(trong.map((t) => t.soThua).sort()).toEqual(["1", "2", "4"]);
    expect(trong.every((t) => th.get(t.ma)!.phamVi === "TOAN_BO")).toBe(true);
    expect(trong.reduce((s, t) => s + th.get(t.ma)!.dienTichThuHoi, 0)).toBeCloseTo(300, 3);
  });

  test("bảng phân lớp PL 21 TT 26/2024: lớp 40 có nghĩa khác (biên giới) → cần cán bộ xác nhận; lớp 62 bỏ trống", () => {
    expect(tenLopPl21(10)).toMatch(/Ranh giới thửa/);
    expect(tenLopPl21(40)).toMatch(/Biên giới/);
    expect(tenLopPl21(62)).toBeNull();
    expect(tenLopPl21(44)).toBeNull(); // bãi bỏ theo điểm b khoản 8 Điều 8 TT 23/2025
  });
});

describe("1.0.7 — ranh thửa vẽ trên nhiều lớp", () => {
  test("cạnh ngoài ở lớp 20, 30 (giáp đường, suối): gợi ý thêm hai lớp vào ranh thửa, dựng đủ 6 thửa; không thêm lớp không cải thiện", () => {
    const hinh: Uint8Array[] = [
      ptDuong(3, [d(0, 20), d(30, 20)], { lop: 10 }),
      ptDuong(3, [d(0, 0), d(0, 20)], { lop: 10 }),
      ptDuong(3, [d(0, 0), d(30, 0)], { lop: 20 }), // mép đường
      ptDuong(3, [d(30, 0), d(30, 20)], { lop: 30 }), // mép suối
      ptDuong(3, [d(0, 10), d(30, 10)], { lop: 10 }),
      ptDuong(3, [d(10, 0), d(10, 20)], { lop: 10 }),
      ptDuong(3, [d(20, 0), d(20, 20)], { lop: 10 }),
      ptDuong(3, [d(100, 100), d(140, 100)], { lop: 55 }), // đường xa, không liên quan
    ];
    const chu: Uint8Array[] = [];
    for (let i = 0; i < 6; i++) {
      const { x, y } = o(i);
      chu.push(ptNutChu({ lop: 19 }));
      ["7", String(i + 1), "Bản Mé", "CLN", `Chủ ${i + 1}`].forEach((c, k) => chu.push(ptChu(c, X0 + x + 3, Y0 + y + 8 - k, { lop: 19, thanhPhan: true, unicode: true })));
    }
    const ban = docDgn(vietDgnV8([hinh, chu]));
    const g = goiYCauHinh(ban, CAU_HINH_CU);
    expect([...g.cauHinh.ranhThua].sort((a, b) => a - b)).toEqual([10, 20, 30]);
    expect(g.ghiChu.join(" ")).toMatch(/thêm lớp .*20.*vào lớp ranh thửa|thêm lớp .*30.*vào lớp ranh thửa/);
    expect(g.ghiChu.join(" ")).toMatch(/Lớp 30 là ranh thửa nên không dùng làm lớp ranh GPMB/);
    expect(g.cauHinh.ranhGpmb).not.toContain(30);
    expect(g.ghiChu.join(" ")).toMatch(/chọn lớp ranh GPMB trong cấu hình lớp, hoặc chọn thửa thu hồi trực tiếp/);
    expect(dungThua(ban, g.cauHinh).thua.filter((t) => t.soThua)).toHaveLength(6);
    // cấu hình người dùng đã chọn (không phải mặc định) → không tự thêm
    expect(goiYCauHinh(ban, { ...g.cauHinh, ranhThua: [10] }).cauHinh.ranhThua).toEqual([10]);
  });
});


describe("1.3.5 — nhãn kép trên ba lớp riêng (loại đất · số thửa trên gạch · diện tích dưới gạch)", () => {
  const ban = () => {
    const hinh: Uint8Array[] = [
      ptDuong(6, [d(0, 0), d(30, 0), d(30, 20), d(0, 20), d(0, 0)], { lop: 10 }),
      ptDuong(3, [d(0, 10), d(30, 10)], { lop: 10 }),
      ptDuong(3, [d(10, 0), d(10, 20)], { lop: 10 }),
      ptDuong(3, [d(20, 0), d(20, 20)], { lop: 10 }),
    ];
    const chu: Uint8Array[] = [];
    for (let i = 0; i < 6; i++) {
      const { x, y } = o(i);
      chu.push(ptChu("CLN", X0 + x + 1.5, Y0 + y + 5.2, { lop: 2, unicode: true }));
      chu.push(ptChu(String(i + 1), X0 + x + 6.5, Y0 + y + 6.8, { lop: 13, unicode: true })); // trên gạch ngang
      chu.push(ptChu("100,0", X0 + x + 5.5, Y0 + y + 3.6, { lop: 4, unicode: true })); // dưới gạch ngang
      chu.push(ptChu(String(i + 20), X0 + x + 5.5, Y0 + y + 1.2, { lop: 1, unicode: true })); // số khác nằm dưới — không phải số thửa
      chu.push(ptChu(`Nguyễn Văn ${"ABCDEF"[i]}`, X0 + x + 2, Y0 + y + 8.8, { lop: 54, unicode: true }));
    }
    return docDgn(vietDgnV8([hinh, chu]));
  };
  test("gợi ý cấu hình: số thửa lớp 13 (trên), diện tích lớp 4, loại đất lớp 2, chủ lớp 54; dựng đủ 6 thửa", () => {
    const b = ban();
    const g = goiYCauHinh(b, CAU_HINH_CU);
    expect([g.cauHinh.soThua, g.cauHinh.dienTich, g.cauHinh.loaiDat, g.cauHinh.chuSuDung, g.cauHinh.nhanThua]).toEqual([[13], [4], [2], [54], []]);
    expect(g.ghiChu.join(" ")).toContain("Nhãn kép 6 thửa");
    for (const pt of b.phanTu) pt.soToTep = "TĐ 52-2025";
    const ds = dungThua(b, g.cauHinh).thua;
    expect(ds.map((t) => t.soThua).sort()).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(ds.every((t) => t.loaiDatBanDo === "CLN" && t.dienTichGhi === 100 && t.soTo === "TĐ 52-2025" && t.chuSuDung?.startsWith("Nguyễn Văn"))).toBe(true);
  });
});

describe("1.4.2 — diện tích thu hồi chỉ cắt với vùng chạm thửa", () => {
  const vuong = (x0: number, y0: number, x1: number, y1: number) => [[{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }, { x: x0, y: y0 }]];
  const thua = (ma: string, x0: number, y0: number, x1: number, y1: number) => ({ ma, vong: vuong(x0, y0, x1, y1), dienTichHinhHoc: (x1 - x0) * (y1 - y0) }) as unknown as Parameters<typeof tinhDienTichThuHoi>[0][number];
  test("thửa chạm hai vùng chồng nhau: lấy phần giao với hợp hai vùng (không cộng trùng); thửa xa không giao", () => {
    // thửa A 0–20 × 0–10; vùng 1: 0–12, vùng 2: 8–15 (chồng 8–12) → hợp 0–15 → 150 m²
    const kq = tinhDienTichThuHoi([thua("A", 0, 0, 20, 10), thua("B", 1000, 0, 1010, 10), thua("C", 2000, 0, 2010, 10)], [vuong(0, -5, 12, 15), vuong(8, -5, 15, 15), vuong(1995, -5, 2020, 15)]);
    expect(kq[0]!.dienTichThuHoi).toBeCloseTo(150, 6);
    expect(kq[0]!.phamVi).toBe("MOT_PHAN");
    expect(kq[1]!.phamVi).toBe("NGOAI");
    expect(kq[1]!.dienTichThuHoi).toBe(0);
    expect(kq[2]!.phamVi).toBe("TOAN_BO");
    expect(kq[2]!.dienTichThuHoi).toBeCloseTo(100, 6);
  });
});
