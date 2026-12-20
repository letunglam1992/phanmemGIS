/**
 * 1.3.11 — Bản đồ GPMB tổng tuyến (BĐ-15…18): tình huống gặp trên 2 tệp thật người dùng cung cấp (đọc tại chỗ, KHÔNG đưa vào
 * kho), dựng lại bằng bản vẽ tổng hợp (họ tên, số liệu giả).
 */
import { describe, expect, test } from "vitest";
import { docDgn, doiChieuPl21, dungThua, goiYCauHinh, lechChuaXacNhan, lopDoVuotRanh, soThuaLap, CAU_HINH_MAC_DINH } from "../src/index.js";
import { ptChu, ptDuong, vietDgnV8 } from "./viet-dgn-v8.js";

const X0 = 500000, Y0 = 2350000;
const d = (x: number, y: number): [number, number] => [X0 + x, Y0 + y];
const XS = [0, 10, 25, 45], YS = [0, 10, 22];
/** 6 thửa, diện tích khác nhau: hàng dưới 100, 150, 200 m²; hàng trên 120, 180, 240 m². Thửa i: cột i % 3, hàng i / 3. */
const luoi = () => [
  ...YS.map((y) => ptDuong(3, [d(0, y), d(45, y)], { lop: 10 })),
  ...XS.map((x) => ptDuong(3, [d(x, 0), d(x, 22)], { lop: 10 })),
];
const tam = (i: number) => ({ x: (XS[i % 3]! + XS[(i % 3) + 1]!) / 2, y: (YS[Math.floor(i / 3)]! + YS[Math.floor(i / 3) + 1]!) / 2 });
const DT = [100, 150, 200, 120, 180, 240];
/** Bộ nhãn phân số lớp 13: số thửa trên, diện tích dưới, loại đất bên trái. */
const nhan = (so: string, dt: number, x: number, y: number) => [
  ptChu(so, X0 + x, Y0 + y + 0.6, { lop: 13 }),
  ptChu(dt.toFixed(1), X0 + x, Y0 + y - 0.6, { lop: 13 }),
  ptChu("LUC", X0 + x - 2, Y0 + y, { lop: 13 }),
];

describe("BĐ-16: nhãn đặt ngoài thửa — gán theo diện tích khớp", () => {
  test("nhãn thửa 6 đặt trong thửa 5: chuyển sang thửa 6 (chưa có nhãn, DT khớp), gắn cờ; thửa 5 giữ nhãn của mình", () => {
    const chu: Uint8Array[] = [];
    for (let i = 0; i < 5; i++) chu.push(...nhan(String(i + 1), DT[i]!, tam(i).x - 2, tam(i).y + 2));
    chu.push(...nhan("6", 240, 21, 13)); // trong thửa 5 (x 10–25, y 10–22), sát ranh thửa 6
    const ban = docDgn(vietDgnV8([luoi(), chu]));
    const t = dungThua(ban, CAU_HINH_MAC_DINH).thua;
    const theoDt = (v: number) => t.find((x) => Math.abs(x.dienTichHinhHoc - v) < 0.01)!;
    expect(theoDt(240)).toMatchObject({ soThua: "6", dienTichGhi: 240, loaiDatBanDo: "LUC" });
    expect(theoDt(240).co).toContain("NHAN_NGOAI_THUA");
    expect(theoDt(180)).toMatchObject({ soThua: "5", dienTichGhi: 180 });
    expect(theoDt(180).co).not.toContain("NHAN_NGOAI_THUA");
    expect(theoDt(180).co).not.toContain("LECH_DIEN_TICH");
  });

  test("nhãn ngoài mọi thửa có DT khớp đúng một thửa chưa nhãn trong 20 m → gán; DT không khớp, quá xa, hay chỉ là kích thước cạnh → không gán", () => {
    const chu: Uint8Array[] = [];
    for (let i = 0; i < 4; i++) chu.push(...nhan(String(i + 1), DT[i]!, tam(i).x - 2, tam(i).y + 2));
    chu.push(...nhan("5", 180, 18, 30)); // ngoài bản vẽ, cách thửa 5 khoảng 8 m
    chu.push(...nhan("6", 999, 36, 30)); // DT không khớp thửa nào
    chu.push(ptChu("5,45", X0 + 30, Y0 + 16, { lop: 13 })); // kích thước cạnh trong thửa 6: không có số thửa đi cặp
    const ban = docDgn(vietDgnV8([luoi(), chu]));
    const t = dungThua(ban, CAU_HINH_MAC_DINH).thua;
    const theoDt = (v: number) => t.find((x) => Math.abs(x.dienTichHinhHoc - v) < 0.01)!;
    expect(theoDt(180)).toMatchObject({ soThua: "5", dienTichGhi: 180 });
    expect(theoDt(180).co).toContain("NHAN_NGOAI_THUA");
    expect(theoDt(240).soThua).toBeNull();
    expect(theoDt(240).co).not.toContain("NHAN_NGOAI_THUA");

    // xa hơn 20 m thì không gán
    const xa = docDgn(vietDgnV8([luoi(), [...chu.slice(0, 12), ...nhan("5", 180, 18, 50)]]));
    expect(dungThua(xa, CAU_HINH_MAC_DINH).thua.find((x) => Math.abs(x.dienTichHinhHoc - 180) < 0.01)!.soThua).toBeNull();
  });

  test("hai bộ nhãn cùng khớp một thửa → không gán bộ nào (không đoán)", () => {
    const chu: Uint8Array[] = [];
    for (let i = 0; i < 5; i++) chu.push(...nhan(String(i + 1), DT[i]!, tam(i).x - 2, tam(i).y + 2));
    chu.push(...nhan("6", 240, 30, 30), ...nhan("7", 240, 40, 30));
    const ban = docDgn(vietDgnV8([luoi(), chu]));
    const t6 = dungThua(ban, CAU_HINH_MAC_DINH).thua.find((x) => Math.abs(x.dienTichHinhHoc - 240) < 0.01)!;
    expect(t6.soThua).toBeNull();
  });
});

describe("BĐ-15, BĐ-18: gợi ý lớp chủ sử dụng, lớp ranh GPMB nét hở", () => {
  test("tên chủ ở lớp 16 (lớp 6 mặc định trống) → nhận lớp 16; ranh GPMB lớp 14 là đoạn thẳng rời → khép vùng", () => {
    const chu: Uint8Array[] = [];
    for (let i = 0; i < 6; i++) {
      chu.push(...nhan(String(i + 1), DT[i]!, tam(i).x - 2, tam(i).y + 2));
      chu.push(ptChu(`Lò Văn Giả ${"ABCDEF"[i]}`, X0 + tam(i).x - 3, Y0 + tam(i).y - 3, { lop: 16, unicode: true }));
    }
    // ranh GPMB: 3 hình chữ nhật trong thửa 1, 2, 3 — mỗi cạnh là một đoạn thẳng riêng
    const gpmb: Uint8Array[] = [];
    for (const [x0, x1] of [[2, 8], [12, 23], [27, 43]] as const)
      for (const [a, b] of [[d(x0, 2), d(x1, 2)], [d(x1, 2), d(x1, 6)], [d(x1, 6), d(x0, 6)], [d(x0, 6), d(x0, 2)]] as const) gpmb.push(ptDuong(3, [a, b], { lop: 14 }));
    const ban = docDgn(vietDgnV8([luoi(), gpmb, chu]));
    const g = goiYCauHinh(ban);
    expect(g.cauHinh.chuSuDung).toEqual([16]);
    expect(g.ghiChu.join("\n")).toMatch(/Lớp 16 là tên chủ sử dụng/);
    expect(g.cauHinh.ranhGpmb).toEqual([14]);
    expect(g.ghiChu.join("\n")).toMatch(/nét hở trên lớp 14 khép được 3 vùng/);
    const kq = dungThua(ban, g.cauHinh);
    expect(kq.thua.find((t) => t.soThua === "1")!.chuSuDung).toBe("Lò Văn Giả A");
    expect(kq.vungGpmb.filter((v) => v.nguon === "KHEP_TU_DUONG")).toHaveLength(3);
  });
});

describe("BĐ-17: số thửa lặp (tổng tuyến ghép nhiều tờ)", () => {
  test("soThuaLap: chỉ số thửa lặp trong cùng tờ / cùng chưa có tờ", () => {
    expect(soThuaLap([{ soTo: null, soThua: "1" }, { soTo: null, soThua: "1" }, { soTo: null, soThua: "1" }, { soTo: null, soThua: "2" }, { soTo: null, soThua: "2" }, { soTo: null, soThua: "3" }])).toEqual(["1", "2"]);
    expect(soThuaLap([{ soTo: "5", soThua: "1" }, { soTo: "6", soThua: "1" }, { soTo: null, soThua: null }, { soTo: null, soThua: null }])).toEqual([]);
  });

  test("gợi ý cấu hình cảnh báo khi ≥ 3 số thửa lặp", () => {
    const chu: Uint8Array[] = [];
    ["1", "2", "3", "1", "2", "3"].forEach((so, i) => chu.push(...nhan(so, DT[i]!, tam(i).x - 2, tam(i).y + 2)));
    const g = goiYCauHinh(docDgn(vietDgnV8([luoi(), chu])));
    expect(g.ghiChu.join("\n")).toMatch(/3 số thửa lặp lại trên bản vẽ/);
  });
});

describe("BĐ-19…22: mặc định theo Phụ lục 21 TT 26/2024, đối chiếu, nét đo vượt ranh (k3 Đ15)", () => {
  const nhanDu = () => DT.flatMap((dt, i) => nhan(String(i + 1), dt, tam(i).x - 2, tam(i).y + 2));

  test("mặc định PL 21: ranh lớp 10, nhãn 3 yếu tố lớp 13 → dựng đủ 6 thửa có số thửa, DT ghi, loại đất", () => {
    const ban = docDgn(vietDgnV8([luoi(), nhanDu()]));
    expect(CAU_HINH_MAC_DINH).toMatchObject({ ranhThua: [10], nhanThua: [13], loaiDat: [2], dienTich: [4], tyLeBanDo: 1000 });
    const t = dungThua(ban, goiYCauHinh(ban).cauHinh).thua;
    expect(t).toHaveLength(6);
    expect(t.every((x) => x.soThua && x.dienTichGhi && x.loaiDatBanDo === "LUC")).toBe(true);
  });

  test("bản đồ bố trí lớp cũ (số thửa lớp 4, DT lớp 5) vẫn nạp được: chấm điểm PL 21 với bố trí cũ", () => {
    const chu: Uint8Array[] = [];
    DT.forEach((dt, i) => {
      chu.push(ptChu(String(i + 1), X0 + tam(i).x, Y0 + tam(i).y + 1, { lop: 4 }));
      chu.push(ptChu(dt.toFixed(1), X0 + tam(i).x, Y0 + tam(i).y - 1, { lop: 5 }));
    });
    const g = goiYCauHinh(docDgn(vietDgnV8([luoi(), chu])));
    expect(dungThua(docDgn(vietDgnV8([luoi(), chu])), g.cauHinh).thua.filter((x) => x.soThua).length).toBeGreaterThanOrEqual(5);
  });

  test("doiChieuPl21: đúng chuẩn / tận dụng lớp trống / lệch; lớp 24, 33 làm ranh thửa là lệch", () => {
    const ds = doiChieuPl21({ ...CAU_HINH_MAC_DINH, ranhThua: [10, 24], chuSuDung: [16], ranhGpmb: [14] });
    const tt = (k: string) => ds.find((d) => d.khoa === k)?.trangThai;
    expect(tt("RANH_THUA:10")).toBe("DUNG");
    expect(tt("RANH_THUA:24")).toBe("LECH");
    expect(tt("CHU_SU_DUNG:16")).toBe("LECH"); // lớp 16 PL 21 là ký hiệu tường / ghi chú nhà
    expect(tt("RANH_GPMB:14")).toBe("LECH");
    expect(lechChuaXacNhan(ds, ["RANH_THUA:24", "CHU_SU_DUNG:16"]).map((d) => d.khoa)).toEqual(["RANH_GPMB:14"]);
  });

  test("lớp 24, 33 (không là ranh giới thửa) không được gợi ý bổ sung làm ranh thửa", () => {
    // tách thửa 1 bằng nét lớp 24 — không được nhận thành ranh thửa
    const ban = docDgn(vietDgnV8([luoi(), [ptDuong(3, [d(5, 0), d(5, 10)], { lop: 24 }), ptDuong(3, [d(15, 0), d(15, 10)], { lop: 33 })], nhanDu()]));
    const g = goiYCauHinh(ban);
    expect(g.cauHinh.ranhThua).not.toContain(24);
    expect(g.cauHinh.ranhThua).not.toContain(33);
  });

  test("nét đo vượt ranh thu hồi (≤ 2 cm trên bản đồ 1/1000, treo một đầu trên ranh thửa) → nhận lớp, cờ DO_KHONG_TRON thay LECH_DIEN_TICH", () => {
    // thửa 3 (x 25–45, y 0–10) chỉ đo phần trong ranh: ranh thật tiếp ra ngoài bằng các nét đo vượt lớp 23 (mỗi nét 2 đoạn nối)
    const vuot: Uint8Array[] = [];
    for (const [x, y, dx, dy] of [[45, 2, 1, 0], [45, 5, 1, 0], [45, 8, 1, 0], [45, 12, 1, 0], [45, 18, 1, 0], [30, 22, 0, 1]] as const) {
      vuot.push(ptDuong(3, [d(x, y), d(x + dx * 8, y + dy * 8)], { lop: 23 }), ptDuong(3, [d(x + dx * 8, y + dy * 8), d(x + dx * 15, y + dy * 15)], { lop: 23 }));
    }
    const chu = DT.flatMap((dt, i) => nhan(String(i + 1), i === 2 ? 260 : dt, tam(i).x - 2, tam(i).y + 2)); // thửa 3 ghi DT cả thửa
    const ban = docDgn(vietDgnV8([luoi(), vuot, chu]));
    const g = goiYCauHinh(ban);
    expect(g.cauHinh.doVuotRanh).toEqual([23]);
    expect(g.ghiChu.join("\n")).toMatch(/khoản 3 Điều 15/);
    const t3 = dungThua(ban, g.cauHinh).thua.find((x) => x.soThua === "3")!;
    expect(t3.co).toContain("DO_KHONG_TRON");
    expect(t3.co).not.toContain("LECH_DIEN_TICH");
    // nét dài quá 2 cm × tỷ lệ thì không phải nét đo vượt
    expect(lopDoVuotRanh(ban, { ...g.cauHinh, tyLeBanDo: 500 }, dungThua(ban, g.cauHinh).thua)).toEqual([]);
  });
});

test("BĐ-19: cấu hình gốc là bản sao của mặc định (gửi qua luồng nền) vẫn được coi là mặc định — lùi về bố cục cũ khi tốt hơn", () => {
  const chu: Uint8Array[] = [];
  DT.forEach((_, i) => {
    chu.push(ptChu(String(i + 1), X0 + tam(i).x, Y0 + tam(i).y + 1, { lop: 4 }));
    chu.push(ptChu("7", X0 + tam(i).x, Y0 + tam(i).y - 1, { lop: 5 }));
  });
  const ban = docDgn(vietDgnV8([luoi(), chu]));
  const g = goiYCauHinh(ban, structuredClone(CAU_HINH_MAC_DINH));
  expect(g.cauHinh.soTo).toEqual([5]);
  expect(dungThua(ban, g.cauHinh).thua.filter((t) => t.soTo === "7" && t.soThua)).toHaveLength(6);
});
