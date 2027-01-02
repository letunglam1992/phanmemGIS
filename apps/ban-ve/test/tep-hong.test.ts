import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { nhapTep } from "../src/loi/nhap/tep";
import { thongDiepLoi } from "../src/loi/thong-diep-loi";
import { ghiDwg } from "../src/loi/xuat/dwg";
import { ghiDxf } from "../src/loi/xuat/dxf";
import type { LopXuat } from "../src/loi/xuat/chung";
import type { ToaDo } from "../src/loi/kieu";

const lop: LopXuat[] = [{
  ten: "Thửa", mau: "#0000ff",
  doiTuong: Array.from({ length: 60 }, (_, i) => ({ id: `t${i}`, loai: "vung" as const, toaDo: [[500000 + i * 20, 2360000], [500010 + i * 20, 2360000], [500010 + i * 20, 2360010]] as ToaDo[], thuocTinh: {} })),
}];
const ma = (ham: () => unknown) => ham() as Uint8Array;
const TIENG_VIET = /[ăâđêôơưạảấầẩậắằẵặẹẻếềểệỉịọỏốồổộớờởợụủứừửựỳỵ]/i;
const CANH = /HỎNG|CẮT CỤT|CHƯA ĐỌC/;

async function mo(ten: string, u: Uint8Array) {
  const t = Date.now();
  try {
    const q = (await nhapTep(ten, u)) as unknown as { kq: { doiTuong: unknown[]; canhBao: string[] } };
    return { so: q.kq.doiTuong.length, canh: q.kq.canhBao.some((c) => CANH.test(c)), ms: Date.now() - t };
  } catch (e) {
    return { loi: thongDiepLoi(e), ms: Date.now() - t };
  }
}

describe("tệp hỏng", () => {
  it("DWG có đoạn bị xóa trắng: không chạy mãi, mở thiếu thì phải báo", async () => {
    const goc = ma(() => ghiDwg(lop, { soThapPhan: 3 })), du = (await mo("a.dwg", goc.slice())).so!;
    expect(du).toBeGreaterThanOrEqual(60);
    for (let a = 100; a + 300 < goc.length; a += Math.ceil(goc.length / 40)) {
      const u = goc.slice();
      u.fill(0, a, a + 300);
      const k = await mo("a.dwg", u);
      expect(k.ms, `vị trí ${a}`).toBeLessThan(15_000);
      if (k.loi !== undefined) expect(k.loi).toMatch(TIENG_VIET);
      else if (k.so! < du) expect(k.canh, `vị trí ${a}: ${k.so}/${du}`).toBe(true);
    }
  }, 60_000);
  it("DXF có byte rỗng giữa phần chữ thì báo", async () => {
    const goc = strToU8(ghiDxf(lop, { soThapPhan: 3 } as never) as string), u = goc.slice(), i = new TextDecoder("latin1").decode(goc).indexOf("2360010");
    u[i + 7 + 1] = 0;
    const a = await mo("a.dxf", goc), b = await mo("a.dxf", u);
    expect(a.canh).toBe(false);
    expect(b.loi !== undefined || b.canh).toBe(true);
  });
  it("KMZ, Excel hỏng: lời báo tiếng Việt, không để câu tiếng Anh trơ trọi", async () => {
    const z = zipSync({ "doc.kml": strToU8("<kml>" + Array.from({ length: 900 }, (_, i) => `<x${i * 7919}/>`).join("") + "</kml>") });
    for (const ten of ["a.kmz", "a.xlsx"])
      for (let a = 60; a < z.length - 200; a += 400) {
        const u = z.slice();
        for (let j = 0; j < 30; j++) u[a + j] = 255 - j;
        const k = await mo(ten, u);
        if (k.loi !== undefined) expect(k.loi).toMatch(TIENG_VIET);
      }
  });
});
