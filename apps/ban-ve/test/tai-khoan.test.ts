import { beforeEach, describe, expect, it } from "vitest";
import { dangKy, dangNhap, doiMatKhau, docTaiKhoan, dongPhien, khoaRieng, khoiPhucMatKhau, loiMatKhau, loiTen, moPhien, nhoDangNhap, phienHienTai, suaThongTin, taiKhoanDaNho, tenGanNhat } from "../src/loi/tai-khoan";
import { docDuAn, duAnMoi, ghiDuAn } from "../src/loi/du-an";

const kho = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const V = 1000;
const nguoi = (ten: string) => ({ ten, hoTen: "Người thử", donVi: "Phòng thử", matKhau: "matkhau2026" });
beforeEach(() => Object.assign(globalThis, { localStorage: kho(), sessionStorage: kho() }));

describe("tài khoản trên máy", () => {
  it("đăng ký, đăng nhập; không lưu mật khẩu, mã khôi phục dạng đọc được", async () => {
    const { ma } = await dangKy(nguoi(" Can.Bo1 "), V);
    expect(ma).toMatch(/^([A-Z2-9]{5}-){3}[A-Z2-9]{5}$/);
    const tho = localStorage.getItem("bvtd-tai-khoan")!;
    expect(tho).not.toContain("matkhau2026");
    expect(tho).not.toContain(ma);
    expect((await dangNhap("CAN.BO1", "matkhau2026")).ten).toBe("can.bo1");
    await expect(dangNhap("can.bo1", "matkhau2027")).rejects.toThrow("chưa đúng");
    await expect(dangNhap("khong-co", "matkhau2026")).rejects.toThrow("chưa đúng");
    await expect(dangKy(nguoi("can.bo1"), V)).rejects.toThrow("đã có");
  });
  it("quy tắc tên, mật khẩu", () => {
    expect(loiTen("ab")).toBeTruthy();
    expect(loiTen("cán bộ")).toBeTruthy();
    expect(loiTen("can_bo-1")).toBeNull();
    expect(loiMatKhau("ngan1")).toBeTruthy();
    expect(loiMatKhau("chicochuthoi")).toBeTruthy();
    expect(loiMatKhau("canbo12345", "canbo")).toBeTruthy();
    expect(loiMatKhau("đồi núi 2026")).toBeNull();
  });
  it("đổi mật khẩu; đặt lại bằng mã khôi phục, mã cũ hết hiệu lực", async () => {
    const { ma } = await dangKy(nguoi("canbo"), V);
    await expect(doiMatKhau("canbo", "sai", "matkhau9999", V)).rejects.toThrow("hiện tại");
    await doiMatKhau("canbo", "matkhau2026", "matkhau9999", V);
    await expect(dangNhap("canbo", "matkhau2026")).rejects.toThrow();
    const r = await khoiPhucMatKhau("canbo", ma.toLowerCase().replaceAll("-", " "), "datlai2027", V);
    expect((await dangNhap("canbo", "datlai2027")).ten).toBe("canbo");
    await expect(khoiPhucMatKhau("canbo", ma, "datlai2028", V)).rejects.toThrow("mã khôi phục");
    expect(r.ma).not.toBe(ma);
  });
  it("tài khoản đầu giữ khóa dữ liệu cũ, tài khoản sau có khóa riêng", async () => {
    const a = await dangKy(nguoi("mot"), V), b = await dangKy(nguoi("hai"), V);
    moPhien(a.tk);
    expect(khoaRieng("bvtd-cai-dat")).toBe("bvtd-cai-dat");
    moPhien(b.tk);
    expect(khoaRieng("bvtd-cai-dat")).toBe("bvtd-cai-dat:hai");
    suaThongTin("hai", { hoTen: "Tên mới", donVi: "" });
    expect(phienHienTai()!.hoTen).toBe("Tên mới");
    expect(docTaiKhoan().map((x) => x.ten)).toEqual(["mot", "hai"]);
    dongPhien();
    expect(phienHienTai()).toBeNull();
  });
  it("nhớ đăng nhập: không ghi mật khẩu; đăng xuất, đặt lại mật khẩu, bỏ tích thì hết nhớ", async () => {
    const { tk, ma } = await dangKy(nguoi("canbo"), V);
    expect(taiKhoanDaNho()).toBeNull();
    moPhien(tk);
    nhoDangNhap(tk, true);
    Object.assign(globalThis, { sessionStorage: kho() }); // đóng rồi mở lại phần mềm
    expect(phienHienTai()).toBeNull();
    expect(taiKhoanDaNho()!.ten).toBe("canbo");
    const tho = localStorage.getItem("bvtd-nho-dang-nhap")!;
    expect(tho).not.toContain("matkhau2026");
    expect(tho).not.toContain(tk.matKhau.bam);
    await doiMatKhau("canbo", "matkhau2026", "matkhau9999", V); // tự đổi khi đang dùng: vẫn nhớ
    expect(taiKhoanDaNho()!.ten).toBe("canbo");
    await khoiPhucMatKhau("canbo", ma, "datlai2027", V);
    expect(taiKhoanDaNho()).toBeNull();
    nhoDangNhap(docTaiKhoan()[0]!, true);
    dongPhien();
    expect(taiKhoanDaNho()).toBeNull();
    expect(tenGanNhat()).toBe("canbo");
    localStorage.setItem("bvtd-nho-dang-nhap", "hỏng");
    expect(taiKhoanDaNho()).toBeNull();
  });
  it("thông tin khai khi tạo dự án còn nguyên sau khi lưu, mở tệp", async () => {
    const da = { ...duAnMoi("Khu thử"), thongTin: { donVi: "Phòng thử", xa: { ten: "Xã thử", tam: [104, 21] as [number, number] } } };
    expect((await docDuAn(await ghiDuAn(da))).thongTin).toEqual(da.thongTin);
  });
});
