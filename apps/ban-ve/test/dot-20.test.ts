/** Bảng lớp có nhóm, gõ tìm trong danh sách, hướng dẫn từng bước, danh mục hồ sơ. */
import { readFileSync, readdirSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { chiaMuc, chiHien, chuyenLop, datNhom, boNhom, gomNhom, timLop } from "../src/loi/nhom-lop";
import { timMuc } from "../src/loi/tim-muc";
import { duAnLuyenTap, laLuyenTap } from "../src/loi/luyen-tap";
import { docDuAn, ghiDuAn } from "../src/loi/du-an";
import { taoLop, type LopDuLieu } from "../src/loi/kieu";
import { BAI } from "../src/giao-dien/bai-huong-dan";
import { MUC_HD, PHAN_CUA_HOP, layPhan, phanCuaHop } from "../src/giao-dien/van-ban-huong-dan";
import { danhMuc, tepAn, thieuDieuKien } from "../src/giao-dien/ho-so";
import { HAM } from "../src/nen/ham-nen";

const lop = (id: string, nhom?: string, tenTep?: string): LopDuLieu => ({ ...taoLop(id, "ve", null, [], 0), id, ...(nhom ? { nhom } : {}), ...(tenTep ? { tenTep } : {}) });
/** thứ tự trên → dưới, "a/N" là lớp a thuộc nhóm N */
const doc = (ds: LopDuLieu[]) => [...ds].reverse().map((l) => l.id + (l.nhom ? `/${l.nhom}` : "")).join(" ");
const tren = (...ds: LopDuLieu[]) => ds.reverse();

describe("nhóm lớp", () => {
  const ds = () => tren(lop("a"), lop("b", "N"), lop("c", "N"), lop("d"), lop("e"));
  it("tạo nhóm gom các lớp về chỗ lớp trên cùng; bỏ nhóm giữ nguyên thứ tự", () => {
    const m = datNhom(ds(), null, "M", ["a", "e"]);
    expect(doc(m)).toBe("a/M e/M b/N c/N d");
    expect(doc(boNhom(m, ["a", "e"]))).toBe("a e b/N c/N d");
  });
  it("sửa nhóm: đổi tên và chọn lại lớp", () => expect(doc(datNhom(ds(), "N", "P", ["c", "d"]))).toBe("a b c/P d/P e"));
  it("kéo vào giữa nhóm thì vào nhóm, thả ngoài thì ra, không chẻ đôi nhóm", () => {
    expect(doc(chuyenLop(ds(), ["e"], "b", false, true))).toBe("a b/N e/N c/N d");
    expect(doc(chuyenLop(ds(), ["b"], "e", false, false))).toBe("a c/N d e b");
    expect(doc(chuyenLop(ds(), ["a"], "b", false, false))).toBe("b/N c/N a d e");
    expect(doc(chuyenLop(ds(), ["e"], "c", true, false))).toBe("a e b/N c/N d");
  });
  it("kéo cả nhóm: giữ nguyên nhóm, không lồng vào nhóm khác", () => {
    const m = datNhom(ds(), null, "M", ["d", "e"]);
    expect(doc(chuyenLop(m, ["b", "c"], "e", true, true))).toBe("a b/N c/N d/M e/M");
    expect(doc(chuyenLop(m, ["b", "c"], "d", false, true))).toBe("a d/M e/M b/N c/N");
  });
  it("đích nằm trong khối đang kéo: không đổi", () => { const x = ds(); expect(chuyenLop(x, ["b", "c"], "c", true, true)).toBe(x); });
  it("lớp của xã vẫn tự gom, nhóm tự đặt tên được ưu tiên", () => {
    const x = tren(lop("QH · Xã A", undefined, "rung-xa:1:qh"), lop("Ranh · Xã A", undefined, "rung-xa:1:ranh"), lop("QH · Xã B", undefined, "rung-xa:2:qh"), lop("z", "N"));
    expect(chiaMuc([...x].reverse()).map((m) => (m.kieu === "nhom" ? `${m.ten}:${m.ds.length}:${m.rieng}` : m.l.id))).toEqual(["Xã A:2:false", "QH · Xã B", "N:1:true"]);
  });
  it("gom lại khi có lớp chen giữa; không mất, không lặp lớp", () => {
    const x = gomNhom(tren(lop("a", "N"), lop("x"), lop("b", "N")));
    expect(doc(x)).toBe("a/N b/N x");
  });
  it("chỉ hiện, tìm không dấu, tìm theo tên nhóm", () => {
    expect(chiHien(ds(), ["b"]).filter((l) => l.hien).map((l) => l.id)).toEqual(["b"]);
    expect(timLop(tren(lop("Ranh dự án"), lop("Thửa đất", "Hồ sơ gốc")), "du an").map((l) => l.id)).toEqual(["Ranh dự án"]);
    expect(timLop(tren(lop("Ranh dự án"), lop("Thửa đất", "Hồ sơ gốc")), "ho so").map((l) => l.id)).toEqual(["Thửa đất"]);
  });
  it("nhóm được lưu cùng dự án", async () => {
    const da = duAnLuyenTap();
    da.lop = datNhom(da.lop, null, "Ranh", da.lop.slice(2).map((l) => l.id));
    expect((await docDuAn(await ghiDuAn(da))).lop.map((l) => l.nhom)).toEqual([undefined, undefined, "Ranh", "Ranh"]);
  });
});

describe("gõ tìm trong danh sách", () => {
  const xa = ["Chưa chọn", "Phường Chiềng Sinh", "Xã Chiềng Sơn", "Xã Long Hẹ", "Xã Lóng Phiêng", "Xã Lóng Sập", "Xã Mai Sơn", "Xã Mường É", "Xã Đoàn Kết"].map((chu) => ({ chu }));
  const t = (q: string) => timMuc(xa, q).map((x) => x.chu);
  it("vài ký tự đầu, có dấu hoặc không dấu", () => {
    expect(t("long")).toEqual(["Xã Long Hẹ", "Xã Lóng Phiêng", "Xã Lóng Sập"]);
    expect(t("Lóng").slice(0, 2)).toEqual(["Xã Lóng Phiêng", "Xã Lóng Sập"]);
    expect(t("long s")[0]).toBe("Xã Lóng Sập");
    expect(t("ls")[0]).toBe("Xã Lóng Sập");
    expect(t("doan")).toEqual(["Xã Đoàn Kết"]);
    expect(t("xã mai")[0]).toBe("Xã Mai Sơn");
  });
  it("đầu tên đứng trước giữa tên; rỗng thì giữ nguyên; không khớp thì trống", () => {
    expect(t("s")[0]).toBe("Phường Chiềng Sinh");
    expect(t("son")).toEqual(["Xã Chiềng Sơn", "Xã Mai Sơn"]);
    expect(t("")).toHaveLength(xa.length);
    expect(t("qqq")).toEqual([]);
  });
  it("mã có ký hiệu", () => expect(timMuc([{ chu: "3° (địa chính)" }, { chu: "6° (địa hình)" }], "°").length).toBe(2));
});

describe("hướng dẫn", () => {
  const nguon = readdirSync(new URL("../src/giao-dien", import.meta.url)).filter((f) => f.endsWith(".tsx")).map((f) => readFileSync(new URL(`../src/giao-dien/${f}`, import.meta.url), "utf8")).join("\n");
  it("mọi nút, ô nhắc tới trong bài đều có trong mã nguồn", () => {
    const thieu: string[] = [];
    for (const [m, b] of Object.entries(BAI)) for (const s of b.buoc.flatMap((x) => [x.tim, x.toi ?? ""])) for (const [, loai, ma] of s.matchAll(/\[data-(nut|truong)="([^"]+)"\]/g))
      if (!nguon.includes(`data-${loai}="${ma}"`) && !nguon.includes(`ma: "${ma}"`) && !(loai === "truong" && (nguon.includes(`"${ma}")`) || nguon.includes(`"${ma}",`)))) thieu.push(`${m}: ${s}`);
    expect(thieu).toEqual([]);
  });
  it("nút ? trong hộp thoại trỏ đúng mục đang có trong tài liệu", () => {
    for (const [r, ten, dau] of PHAN_CUA_HOP) expect(layPhan(ten, dau)?.some((d) => d.trim()), `${r} → ${ten} ${dau ?? ""}`).toBe(true);
    expect(phanCuaHop("Thống kê thu hồi")![0]).toMatch(/^\*\*Thống kê thu hồi/);
    expect(phanCuaHop("Thống kê thu hồi")!.join("\n")).not.toContain("**So ranh cũ, mới**");
    expect(phanCuaHop("Trọn bộ hồ sơ dự án")!.join("\n")).toContain("danh mục hồ sơ");
    expect(phanCuaHop("Đối chiếu chỉ tiêu sử dụng đất")).toBe(MUC_HD.find((m) => m.ten.startsWith("Đối chiếu chỉ tiêu"))!.dong);
    expect(phanCuaHop("Xóa lớp")).toBeNull();
  });
  it("dự án luyện tập ghi rõ là số liệu tự đặt; bài thu hồi, chồng lấn tính ra kết quả", async () => {
    const da = duAnLuyenTap(), [thua, ke, , ranh] = da.lop;
    expect(laLuyenTap(da)).toBe(true);
    expect(da.ten).toContain("LUYỆN TẬP");
    expect(da.lop.every((l) => l.ten.includes("luyện tập") && l.canhBao[0]!.includes("không phải hồ sơ thật"))).toBe(true);
    const k = await HAM.thuHoi(thua!, ranh!, da.heLamViec, { cot: { to: "Số tờ", thua: "Số thửa", chu: "Chủ sử dụng", loai: "Loại đất", dtHoSo: "" }, boManh: 0.5, le: 1 });
    // ranh nằm trọn trong lưới thửa: tổng thu hồi = diện tích ranh tính tay (công thức dây giày) 110·70 + hình thang phía trên
    const r = [[20, 20], [130, 20], [130, 110], [60, 120], [20, 90]] as const, dt = Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    expect(k.dong.reduce((s, d) => s + d.thu, 0)).toBeCloseTo(dt, 0);
    const c = await HAM.phanTichLop([ranh!, ke!], da.heLamViec, { nguong: 0.05, nguongDienTich: 0.01, trongCungLop: false, capLop: null, boQua: [], duongKinLaVung: true }, null);
    expect(c.ketQua.find((x) => x.dienTich)?.dienTich).toBeCloseTo(1000 + 200 / 7, 3);
  });
});

describe("trọn bộ hồ sơ", () => {
  const da = duAnLuyenTap(), ranh = da.lop[3]!, thua = da.lop[0]!;
  it("báo trước mục thiếu điều kiện", () => {
    const y = { ranh, thua: null, lop: [ranh], nguon: [], nguonTat: {} };
    expect(thieuDieuKien("th-excel", y)).toMatch(/thửa/);
    expect(thieuDieuKien("ht-word", y)).toMatch(/gói bản đồ/);
    expect(thieuDieuKien("cl-excel", y)).toMatch(/Không có lớp/);
    expect(thieuDieuKien("cl-excel", { ...y, lop: da.lop })).toBe("");
    expect(thieuDieuKien("dgn", y)).toBe("");
  });
  it("danh mục ghi cả mục không xuất được và lý do", () => {
    const u8 = danhMuc({ ten: "Dự án <A> & B", ranh, thua, lop: da.lop }, [{ ma: "so-do", tep: "01_So-do-khu-dat.pdf", trangThai: "xong", ghiChu: "1 trang" }, { ma: "ht-word", tep: "", trangThai: "bo-qua", ghiChu: "Máy chưa nạp gói" }], da.heLamViec!, new Date());
    const x = strFromU8(unzipSync(u8)["word/document.xml"]!);
    for (const t of ["Dự án &lt;A&gt; &amp; B", "01_So-do-khu-dat.pdf", "Không xuất", "Máy chưa nạp gói", "Ranh dự án (luyện tập)"]) expect(x).toContain(t);
  });
  it("tên tệp an toàn trên Windows", () => expect(tepAn('Khu "A"/B: đợt 1. ')).toBe("Khu _A_B_ đợt 1"));
});
