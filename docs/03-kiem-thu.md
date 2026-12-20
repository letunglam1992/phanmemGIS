# Kiểm thử

## Tự động (vitest, `npm -w @gpmb/ban-ve test`): 92 kiểm thử
| Tệp | Nội dung |
|---|---|
| he-toa-do.test.ts | VN-2000 ↔ WGS-84 (7 tham số QĐ 05/2007), UTM, khứ hồi, chuỗi PROJ |
| nhap.test.ts | CSV/TXT/Excel, số kiểu Việt/quốc tế, dòng lỗi/trùng, KML/KMZ |
| anh.test.ts | world file, GeoTIFF, Helmert/affine, RMSE |
| mapinfo.test.ts | CoordSys, MIF/MID (vùng có lỗ, TCVN3), TAB gốc qua gdal3.js — diện tích khớp đáp án đọc bằng GDAL/pyogrio (`test/mau/mapinfo/dap-an.json`), ghép tệp đi kèm |
| xuat-cad.test.ts | DXF/DGN ghi rồi đọc lại bằng packages/gis (tọa độ, điểm, chữ, Level), gán nhãn từ chữ |
| chong-lan.test.ts | 20 tình huống hình học: chồng một phần, nằm trong, trùng ranh 60,00 m, chạm góc, cắt, điểm sát, khác hệ |
| bao-cao.test.ts, du-an.test.ts | Excel/PDF, tệp dự án, hoàn tác |
| rung.test.ts | Module rừng trên bộ mẫu tự tạo (34 lô): đọc .DAT native, nhận diện trường, phân loại A/B, lỗi mã/diện tích, WOR, GPKG nhiều lớp, GEOS; tách gói theo xã (liệt kê, bảng ghép, .gpkg hình + `thuoc_tinh`, đọc lại theo nhóm), bộ lọc `-spat` còn dính và `datLaiBoLoc` |

## Đối chiếu bằng công cụ độc lập (đã làm khi xây dựng)
- DGN xuất ra đọc bằng GDAL/OGR (driver DGN, qua pyogrio): đủ 31 đối tượng, diện tích vùng đúng.
- KMZ xuất ra đọc lại đúng lớp, tọa độ.
- Giao diện (Playwright, Chromium): mở DGN, DXF, MIF/MID, KMZ mẫu → khai báo hệ → kiểm tra chồng lấn (18 kết quả) → xuất Excel, PDF, DGN, KMZ, `.bvtd` (kiểm tra chữ ký tệp) → địa cầu 3D; không lỗi trang.
- Vỏ Rust: `cargo test` (tên tệp an toàn, tham số ODA).

## Bản đồ rừng thật toàn tỉnh (chỉ kiểm tại máy xây dựng, không đưa dữ liệu vào kho)
Bộ "Ban do 3 loai rung" (SONLA_RUNG: 304 811 bản ghi, 300 347 hợp lệ; .MAP 552 MB, .DAT 241 MB), Playwright + Chromium, bản dựng `vite build`:
- Phân tích 27 s, phân loại 2 s; A1 8 602 / A2 54 635 / A3 87 909 / ngoài QH 149 201 lô — khớp đếm độc lập bằng Python đọc .DAT.
- GPKG A1 (100 MB) 18 s; kiểm tra hình học cả bảng ~60 s (2 405 vùng không hợp lệ); báo cáo Excel; bộ nhớ trình duyệt 1,4–3,9 GB.
- Tách 204 gói theo `maxa`: ~4 phút, 1,6 GB; kiểm độc lập bằng sqlite3: 300 347 hình = 300 347 dòng thuộc tính, nối đủ theo
  `nguon_stt`, tổng từng nhóm A/B khớp phân loại, chữ tiếng Việt đúng; mở gói, bật 2 xã, tắt 1 xã đúng lớp trên bản đồ; không lỗi trang.

## Chưa kiểm thử được
MicroStation, AutoCAD, ODA File Converter, Google Earth Pro (không có trong môi trường xây dựng); nền ảnh vệ tinh (môi trường chặn máy chủ ảnh); bản cài Windows chạy thật (CSP với Cesium/gdal3.js) — kiểm khi cài bộ cài từ CI.

## Dữ liệu mẫu (`apps/ban-ve/mau/`, tổng hợp, không phải dữ liệu thật)
Sinh lại: `npm -w @gpmb/ban-ve run mau`. Gồm `ranh-du-an.dgn` (không đưa vào kho vì `.gitignore` chặn `*.dgn` — chạy lệnh để sinh), `thua-dat.dxf`, `rung.mif/.mid`, `diem-gps.kmz`, `toa-do-moc.csv`;
VN-2000 KTT 104°, quanh X 2 356 000 / Y 432 000. Tình huống: chồng một phần, nằm trong, chung cạnh, chạm góc, không giao, điểm GPS sát ranh, khác hệ.
