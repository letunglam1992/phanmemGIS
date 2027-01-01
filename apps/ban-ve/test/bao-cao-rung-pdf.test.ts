/** Báo cáo rừng PDF: cùng số với bản Excel, có trang bản đồ và chú giải; phiếu quét từng khu đất. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { unzipSync } from "fflate";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { docDauDatTu, docDauTab } from "../src/loi/rung/dat";
import { cauHinhMau, phanLoaiRung } from "../src/loi/rung/phan-tich";
import { DONG_TOI_DA, xuatBaoCaoRungPdf } from "../src/loi/rung/bao-cao-rung-pdf";
import { lapSoBaoCaoRung, type DoiChieuHinhHoc } from "../src/loi/rung/bao-cao-rung";
import { xuatPhieuQuet } from "../src/loi/xuat/phieu-quet";

const mau = join(__dirname, "../public/mau-rung"), ph = (t: string) => new Uint8Array(readFileSync(join(__dirname, "../tai-nguyen/phong", t)));
const PNG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
const chuPdf = async (u8: Uint8Array) => {
  const d = await getDocument({ data: u8.slice(), useSystemFonts: false }).promise, ra: string[] = [];
  for (let i = 1; i <= d.numPages; i++) ra.push((await (await d.getPage(i)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(" ").replace(/\s+/g, " "));
  return ra;
};

describe("báo cáo rừng PDF", () => {
  it("trang bản đồ kèm chú giải, các bảng cùng số với sổ Excel, danh sách dài báo rõ phần không in", async () => {
    const dau = await docDauDatTu(new Uint8Array(readFileSync(join(mau, "rung_mau.DAT"))), docDauTab(readFileSync(join(mau, "rung_mau.TAB"), "latin1")));
    const ch = cauHinhMau(dau.truong.map((t) => t.ten))!, kq = await phanLoaiRung(new Uint8Array(readFileSync(join(mau, "rung_mau.DAT"))), dau, "windows-1252", ch);
    const tt = { tenTep: "rung_mau.TAB", ngay: "01/01/2027", heKhaiTrongTep: "VN-2000", heXacNhan: "VN-2000, KTT 104°, múi 3°", soTruong: dau.truong.length, kieuHinhHoc: "vùng", tenTruong: { nguonGoc: null } };
    const hh: DoiChieuHinhHoc = { nguongLechPhanTram: 5, nguongNhoM2: 100, soDoiTuong: 34, loi: [], nho: [], lech: Array.from({ length: 420 }, (_, i) => ({ stt: i + 1, thuocTinhHa: 1, hinhHocHa: 1.2 })), theoNhom: {}, kieuHinhHoc: {} };
    const u8 = await xuatBaoCaoRungPdf(kq, ch, tt, hh, [{ tieuDe: "BẢN ĐỒ QUY HOẠCH 03 LOẠI RỪNG", png: PNG, tyLeCao: 0.6, chuGiai: [{ ten: "Rừng đặc dụng", mau: "#1b5e20" }] }], { thuong: ph("LiberationSerif-Regular.ttf"), dam: ph("LiberationSerif-Bold.ttf") });
    if (process.env.GHI_PDF) writeFileSync(process.env.GHI_PDF, u8);
    const t = await chuPdf(u8), ca = t.join(" ");
    expect(t[0]).toContain("BẢN ĐỒ QUY HOẠCH 03 LOẠI RỪNG");
    expect(t[0]).toContain("Rừng đặc dụng");
    const so = lapSoBaoCaoRung(kq, ch, tt, hh), f = (v: number) => v.toLocaleString("vi-VN", Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    for (const ten of ["03 loại rừng", "Hiện trạng", "Theo huyện"]) {
      const ws = so.getWorksheet(ten)!;
      expect(ca).toContain(String(ws.getCell("A1").value));
      ws.eachRow((r, i) => { if (i > 4) r.eachCell((c) => { if (typeof c.value === "number") expect(ca).toContain(f(c.value)); }); });
    }
    expect(ca).toContain(`In ${DONG_TOI_DA} trong 420 dòng`);
  });
});

describe("phiếu quét từng khu đất", () => {
  const muc = { khoa: "PH", nhan: "Phòng hộ", mau: "#00aa00", dienTich: 2500, dai: 0, soDiem: 0, ten: [] };
  const lop = (ten: string, m: object[]) => ({ chuDe: ten, goi: ten, ten, ma: "a", ngayTao: "2026-05-04", muc: m, khong: null, xa: [] });
  const chu = (u8: Uint8Array) => new TextDecoder().decode(unzipSync(u8)["word/document.xml"]!).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const tt = { nguon: "lớp thử", he: { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 } as const, luc: new Date(2027, 0, 1) };
  it("nêu bản đồ chạm, số đo, tỷ lệ; kê bản đồ không chạm", () => {
    const s = chu(xuatPhieuQuet({ id: "1", ten: "Khu A", dienTich: 10000, lop: [lop("Rừng", [muc]), lop("Mỏ", [])] } as never, tt, null));
    expect(s).toContain("Khu A");
    expect(s).toContain("2.500,0 m²");
    expect(s).toContain("25,00%");
    expect(s).toContain("1 trong 2 bản đồ đã nạp");
    expect(s).toContain("Bản đồ không chạm ranh: Mỏ.");
  });
  it("không chạm bản đồ nào thì nói rõ", () => {
    expect(chu(xuatPhieuQuet({ id: "1", ten: "Khu B", dienTich: 100, lop: [lop("Mỏ", [])] } as never, tt, null))).toContain("Không chạm bản đồ nào trong 1 bản đồ đã nạp");
  });
});
