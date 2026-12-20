# Phần mềm GIS – Bản vẽ, Tọa độ Sơn La

Ứng dụng Windows (Tauri 2) để mở bản vẽ, bản đồ (DGN, DXF, DWG, KML/KMZ, MapInfo TAB/MIF, Shapefile, GeoPackage, Excel/CSV, ảnh),
chồng ghép trên ảnh vệ tinh 2D/3D, kiểm tra chồng lấn bằng phép toán hình học, chuyển hệ VN-2000/WGS-84/UTM, xuất DGN/DXF/DWG/KML/KMZ, báo cáo Excel/PDF.

Tác giả, bản quyền: Lê Tùng Lâm – Sở Nông nghiệp và Môi trường tỉnh Sơn La.

- Tải bộ cài: tab **Actions** → lần chạy mới nhất của "Kiểm thử và đóng gói Windows" → mục **Artifacts** → `ban-ve-toa-do-windows-setup` (cần đăng nhập GitHub).
- Tài liệu: [docs/README.md](docs/README.md) — cài đặt, hướng dẫn sử dụng, kiểm thử, bảo trì, giấy phép, hạn chế.

```bash
npm ci
```
```bash
npm run typecheck && npm test
```
```bash
npm run dev
```

Cấu trúc: `apps/ban-ve` (ứng dụng: `src/loi` xử lý, `src/giao-dien` React, `src-tauri` vỏ Rust), `packages/gis` (bộ đọc DGN/DXF/DWG, lấy từ kho phanmemGPMB).
