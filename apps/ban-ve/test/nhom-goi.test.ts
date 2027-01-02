import { describe, expect, it } from "vitest";
import { chiaNhom, datVaoNhom, docNhom, loiNhom, NHOM_SAN, nhomCua, tenTrongNhom } from "../src/loi/rung/nhom-goi";

const g = (cd: string, ten: string) => ({ cd, ten });
const A = g("a", "Quy hoạch chung xã Mường É"), B = g("b", "quy  hoạch chung xã Mường Chanh".normalize("NFD")), K = g("k", "Quy hoạch phân khu số 1"), M = g("m", "Mỏ khoáng sản");
const dang = (goi: ReturnType<typeof g>[], n = NHOM_SAN) => { const c = chiaNhom(goi, n); return [c.nhom.map((x) => [x.n.ten, x.goi.map((y) => y.cd)]), c.le.map((x) => x.cd)]; };

describe("nhóm gói bản đồ", () => {
  it("tự gom theo đầu tên, xếp theo vần; một gói lẻ loi thì để ngoài", () => {
    expect(dang([A, B, K, M])).toEqual([[["Quy hoạch chung", ["b", "a"]]], ["k", "m"]]);
    expect(tenTrongNhom(B.ten, NHOM_SAN[0]!)).toBe("Xã Mường Chanh");
    expect(tenTrongNhom("Quy hoạch chung", NHOM_SAN[0]!)).toBe("Quy hoạch chung");
    expect(nhomCua(g("x", "Quy hoạch chungcư"), NHOM_SAN)).toBeUndefined();
  });
  it("tự đưa vào: thắng tự gom, mỗi gói một nhóm, một gói cũng thành nhóm", () => {
    let n = [...NHOM_SAN, { id: "t", ten: "Của tôi", dau: "", goi: [], bo: [] }];
    n = datVaoNhom(n, "t", A, true);
    expect(dang([A, B, M], n)).toEqual([[["Của tôi", ["a"]]], ["b", "m"]]);
    n = datVaoNhom(n, "qh-chung", A, true);
    expect(nhomCua(A, n)!.id).toBe("qh-chung");
    expect(n.every((x) => !x.goi.includes("a"))).toBe(true);
  });
  it("bỏ gói khỏi nhóm tự gom thì không tự quay lại; tích lại thì về", () => {
    const n = datVaoNhom(NHOM_SAN, "qh-chung", A, false);
    expect(nhomCua(A, n)).toBeUndefined();
    expect(nhomCua(A, datVaoNhom(n, "qh-chung", A, true))!.id).toBe("qh-chung");
  });
  it("đọc cài đặt: trống hoặc hỏng thì dùng nhóm có sẵn, xóa hết nhóm thì giữ rỗng", () => {
    for (const s of [null, "", "{", "5"]) expect(docNhom(s)).toBe(NHOM_SAN);
    expect(docNhom("[]")).toEqual([]);
    expect(docNhom('[null,{"id":"a","ten":"A","goi":[1,"x"]},{"id":"a","ten":"B"},{"id":"c","ten":" "}]')).toEqual([{ id: "a", ten: "A", dau: "", goi: ["x"], bo: [] }]);
    const n = { id: "a", ten: "A", dau: "", goi: [], bo: [] };
    expect([loiNhom([n]), !!loiNhom([n, { ...n, ten: " a " }]), !!loiNhom([{ ...n, ten: " " }])]).toEqual([null, true, true]);
  });
});
