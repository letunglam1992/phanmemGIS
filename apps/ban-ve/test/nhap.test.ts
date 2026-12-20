import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { docDiemTuBang, docSo, goiYCot, tachVanBan, taoDoiTuong } from "../src/loi/nhap/bang";
import { docXls } from "../src/loi/nhap/xls";
import { docKml, docKmz } from "../src/loi/nhap/kml";
import { nhapTep } from "../src/loi/nhap/tep";
import { ghiKml, ghiKmz, type LopKml } from "../src/loi/xuat/kml";
import { dienTichVanh } from "../src/loi/kieu";

const mau = (t: string) => new Uint8Array(readFileSync(new URL(`./mau/${t}`, import.meta.url)));

describe("đọc số", () => {
  it.each([
    ["2352123,45", 2352123.45],
    ["2.352.123,456", 2352123.456],
    ["2352123.456", 2352123.456],
    ["2,352,123.456", 2352123.456],
    ["2 352 123,4", 2352123.4],
    ["-12,5", -12.5],
    ["432100", 432100],
    [432100.125, 432100.125],
    ["abc", null],
    ["", null],
  ])("%s → %s", (v, kq) => expect(docSo(v as string)).toBe(kq));
});

describe("CSV kiểu Việt (dấu ; và thập phân phẩy)", () => {
  const vb = new TextDecoder().decode(mau("moc-viet.csv"));
  const { bang, phanCach } = tachVanBan(vb);
  it("nhận dấu phân cách ;", () => expect(phanCach).toBe(";"));
  const gy = goiYCot(bang);
  it("gợi ý cột theo tiêu đề và trục X = Bắc", () => {
    expect([gy.dongTieuDe, gy.cotX, gy.cotY, gy.cotTen, gy.cotStt]).toEqual([0, 2, 3, 1, 0]);
    expect(gy.thuTu).toBe("X_BAC");
  });
  const kq = docDiemTuBang(bang, gy);
  it("đọc điểm, đổi về [Đông, Bắc], giữ tên, độ chính xác", () => {
    expect(kq.diem[0]!.toaDo).toEqual([432100.125, 2356200.5]);
    expect(kq.diem[0]!.ten).toBe("A1");
    expect(kq.diem[0]!.doChinhXac).toBe(3);
  });
  it("phát hiện dòng trống, thiếu tọa độ, không phải số, trùng tọa độ", () => {
    const loai = kq.loi.map((l) => `${l.dong}:${l.loai}`);
    expect(loai).toEqual(["4:TRONG", "6:THIEU_TOA_DO", "7:KHONG_PHAI_SO", "8:TRUNG_TOA_DO"]);
    expect(kq.diem).toHaveLength(4); // A1, A2, B1, B4 (trùng vẫn tạo, có cảnh báo)
  });
  it("dòng trống tách nhóm khi nối vùng", () => {
    const { doiTuong, canhBao } = taoDoiTuong(kq.diem, "duong");
    expect(doiTuong).toHaveLength(2);
    expect(canhBao).toEqual([]);
  });
});

describe("TXT tách khoảng trắng, không tiêu đề", () => {
  it("chọn hai cột số cuối, STT ở cột đầu", () => {
    const { bang } = tachVanBan("1 M1 2356200.500 432100.125\n2 M2 2356210.750 432180.250\n3 M3 2356290.125 432170.500\n");
    const gy = goiYCot(bang);
    expect([gy.dongTieuDe, gy.cotX, gy.cotY, gy.cotStt, gy.cotTen, gy.thuTu]).toEqual([null, 2, 3, 0, 1, "X_BAC"]);
    const kq = docDiemTuBang(bang, gy);
    const v = taoDoiTuong(kq.diem, "vung").doiTuong[0]!;
    expect(v.loai).toBe("vung");
    expect(v.toaDo).toHaveLength(3);
  });
  it("kinh độ, vĩ độ độ-phút-giây", () => {
    const { bang } = tachVanBan("Ten,Lon,Lat\nP1,103°20'49.1\",21°17'51.7\"\n");
    const gy = goiYCot(bang);
    expect(gy.thuTu).toBe("KINH_VI");
    const kq = docDiemTuBang(bang, gy);
    expect(kq.diem[0]!.toaDo[0]).toBeCloseTo(103.346972, 5);
  });
});

describe("Excel", () => {
  it(".xls (BIFF8): đọc trang, chuỗi tiếng Việt, số, kết quả công thức", () => {
    const trang = docXls(mau("moc-mau.xls"));
    expect(trang.map((t) => t.ten)).toEqual(["Toạ độ mốc", "Trang 2"]);
    const b = trang[0]!.bang;
    expect(b[0]![0]).toBe("BẢNG TỌA ĐỘ MỐC RANH (số liệu mẫu tự lập)");
    expect(b[3]).toEqual([1, "M1", 2356200.5, 432100.125, "Mốc bê tông"]);
    // tệp mẫu do xlwt tạo: công thức không có kết quả lưu sẵn (Excel thật luôn lưu) → không tự tính, báo thiếu tọa độ
    expect(b[7]![2] ?? null).toBeNull();
    const gy = goiYCot(b);
    expect([gy.dongTieuDe, gy.cotX, gy.cotY, gy.cotTen]).toEqual([2, 2, 3, 1]);
    const kq = docDiemTuBang(b, gy);
    expect(kq.diem).toHaveLength(4);
    expect(kq.loi.map((l) => l.loai)).toEqual(["THIEU_TOA_DO"]);
  });
  it(".xlsx qua nhapTep", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Mốc");
    ws.addRow(["Số hiệu", "X", "Y"]);
    ws.addRow(["M1", 2356200.5, 432100.125]);
    ws.addRow(["M2", { formula: "2356200+10", result: 2356210 }, 432180.25]);
    const u8 = new Uint8Array(await wb.xlsx.writeBuffer());
    const kq = await nhapTep("moc.xlsx", u8);
    if (kq.dang !== "bang") throw new Error();
    const b = kq.trang[0]!.bang;
    expect(b[2]).toEqual(["M2", 2356210, 432180.25]);
  });
});

describe("KML/KMZ khứ hồi", () => {
  const lop: LopKml[] = [
    {
      ten: "Ranh dự án",
      mau: "#ff0000",
      doDuc: 1,
      doDucNen: 0.3,
      netDay: 2,
      doiTuong: [
        { id: "a", loai: "vung" as const, toaDo: [[103.1, 21.1], [103.2, 21.1], [103.2, 21.2], [103.1, 21.2]] as [number, number][], lo: [[[103.12, 21.12], [103.14, 21.12], [103.14, 21.14]]] as [number, number][][], nhan: "Khu A & B", thuocTinh: { "Diện tích": 1234.5 } },
        { id: "b", loai: "diem" as const, toaDo: [[103.15, 21.15]] as [number, number][], nhan: "M1", thuocTinh: {} },
        { id: "c", loai: "duong" as const, toaDo: [[103.1, 21.1], [103.3, 21.3]] as [number, number][], thuocTinh: {} },
      ],
    },
  ];
  it("KML ghi rồi đọc lại đủ đối tượng, lỗ thủng, thuộc tính, tọa độ 8 chữ số", () => {
    const kq = docKml(ghiKml("Thử", lop));
    expect(kq.doiTuong.map((d) => d.loai)).toEqual(["vung", "diem", "duong"]);
    expect(kq.doiTuong[0]!.lo).toHaveLength(1);
    expect(kq.doiTuong[0]!.nhan).toBe("Khu A & B");
    expect(kq.doiTuong[0]!.thuocTinh["Diện tích"]).toBe("1234.5");
    expect(kq.doiTuong[0]!.thuocTinh.thuMuc).toBe("Ranh dự án");
    expect(dienTichVanh(kq.doiTuong[0]!.toaDo)).toBeCloseTo(0.01, 12);
  });
  it("KMZ là zip chứa doc.kml", () => {
    const u8 = ghiKmz("Thử", lop);
    expect([u8[0], u8[1]]).toEqual([0x50, 0x4b]);
    expect(docKmz(u8).doiTuong).toHaveLength(3);
  });
  it("màu KML aabbggrr", () => {
    expect(ghiKml("x", lop)).toContain("<color>ff0000ff</color>");
  });
});
