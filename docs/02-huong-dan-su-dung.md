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

## 6a. Quản lý bản đồ rừng MapInfo (nút "Bản đồ rừng MapInfo")
Module xử lý bộ bản đồ rừng MapInfo (TAB native kèm DAT/MAP/ID/IND, WOR) — kể cả bảng toàn tỉnh hàng trăm nghìn lô.
Tệp chỉ được đọc, không sửa; bảng thuộc tính đọc ở luồng nền, hình học đọc qua GDAL (luồng riêng) thẳng từ tệp gốc.

1. **Mở thư mục dữ liệu**: chọn cả thư mục (hoặc tệp lẻ); phần mềm liệt kê các bảng (số bản ghi, dung lượng, tệp đi kèm) và tệp WOR.
   Chọn bảng mã chữ (TCVN3/Windows-1258/UTF-8). Có **bộ dữ liệu mẫu tự tạo** (34 lô, nhiều tình huống lỗi) để thử ngay.
2. **Phân tích tự động**: bảng phân tích 10 mục (bản ghi, đã xóa, hệ tọa độ trong tệp, trường, gợi ý trường quy hoạch 03 loại rừng,
   hiện trạng, nguồn gốc, diện tích…). Trường được gợi ý theo giá trị và theo chuyên đề tô màu trong WOR — **không giả định tên trường**.
   Người dùng khai báo mã (vd. `2` hoặc `1-61`) và **tích xác nhận** trước khi tách lớp; ghi căn cứ xác nhận.
   Hệ tọa độ: đọc CoordSys từ .MAP; nếu không nhận dạng được (vd. Transverse Mercator khai datum WGS 84 không kèm tham số) phải chọn hệ.
3. **Bảng thuộc tính, tìm lô**: thống kê giá trị từng trường; tìm theo tiểu khu/khoảnh/lô/xã, nạp lô tìm được lên bản đồ.
4. **Tách 03 loại rừng**: A1 đặc dụng, A2 phòng hộ, A3 sản xuất, ngoài quy hoạch, chờ kiểm tra — số lô, diện tích (ha), %;
   kiểm tra cân đối (không sót, không trùng); biến động giữa hai trường quy hoạch; theo huyện.
5. **Tách rừng tự nhiên / trồng**: B1, B2, đất chưa có rừng, chờ kiểm tra; bảng chéo quy hoạch × hiện trạng.
6. **Xuất GeoPackage**: một tệp nhiều lớp (A1–A3, B1–B2, chờ kiểm tra, lỗi hình học, lớp gốc tổng hợp); giữ toàn bộ thuộc tính,
   không làm tròn tọa độ; thêm `ma_doi_tuong`, `nguon_tep`, `nguon_stt` (ROWID MapInfo), `lop_tach`; gán hệ đã xác nhận (không đổi tọa độ).
7. **Đưa lên bản đồ chính**: chọn lớp, màu; có thể đơn giản hóa hình **chỉ để hiển thị** (mặc định 5 m) cho bảng lớn — số liệu, tệp xuất
   luôn dùng hình gốc. Gỡ lớp ở danh sách lớp bên trái không xóa tệp.
8. **Kiểm tra hình học, chồng lấn**: GEOS kiểm tra vùng không hợp lệ, vùng nhỏ hơn ngưỡng (mảnh vụn), lệch diện tích thuộc tính/hình học
   (ngưỡng do người dùng đặt); chồng lấn hình gốc theo vùng khoanh (mở công cụ Kiểm tra chồng lấn với các lớp vừa nạp).
9. **Tách gói theo xã** (cho bảng toàn tỉnh nặng): chọn trường đơn vị (mặc định `maxa`) và trường tên → *Liệt kê đơn vị* →
   *Chọn thư mục và tách*. Mỗi xã một tệp `.gpkg` (lớp `lo_rung`: hình gốc, FID = `nguon_stt`, các trường số; bảng `thuoc_tinh`:
   mọi trường gốc, chữ tiếng Việt đúng mã, `ma_doi_tuong`, `nhom_3lr`, `nhom_hien_trang`; nối hai bảng theo `nguon_stt`) và tệp
   `chi-muc-goi-rung.json`. Nên chọn thư mục trống; có tệp trùng tên thì phần mềm hỏi trước khi ghi đè.
   **Gộp theo xã mới**: dán bảng ghép, mỗi dòng `mã xã cũ ; tên xã mới` (hoặc nạp .csv/.txt). Phần mềm không tự suy ra địa giới mới;
   mã chưa có trong bảng ghép giữ thành gói riêng và được liệt kê. Xã cũ bị chia cho nhiều xã mới thì không ghép theo mã được.
   **Theo ranh giới (GeoJSON)**: chọn *Theo ranh giới*, nạp tệp ranh giới đơn vị mới (RFC 7946: kinh độ, vĩ độ WGS-84; tệp khai
   `crs` khác thì bị từ chối), chọn trường tên/mã, quy tắc gán → *Gán lô theo ranh giới* (bảng toàn tỉnh ~4–5 phút) → *Chọn thư mục
   và tách*. Ranh được chuyển sang hệ của bảng (hệ đã xác nhận ở bước 3, 7 tham số QĐ 05/2007) để so với lô. Lô được gán **nguyên lô**
   (hình gốc không cắt, mỗi lô thuộc đúng một gói): mặc định vào đơn vị có diện tích giao lớn nhất (GEOS); quy tắc khác: đơn vị chứa
   điểm đại diện của lô. Lô không giao đơn vị nào → gói `ngoai-ranh`. Bảng `thuoc_tinh` có thêm `don_vi_moi`, `ma_don_vi_moi`,
   `ty_le_ngoai_dv` (% diện tích lô nằm ngoài đơn vị được gán), `so_don_vi_giao`; chỉ mục gói có bảng chéo mã cũ → đơn vị mới.
   Lô tự cắt chỉ được chỉnh tạm để tính diện tích giao (ghép 2 chiều `ST_Buffer(…,0)`), hình trong gói vẫn là hình gốc.
10. **Mở gói, bật/tắt xã**: chọn thư mục gói (không cần mở lại bảng gốc); chọn nhóm lớp (A1–A3, B1–B2…), tick xã cần dùng →
   lớp của xã đó lên bản đồ; bỏ tick → gỡ khỏi bản đồ (tệp gói giữ nguyên). Tìm xã theo tên, huyện, mã.

**Xuất báo cáo Excel**: cấu trúc dữ liệu, 03 loại rừng, hiện trạng, bảng chéo, biến động, theo huyện, danh sách cần kiểm tra,
đối chiếu diện tích. Báo cáo chỉ thống kê số liệu, **không kết luận vi phạm pháp luật**.

## 7. Chuyển hệ tọa độ
"Chuyển hệ tọa độ" với lớp đang chọn: **Khai báo** (lớp đã ở hệ đó, không đổi số) hoặc **Chuyển** (tạo lớp mới đã đổi tọa độ), có bảng trước/sau và cảnh báo bất thường (điểm lệch xa, ra ngoài Việt Nam).

## 8. Xuất
- **Xuất CAD**: DGN (MicroStation V7), DXF (R12), DWG (qua ODA). Chọn lớp, Level DGN, giữ hệ gốc hoặc chuyển sang hệ chọn, chiều cao chữ, cỡ ký hiệu, bỏ dấu tiếng Việt, một tệp hay mỗi lớp một tệp.
- **Xuất KML/KMZ**: kiểu nét, màu, độ đục theo lớp; tùy chọn mở bằng Google Earth Pro.
- **Lưu dự án** (Ctrl+S) `.bvtd`; hoàn tác Ctrl+Z, làm lại Ctrl+Y.

Bản cài: mọi lệnh xuất mở hộp thoại chọn nơi lưu — không ghi đè tệp gốc nếu không xác nhận.
