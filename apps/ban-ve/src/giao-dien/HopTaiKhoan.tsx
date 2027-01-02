/** Tài khoản đang đăng nhập: sửa thông tin, đổi mật khẩu, đăng xuất. */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { useState } from "react";
import { Hop } from "./Hop";
import { OChu } from "./CuaVao";
import { doiMatKhau, nhoDangNhap, suaThongTin, taiKhoanDaNho, type TaiKhoan } from "../loi/tai-khoan";

export function HopTaiKhoan({ tk, onDoi, onDangXuat, onSaoLuu, onDong }: { tk: TaiKhoan; onSaoLuu(): void; onDoi(tk: TaiKhoan): void; onDangXuat(): void; onDong(): void }) {
  const [hoTen, datHoTen] = useState(tk.hoTen);
  const [donVi, datDonVi] = useState(tk.donVi);
  const [mk, datMk] = useState({ cu: "", moi: "", lai: "" });
  const [bao, datBao] = useState<{ loi: boolean; s: string } | null>(null);
  const [dang, datDang] = useState(false);
  const [nho, datNho] = useState(() => taiKhoanDaNho()?.ten === tk.ten);
  const lam = async (f: () => TaiKhoan | Promise<TaiKhoan>, s: string) => {
    datDang(true);
    try {
      onDoi(await f());
      datBao({ loi: false, s });
      return true;
    } catch (e) {
      datBao({ loi: true, s: thongDiepLoi(e) });
      return false;
    } finally {
      datDang(false);
    }
  };
  const doiMk = async () => {
    if (mk.moi !== mk.lai) return datBao({ loi: true, s: "Hai lần nhập mật khẩu mới chưa giống nhau." });
    if (await lam(() => doiMatKhau(tk.ten, mk.cu, mk.moi), "Đã đổi mật khẩu.")) datMk({ cu: "", moi: "", lai: "" });
  };
  return (
    <Hop tieuDe="Tài khoản" rong={520} onDong={onDong}
      chan={<><button className="nguy-hiem" onClick={onDangXuat} data-nut="dang-xuat">Đăng xuất</button><span className="gian" /><button onClick={onDong}>Đóng</button></>}>
      <fieldset>
        <legend>Thông tin</legend>
        <p className="tt">Tên đăng nhập: <b>{tk.ten}</b>, tạo ngày {new Date(tk.taoLuc).toLocaleDateString("vi-VN")}. Họ tên và đơn vị được điền sẵn vào khung tên bản đồ in.</p>
        <OChu nhan="Họ và tên" hinh="nguoi" giaTri={hoTen} onDoi={datHoTen} ma="tk-ho-ten" />
        <OChu nhan="Đơn vị" hinh="toaNha" giaTri={donVi} onDoi={datDonVi} ma="tk-don-vi" />
        <div><button disabled={dang || !hoTen.trim() || (hoTen === tk.hoTen && donVi === tk.donVi)} onClick={() => void lam(() => suaThongTin(tk.ten, { hoTen, donVi }), "Đã lưu thông tin.")} data-nut="tk-luu">Lưu thông tin</button></div>
        <label className="chk"><input type="checkbox" checked={nho} onChange={(e) => (nhoDangNhap(tk, e.target.checked), datNho(e.target.checked))} data-truong="tk-nho" /> Nhớ đăng nhập trên máy này, lần sau vào thẳng</label>
        <small className="tt">Không lưu mật khẩu. Ai mở được phần mềm trên máy này đều vào thẳng tài khoản, nên bỏ tích nếu dùng chung máy. Bấm Đăng xuất thì lần sau phải nhập lại.</small>
      </fieldset>
      <fieldset>
        <legend>Đổi mật khẩu</legend>
        <OChu nhan="Mật khẩu hiện tại" hinh="khoa" giaTri={mk.cu} onDoi={(cu) => datMk({ ...mk, cu })} matKhau ma="tk-mk-cu" tuDien="current-password" />
        <OChu nhan="Mật khẩu mới" hinh="khoa" giaTri={mk.moi} onDoi={(moi) => datMk({ ...mk, moi })} matKhau goiY="Từ 8 ký tự, có cả chữ và số" ma="tk-mk-moi" tuDien="new-password" />
        <OChu nhan="Nhập lại mật khẩu mới" hinh="khoa" giaTri={mk.lai} onDoi={(lai) => datMk({ ...mk, lai })} matKhau ma="tk-mk-lai" tuDien="new-password" />
        <div><button disabled={dang || !mk.cu || !mk.moi || !mk.lai} onClick={() => void doiMk()} data-nut="tk-doi-mk">Đổi mật khẩu</button></div>
      </fieldset>
      <fieldset>
        <legend>Sao lưu, chuyển máy</legend>
        <p className="tt">Gom tài khoản, cài đặt, dự án, danh mục và gói bản đồ vào một tệp để cất hoặc đem sang máy khác.</p>
        <div><button onClick={onSaoLuu} data-nut="sao-luu">Sao lưu hoặc khôi phục…</button></div>
      </fieldset>
      {bao && <p className={bao.loi ? "loi" : "tot"} role="status" data-bao-tk>{bao.s}</p>}
    </Hop>
  );
}
