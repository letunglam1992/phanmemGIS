# Phần mềm GIS – Bản vẽ, Tọa độ Sơn La

Đọc trước: `docs/README.md` (kiến trúc, trạng thái, hạn chế), `docs/04-bao-tri.md` (quy ước, lưu ý Tauri).

## Lệnh
- `npm run typecheck` · `npm test` (gốc kho) · `cd apps/ban-ve/src-tauri && cargo test`
- `cd apps/ban-ve && npx vite build && npx vite preview --port 4174` để thử giao diện bằng Playwright.

## Quy tắc
- Trao đổi tiếng Việt; trích dẫn đúng Điều/Khoản khi nêu căn cứ; không tự đặt ra tham số, kinh tuyến trục, hệ tọa độ — thiếu thì hỏi người dùng.
- Không sửa tọa độ gốc; chuyển hệ/dịch chuyển tạo lớp mới, có xác nhận. Không gửi dữ liệu hồ sơ ra dịch vụ bên ngoài; không đưa tệp bản đồ/dữ liệu cá nhân thật vào kho.
- Mọi nút xuất tệp dùng `taiXuong` (`apps/ban-ve/src/tai-xuong.ts`).
- Không tuyên bố hỗ trợ định dạng khi chưa kiểm thử; báo rõ đã chạy / đã kiểm thử / hạn chế, cập nhật bảng trạng thái ở `docs/README.md`.
- `src-tauri/Cargo.lock` ghim tauri 2.12.0 / tauri-macros 2.7.0 / tauri-build 2.7.0 — không `cargo update` tràn.
- Đổi phiên bản: `apps/ban-ve/package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`.
