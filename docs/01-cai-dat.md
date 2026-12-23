# Cài đặt

## Bản cài Windows
1. Tải bộ cài `GIS-Son-La_x.y.z_x64-setup.exe` ở mục Artifacts của quy trình CI **"Kiểm thử và đóng gói Windows"** (`.github/workflows/build-windows.yml`) → `gis-son-la-windows-setup`.
2. Chạy bộ cài (cài cho người dùng hiện tại, không cần quyền quản trị). WebView2 có sẵn trên Windows 10/11; thiếu thì bộ cài tự tải.
3. Tệp dự án `.bvtd` được gắn với phần mềm: nhấp đúp để mở.

## Mở/xuất DWG: không cần cài thêm
Phần mềm đọc và ghi DWG (AutoCAD 2000–2018) trực tiếp bằng thư viện mã nguồn mở acad-ts (MIT), chạy được cả bản cài lẫn bản trình duyệt — **không cần ODA File Converter**.
DWG cũ hơn AutoCAD 2000 (R14 trở về trước) hoặc tệp hỏng/mã hóa: phần mềm báo lỗi và hướng dẫn lưu sang DXF trong phần mềm CAD.

## Google Earth Pro (tùy chọn)
Nút "Google Earth Pro" xuất KMZ các lớp đang hiện vào thư mục tạm rồi mở bằng ứng dụng gắn với `.kmz` (Google Earth Pro nếu đã cài). Bản đồ trực tiếp trong phần mềm không cần Google Earth.

## Nền bản đồ
Ảnh vệ tinh (Esri World Imagery), địa hình (Esri World Topo), OpenStreetMap: cần Internet, miễn phí, không khóa API. Ngoại tuyến chọn "Không nền".  Hoặc tải gói ảnh nền ngoại tuyến một lần (hướng dẫn mục Địa hình 3D).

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
