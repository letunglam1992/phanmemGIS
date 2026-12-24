# Báo cáo kiểm toán và nâng cấp (22/12/2026)

Cách làm: dùng phần mềm trên trình duyệt (Chromium/Playwright), đối chiếu số liệu với công cụ độc lập (shapely/GEOS, pyproj/PROJ, GDAL qua pyogrio). Dữ liệu thử là **dữ liệu tổng hợp** tạo riêng để kiểm, cộng gói rừng thật đã có trên máy xây dựng (không đưa vào kho).

## 1. Điểm mạnh
- Tọa độ gốc không bị sửa; chuyển hệ luôn tạo lớp mới. Không tự đoán hệ tọa độ, kinh tuyến trục, tham số.
- Phép chồng lấn tính bằng hình học thật (JSTS), không so ảnh. 1 264 cặp trùng khớp shapely, lệch diện tích lớn nhất 4,4·10⁻¹¹ m².
- Đọc trực tiếp DGN V7/V8, DWG, DXF, MapInfo, SHP, GPKG, KML; việc nặng chạy ở luồng nền.

## 2. Lỗi phát hiện và đã sửa
| Mức | Lỗi | Nguyên nhân | Cách sửa |
|---|---|---|---|
| Sai số liệu | Vùng tự cắt làm sai/thiếu diện tích chồng lấn | Sửa hình bằng buffer(0) bỏ mất thùy | Dựng lại bằng nút – đa giác hóa – quy tắc chẵn lẻ; nêu tên đối tượng. 300 đa giác ngẫu nhiên so `make_valid`: lệch ≤ 1,4·10⁻¹² m² |
| Sai số liệu | Nhiều vùng cùng chồng một chỗ bị cộng nhiều lần mà không nói rõ | Chỉ cộng theo cặp | Hiện cả "mỗi chỗ tính một lần" và "cộng theo cặp" ở màn hình, Excel, PDF |
| Sai số liệu | Tổng diện tích của vùng tự cắt (hình nơ) bằng 0 | Công thức theo đỉnh triệt tiêu | Bảng dữ liệu, tệp Excel cảnh báo; có công cụ tạo lớp đã sửa |
| Sai tọa độ | Bấm vào rồi rời ô tọa độ làm tròn số còn 3 chữ số | Ô ghi lại giá trị hiển thị | Chỉ ghi khi người dùng thật sự sửa |
| Sai tọa độ | Đổi múi/kinh tuyến trục cùng VN-2000 lệch tới 1,13 mm | Đi vòng qua WGS-84 | Đổi trực tiếp; so pyproj ≤ 4,1·10⁻⁹ m |
| Mất dữ liệu | Tệp DXF, KML, DWG cắt cụt mở ra không báo thiếu | Bộ đọc bỏ qua lỗi | Báo "có thể THIẾU đối tượng" hoặc từ chối, bằng tiếng Việt |
| Mất dữ liệu | Điểm (POINT) trong DXF/DWG bị bỏ âm thầm | Chưa hỗ trợ và không đếm | Đọc thành đối tượng điểm (trừ lớp DEFPOINTS) |
| Sai tọa độ | KML thiếu vĩ độ bị hiểu thành vĩ độ 0; điểm hỏng bị bỏ âm thầm | Chuỗi rỗng đổi thành 0 | Bỏ đỉnh hỏng và báo số đỉnh |
| Mất dữ liệu | Mở dự án mới ghi đè bản tự lưu cũ; đầy bộ nhớ không báo | Một bản tự lưu duy nhất | Hai bản tự lưu, dấu "● chưa lưu", báo khi không tự lưu được |
| Hỏng chức năng | GeoPackage có tên trường tiếng Việt không mở được | GDAL ghi MIF từ chối tên trường | Đặt tên tạm rồi trả lại tên gốc |
| Nhầm hệ | Tệp EPSG:3405 bị nhận thành hệ khác | Hệ bị đổi khi qua MIF | Đọc WKT của tệp gốc |
| Hiển thị | Phạm vi khoanh vẽ sai chỗ; thanh công cụ tràn ở 1 440 px; 3D mở ra chỉ thấy một chấm | | Đã sửa; thanh công cụ không tràn từ 1 280 đến 1 920 px |

## 2b. Lỗi phát hiện khi rà soát lại sau bản 1.0.7
| Lỗi | Hậu quả | Đã sửa |
|---|---|---|
| Kiểm tra chồng lấn nhận cặp theo mã đối tượng, không kèm lớp | Có từ hai lớp chép của nhau: bỏ sót cặp chồng lấn, đếm thiếu đối tượng | Nhận cặp theo từng đối tượng của từng lớp |
| Hai đường cắt chéo (dưới khoảng 80°) bị xếp là "trùng / gần trùng" | Sai loại kết quả | Có giao cắt thì chỉ là gần trùng khi có đoạn đi sát nhau dài hơn 20 lần ngưỡng |
| Hiện trạng: hai bản đồ lọc từ cùng một gói, gói không có số thứ tự gốc, dùng lẫn diện tích phủ | Sai diện tích "không có dữ liệu" | Số thứ tự lô lấy trước khi lọc |
| Gõ tên, kéo thanh trượt: mỗi phím là một bước hoàn tác | Mất hết các bước hoàn tác trước đó | Việc liền nhau dưới 1,5 giây là một bước |
| Ctrl+Z, Ctrl+N, Ctrl+O chạy cả khi hộp thoại đang mở | Đổi dự án phía sau mà không thấy | Chặn khi có hộp thoại; đang vẽ dở thì Ctrl+Z bỏ điểm vừa bấm |
| Không bắt điểm vào hình vừa vẽ, vẫn bắt vào lớp vừa ẩn | Hở ranh khi vẽ tiếp | Cập nhật ngay theo lớp |
| Esc trong hộp đang xuất không dừng việc xuất | Hộp lưu tệp bật ra sau khi đã đóng | Esc dừng đúng việc đang chạy |
| Ở chế độ 3D: phóng tới lớp, đối tượng, kết quả không bay đúng chỗ; báo cáo PDF chụp bản đồ 2D đang ẩn | Không dùng được khi xem 3D | Bay đúng nơi, chụp đúng màn đang xem |
| Số "1.234.567" trong bảng, Excel không được nhận là số | Thiếu khi cộng tổng | Nhận là số khi có từ hai dấu phân nhóm |
| Dời đỉnh trùng đỉnh kề, bấm hai lần khi vẽ: để lại đỉnh trùng | Lỗi hình khi xuất, kiểm tra | Nhập làm một; không cho vùng còn dưới 3 đỉnh |
| Xuất bảng tọa độ ra Excel khi hai lớp trùng tên (hoặc trùng 31 ký tự đầu, có dấu nháy ở đầu, cuối) | Báo lỗi, không ra tệp | Tên trang tự thêm số thứ tự |
| Chữ lẫn ký tự điều khiển từ bản vẽ CAD | KML/KMZ có thể bị Google Earth từ chối | Lọc ký tự khi ghi |
| Bấm Hủy ở hộp lưu khi xuất làm mất thiết lập; mở dự án kèm tệp khác thì tệp khác bị bỏ qua không báo; ghi lỗi để lại tệp tạm | Khó chịu, khó hiểu | Giữ hộp xuất; báo tên tệp chưa mở; dọn tệp tạm |

## 2c. Lỗi phát hiện khi làm bản 1.0.10
| Lỗi | Hậu quả | Đã sửa |
|---|---|---|
| Vùng MPOLYGON trong DWG bị bỏ, không báo | Một bản vẽ quy hoạch thật thiếu cả 16 627 vùng | Đọc đủ 16 627; loại nào chưa đọc được thì nêu tên, số lượng |
| Bản 1.0.8, 1.0.9: đối tượng điểm không dời được; điểm nằm trùng đỉnh thì chặn dời, xóa đỉnh đó | Không sửa được | Sửa, có kiểm thử giữ lại |
| Khung tên, chú giải ở trang in (Layout) nằm lẫn vào bản đồ quanh gốc 0,0 | "Phóng tới" ra khung hàng nghìn km | Không đưa lên bản đồ, có báo số lượng |
| Lớp hàng triệu đỉnh: bản đồ không tự phóng tới sau khi mở | Tưởng không có dữ liệu | Chờ dựng xong hình rồi phóng tới |

## 3. Chức năng bổ sung
| Chức năng | Kiểm chứng |
|---|---|
| **Kiểm tra lỗi** hình học: tự cắt, trùng, chồng trong lớp, khe hở, đỉnh thừa…; tạo lớp đã sửa | Cặp chồng trong lớp 601 = 601 (shapely) |
| **Xử lý lớp**: cắt, giao, trừ, gộp theo trường, vùng đệm, khép đường thành vùng | So shapely: lệch ≤ 7,7·10⁻⁸ m²; trên giao diện cắt 120 239,09, giao 133 311,71, trừ 243 860,91 m² đều khớp |
| **Bảng dữ liệu**: tìm, lọc, sắp xếp, sửa ô, thống kê, tô màu theo trường, tách lớp, Excel | Số đếm, tổng khớp dữ liệu tạo thử |
| **Xuất GIS**: SHP, GPKG, TAB, GeoJSON | GDAL đọc lại đúng số đối tượng, diện tích, chữ Việt, mã có số 0 đầu, hệ VN-2000 |
| **Bắt điểm** khi vẽ | Trả đúng tọa độ gốc của đỉnh (480030,123456) |

## 4. Tốc độ (Chromium trong máy ảo, lớp 60 025 thửa)
Đọc GPKG 3,9 s; mở bảng 0,2 s; lọc 0,2 s; kiểm tra lỗi 8,1 s; cắt theo 40 ranh 2,1 s. Giao diện đứng lâu nhất 0,43 s.

## 5. Còn hạn chế
**Chưa kiểm thử được ở môi trường này:** AutoCAD, MicroStation, MapInfo, Google Earth thật; bản cài Windows chạy thật với các chức năng mới; ảnh nền Esri (mạng chặn).

**Giới hạn đã biết**
- Trên 30 000 vùng: bỏ qua tìm khe hở. Trên 30 000 phần chồng: không tính "mỗi chỗ một lần".
- Lớp trên 20 000 đối tượng: bắt điểm chỉ trong phần đang nhìn thấy (tối đa 60 000 đỉnh), bảng dữ liệu không tự dò vùng tự cắt (có báo).
- "Toàn bộ 75 xã" chỉ có ở 2D. Bấm xem lô, tính diện tích theo xã và in PDF được; không sửa được hình, bản in dạng ảnh.
- Ảnh nền ngoại tuyến 10 m/điểm, sườn núi dốc phía bắc có bóng tối do nắng mùa đông; dưới 1% diện tích còn mây mỏng.
- 3D: lớp nặng (bản đồ theo xã, lớp từ 50 000 đỉnh trở lên không có chữ) vẽ thành ảnh trải lên mặt đất, không giới hạn số đỉnh. Các lớp còn lại tối đa 3 triệu đỉnh và 15 000 điểm, chữ mỗi lớp; lớp vượt mức thì không vẽ và có báo.
- Vùng nhiều phần nay là một đối tượng; dự án lưu từ bản cũ vẫn giữ cách tách cũ (cột `phan`). DXF/DWG/DGN xuất mỗi vành một đường khép kín vì định dạng ghi ra không có vùng nhiều phần.
- DWG 2004 trở lên bị cắt cụt không nhận ra trước; việc đọc có thể lâu, bấm Hủy.
- Shapefile giới hạn tên trường 10 ký tự; bảng đổi tên ở `ten-truong.txt`.
- Từ bản 1.1, dự án từ khoảng 1 triệu đỉnh lưu dạng BVTD3: bản 1.0 trở về trước không mở được tệp này. Bản 1.1 đọc được BVTD1, BVTD2, BVTD3; dự án nhỏ vẫn ghi BVTD1.
- Bật hình đầy đủ của cả 75 xã (995.063 đối tượng) cần khoảng 6 GB RAM; máy 8 GB nên dừng ở khoảng 50 xã. Phần mềm hỏi trước khi vượt mức.
- GeoPackage ghi thẳng bằng SQLite. Lớp có tên cột trùng cột quản lý (`fid`, `geom`), hai cột chỉ khác chữ hoa thường, hoặc cột toàn giá trị ngày giờ thì cả tệp do GDAL ghi, chậm hơn nhiều với lớp lớn.
- Trang in bỏ đỉnh cách nhau dưới 0,03 mm trên giấy (nhỏ hơn một chấm của máy in 600 dpi). Chỉ ở trang in; các tệp xuất khác giữ đủ đỉnh.
- Gói quy hoạch Khu du lịch quốc gia Mộc Châu: đã bổ sung 440 vùng (khoảng 2 472 ha) đọc từ MPOLYGON, bản vẽ không ghi giai đoạn của các vùng này. Còn khoảng 3 080 ha dải tuyến đường bản vẽ không vẽ vùng đất.
- DXF/DWG chưa đọc: MPOLYGON có cung (DWG), REGION có đường cong tự do, XLINE, RAY, 3DSOLID, WIPEOUT, ảnh nhúng, bảng ACAD_TABLE của DWG 2000 (có liệt kê khi mở). MPOLYGON trong DWG mới đối chiếu với tệp thật định dạng AutoCAD 2010; REGION có cung mới thử bằng mô hình tự dựng. SPLINE chỉ có điểm đi qua được dựng xấp xỉ (có cảnh báo).

## 6. Tự đánh giá
Đủ dùng cho việc nghiệp vụ: đối chiếu ranh dự án với rừng, quy hoạch, thửa đất; kiểm tra và làm sạch bản vẽ; tính, thống kê diện tích; trao đổi dữ liệu CAD–GIS. **Chưa thay thế được QGIS/ArcGIS** ở: biên tập topology dùng chung ranh, phân tích raster/địa hình, cơ sở dữ liệu nhiều người dùng, bình sai trắc địa. Diện tích dùng cho hồ sơ pháp lý vẫn phải đối chiếu với tài liệu đo đạc đã được thẩm định.

Đã làm sau đợt kiểm toán: hỏi lưu khi đóng cửa sổ, trang in bản đồ, báo cáo hiện trạng dự án, vùng nhiều phần, sửa đỉnh trên bản đồ, tách thửa, đọc HATCH/SPLINE/DIMENSION. Đang làm tiếp: đối chiếu hàng loạt, biến động hai thời điểm, dự án rất lớn.
