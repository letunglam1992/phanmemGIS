import { describe, expect, it } from "vitest";
import { bangMauAci, docDgn, docDxf, vaxDouble } from "@gpmb/gis";
import { ghiDgn, vaxTuIeee } from "../src/loi/xuat/dgn";
import { choNhan } from "../src/loi/xuat/cho-nhan";
import { ghiDxf } from "../src/loi/xuat/dxf";
import type { LopXuat } from "../src/loi/xuat/chung";
import { ghiDwg } from "../src/loi/xuat/dwg";
import { DwgReader } from "@node-projects/acad-ts";
import { chuCuaPhanTu } from "../src/loi/nhap/cad";
import type { ToaDo } from "../src/loi/kieu";

// Bộ dữ liệu mẫu có tọa độ đã biết (VN-2000, KTT 104°, Sơn La) — số liệu tự lập, không phải hồ sơ thật.
const vung: ToaDo[] = [
  [432100.125, 2356200.5],
  [432180.25, 2356210.75],
  [432170.5, 2356290.125],
  [432095.875, 2356280.0],
];
const nhieuDinh: ToaDo[] = Array.from({ length: 250 }, (_, i) => [433000 + i * 1.5, 2357000 + Math.sin(i / 10) * 20] as ToaDo);

const lop: LopXuat[] = [
  {
    ten: "Mốc ranh",
    mau: "#ff0000",
    doiTuong: [
      { id: "1", loai: "diem", toaDo: [vung[0]!], nhan: "M1", thuocTinh: {} },
      { id: "2", loai: "diem", toaDo: [vung[1]!], nhan: "Mốc 2", thuocTinh: {} },
    ],
  },
  {
    ten: "Ranh thửa",
    mau: "#0000ff",
    doiTuong: [
      { id: "3", loai: "vung", toaDo: vung, nhan: "Thửa 15", thuocTinh: {} },
      { id: "4", loai: "duong", toaDo: nhieuDinh, thuocTinh: {} },
      { id: "5", loai: "vung", toaDo: nhieuDinh.map(([x, y]) => [x, y + 100] as ToaDo).concat([[433400, 2357300]]), thuocTinh: {} },
    ],
  },
];

describe("số thực VAX D (TCB DGN)", () => {
  it("vaxTuIeee là nghịch đảo của vaxDouble", () => {
    for (const v of [0, 1, -1, 0.5, 2356200.5, -4321000000, 123456789.125, 1e-3]) {
      const b = vaxTuIeee(v);
      expect(vaxDouble(new DataView(b.buffer), 0)).toBeCloseTo(v, 9);
    }
  });
});

describe("ghi DGN V7", () => {
  const u8 = ghiDgn(lop, { hienNhan: true, chieuCaoChu: 2.5 });
  const ban = docDgn(u8);

  it("đọc lại được, đơn vị m, 2D", () => {
    expect(ban.tcb.soChieu).toBe(2);
    expect(ban.tcb.donViChinh.trim()).toBe("m");
    expect(ban.canhBao).toEqual([]);
  });

  it("tọa độ đúng tới 0,1 mm (độ phân giải UOR)", () => {
    const shape = ban.phanTu.find((p) => p.loai === "VUNG" && !p.laThanhPhan)!;
    expect(shape).toBeTruthy();
    if (shape.loai !== "VUNG") throw new Error();
    expect(shape.diem).toHaveLength(5); // khép kín: lặp điểm đầu
    shape.diem.slice(0, 4).forEach((d, i) => {
      expect(Math.abs(d.x - vung[i]![0])).toBeLessThan(1e-4);
      expect(Math.abs(d.y - vung[i]![1])).toBeLessThan(1e-4);
    });
    expect(shape.lop).toBe(2);
  });

  it("đường > 101 đỉnh ghi thành chuỗi phức, đủ đỉnh", () => {
    const phuc = ban.phanTu.filter((p) => p.loai === "CHUOI_PHUC");
    expect(phuc).toHaveLength(1);
    const p = phuc[0]!;
    if (p.loai !== "CHUOI_PHUC") throw new Error();
    expect(p.soThanhPhan).toBe(3);
    // bộ đọc gộp các thành phần: có thể lặp điểm nối — so điểm đầu/cuối và tập điểm
    expect(p.diem[0]!.x).toBeCloseTo(nhieuDinh[0]![0], 4);
    expect(p.diem[p.diem.length - 1]!.x).toBeCloseTo(nhieuDinh[249]![0], 4);
    const vungPhuc = ban.phanTu.filter((x) => x.loai === "VUNG_PHUC");
    expect(vungPhuc).toHaveLength(1);
  });

  it("chữ ASCII và chữ Unicode tiếng Việt", () => {
    const chu = ban.phanTu.filter((p) => p.loai === "CHU").map(chuCuaPhanTu);
    expect(chu).toContain("M1");
    expect(chu).toContain("Mốc 2");
    expect(chu).toContain("Thửa 15");
    const m1 = ban.phanTu.find((p) => p.loai === "CHU" && chuCuaPhanTu(p) === "M1")!;
    if (m1.loai !== "CHU") throw new Error();
    expect(m1.chieuCao).toBeCloseTo(2.5, 3);
  });

  it("điểm → đoạn thẳng độ dài 0 tại đúng vị trí", () => {
    const d = ban.phanTu.find((p) => p.loai === "DUONG")!;
    if (d.loai !== "DUONG") throw new Error();
    expect(d.diem[0]!.x).toBeCloseTo(vung[0]![0], 4);
    expect(d.diem[0]!.y).toBeCloseTo(vung[0]![1], 4);
    expect(d.diem[1]).toEqual(d.diem[0]);
  });
});

describe("ghi DXF R12", () => {
  const vb = ghiDxf(lop, { soThapPhan: 4 });
  const ban = docDxf(new TextEncoder().encode(vb));
  it("đọc lại: lớp, vùng khép kín, tọa độ, chữ Unicode", () => {
    expect(Object.values(ban.tenLop ?? {})).toEqual(expect.arrayContaining(["MOC_RANH", "RANH_THUA"]));
    const v = ban.phanTu.find((p) => p.loai === "VUNG");
    expect(v).toBeTruthy();
    if (v?.loai !== "VUNG") throw new Error();
    expect(v.diem[0]!.x).toBeCloseTo(vung[0]![0], 4);
    const chu = ban.phanTu.filter((p) => p.loai === "CHU").map(chuCuaPhanTu);
    expect(chu).toContain("Mốc 2");
  });
  it("tiêu đề AC1009", () => {
    expect(vb).toContain("AC1009");
  });
});

describe("nhập lại DGN", () => {
  it("điểm (đường độ dài 0) đọc lại thành đối tượng điểm", async () => {
    const { nhapCad } = await import("../src/loi/nhap/cad");
    const u8 = ghiDgn([{ ten: "Moc", mau: "#ffffff", doiTuong: [{ id: "1", loai: "diem", toaDo: [[432000.123, 2356000.456]], thuocTinh: {} }] }], { hienNhan: false, coKyHieu: 0 });
    const r = nhapCad(u8, "moc.dgn");
    const d = r.doiTuong.find((x) => x.loai === "diem");
    expect(d).toBeDefined();
    expect(d!.toaDo[0]![0]).toBeCloseTo(432000.123, 4);
    expect(r.doiTuong.some((x) => x.loai === "duong")).toBe(false);
  });
});

describe("nhãn vùng từ chữ", () => {
  it("vùng chứa đúng một chữ cùng lớp nhận nhãn; vùng chứa hai chữ không gán", async () => {
    const { ganNhanTuChu } = await import("../src/loi/nhap/cad");
    const v = (id: string, x: number): import("../src/loi/kieu").DoiTuong => ({ id, loai: "vung", toaDo: [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]], thuocTinh: { lop: "1" } });
    const c = (id: string, x: number, nhan: string, lop = "1"): import("../src/loi/kieu").DoiTuong => ({ id, loai: "chu", toaDo: [[x, 5]], nhan, thuocTinh: { lop } });
    const ds = [v("a", 0), v("b", 20), v("c", 40), c("t1", 5, "12"), c("t2", 22, "13"), c("t3", 28, "14"), c("t4", 45, "15", "2")];
    expect(ganNhanTuChu(ds)).toBe(1);
    expect(ds[0]!.nhan).toBe("12");
    expect(ds[1]!.nhan).toBeUndefined();
    expect(ds[2]!.nhan).toBeUndefined();
  });
});

describe("DWG ghi trực tiếp (acad-ts)", () => {
  it.each(["2018", "2007", "2004", "2000"] as const)("AutoCAD %s: đọc lại đủ lớp, màu, nét, tọa độ nguyên giá trị, chữ tiếng Việt", (ban) => {
    const lopNet: LopXuat[] = [{ ...lop[0]! }, { ...lop[1]!, kieuNet: "dut" }];
    const b = ghiDwg(lopNet, { soThapPhan: 3 }, ban);
    expect(new TextDecoder().decode(b.subarray(0, 6))).toBe({ "2018": "AC1032", "2007": "AC1021", "2004": "AC1018", "2000": "AC1015" }[ban]);
    const doc = DwgReader.readFromStream(b.slice().buffer);
    const lp = Object.fromEntries([...doc.layers!].map((l) => [l.name, l]));
    expect(lp["MOC_RANH"]!.color.index).toBe(1);
    expect(lp["RANH_THUA"]!.lineType!.name).toBe("DASHED");
    const ds = [...doc.entities!];
    const poly = ds.filter((e) => e.objectName === "LWPOLYLINE") as unknown as { vertices: { location: { x: number; y: number } }[]; isClosed: boolean }[];
    expect(poly).toHaveLength(3);
    expect(poly[0]!.isClosed).toBe(true);
    expect(poly[0]!.vertices.map((v) => [v.location.x, v.location.y])).toEqual(vung.map(([x, y]) => [x, y]));
    expect(poly[1]!.isClosed).toBe(false);
    expect(poly[1]!.vertices).toHaveLength(250);
    expect(poly[1]!.vertices[7]!.location.y).toBe(nhieuDinh[7]![1]);
    expect(ds.filter((e) => e.objectName === "POINT")).toHaveLength(2);
    const chu = ds.filter((e) => e.objectName === "TEXT").map((e) => (e as unknown as { value: string }).value);
    expect(chu).toContain(ban >= "2007" ? "Mốc 2" : "M\\U+1ED1c 2");
  });
});

describe("Khung nhìn khi mở trong AutoCAD (không mở ra trống)", () => {
  // Lỗi đã gặp: tệp đủ đối tượng nhưng khung nhìn *Active ở (0,0) cao 10 m, $EXTMIN/$EXTMAX = 0 → AutoCAD hiện trống
  it.each(["2018", "2000"] as const)("DWG %s: phạm vi và *Active bao trọn dữ liệu VN-2000", (ban) => {
    const doc = DwgReader.readFromStream(ghiDwg(lop, {}, ban).slice().buffer);
    const h = doc.header!;
    expect(h.modelSpaceExtMin.x).toBeLessThanOrEqual(432095.875);
    expect(h.modelSpaceExtMax.y).toBeGreaterThanOrEqual(2357300);
    expect(h.modelSpaceExtMin.x).toBeGreaterThan(432000);
    const vp = [...doc.vPorts!].find((v) => v.name.toLowerCase() === "*active")!;
    expect(vp.center.x).toBeGreaterThan(432095);
    expect(vp.center.x).toBeLessThan(433400);
    expect(vp.center.y).toBeGreaterThan(2356200);
    expect(vp.center.y).toBeLessThan(2357300);
    expect(vp.viewHeight).toBeGreaterThan(1100); // 2357300 − 2356200
    expect(h.showModelSpace).toBe(true); // TILEMODE = 1: mở vào Model, không phải Layout1 trống
  });
  it("DXF: có VPORT *ACTIVE tâm giữa dữ liệu", () => {
    const t = ghiDxf(lop);
    const m = /VPORT\r?\n\s*2\r?\n\*ACTIVE[\s\S]*?\n\s*12\r?\n([-\d.]+)\r?\n\s*22\r?\n([-\d.]+)/.exec(t);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeGreaterThan(432095);
    expect(Number(m![2])).toBeGreaterThan(2356200);
    expect(docDxf(new TextEncoder().encode(t)).phanTu.length).toBeGreaterThan(0); // bảng VPORT không làm hỏng việc đọc
  });
});

describe("Mở DWG trực tiếp (không cần ODA)", () => {
  it.each(["2018", "2004", "2000"] as const)("DWG %s do phần mềm ghi → nhapTep đọc lại đúng tọa độ, vùng, chữ", async (ban) => {
    const { nhapTep } = await import("../src/loi/nhap/tep");
    const kq = await nhapTep("thu.dwg", ghiDwg(lop, { soThapPhan: 3 }, ban));
    expect(kq.dang).toBe("cad");
    if (kq.dang !== "cad") return;
    expect(kq.nguon).toBe("dwg");
    expect(kq.kq.canhBao[0]).toMatch(/Đọc trực tiếp DWG/);
    const ds = kq.kq.doiTuong;
    const v = ds.find((d) => d.loai === "vung" && (d.toaDo as ToaDo[]).length <= vung.length + 1);
    expect(v).toBeTruthy();
    expect((v!.toaDo as ToaDo[]).slice(0, vung.length).map(([x, y]) => [x, y])).toEqual(vung.map(([x, y]) => [x, y]));
    const duong = ds.filter((d) => d.loai === "duong").find((d) => (d.toaDo as ToaDo[]).length === 250);
    expect((duong!.toaDo as ToaDo[])[7]![1]).toBe(nhieuDinh[7]![1]);
    expect(ds.some((d) => d.loai === "chu" && d.nhan === "Mốc 2")).toBe(true);
  });

  it("tệp đuôi .dwg nhưng không phải DWG → báo lỗi rõ ràng", async () => {
    const { nhapTep } = await import("../src/loi/nhap/tep");
    await expect(nhapTep("gia.dwg", new TextEncoder().encode("không phải dwg"))).rejects.toThrow(/không phải DWG/);
  });

  // Tệp mẫu AutoCAD thật (ACadSharp/samples, MIT) — chỉ chạy khi có biến môi trường trỏ tới thư mục chứa sample_AC10xx.dwg.
  const thuMuc = process.env.BVTD_DWG_MAU;
  it.skipIf(!thuMuc).each(["AC1015", "AC1018", "AC1024", "AC1027", "AC1032"])("tệp mẫu AutoCAD %s", async (ma) => {
    const { readFileSync } = await import("node:fs");
    const { nhapTep } = await import("../src/loi/nhap/tep");
    const kq = await nhapTep(`sample_${ma}.dwg`, new Uint8Array(readFileSync(`${thuMuc}/sample_${ma}.dwg`)));
    if (kq.dang !== "cad") throw new Error("không phải cad");
    expect(kq.kq.doiTuong.length).toBeGreaterThan(90);
    expect(kq.kq.canhBao.join(" ")).toMatch(/Bỏ qua phần tử chưa hỗ trợ/);
  });
});

describe("đối chiếu độc lập (đợt 31)", () => {
  it("bảng màu AutoCAD đúng bảng chuẩn", () => {
    const b = bangMauAci();
    // giá trị tra từ bảng màu của ezdxf 1.4.5
    expect([1, 11, 12, 16, 19, 30, 36, 76].map((i) => b[i])).toEqual(["#ff0000", "#ff7f7f", "#a50000", "#4c0000", "#261313", "#ff7f00", "#4c2600", "#264c00"]);
  });
  it("nhãn: giữa chiều dài đường; vùng lõm thì nằm trong vùng", () => {
    const d = (loai: "duong" | "vung", toaDo: [number, number][]) => choNhan({ id: "", loai, toaDo, thuocTinh: {} });
    expect(d("duong", [[0, 0], [10, 0], [10, 30]])).toEqual([10, 10]);
    expect(d("vung", [[0, 0], [10, 0], [10, 10], [0, 10]])).toEqual([5, 5]);
    const u = d("vung", [[0, 0], [30, 0], [30, 30], [20, 30], [20, 5], [10, 5], [10, 30], [0, 30]]);
    expect(u[1] < 5 || u[0] < 10 || u[0] > 20).toBe(true);
  });
});
