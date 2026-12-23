/** Lỗi khi vẽ giao diện: thay màn hình trắng bằng thông báo, cho lưu tệp báo lỗi và mở lại. */
import { Component, type ReactNode } from "react";
import { ghiLoi } from "../loi/bao-loi";
import { HopBaoLoi } from "./HopBaoLoi";

export class ChanLoi extends Component<{ children: ReactNode }, { loi: boolean; bao: boolean }> {
  state = { loi: false, bao: false };
  static getDerivedStateFromError() {
    return { loi: true };
  }
  componentDidCatch(e: unknown) {
    ghiLoi(e, __PHIEN_BAN__);
  }
  render() {
    if (!this.state.loi) return this.props.children;
    return (
      <div style={{ maxWidth: 560, margin: "12vh auto", padding: 24 }} role="alert" data-chan-loi>
        <h2>Phần mềm gặp lỗi và phải dừng</h2>
        <p>Dự án đang mở có bản tự lưu trong máy. Mở lại phần mềm rồi bấm Khôi phục ở dòng "Có bản tự lưu".</p>
        <div className="hang-nut"><button className="chinh" onClick={() => location.reload()}>Mở lại phần mềm</button><button onClick={() => this.setState({ bao: true })} data-nut="cl-bao-loi">Lưu tệp báo lỗi…</button></div>
        {this.state.bao && <HopBaoLoi nhatKy={[]} trangThai={["Phần mềm dừng do lỗi giao diện"]} onDong={() => this.setState({ bao: false })} />}
      </div>
    );
  }
}
/** Lỗi không được xử lý ở nơi khác: ghi vào máy để kèm tệp báo lỗi. */
export function theoDoiLoi(): void {
  window.addEventListener("error", (e) => /ResizeObserver loop/.test(e.message) || ghiLoi(e.error ?? e.message, __PHIEN_BAN__));
  window.addEventListener("unhandledrejection", (e) => ghiLoi(e.reason, __PHIEN_BAN__));
}
