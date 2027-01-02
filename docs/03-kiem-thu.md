# Kiểm thử

## Trần bộ nhớ card và ảnh, bản 1.1.26 (02/01/2027)
- 3D, 10 lớp × 400 vùng, cùng một góc nhìn xiên ở độ cao 350 m: ảnh trên card 185 MB khi mỗi lớp một bộ ô, 64 MB khi gộp 3 nhóm. Ảnh chụp trước và sau khác nhau 0,4% số điểm, chỉ ở mép nét.
- Trần 3D: bản thử đặt trần 60 MB thì giảm chi tiết một bậc còn 46 MB và hiện thông báo. Trần thật 1.200 MB (chế độ nhẹ 400 MB) chưa chạm tới trong phép thử.
- Trần 2D: 12 lớp nặng, màn hình 2560 × 1440 độ nét gấp đôi cần 234 MB, chưa tới trần 600 MB nên vẽ đủ nét; bản thử đặt trần 60 MB thì còn 59 MB.
- Số "ảnh trên card" trong nhật ký của bản 1.1.25 thấp hơn thực tế vì chưa đếm ảnh giữ ở lưới Web Mercator; từ 1.1.26 đã đếm đủ.
- Ảnh thửa: khung luôn 4:3 nên cao nhất 3.000 điểm ảnh; đã có kiểm thử giữ điều này (`test/tran-do-hoa.test.ts`).
- **Chưa kiểm**: card thật (GTX 1660 SUPER, UHD 730), dự án thật nhiều lớp nặng.

## Nhật ký máy, bản 1.1.25 (02/01/2027)
- Chạy phần mềm thật trên Linux (màn hình ảo): tắt ngang bằng lệnh của hệ điều hành thì lần mở sau ghi nhận tắt đột ngột; đóng bằng nút X thì không báo nhầm.
- Chromium giả lập bản cài: ghi tên việc trước khi chạy, 3D 5 giây một dòng, đứng yên thì thôi, tệp báo lỗi có kèm nhật ký, không lộ tên tệp, tên lớp.
- `test/nhat-ky-may.test.ts` (6 kiểm thử), Rust `nhat_ky.rs` (4): hai cửa sổ cùng chạy không báo nhầm nhau, mỗi lần sập chỉ báo một lần, tệp không quá 1 MB.
- **Chưa kiểm**: sập máy, mất điện thật trên Windows; Windows tắt khi phần mềm còn mở; đóng để cài bản cập nhật.

## Giảm tải card đồ họa, quét không treo máy, bản 1.1.24 (02/01/2027)
- Nguyên nhân quét làm cạn RAM: một vùng hỏng trong gói quy hoạch tỉnh (số thứ tự 38165, 9.579 đỉnh, tự cắt 480.114 chỗ) làm phép dựng lại hình phình tới nhiều GB. Nay đếm trước số chỗ tự cắt, trên 20.000 thì bỏ và báo.
- Quét cả một phường với gói quy hoạch tỉnh: trước trên 75 giây (chưa xong) và 3,5 GB; nay 1,1 đến 1,4 giây, khoảng 240 MB. Gói rừng: 14 giây.
- So số cũ với số mới trên gói thật, 144 ranh ngẫu nhiên, 564 dòng loại đất: không dòng nào lệch quá 0,07 m². Hiện trạng dự án và Kiểm tra vị trí, ranh 2.509 ha, 2.000 đỉnh: số giống hệt bản cũ.
- 3D trong Chromium (không có card thật): đứng yên thì số lệnh vẽ từ 38 mỗi giây còn 0; ẩn cửa sổ thì ngừng; đổi lớp, kéo thì vẽ lại; chụp ảnh không trống; giả lập card ngắt thì về 2D, báo tiếng Việt, mở lại 3D được. Chạy cả khi bật và tắt Chế độ đồ họa nhẹ.
- `test/hinh-roi.test.ts` (8 kiểm thử), `test/tep-hong.test.ts` (3), Rust `may.rs` (bộ nhớ máy, chế độ của cửa sổ thứ hai, khóa tệp trên Windows).
- **Chưa kiểm**: máy Windows có hai card thật; tác dụng của tham số `--force_low_power_gpu` với WebView2; cầu chì RAM khi máy thật sự cạn bộ nhớ (chỉ kiểm phần quyết định bằng số giả định và lệnh đọc bộ nhớ).

## Nhóm bản đồ ở hộp Bản đồ theo xã, bản 1.1.23 (02/01/2027)
- Thử trong Chromium với 15 gói (11 gói dựng riêng để thử, đặt tên "Quy hoạch chung xã …"): tự gom, gói nạp sau tự vào nhóm, tích và bỏ cả nhóm một lần, tạo nhóm, chuyển gói giữa hai nhóm, hủy, xóa nhóm, mở lại phần mềm vẫn còn nhóm. Kịch bản nhóm phân khu cũ vẫn đạt.
- **Hạn chế**: chưa thử với các gói quy hoạch chung thật của người dùng và trên Windows thật.

## Đối chiếu vùng biến động, ghi chú thực địa trên điện thoại, bản 1.1.21 (02/01/2027)
- Đối chiếu, chạy thật: xã Mường La, 2023 so với 2026, 679 vùng, hai gói (rừng, quy hoạch tỉnh): 55 giây rồi còn 19 giây sau khi chia vùng nhiều đỉnh thành ô nhỏ. So cách mới với cách cũ trên đủ 679 vùng: 2.245 số, lệch nhiều nhất 0,00000003 m², không khác loại nào.
- Tính lại độc lập bằng shapely với gói rừng thật, 60 vùng ngẫu nhiên: 204 số khớp, lệch dưới 0,000001 m².
- Lỗi tìm ra và đã sửa ở Vùng biến động bản 1.1.19: khu nằm vắt trên hai mảnh ảnh (như xã Mường La) chạy lại thì số vùng xê dịch nhẹ (679 rồi 673), vì chỗ hai mảnh đè nhau lấy điểm ảnh từ mảnh tải xong trước, và cảnh nào đọc mô tả bị lỗi mạng thì bị bỏ qua không báo. Nay mỗi điểm lấy trọn từ một mảnh theo thứ tự cố định; lỗi mạng thì thử lại bốn lần rồi báo. Chạy hai lần trùng nhau từng đỉnh; tính lại bằng Python (rasterio, scipy) ra đúng số vùng và số điểm ảnh từng loại.
- Ghi chú: mở tệp HTML trong Chromium giả lập Pixel 7, ngắt mạng: ghi, sửa, xóa, đóng mở lại trang vẫn còn, lưu tệp, nạp vào phần mềm, nạp lại không nhân đôi, dán nội dung bị cắt thì báo. Điểm đặt bằng GPS về đúng chỗ dưới 5 cm.
- **Hạn chế**: chưa thử trên điện thoại thật. Một số trình duyệt không giữ ghi chú của tệp mở từ bộ nhớ máy; trang có báo và nhắc lưu tệp trước khi đóng, nhưng chưa kiểm trên máy thật. Chưa chạy trên Windows thật.

## Vùng biến động, so bằng thanh trượt, bản đồ cho điện thoại, bản 1.1.19 (01/01/2027)
- Vùng biến động, chạy thật với kho ảnh Sentinel-2: khu 42 km² khoảng 9 giây; xã Mường La (341,66 km²) 35 giây, tải 372 MB. Tính lại độc lập bằng Python (rasterio, scipy) từ chính các cảnh đó: số vùng và số điểm ảnh từng loại khớp hoàn toàn, 60 vùng không vùng nào hỏng hình.
- Kết quả phụ thuộc số ngày ảnh: cùng xã, cùng kỳ, ghép 4 ngày ra 666,71 ha, ghép 3 ngày ra 745,70 ha. Vì vậy phần mềm luôn ghép tới 4 ngày, ưu tiên ngày năm sau gần cùng thời điểm với năm trước, và cảnh báo khi hai năm lệch nhau từ 10 ngày.
- Bản đồ cho điện thoại: mở tệp HTML trong Chromium giả lập Pixel 7, ngắt mạng: chạm xem thửa, đo, định vị chạy; không có yêu cầu mạng nào. Diện tích thửa có lỗ đúng, tọa độ đúng tới 1 cm, đổi vị trí GPS sang VN-2000 thêm sai số dưới 1 cm trên khu 60 km. KMZ đọc lại bằng GDAL, khung ảnh phủ kín đối tượng.
- Thanh trượt: kéo bằng chuột, bằng phím, chọn hai mốc ảnh, chọn lớp, chụp ảnh ghép hai bên, chuyển 3D.
- **Hạn chế**: chưa mở trên điện thoại thật và Windows thật. Trên điện thoại thật, trình duyệt có thể không cho tệp lưu trong máy dùng định vị. Ảnh cũ của Esri thử với ô ảnh giả vì môi trường kiểm thử không vào được máy chủ Esri. Độ đúng của vùng biến động so với thực địa chưa được kiểm chứng.

## Quét nhiều khu, so hai bản gói, PDF bản đồ rừng, mở bảng nhanh hơn, bản 1.1.18 (01/01/2027)
Đo trong trình duyệt, 10 xã nặng nhất bật cùng lúc, CPU giảm 4 lần; số là lần khựng dài nhất.
- Hiện hết: 375 → 54–89 ms. Ẩn hết: 169 → 54–58 ms. Mở Bảng dữ liệu: 442 → dưới 50–91 ms. Phóng bản đồ: 75–90 ms. Nguyên nhân trước đây: gửi hình của mọi lớp sang luồng vẽ trong một lần, dựng đủ dòng bảng ngay khi mở, tự lưu ghi gói lớn. Nay chia thành từng phần nhỏ.
- Bộ nhớ của tiến trình giao diện: bật 20 xã 1.363 MB, cao nhất khi lưu 1.709 MB (tệp 134 MB, 12,5 giây). Phiếu cũ trên Windows ghi 5.275 MB; hai cách đo khác nhau nên chỉ so gần đúng.
- `tools/do-toc`: đo sáu việc trên dữ liệu tự sinh (30 lớp, 5 triệu đỉnh), so với `moc.json`, chạy ở mỗi lần đẩy mã. Chậm hơn mốc 1,5 lần và quá 50 ms thì cảnh báo, không chặn phát hành. Thử với bản 1.1.17: báo đúng mục Bảng dữ liệu (157 ms so với mốc 49 ms).
- So hai bản gói: 76 xã không lỗi. Đối chiếu bằng shapely 468 số: 465 khớp, 3 số lệch nhiều nhất 18,8 m² trên vùng 80 đến 1.046 ha. Bản mới dùng để thử là gói có đổi loại nhân tạo; 84 vùng không dựng được hình thì phần mềm nêu số.
- Quét bốn khu với sáu bản đồ: 3,4 giây; bốn phiếu Word: 1,2 giây.
- **Hạn chế**: chưa chạy trên Windows thật. PDF bản đồ rừng mới thử với bộ mẫu, chưa thử bảng MapInfo toàn tỉnh. Ảnh theo thời gian trên 3D thử với ô ảnh giả vì môi trường kiểm thử không vào được máy chủ Esri. Phép đo trong CI không bắt được mức khựng của "Hiện hết" như dữ liệu thật.

## Dễ dùng: màn hình nhỏ, bàn phím, lời báo lỗi, bản 1.1.17 (01/01/2027)
- Làm năm việc như người mới, đếm mọi lần bấm: mở bản vẽ và khai hệ 3; nạp gói bản đồ 3 (một lần cho mỗi máy); kiểm khu đất chồng quy hoạch nào 3; xuất báo cáo Word 4; in sơ đồ khu đất 3; gửi bản vẽ DGN 3. Chỗ dễ nhầm nhất là nút chính nhập bản vẽ khi chưa khai hệ; nay nút chính chỉ hiện sau khi đã chọn hệ.
- Mở hết các hộp thoại ở năm cỡ cửa sổ (1366×768 và 1920×1080 ở mức phóng 100%, 125%, 150%): không hộp nào tràn. Cửa sổ 911×440 trước đây không còn chỗ cho bản đồ, nay còn 651×150.
- Bàn phím: Tab không ra ngoài hộp, Esc đóng hộp trên cùng, Enter bấm nút chính; hộp xóa dữ liệu không nhận Enter.
- 26 tệp hỏng hoặc sai loại (cắt cụt, nội dung rác, rỗng): không tệp nào làm treo; lời báo nói tệp hỏng, dữ liệu đang mở còn nguyên và việc cần làm.
- **Hạn chế**: cỡ cửa sổ nhỏ nhất (860×420) và mức phóng chỉ giả lập trong trình duyệt, chưa xem trên máy Windows thật.

## Đối chiếu độc lập, khứ hồi mọi định dạng, một con số cho mọi nơi, bản 1.1.16 (01/01/2027)
- `npm run doi-chieu` (khoảng 15 giây): phần mềm tính 400 cặp hình khó và xuất mọi định dạng, sau đó shapely, PROJ, GDAL, ezdxf, openpyxl tính lại và đọc lại. 43 mục, mỗi mục có ngưỡng kèm lý do, vượt ngưỡng thì lệnh báo lỗi. Chạy trong CI, không đạt thì không đóng gói bộ cài.
- Kết quả: diện tích và chồng lấn lệch dưới 0,0000001 m²; chuyển hệ lệch dưới 0,00000001 m; SHP, GeoPackage, DXF, DWG giữ nguyên tọa độ; MapInfo TAB lệch 0,000002 m.
- Lỗi tìm ra và đã sửa: bảng màu AutoCAD trong phần mềm lệch so với bảng thật nên một số màu chọn sai mã gần nhất; đối tượng đường không có nhãn khi xuất DGN, DXF, DWG.
- `test/mot-con-so.test.ts`: cùng một thửa, 10 cách tính trong phần mềm khớp nhau dưới 0,001 m²; Word và Excel ghi cùng số. Khi hệ của lớp khác Hệ làm việc, màn hình ghi rõ hai diện tích thuộc hệ nào.
- **Hạn chế**: DWG chỉ đọc lại bằng thư viện của phần mềm, chưa mở bằng AutoCAD thật. Nhãn DGN có dấu kiểm trực tiếp trong tệp vì GDAL không giải mã được.

## Tự động (vitest, `npm -w @gpmb/ban-ve test`): 312 kiểm thử (+7 với tệp thật khi đặt `BVTD_DWG_MAU`, `BVTD_LIBREDWG`, `BVTD_DWG_MPOLYGON`)
| Tệp | Nội dung |
|---|---|
| he-toa-do.test.ts | VN-2000 ↔ WGS-84 (7 tham số QĐ 05/2007), UTM, khứ hồi, chuỗi PROJ |
| nhap.test.ts | CSV/TXT/Excel, số kiểu Việt/quốc tế, dòng lỗi/trùng, KML/KMZ |
| anh.test.ts | world file, GeoTIFF, Helmert/affine, RMSE |
| mapinfo.test.ts | CoordSys, MIF/MID (vùng có lỗ, TCVN3), TAB gốc qua gdal3.js — diện tích khớp đáp án đọc bằng GDAL/pyogrio (`test/mau/mapinfo/dap-an.json`), ghép tệp đi kèm |
| xuat-cad.test.ts | DXF/DGN ghi rồi đọc lại bằng packages/gis (tọa độ, điểm, chữ, Level), gán nhãn từ chữ |
| chong-lan.test.ts | 20 tình huống hình học: chồng một phần, nằm trong, trùng ranh 60,00 m, chạm góc, cắt, điểm sát, khác hệ |
| dot-9.test.ts | MPOLYGON, SOLID, 3DFACE, LEADER, MULTILEADER, MLINE (tệp do ezdxf ghi); REGION dạng chữ và nhị phân; bỏ trang in; thêm, xóa đỉnh từ bảng tọa độ; điểm trùng đỉnh |
| dot-2.test.ts | HATCH/SPLINE/DIMENSION từ DXF R2000/2010/2018 và DWG 2000 (tệp do ezdxf ghi, diện tích nền tô so với ezdxf: lệch < 0,05%); vùng nhiều phần (KML, chồng lấn, cắt, kiểm tra, tách phần); sửa đỉnh giữ ranh chung; tách thửa theo đường, theo diện tích (27 tổ hợp, sai < 0,001 m²) |
| xuat-cad.test.ts (DWG) | DWG 2018/2007/2004/2000 ghi rồi đọc lại bằng acad-ts: đầu tệp, lớp, màu, DASHED, vùng đóng 250 đỉnh, điểm, chữ |
| xuat-cad.test.ts (mở DWG) | DWG 2018/2004/2000 do phần mềm ghi → `nhapTep` đọc lại đúng tọa độ; tệp giả đuôi .dwg báo lỗi; tệp mẫu AutoCAD thật khi đặt `BVTD_DWG_MAU` |
| xuat-cad.test.ts (khung nhìn) | DWG 2018/2000 và DXF: `$EXTMIN/$EXTMAX` và khung nhìn *Active bao trọn dữ liệu VN-2000 (trước đây ở gốc 0,0 → AutoCAD mở ra trống) |
| o-du-phong.test.ts, wayback.test.ts | Ô ảnh cha khi phóng sâu, nhận ô xám Esri; cấu hình Wayback, ô tại điểm, mức siêu dữ liệu |
| ai-toa-do.test.ts | Đọc trả lời AI (Gemini/Cloudflare), cảnh báo thiếu/trùng/ngắt STT/đảo trục, không đổi số |
| goi-rung-xa.test.ts | Gói rừng theo xã: mã hóa/giải mã khứ hồi (đa vùng, có lỗ, tọa độ âm), từ chối điểm lệch lưới 1 cm, loại trường cá nhân, kiểm tra gói, dựng lớp |
| nang-cap-gis.test.ts | Vùng tự cắt, xử lý lớp, kiểm tra lỗi, bảng dữ liệu, xuất GIS rồi đọc lại, WKT, tệp cắt cụt, POINT DXF, bắt điểm |
| bao-cao.test.ts, du-an.test.ts | Excel/PDF, tệp dự án, hoàn tác |
| ban-in.test.ts | Trang in: đúng tỷ lệ trên giấy (200 m ở 1:2.000 = 100 mm), lỗ, khổ giấy, lưới, chuyển hệ, chú giải tràn trang |
| hien-trang.test.ts | Hiện trạng dự án: chia loại, xã, phần thiếu, phần chồng, ranh tự cắt; gói khác hệ, vùng lặp ở nhiều xã; Excel, Word |
| dot-3.test.ts | Biến động hai bản đồ (ô vuông biết trước diện tích), đối chiếu hàng loạt có ranh hỏng và ranh khác hệ, Excel, dự án lớn ghi theo khối (khứ hồi, tệp cụt/hỏng) |
| rung.test.ts | Module rừng trên bộ mẫu tự tạo (34 lô): đọc .DAT native, nhận diện trường, phân loại A/B, lỗi mã/diện tích, WOR, GPKG nhiều lớp, GEOS; tách gói theo xã (liệt kê, bảng ghép, .gpkg hình + `thuoc_tinh`, đọc lại theo nhóm), bộ lọc `-spat` còn dính và `datLaiBoLoc`; tách theo ranh GeoJSON tự tạo (2 đơn vị, ranh cắt qua cột lô: 30 %/70 %, hình nơ giữ đủ 2 thùy, lô ngoài ranh, gói theo nhóm FID, cột `ty_le_ngoai_dv`) |

## Đối chiếu bằng công cụ độc lập (đã làm khi xây dựng)
- Đợt kiểm toán 22/12/2026: xem [05-bao-cao-kiem-toan.md](05-bao-cao-kiem-toan.md).
- Hiện trạng dự án: một ranh thử 2.366 ha qua 2 xã, đủ 5 lớp của 3 gói thật; diện tích, số lô từng loại, phần phủ và phần thiếu trùng shapely + pyproj đến 0,01 m².
- Trang in: PDF A4, A3, A0 từ dữ liệu một phường (854 lô) xem lại bằng mắt; ảnh nền thử bằng ô giả, chưa thử với máy chủ Esri thật.
- DGN xuất ra đọc bằng GDAL/OGR (driver DGN, qua pyogrio): đủ 31 đối tượng, diện tích vùng đúng.
- KMZ xuất ra đọc lại đúng lớp, tọa độ.
- Giao diện (Playwright, Chromium): mở DGN, DXF, MIF/MID, KMZ mẫu → khai báo hệ → kiểm tra chồng lấn (18 kết quả) → xuất Excel, PDF, DGN, KMZ, `.bvtd` (kiểm tra chữ ký tệp) → địa cầu 3D; không lỗi trang.
- Vỏ Rust: `cargo test` (tên tệp an toàn, tham số ODA).

- Đối chiếu hàng loạt và biến động: 30 ranh thử × 3 bản đồ thật, 295 cặp loại so với shapely: lệch lớn nhất dưới 0,001 m².
- Dự án 14 triệu đỉnh: lưu 202 MB trong 30 s, mở lại 32 s, mọi đỉnh trùng khít.
- 3D: lớp 30.000 vùng vẽ xong sau khoảng 5 s (Chromium, dựng hình bằng phần mềm), bấm chọn được từng vùng.
- Ranh thật dạng DWG (33,64 ha): mở, đối chiếu, xuất Word/Excel; diện tích từng loại trùng shapely. Máy chủ phát triển của Vite đổi tên lớp nên không mở được DWG: thử DWG phải dùng bản dựng (`vite build` rồi `vite preview`).

## Bản đồ rừng thật toàn tỉnh (chỉ kiểm tại máy xây dựng, không đưa dữ liệu vào kho)
Bộ "Ban do 3 loai rung" (SONLA_RUNG: 304 811 bản ghi, 300 347 hợp lệ; .MAP 552 MB, .DAT 241 MB), Playwright + Chromium, bản dựng `vite build`:
- Phân tích 27 s, phân loại 2 s; A1 8 602 / A2 54 635 / A3 87 909 / ngoài QH 149 201 lô — khớp đếm độc lập bằng Python đọc .DAT.
- GPKG A1 (100 MB) 18 s; kiểm tra hình học cả bảng ~60 s (2 405 vùng không hợp lệ); báo cáo Excel; bộ nhớ trình duyệt 1,4–3,9 GB.
- Tách 204 gói theo `maxa`: ~4 phút, 1,6 GB; kiểm độc lập bằng sqlite3: 300 347 hình = 300 347 dòng thuộc tính, nối đủ theo
  `nguon_stt`, tổng từng nhóm A/B khớp phân loại, chữ tiếng Việt đúng; mở gói, bật 2 xã, tắt 1 xã đúng lớp trên bản đồ; không lỗi trang.
- Tách theo ranh giới GeoJSON 75 xã/phường (WGS-84, 75 vùng hợp lệ, không chồng nhau): gán ~4 phút (20 897 lô chạm ranh tính GEOS),
  tách 76 gói ~5 phút, 1,6 GB. 321 lô không giao đơn vị nào (gói ngoài ranh), 12 767 lô cắt qua ranh (4 047 lô > 10 % ngoài đơn vị được gán,
  tính cả lô ở mép ranh tỉnh), 163 mã `maxa` cũ chia cho nhiều đơn vị mới; hai quy tắc gán khác nhau ở 534 lô. Kiểm độc lập bằng sqlite3:
  300 347 hình = 300 347 dòng thuộc tính, không lô trùng giữa các gói, gán từng lô khớp lời giải chạy riêng trên Node; trường số ở các nhóm
  ghi nối đủ giá trị; mở gói, bật/tắt xã đúng; không lỗi trang. Thử không có 7 tham số: 1 144 lô ngoài ranh theo điểm (có tham số: 458) —
  ranh đúng là WGS-84.

- Gói "Rừng theo xã" (`tools/dong-goi-rung.mts` từ 76 gói tách theo ranh): 300 347 lô, 85 655 908 điểm, 227,5 MB, dựng 89 s; giải mã lại so khớp
  từng điểm và từng thuộc tính. Trên giao diện: nạp gói 1,4 s; bật Phường Chiềng An 4,6 s → 3 lớp, 11 025 đối tượng, màu đúng nhóm; không lỗi trang.

- Gói Hiện trạng rừng 2025 (shapefile tỉnh 375 066 bản ghi, .shp 1,36 GB): 371 358 lô có hình, 3 708 bản ghi không hình, 83 826 065 điểm,
  305,5 MB, dựng 290 s, sai số lưới ≤ 0,5 mm, kiểm từng điểm/thuộc tính; 75/75 tên xã khớp ranh; 212 vành lỗ không nằm trong vành ngoài
  (giữ thành phần riêng). Trên giao diện: lô HT 2025 (KTT 105° múi 6°) nằm khít ranh xã WGS-84 — xác nhận hệ theo .prj.
- Gói Quy hoạch tỉnh (`QH TINH 30..4.26.dgn`, KTT 104° múi 3° người dùng xác nhận): 10 380 vùng kín (level 48: 5 885), 7,4 MB, 138 s;
  chỉ 86 vùng ngoài mọi xã (chú dẫn/khung) — khớp ranh; vùng kín cộng ~424 nghìn ha (~30 % diện tích tỉnh), phần còn lại của bản vẽ là đường nét.
  Nạp 2 gói + gói rừng cũ cùng lúc, bật một xã: đủ lớp, không lỗi trang.
- Danh sách lớp (Playwright, 2 gói, bật 2 xã): lớp gom theo xã (2 nhóm × 4 lớp, mặc định thu gọn); kéo nhóm dưới lên đầu bằng chuột trái → đổi thứ tự;
  mở nhóm, kéo lớp con thứ 4 lên đầu nhóm → đổi thứ tự; chuột phải nhóm → menu 5 mục, "Xóa 4 lớp của nhóm" + xác nhận → còn 1 nhóm; không lỗi trang.
  Bật 2 xã rồi bỏ tích Hiện trạng/Ranh → mỗi xã gỡ đúng lớp đó; tích lại → lớp chèn lại đúng nhóm xã; không lỗi trang.
  Chưa thử trên WebView2 thật (Windows).
- Chồng lấn với ranh vẽ bằng polyline khép kín (KML WGS-84, xã Tà Xùa): trước sửa chỉ ra "Đường đi qua vùng" (chiều dài, không diện tích).
  Sau sửa: HT 2025 — 18 lô, 33,14 ha (giao diện, lớp ranh xã tự bỏ chọn); 3 loại rừng — 23 lô, 55,45 ha; QH tỉnh SDĐ — 9 vùng, 78,64 ha;
  QH tỉnh vùng khác — 8 vùng, 81,35 ha. Kiểm thử đơn vị: đường khép kín → 50 m², tắt tùy chọn → không có diện tích, đường hở → báo hở 0,50 m.
- Cập nhật phần mềm: `cargo test` kiểm khóa công khai trùng cấu hình và endpoint; Playwright giả lập bản cài (`__TAURI_INTERNALS__`): nút "Cập nhật phần mềm" hiện khi có bản mới, hộp thoại, tiến độ tải, gọi đúng lệnh; không lỗi trang.

## Giao diện (Playwright, máy chủ ngoài giả lập)
Thanh công cụ theo nhóm (một hàng từ 1280 px), hoàn tác ở thanh dưới; hộp Kiểm tra chồng lấn với tên lớp dài không đè chữ; tên tệp tiếng Việt có ký tự đặc biệt mở bình thường; phóng tới mức 20 không còn ô xám; thanh thời gian dò 3 mốc thay đổi, kéo về mốc cũ đổi ảnh, hiện ngày chụp; AI: gửi ảnh kèm khóa, đọc 5 điểm, ghi chú hệ trên ảnh sang bước nhập, tạo 1 lớp vùng; xuất DWG trong trình duyệt (đầu AC1032); AI trả 503 hai lần rồi thành công ở lần 3 (đếm ngược hiển thị), 503 liên tục → 4 lần gọi rồi báo lỗi, nút OCR đọc 10 dòng từ 2 ảnh; không lỗi trang.
DWG xuất ra đọc bằng LibreDWG 0.13.3 (`dwgread -v3`, dựng tại máy xây dựng): bản 2000 không lỗi; bản 2004–2018 do acad-ts ghi có 5 lỗi cấu trúc (CRC sai, AppInfo hỏng, số class 499, mục lục vượt biên) — người dùng mở trong AutoCAD thấy trống, nên giao diện chỉ còn bản 2000. (Ghi nhận trước đây "0 lỗi" chỉ xét kết quả đọc, chưa xét cảnh báo cấu trúc.)

## Vị trí xã, toàn bộ 75 xã, cài đặt, tải xuống
`test/dot-4.test.ts` (11 kiểm thử): nhận xã từ ranh, vùng vắt hai xã, sai kinh tuyến trục; giải mã phẳng khớp `giaiMaXa`; nội suy lưới chiếu lệch dưới 5 cm; đơn vị diện tích; danh sách tải xuống.
Giao diện (Playwright, bản dựng thật): một ranh DWG thật báo đúng xã; 4 gói thật, 245 lượt xã vẽ lần đầu 37 s, bật lại 8,6 s; vị trí lô ở chế độ 75 xã trùng lớp xã dạng đối tượng; xóa gói khi đang bật, bật/tắt nhanh không lỗi trang; thanh công cụ không tràn từ 1280 px.
Mở tệp, mở thư mục, cập nhật trong hộp Giới thiệu: mới thử bằng giả lập lệnh Tauri, **chưa chạy trên Windows thật**.

## Tài khoản, tạo dự án
`test/tai-khoan.test.ts` (5 kiểm thử): băm mật khẩu, mã khôi phục dùng một lần, khóa dữ liệu riêng từng tài khoản, thông tin dự án còn nguyên khi lưu và mở.
Giao diện (Playwright): đăng ký, đăng nhập, sai 5 lần phải chờ 30 giây, quên mật khẩu, đổi mật khẩu, đăng xuất khi chưa lưu; tài khoản thứ hai không thấy bản tự lưu, cài đặt của tài khoản thứ nhất.
Đổi tên phần mềm: `src-tauri/thu-doi-ten.ps1` chạy trên Windows ở mỗi lần CI.

## DWG mở ra trống (22/12/2026)
Tệp xuất ghi `TILEMODE = 0` nên VinaCAD, MicroStation mở vào trang Layout1 trống, dù đối tượng đủ ở Model. Đã ghi `1`. Đối chiếu bằng LibreDWG trên tệp người dùng gửi: nội dung trước và sau sửa trùng từng đối tượng, chỉ khác `TILEMODE`.

## Gói mỏ khoáng sản (22/12/2026)
484 mỏ (315 vùng, 169 điểm), 71 xã. Đối chiếu bằng shapely: tọa độ lệch ≤ 0,5 mm, thuộc tính và gán xã không lệch. Báo cáo hiện trạng trên ranh thử 16 km²: 121.758,8 m² và 6 điểm, trùng shapely. Giao diện: nạp gói, bật xã, bật cả tỉnh, xuất Word/Excel (Chromium, không lỗi trang).

## Báo cáo mẫu Sở, tra cứu nhanh, sao lưu, tự nạp gói (22/12/2026)
- Phiếu vị trí: ranh 89,25 ha tại phường Chiềng Sinh, đối chiếu shapely trên gói mỏ, 3 loại rừng, HTR 2025 thật: khoảng cách trùng đến mm, diện tích từng loại trùng đến 0,1 m². Thời gian khoảng 4 giây với 3 gói; ranh thử 1.600 ha với 5 gói khoảng 40 giây.
- Báo cáo Word theo mẫu Sở: dựng PDF bằng LibreOffice, so trang đầu với báo cáo mẫu người dùng gửi. Chưa mở bằng Microsoft Word.
- Sao lưu và khôi phục sang trình duyệt trống: gói rừng thật 227 MB khoảng 8 giây; tài khoản, dự án, danh mục về đủ.
- Tự nạp gói: Playwright với vỏ Tauri giả lập đọc đĩa thật (gói mới, gói đã có, tệp đồng bộ dở, thư mục không có, gói mới hơn khi mở lại, gói đã xóa). Lệnh Rust có kiểm thử đơn vị. **Chưa chạy trên Windows với ổ Google Drive thật.**

## Cột và nhãn, nối Excel, ô tìm, GPX, hướng dẫn F1 (22/12/2026)
11 kiểm thử tự động (`dot-6.test.ts`) và một lượt trên giao diện (Chromium): tính cột xã, phép tính, nối Excel khóa đơn và khóa ghép, đặt nhãn, xóa cột rồi hoàn tác, tìm tọa độ/xã/đối tượng, mở GPX, tìm trong hướng dẫn. Thanh công cụ không tràn ngang ở 1280–2080 px. GPX thử bằng tệp tự tạo, **chưa thử tệp từ máy định vị thật**.

## Lập hồ sơ, ảnh hiện trường, dự án gần đây, mẫu (22/12/2026)
14 kiểm thử tự động (`dot-7.test.ts`), 1 kiểm thử Rust (chỉ đọc tệp `.bvtd`), hai lượt trên giao diện (Chromium, 1440 và 1280 px). Diện tích thửa và phần nằm trong ranh trùng shapely; công thức Excel tính lại bằng LibreOffice ra cùng số. PDF, Word đã dựng thành ảnh để xem.
Sửa hai lỗi cũ: đọc GPS trong ảnh luôn báo "không có vị trí"; GeoJSON không có thuộc tính nào thì không mở được.
**Chưa thử**: Microsoft Word, ảnh từ điện thoại thật, bản đồ địa chính thật, hộp thoại mở dự án trên Windows thật, nhập tệp vào phần mềm GPMB đang chạy (mới đối chiếu tên trang, tên cột).

## Bố cục bảng bên trái, thanh công cụ (22/12/2026)
Chạy trên giao diện (Chromium) với 4 gói bản đồ thật, ở các bề rộng 1280 đến 2560 px: thanh công cụ không phải cuộn ngang; thu gọn thẻ rồi mở lại, xem thêm xã, bật xã, menu "Tra cứu nhanh", "Lập hồ sơ" (chuột và phím mũi tên, Esc). Dưới 1.110 px thanh công cụ vẫn phải cuộn ngang. **Chưa thử** trên Windows thật.

## Rà soát sau bản 1.0.7 (22/12/2026)
Mỗi lỗi lõi có kiểm thử thất bại trước khi sửa (`test/dot-8.test.ts`); lỗi giao diện chạy lại trên Chromium. Chi tiết ở `05-bao-cao-kiem-toan.md` mục 2b. Ghi tệp qua tệp tạm có kiểm thử Rust. Chưa thử trên Windows thật: phím Esc khi hộp lưu của Windows đang mở, bay tới đối tượng 3D trên ảnh vệ tinh thật (máy kiểm thử không có ảnh nền).

## Gói bản đồ mới, bản đồ 75 xã, lớp lớn, địa hình 3D (23/12/2026)
- `test/dot-10.test.ts` (12 kiểm thử): lô dạng đường, bấm đúng lô, diện tích cắt theo ranh, Excel, so ngày gói, giải ô độ cao, đọc DWG có xref.
- Diện tích theo xã: gói Mộc Châu thật, 3 xã, tính lại bằng Shapely: khớp từng loại, lệch dưới 1e-9 ha. 3 lớp, 18 xã mất 21 giây.
- Bắt điểm: lớp thử 25.600 ô, vẽ vùng lệch con trỏ 4–5 điểm ảnh, tọa độ lưu trùng đỉnh đến 1 mm; kéo một đỉnh chung hiện lại sau 0,12 giây.
- 3D có địa hình: lớp 25.600 thửa ban đầu làm đứng máy 24 giây, đổi sang trải ảnh lên mặt đất còn dưới 0,6 giây; bấm chọn vẫn ra đúng thửa (Chromium, dựng hình bằng phần mềm).
- Độ cao: đọc lại ô gốc bằng Python: Fansipan 3.108 m (thực tế 3.143 m, lưới 30 m làm thấp đỉnh nhọn), TP Sơn La 598 m; phần mềm đọc 896 m tại chỗ ô gốc ghi 902 m.
- Thay gói trong phần mềm: vỏ Tauri giả lập với hai gói Mộc Châu thật (cũ, mới), gồm trường hợp sai mã kiểm tra. **Chưa chạy trên Windows thật**.

## Ảnh nền ngoại tuyến, báo lỗi, chỉ tiêu sử dụng đất (23/12/2026)
- `test/dot-11.test.ts` (9 kiểm thử): đọc gói nền, tệp hỏng hoặc tải dở, che thông tin trong tệp báo lỗi, tách bảng dán, đo và ghép loại đất.
- Gói nền thật toàn tỉnh 82 MB, 5.105 ô: nạp 1,4 giây; chặn hết mạng ngoài, xem được 2D, 3D có núi, in PDF có ảnh nền; tải trong phần mềm với vỏ Tauri giả lập, đúng mã SHA-256; xóa gói sạch kho.
- Chỉ tiêu: diện tích đối chiếu Shapely; công thức Excel tính lại bằng LibreOffice khớp cả 186 ô; Word xem qua LibreOffice.
- **Chưa chạy trên Windows thật**, chưa thử với hồ sơ và bản vẽ dự án thật cho bảng chỉ tiêu.

## Giá đất, tiền đất (23/12/2026)
- `test/dot-12.test.ts` (12 kiểm thử): giá theo tuyến, vị trí, ngày hiệu lực; mặt tiếp giáp; phân lớp; mức 30%, 50%, 100%; giá sàn sau phân lớp; các khoản; tệp xuất.
- So với mã của trang tra cứu TTHC đất đai (bản 22038b9): 332.254 phép so, không có lệch quá 1 đồng. 185 phép lệch đúng 1 đồng khi kết quả lẻ đúng 0,5 đồng: phần mềm này làm tròn lên, trang kia bị sai số dấu phẩy động nên làm tròn xuống.
- Khác trang tra cứu có chủ ý: áp mức sàn tại điểm d khoản 6 Điều 4 Nghị quyết 152/2025 (giá bình quân sau phân lớp không thấp hơn giá vị trí thấp nhất của tuyến); có cách tính 30%, 50%, 100% theo hạn mức.
- Chia lớp theo chiều sâu đối chiếu Shapely trên 2.000 thửa ngẫu nhiên; công thức Excel tính lại bằng LibreOffice khớp cả 100 ô; Word xem qua LibreOffice.
- **Chưa chạy trên Windows thật**, chưa đối chiếu với Thông báo nộp tiền thật của cơ quan thuế.

## Vẽ thửa, xuất tọa độ (23/12/2026)
- `test/dot-13.test.ts` (12 kiểm thử): mốc chung, thứ tự đánh số, phương vị, diện tích có lỗ và nhiều phần; ghi rồi mở lại DGN, DXF, DWG, KML, KMZ (lệch dưới 2 mm).
- 41 công thức Excel tính lại bằng LibreOffice khớp hết; DXF qua kiểm tra của ezdxf không lỗi; phép đổi hệ trùng pyproj.
- Giao diện: vẽ hai thửa chung cạnh, mở KML có thửa vẽ bằng đường khép kín, xuất 8 tệp; ghi vào một thư mục thử với vỏ Tauri giả lập.
- **Chưa kiểm**: tệp xuất thật từ My Maps, ảnh vệ tinh thật (môi trường chặn), AutoCAD, MicroStation, Windows.

## Biên tập kiểu CAD (23/12/2026)
- `test/dot-14.test.ts` (12 kiểm thử, thêm 1 ca xuất dữ liệu khi đặt `RA_BT`): đọc dòng lệnh, dời, xoay, thu phóng, đối xứng, cắt, kéo dài, bẻ, nối, phá, song song, bo góc, cung, kích thước, gộp.
- 1.500 ca ngẫu nhiên so với Shapely (vùng song song, gộp vùng, cắt đường, đường song song): không lệch.
- Giao diện: chạy từng lệnh bằng chuột và dòng lệnh, đọc lại tệp dự án lưu ra để so tọa độ; lớp 30.000 vùng: chọn hết 0,5 giây, dời hết 2 giây. Đo, sửa đỉnh cũ vẫn chạy.
- **Chưa kiểm**: trên Windows, mở tệp xuất bằng AutoCAD, MicroStation.

## Biên tập đợt 2, giá đất trong dự án (23/12/2026)
- `test/dot-15.test.ts` (18 kiểm thử, thêm 1 ca xuất dữ liệu khi đặt `RA_BT`): giữ ranh chung, cắt và kéo dài vùng, kéo giãn, dãy, chép thuộc tính; mốc bề rộng của khoản 1 Điều 4 Nghị quyết 152/2025; lưu, mở lại danh sách tính tiền; nhãn giá.
- So với Shapely: 400 ca giữ ranh không hở, không chồng; 400 ca cắt vùng khớp (1 ca phải kiểm lại bằng `set_precision`). 300 ca kéo dài khớp công thức.
- Giao diện: chạy từng lệnh, đọc lại tọa độ trong tệp lưu ra; danh sách tính tiền còn sau khi mở lại tệp và sau khi khôi phục bản tự lưu; các lệnh cũ chạy lại không đổi kết quả.
- **Chưa kiểm**: trên Windows; gợi ý vị trí với bản đồ địa chính có đường giao thông thật.

## Chưa kiểm thử được
MicroStation, AutoCAD, ODA File Converter, Google Earth Pro (không có trong môi trường xây dựng); nền ảnh vệ tinh, Esri Wayback, Gemini, Cloudflare (môi trường chặn — đã giả lập); bản cài Windows chạy thật (CSP với Cesium/gdal3.js) — kiểm khi cài bộ cài từ CI.

## Dữ liệu mẫu (`apps/ban-ve/mau/`, tổng hợp, không phải dữ liệu thật)
Sinh lại: `npm -w @gpmb/ban-ve run mau`. Gồm `ranh-du-an.dgn` (không đưa vào kho vì `.gitignore` chặn `*.dgn` — chạy lệnh để sinh), `thua-dat.dxf`, `rung.mif/.mid`, `diem-gps.kmz`, `toa-do-moc.csv`;
VN-2000 KTT 104°, quanh X 2 356 000 / Y 432 000. Tình huống: chồng một phần, nằm trong, chung cạnh, chạm góc, không giao, điểm GPS sát ranh, khác hệ.

## Xuất GeoPackage toàn tỉnh; mặt tiền, sơ đồ, bản đồ giá đất (23/12/2026)
- Dữ liệu tự tạo 300.000 lô, 121 triệu điểm (.MAP 590 MB). Cách cũ: 4,86 GB RAM rồi báo lỗi, không ra tệp. Cách mới qua đúng hộp thoại trên Chromium: xong sau khoảng 1,5 phút, tệp 2,45 GB, không còn tệp tạm.
- Đọc lại bằng GDAL độc lập (pyogrio) so với bảng gốc, cả 5 lớp A1–A3, B1–B2: đúng số lô, mọi trường, mọi tọa độ (lệch 0).
- `test/dot-16.test.ts` (8 kiểm thử): tìm mặt tiền theo tim đường, mép đường, thửa góc, nhiều cạnh; chia lớp từ mặt tiền tìm được; nhóm giá, chú giải bản in; bảng tọa độ trong phiếu.
- Giao diện: từ vẽ đường, xác định vị trí, chia lớp đến xuất Word, tạo và cập nhật bản đồ giá, in PDF; xem Word qua LibreOffice.
- **Chưa kiểm**: trên Windows; bản đồ rừng thật với cách xuất mới; mặt tiền với bản đồ địa chính thật.

## Thanh công cụ sáu nhóm, mở nhiều dự án bằng tab (24/12/2026)
- Bố cục ở bề rộng 1280, 1366, 1536, 1920, 2560 px (Chromium): đủ 32 nút, không cuộn ngang, không nhãn nào bị cắt.
- Tab, chạy trên giao diện: ba tệp mở thành ba tab; khung nhìn, hoàn tác, kết quả kiểm tra lỗi riêng từng tab; chép lớp sang tab; mở `.bvtd` ở tab mới; đóng tab đã sửa thì hỏi lưu; đăng xuất khi ba tab chưa lưu thì lưu đủ ba tệp; mở lại các tab sau khi tải lại trang; đọc được bản tự lưu của phiên bản trước; sao lưu rồi khôi phục giữ đủ các tab.
- `test/dot-17.test.ts` (5 kiểm thử): quy tắc giữ bản tự lưu, thứ tự mở lại, cài đặt nơi mở tệp.
- **Chưa kiểm**: trên Windows (Ctrl+Tab, Ctrl+W trong WebView2, hộp hỏi lưu nhiều tab khi bấm X).

## Chồng lấn ra diện tích, xem hai tab cạnh nhau (24/12/2026)
- Đối chiếu với Shapely 2.2 (GEOS): 320 hình ngẫu nhiên có lỗ, nhiều phần, 1.297 cặp chồng, có và không có vùng khoanh. Diện tích từng cặp lệch dưới 10⁻⁸ m²; tổng theo đối tượng, theo lớp lệch lớn nhất 0,0045 m²; không sót cặp nào, kết luận "nằm trọn" khớp.
- Lỗi đã sửa: (1) lớp A, B trong kết quả có thể ngược với lớp đã chọn; (2) có khoanh vùng thì vùng bị cắt có thể bị kết luận nhầm là nằm trọn hoặc trùng nhau; (3) phép hợp gặp lỗi số thực thì hợp lần lượt từng hình, vài nghìn chỗ chồng mất nhiều phút (nay khoảng 20 giây với 2.906 cặp chồng dày đặc).
- `test/dot-18.test.ts` (13 kiểm thử). Hai lớp 2.500 thửa lệch nửa ô: khoảng 6 giây (trước 3,6 giây, thêm phần tổng hợp).
- Giao diện (Chromium): so lớp giữa hai tab, ba cách xem, xuất Excel, PDF, đưa phần chồng thành lớp, báo số liệu cũ khi đóng tab nguồn; hai bản đồ cùng di chuyển, tách riêng, đổi bên; kéo đổi thứ tự tab, mở lại đúng thứ tự.
- **Chưa kiểm**: trên Windows; bản đồ thật.

## Ảnh vệ tinh kèm thửa (24/12/2026)
- `test/dot-19.test.ts`: khung ảnh, JGW, trang ảnh trong Excel, ảnh nền sơ đồ phủ kín và khớp ranh ở mọi cỡ khung.
- Giao diện (Chromium, máy chủ ảnh giả lập tô màu từng ô): xuất Excel, JPG, JPG kèm JGW và PRJ, sơ đồ PDF, Word. Mép ô trên ảnh nền so với tọa độ tính theo JGW: lệch không quá 0,14 m (một điểm ảnh).
- Mất mạng: báo lỗi, không xuất ảnh trắng.
- **Chưa kiểm**: ảnh Esri thật, Windows, gắn ảnh trong MicroStation và AutoCAD.

## Hướng dẫn từng bước, bảng lớp, trọn bộ hồ sơ, gõ tìm, nhớ đăng nhập (24/12/2026)
- `test/dot-20.test.ts` (18 kiểm thử): nhóm lớp, thứ tự khớp khi gõ tìm, mã nút trong bài còn trong mã nguồn, nút ? trỏ đúng mục, số liệu dự án luyện tập so với tính tay, danh mục hồ sơ. `test/tai-khoan.test.ts`: nhớ đăng nhập không ghi mật khẩu.
- Giao diện (Chromium): đi hết 8 trên 9 bài hướng dẫn, bài vẽ thửa tới bước 5 trên 6; gõ "long s" ra Lóng Sập; kéo lớp vào, ra khỏi nhóm, hoàn tác; nới rộng bảng, mở lại vẫn giữ; đóng mở lại vào thẳng, đăng xuất thì phải nhập lại.
- Trọn bộ hồ sơ: xuất đủ 16 tài liệu và danh mục từ dự án luyện tập kèm gói rừng 75 xã; đã mở Word, Excel, PDF, GeoPackage, Shapefile, KMZ. DGN, DWG, DXF dùng lại hàm xuất đã kiểm trước đây.
- Lỗi đã sửa khi thử: ô tìm không nhận tiêu điểm; hộp Thống kê thu hồi bị dựng hai lần khi đang chạy bài hướng dẫn; thanh công cụ tràn ở màn hình 1440.
- **Chưa kiểm**: trên Windows (gồm ghi thẳng vào thư mục bằng bản cài; trên Chromium đã ghi vào thư mục giả lập).

## Dữ liệu lớn, bản 1.1 (24/12/2026)
Đo trên Chromium, máy ảo 4 nhân, 15 GB RAM, không có GPU; cùng dữ liệu, cùng thao tác với bản 1.0.22. "Đứng" là lần giao diện không phản hồi lâu nhất.

| Việc | Bản 1.0.22 | Bản 1.1 |
|---|---|---|
| Kéo bản đồ khi bật 12 xã (phản hồi trung bình) | 616 ms | 34–41 ms |
| Bật nhiều xã | sập ở xã thứ 16 | mở đủ 75 xã, 995.063 đối tượng |
| Lưu dự án 2 xã lớn | 23 s, đứng 23 s, 75 MB | 5,5 s, đứng 0,2 s, 33 MB |
| Xuất DGN 2 xã lớn | 7,3 s, đứng 5,8 s | 6,9 s, đứng 0,16 s |
| In PDF A3 2 xã lớn | 17 s, 202 MB | 14,5 s, 16 MB, đứng 0,25 s |
| Xuất GeoPackage 2 xã lớn | 50 s | 57 s, chạy nền, đứng 0,27 s |
| Bảng tọa độ Excel 20.000 thửa | 8,1 s, đứng cả lúc xuất | 9,1 s, đứng 0,12 s |
| Chồng lấn 20.000 × 20.000 thửa (79.435 kết quả) | 37 s, đứng 6,2 s | 38 s, đứng 0,87 s |
| Mở 60 tệp | 22 s, 60 hộp thoại | 16 s, 1 hộp thoại |
| In A3 toàn tỉnh | 78 s | lần đầu 37 s, lần sau 3 s |
| Diện tích 75 xã | 56 s | lần đầu 55 s, lần sau dưới 1 s, số liệu trùng nhau |

- `test/dot-21.test.ts`: hình dạng gọn trùng dữ liệu gốc từng số, BVTD3, đọc tệp BVTD2 do bản 1.0 ghi, đổi hệ, khai báo chung cho loạt tệp (tệp lệch hệ hoặc ghi hệ chưa đọc được thì phải hỏi riêng).
- So ảnh bản đồ Phường Mộc Châu với bản 1.0.22: khác dưới 0,6% điểm ảnh, nằm ở mép nét; bấm vào cùng chỗ chọn đúng cùng một lô.
- GeoPackage xuất từ lớp nặng: đọc lại bằng SQLite đủ 12 lớp, 41.218 đối tượng.
- Sửa đỉnh, hoàn tác, chọn, nhãn trên lớp 120.000 đỉnh: đã thử trên giao diện.
- **Chưa kiểm**: trên Windows; máy 8 GB RAM; máy có card đồ họa.

## Xuất GeoPackage, thống kê toàn tỉnh, 3D lớp nặng, bản 1.1.1 (24/12/2026)
Cùng máy ảo và dữ liệu như mục trên.

| Việc | Bản 1.1.0 | Bản 1.1.1 |
|---|---|---|
| Xuất GeoPackage 2 xã lớn (202 MB) | 55 s | 6 s |
| Diện tích 75 xã, lần đầu | 55 s | 21 s (trong đó dùng thêm một luồng tính trên máy 4 nhân) |
| 3D khi bật 2 xã lớn | bỏ qua các lớp vượt 3 triệu đỉnh | hiện đủ, bấm chọn được lô |

- GeoPackage: so với tệp do bản 1.1.0 ghi, cả 41.218 dòng ở 12 lớp giống nhau từng byte (hình và thuộc tính), hệ tọa độ, trigger, bảng quản lý như nhau; `integrity_check` đạt. Khác ở ba chỗ: lớp có hình nhiều phần khai đúng `MULTIPOLYGON` (trước ghi `GEOMETRY`); ô chỉ mục không gian làm tròn khác, vẫn bao hết hình; khung bao của lớp ranh xã lệch ở chữ số cuối. Đã mở bằng thư viện GDAL (pyogrio); **chưa mở bằng QGIS, ArcGIS**.
- Thống kê 75 xã: bảng Excel so với bản 1.1.0, 7.356 ô, số lệch lớn nhất 5×10⁻¹² ha.
- `test/dot-22.test.ts`: GeoPackage ghi thẳng so với GDAL trên dữ liệu hỗn hợp (lỗ, nhiều phần, đường, điểm, nhiều hệ tọa độ, cột trống, cột ngày); dữ liệu phải để GDAL ghi; bấm chọn ở lớp nặng 3D; lô tự cắt khi thống kê.
- 3D (Chromium, dựng hình bằng phần mềm): có và không có địa hình, ẩn hiện lớp, phóng gần, về 2D rồi quay lại.
- **Chưa kiểm**: trên Windows; máy có card đồ họa.

## Tốc độ, bản 1.1.14
Đo bằng Chromium trên máy chủ 4 luồng, không có card đồ họa, với gói quy hoạch tỉnh và hiện trạng rừng 2025 thật. Cùng kịch bản trước và sau; "máy yếu" là bộ xử lý giả lập chậm 4 lần, 10 xã nặng nhất (92.527 đối tượng).

| Việc | 1.1.13 | 1.1.14 |
|---|---|---|
| Tích liên tiếp 20 xã nặng nhất (165.355 đối tượng) tới khi xong | 21,9 giây | 6,9 giây |
| Giao diện khựng (cộng các lần trên 50 ms) khi bật 20 xã | 6.073 ms | 339 ms |
| Bộ nhớ JavaScript của giao diện sau khi bật 20 xã | 218 MB | 114 MB |
| Mở tab Bảng dữ liệu, máy yếu: lần khựng dài nhất | 1.912 ms | 377 ms |
| Hiện hết, máy yếu | 592 ms | 227 ms |
| Mở hộp chồng lấn, máy yếu | 511 ms | 88 ms |
| Kéo bản đồ, máy yếu: trung bình mỗi khung, khung chậm nhất | 26 ms, 233 ms | 17 ms, 33 ms |
| Phóng bản đồ, máy yếu: trung bình mỗi khung, khung chậm nhất | 34 ms, 200 ms | 27 ms, 117 ms |
| Tệp mã chính | 5,86 MB | 1,92 MB |

- `test/dot-31.test.ts`: tìm cảnh Sentinel-2, ghép mốc, khoanh vùng có lỗ, mặt nạ khu; tệp HTML, KMZ cho điện thoại.
- `test/dot-32.test.ts`: đối chiếu vùng biến động với lớp khác, chia ô rồi cộng lại, xếp thứ tự; đọc, gộp ghi chú thực địa, tệp hỏng.
- `test/dot-30.test.ts`: bảng tọa độ cắt trang mọi cỡ bằng bảng đầy đủ (kể cả lỗ, phần thêm); diện tích đo khi hỏi tới bằng đo ngay; ước tính bộ nhớ cộng dồn bằng tính từ đầu; cài đặt, kết quả đo.
- Playwright: tích 6 xã liền, bỏ tích xã đang chờ và xã đang đọc, tích lại; ẩn hết rồi hiện hết cho ảnh bản đồ giống từng điểm ảnh; bảng cuộn đủ 300 và 200 dòng; đo tốc độ, lưu tệp; bật chế độ máy yếu. 60 kịch bản đều đạt; sau chỉnh sửa cuối (giữ hình lớp ẩn, nhịp tự lưu) chạy lại 11 kịch bản liên quan, đều đạt.
- **Chưa kiểm**: bản cài trên Windows, máy cấu hình thấp thật, màn hình phóng 125% ở chế độ máy yếu.

## Quét mọi bản đồ, lọc vùng đỏ, đọc PDF, tác động khi thay gói, mẫu tìm khu, bản 1.1.13
- `test/dot-29.test.ts`: quét (chỗ trùng tính một lần, vùng có mặt ở hai xã tính một lần, điểm, đường, ranh hỏng), khớp với Hiện trạng dự án; so gói cũ, mới; lọc theo loại, diện tích; PDF nhiều trang, trang sau chỉ còn một hai dòng, hai bảng hai khu, xoay ngang, ảnh chụp, tệp hỏng.
- Đối chiếu ngoài phần mềm: ranh 240,5 ha ở Phường Mộc Châu quét với gói Mộc Châu và quy hoạch tỉnh thật, 9 loại khớp shapely (lệch dưới 0,05 m²).
- Playwright: quét, đưa lên bản đồ, sang Hiện trạng; thay gói quy hoạch tỉnh bằng gói đã đổi màu để thử, có cảnh báo và Excel; ẩn bản đồ không có dữ liệu ở Tà Xùa; lọc vùng đỏ; PDF do LibreOffice xuất từ Word (45 điểm, dấu chấm và dấu phẩy); lưu mẫu, đổi xã, lập hiện trạng cho khu tìm được.
- Hạn chế: PDF nhúng thiếu phông có thể sai dấu tiếng Việt ở phần chữ, số không bị ảnh hưởng.
- **Chưa kiểm**: PDF hồ sơ thật của chủ đầu tư, PDF quét có lớp nhận dạng chữ; trên Windows.

## Thoát kiểm tra chồng lấn, bản 1.1.12
- Playwright: thoát từ nút trên bản đồ, bảng kết quả, menu chuột phải; đếm điểm ảnh đỏ trên bản đồ về 0; lớp dữ liệu và lớp "Phần chồng lấn" đã đưa lên còn nguyên; chạy lại kiểm tra ra cùng số.

## Xóa gói bản đồ, gom quy hoạch phân khu, bản 1.1.11
- Playwright với gói quy hoạch tỉnh, mỏ thật và 11 gói phân khu tạo từ gói mỏ (đổi tên, chỉ để thử): xóa một, xóa nhiều, gỡ hoặc giữ lớp, hoàn tác, đọc lại kho dữ liệu sau khi xóa; gom khung, nhớ trạng thái mở.

## Thanh công cụ một hàng, bản 1.1.10
- Bảy nhóm xổ xuống, năm nút hay dùng. Playwright: đủ 35 nút cũ, mở, đổi nhóm bằng rê chuột, đóng bằng Esc, bấm ngoài, bấm nút; đi bằng bàn phím; bài hướng dẫn khoanh đúng nhóm chứa nút; không tràn ở bề rộng 1100–1920.
- Bốn nút Tài khoản, Cài đặt, Hướng dẫn, Giới thiệu gộp một thanh: Playwright mở đúng từng hộp.

## Ranh giới xã, phường thành bản đồ riêng, bản 1.1.9
- Khung riêng trong hộp "Bản đồ theo xã" và dòng riêng ở bảng trái. Playwright: bỏ ranh thì lớp quy hoạch rừng còn nguyên, bỏ quy hoạch thì ranh còn nguyên, tích lại và hoàn tác đúng, chế độ 75 xã đúng.

## Thanh công cụ to hơn, bản 1.1.8 (26/12/2026)
- Hình 29, chữ 13 ở màn hình rộng 1920; hẹp hơn thì chữ, hình tự thu lại. Đo bằng Playwright ở các bề rộng từ 1280 đến 1920: đủ các nút, không cuộn ngang, chữ không bị cắt. Thanh Hệ làm việc giữ nguyên.

## Khai hệ tọa độ một lần bấm, nhắc khi quên, bản 1.1.7 (26/12/2026)
- `test/dot-28.test.ts`: chỉ lấy hệ theo dữ liệu khi dự án chưa có hệ và các lớp cùng một hệ phẳng (không kể bản đồ theo xã); danh sách nhanh không trùng; thử hệ đúng kinh tuyến trục rơi đúng xã Phù Yên, sai kinh tuyến trục thì không.
- Giao diện (Playwright, DXF tự lập): nhắc khi bắt đầu vẽ, chọn giữa chừng không mất hình; nhớ cho dự án mới; khai cả 2 lớp một lần bấm và Ctrl+Z; chọn nhanh trong hộp mở bản vẽ.
- Chưa kiểm trên bản cài Windows.

## Chọn bản đồ theo xã, chuột phải, thu gọn các thanh, bản 1.1.6 (26/12/2026)
- `test/dot-27.test.ts`: chép X, Y đúng thứ tự Bắc, Đông; chuỗi vĩ độ, kinh độ đọc lại được ở Kiểm tra vị trí; chưa chọn hệ thì không có X, Y.
- Giao diện (Playwright, gói thật): nạp 4 gói chưa bản đồ nào được chọn; tích xã trước, bản đồ sau và ngược lại; bỏ bằng nút ×; menu chuột phải trên bản đồ 2D, 3D, trên lớp, nhóm, chỗ trống; thu gọn từng thanh, F11, nhớ sau khi mở lại.
- Tọa độ từ ảnh: bỏ cách gọi qua máy chủ Apps Script, model mặc định `gemini-3.6-flash`; cấu hình cũ tự chuyển, giữ khóa đã nhập (`ai-toa-do.test.ts`; giao diện với phản hồi giả lập, chưa gọi Gemini thật).
- Chưa kiểm: chuột phải, F11 trên bản cài Windows (WebView2).

## Chồng lấn với bản đồ rừng chỉ tính phần có rừng, bản 1.1.5 (25/12/2026)
- Lỗi: bản đồ hiện trạng và quy hoạch 3 loại rừng phủ kín địa bàn, lô chưa có rừng, ngoài quy hoạch (chỉ vẽ viền) vẫn bị tính là chồng lấn; so ranh với cả hai bản đồ thì hai bản đồ rừng cũng bị so với nhau.
- Đối chiếu shapely trên gói thật, 4 xã (Chiềng Sinh, Nậm Lầu, Phù Yên, Tà Hộc), 48 trường hợp (hiện trạng 2023, hiện trạng 2025, quy hoạch): diện tích có rừng lệch dưới 0,000001 m². Ví dụ Tà Hộc: trước 176.155,9 m², nay 0 vì ranh chỉ đè lên đất chưa có rừng hoặc chưa xác định.
- `test/dot-26.test.ts` (8 kiểm thử); giao diện: mặc định, đổi loại, nhớ lựa chọn, so cả hai bản đồ, Excel, PDF, niêm phong tính lại đúng.
- **Lưu ý dữ liệu**: gói rừng 2023 có 17.864 lô (khoảng 330.603 ha theo trường diện tích) mang mã trạng thái 0, chưa rõ có rừng hay không. Không tính là chồng lấn, chỉ nêu diện tích.

## Chồng lấn kèm sai số, niêm phong, kiểm hồ sơ, tìm khu đất, bản 1.1.4 (25/12/2026)
- `test/dot-25.test.ts` (27 kiểm thử): ba mức theo sai số; tệp niêm phong nguyên vẹn, bị sửa ranh, bị sửa số, hiện trạng tính lại không cần gói; kiểm hồ sơ (đảo X, Y, kinh tuyến trục, địa bàn, tọa độ giả định, diện tích, chiều dài cạnh, ranh hở, bảng hai khối, số kiểu 2.350.000); tìm khu (tô lưới, độ dốc, dải hẹp, trong, tránh, gần).
- Tìm khu đất so với shapely, Phường Mộc Châu, gói thật: ranh xã 16.754,48 / 16.754,89 ha; loại đất đã chọn 10.490,03 / 10.660,78 ha (phần mềm bớt ô ở mép lô); 0,035% diện tích khu nằm ngoài vùng cho phép, xa nhất 6,2 m (dưới một ô lưới); mọi khu có hình hợp lệ. Độ dốc chưa so với số đo thực địa.
- Giao diện (Chromium): bộ hồ sơ thử 6 tệp tự tạo, cài 4 lỗi, bắt đủ 4, bảng đúng không bị báo; công văn Word, Excel mở lại xem bằng mắt; niêm phong chồng lấn, hiện trạng với gói thật mở lại tính đúng, tệp bị đổi một bit bị phát hiện; tìm khu ở Phường Mộc Châu khoảng 4 giây.
- **Chưa kiểm**: hồ sơ thật của chủ đầu tư; kéo thả thư mục trong bản cài Windows.

## DGN có màu, lưu ghi dần, 3D, diện tích đã trừ chồng, bản 1.1.3 (24/12/2026)
- `test/dot-24.test.ts`: DGN (bảng màu trong tệp, mã màu từng vùng, 8 khung nhìn chứa trọn dữ liệu, trên 255 màu), DXF, DWG, KML màu theo loại; quét diện tích hợp; cột đối chiếu và ghi chú xã vắng; bỏ nhãn tọa độ; ghi dự án từng khối.
- Đối chiếu ngoài phần mềm: DGN của 2.817 vùng thật (Vân Sơn) đọc bằng GDAL, màu từng vùng khớp (đen thành trắng/đen theo nền, đúng ý định); DXF mở bằng ezdxf không lỗi. Diện tích so với shapely: quy hoạch tỉnh Mộc Sơn 3.644,78 ha, Vân Sơn 3.694,20 ha, Thảo Nguyên 4.641,62 ha sau trừ chồng; rừng Vân Sơn 3.893,14 ha trong ranh: khớp từng số.
- Lệch có lý do: Yên Châu 1.181,32 ha (shapely 1.201,62 ha) do một vùng tự cắt, phần cạnh quấn hai lần phần mềm coi là ngoài vùng, như khi xét chồng lấn.
- Giao diện (Chromium, giả lập bản cài): lưu 1,5 triệu đỉnh ghi 10 đoạn, Hủy không ghi gì, đầy ổ thì bỏ tệp tạm và báo lỗi, lưu lần sau không hỏi, tệp mở lại giống từng đối tượng. 3D: hai lớp đè nhau đúng thứ tự khi bật và tắt địa hình, viền tô sáng đúng thửa.
- Rust: 13 kiểm thử, có ghi dần hai tệp cùng lúc, hủy không để lại tệp tạm.
- Thời gian diện tích 75 xã lần đầu ở máy thử 4 nhân, hai việc chạy song song: quy hoạch tỉnh 14 giây, rừng 33 giây; lần sau dưới 2 giây.
- **Chưa kiểm**: DGN mới trong MicroStation V8i; bộ nhớ khi lưu 20 xã trên Windows.

## Thanh trên gọn, bảng dưới kéo được, bản 1.1.2 (24/12/2026)
- `test/dot-23.test.ts`: chiều cao bảng khi kéo sát đáy, kéo quá 70% cửa sổ, chiều cao nhớ từ màn hình lớn mở ở màn hình nhỏ.
- Giao diện (Chromium): ở 1920 px, thanh trên cao 125,8 px (tiêu đề 30, tên nhóm 18, dải nút 43, hàng công cụ 30); đủ 33 nút, không nút nào tràn ở 1366, 1600 và 1920 px. Bảng dưới: kéo, thu sát đáy, mở lại bằng bốn cách, bàn phím, nhớ chiều cao sau khi mở lại trang.
- Lỗi đã sửa khi thử: sau khi nháy đúp vào vạch, lần kéo kế tiếp bị ngắt giữa chừng.
- **Chưa kiểm**: trên Windows, màn hình phóng 125%, 150%.

## Phiếu chạy thử bản 1.1.1 trên Windows (24/12/2026)
Windows 10 Pro, 32 GB RAM; người dùng gửi phiếu do một phiên Claude chạy trên máy đó điền.
- Đạt: bật 20 xã (1.423 MB, 193.101 đối tượng), lưu và mở lại (158 MB, khoảng 21 giây), 3D, diện tích 75 xã (lần đầu khoảng 11 giây).
- Không đạt: DGN mở bằng MicroStation V8i ra màn đen, phải Fit View, và mất màu. Tọa độ, level đúng.
- Chưa kết luận: tự cập nhật, DWG trong AutoCAD, GeoPackage trong QGIS, in ra giấy, chồng lấn với hồ sơ thật.
- Lỗi còn mở: DGN không ghi khung nhìn, không dùng màu theo loại; lưu 20 xã làm bộ nhớ lên 5.275 MB; chú giải lớp quy hoạch tỉnh ghi mã màu.
- Diện tích vượt ranh, đã đối chiếu bằng shapely trên gói: quy hoạch tỉnh có vùng vẽ trùng hai lần trong bản vẽ gốc (Mộc Sơn cộng 7.388 ha, trừ chồng còn 3.646 ha); 3 loại rừng ở Vân Sơn do lô nguyên khối gán vào một phường (1.019 ha nằm ngoài ranh). Không phải lỗi công thức.
