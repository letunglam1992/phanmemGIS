# Cài đặt

## Bản cài Windows
1. Tải bộ cài `Ban ve Toa do_x.y.z_x64-setup.exe` ở mục Artifacts của quy trình CI **"Bản vẽ – Tọa độ"** (`.github/workflows/build-windows.yml`) → `ban-ve-toa-do-windows-setup`.
2. Chạy bộ cài (cài cho người dùng hiện tại, không cần quyền quản trị). WebView2 có sẵn trên Windows 10/11; thiếu thì bộ cài tự tải.
3. Tệp dự án `.bvtd` được gắn với phần mềm: nhấp đúp để mở.

## Mở/xuất DWG: ODA File Converter (tùy chọn)
DWG là định dạng đóng; phần mềm không tự đọc/ghi DWG mà gọi **ODA File Converter** (Open Design Alliance, miễn phí, người dùng tự cài):
1. Tải tại https://www.opendesign.com/guestfiles/oda_file_converter, cài vào thư mục mặc định `C:\Program Files\ODA\ODAFileConverter x.y.z\`.
2. Phần mềm tự tìm bản mới nhất trong `Program Files\ODA`; cài chỗ khác thì đặt biến môi trường `ODA_FILE_CONVERTER` = đường dẫn đầy đủ tới `ODAFileConverter.exe`.
3. Không có ODA: vẫn mở/xuất DXF, DGN bình thường; nút DWG báo hướng dẫn cài.

## Google Earth Pro (tùy chọn)
Nút "Google Earth Pro" xuất KMZ các lớp đang hiện vào thư mục tạm rồi mở bằng ứng dụng gắn với `.kmz` (Google Earth Pro nếu đã cài). Bản đồ trực tiếp trong phần mềm không cần Google Earth.

## Nền bản đồ
Ảnh vệ tinh (Esri World Imagery), địa hình (Esri World Topo), OpenStreetMap: cần Internet, miễn phí, không khóa API. Ngoại tuyến chọn "Không nền".

## Chạy từ mã nguồn
```bash
npm ci
```
```bash
cd apps/ban-ve && npm run dev
```
Mở http://localhost:5183 (bản trình duyệt: xuất tệp tải về thư mục Tải xuống, không mở được DWG).

Bản Tauri (cần Rust stable; Linux cần `libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev`):
```bash
cd apps/ban-ve && npx tauri dev
```
```bash
cd apps/ban-ve && npx tauri build --bundles nsis
```
