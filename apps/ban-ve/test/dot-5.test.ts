import { strFromU8, unzipSync, zipSync } from "fflate";
import { DOMParser } from "@xmldom/xmldom";
import { beforeEach, describe, expect, it } from "vitest";
import { tenCacCot, tenCot } from "../src/loi/ten-cot";
import { docChuZip, docMucZip, mucLucZip, moZipGhi, nguonTuBlob } from "../src/loi/zip-doan";
import { dongNgay, khoiDau, khoiKy, MAU_GOC } from "../src/loi/xuat/mau-so";
import { ghiDocx } from "../src/loi/xuat/docx";
import { soVoiDanhMuc, hinhRanh, HE_DO_TINH, heDo, type DuAnDanhMuc } from "../src/loi/danh-muc";
import { doiChieuDanhMuc, tinhPhieu } from "../src/nen/phieu-nen";
import { danhSachMo } from "../src/nen/mo-nen";
import { dongVuot, viTriSoVoi, xuatPhieuWord } from "../src/loi/xuat/phieu";
import { hamDoi, WGS84, type HeToaDo } from "../src/loi/he-toa-do";
import type { DoiTuong, ToaDo } from "../src/loi/kieu";
import type { ChiMucGoiRung, LoRung } from "../src/loi/rung/goi-du-lieu";
import { khoaCua, nhanTaiKhoan, type TaiKhoan } from "../src/loi/tai-khoan";

const HE: Extract<HeToaDo, { loai: "VN2000" }> = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 }, E0 = 480000, N0 = 2350000;
const o = (e: number, n: number, w: number, h = w): ToaDo[] => [[E0 + e, N0 + n], [E0 + e + w, N0 + n], [E0 + e + w, N0 + n + h], [E0 + e, N0 + n + h]];
const v = (id: string, t: ToaDo[], tt = {}): DoiTuong => ({ id, loai: "vung", toaDo: t, thuocTinh: tt });
const da = (id: string, t: ToaDo[], he: HeToaDo = HE): DuAnDanhMuc => ({ id, ten: `Dự án ${id}`, chuDauTu: "", tinhTrang: "", dienTichHoSo: null, ghiChu: "", he, ranh: [v(id, t)], dienTich: 0, heTinh: HE, xa: [], nguon: "", taoLuc: "" });
const chuCua = (u8: Uint8Array) => {
  const s = strFromU8(unzipSync(u8)["word/document.xml"]!), loi: string[] = [];
  new DOMParser({ errorHandler: (m: string, t: string) => void loi.push(m + t) } as never).parseFromString(s, "text/xml");
  expect(loi).toEqual([]);
  return s;
};

describe("tên cột", () => {
  it("trường đã biết có tên tiếng Việt, trường lạ giữ nguyên, trùng thì kèm tên gốc", () => {
    expect([tenCot("LOAI_KS"), tenCot("DT_BIEU"), tenCot("toString"), tenCot("COT_LA")]).toEqual(["Loại khoáng sản", "Diện tích theo Biểu (ha)", "toString", "COT_LA"]);
    expect(tenCacCot(["tk", "TK", "MA"])).toEqual(["Tiểu khu [tk]", "Tiểu khu [TK]", "Mã"]);
  });
});

describe("ZIP theo đoạn", () => {
  it("tự ghi, fflate đọc lại đúng; tự đọc được tệp nén và không nén", async () => {
    const ra: Uint8Array[] = [], z = moZipGhi(async (b) => void ra.push(b)), lon = Uint8Array.from({ length: 200_000 }, (_, i) => i % 251);
    await z.them("a.json", new TextEncoder().encode('{"tên":"xã"}'));
    await z.them("thư mục/lớn.bin", lon);
    await z.them("rong.bin", new Uint8Array());
    await z.xong();
    const blob = new Blob(ra as BlobPart[]), het = new Uint8Array(await blob.arrayBuffer());
    expect(unzipSync(het)["thư mục/lớn.bin"]).toEqual(lon);
    const n = nguonTuBlob(blob), ml = await mucLucZip(n);
    expect([...ml.keys()]).toEqual(["a.json", "thư mục/lớn.bin", "rong.bin"]);
    expect(await docChuZip(n, ml, "a.json")).toBe('{"tên":"xã"}');
    expect(await docMucZip(n, ml.get("thư mục/lớn.bin")!)).toEqual(lon);
    expect((await docMucZip(n, ml.get("rong.bin")!)).length).toBe(0);
    const nen = nguonTuBlob(new Blob([zipSync({ x: lon }, { level: 6 }) as BlobPart])), ml2 = await mucLucZip(nen);
    expect(await docMucZip(nen, ml2.get("x")!)).toEqual(lon);
    // tệp tải dở: báo rõ, không trả dữ liệu thiếu
    await expect(mucLucZip(nguonTuBlob(blob.slice(0, blob.size - 30)))).rejects.toThrow(/chưa đủ/);
    await expect(mucLucZip(nguonTuBlob(blob.slice(5000)))).rejects.toThrow(/chưa đủ/);
  });
});

describe("mẫu báo cáo của Sở", () => {
  const luc = new Date(2026, 1, 5);
  it("ngày trống chừa chỗ; tháng 1, 2 và ngày dưới 10 thêm số 0", () => {
    expect(dongNgay(MAU_GOC, luc)).toMatch(/^Sơn La, ngày +tháng 02 năm 2026$/);
    expect(dongNgay({ ...MAU_GOC, ngay: "2026-10-05" }, luc)).toBe("Sơn La, ngày 05 tháng 10 năm 2026");
  });
  it("đủ khối đầu, khối ký; XML đúng cú pháp; không tự đặt số và tên người", () => {
    const u8 = ghiDocx([...khoiDau(MAU_GOC, "Hiện trạng & <thử>", luc), ...khoiKy(MAU_GOC)], { tieuDe: "t", taoLuc: luc, hanhChinh: true }), s = chuCua(u8);
    for (const t of ["UBND TỈNH SƠN LA", "Độc lập - Tự do - Hạnh phúc", "BÁO CÁO", "/BC-SNNMT", "Nơi nhận:", "GIÁM ĐỐC", "Hiện trạng &amp; &lt;thử&gt;"]) expect(s).toContain(t);
    expect(s).toContain("titlePg");
    expect(Object.keys(unzipSync(u8))).toContain("word/header1.xml");
  });
});

describe("danh mục dự án", () => {
  it("chồng lấn, khoảng cách; khác hệ tọa độ vẫn đúng; chạm mép không tính là chồng", () => {
    const g = hinhRanh([v("r", o(0, 0, 100))], HE, HE)!, f = hamDoi(HE, WGS84);
    const dm = [da("chong", o(50, 0, 100)), da("cham", o(-100, 0, 100)), da("gan", o(100, 130, 50)), da("xa", o(9000, 0, 50)), da("wgs", o(0, 80, 100).map((p) => f(p)), WGS84)];
    const kq = soVoiDanhMuc(g, HE, dm, 1000);
    expect(kq.map((x) => x.id)).toEqual(["chong", "wgs", "cham", "gan"]);
    expect(kq[0]).toMatchObject({ kc: 0, chong: expect.closeTo(5000, 3) });
    expect(kq[1]!.chong).toBeCloseTo(2000, 1);
    expect(kq[2]).toMatchObject({ kc: 0, chong: 0 });
    expect(kq[3]!.kc).toBeCloseTo(30, 6);
    expect(doiChieuDanhMuc([v("r", o(0, 0, 100))], HE, HE, dm).chong.map((x) => x.id)).toEqual(["chong", "wgs"]);
  });
  it("hệ để đo: hệ phẳng giữ nguyên; kinh vĩ độ theo hệ làm việc, không có thì hệ của tỉnh", () => {
    const u: HeToaDo = { loai: "UTM", mui: 48, bac: true } as HeToaDo;
    expect([heDo(HE, u), heDo(WGS84, u), heDo(WGS84, null), heDo(WGS84, WGS84)]).toEqual([HE, u, HE_DO_TINH, HE_DO_TINH]);
  });
});

/** gói mỏ thử: hai xã, một mỏ nằm trên cả hai (ghi ở hai khối), một mỏ chỉ có điểm */
const lo = (stt: string, t: ToaDo[], tt: Record<string, string | number>): LoRung => ({ phan: [[t]], thuocTinh: { nguon_stt: stt, ...tt } }) as LoRung;
const chung = lo("V1", o(200, 0, 100), { hinh: "vung", MA: "5B.1", TEN: "Mỏ đá Bản Ó", LOAI_KS: "Đá", XA_TOADO: "Xã Trái; Xã Phải", DT_BIEU: 1.5, DT_TINH: 1 });
const goi = { loai: "du-lieu-rung-theo-xa", chuDe: "mo-khoang-san", tenChuDe: "Mỏ", he: HE, moTaHe: "thử", ngayTao: "2026-01-01T00:00:00Z", canCuPhanNhom: "", nguon: { tep: "x.shp" }, truong: ["MA", "TEN", "LOAI_KS"],
  xa: [{ ma: "1", ten: "Xã Trái", tep: "xa/1.bin", khung: [E0 - 5000, N0 - 5000, E0 + 300, N0 + 5000] }, { ma: "2", ten: "Xã Phải", tep: "xa/2.bin", khung: [E0 + 50, N0 - 5000, E0 + 5250, N0 + 5000] }],
  lop: [{ ma: "vung", ten: "Mỏ có ranh", truongMau: "LOAI_KS", bang: { "Đá": { nhan: "Đá", mau: "#111111" } }, loc: { truong: "hinh", giaTri: ["vung"] } }, { ma: "diem", ten: "Mỏ chỉ có điểm", truongMau: "LOAI_KS", bang: {}, loc: { truong: "hinh", giaTri: ["diem"] } }] } as unknown as ChiMucGoiRung;
const KHOI: Record<string, LoRung[]> = { 1: [chung], 2: [chung, lo("D1", [[E0 + 50, N0 + 400]], { hinh: "diem", MA: "5M.2", TEN: "Vàng Suối", LOAI_KS: "Vàng" })] };
const kho = { cacGoi: async () => [goi], xa: async (_: string, m: string) => KHOI[m]! };
const f84 = hamDoi(HE, WGS84), xa = [{ ten: "Xã Trái", vung: [[o(-5000, -5000, 5250, 10000).map((p) => f84(p))]] }, { ten: "Xã Phải", vung: [[o(250, -5000, 5000, 10000).map((p) => f84(p))]] }];

describe("phiếu vị trí, tìm mỏ", () => {
  it("khoảng cách đến mỏ, dự án; mỏ nằm trên hai xã chỉ kê một lần; đánh dấu theo khoảng cách người dùng nhập", async () => {
    const kq = await tinhPhieu({ ten: "P", doiTuong: [v("r", o(0, 0, 100))], heVao: HE, he: HE, banKinh: 1000 }, xa, [da("A", o(100, 0, 10))], kho);
    expect(kq.dienTich).toBeCloseTo(10000, 6);
    expect(kq.xa.map((x) => x.ten)).toEqual(["Xã Trái"]);
    const [vung, diem] = kq.nguon;
    expect(vung!.muc.map((m) => [m.ma, Math.round(m.kc * 1000) / 1000])).toEqual([["5B.1", 100]]);
    expect(diem!.muc.map((m) => [m.ma, Math.round(m.kc)])).toEqual([["5M.2", 300]]);
    const trong = await tinhPhieu({ ten: "P", doiTuong: [v("r", o(0, 300, 200))], heVao: HE, he: HE, banKinh: 100 }, xa, [], kho);
    expect(viTriSoVoi(trong.nguon[1]!.muc[0]!, true)).toBe("nằm trong ranh");
    expect(kq.duAn[0]).toMatchObject({ kc: 0, chong: 0 });
    expect(dongVuot(kq, { m: 150, canCu: "" })).toHaveLength(2);
    expect(dongVuot(kq, null)).toHaveLength(0);
    const s = chuCua(xuatPhieuWord(kq, { nguon: "thử", luc: new Date(), xet: { m: 150, canCu: "" } }, null));
    expect(s).toContain("chưa ghi căn cứ");
    expect(s).toContain("5B.1");
  });
  it("tìm mỏ: gộp mỏ ghi ở nhiều xã, phân biệt điểm và ranh", async () => {
    const { mo } = await danhSachMo(kho);
    expect(mo.map((m) => [m.ma, m.laDiem, m.dtBieu])).toEqual([["5B.1", false, 1.5], ["5M.2", true, null]]);
    const t = hamDoi(WGS84, HE)(mo[0]!.tam as ToaDo);
    expect([t[0] - E0, t[1] - N0].map((x) => Math.round(x))).toEqual([250, 50]);
  });
});

describe("đưa tài khoản sang máy khác", () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, x: string) => void m.set(k, x), removeItem: (k: string) => void m.delete(k) };
  });
  const b = { muoi: "x", bam: "y", vongLap: 1 } as TaiKhoan["matKhau"], tk = (ten: string): TaiKhoan => ({ ten, hoTen: "Người Thử", donVi: "", matKhau: b, khoiPhuc: b, chuCu: false, taoLuc: "" });
  it("máy trống: thành tài khoản đầu; máy đã có tên này: từ chối; thiếu mật khẩu băm: từ chối", () => {
    expect(khoaCua("k", nhanTaiKhoan(tk("canbo")))).toBe("k");
    expect(khoaCua("k", nhanTaiKhoan(tk("nguoihai")))).toBe("k:nguoihai");
    expect(() => nhanTaiKhoan(tk("canbo"))).toThrow(/đã có tài khoản/);
    expect(() => nhanTaiKhoan({ ...tk("ba"), matKhau: undefined as never })).toThrow(/không có thông tin/);
  });
});
