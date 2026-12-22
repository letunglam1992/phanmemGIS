import { cacPhanVung } from "../src/loi/kieu";
import { describe, expect, it } from "vitest";
import { diemCuaLo, dongGoi, giaiMaXa, locLo, lopCuaGoi, loSangDoiTuong, maHoaXa, moGoi, sangCm, TRUONG_GIU, type ChiMucGoiRung, type LoRung } from "../src/loi/rung/goi-du-lieu";

// Số liệu tự lập (không phải dữ liệu thật): tọa độ trên lưới 1 cm như bản đồ rừng MapInfo gốc.
const lo: LoRung[] = [
  { phan: [[[[490132.96, 2362080.27], [490148.88, 2362083.93], [490157.78, 2362085.96], [490132.96, 2362080.27]]]], thuocTinh: { nguon_stt: 7, tk: "123", khoanh: "4", lo_rs: "a", nhom_3lr: "A2", nhom_hien_trang: "B1", dtich: 1.25 } },
  {
    phan: [
      [[[500000, 2300000], [500100.01, 2300000], [500100.01, 2300100.99], [500000, 2300100.99]], [[500010, 2300010], [500020, 2300010], [500020, 2300020]]],
      [[[-0.01, 0], [0, 0.01], [0.01, 0]]],
    ],
    thuocTinh: { nguon_stt: 8, nhom_3lr: "NGOAI_QH" },
  },
];

describe("gói dữ liệu rừng theo xã (.gpmbrung)", () => {
  it("mã hóa → giải mã khớp từng tọa độ và thuộc tính, kể cả đa vùng, lỗ, số âm", () => {
    const b = maHoaXa(lo, [...TRUONG_GIU]);
    expect(giaiMaXa(b)).toEqual(lo);
  });
  it("điểm không nằm trên lưới 1 cm → từ chối, không làm tròn", () => {
    expect(() => sangCm(490132.961)).toThrow(/lưới 1 cm/);
    expect(() => maHoaXa([{ phan: [[[[1.005, 2], [3, 4], [5, 6]]]], thuocTinh: {} }], [])).toThrow(/lưới 1 cm/);
    expect(sangCm(2362080.27)).toBe(236208027);
  });
  it("trường ngoài danh sách cho phép không vào gói (không có thông tin cá nhân)", () => {
    const b = maHoaXa([{ ...lo[0]!, thuocTinh: { ...lo[0]!.thuocTinh, churung_moi: "Nguyễn Văn A", ngsinh: "1970" } }], [...TRUONG_GIU]);
    const tt = giaiMaXa(b)[0]!.thuocTinh;
    expect(tt).not.toHaveProperty("churung_moi");
    expect(tt).not.toHaveProperty("ngsinh");
    expect(TRUONG_GIU).not.toContain("churung_moi" as never);
  });
  it("đóng gói ↔ mở gói; thiếu tệp xã hoặc sai định dạng thì báo lỗi", () => {
    const cm: ChiMucGoiRung = {
      loai: "du-lieu-rung-theo-xa", phienBan: 1, ngayTao: "2026-12-20T00:00:00Z", nguon: { tep: "THU.TAB", soBanGhi: 2 },
      he: { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 } as never, moTaHe: "VN-2000, KTT 104°00′, múi 3°", canCuPhanNhom: "thử", quyTacGan: "thử", truong: [...TRUONG_GIU],
      xa: [{ ma: "1", ten: "Xã Thử", soLo: 2, dienTich: 1.25, tep: "xa/1.bin", khung: [0, 0, 1, 1] }], ghiChu: [],
    };
    const goi = dongGoi(cm, { "xa/1.bin": maHoaXa(lo, [...TRUONG_GIU]) });
    const m = moGoi(goi);
    expect(m.chiMuc.xa[0]!.ten).toBe("Xã Thử");
    expect(giaiMaXa(m.khoi["1"]!)).toEqual(lo);
    expect(() => moGoi(dongGoi(cm, {}))).toThrow(/thiếu dữ liệu của 1 xã/);
    expect(() => moGoi(new Uint8Array([1, 2, 3]))).toThrow(/không phải gói/);
  });
  it("lô → đối tượng vùng: bỏ điểm lặp cuối, lô nhiều phần là một đối tượng, giữ lỗ, nhãn tiểu khu/khoảnh/lô", () => {
    const dt = loSangDoiTuong(lo, "t");
    expect(dt).toHaveLength(2);
    expect(dt[1]!.phanThem).toHaveLength(1);
    expect(dt[0]!.toaDo).toHaveLength(3);
    expect(dt[0]!.nhan).toBe("123/4/a");
    expect(cacPhanVung(dt[1]!).flatMap((p) => p.lo ?? [])).toHaveLength(1);
    expect(new Set(dt.map((d) => d.id)).size).toBe(2);
  });
});

describe("gói phiên bản 2 (nhiều chủ đề, lưới mm)", () => {
  const lo: LoRung[] = [
    { phan: [[[[354501.5007376, 2423013.82566304], [354524.620117304, 2423035.36423379], [354544.466051989, 2423000.1]]]], thuocTinh: { level: 48, mau: "#ffd0ff" } },
    { phan: [[[[1, 1], [2, 1], [2, 2]]]], thuocTinh: { level: 132, mau: "#aaffff" } },
  ];
  it("tọa độ số thực tùy ý: lưới 1 mm khi cho phép làm tròn, sai số ≤ 0,5 mm và được ghi lại", () => {
    expect(() => maHoaXa(lo, ["level"], { luoi: 1000 })).toThrow(/lưới 1\/1000/);
    const ss = { max: 0 };
    const lai = giaiMaXa(maHoaXa(lo, ["level", "mau"], { luoi: 1000, lamTron: true, saiSo: ss }));
    expect(ss.max).toBeGreaterThan(0);
    expect(ss.max).toBeLessThanOrEqual(0.0005);
    lai[0]!.phan[0]![0]!.forEach(([x, y], i) => {
      expect(Math.abs(x - lo[0]!.phan[0]![0]![i]![0])).toBeLessThanOrEqual(0.0005);
      expect(Math.abs(y - lo[0]!.phan[0]![0]![i]![1])).toBeLessThanOrEqual(0.0005);
    });
    expect(lai[1]!.thuocTinh).toEqual({ level: 132, mau: "#aaffff" });
  });
  it("lọc lô theo lớp (level 48 / còn lại); gói cũ không khai lớp → QH 3 loại rừng + Hiện trạng", () => {
    const l = { ma: "a", ten: "A", tenNgan: "A", truongMau: "mau", bang: {}, loc: { truong: "level", giaTri: [48] } };
    expect(locLo(lo, l).map((x) => x.thuocTinh.level)).toEqual([48]);
    expect(locLo(lo, { ...l, loc: { ...l.loc, nguoc: true } }).map((x) => x.thuocTinh.level)).toEqual([132]);
    expect(lopCuaGoi({ xa: [] } as unknown as ChiMucGoiRung).map((x) => [x.ma, x.truongMau])).toEqual([["qh", "nhom_3lr"], ["ht", "nhom_hien_trang"]]);
  });
  it("đối tượng điểm (vành một đỉnh) đi qua gói rồi thành đối tượng điểm có nhãn", () => {
    const d: LoRung = { phan: [[[[480123.456, 2350000.5]]]], thuocTinh: { MA: "X.1", LOAI_KS: "Vàng" } };
    const lai = giaiMaXa(maHoaXa([d, lo[1]!], ["MA", "LOAI_KS"], { luoi: 1000 }));
    expect(diemCuaLo(lai[0]!)).toEqual([480123.456, 2350000.5]);
    expect(diemCuaLo(lai[1]!)).toBeNull();
    expect(loSangDoiTuong(lai, "t", ["MA", "LOAI_KS"]).map((x) => [x.loai, x.nhan])).toEqual([["diem", "X.1/Vàng"], ["vung", undefined]]);
  });
});
