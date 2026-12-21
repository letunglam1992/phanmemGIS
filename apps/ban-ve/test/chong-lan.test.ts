/**
 * Bộ dữ liệu kiểm thử chồng lấn (theo yêu cầu nghiệm thu): không chồng lấn, chồng lấn một phần, chồng lấn hoàn toàn,
 * giao nhau tại một điểm, trùng đường ranh giới, nằm trong, gần trùng trong ngưỡng, dữ liệu khác hệ tọa độ.
 * Số liệu tự lập (hình vuông, chữ nhật VN-2000 KTT 104°), diện tích tính tay để đối chiếu.
 */
import { describe, expect, it } from "vitest";
import { phanTichChongLan, type LopPhanTich } from "../src/loi/phan-tich/chong-lan";
import { chuanBiPhanTich, LoiChuanBi } from "../src/loi/phan-tich/chuan-bi";
import { hamDoi, type HeToaDo } from "../src/loi/he-toa-do";
import { taoLop, type DoiTuong, type ToaDo } from "../src/loi/kieu";

const X0 = 432000, Y0 = 2356000;
const vuong = (x: number, y: number, w: number, h = w): ToaDo[] => [[X0 + x, Y0 + y], [X0 + x + w, Y0 + y], [X0 + x + w, Y0 + y + h], [X0 + x, Y0 + y + h]];
let n = 0;
const vung = (td: ToaDo[], nhan: string): DoiTuong => ({ id: `v${++n}`, loai: "vung", toaDo: td, nhan, thuocTinh: {} });
const duong = (td: ToaDo[], nhan: string): DoiTuong => ({ id: `d${++n}`, loai: "duong", toaDo: td, nhan, thuocTinh: {} });
const diem = (x: number, y: number, nhan: string): DoiTuong => ({ id: `p${++n}`, loai: "diem", toaDo: [[X0 + x, Y0 + y]], nhan, thuocTinh: {} });
const lop = (id: string, ds: DoiTuong[]): LopPhanTich => ({ id, ten: id, doiTuong: ds });

const chay = (a: DoiTuong[], b: DoiTuong[], tc = {}) => phanTichChongLan([lop("A", a), lop("B", b)], tc).ketQua;

describe("vùng – vùng", () => {
  it("không chồng lấn: không có kết quả", () => {
    expect(chay([vung(vuong(0, 0, 10), "a")], [vung(vuong(50, 0, 10), "b")])).toEqual([]);
  });
  it("chồng lấn một phần: diện tích giao đúng 25 m²", () => {
    const kq = chay([vung(vuong(0, 0, 10), "a")], [vung(vuong(5, 5, 10), "b")]);
    expect(kq).toHaveLength(1);
    expect(kq[0]!.loai).toBe("CHONG_LAN_MOT_PHAN");
    expect(kq[0]!.dienTich).toBeCloseTo(25, 6);
    expect(kq[0]!.tyLeA).toBeCloseTo(0.25, 6);
    expect(kq[0]!.hinh?.loai).toBe("vung");
  });
  it("chồng lấn hoàn toàn (trùng nhau)", () => {
    const kq = chay([vung(vuong(0, 0, 20), "a")], [vung(vuong(0, 0, 20), "b")]);
    expect(kq[0]!.loai).toBe("CHONG_LAN_HOAN_TOAN");
    expect(kq[0]!.dienTich).toBeCloseTo(400, 6);
  });
  it("nằm trọn trong", () => {
    const kq = chay([vung(vuong(5, 5, 2), "nho")], [vung(vuong(0, 0, 20), "lon")]);
    expect(kq[0]!.loai).toBe("NAM_TRONG");
    expect(kq[0]!.dienTich).toBeCloseTo(4, 6);
  });
  it("giao nhau tại một điểm (chạm góc)", () => {
    const kq = chay([vung(vuong(0, 0, 10), "a")], [vung(vuong(10, 10, 10), "b")]);
    expect(kq).toHaveLength(1);
    expect(kq[0]!.loai).toBe("TIEP_XUC_DIEM");
    expect(kq[0]!.soDiemGiao).toBe(1);
  });
  it("trùng đường ranh giới: chiều dài cạnh chung 10 m, không có diện tích chồng lấn", () => {
    const kq = chay([vung(vuong(0, 0, 10), "a")], [vung(vuong(10, 0, 10), "b")], { nguong: 0 });
    expect(kq[0]!.loai).toBe("TRUNG_RANH");
    expect(kq[0]!.chieuDai).toBeCloseTo(10, 6);
  });
  it("lệch ranh 2 cm trong ngưỡng 5 cm: trùng ranh (sai số), diện tích giao 0,2 m² vượt ngưỡng diện tích → chồng lấn", () => {
    const kq = chay([vung(vuong(0, 0, 10), "a")], [vung(vuong(9.98, 0, 10), "b")], { nguong: 0.05, nguongDienTich: 0.5 });
    expect(kq[0]!.loai).toBe("TRUNG_RANH");
    expect(kq[0]!.dienTich).toBeCloseTo(0.2, 6);
    const kq2 = chay([vung(vuong(0, 0, 10), "a")], [vung(vuong(9.98, 0, 10), "b")], { nguong: 0.05, nguongDienTich: 0.01 });
    expect(kq2[0]!.loai).toBe("CHONG_LAN_MOT_PHAN");
  });
  it("hở ranh 3 cm: gần kề khi ngưỡng 5 cm, không báo khi ngưỡng 1 cm", () => {
    expect(chay([vung(vuong(0, 0, 10), "a")], [vung(vuong(10.03, 0, 10), "b")], { nguong: 0.05 })[0]!.loai).toBe("TRUNG_RANH");
    expect(chay([vung(vuong(0, 0, 10), "a")], [vung(vuong(10.03, 0, 10), "b")], { nguong: 0.01 })).toEqual([]);
    const gan = chay([vung(vuong(0, 0, 10), "a")], [vung(vuong(10.03, 10.03, 10), "b")], { nguong: 0.05 });
    expect(gan[0]!.loai).toBe("GAN_KE");
    expect(gan[0]!.khoangCach).toBeCloseTo(Math.hypot(0.03, 0.03), 6);
  });
});

describe("đường và điểm", () => {
  it("hai đường cắt nhau tại 1 điểm", () => {
    const kq = chay([duong([[X0, Y0], [X0 + 10, Y0 + 10]], "a")], [duong([[X0, Y0 + 10], [X0 + 10, Y0]], "b")]);
    expect(kq[0]!.loai).toBe("GIAO_CAT");
    expect(kq[0]!.soDiemGiao).toBe(1);
  });
  it("hai đường trùng một đoạn 5 m", () => {
    const kq = chay([duong([[X0, Y0], [X0 + 10, Y0]], "a")], [duong([[X0 + 5, Y0], [X0 + 20, Y0]], "b")]);
    expect(kq[0]!.loai).toBe("TRUNG_DUONG");
    expect(kq[0]!.chieuDai).toBeCloseTo(5, 6);
  });
  it("đường đi qua vùng: chiều dài phần trong vùng", () => {
    const kq = chay([duong([[X0 - 5, Y0 + 5], [X0 + 15, Y0 + 5]], "tuyen")], [vung(vuong(0, 0, 10), "thua")]);
    expect(kq[0]!.loai).toBe("DUONG_QUA_VUNG");
    expect(kq[0]!.chieuDai).toBeCloseTo(10, 6);
    expect(kq[0]!.soDiemGiao).toBe(2);
  });
  it("đường khép kín (polyline ranh) được coi là vùng → ra diện tích chồng lấn", () => {
    const v = vuong(5, 0, 10);
    const r = phanTichChongLan([lop("A", [duong([...v, v[0]!], "ranh kiểm tra")]), lop("B", [vung(vuong(0, 0, 10), "lô")])]);
    expect(r.ketQua[0]!.loai).toBe("CHONG_LAN_MOT_PHAN");
    expect(r.ketQua[0]!.dienTich).toBeCloseTo(50, 6);
    expect(r.thongKe.canhBao.some((c) => c.includes("đường khép kín"))).toBe(true);
    // tắt tùy chọn → chỉ tính chiều dài
    const r2 = phanTichChongLan([lop("A", [duong([...v, v[0]!], "x")]), lop("B", [vung(vuong(0, 0, 10), "lô")])], { duongKinLaVung: false });
    expect(r2.ketQua.every((k) => k.dienTich === undefined)).toBe(true);
  });
  it("đường hở: báo khoảng hở, không tính diện tích", () => {
    const v = vuong(5, 0, 10);
    const r = phanTichChongLan([lop("A", [duong([...v, [v[0]![0], v[0]![1] + 0.5]], "ranh hở")]), lop("B", [vung(vuong(0, 0, 10), "lô")])]);
    expect(r.ketQua[0]!.loai).toBe("DUONG_QUA_VUNG");
    expect(r.thongKe.canhBao.some((c) => c.includes("không khép kín") && c.includes("0,50 m"))).toBe(true);
  });
  it("điểm trùng, gần trùng, trong vùng", () => {
    expect(chay([diem(1, 1, "a")], [diem(1, 1, "b")])[0]!.loai).toBe("TRUNG_DIEM");
    expect(chay([diem(1, 1, "a")], [diem(1.02, 1, "b")], { nguong: 0.05 })[0]!.loai).toBe("GAN_TRUNG_DIEM");
    expect(chay([diem(5, 5, "a")], [vung(vuong(0, 0, 10), "b")])[0]!.loai).toBe("DIEM_TRONG_VUNG");
  });
});

describe("phạm vi so sánh", () => {
  it("chỉ so sánh trong phạm vi khoanh chọn: diện tích giao bị cắt theo phạm vi", () => {
    const kq = phanTichChongLan([lop("A", [vung(vuong(0, 0, 10), "a")]), lop("B", [vung(vuong(5, 5, 10), "b")])], { phamVi: vuong(0, 0, 7) }).ketQua;
    expect(kq[0]!.dienTich).toBeCloseTo(4, 6); // [5,7]×[5,7]
  });
  it("chỉ so sánh cặp lớp được chọn", () => {
    const ds = [lop("A", [vung(vuong(0, 0, 10), "a")]), lop("B", [vung(vuong(5, 5, 10), "b")]), lop("C", [vung(vuong(5, 0, 10), "c")])];
    const kq = phanTichChongLan(ds, { capLop: [["A", "C"]] }).ketQua;
    expect(kq).toHaveLength(1);
    expect([kq[0]!.a.lopId, kq[0]!.b.lopId].sort()).toEqual(["A", "C"]);
  });
  it("trong cùng lớp chỉ khi chọn", () => {
    const ds = [lop("A", [vung(vuong(0, 0, 10), "a1"), vung(vuong(5, 0, 10), "a2")])];
    expect(phanTichChongLan(ds).ketQua).toEqual([]);
    expect(phanTichChongLan(ds, { trongCungLop: true }).ketQua[0]!.loai).toBe("CHONG_LAN_MOT_PHAN");
  });
});

describe("dữ liệu khác hệ tọa độ", () => {
  const vn: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
  it("lớp WGS-84 được đổi về VN-2000 trước khi phân tích; diện tích giao khớp", () => {
    const lopVn = taoLop("VN-2000", "bang", vn, [vung(vuong(0, 0, 100), "a")]);
    const sangWgs = hamDoi(vn, { loai: "WGS84" });
    const lopWgs = taoLop("WGS84", "kml", { loai: "WGS84" }, [vung(vuong(50, 50, 100).map(sangWgs), "b")]);
    const { lop: ds } = chuanBiPhanTich([lopVn, lopWgs], vn);
    const kq = phanTichChongLan(ds).ketQua;
    expect(kq[0]!.loai).toBe("CHONG_LAN_MOT_PHAN");
    // sai số khứ hồi VN-2000 → WGS-84 → VN-2000 của proj4 ≈ 1 mm (thuật toán lặp) → diện tích lệch < 0,05 m² / 2.500 m²
    expect(Math.abs(kq[0]!.dienTich! - 2500)).toBeLessThan(0.05);
  });
  it("lớp chưa khai báo hệ → dừng, không đoán", () => {
    const a = taoLop("a", "bang", vn, []);
    const b = taoLop("b", "dgn", null, []);
    expect(() => chuanBiPhanTich([a, b], vn)).toThrow(LoiChuanBi);
  });
  it("khác hệ mà chưa chọn hệ làm việc → dừng", () => {
    const a = taoLop("a", "bang", vn, []);
    const b = taoLop("b", "bang", { loai: "VN2000", kinhTuyenTruc: 105, mui: 3 }, []);
    expect(() => chuanBiPhanTich([a, b], null)).toThrow(/khác hệ/);
  });
});

describe("hiệu năng", () => {
  it("2 lớp × 2.500 thửa (lưới liền kề lệch nửa ô) phân tích dưới 20 giây", () => {
    const a: DoiTuong[] = [], b: DoiTuong[] = [];
    for (let i = 0; i < 50; i++) for (let j = 0; j < 50; j++) {
      a.push(vung(vuong(i * 20, j * 20, 20), `a${i}-${j}`));
      b.push(vung(vuong(i * 20 + 10, j * 20 + 10, 20), `b${i}-${j}`));
    }
    const { ketQua, thongKe } = phanTichChongLan([lop("A", a), lop("B", b)]);
    expect(thongKe.thoiGianMs).toBeLessThan(20000);
    expect(ketQua.filter((k) => k.loai === "CHONG_LAN_MOT_PHAN").length).toBeGreaterThan(9000);
    expect(thongKe.tongDienTichChongLan).toBeCloseTo(50 * 50 * 400 - (50 + 50 - 1) * 100 - 99 * 100 + 0, -4);
  }, 60000);
});

describe("chiều dài ranh chung", () => {
  it("cạnh chung trùng khít đo đúng chiều dài (không cộng phần cạnh vuông góc trong vùng đệm)", () => {
    const kq = chay([vung(vuong(0, 0, 200, 150), "ranh")], [vung(vuong(-80, 0, 80, 60), "thua")], { nguong: 0.05 });
    expect(kq[0]!.loai).toBe("TRUNG_RANH");
    expect(kq[0]!.chieuDai).toBeCloseTo(60, 9);
    expect(kq[0]!.moTa).toMatch(/trùng khít/);
  });
});
