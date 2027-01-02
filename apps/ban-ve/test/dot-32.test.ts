/** Đợt 32: đối chiếu vùng biến động với bản đồ khác; ghi chú thực địa từ điện thoại. */
import { describe, expect, it } from "vitest";
import { chiaO, ghiXep, gomBanDo, gopO, quetLop, xepUuTien, type LopSo } from "../src/loi/bien-dong/doi-chieu";
import { docGhiChu, ghiVaoDoiTuong, gopGhiChu, laGhiChu, timDoiTuong } from "../src/loi/ghi-chu-thuc-dia";
import { HE_DO_TINH } from "../src/loi/danh-muc";
import { taoLop, type DoiTuong, type DuAn, type ToaDo } from "../src/loi/kieu";

const o = (x: number, y: number, r: number, c = r): ToaDo[] => [[x, y], [x + r, y], [x + r, y + c], [x, y + c]];
const d = (id: string, toaDo: ToaDo[], thuocTinh: DoiTuong["thuocTinh"] = {}): DoiTuong => ({ id, loai: "vung", toaDo, thuocTinh });

describe("đối chiếu vùng biến động", () => {
  const E = 490000, N = 2356000;
  const vung = [d("v1", o(E, N, 100)), d("v2", o(E + 1000, N, 200)), d("v3", o(E + 9000, N, 50))];
  const lop: LopSo[] = [
    // hai lô phòng hộ chồng nhau: phần trùng chỉ tính một lần
    { id: "r", ten: "Rừng", he: HE_DO_TINH, truong: "l", loai: { A: { nhan: "Phòng hộ", mau: "#0a0" }, B: { nhan: "Sản xuất", mau: "#aa0" } }, doiTuong: [d("1", o(E - 10, N - 10, 60), { l: "A" }), d("2", o(E - 10, N - 10, 60), { l: "A" }), d("3", o(E + 1000, N, 100), { l: "B" })] },
    { id: "q", ten: "Dự án", he: HE_DO_TINH, truong: null, loai: {}, doiTuong: [d("4", o(E, N, 30))] },
  ];
  const kq = quetLop(vung, HE_DO_TINH, lop);
  it("tính đúng phần nằm trong từng loại, chỗ trùng tính một lần", () => {
    expect(kq.map((k) => k.dienTich)).toEqual([10000, 40000, 2500]);
    expect(kq[0]!.lop.map((l) => l.muc.map((m) => [m.nhan, m.dienTich, m.so]))).toEqual([[["Phòng hộ", 2500, 2]], [["Dự án", 900, 1]]]);
    expect(kq[2]!.lop.every((l) => !l.muc.length)).toBe(true);
    expect(gomBanDo(kq).map((b) => b.loai.map((x) => [x.nhan, x.soVung, x.dienTich]))).toEqual([[["Sản xuất", 1, 10000], ["Phòng hộ", 1, 2500]], [["Dự án", 1, 900]]]);
  });
  it("chia ô vùng nhiều đỉnh rồi cộng lại thì diện tích như cũ", () => {
    const n = 900, v = d("to", Array.from({ length: n }, (_, k) => { const t = (k / n) * 2 * Math.PI, r = k % 2 ? 300 : 290; return [E + r * Math.cos(t), N + r * Math.sin(t)] as ToaDo; }));
    const o = chiaO([vung[0]!, v], HE_DO_TINH), a = quetLop([vung[0]!, v], HE_DO_TINH, lop), b = gopO([vung[0]!, v], o, quetLop(o.map((x) => x.dt), HE_DO_TINH, lop));
    expect(o.length).toBeGreaterThan(5);
    expect(b.map((k) => k.id)).toEqual(["v1", "to"]);
    b.forEach((k, i) => {
      expect(k.dienTich).toBeCloseTo(a[i]!.dienTich, 4);
      k.lop.forEach((l, j) => l.muc.forEach((m, t) => expect([m.khoa, m.dienTich.toFixed(3)]).toEqual([a[i]!.lop[j]!.muc[t]!.khoa, a[i]!.lop[j]!.muc[t]!.dienTich.toFixed(3)])));
    });
  });
  it("xếp thứ tự theo loại đã tích, không cộng hai bản đồ cùng phủ một chỗ", () => {
    const x = xepUuTien(kq, new Set(["du-an:r|A", "du-an:q|"]));
    expect(x.map((v) => [v.id, v.thuTu, v.chuY])).toEqual([["v1", 1, 2500], ["v2", null, 0], ["v3", null, 0]]);
    expect(x[0]!.cham).toBe("Phòng hộ (Rừng) 0,2500 ha; Dự án (Dự án) 0,0900 ha");
    expect(xepUuTien(kq, new Set(["du-an:r|A", "du-an:r|B"])).map((v) => [v.id, v.thuTu])).toEqual([["v2", 1], ["v1", 2], ["v3", null]]);
  });
  it("ghi thứ tự vào thuộc tính, chạy lại thì thay, nhãn tự đặt giữ nguyên", () => {
    const a = ghiXep([{ ...vung[0]!, thuocTinh: { loai: "x" } }, { ...vung[1]!, nhan: "Tôi đặt" }], xepUuTien(kq, new Set(["du-an:r|A", "du-an:r|B"])));
    expect([a[0]!.nhan, a[0]!.thuocTinh.thu_tu_kiem_tra, a[1]!.nhan, a[1]!.thuocTinh.thu_tu_kiem_tra]).toEqual(["2", 2, "Tôi đặt", 1]);
    const b = ghiXep(a, xepUuTien(kq, new Set(["du-an:r|B"])));
    expect(b[0]).toEqual({ ...vung[0]!, thuocTinh: { loai: "x" } });
  });
});

describe("ghi chú thực địa", () => {
  const gc = (id: string, them: object = {}) => ({ type: "Feature", geometry: null, properties: { id, ket_qua: "khac", noi_dung: "Đã san nền\nhai tầng", nguoi_ghi: "A", luc_ghi: "2027-01-02T01:00:00.000Z", luc_sua: "2027-01-02T01:00:00.000Z", vi_tri: "dinh-vi", sai_so: 7.6, x: 2356000.5, y: 490000.25, lop_id: "L", lop: "Thửa", dt_id: "a", doi_tuong: "Thửa 1", ...them } });
  const tep = (f: object[], them: object = {}) => JSON.stringify({ type: "FeatureCollection", gis_son_la: "ghi-chu-thuc-dia", phien_ban: 1, ma: "bd1", ten: "Khu A", he: HE_DO_TINH, features: f, ...them });
  it("nhận đúng tệp, X là Bắc và Y là Đông", () => {
    expect(laGhiChu(tep([]))).toBe(true);
    expect(laGhiChu('{"type":"FeatureCollection","features":[]}')).toBe(false);
    const { lop } = gopGhiChu(null, docGhiChu(tep([gc("1")])), 0);
    expect(lop.doiTuong[0]!.toaDo).toEqual([[490000.25, 2356000.5]]);
    expect(lop.doiTuong[0]!.thuocTinh).toMatchObject({ ket_qua_td: "Khác bản đồ", ghi_chu_td: "Đã san nền\nhai tầng", sai_so_dinh_vi_m: 8, doi_tuong: "Thửa 1" });
  });
  it("bỏ ghi chú hỏng, từ chối tệp cụt, sai hệ, bản mới hơn", () => {
    const t = docGhiChu(tep([gc("1"), gc("2", { ket_qua: "constructor" }), gc("3", { x: "1" }), gc("")]));
    expect([t.ds.length, t.hong]).toEqual([1, 3]);
    expect(() => docGhiChu(tep([gc("1")]).slice(0, -9))).toThrow(/cắt hoặc hỏng/);
    for (const he of [null, { loai: "WGS84" }, { loai: "VN2000", kinhTuyenTruc: 104, mui: 3, thamSo: { dx: "1 +x=2" } }, { loai: "PROJ", ten: "a", chuoi: "rác" }]) expect(() => docGhiChu(tep([gc("1")], { he }))).toThrow(/hệ tọa độ/);
    expect(() => docGhiChu(tep([], { phien_ban: 2 }))).toThrow(/mới hơn/);
  });
  it("nạp lại: thêm cái mới, lấy bản sửa sau, không nhân đôi", () => {
    const a = gopGhiChu(null, docGhiChu(tep([gc("1"), gc("2")])), 0);
    const b = gopGhiChu(a.lop, docGhiChu(tep([gc("1", { luc_sua: "2027-01-03T01:00:00.000Z", ket_qua: "dung" }), gc("2", { noi_dung: "cũ", luc_sua: "2027-01-01T01:00:00.000Z" }), gc("3")])), 0);
    expect([b.moi, b.sua, b.giu, b.lop.doiTuong.length, b.lop.id === a.lop.id]).toEqual([1, 1, 1, 3, true]);
    expect(b.lop.doiTuong.map((x) => x.thuocTinh.ket_qua_td)).toEqual(["Đúng như bản đồ", "Khác bản đồ", "Khác bản đồ"]);
  });
  it("ghi vào đúng đối tượng, lấy ghi chú sửa sau cùng, không đụng cột khác", () => {
    const l = { ...taoLop("Thửa", "mapinfo", HE_DO_TINH, [d("a", o(0, 0, 1), { chu: "B" }), d("b", o(0, 0, 1))]), id: "L" }, da = { lop: [l] } as unknown as DuAn;
    const m = timDoiTuong(da, docGhiChu(tep([gc("1", { luc_sua: "2027-01-03T01:00:00.000Z", ket_qua: "lai" }), gc("2"), gc("3", { dt_id: "mất" })])).ds);
    const r = ghiVaoDoiTuong(da, m).lop[0]!;
    expect(r.doiTuong[0]!.thuocTinh).toEqual({ chu: "B", ket_qua_td: "Cần kiểm lại", ghi_chu_td: "Đã san nền\nhai tầng" });
    expect(r.doiTuong[1]).toBe(l.doiTuong[1]);
  });
});
