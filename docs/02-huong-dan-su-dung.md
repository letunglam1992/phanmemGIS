# Hướng dẫn sử dụng

Màn hình: **thanh công cụ** (trên) · **bảng lớp** (trái) · **bản đồ** (giữa) · **bảng tọa độ / thuộc tính / kết quả / nhật ký** (dưới) · **thanh trạng thái** (tọa độ con trỏ, tỷ lệ, số lớp).

## 1. Chọn hệ làm việc của dự án
Bảng trái → "Hệ làm việc của dự án". Dùng để phân tích các lớp khác hệ, hiện X/Y con trỏ, tìm theo X/Y, đo trên mặt phẳng.
VN-2000: chọn múi 3°/6° và **kinh tuyến trục của tỉnh** — phần mềm không tự chọn. Nút tham khảo "Sơn La" (104°) điền sẵn theo Thông tư 973/2001/TT-TCĐC (người dùng vẫn bấm chọn).
Tham số chuyển VN-2000 ↔ WGS-84: mặc định 7 tham số theo Quyết định 05/2007/QĐ-BTNMT; có thể nhập 7 tham số riêng hoặc chuỗi PROJ.

## 2. Mở dữ liệu (Ctrl+O hoặc kéo thả)
| Loại | Cách mở | Ghi chú |
|---|---|---|
| DGN (V7/V8), DXF | Mở tệp → khai báo hệ tọa độ của bản vẽ | Bản vẽ CAD không lưu hệ; phải khai báo mới đưa lên ảnh vệ tinh được. Có thể tách lớp theo Level/Layer, bỏ chữ |
| DWG | Mở tệp (bản cài, cần ODA File Converter) | Phần mềm chuyển DWG → DXF tạm rồi đọc |
| KML/KMZ | Mở tệp | Luôn là WGS-84 |
| MapInfo TAB (bản đồ rừng…) | **Chọn cùng lúc** `.tab`, `.map`, `.dat`, `.id` (và `.ind` nếu có) | Hệ tọa độ đọc từ CoordSys, có thể sửa; chọn bảng mã chữ (UTF-8, TCVN3, Windows-1258) và xem trước tên thuộc tính; chọn cột làm nhãn |
| MapInfo MIF/MID | Chọn cùng lúc `.mif` và `.mid` | Như trên |
| TAB ảnh quét | Chọn `.tab` cùng tệp ảnh | Nắn theo điểm khống chế trong TAB |
| Shapefile | Chọn `.shp`, `.shx`, `.dbf` (+ `.prj`, `.cpg`) | |
| GeoPackage, GeoJSON | Mở tệp | |
| Excel, CSV, TXT | Mở tệp → chọn sheet, dòng tiêu đề, cột X/Y/tên/STT, thứ tự trục, loại đối tượng, hệ | Nhận số kiểu Việt (1.234,56) và quốc tế; xem trước, đánh dấu dòng trống/sai/thiếu/trùng |
| Ảnh PNG/JPG/TIFF | GeoTIFF, ảnh kèm world file: tự định vị. Ảnh thường: nắn bằng điểm khống chế (bấm điểm trên ảnh, nhập E/N), xem sai số RMSE; ảnh có GPS EXIF: tạo điểm; ảnh chụp bảng tọa độ: nhận dạng chữ (OCR) | Không bao giờ đoán vị trí ảnh |
| Dự án `.bvtd` | Mở tệp | |

Nhập tay: "Nhập tọa độ" → gõ hoặc dán các dòng `tên X Y`.

## 3. Bảng lớp
Mỗi lớp: hiện/ẩn, màu, độ đục nét/nền, độ dày, kiểu nét, nhãn, phóng tới, hệ tọa độ, dịch chuyển (tạo lớp mới, phải xác nhận), lên/xuống, xóa (hỏi lại). Nhãn đỏ "chưa hệ" = lớp chưa khai báo hệ, chưa hiển thị trên bản đồ.

## 4. Bản đồ
Công cụ: chọn (xem thuộc tính), đo dài, đo diện tích, vẽ điểm/đường/vùng, khoanh vùng phân tích. Nền: ảnh vệ tinh / địa hình / OSM / không nền. 2D ↔ 3D, phóng toàn bộ, lưu ảnh PNG, ô tìm (vĩ độ, kinh độ hoặc X Y theo hệ làm việc).
Đo đạc tính trên mặt phẳng của hệ làm việc (nếu đã chọn), nếu không tính trắc địa trên mặt cầu — kết quả ghi rõ cách tính.

## 5. Bảng tọa độ
Sửa trực tiếp X/Y từng đỉnh (ghi nhật ký, hoàn tác được), thêm điểm, xóa đối tượng, xuất Excel.

## 6. So sánh bản vẽ / Kiểm tra chồng lấn
Phạm vi: tất cả lớp, hai bản vẽ, các lớp chọn, trong cùng lớp, vùng khoanh trên bản đồ. Ngưỡng dung sai (m), bỏ qua loại đối tượng.
Kết quả (phép toán hình học JSTS trên hệ làm việc): chồng lấn một phần (diện tích, tỷ lệ), nằm trọn trong, trùng ranh (chiều dài), chạm góc, đường cắt/đi qua vùng, điểm trùng/sát, khoảng cách nhỏ hơn dung sai.
Bấm dòng kết quả để tô sáng và phóng tới; lọc theo loại; xuất Excel/PDF (kèm ảnh bản đồ).

## 7. Chuyển hệ tọa độ
"Chuyển hệ tọa độ" với lớp đang chọn: **Khai báo** (lớp đã ở hệ đó, không đổi số) hoặc **Chuyển** (tạo lớp mới đã đổi tọa độ), có bảng trước/sau và cảnh báo bất thường (điểm lệch xa, ra ngoài Việt Nam).

## 8. Xuất
- **Xuất CAD**: DGN (MicroStation V7), DXF (R12), DWG (qua ODA). Chọn lớp, Level DGN, giữ hệ gốc hoặc chuyển sang hệ chọn, chiều cao chữ, cỡ ký hiệu, bỏ dấu tiếng Việt, một tệp hay mỗi lớp một tệp.
- **Xuất KML/KMZ**: kiểu nét, màu, độ đục theo lớp; tùy chọn mở bằng Google Earth Pro.
- **Lưu dự án** (Ctrl+S) `.bvtd`; hoàn tác Ctrl+Z, làm lại Ctrl+Y.

Bản cài: mọi lệnh xuất mở hộp thoại chọn nơi lưu — không ghi đè tệp gốc nếu không xác nhận.
