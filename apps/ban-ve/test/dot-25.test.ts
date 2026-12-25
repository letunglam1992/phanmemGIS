/** Đợt 25: chồng lấn kèm sai số, niêm phong số liệu, tìm khu đất, kiểm hồ sơ đầu vào. */
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { phanTichChongLan, TUY_CHON_MAC_DINH } from "../src/loi/phan-tich/chong-lan";
import { xuatBaoCaoExcel } from "../src/loi/xuat/bao-cao";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { HAM } from "../src/nen/ham-nen";
import { tinhHienTrang } from "../src/nen/hien-trang-nen";
import { kiemNiem, niemChongLan, niemHienTrang, type VaoChongLan } from "../src/nen/niem-phong-nen";
import { hamDoi, WGS84 } from "../src/loi/he-toa-do";
import { dungHinh, loiHinh } from "../src/loi/phan-tich/hinh-hoc";
import { doDoc, gomKhu, khoangCachO, phuVung, taoLuoi, toDuong, toVung, type Luoi } from "../src/loi/phan-tich/tim-khu";
import { loaiQuanhXa, timKhu, type TieuChiKhu } from "../src/nen/tim-khu-nen";
import { docDocx } from "../src/loi/ho-so/doc-docx";
import { dienTichTrongChu, kiemHoSo, kinhTuyenTrongChu, mucTuBang, type KhaiHoSo, type MucHinh, type VanBanDoc } from "../src/loi/ho-so/kiem-dau-vao";
import type { O } from "../src/loi/nhap/bang";
import type { RanhMa } from "../src/loi/phan-tich/vi-tri-xa";
import { ghiDocx } from "../src/loi/xuat/docx";
import type { ChiMucGoiRung, LoRung } from "../src/loi/rung/goi-du-lieu";
import { taoLop, type DoiTuong, type LopDuLieu, type ToaDo } from "../src/loi/kieu";
import type { HeToaDo } from "../src/loi/he-toa-do";

const X0 = 500_000, Y0 = 2_350_000;
const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const hcn = (id: string, x: number, y: number, w: number, h: number, thuocTinh: DoiTuong["thuocTinh"] = {}): DoiTuong => ({ id, loai: "vung", nhan: id, toaDo: [[X0 + x, Y0 + y], [X0 + x + w, Y0 + y], [X0 + x + w, Y0 + y + h], [X0 + x, Y0 + y + h]], thuocTinh });
const lopPt = (id: string, ...doiTuong: DoiTuong[]) => ({ id, ten: `Lớp ${id}`, tenTep: "", doiTuong });

describe("Chồng lấn kèm sai số", () => {
  const chay = (a: DoiTuong[], b: DoiTuong[], saiSo: Record<string, number> | null = { A: 2, B: 1 }, phamVi: ToaDo[] | null = null) => phanTichChongLan([lopPt("A", ...a), lopPt("B", ...b)], { ...TUY_CHON_MAC_DINH, saiSo, phamVi });
  it("chồng sâu là chắc chắn, dải hẹp nhỏ hơn sai số thì không", () => {
    const { ketQua, thongKe } = chay([hcn("a", 0, 0, 100, 100), hcn("c", 0, 1000, 100, 100)], [hcn("b", 50, 0, 100, 100), hcn("d", 99, 1000, 100, 100)]);
    const sau = ketQua.find((k) => k.b.doiTuongId === "b")!, hep = ketQua.find((k) => k.b.doiTuongId === "d")!;
    // lùi: A còn 96 × 96, B còn 98 × 98 → 47 × 96
    expect(sau.saiSo!.nho).toBeCloseTo(47 * 96, 6);
    expect(sau.saiSo!.lon).toBeGreaterThan(sau.dienTich!);
    expect(sau.saiSo!.muc).toBe("chac");
    expect(hep.dienTich).toBeCloseTo(100, 6);
    expect(hep.saiSo).toMatchObject({ nho: 0, muc: "trong-sai-so" });
    expect(hep.saiSo!.lon).toBeGreaterThan(4 * 101);
    expect(hep.saiSo!.lon).toBeLessThan(4 * 102);
    expect(thongKe.mucTin).toEqual({ chac: 1, "trong-sai-so": 1 });
  });
  it("hở nhau ít hơn sai số cộng lại: báo chưa loại trừ; hở hơn: không báo", () => {
    const { ketQua } = chay([hcn("a", 0, 0, 100, 100)], [hcn("b", 102, 0, 50, 100), hcn("xa", -54, 0, 50, 100)]);
    expect(ketQua.map((k) => [k.b.doiTuongId, k.loai])).toEqual([["b", "GAN_KE"]]);
    expect(ketQua[0]!.moTa).toContain("chưa loại trừ");
  });
  it("theo đối tượng: ranh chung giữa các vùng của lớp kia không làm hụt phần chắc chắn", () => {
    const { thongKe } = chay([hcn("a", 20, 20, 60, 60)], [hcn("b1", 0, 0, 50, 100), hcn("b2", 50, 0, 50, 100)]);
    expect(thongKe.theoDoiTuong.find((x) => x.dt.lopId === "A")!.saiSo!.nho).toBeCloseTo(56 * 56, 6);
  });
  it("không khai sai số: kết quả như trước", () => {
    const r = chay([hcn("a", 0, 0, 100, 100)], [hcn("b", 50, 0, 100, 100)], null);
    expect(r.thongKe.mucTin).toBeUndefined();
    expect(r.ketQua[0]!.saiSo).toBeUndefined();
    expect(r.ketQua[0]!.dienTich).toBeCloseTo(5000, 6);
  });
  it("trong vùng khoanh: chỉ đường khoanh cắt, không bị lùi thêm", () => {
    const k = [[-10, -10], [60, -10], [60, 110], [-10, 110]].map(([x, y]): ToaDo => [X0 + x!, Y0 + y!]);
    const { ketQua } = chay([hcn("a", 0, 0, 100, 100)], [hcn("b", 50, 0, 100, 100)], { A: 2, B: 1 }, k);
    expect(ketQua[0]!.saiSo!.nho).toBeCloseTo((60 - 51) * 96, 6);
  });
  it("báo cáo Excel có khoảng sai số và căn cứ", async () => {
    const r = chay([hcn("a", 0, 0, 100, 100)], [hcn("b", 50, 0, 100, 100)]);
    const u8 = await xuatBaoCaoExcel(r.ketQua, r.thongKe, { tenDuAn: "x", he: HE, nguong: 0.05, nguongDienTich: 0.01, phamVi: "", ngay: "", dsLop: [{ ten: "A", soDoiTuong: 1, saiSo: { m: 2, canCu: "Thuyết minh bản đồ" } }, { ten: "B", soDoiTuong: 1, saiSo: { m: 1, canCu: "Biên bản" } }] });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(u8.buffer as ArrayBuffer);
    const ct = wb.getWorksheet("Chi tiết")!;
    expect(ct.getCell("Q2").value).toBeCloseTo(4512, 6);
    expect(ct.getCell("S2").value).toBe("Chắc chắn chồng");
    expect(JSON.stringify(wb.getWorksheet("Tổng hợp")!.getSheetValues())).toContain("Thuyết minh bản đồ");
  });
});

const lopDl = (ten: string, ds: DoiTuong[]): LopDuLieu => taoLop(ten, "ve", HE, ds, 0);
const chepLai = (u8: Uint8Array, f: (z: Record<string, Uint8Array>) => void) => { const z = unzipSync(u8); f(z); return zipSync(z); };
describe("Tệp niêm phong", () => {
  const vao: VaoChongLan = { dsLop: [lopDl("Ranh", [hcn("a", 0.123, 0, 100, 100)]), lopDl("Quy hoạch", [hcn("b", 50, 0, 100, 100), hcn("c", 50, 50, 10.7, 100)])], heDuAn: HE, tuyChon: { ...TUY_CHON_MAC_DINH }, phamViLonLat: null };
  const tinh = () => HAM.phanTichLop(vao.dsLop, vao.heDuAn, vao.tuyChon, null).thongKe;
  const tt = { ten: "Thử", he: HE, moTa: "Hai lớp", phanMem: "GIS Sơn La thử" };
  it("chồng lấn: mở lại tính ra đúng từng số, mã không đổi", async () => {
    const r = await niemChongLan(vao, tinh(), tt), k = await kiemNiem(r.u8);
    expect(k.hong).toEqual([]);
    expect(k.so.length).toBeGreaterThan(6);
    expect(k.so.every((x) => x.khop && x.ghi === x.tinh)).toBe(true);
    expect(k.ma).toBe(r.ma);
    expect(r.ma).toMatch(/^([0-9A-F]{4}-){4}[0-9A-F]{4}$/);
    expect(k.lop.map((l) => l.doiTuong.map((d) => d.toaDo))).toEqual(vao.dsLop.map((l) => l.doiTuong.map((d) => d.toaDo)));
  });
  it("sửa số liệu hoặc sửa số ghi đều lộ", async () => {
    const r = await niemChongLan(vao, tinh(), tt);
    const suaTs = await kiemNiem(chepLai(r.u8, (z) => (z["tham-so.json"] = strToU8(strFromU8(z["tham-so.json"]!).replace('"nguongDienTich":0.01', '"nguongDienTich":999999')))));
    expect(suaTs.hong[0]).toContain("tham-so.json");
    expect(suaTs.so.some((x) => !x.khop)).toBe(true);
    const suaSo = await kiemNiem(chepLai(r.u8, (z) => { const b = JSON.parse(strFromU8(z["niem-phong.json"]!)); b.so[1].gt += 100; z["niem-phong.json"] = strToU8(JSON.stringify(b)); }));
    expect(suaSo.so.filter((x) => !x.khop)).toHaveLength(1);
    expect(suaSo.ma).not.toBe(r.ma);
  });
  it("số đưa vào không phải số tính ra: từ chối lập", async () => {
    await expect(niemChongLan(vao, { ...tinh(), soCap: 99 }, tt)).rejects.toThrow("Chưa niêm phong được");
  });
  it("tệp lạ: báo rõ, không treo", async () => {
    await expect(kiemNiem(strToU8("không phải zip"))).rejects.toThrow("không phải tệp niêm phong");
    await expect(kiemNiem(zipSync({ a: strToU8("b") }))).rejects.toThrow("Không phải tệp niêm phong");
  });
  it("tệp hỏng: báo đúng là tệp niêm phong không còn nguyên", async () => {
    const bb = { dinhDang: "gis-son-la-niem-phong", phienBan: 1, loai: "chong-lan", tep: { "du-lieu.bvtd": "0" }, so: [], nguon: [], buoc: [] };
    await expect(kiemNiem(zipSync({ "niem-phong.json": strToU8(JSON.stringify(bb)), "du-lieu.bvtd": strToU8("x") }))).rejects.toThrow("không còn nguyên");
  });
  it("hiện trạng: chỉ giữ lô quanh ranh, tính lại từ tệp ra đúng số mà không cần gói", async () => {
    const lo = (i: number, x: number, loai: string): LoRung => ({ phan: [[hcn("", x, 0, 100, 200).toaDo]], thuocTinh: { MALR3: loai, lo_rs: `${i}` } });
    const ds = [...Array.from({ length: 5 }, (_, i) => lo(i, i * 100, i % 2 ? "1" : "2")), lo(9, 50_000, "1")];
    const goi = { chuDe: "thu", ngayTao: "2026-01-02", he: HE, moTaHe: "VN-2000", nguon: { tep: "thu.gpkg" }, canCuPhanNhom: "", quyTacGan: "", truong: [], xa: [{ ma: "x", ten: "X", khung: [X0, Y0, X0 + 50_100, Y0 + 200] }, { ma: "y", ten: "Y", khung: [X0 + 90_000, Y0, X0 + 90_100, Y0 + 9] }], lop: [{ ma: "qh", ten: "Quy hoạch", truongMau: "MALR3", bang: { "1": { nhan: "Phòng hộ", mau: "#111111" }, "2": { nhan: "Sản xuất", mau: "#222222" } }, truongNhan: ["lo_rs"] }] } as unknown as ChiMucGoiRung;
    const kho = { cacGoi: async () => [goi], xa: async (_: string, ma: string) => (ma === "x" ? ds : []) };
    const v = { ranh: [{ ten: "Dự án", doiTuong: [hcn("r", 50, 50, 230.5, 100)], he: HE }], heRanh: HE, he: HE, chon: [{ loai: "goi" as const, chuDe: "thu", ma: "qh" }, { loai: "lop" as const, lop: lopDl("Lớp riêng", [hcn("k", 0, 0, 100, 80)]), truong: "" }], ranhXa: [] };
    const kq = await tinhHienTrang(v.ranh, v.heRanh, v.he, v.chon, v.ranhXa, kho);
    expect(kq[0]!.nguon[0]!.nhom.map((n) => [n.nhan, Math.round(n.dienTich)])).toEqual([["Sản xuất", 13050], ["Phòng hộ", 10000]]);
    const r = await niemHienTrang(v, kq, { ten: "Dự án", phanMem: "x", nguonRanh: "lớp thử" }, kho);
    const g = JSON.parse(strFromU8(unzipSync(r.u8)["goi.json"]!));
    expect(g.goi[0].xa.map((x: { ma: string }) => x.ma)).toEqual(["x"]);
    expect(g.xa["thu:x"]).toHaveLength(5);
    const k = await kiemNiem(r.u8);
    expect(k.so.every((x) => x.khop)).toBe(true);
    expect(k.bb.nguon.join()).toContain("thu.gpkg");
  });
});

describe("Kiểm hồ sơ đầu vào", () => {
  const vuong = (x: number, y: number, a: number): ToaDo[][][] => [[[[x, y], [x + a, y], [x + a, y + a], [x, y + a]]]];
  const RANH: RanhMa[] = [{ ma: "1", ten: "Xã A", vung: vuong(103.9, 21.2, 0.2) }, { ma: "2", ten: "Xã B", vung: vuong(104.1, 21.2, 0.2) }];
  const kh: KhaiHoSo = { he: HE, xa: "Xã A", dtGhi: null, lechDt: 1 };
  // [X = Bắc, Y = Đông] quanh kinh tuyến 104°, vĩ độ 21,24: nằm trong Xã A
  const D: [number, number][] = [[2350000, 499000], [2350000, 499100], [2349900, 499100], [2349900, 499000]];
  const kiem = (bang: O[][], k: Partial<KhaiHoSo> = {}, vb: VanBanDoc[] = []) => kiemHoSo([mucTuBang("ranh.xlsx", "", bang)!], vb, [], { ...kh, ...k }, RANH);
  const ma = (r: { nghi: { ma: string }[] }) => r.nghi.map((x) => x.ma);
  const bangDung: O[][] = [["TT", "X", "Y"], ...D.map((d, i): O[] => [i + 1, ...d]), [1, ...D[0]!]];

  it("hồ sơ đúng: không nêu nghi vấn", () => {
    const r = kiem(bangDung, {}, [{ tep: "tm.docx", doan: ["Diện tích khu đất là 10.000 m2, kinh tuyến trục 104°00'"] }]);
    expect(r.nghi).toEqual([]);
    expect(r.muc[0]).toMatchObject({ soVung: 1, dienTich: 10000, viTri: "Xã A" });
  });
  it("đảo X, Y ở cả hai kiểu tiêu đề", () => {
    expect(ma(kiem([["TT", "X", "Y"], ...D.map((d, i): O[] => [i + 1, d[1], d[0]])]))).toEqual(["DAO_XY"]);
    expect(ma(kiem([["TT", "Tọa độ Bắc", "Tọa độ Đông"], ...D.map((d, i): O[] => [i + 1, d[1], d[0]])]))).toEqual(["DAO_XY"]);
  });
  it("sai kinh tuyến trục: nêu được kinh tuyến khớp địa bàn, không tự đổi", () => {
    const r = kiem(bangDung, { he: { loai: "VN2000", kinhTuyenTruc: 105, mui: 3 } });
    expect(ma(r)).toEqual(["KINH_TUYEN"]);
    expect(r.nghi[0]!.noiDung).toContain("104°");
    expect(r.lop[0]!.he).toMatchObject({ kinhTuyenTruc: 105 });
    expect(ma(kiem(bangDung, {}, [{ tep: "tm.docx", doan: ["Hệ VN-2000, kinh tuyến trục 105°, múi 3°"] }]))).toEqual(["KINH_TUYEN"]);
  });
  it("nằm ở xã khác, chưa khai hệ, tọa độ giả định", () => {
    const doi = (de: number, dn: number): O[][] => [["TT", "X", "Y"], ...D.map((d, i): O[] => [i + 1, d[0] + dn, d[1] + de])];
    expect(ma(kiem(doi(20_000, 0)))).toEqual(["NGOAI_DIA_BAN"]);
    const r = kiem(bangDung, { he: null });
    expect(ma(r)).toEqual(["THIEU_HE"]);
    expect(r.nghi[0]!.noiDung).toContain("không tự gán");
    expect(ma(kiem(doi(2_000_000, 0)))).toEqual(["TOA_DO_LA"]);
  });
  it("diện tích: số hồ sơ khai, số trong thuyết minh, số ha làm tròn", () => {
    expect(ma(kiem(bangDung, { dtGhi: 12000 }))).toEqual(["DIEN_TICH"]);
    expect(ma(kiem(bangDung, {}, [{ tep: "tm.docx", doan: ["Tổng diện tích dự án: 1,2 ha"] }]))).toEqual(["DIEN_TICH"]);
    expect(kiem(bangDung, {}, [{ tep: "tm.docx", doan: ["Tổng diện tích dự án: 1,0 ha"] }]).nghi).toEqual([]);
    expect(dienTichTrongChu("Diện tích 2.345 m2 và 12 345,6 m²; rộng 5 máy").map((x) => x.m2)).toEqual([[2.345, 2345], [12345.6]]);
    expect(kinhTuyenTrongChu("kinh tuyến trục: 104°30' múi 3; kinh tuyến 105 độ; kinh tuyến trục 107,75")).toEqual([104.5, 105, 107.75]);
  });
  it("chiều dài cạnh xen giữa hai điểm: chỉ đúng cạnh có điểm gõ sai", () => {
    const b: O[][] = [["Số hiệu", "X (m)", "Y (m)", "Cạnh (m)"]];
    const E5: [number, number][] = [...D.slice(0, 3), [2349900, 499050], [2349900, 499000]];
    const canh = [100, 100, 50, 50, 100];
    E5.forEach((d, i) => b.push([i + 1, ...d, null], [null, null, null, canh[i]!]));
    b.push([1, ...E5[0]!, null]);
    expect(kiem(b).nghi).toEqual([]);
    b[3] = [2, 2350000, 499010, null]; // gõ nhầm 499100 thành 499010
    const r = kiem(b);
    expect(ma(r)).toEqual(["CANH"]);
    expect(r.nghi[0]!.noiDung).toContain("2/5 cạnh");
    expect(r.nghi[0]!.noiDung).toContain("cạnh 1–2 ghi 100,00 m, tính 10,00 m");
  });
  it("bảng hai khối cột, dòng đánh số cột, nhiều thửa, thiếu số", () => {
    const b: O[][] = [["TT", "X", "Y", "TT", "X", "Y"], ["1", "2", "3", "1", "2", "3"], [1, ...D[0]!, 3, ...D[2]!], [2, ...D[1]!, 4, ...D[3]!]];
    expect(kiem(b).muc[0]).toMatchObject({ soVung: 1, dienTich: 10000 });
    const hai: O[][] = [["TT", "X", "Y"], ["Thửa số 1", null, null], ...bangDung.slice(1), ["Thửa số 2", null, null], ...D.map(([x, y], i): O[] => [i + 1, x, y + 200])];
    expect(kiem(hai).muc[0]).toMatchObject({ soVung: 2, dienTich: 20000 });
    const thieu = kiem([...bangDung.slice(0, 3), [9, 2350000, "chưa đo"], ...bangDung.slice(3)]);
    expect(ma(thieu)).toEqual(["THIEU_SO"]);
    expect(mucTuBang("a.xlsx", "", [["STT", "Tên", "Đơn giá", "Thành tiền"], [1, "a", 5000, 20000], [2, "b", 6000, 30000], [3, "c", 7000, 40000]])).toBeNull();
  });
  it("bảng Word ghi 2.350.000 và 499.000; bảng tọa độ giả định vẫn được xét", () => {
    const n = (v: number) => String(v).replace(/\B(?=(\d{3})+$)/g, ".");
    expect(kiem([["Số hiệu", "X", "Y"], ...D.map((d, i): O[] => [`${i + 1}`, n(d[0]), n(d[1])])]).muc[0]).toMatchObject({ dienTich: 10000 });
    expect(ma(kiem([["TT", "X", "Y"], [1, 1000, 2000], [2, 1000, 2100], [3, 900, 2100]]))).toEqual(["TOA_DO_LA"]);
  });
  it("ranh tự cắt, đường hở, hai tệp khác nhau", () => {
    const cheo = [D[0]!, D[2]!, D[1]!, D[3]!];
    expect(ma(kiem([["TT", "X", "Y"], ...cheo.map((d, i): O[] => [i + 1, ...d])]))).toContain("LOI_HINH");
    const m = (tep: string, ds: DoiTuong[]): MucHinh => ({ id: tep, tep, ten: "", loai: "ban-ve", he: null, ds, nghi: [] });
    const td = D.map(([x, y]): ToaDo => [y, x]);
    const ho = kiemHoSo([m("a.dxf", [{ id: "1", loai: "duong", toaDo: [...td, [499000, 2349999.5]], thuocTinh: {} }])], [], [], kh, RANH);
    expect(ma(ho)).toEqual(["KHONG_KHEP"]);
    expect(ho.nghi[0]!.noiDung).toContain("0,500 m");
    const lech = td.map(([e, n]): ToaDo => [e + (e > 499050 ? 5 : 0), n]);
    const hai = kiemHoSo([m("a.dxf", [{ id: "1", loai: "vung", toaDo: td, thuocTinh: {} }]), m("b.dgn", [{ id: "1", loai: "vung", toaDo: lech, thuocTinh: {} }])], [], [{ ten: "x.pdf", loi: "Chưa đọc PDF" }], kh, RANH);
    expect(ma(hai)).toEqual(["KHAC_TEP", "KHONG_DOC"]);
    expect(hai.nghi[0]!.noiDung).toContain("500,0 m²");
  });
  it("đọc Word: chữ, bảng, ô gộp", () => {
    const u8 = ghiDocx([{ loai: "doan", chu: "Tổng diện tích: 1,0 ha & kinh tuyến trục 104°" }, { loai: "bang", cot: [20, 60, 60], dau: ["TT", "X", "Y"], dong: D.map((d, i) => [String(i + 1), `${d[0]},00`, `${d[1]},00`]) }], { tieuDe: "x", taoLuc: new Date(0) });
    const d = docDocx(u8);
    expect(d.doan).toContain("Tổng diện tích: 1,0 ha & kinh tuyến trục 104°");
    const r = kiemHoSo([mucTuBang("a.docx", "", d.bang[0]!)!], [{ tep: "a.docx", doan: d.doan }], [], kh, RANH);
    expect(r.nghi).toEqual([]);
    expect(r.muc[0]!.dienTich).toBe(10000);
    const tho = zipSync({ "word/document.xml": strToU8('<w:document><w:body><w:tbl><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>Tọa độ</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc></w:tr></w:tbl><w:p><w:r><w:t>a&lt;b</w:t><w:tab/><w:t xml:space="preserve"> c</w:t></w:r></w:p></w:body></w:document>') });
    expect(docDocx(tho)).toEqual({ doan: ["a<b\t c"], bang: [[["Tọa độ", null, null]]] });
  });
});

describe("Tìm khu đất", () => {
  const L: Luoi = { x0: 0, y0: 0, o: 10, nx: 60, ny: 40 };
  const o = (x: number, y: number, w: number, h: number): ToaDo[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  it("tô vùng có lỗ theo tâm ô, tô đường, khoảng cách khớp cách tính thẳng", () => {
    const m = new Uint8Array(L.nx * L.ny);
    toVung(L, [o(100, 100, 200, 100), o(150, 120, 50, 30)], m);
    expect(m.reduce((s, x) => s + x, 0)).toBe(200 - 15);
    const d = new Uint8Array(L.nx * L.ny);
    toDuong(L, [[5, 5], [595, 5]], d);
    expect(d.reduce((s, x) => s + x, 0)).toBe(60);
    const kc = khoangCachO(m, L.nx, L.ny), co: [number, number][] = [];
    m.forEach((x, i) => x && co.push([i % L.nx, Math.floor(i / L.nx)]));
    for (let i = 0; i < m.length; i += 7) expect(kc[i]).toBe(Math.min(...co.map(([c, r]) => (c - (i % L.nx)) ** 2 + (r - Math.floor(i / L.nx)) ** 2)));
  });
  it("độ dốc của mặt nghiêng đều: đúng góc", () => {
    const n = 12, z = Float32Array.from({ length: n * n }, (_, i) => (i % n) * 30 * Math.tan(Math.PI / 12) + Math.floor(i / n) * 0);
    expect(doDoc({ x0: 0, y0: 0, o: 30, nx: n, ny: n, z })[5 * n + 5]).toBeCloseTo(15, 3);
  });
  it("gom khu: đúng diện tích, giữ lỗ, bỏ dải hẹp, bỏ khu nhỏ", () => {
    const m = new Uint8Array(L.nx * L.ny);
    toVung(L, [o(50, 50, 200, 200), o(100, 100, 50, 50)], m);
    toVung(L, [o(250, 140, 200, 20)], m); // dải rộng 20 m nối sang phải
    toVung(L, [o(500, 300, 50, 50)], m);
    const r = gomKhu(L, m, { dtToiThieu: 5000, rongToiThieu: 0, toiDa: 9 }, null);
    expect(r.khu).toHaveLength(1);
    expect(r.khu[0]!.dienTich).toBeCloseTo(40000 - 2500 + 4000, 0);
    expect(r.khu[0]!.dt.lo).toHaveLength(1);
    const hep = gomKhu(L, m, { dtToiThieu: 5000, rongToiThieu: 40, toiDa: 9 }, null).khu[0]!;
    expect(Math.max(...hep.dt.toaDo.map((p) => p[0]))).toBeLessThan(290);
    expect(hep.dienTich).toBeGreaterThan(36000);
    expect(hep.dienTich).toBeLessThan(39000);
  });
  it("dải hẹp giữa hai lô cắt khu, khe số hóa vài cm thì không; hình chạm góc vẫn hợp lệ", () => {
    const hai = (khe: number) => gomKhu(L, phuVung(L, [[o(50, 50, 150, 200)], [o(200 + khe, 50, 150, 200)]]), { dtToiThieu: 5000, rongToiThieu: 0, toiDa: 9 }, null).khu.length;
    expect([hai(0.05), hai(4), hai(6)]).toEqual([1, 2, 2]);
    // vòng ô có khoảng trống bên trong thông ra ngoài qua một góc
    const m = new Uint8Array(L.nx * L.ny), t = (c: number, r: number) => (m[r * L.nx + c] = 1);
    for (let i = 5; i <= 9; i++) t(i, 5), t(5, i), t(9, i);
    for (let i = 5; i <= 8; i++) t(i, 9);
    m[9 * L.nx + 9] = 0; m[8 * L.nx + 9] = 1; t(8, 9); m[5 * L.nx + 5] = 1;
    const d = gomKhu(L, m, { dtToiThieu: 500, rongToiThieu: 0, toiDa: 9 }, null).khu[0]!.dt, g = dungHinh(d)!;
    expect(loiHinh(g)).toBeNull();
    expect(d.lo).toHaveLength(1);
  });
  it("trong xã: nằm trong quy hoạch, tránh rừng, gần đường, độ dốc", async () => {
    const g = hamDoi(HE, WGS84), X = 480000, Y = 2350000, dt = (x: number, y: number, w: number, h: number, tt: Record<string, string>, id: string): DoiTuong => ({ id, loai: "vung", toaDo: o(X + x, Y + y, w, h), thuocTinh: tt });
    const xa = { ten: "Xã thử", vung: [[o(X, Y, 1000, 1000).map(g)]] };
    const qh = { ...taoLop("QH", "ve", HE, [dt(0, 0, 500, 1000, { loai: "TMD" }, "a"), dt(500, 0, 500, 1000, { loai: "LUA" }, "b")]) }, rung = taoLop("Rừng", "ve", HE, [dt(0, 0, 500, 400, {}, "r")]), duong = taoLop("Đường", "ve", HE, [{ id: "d", loai: "duong", toaDo: [[X, Y + 1100], [X + 1000, Y + 1100]], thuocTinh: {} }]);
    const kho = { cacGoi: async () => [], xa: async () => [] }, tc = (t: Partial<TieuChiKhu>): TieuChiKhu => ({ dtToiThieu: 10000, rongToiThieu: 0, docToiDa: null, dieuKien: [], toiDa: 9, ...t });
    expect((await loaiQuanhXa({ loai: "lop", lop: qh, truong: "loai" }, xa, HE, kho)).map((x) => x.khoa).sort()).toEqual(["LUA", "TMD"]);
    const dk: TieuChiKhu["dieuKien"] = [{ nguon: { loai: "lop", lop: qh, truong: "loai" }, kieu: "trong", khoa: ["TMD"] }, { nguon: { loai: "lop", lop: rung, truong: "" }, kieu: "tranh", khoa: [""] }];
    const r = await timKhu(xa, HE, tc({ dieuKien: dk }), null, kho);
    expect(r.khu).toHaveLength(1);
    expect(Math.abs(r.khu[0]!.dienTich / 300000 - 1)).toBeLessThan(0.03);
    expect(r.khu[0]!.dt.toaDo.every((p) => p[1] >= Y + 400 - 0.01)).toBe(true);
    const gan = await timKhu(xa, HE, tc({ dieuKien: [...dk, { nguon: { loai: "lop", lop: duong, truong: "" }, kieu: "gan", khoa: [""], cach: 300 }] }), null, kho);
    expect(Math.abs(gan.khu[0]!.dienTich / 100000 - 1)).toBeLessThan(0.08);
    // nửa trên dốc 30 độ, nửa dưới bằng phẳng
    const n = 42, z = Float32Array.from({ length: n * n }, (_, i) => Math.max(0, Math.floor(i / n) * 30 - 660) * Math.tan(Math.PI / 6));
    const doc = await timKhu(xa, HE, tc({ dieuKien: dk, docToiDa: 10 }), { x0: X - 60, y0: Y - 60, o: 30, nx: n, ny: n, z }, kho);
    expect(doc.khu[0]!.docMax).toBeLessThanOrEqual(10);
    expect(Math.abs(doc.khu[0]!.dienTich / 100000 - 1)).toBeLessThan(0.25);
    await expect(timKhu(xa, HE, tc({ docToiDa: 10 }), null, kho)).rejects.toThrow("độ cao");
    expect(taoLuoi([0, 0, 1e5, 1e5], 100).nx ** 2).toBeLessThan(6.1e6);
  });
});
