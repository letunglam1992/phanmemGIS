import { describe, expect, it } from "vitest";
import { lamSachCaiDat } from "../src/loi/cai-dat";
import { chonGiu, tabLanTruoc, type MucTuLuu } from "../src/giao-dien/kho-du-an";

const b = (ten: string, phut: number, lan?: string, dong = false) => ({ ten, luc: `2026-12-24T08:${String(phut).padStart(2, "0")}:00.000Z`, lan, dong });
const ten = (ds: { ten: string }[]) => ds.map((x) => x.ten);

describe("bản tự lưu nhiều tab", () => {
  it("mở phần mềm: giữ mọi tab chưa đóng của lần chạy gần nhất và hai bản mới nhất còn lại", () => {
    const ds = [b("a1", 1, "l1"), b("a2", 2, "l1"), b("b1", 3, "l2"), b("b2", 4, "l2"), b("b3", 5, "l2"), b("b4", 6, "l2", true), b("b5", 7, "l2", true), b("b6", 8, "l2", true)];
    expect(ten(chonGiu(ds, null))).toEqual(["b6", "b5", "b3", "b2", "b1"]);
  });
  it("đang chạy: không bao giờ bỏ tab đang mở, và giữ các tab của lần trước để còn khôi phục", () => {
    const mo = Array.from({ length: 8 }, (_, i) => b(`m${i}`, 20 + i, "l3")), truoc = [b("t1", 1, "l2"), b("t2", 2, "l2"), b("t3", 3, "l2")];
    const giu = ten(chonGiu([...truoc, ...mo, b("cu1", 0, "l1"), b("d1", 11, "l3", true), b("d2", 12, "l3", true), b("d3", 13, "l3", true)], "l3"));
    expect(giu).toEqual(expect.arrayContaining([...ten(mo), ...ten(truoc), "d2", "d3"]));
    expect(giu).toHaveLength(13);
  });
  it("hai bản ghi kiểu cũ (chưa có mã lần chạy) vẫn còn", () => {
    expect(ten(chonGiu([b("cu", 1), b("cu truoc", 0)], null))).toEqual(["cu", "cu truoc"]);
    expect(ten(chonGiu([b("cu", 1), b("cu truoc", 0), b("moi", 5, "l1")], "l1"))).toEqual(["moi", "cu", "cu truoc"]);
  });
  it("mở lại tab lần trước: bỏ tab đã đóng, theo thứ tự đã mở", () => {
    const m = (khoa: string, dong?: boolean) => ({ khoa, dong, luc: "", duAn: {} }) as MucTuLuu;
    expect(tabLanTruoc([m("tab:3"), m("tab:1"), m("tab:2", true)]).map((x) => x.khoa)).toEqual(["tab:1", "tab:3"]);
  });
  it("cài đặt nơi mở tệp: giá trị lạ về Hỏi mỗi lần", () => {
    expect(lamSachCaiDat({ moTepVao: "tab-moi" }).moTepVao).toBe("tab-moi");
    expect(lamSachCaiDat({ moTepVao: "x" }).moTepVao).toBe("hoi");
    expect(lamSachCaiDat({}).moTepVao).toBe("hoi");
  });
});
