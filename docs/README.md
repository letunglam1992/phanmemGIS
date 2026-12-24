# GIS Sơn La (apps/ban-ve)

Phần mềm độc lập (Windows, Tauri 2), tách khỏi phần mềm GPMB (kho phanmemGPMB, không phụ thuộc lúc chạy), dùng để:
nhập/trích xuất tọa độ, mở bản vẽ và bản đồ (DGN, DXF, DWG, KML/KMZ, MapInfo TAB/MIF, Shapefile, GeoPackage, Excel/CSV/TXT, ảnh),
chồng ghép lên ảnh vệ tinh 2D/địa cầu 3D, so sánh – kiểm tra chồng lấn bằng phép toán hình học, xuất DGN/DXF/DWG/KML/KMZ, báo cáo Excel/PDF.

| Tài liệu | Nội dung |
|---|---|
| [01-cai-dat.md](01-cai-dat.md) | Cài đặt, DWG, chạy từ mã nguồn |
| [02-huong-dan-su-dung.md](02-huong-dan-su-dung.md) | Hướng dẫn theo từng chức năng |
| [03-kiem-thu.md](03-kiem-thu.md) | Đã kiểm thử gì, bằng cách nào; dữ liệu mẫu |
| [05-bao-cao-kiem-toan.md](05-bao-cao-kiem-toan.md) | Báo cáo kiểm toán, lỗi đã sửa, chức năng bổ sung, hạn chế |
| [04-bao-tri.md](04-bao-tri.md) | Cấu trúc mã, thêm định dạng, nâng phiên bản, lưu ý Tauri |
| [giay-phep.md](giay-phep.md) | Giấy phép thư viện, dịch vụ nền bản đồ |

## Kiến trúc

```
apps/ban-ve/          (packages/gis: bộ đọc DGN V7/V8, DXF, CFB/DWG dùng chung với GPMB)
  src/loi/            xử lý thuần (không phụ thuộc giao diện, kiểm thử bằng vitest)
    kieu.ts           kiểu dữ liệu: Dự án → Lớp → Đối tượng (điểm/đường/vùng/chữ, lỗ, thuộc tính)
    he-toa-do.ts      VN-2000 (kinh tuyến trục theo tỉnh, múi 3°/6°), WGS-84, UTM, chuỗi PROJ — proj4js
    nhap/             bang (CSV/TXT/dán), xls, kml, cad (DGN/DXF qua packages/gis), mapinfo (MIF/MID, TAB ảnh),
                      gdal-mapinfo (TAB gốc, SHP, GPKG, GeoJSON qua gdal3.js), anh (GeoTIFF, world file, EXIF, nắn ảnh), nhom (ghép tệp đi kèm)
    xuat/             dxf (R12), dgn (V7 2D), kml/kmz, bao-cao (Excel/PDF)
    rung/             module bản đồ rừng MapInfo: dat (đọc .TAB/.DAT theo khối), phan-tich (nhận diện trường, phân loại, thống kê),
                      gdal-rung (GPKG, lớp hiển thị, GEOS), wor, nen-rung (luồng nền), bao-cao-rung (Excel)
    phan-tich/        chong-lan (JSTS: giao, trùng ranh, nằm trong, cắt, điểm trùng/sát), chuan-bi (đưa về hệ chung)
    du-an.ts          tệp dự án .bvtd, hoàn tác/làm lại, nhật ký thao tác
  src/nen/            luồng nền (Web Worker): đọc tệp, MIF, chiếu hình, phân tích chồng lấn, bảng rừng — giao diện không treo
  src/giao-dien/      React: thanh công cụ, bảng lớp, BanDo2D (OpenLayers), DiaCau3D (Cesium), bảng dưới, các hộp thoại
  src-tauri/          vỏ Rust: hộp thoại lưu tệp, mở bằng ứng dụng mặc định (Google Earth Pro…), gọi ODA File Converter
  tools/tao-du-lieu-mau.ts   sinh bộ dữ liệu mẫu tổng hợp (mau/)
  tools/tao-mau-rung.mts     sinh bộ bản đồ rừng MapInfo mẫu tự tạo (public/mau-rung/)
  tools/do-tep-nang.ts       đo thời gian/bộ nhớ đọc DGN nặng (tự sinh hoặc GPMB_DGN_NANG)
```

Nguyên tắc dữ liệu: tọa độ gốc giữ nguyên trong lớp; chiếu sang Web Mercator chỉ để hiển thị; chuyển hệ/dịch chuyển tạo **lớp mới**,
có xem trước và xác nhận; không tự gán hệ tọa độ hay kinh tuyến trục — thiếu thì phần mềm hỏi; mọi thao tác ghi nhật ký; tự lưu để khôi phục khi tắt đột ngột.
Mọi xử lý chạy trên máy; chỉ nền bản đồ (Esri/OSM) cần Internet và không gửi dữ liệu hồ sơ đi.

## Trạng thái và hạn chế (trung thực)

| Chức năng | Trạng thái |
|---|---|
| Nhập CSV/TXT/Excel/dán, ảnh GeoTIFF/world file/TAB ảnh, nắn ảnh bằng điểm khống chế, EXIF GPS, OCR bảng tọa độ | Đã chạy, đã kiểm thử tự động |
| Mở DGN V7/V8, DXF; MapInfo MIF/MID, TAB gốc (kèm MAP/DAT/ID); SHP, GPKG, GeoJSON | Đã chạy, đã kiểm thử (đối chiếu diện tích với GDAL/pyogrio) |
| Mở DWG | Đọc trực tiếp AutoCAD 2000–2018 (acad-ts), không cần ODA, cả bản trình duyệt. Đã kiểm: 5 tệp mẫu AutoCAD (ACadSharp, AC1015–AC1032) và 1 tệp DWG thật của người dùng — khớp LibreDWG từng đỉnh (lệch < 1e-9 m). Phần tử chưa hỗ trợ (HATCH, DIMENSION, SPLINE, khối INSERT phức tạp…) bị bỏ qua và liệt kê trong ghi chú |
| Xuất DXF R12, DGN V7 2D | Đã kiểm thử đọc lại bằng packages/gis và GDAL/OGR; **chưa mở thử trong MicroStation/AutoCAD** |
| Xuất DWG | Người dùng đã mở được tệp xuất ra (22/12/2026). Ghi trực tiếp bằng thư viện acad-ts (MIT), **định dạng AutoCAD 2000 (AC1015)** — bản 2004–2018 của acad-ts ghi lỗi cấu trúc (LibreDWG báo CRC sai, AppInfo hỏng; AutoCAD mở ra trống) nên đã gỡ khỏi giao diện; đã kiểm đọc lại bằng acad-ts và LibreDWG `dwgread` (lớp, màu, tọa độ, vùng đóng, chữ tiếng Việt); **chưa mở thử trong AutoCAD** |
| Xuất KML/KMZ | Đã kiểm thử cấu trúc, đọc lại; **chưa mở thử trong Google Earth Pro** |
| Bản đồ 2D/3D, đo, vẽ, tìm tọa độ, chụp ảnh bản đồ | Đã chạy (Playwright). Nền ảnh vệ tinh cần Internet; không nhúng được Google Earth nên địa cầu 3D dùng CesiumJS |
| Phóng sâu ảnh vệ tinh (lấy ô mức thấp phóng to), ảnh theo thời gian (Esri Wayback) | Đã chạy (Playwright, máy chủ ảnh giả lập). **Chưa kiểm với máy chủ Esri thật** (môi trường chặn); địa cầu 3D chưa có hai chức năng này |
| Tọa độ từ ảnh (AI: Apps Script / Gemini / Cloudflare) | Đã chạy (Playwright với phản hồi Gemini giả lập: gửi ảnh, đọc 5 điểm, tạo vùng). **Chưa gọi thật Gemini, Cloudflare, Apps Script** (môi trường chặn); Cloudflare trực tiếp chỉ chạy trong bản cài (lệnh Rust); độ chính xác phụ thuộc AI — phải soát bảng trước khi tạo lớp |
| Kiểm tra chồng lấn, so sánh bản vẽ, báo cáo Excel/PDF | Đã chạy, đã kiểm thử (18 tình huống mẫu) |
| In bản đồ PDF (A4–A0), hiện trạng dự án (Word, Excel) | Đã chạy, đã kiểm thử; diện tích đối chiếu shapely. Word có bản theo mẫu báo cáo của Sở (đã xem bằng LibreOffice, chưa mở bằng Microsoft Word); chưa in ra giấy thật |
| Phiếu vị trí, danh mục dự án, tìm mỏ, sao lưu chuyển máy | Đã chạy, đã kiểm thử tự động và trên giao diện (Chromium) với gói thật; số đo đối chiếu shapely |
| Sơ đồ khu đất (PDF, Word, in hàng loạt), thống kê thu hồi, so hai ranh | Đã chạy, đã kiểm thử tự động và trên giao diện; diện tích đối chiếu shapely. Chưa mở bằng Microsoft Word, chưa thử với bản đồ địa chính thật |
| Vẽ thửa trên ảnh vệ tinh hoặc từ KML Google, xuất tọa độ (Excel, TXT, CSV, DGN, DWG, DXF, KML, KMZ), kèm ảnh vệ tinh của thửa nếu chọn | Đã chạy, đã kiểm thử tự động và trên giao diện (Chromium); phần ảnh thử với máy chủ ảnh giả lập, chưa thử với ảnh Esri thật. **Hạn chế**: độ chính xác theo ảnh, không thay kết quả đo; chưa thử với tệp My Maps thật, chưa mở bằng AutoCAD, MicroStation, chưa chạy trên Windows thật |
| Hướng dẫn từng bước trên màn hình thật, dự án luyện tập, nút ? trong hộp thoại | Đã chạy, đã kiểm thử tự động và trên giao diện |
| Bảng lớp: tìm, chỉ hiện một lớp, nhóm đặt tên, nới rộng; gõ để tìm trong mọi danh sách dài | Đã chạy, đã kiểm thử tự động và trên giao diện |
| Trọn bộ hồ sơ dự án (ZIP hoặc thư mục), mẫu lựa chọn, danh mục tệp | Đã chạy, đã kiểm thử trên giao diện; ghi thư mục chưa thử trên Windows |
| Nhớ đăng nhập trên máy | Đã chạy, đã kiểm thử tự động và trên giao diện |
| Ảnh hiện trường có GPS, phụ lục ảnh | Đã chạy, đã kiểm thử bằng ảnh tự tạo. Chưa thử với ảnh từ điện thoại thật |
| Dự án mở gần đây; mẫu kiểu hiển thị, mẫu khung in | Đã kiểm thử trên giao diện; dự án gần đây mới thử với vỏ Tauri giả lập, lệnh Rust có kiểm thử đơn vị |
| Cột và nhãn, nối Excel, ô tìm theo xã/thửa/tên, mở GPX, hướng dẫn F1 | Đã chạy, đã kiểm thử tự động và trên giao diện (Chromium). GPX chưa thử với tệp từ máy định vị thật |
| Tự nạp gói từ thư mục (Google Drive trên máy) | Đã kiểm với vỏ Tauri giả lập và kiểm thử Rust. **Chưa chạy với ổ Google Drive thật trên Windows** |
| Mở tệp nặng (luồng nền, vẽ theo gói, tự lưu theo gói) | Đã chạy (Playwright, DGN tổng hợp 72 MB / 400 nghìn đối tượng: treo dài nhất ~0,4 s khi mở). Địa cầu 3D bỏ qua lớp > 15 000 đối tượng |
| Bản đồ theo xã (bật QH 3 loại rừng, hiện trạng rừng, hiện trạng rừng 2025, quy hoạch tỉnh, ranh xã theo từng xã từ các gói .gpmbrung) | Đã chạy, đã kiểm thử tự động và trên giao diện (Chromium) với gói thật (300 347 lô; HT 2025 371 358 lô; QH tỉnh 10 380 vùng) — xem 03-kiem-thu. Gói HT 2025, QH tỉnh lưu tọa độ lưới 1 mm (sai số ≤ 0,5 mm). Quy hoạch tỉnh chỉ có các vùng kín của bản vẽ DGN (~30 % diện tích tỉnh), không dựng vùng từ đường nét; màu theo bản vẽ, không tự diễn giải loại đất. **Hạn chế**: giải mã một xã chạy trên luồng chính (1–5 s, xã lớn có thể lâu hơn); địa cầu 3D chưa tô màu theo nhóm; khi bật cả QH và HT, lớp HT thêm vào ở trạng thái ẩn; bản cài Windows chưa chạy thật với gói |
| AI quá tải (503) | Tự thử lại 3 lần, sau đó gợi ý OCR trong máy — đã kiểm bằng máy chủ giả lập |
| Ảnh nền, độ cao ngoại tuyến toàn tỉnh; báo lỗi; đối chiếu chỉ tiêu sử dụng đất | Đã chạy, đã kiểm thử tự động và trên giao diện (Chromium, chặn mạng). **Chưa chạy trên Windows thật** |
| Tra Bảng giá đất tỉnh, dự trù tiền đất theo thửa, xuất Excel, Word | Đã chạy, đã kiểm thử tự động và trên giao diện (Chromium). Danh sách lưu trong dự án, hiện nhãn trên bản đồ, có gợi ý vị trí, mặt tiền để tham khảo; phiếu Word kèm sơ đồ, tọa độ; bản đồ tô màu theo mức giá. **Hạn chế**: vị trí thửa do người dùng xác nhận, hạn mức giao đất ở do người dùng nhập; chưa chạy trên Windows thật |
| Module bản đồ rừng MapInfo | Đã chạy, đã kiểm thử tự động (bộ mẫu) và trên giao diện (Chromium) với bản đồ rừng thật toàn tỉnh (300 347 lô, .MAP 552 MB): 10 bước, kể cả tách 204 gói theo xã cũ, tách theo ranh giới GeoJSON 75 xã/phường mới và bật/tắt xã — xem 03-kiem-thu. **Hạn chế**: chưa có báo cáo PDF kèm bản đồ (dùng báo cáo Excel); nạp cả 150 nghìn lô một lúc lên bản đồ thì kéo bản đồ giật ~1 s (nên dùng gói theo xã); tách theo ranh giới gán nguyên lô (không cắt hình lô theo ranh; lô cắt ranh được đánh dấu tỷ lệ ngoài đơn vị); bản cài Windows chưa chạy thật với bảng này (ghi thư mục qua lệnh Rust mới); xuất GeoPackage cả tỉnh ghi thẳng ra đĩa từ 23/12/2026, mới đo trên Chromium với dữ liệu tự tạo cỡ toàn tỉnh, cần trống ổ đĩa khoảng 2 lần dung lượng tệp xuất |

Hạn chế khác: chữ Unicode trong DGN V7 chưa kiểm trong MicroStation; sai số khứ hồi PROJ khoảng 1 mm; MapInfo hệ NonEarth/Affine hoặc datum lạ phải khai báo hệ bằng tay;
TAB gốc lưu tọa độ nguyên theo độ phân giải của Bounds (sai số theo tệp gốc); CSP của bản cài cho phép `unsafe-eval` (gdal3.js/Cesium cần); trang tham khảo phanmemtrichxuattoado.netlify.app không truy cập được khi xây dựng.
