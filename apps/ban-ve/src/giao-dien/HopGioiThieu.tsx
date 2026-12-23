/** Giới thiệu phần mềm: tác giả, bản quyền, phiên bản và cập nhật. */
import { Hop } from "./Hop";
import { MucCapNhat, type TrangThaiCapNhat } from "./CapNhat";

export function HopGioiThieu({ cn, onDong, onBaoLoi }: { cn: TrangThaiCapNhat; onDong(): void; onBaoLoi?(): void }) {
  const dong = () => !cn.dangTai && onDong();
  return (
    <Hop tieuDe="Giới thiệu phần mềm" rong={640} onDong={dong} chan={<>{onBaoLoi && <button onClick={onBaoLoi} disabled={cn.dangTai} data-nut="bao-loi">Báo lỗi…</button>}<button onClick={dong} disabled={cn.dangTai}>Đóng</button></>}>
      <div className="gt-dau">
        <img className="gt-hinh" src="/bieu-tuong.svg" alt="" />
        <div>
          <b>GIS Sơn La</b>
          <span className="tt">Nhập, đối chiếu, chuyển đổi bản vẽ, tọa độ và bản đồ trên địa bàn tỉnh Sơn La</span>
        </div>
      </div>
      <table className="gt-bang">
        <tbody>
          <tr><th>Phiên bản</th><td>{__PHIEN_BAN__} · ngày {__NGAY_DUNG__}</td></tr>
          <tr><th>Tác giả, bản quyền</th><td><b>Lê Tùng Lâm</b> – Sở Nông nghiệp và Môi trường tỉnh Sơn La</td></tr>
          <tr><th>Liên hệ</th><td>Điện thoại: 0987559092</td></tr>
          <tr><th>Mục đích sử dụng</th><td>Hỗ trợ công tác quản lý đất đai, rừng, quy hoạch và dự án đầu tư: mở và xuất DGN, DXF, DWG, KMZ, MapInfo, Excel; kiểm tra chồng lấn; bóc tách diện tích theo bản đồ rừng, quy hoạch.</td></tr>
        </tbody>
      </table>
      <MucCapNhat cn={cn} />
      <div className="gt-ban-quyen">
        <b>© 2026 Lê Tùng Lâm. All rights reserved.</b>
        <p>Phần mềm được bảo hộ quyền tác giả. Nghiêm cấm sao chép, sửa đổi, phân phối, dịch ngược hoặc khai thác thương mại khi chưa được chủ sở hữu cho phép.</p>
      </div>
      <p className="tt">Dữ liệu dự án lưu và xử lý trên máy này. Phần mềm chỉ kết nối mạng để tải ảnh nền bản đồ, kiểm tra bản mới, và gửi ảnh tới dịch vụ AI khi người dùng chủ động đọc tọa độ từ ảnh.</p>
      <p className="tt">Kết quả đối chiếu, diện tích phụ thuộc bản đồ đầu vào và hệ tọa độ đã chọn; cần kiểm tra với hồ sơ được phê duyệt trước khi sử dụng. Thư viện mã nguồn mở đi kèm giữ giấy phép riêng của từng thư viện.</p>
    </Hop>
  );
}
