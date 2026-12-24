/** Màn hình đăng nhập, đăng ký, quên mật khẩu (tài khoản lưu trên máy). Đăng nhập xong mới dựng cửa sổ chính. */
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BieuTuong } from "./BieuTuong";
import { HopSaoLuu } from "./HopSaoLuu";
import { HopGioiThieu } from "./HopGioiThieu";
import { useCapNhat } from "./CapNhat";
import { dangKy, dangNhap, docTaiKhoan, khoiPhucMatKhau, loiMatKhau, loiTen, moPhien, nhoDangNhap, phienHienTai, taiKhoanDaNho, tenGanNhat, type TaiKhoan } from "../loi/tai-khoan";

type Man = "dang-nhap" | "dang-ky" | "quen";
const SAI_TOI_DA = 5, CHO_GIAY = 30;

export function OChu({ nhan, hinh, giaTri, onDoi, matKhau, goiY, ma, tuDien, dau, phu }: {
  nhan: string; hinh: string; giaTri: string; onDoi(v: string): void; matKhau?: boolean; goiY?: string; ma: string; tuDien?: string; dau?: boolean; phu?: ReactNode;
}) {
  const [hien, datHien] = useState(false);
  return (
    <label className="o-chu">
      <span>{nhan}</span>
      <span className="o-chu-khung">
        <BieuTuong ten={hinh} co={18} />
        <input type={matKhau && !hien ? "password" : "text"} value={giaTri} onChange={(e) => onDoi(e.target.value)} placeholder={goiY} autoComplete={tuDien ?? "off"} autoFocus={dau} spellCheck={false} data-truong={ma} />
        {matKhau && <button type="button" onClick={() => datHien(!hien)} aria-label={hien ? "Ẩn mật khẩu" : "Hiện mật khẩu"} title={hien ? "Ẩn mật khẩu" : "Hiện mật khẩu"}><BieuTuong ten={hien ? "matTat" : "mat"} co={18} /></button>}
      </span>
      {phu}
    </label>
  );
}

/** Hiện mã khôi phục một lần, có nút chép. */
export function MaKhoiPhuc({ ma }: { ma: string }) {
  const [chep, datChep] = useState<boolean | null>(null);
  return (
    <div className="ma-khoi-phuc">
      <code data-ma-khoi-phuc>{ma}</code>
      <button type="button" onClick={() => navigator.clipboard.writeText(ma).then(() => datChep(true), () => datChep(false))}>{chep ? "Đã chép" : "Chép mã"}</button>
      {chep === false && <small className="loi">Không chép được, hãy ghi lại bằng tay.</small>}
    </div>
  );
}

export function CuaVao({ children }: { children(tk: TaiKhoan, vuaVao: boolean): ReactNode }) {
  const [vao, datVao] = useState<{ tk: TaiKhoan; vuaVao: boolean } | null>(() => {
    const tk = phienHienTai();
    if (tk) return { tk, vuaVao: false };
    const nho = taiKhoanDaNho();
    return nho && (moPhien(nho), { tk: nho, vuaVao: true });
  });
  return vao ? <>{children(vao.tk, vao.vuaVao)}</> : <ManDangNhap onVao={(tk, nho) => (moPhien(tk), nhoDangNhap(tk, nho), datVao({ tk, vuaVao: true }))} />;
}

function ManDangNhap({ onVao }: { onVao(tk: TaiKhoan, nho: boolean): void }) {
  const [soTk, datSoTk] = useState(() => docTaiKhoan().length);
  const [man, datMan] = useState<Man>(soTk ? "dang-nhap" : "dang-ky");
  const [v, datV] = useState({ ten: tenGanNhat(), hoTen: "", donVi: "", matKhau: "", lai: "", ma: "" });
  const [loi, datLoi] = useState<string | null>(null);
  const [dang, datDang] = useState(false);
  const [nho, datNho] = useState(soTk <= 1); // máy một người dùng: tích sẵn; nhiều tài khoản thì để người dùng tự chọn
  const [sai, datSai] = useState(0);
  const [cho, datCho] = useState(0);
  const [xong, datXong] = useState<{ tk: TaiKhoan; ma: string } | null>(null);
  const [gioiThieu, datGioiThieu] = useState(false);
  const [saoLuu, datSaoLuu] = useState(false);
  const cn = useCapNhat();
  const doi = (k: keyof typeof v) => (x: string) => (datV((c) => ({ ...c, [k]: x })), datLoi(null));
  const sang = (m: Man) => (datMan(m), datLoi(null), datV((c) => ({ ...c, matKhau: "", lai: "", ma: "" })));

  useEffect(() => {
    // Cửa sổ chính chưa dựng: thả nhầm tệp vào đây không được làm trình duyệt rời khỏi phần mềm.
    const chan = (e: DragEvent) => e.preventDefault();
    window.addEventListener("dragover", chan);
    window.addEventListener("drop", chan);
    return () => (window.removeEventListener("dragover", chan), window.removeEventListener("drop", chan));
  }, []);
  useEffect(() => {
    if (!cho) return;
    const t = setTimeout(() => datCho(cho - 1), 1000);
    return () => clearTimeout(t);
  }, [cho]);

  const du = man === "dang-nhap" ? !!v.ten.trim() && !!v.matKhau : !!v.ten.trim() && !!v.matKhau && !!v.lai && (man === "quen" ? !!v.ma.trim() : !!v.hoTen.trim());
  const gui = async (e: FormEvent) => {
    e.preventDefault();
    if (dang || cho || !du) return;
    if (man !== "dang-nhap") {
      const l = loiTen(v.ten) ?? loiMatKhau(v.matKhau, v.ten) ?? (v.matKhau !== v.lai ? "Hai lần nhập mật khẩu chưa giống nhau." : null);
      if (l) return datLoi(l);
    }
    datDang(true);
    try {
      if (man === "dang-nhap") onVao(await dangNhap(v.ten, v.matKhau), nho);
      else datXong(man === "dang-ky" ? await dangKy(v) : await khoiPhucMatKhau(v.ten, v.ma, v.matKhau));
    } catch (x) {
      datLoi(x instanceof Error ? x.message : String(x));
      if (man !== "dang-ky") {
        const n = sai + 1;
        datSai(n % SAI_TOI_DA);
        if (n >= SAI_TOI_DA) datCho(CHO_GIAY);
      }
    } finally {
      datDang(false);
    }
  };
  const TIEU_DE: Record<Man, [string, string, string, string]> = {
    "dang-nhap": ["Đăng nhập", "Nhập tài khoản đã đăng ký trên máy này", "Đăng nhập", "Đang kiểm tra…"],
    "dang-ky": ["Đăng ký tài khoản", soTk ? "Tạo thêm tài khoản trên máy này" : "Tạo tài khoản đầu tiên trên máy này", "Đăng ký", "Đang tạo tài khoản…"],
    quen: ["Đặt lại mật khẩu", "Dùng mã khôi phục đã nhận khi đăng ký", "Đặt lại mật khẩu", "Đang đặt lại…"],
  };
  const [td, phuDe, nut, nutDang] = TIEU_DE[man];

  return (
    <div className="cua-vao">
      <main className="the-vao">
        <header>
          <img src="/bieu-tuong.svg" alt="" width={64} height={64} />
          <h1>GIS Sơn La</h1>
          <p>Quản lý bản đồ, tọa độ, rừng và quy hoạch</p>
        </header>
        {xong ? (
          <section data-man="ma-khoi-phuc">
            <h2>{man === "quen" ? "Đã đặt lại mật khẩu" : "Đã tạo tài khoản"}</h2>
            <p>Hãy cất <b>mã khôi phục</b> dưới đây. Mã chỉ hiện một lần, và là cách duy nhất để đặt lại mật khẩu khi quên.</p>
            <MaKhoiPhuc ma={xong.ma} />
            <button className="chinh nut-vao" autoFocus onClick={() => onVao(xong.tk, nho)} data-nut="da-cat-ma">Tôi đã cất mã, vào phần mềm</button>
          </section>
        ) : (
          <form onSubmit={(e) => void gui(e)} data-man={man} key={man}>
            <div><h2>{td}</h2><p>{phuDe}</p></div>
            {man === "dang-ky" && <OChu nhan="Họ và tên" hinh="nguoi" giaTri={v.hoTen} onDoi={doi("hoTen")} goiY="Nhập họ và tên" ma="ho-ten" tuDien="name" dau />}
            {man === "dang-ky" && <OChu nhan="Đơn vị (không bắt buộc)" hinh="toaNha" giaTri={v.donVi} onDoi={doi("donVi")} goiY="Phòng, sở, ban, xã…" ma="don-vi" tuDien="organization" />}
            <OChu nhan="Tên đăng nhập" hinh="nguoi" giaTri={v.ten} onDoi={doi("ten")} goiY={man === "dang-ky" ? "Chữ không dấu, số, từ 3 ký tự" : "Nhập tên đăng nhập"} ma="ten-dang-nhap" tuDien="username" dau={man !== "dang-ky" && !v.ten} />
            {man === "quen" && <OChu nhan="Mã khôi phục" hinh="chiaKhoa" giaTri={v.ma} onDoi={doi("ma")} goiY="XXXXX-XXXXX-XXXXX-XXXXX" ma="ma-khoi-phuc" />}
            <OChu nhan={man === "quen" ? "Mật khẩu mới" : "Mật khẩu"} hinh="khoa" giaTri={v.matKhau} onDoi={doi("matKhau")} matKhau goiY={man === "dang-nhap" ? "Nhập mật khẩu" : "Từ 8 ký tự, có cả chữ và số"} dau={man === "dang-nhap" && !!v.ten && !sai} ma="mat-khau" tuDien={man === "dang-nhap" ? "current-password" : "new-password"} />
            {man !== "dang-nhap" && <OChu nhan="Nhập lại mật khẩu" hinh="khoa" giaTri={v.lai} onDoi={doi("lai")} matKhau goiY="Nhập lại mật khẩu" ma="mat-khau-lai" tuDien="new-password" />}
            {man !== "quen" && <label className="chk nho-dn" title="Không lưu mật khẩu. Ai mở được phần mềm trên máy này đều vào thẳng tài khoản."><input type="checkbox" checked={nho} onChange={(e) => datNho(e.target.checked)} data-truong="nho-dang-nhap" /> Nhớ đăng nhập trên máy này</label>}
            {loi && <p className="loi" role="alert">{loi}{cho > 0 && ` Đã sai ${SAI_TOI_DA} lần, thử lại sau ${cho} giây.`}</p>}
            <button className="chinh nut-vao" type="submit" disabled={!du || dang || cho > 0} data-nut="gui"><BieuTuong ten="dangNhap" co={18} /> {dang ? nutDang : nut}</button>
            <div className="lien-ket">
              {man === "dang-nhap" ? <>
                <button type="button" onClick={() => sang("dang-ky")} data-nut="sang-dang-ky">Đăng ký tài khoản</button>
                <button type="button" onClick={() => sang("quen")} data-nut="sang-quen">Quên mật khẩu?</button>
              </> : soTk > 0 && <button type="button" onClick={() => sang("dang-nhap")} data-nut="sang-dang-nhap">Quay lại đăng nhập</button>}
              {man !== "quen" && <button type="button" onClick={() => datSaoLuu(true)} data-nut="vao-khoi-phuc">Khôi phục từ máy cũ</button>}
            </div>
            <div className="cuc-bo"><span><BieuTuong ten="coSoDuLieu" co={18} /></span><div><b>Chế độ cục bộ</b> – Tài khoản và dữ liệu chỉ lưu trên thiết bị này{!soTk && ". Dự án tự lưu, gói bản đồ, cài đặt đang có được giữ nguyên cho tài khoản đầu tiên"}</div></div>
          </form>
        )}
        <footer>
          <span>Phiên bản {__PHIEN_BAN__} ({__NGAY_DUNG__}) · © 2026 Lê Tùng Lâm</span>
          <button type="button" onClick={() => datGioiThieu(true)} data-nut="vao-gioi-thieu"><BieuTuong ten="thongTin" co={16} /> Giới thiệu</button>
        </footer>
      </main>
      {saoLuu && <HopSaoLuu daVao={false} onDong={() => datSaoLuu(false)} onXong={(ten) => (datSaoLuu(false), datSoTk(docTaiKhoan().length), datMan("dang-nhap"), datLoi(null), datV((c) => ({ ...c, ten, matKhau: "", lai: "", ma: "" })))} />}
      {gioiThieu && <HopGioiThieu cn={cn} onDong={() => datGioiThieu(false)} />}
    </div>
  );
}
