import { describe, expect, it } from "vitest";
import { docDuAn, duAnMoi, ghiDuAn, LichSu, LoiDuAn, soSanhToanVen } from "../src/loi/du-an";
import { taoLop } from "../src/loi/kieu";

describe("tệp dự án", () => {
  it("ghi rồi mở lại giữ nguyên tọa độ gốc (không làm tròn), hệ tọa độ, kiểu hiển thị", async () => {
    const da = duAnMoi("Thử");
    da.heLamViec = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
    da.lop.push(taoLop("Mốc", "bang", da.heLamViec, [{ id: "m", loai: "diem", toaDo: [[432100.123456789, 2356200.987654321]], nhan: "M1", thuocTinh: { ghiChu: "Mốc bê tông" } }]));
    const moi = await docDuAn(await ghiDuAn(da));
    expect(moi.lop[0]!.doiTuong[0]!.toaDo[0]).toEqual([432100.123456789, 2356200.987654321]);
    expect(moi.heLamViec).toEqual(da.heLamViec);
    expect(moi.lop[0]!.kieu).toEqual(da.lop[0]!.kieu);
  });
  it("phát hiện tệp hỏng", async () => {
    const u8 = await ghiDuAn(duAnMoi());
    u8[u8.length - 12]! ^= 0xff;
    await expect(docDuAn(u8)).rejects.toThrow(LoiDuAn);
    await expect(docDuAn(new TextEncoder().encode("abc"))).rejects.toThrow(/Không phải/);
  });
});

describe("hoàn tác / làm lại", () => {
  it("đi lùi, đi tới, ghi mới xóa nhánh làm lại", () => {
    const ls = new LichSu<number>();
    let tt = 0;
    ls.ghi(tt, "a");
    tt = 1;
    ls.ghi(tt, "b");
    tt = 2;
    tt = ls.hoanTac(tt)!.tt;
    expect(tt).toBe(1);
    tt = ls.hoanTac(tt)!.tt;
    expect(tt).toBe(0);
    expect(ls.hoanTac(tt)).toBeNull();
    tt = ls.lamLai(tt)!.tt;
    expect(tt).toBe(1);
    ls.ghi(tt, "c");
    expect(ls.coLamLai).toBe(false);
  });
});

describe("toàn vẹn", () => {
  it("báo khi số đỉnh thay đổi", () => {
    const l = taoLop("x", "bang", null, [{ id: "a", loai: "duong", toaDo: [[0, 0], [1, 1]], thuocTinh: {} }]);
    expect(soSanhToanVen(l, { doiTuong: [{ ...l.doiTuong[0]!, toaDo: [[0, 0]] }] })).toHaveLength(1);
    expect(soSanhToanVen(l, l)).toEqual([]);
  });
});
