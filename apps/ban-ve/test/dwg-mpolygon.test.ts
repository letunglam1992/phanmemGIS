/**
 * MPOLYGON trong DWG: vành có cung, tọa độ tương đối, phần cuối phần tử. Chuỗi bit tự tạo (không lấy từ bản vẽ nào),
 * đọc bằng chính bộ đọc dòng bit của acad-ts.
 */
import { describe, expect, it } from "vitest";
import { ACadVersion, DwgMergedReader, DwgStreamReaderBase } from "@node-projects/acad-ts";
import { docMPolygon } from "../src/loi/nhap/dwg";

class GhiBit {
  bit = "";
  B(x: boolean) { this.bit += x ? "1" : "0"; }
  RC(x: number) { this.bit += x.toString(2).padStart(8, "0"); }
  BS(x: number) { if (x === 0) this.bit += "10"; else { this.bit += "01"; this.RC(x); } }
  BL(x: number) { if (x === 0) this.bit += "10"; else if (x < 256) { this.bit += "01"; this.RC(x); } else { this.bit += "00"; for (let i = 0; i < 4; i++) this.RC((x >>> (8 * i)) & 255); } }
  RD(x: number) { for (const b of new Uint8Array(new Float64Array([x]).buffer)) this.RC(b); }
  BD(x: number) { if (x === 0) this.bit += "10"; else if (x === 1) this.bit += "01"; else { this.bit += "00"; this.RD(x); } }
  chu(s: string, utf16: boolean) { this.BS(s.length); for (const c of s) { this.RC(c.charCodeAt(0)); if (utf16) this.RC(0); } }
}
interface Vanh { coKhac?: boolean; dinh: [number, number, number?][] }
interface ThamSo { vanh: Vanh[]; doi?: [number, number]; dac?: boolean; phienBan?: ACadVersion; du?: number }

/** Dựng phần tử rồi đọc. `du`: số bit thừa cuối phần ranh, để giả phần cuối ghi khác cấu trúc đã biết. */
function doc({ vanh, doi = [0, 0], dac = false, phienBan = ACadVersion.AC1021, du = 0 }: ThamSo): number[][][] {
  const w = new GhiBit(), tach = phienBan >= ACadVersion.AC1021, chu = tach ? new GhiBit() : w;
  w.BL(1);
  if (phienBan >= ACadVersion.AC1018) {
    w.BL(0); w.BL(0); w.BD(0); w.BD(0); w.BL(0); w.BD(0); w.BL(0);
    chu.chu("", tach);
  }
  w.BD(0); w.BD(0); w.BD(0); w.BD(1);
  chu.chu("KE", tach);
  w.B(dac);
  w.BL(vanh.length);
  for (const v of vanh) {
    const cung = v.dinh.some((d) => d[2] !== undefined);
    w.B(!!v.coKhac); w.B(cung); w.BL(v.dinh.length);
    for (const [x, y, b] of v.dinh) { w.RD(x); w.RD(y); if (cung) w.BD(b ?? 0); }
  }
  w.BS(1);
  if (!dac) {
    w.BD(0.5); w.BD(20); w.B(false); w.BS(2);
    for (const net of [[], [3, -2]]) { w.BD(0.5); w.BD(0); w.BD(0.25); w.BD(0); w.BD(7); w.BS(net.length); net.forEach((x) => w.BD(x)); }
  }
  w.BS(0);
  if (phienBan >= ACadVersion.AC1018) { w.BL(0xc3000007); w.RC(0); }
  w.RD(doi[0]); w.RD(doi[1]);
  w.BL(0);
  w.bit += "0".repeat(du);
  const cuoi = w.bit.length, tatCa = (tach ? w.bit + chu.bit : w.bit) + "0".repeat(128);
  const u8 = Uint8Array.from({ length: tatCa.length >> 3 }, (_, i) => parseInt(tatCa.slice(8 * i, 8 * i + 8), 2));
  const mo = (bit: number) => { const d = DwgStreamReaderBase.getStreamHandler(phienBan, u8 as never); d.setPositionInBits(bit); return d; };
  const chinh = mo(0), ma = mo(tach ? cuoi + chu.bit.length : cuoi), docChu = tach ? mo(cuoi) : chinh;
  const r = {
    _objectReader: chinh, _textReader: docChu, _handlesReader: ma, _mergedReaders: new DwgMergedReader(chinh, docChu, ma),
    r2004Plus: phienBan >= ACadVersion.AC1018, r2007Plus: tach,
    _readEntityMode() {}, _readCommonEntityData(t: unknown) { (this._readEntityMode as (t: unknown) => void)(t); },
  };
  const ra: Float64Array[][] = [];
  docMPolygon(r as never, ra);
  return ra[0]!.map((v) => Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i]!, v[2 * i + 1]!]));
}
const VUONG: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
const DOI: [number, number] = [500000.25, 2300000.5];

describe("MPOLYGON trong DWG", () => {
  for (const [ten, phienBan] of [["2000", ACadVersion.AC1015], ["2004", ACadVersion.AC1018], ["2007", ACadVersion.AC1021], ["2010", ACadVersion.AC1024], ["2018", ACadVersion.AC1032]] as const)
    for (const dac of [false, true])
      it(`DWG ${ten}, ${dac ? "tô đặc" : "tô kẻ"}: tọa độ thật giữ nguyên, tọa độ tương đối cộng vectơ dời cho mọi vành`, () => {
        const lo: [number, number][] = [[2, 2], [3, 2], [3, 3]];
        expect(doc({ vanh: [{ dinh: VUONG }, { dinh: lo }], dac, phienBan })).toEqual([VUONG, lo]);
        expect(doc({ vanh: [{ dinh: VUONG }, { dinh: lo }], dac, phienBan, doi: DOI })).toEqual([VUONG, lo].map((v) => v.map(([x, y]) => [x + DOI[0], y + DOI[1]])));
      });
  it("vành có cung: nửa đường tròn thành đoạn thẳng, vành không cung đi cùng không đổi", () => {
    const [a, b] = doc({ vanh: [{ dinh: [[0, 0, 0], [10, 0, 1], [10, 10, 0], [0, 10, 0]] }, { dinh: VUONG }], doi: DOI });
    expect(a!.length).toBeGreaterThan(10);
    const [cx, cy] = [DOI[0] + 10, DOI[1] + 5];
    const cung = a!.filter(([x]) => x! > cx + 1e-6);
    expect(Math.max(...cung.map(([x]) => x!))).toBeGreaterThan(cx + 4.9); // phồng ra ngoài hình vuông
    for (const [x, y] of cung) expect(Math.hypot(x! - cx, y! - cy)).toBeCloseTo(5, 6);
    expect(b).toEqual(VUONG.map(([x, y]) => [x + DOI[0], y + DOI[1]]));
  });
  it("không đoán: cờ thứ nhất khác 0, bulge vô lý hoặc phần cuối không dừng đúng chỗ thì từ chối", () => {
    expect(() => doc({ vanh: [{ dinh: VUONG, coKhac: true }] })).toThrow("MPOLYGON");
    expect(() => doc({ vanh: [{ dinh: [[0, 0, NaN], [10, 0, 0], [10, 10, 0]] }] })).toThrow("MPOLYGON");
    for (const phienBan of [ACadVersion.AC1018, ACadVersion.AC1021]) expect(() => doc({ vanh: [{ dinh: VUONG }], phienBan, du: 3 })).toThrow("MPOLYGON");
  });
});
