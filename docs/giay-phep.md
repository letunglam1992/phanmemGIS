# Giấy phép

Mã nguồn phần mềm: bản quyền Lê Tùng Lâm – Sở Nông nghiệp và Môi trường tỉnh Sơn La (như phần mềm GPMB).

## Thư viện đóng gói kèm
| Thư viện | Phiên bản | Giấy phép | Dùng cho |
|---|---|---|---|
| React, React DOM | 18.3.1 | MIT | Giao diện |
| OpenLayers (ol) | 10.11.0 | BSD-2-Clause | Bản đồ 2D |
| Terrain Tiles (dữ liệu độ cao, tải khi xem) | – | Dữ liệu mở, ghi nguồn: Tilezen/Mapzen, SRTM (NASA/USGS) và các nguồn khác | Địa hình 3D; không đóng kèm |
| CesiumJS | 1.148.1 | Apache-2.0 | Địa cầu 3D (không dùng Cesium ion) |
| proj4js | 2.23.0 | MIT | Chuyển hệ tọa độ |
| JSTS | 2.12.1 | EDL-1.0 hoặc EPL-1.0 | Phép toán hình học (chồng lấn) |
| gdal3.js (GDAL biên dịch WebAssembly) | 2.8.1 | LGPL-2.1-or-later (GDAL: MIT) | MapInfo TAB, Shapefile, GPKG, GeoJSON. Nạp động như thư viện riêng (`/gdal/`), không sửa đổi — người dùng có thể thay tệp gdal3.js bằng bản khác theo LGPL |
| SQLite (@sqlite.org/sqlite-wasm) | 3.55.0-build1 | Apache-2.0 (SQLite: phạm vi công cộng) | Ghi GeoPackage |
| Tệp mẫu DGN V7 (seed_2d.dgn) của GDAL | — | MIT | Khung tệp DGN khi xuất |
| exceljs | 4.4.0 | MIT | Excel |
| pdf-lib, @pdf-lib/fontkit | 1.17.1 / 1.1.1 | MIT | PDF |
| pdfjs-dist | 4.10.38 | Apache-2.0 | Đọc chữ trong PDF khi kiểm hồ sơ |
| fflate | 0.8.3 | MIT | KMZ (zip) |
| geotiff.js | — | MIT | GeoTIFF |
| exifr | 7.1.3 | MIT | GPS trong ảnh |
| tesseract.js, dữ liệu tiếng Việt | 7.0.0 / 1.0.0 | Apache-2.0 / MIT (gói) | Nhận dạng chữ (OCR), chạy trên máy |
| @xmldom/xmldom | 0.8.15 | MIT | Đọc KML |
| Tauri, @tauri-apps/api, rfd | 2.12.0 | MIT hoặc Apache-2.0 / MIT | Vỏ ứng dụng Windows |
| Be Vietnam Pro, Liberation Serif | — | SIL OFL 1.1 | Phông giao diện, phông PDF |
| packages/gis (đọc DGN/DXF/DWG) | — | Cùng tác giả (lấy từ kho phanmemGPMB) | Đọc bản vẽ |

## Phần mềm ngoài, người dùng tự cài (không đóng gói)
- **ODA File Converter** (Open Design Alliance): miễn phí, giấy phép riêng của ODA; dùng để chuyển DWG ↔ DXF. Phần mềm chỉ gọi tệp chạy đã cài.
- **Google Earth Pro**: miễn phí, điều khoản của Google; chỉ mở tệp KMZ do phần mềm xuất.

## Nền bản đồ trực tuyến (không trả phí, không khóa API)
- Esri World Imagery, World Topographic Map: theo điều khoản sử dụng của Esri; ghi nguồn hiển thị trên bản đồ.
- OpenStreetMap: dữ liệu ODbL, tuân thủ chính sách sử dụng ô bản đồ của OSMF (không tải hàng loạt). Ghi "© Những người đóng góp OpenStreetMap".
Nếu đơn vị cần dùng nhiều/thương mại, nên chuyển sang nguồn nền được cấp phép (cấu hình trong `NGUON_NEN`).

## Ảnh nền ngoại tuyến (gói `.gisnen`)
- Ảnh: "Contains modified Copernicus Sentinel data 2025-2026", dùng tự do theo điều khoản dữ liệu Copernicus Sentinel, kèm ghi nguồn; lấy từ kho mở `sentinel-cogs` trên AWS.
- Độ cao: Terrain Tiles (Tilezen/Mapzen, AWS Open Data), nguồn SRTM và các nguồn mở khác; ghi nguồn trên màn hình 3D.
- Không lưu ô ảnh Esri, OpenStreetMap để dùng ngoại tuyến.
