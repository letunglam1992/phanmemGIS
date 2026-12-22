/** Đợt "hoàn thiện phần đang có": phần tử CAD trước đây bị bỏ qua, thêm/xóa đỉnh trong bảng tọa độ. */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { giaiSat, vanhAcis } from "@gpmb/gis";
import { nhapCad } from "../src/loi/nhap/cad";
import { nhapTep } from "../src/loi/nhap/tep";
import { doiDinh, themDinhSau, xoaDinh } from "../src/loi/sua-dinh";
import { dienTichDoiTuong, type DoiTuong, type ToaDo } from "../src/loi/kieu";

const doc = (t: string) => new Uint8Array(readFileSync(new URL(t, import.meta.url)));

describe("DXF do ezdxf ghi", () => {
  const kq = nhapCad(doc("./mau/phan-tu-1-1.dxf"), "x.dxf");
  const lop = (t: string) => kq.doiTuong.filter((d) => d.thuocTinh.lop === t);
  it("MPOLYGON: vùng có lỗ, vùng có cung", () => {
    const [a, b] = lop("DAT");
    expect(dienTichDoiTuong(a!)).toBe(96);
    expect(a!.lo).toHaveLength(1);
    expect(Math.abs(dienTichDoiTuong(b!) - Math.PI * 25)).toBeLessThan(0.1);
  });
  it("SOLID đổi góc chéo về vòng, tam giác; 3DFACE đứng thì không thành vùng", () => {
    expect(lop("TO (tô đặc)").map(dienTichDoiTuong)).toEqual([50, 6]);
    expect(lop("MAT (mặt 3D)").map(dienTichDoiTuong)).toEqual([50]);
    expect(kq.canhBao.join()).toContain("3DFACE không có diện tích trên mặt bằng (1)");
  });
  it("LEADER, MULTILEADER, MLINE", () => {
    expect(lop("GHI (đường dẫn)")[0]!.toaDo).toEqual([[0, 50], [5, 55], [9, 55]]);
    const m = lop("0 (đường dẫn)");
    expect(m.find((d) => d.loai === "duong")!.toaDo).toEqual([[40, 60], [40, 63], [48, 63]]);
    expect(m.find((d) => d.loai === "chu")!.nhan).toBe("Mốc 12");
    expect(lop("TUONG").map((d) => d.toaDo.length)).toEqual([3, 3]);
  });
});

it("trang in (Layout) không lẫn vào bản đồ; bản vẽ chỉ có trang in thì vẫn đọc", () => {
  const duong = (x: number, giay: boolean) => ["0", "LINE", "8", "A", ...(giay ? ["67", "     1"] : []), "10", String(x), "20", "0", "11", String(x + 1), "21", "1"];
  const chen = ["0", "INSERT", "8", "A", "67", "1", "66", "1", "2", "KHUNG", "10", "0", "20", "0", "0", "ATTRIB", "8", "A", "10", "1", "20", "1", "40", "2", "1", "Khung tên", "0", "SEQEND"];
  const doc = (...e: string[][]) => nhapCad(new TextEncoder().encode(["0", "SECTION", "2", "ENTITIES", ...e.flat(), "0", "ENDSEC", "0", "EOF", ""].join("\n")), "x");
  const kq = doc(duong(5, true), chen, duong(500000, false));
  expect(kq.doiTuong.map((d) => d.toaDo[0])).toEqual([[500000, 0]]);
  expect(kq.canhBao.join()).toContain("2 phần tử ở trang in");
  expect(doc(duong(5, true)).doiTuong).toHaveLength(1);
  const xa = ["0", "LINE", "8", "A", "67", "1", "10", "500100", "20", "2300000", "11", "500200", "21", "2300000"]; // vẽ ở trang in nhưng theo tọa độ bản đồ
  expect(doc(xa, duong(5, true), duong(500000, false)).doiTuong).toHaveLength(2);
});

/** Mô hình ACIS: vuông 10×10 có lỗ tròn bán kính 2 (một cạnh khép kín), đáy vuông thay bằng nửa đường tròn lồi xuống. */
const P = ["0 0", "10 0", "10 10", "0 10", "7 5"];
function moHinh(moi: boolean): string[] {
  const d = moi ? "$-1 -1 $-1" : "$-1", g = ["body " + d + " $1 $-1 $26", "lump " + d + " $-1 $2 $0", "shell " + d + " $-1 $-1 $3 $-1 $1", "face " + d + " $-1 $4 $2 $-1 $6 forward single",
    "loop " + d + " $5 $7 $3", "loop " + d + " $-1 $11 $3", "plane-surface " + d + " 5 5 0 0 0 1 1 0 0 forward_v I I I I"];
  for (let k = 0; k < 4; k++) g.push(`coedge ${d} $${7 + ((k + 1) % 4)} $${7 + ((k + 3) % 4)} $-1 $${12 + k} forward $4 $-1`);
  g.push(`coedge ${d} $11 $11 $-1 $16 reversed $5 $-1`);
  for (let k = 0; k < 4; k++) g.push(`edge ${d} $${17 + k} ${moi ? "0 " : ""}$${17 + ((k + 1) % 4)} ${moi ? "1 " : ""}$${7 + k} $${k === 0 ? 22 : 23} forward${moi ? " @7 unknown" : ""}`);
  g.push(`edge ${d} $21 ${moi ? "0 " : ""}$21 ${moi ? "6.283 " : ""}$11 $24 forward${moi ? " @7 unknown" : ""}`);
  for (let k = 0; k < 5; k++) g.push(`vertex ${d} $12 $${27 + k}`);
  g.push(`ellipse-curve ${d} 5 0 0 0 0 1 -5 0 0 1 I I`, `straight-curve ${d} 10 0 0 0 1 0 I I`, `ellipse-curve ${d} 5 5 0 0 0 1 2 0 0 1 I I`, `straight-curve ${d} 0 0 0 0 1 0 I I`,
    `transform ${d} 1 0 0 0 1 0 0 0 1 500000 2300000 0 1 no_rotate no_reflect no_shear`);
  for (const p of P) g.push(`point ${d} ${p} 0`);
  return g;
}
const DT = 100 + (Math.PI * 25) / 2 - Math.PI * 4;
const dtVanh = (v: { x: number; y: number }[]) => Math.abs(v.reduce((s, a, i) => { const b = v[(i + 1) % v.length]!, o = v[0]!; return s + (a.x - o.x) * (b.y - o.y) - (b.x - o.x) * (a.y - o.y); }, 0)) / 2;

describe("REGION (mô hình ACIS)", () => {
  const sat = (moi: boolean) => `${moi ? "21800" : "400"} 32 1 0\n16 Autodesk AutoCAD 19 ASM 9 NT 0\n1 1e-06 1e-10\n${moHinh(moi).map((r) => r + " #").join("\n")}\nEnd-of-ACIS-data`;
  it.each([[false], [true]])("dạng chữ, đời mới = %s: cung đúng chiều, lỗ, phép đặt", (moi) => {
    const v = vanhAcis(sat(moi))!;
    expect(v).toHaveLength(2);
    expect(Math.abs(dtVanh(v[0]!) - dtVanh(v[1]!) - DT)).toBeLessThan(0.05);
    expect(v[0]).toContainEqual({ x: 500010, y: 2300010 });
    expect(Math.min(...v[0]!.map((p) => p.y))).toBeCloseTo(2299995, 6);
  });
  it("dạng nhị phân 4 và 8 byte cho cùng kết quả", () => {
    for (const co of [4, 8]) {
      const b: number[] = [...new TextEncoder().encode(co === 8 ? "ASM BinaryFile8" : "ACIS BinaryFile")];
      const i32 = (n: number, c = co) => { const x = new DataView(new ArrayBuffer(8)); x.setBigInt64(0, BigInt(n), true); b.push(...new Uint8Array(x.buffer).subarray(0, c)); };
      const f = (n: number) => { const x = new DataView(new ArrayBuffer(8)); x.setFloat64(0, n, true); b.push(...new Uint8Array(x.buffer)); };
      const s = (t: number, x: string) => b.push(t, x.length, ...new TextEncoder().encode(x));
      [21800, 32, 1, 0].forEach((n) => i32(n));
      s(7, "Autodesk"); s(7, "ASM"); s(7, "NT"); [1, 1e-6, 1e-10].forEach((n) => (b.push(6), f(n)));
      for (const r of moHinh(true)) {
        const [ten, ...o] = r.split(" "), t = ten!.split("-");
        t.forEach((x, k) => s(k === t.length - 1 ? 0x0d : 0x0e, x));
        for (const x of o) {
          if (x[0] === "$") b.push(0x0c), i32(Number(x.slice(1)));
          else if (x === "forward" || x === "reversed") b.push(x === "forward" ? 0x0b : 0x0a);
          else if (/^[-\d]/.test(x)) b.push(6), f(Number(x));
          else s(7, x);
        }
        b.push(0x11);
      }
      s(0x0e, "End"); s(0x0e, "of"); s(0x0e, "ASM"); s(0x0d, "data");
      const v = vanhAcis(new Uint8Array(b))!;
      expect(Math.abs(dtVanh(v[0]!) - dtVanh(v[1]!) - DT)).toBeLessThan(0.05);
    }
  });
  it("vành hở, đường cong tự do: từ chối, không đoán", () => {
    expect(vanhAcis(sat(false).replace("point $-1 10 10 0", "point $-1 10 11 0"))).not.toBeNull(); // chỉ là hình khác, vẫn khép
    expect(vanhAcis(sat(false).replace("ellipse-curve $-1 5 0 0", "intcurve-curve $-1 5 0 0"))).toBeNull();
    expect(vanhAcis("rác")).toBeNull();
  });
  it("trong DXF: ký tự xáo, dòng cắt giữa chừng ở dấu cách", () => {
    const xao = (s: string) => [...s].map((c) => (c === " " || c === "\n" ? c : c === "A" ? "^ " : String.fromCharCode(159 - c.charCodeAt(0)))).join("");
    expect(giaiSat(xao("ACIS 7 A#"))).toBe("ACIS 7 A#");
    const nhom = xao(sat(false)).split("\n").flatMap((d) => { const k = d.indexOf(" ", 8) + 1 || d.length; return ["  1", d.slice(0, k), ...(k < d.length ? ["  3", d.slice(k)] : [])]; });
    const dxf = ["0", "SECTION", "2", "ENTITIES", "0", "REGION", "5", "2A", "8", "THUA", "70", "1", ...nhom, "0", "REGION", "5", "2B", "8", "THUA", "0", "ENDSEC", "0", "EOF", ""].join("\n");
    const kq = nhapCad(new TextEncoder().encode(dxf), "x");
    expect(kq.doiTuong).toHaveLength(1);
    expect(Math.abs(dienTichDoiTuong(kq.doiTuong[0]!) - DT)).toBeLessThan(0.05);
    expect(kq.canhBao.join()).toContain("REGION không dựng được ranh (1)");
  });
});

// Bản vẽ thật do AutoCAD ghi: không đưa vào kho. BVTD_LIBREDWG = thư mục test-data của LibreDWG; BVTD_DWG_MPOLYGON = một tệp DWG có MPOLYGON.
const L = process.env.BVTD_LIBREDWG, M = process.env.BVTD_DWG_MPOLYGON;
describe("DWG thật", () => {
  it.skipIf(!L || !existsSync(L!))("REGION giống nhau ở DWG 2000 (chữ), 2004–2010 và 2013–2018 (nhị phân)", async () => {
    for (const n of [2000, 2004, 2007, 2010, 2013, 2018]) {
      const r = await nhapTep("a.dwg", new Uint8Array(readFileSync(`${L}/example_${n}.dwg`)));
      if (r.dang !== "cad") throw new Error();
      expect(r.kq.canhBao.join()).not.toContain("REGION");
      const cn = r.kq.doiTuong.filter((d) => d.loai === "vung" && Math.abs(dienTichDoiTuong(d) - (6836.331483613787 - 3632.0418544487548) * (3983.3399790566618 + 45.807790342936642)) < 0.01);
      expect(cn).toHaveLength(1);
    }
  }, 60_000);
  it.skipIf(!M || !existsSync(M!))("MPOLYGON: đọc hết, không còn báo thiếu", async () => {
    const r = await nhapTep("a.dwg", new Uint8Array(readFileSync(M!)));
    if (r.dang !== "cad") throw new Error();
    expect(r.kq.canhBao.join()).not.toContain("MPOLYGON");
    expect(r.kq.doiTuong.filter((d) => d.loai === "vung").length).toBeGreaterThan(16_000);
  }, 90_000);
});

describe("thêm, xóa đỉnh từ bảng tọa độ", () => {
  const v = (id: string, toaDo: ToaDo[], loai: DoiTuong["loai"] = "vung"): DoiTuong => ({ id, loai, toaDo, thuocTinh: {} });
  const ds = [v("a", [[0, 0], [10, 0], [10, 10], [0, 10]]), v("b", [[10, 0], [20, 0], [20, 10], [10, 10]]), v("d", [[0, 30], [5, 30]], "duong"), v("m", [[10, 10]], "diem")];
  const chung = { saiSo: 0.001, chi: null };
  it("giữa cạnh chung: hai thửa cùng nhận đỉnh, tổng diện tích không đổi", () => {
    const r = themDinhSau(ds, "a", 0, 1, [11, 5], chung);
    expect(r.doi).toEqual(["a", "b"]);
    expect(r.doiTuong[0]!.toaDo).toEqual([[0, 0], [10, 0], [11, 5], [10, 10], [0, 10]]);
    expect(dienTichDoiTuong(r.doiTuong[0]!) + dienTichDoiTuong(r.doiTuong[1]!)).toBe(200);
    expect(themDinhSau(ds, "a", 0, 1, [11, 5], { ...chung, chi: "a" }).doi).toEqual(["a"]);
  });
  it("sau đỉnh cuối: vùng chèn vào cạnh khép, đường nối dài; trùng đỉnh kề thì từ chối", () => {
    expect(themDinhSau(ds, "a", 0, 3, [-1, 5], chung).doiTuong[0]!.toaDo.at(-1)).toEqual([-1, 5]);
    expect(themDinhSau(ds, "d", 0, 1, [9, 30], chung).doiTuong[2]!.toaDo).toEqual([[0, 30], [5, 30], [9, 30]]);
    expect(themDinhSau(ds, "a", 0, 1, [10, 10], chung).loi).toBeTruthy();
    expect(themDinhSau(ds, "m", 0, 0, [1, 1], chung).loi).toBeTruthy();
  });
  it("điểm mốc trùng đỉnh không cản dời, xóa đỉnh; dời riêng điểm vẫn được", () => {
    expect(doiDinh(ds, [10, 10], [10, 11], chung).doi).toEqual(["a", "b", "m"]);
    expect(xoaDinh(ds, [10, 10], chung).doi).toEqual(["a", "b"]);
    expect(doiDinh(ds, [10, 10], [12, 12], { ...chung, chi: "m" }).doiTuong[3]!.toaDo).toEqual([[12, 12]]);
    expect(xoaDinh(ds, [10, 10], { ...chung, chi: "m" }).loi).toContain("đối tượng điểm");
  });
});
