# Bảo trì

## Lệnh
```bash
npm -w @gpmb/ban-ve run typecheck
```
```bash
npm -w @gpmb/ban-ve test
```
```bash
cd apps/ban-ve/src-tauri && cargo test
```
```bash
npm -w @gpmb/ban-ve run mau
```

## Quy ước
- Xử lý nghiệp vụ đặt ở `src/loi/` (thuần, có kiểm thử); giao diện chỉ gọi vào. Mọi xuất tệp qua `taiXuong` (`src/tai-xuong.ts`): bản cài mở hộp thoại lưu của Windows, bản trình duyệt tải về.
- Báo lỗi dùng `thongDiepLoi` (`src/loi/thong-diep-loi.ts`): lệnh Tauri trả lỗi dạng chuỗi, `(e as Error).message` cho `undefined`.
- DWG ghi bằng `@node-projects/acad-ts` (`src/loi/xuat/dwg.ts`), không cần ODA; mở DWG đọc bằng acad-ts (`src/loi/nhap/dwg.ts`) rồi qua bộ đọc DXF. acad-ts dựa vào tên lớp JS → `vite.config.ts` đặt `esbuild.keepNames` (thiếu sẽ lỗi "… is not a DXF subclass" ở bản dựng).
- AI: `src/loi/ai/` (yêu cầu, đọc trả lời, cảnh báo); khóa chỉ lưu localStorage `bvtd-cau-hinh-ai`, không đưa vào kho/tệp dự án. Cloudflare gọi qua lệnh Rust `goi_cloudflare_ai` (reqwest, API Cloudflare không có CORS).
- Không sửa tọa độ gốc trong lớp; thao tác đổi dữ liệu đi qua `capNhat`/`suaLop` (ghi nhật ký, hoàn tác được).
- Không thêm giá trị mặc định cho hệ tọa độ/kinh tuyến trục; chỉ thêm tỉnh vào `KTT_THAM_KHAO` (`src/loi/he-toa-do.ts`) khi đã đối chiếu văn bản (Thông tư 973/2001/TT-TCĐC) và ghi căn cứ.
- Bảng màu, biểu tượng theo phần mềm GPMB: biến CSS ở `:root` của `src/giao-dien/giao-dien.css` (theo `apps/desktop/src/giao-dien.css` của kho phanmemGPMB), biểu tượng nét `src/giao-dien/BieuTuong.tsx`.

- Hình học: mọi phép vùng đi qua `src/loi/phan-tich/hinh-hoc.ts` (`lamHopLe`); không dùng `buffer(0)` để sửa vùng (làm mất phần). Không cộng diện tích theo đỉnh khi vùng có thể tự cắt.
- Vùng nhiều phần: phần đầu ở `toaDo`/`lo`, phần sau ở `phanThem`. Mã mới không đọc thẳng `toaDo` của vùng mà dùng `vanhCua`, `cacPhanVung`, `doiToaDo`, `dienTichDoiTuong`, `moiToaDo` (`src/loi/kieu.ts`). Sửa đỉnh: `src/loi/sua-dinh.ts` (thuần) + `src/giao-dien/sua-dinh-ban-do.ts`; không dùng ol Modify vì làm lệch số lẻ của đỉnh không sửa.

## Thêm định dạng nhập
1. Viết bộ đọc trả `LopDuLieu` trong `src/loi/nhap/` (giữ thuộc tính, ghi `canhBao`), kiểm thử với tệp mẫu tổng hợp trong `test/mau/`.
2. Đăng ký đuôi tệp ở `nhap/tep.ts` hoặc `nhap/nhom.ts` (tệp đi kèm), thêm vào `accept` của ô chọn tệp trong `UngDung.tsx`.
3. Định dạng GDAL đọc được: thêm đuôi vào `DUOI_GDAL` (`nhap/gdal-mapinfo.ts`) — dữ liệu chuyển qua MIF trong bộ nhớ rồi đọc bằng `docMif`.

## Gói "Rừng theo xã" (.gpmbrung)
- Dựng: `NODE_OPTIONS="--max-old-space-size=8192" npx tsx tools/dong-goi-rung.mts <thư mục gói tách theo ranh> <tệp ra.gpmbrung>` (cần Node ≥ 22.5 có `node:sqlite`). Đầu vào là `chi-muc-goi-rung.json` + `xa-*.gpkg` do bước tách theo ranh của module MapInfo tạo.
- Định dạng (`src/loi/rung/goi-du-lieu.ts`): ZIP gồm `chi-muc.json` + `xa/<ma>.bin`; mỗi khối nén deflate: "GRX1" | độ dài JSON | thuộc tính theo cột | tọa độ nguyên cm (delta zigzag varint). Điểm không nằm đúng lưới 1 cm thì báo lỗi, không làm tròn. Chỉ giữ trường trong `TRUONG_GIU` (không tên chủ rừng).
- Lưu trong máy: IndexedDB `ban-ve-rung` (`src/giao-dien/kho-rung.ts`); lớp của xã có `tenTep = rung-xa:<ma>:<qh|ht|ranh>`; tô màu theo nhóm qua `KieuHienThi.mauTheo`. Ranh 75 xã: `public/du-lieu/ranh-75-xa-phuong-son-la.geojson`.
- Gói phiên bản 2 (nhiều chủ đề): chỉ mục thêm `chuDe`, `tenChuDe`, `luoi` (1000 = mm), `saiSoLuoi`, `lop[]` (tên, trường tô màu, bảng màu, `loc` theo trường, `macDinhTat`). Lưu trong máy theo khóa `chi-muc:<chủ đề>`, `<chủ đề>:xa:<mã>` (khóa cũ tự chuyển). Mã xã mọi gói = `stt` trong ranh 75 xã.
- HTR 2025 từ shapefile: `npx tsx tools/dong-goi-shp-rung.mts <.shp> public/du-lieu/ranh-75-xa-phuong-son-la.geojson <ra.gpmbrung>` (gán theo trường XA, kiểm .prj VN-2000 KTT 105° k 0,9996, giữ trường `TRUONG_HTR`).
- Quy hoạch tỉnh từ DGN V8: `npx tsx tools/dong-goi-qh-dgn.mts <.dgn> <ranh75.geojson> <ra.gpmbrung> <KTT> <múi>` (hệ bắt buộc nhập — DGN không ghi hệ).
- Quy hoạch Khu du lịch quốc gia Mộc Châu từ DWG: `npx tsx tools/dong-goi-qh-dwg.mts <Xref_SDD_bao00.dwg> <ranh75.geojson> <ra.gpmbrung> 104 3 <Xref_SDD_00.dwg>` (tệp cuối bổ sung các vùng ở lớp `DAT_…` không ghi giai đoạn); CI: ô `kdl_rar` của workflow "Dựng gói dữ liệu theo xã".
- Mỏ khoáng sản từ shapefile: `npx tsx tools/dong-goi-mo-ks.mts <thư mục VN2000_KTT104_mui3> <ranh75.geojson> <ra.gpmbrung> <ngày dữ liệu>`. Đối tượng điểm lưu thành vành một đỉnh (`diemCuaLo`); `veChamNho` để bản đồ cả tỉnh vẽ hình nhỏ thành chấm. Bộ WGS84 đi kèm dữ liệu dùng dấu góc xoay ngược với định nghĩa EPSG:6960 (lệch đến 0,74 m), nên chỉ dùng bộ VN-2000.
- Các gói từ bản vẽ, shapefile: `NODE_OPTIONS="--max-old-space-size=12000"`; tọa độ gốc là số thực → lưới 1 mm, sai số ≤ 0,5 mm, kiểm lại từng điểm.
- Đo tốc độ giao diện: `node tools/do-toc/do.cjs <thư mục bản dựng>` so với `tools/do-toc/moc.json`; thêm `--ghi` để ghi mốc mới khi chủ ý đổi. Cần Playwright và Chromium.
- Ảnh nền ngoại tuyến: `python3 tools/dong-goi-nen-ngoai-tuyen.py public/du-lieu/ranh-75-xa-phuong-son-la.geojson <ra.gisnen>` (cần numpy, pillow, shapely, rasterio; khoảng 5 phút). Đổi năm ảnh thì sửa danh sách `NGAY`. Trên CI: ô `nen` của workflow "Dựng gói dữ liệu theo xã", gõ `co`. Mã đọc ở `src/loi/nen/goi-nen.ts`, kho `gis-nen` ở `src/giao-dien/kho-nen.ts`.
- Bảng giá đất, phí, lệ phí, căn cứ: `node tools/doi-bang-gia-dat.mjs <thư mục mã nguồn trang tra cứu TTHC đất đai>` ghi `public/du-lieu/bang-gia-dat-son-la.json`. Có nghị quyết mới thì cập nhật ở trang tra cứu trước, chạy lại lệnh, rồi chạy `test/dot-12.test.ts`. Mã tính ở `src/loi/gia-dat/`.
- **Không đưa gói hay dữ liệu rừng thật vào kho.**

- Đọc, ghi ZIP theo đoạn: `src/loi/zip-doan.ts` (không ZIP64, dưới 4 GB). Tự nạp gói: `src/giao-dien/tu-nap-goi.ts` + lệnh Rust `liet_ke_goi`, `doc_doan_goi` (chỉ đuôi `.gpmbrung`, chỉ đọc). `ghiGoiTheoXa` ghi khóa tạm `tam:` rồi mới thay gói cũ trong một giao dịch.
- Nhóm gói bản đồ: `src/loi/rung/nhom-goi.ts` (chia nhóm, không phụ thuộc giao diện), `src/giao-dien/HopNhomGoi.tsx`. Lưu localStorage `bvtd-nhom-goi` theo `chuDe` của gói nên thay gói vẫn giữ nhóm. Chưa lưu gì thì dùng `NHOM_SAN`.
- Sao lưu `.gisluu`: `src/giao-dien/sao-luu.ts`. Thêm khóa cài đặt mới (localStorage) thì bổ sung vào `KHOA_RIENG` hoặc `KHOA_CHUNG` ở đó.
- Cột, nhãn, nối Excel: `src/loi/cot-bang.ts` + `HopCot.tsx`; ô tìm: `src/loi/tim-kiem.ts` + `OTim.tsx`; GPX: `src/loi/nhap/gpx.ts`.
- Tab dự án: `src/giao-dien/kho-du-an.ts` (`useDuAn` giữ danh sách `TabDuAn`; `capNhat`, `hoanTac` gắn với tab lúc dựng nên việc nền xong muộn vẫn ghi đúng tab), `ThanhTab.tsx`, mục "tab" trong `UngDung.tsx`. Trạng thái giao diện riêng từng tab nằm ở `GiaoDienTab`: thêm loại kết quả mới gắn với dự án thì bổ sung vào đó. Tự lưu: khóa `tab:<phiên>` trong IndexedDB `ban-ve-tu-luu`, `chonGiu` quyết định bản nào được giữ; hai khóa cũ `du-an`, `du-an-truoc` vẫn đọc được.
- Chồng lấn: `src/loi/phan-tich/chong-lan.ts` (từng cặp, `tongHop` cộng theo lớp và theo đối tượng), `lop-phan-chong.ts`, `HopChongLan.tsx`, `BangChongLan.tsx`. Lớp của tab khác có mã `<mã tab>/<mã lớp>`. `phienConDung` so tham chiếu `doiTuong` để biết kết quả đã cũ.
- Xem hai tab: `BanDoPhu.tsx`; cùng di chuyển là hai bản đồ OpenLayers dùng chung một `View` (`khungChung`). Thứ tự tab: khóa `thu-tu:<lần chạy>` trong kho tự lưu.
- Ảnh vệ tinh kèm thửa: `src/loi/xuat/anh-thua.ts` (khung, JGW, vẽ ranh), `giao-dien/anh-ve-tinh.tsx` (nguồn ảnh, tải), dùng ở `HopToaDoThua.tsx`, `HopSoDo.tsx`.
- Lập hồ sơ: `src/loi/xuat/so-do.ts` (hình và PDF, Word sơ đồ), `src/loi/phan-tich/thu-hoi.ts` (thu hồi, so ranh), `src/loi/xuat/thu-hoi-excel.ts` (Excel; `xuatNhapGpmb` phải khớp tiêu đề cột mẫu nhập của phần mềm GPMB), `src/loi/anh-hien-truong.ts`. Mẫu lưu sẵn và dự án gần đây: `src/loi/mau-luu.ts`; thêm khóa mới thì thêm vào `KHOA_RIENG` ở `sao-luu.ts`.
- Biên tập kiểu CAD: hàm hình học ở `src/loi/bien-tap.ts` (thuần, hệ phẳng, ném `LoiBienTap`); thao tác bản đồ ở `bien-tap-ban-do.ts` (`ganBienTap`, chỉ báo `ThayDoi`); bảng lệnh ở `ThanhBienTap.tsx`; ghi vào dự án ở `btApDung` trong `UngDung.tsx`. Thêm lệnh: mã `CongCu`, lời nhắc trong `nhac`, nút trong `ThanhBienTap`, biểu tượng `bt-<mã>`. Phép giữ ranh chung, cắt và kéo dài vùng, kéo giãn, dãy, chép thuộc tính ở `src/loi/bien-tap-ranh.ts`.
- Danh sách tính tiền đất là trường tùy chọn `DuAn.tienDat`; kiểm tra dự án trống dùng `coNoiDung`, không dùng `lop.length`. Gợi ý vị trí: `src/loi/gia-dat/vi-tri.ts` (bảng `HANG` theo khoản 1 Điều 4). Mặt tiền: `timMatTien`. Nhãn trên bản đồ: `nhan-gia.ts`; lớp tô màu: `ban-do-gia.ts` (mã lớp ở `tienDat.lopGia`); sơ đồ trong phiếu Word: `giao-dien/so-do-tien.ts`.
- Vẽ thửa, xuất tọa độ: `src/loi/xuat/toa-do-thua.ts` (gộp mốc chung, mọi định dạng lấy từ một bảng đã làm tròn) + `HopToaDoThua.tsx`. Không nhúng ảnh Google: điều khoản Google Maps Platform mục 3.2.3 cấm số hóa từ nội dung Google Maps và dùng cùng bản đồ khác.
- Hướng dẫn F1 đọc thẳng `docs/02-huong-dan-su-dung.md` lúc dựng: sửa tài liệu là sửa luôn hướng dẫn. Mỗi mục là một tiêu đề `##`.
- Tên cột hiển thị: `src/loi/ten-cot.ts`; tệp GIS xuất ra giữ tên trường gốc.

## Vùng biến động, bản đồ cho điện thoại
- `loi/bien-dong/sentinel.ts` tìm và đọc cảnh từ bucket `sentinel-cogs` (không cần khóa), chỉ đọc đoạn ảnh cần. Đổi kho thì sửa `KHO_SENTINEL` và `connect-src` trong `tauri.conf.json`.
- `loi/bien-dong/khoanh.ts` ghép mốc, khoanh vùng; `nen/bien-dong-nen.ts` giữ ảnh đã đọc ở luồng nền để khoanh lại không phải tải.
- `dien-thoai/xem.html`, `xem.js` là khuôn của tệp HTML xuất ra; không dùng thư viện ngoài, CSP trong tệp chặn mọi yêu cầu mạng. `loi/xuat/dien-thoai.ts` nhét dữ liệu nén vào khuôn.
- `loi/ghi-chu-thuc-dia.ts` đọc tệp ghi chú do `xem.js` lưu ra. Đổi trường trong tệp thì sửa cả hai nơi và tăng `phien_ban`; bản cũ từ chối tệp có `phien_ban` lớn hơn. Lớp ghi chú nhận ra qua `tenTep = ghi-chu-dt:<mã bản đồ>`.
- `loi/bien-dong/doi-chieu.ts`: vùng quá 200 đỉnh được chia ô trước khi giao với bản đồ (`chiaO`) rồi cộng lại (`gopO`). Không chia thì vùng lớn ranh răng cưa chậm gấp nhiều lần.
- So bằng thanh trượt: `SoTruot.tsx`, hai bản đồ dùng chung một `View`, bản bên phải cắt bằng `clip-path`.

## Tài nguyên lớn
`vite.config.ts` phục vụ/chép lúc dựng: `/cesium/`, `/gdal/` (gdal3.js ~40 MB WebAssembly), `/ocr/` (Tesseract + dữ liệu tiếng Việt), `/phong/`, `/fonts/` (thư mục `apps/ban-ve/tai-nguyen/`). Không tải gì từ Internet lúc chạy, trừ nền bản đồ.

## GDAL cho bảng MapInfo lớn (module rừng)
- `public/gdal-memfs.worker.js`: luồng GDAL riêng, ghi tệp vào MEMFS theo khối 16 MB rồi mở bằng đường dẫn `/input/…`
  (`layGdalMemfs` trong `nhap/gdal-mapinfo.ts`). Không dùng `open(File[])` của gdal3.js cho tệp lớn: trong worker, gdal3.js gắn
  WORKERFS và Chromium phình bộ nhớ không giới hạn (đã đo > 9 GB với .MAP 552 MB, không xong). Bảng rừng toàn tỉnh: ~1,5 GB RAM.
- Xuất GeoPackage cả tỉnh: tệp ra không nằm trong MEMFS. `moDia(tên)` mở tệp tạm trong OPFS (`gdal-tam`) rồi chuyển việc đọc, ghi của tệp đó trong
  `/output` xuống đĩa; `layDia()` trả `File` nằm trên đĩa, `xuatGpkgRung` đọc từng khối 8 MB đưa cho `taiXuongDan`; `boDia()` xóa tệp tạm. Máy không
  hỗ trợ thì quay về MEMFS, đọc theo đoạn. Bảng 300.000 lô: cách cũ 4,86 GB RAM rồi lỗi, cách mới 1,2–1,6 GB.
- gdal3.js dùng lại lớp nguồn giữa các lệnh `ogr2ogr`: `-spat` **không kèm `-sql`** để lại bộ lọc không gian → lệnh sau (kể cả
  SQLite dialect) trả thiếu đối tượng. `-spat` kèm `-sql` SQLite không bị. Sau lượt dùng `-spat` đơn lẻ phải gọi `datLaiBoLoc`
  (`rung/tach-xa.ts`); có kiểm thử ở `test/rung.test.ts`.
- Tách theo xã: một lượt khung bao (`MbrMinX…`, SQLite dialect), rồi mỗi xã `-where` + `-spat` theo khung (đọc theo chỉ mục không gian).
- Tách theo ranh (`rung/ranh-xa.ts`): (1) `viTriLo` một lượt SQLite: khung, `ST_PointOnSurface`, `ST_Area`; (2) sơ bộ trong JS bằng
  lưới cạnh 2 km (`ChiMucRanh`): lô có khung không chạm cạnh ranh → gán theo điểm; (3) lô chạm cạnh chép theo nhóm `FID` (≤1 500/nhóm,
  dãy liền gộp `BETWEEN` — `FID IN` ≥ 5 000 phần tử làm trình phân tích OGR SQL hết bộ nhớ) vào GPKG tạm cùng lớp `ranh`, tính
  `ST_Area(ST_Intersection(...))` bằng SQL gốc của GPKG (Spatialite/GEOS); (4) `ganCuoi`. SQLite dialect nối hai nguồn dữ liệu quá chậm
  (> 10 phút/5 nghìn lô) — không dùng. Spatialite trong gdal3.js không có `MakeValid`; `ST_Buffer(hình tự cắt, 0)` chỉ giữ một thùy
  của hình nơ nên ghép thêm `ST_Buffer(ST_Reverse(hình), 0)` (có kiểm thử).

## Nâng phiên bản
Bản phát hành tự đánh số trên CI (mục "Cập nhật phần mềm tự động"). Build tại máy dùng: `apps/ban-ve/package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` (và mục `ban-ve-toa-do` trong `src-tauri/Cargo.lock`).

## Lưu ý Tauri
`src-tauri/Cargo.lock` ghim `tauri 2.12.0`, `tauri-macros 2.7.0`, `tauri-build 2.7.0` như phần mềm GPMB. Không `cargo update` tràn: tổ hợp tauri 2.11.x + tauri-macros 2.8.x không biên dịch được (lỗi `UnexpectedMenuKind`).
CSP (`tauri.conf.json`) chỉ mở máy chủ ảnh nền Esri/OSM, Esri Wayback (wayback/metadata.maptiles.arcgis.com, s3-us-west-2.amazonaws.com cho tệp cấu hình), Gemini; `'wasm-unsafe-eval' 'unsafe-eval'` cần cho gdal3.js/Cesium. `Lưu` mở tệp bằng `mo_tep_ghi_lai` (chỉ đường dẫn người dùng đã chọn trong phiên, `TepDaLuu`) hoặc `mo_tep_ghi_dan` (hộp thoại), ghi từng đoạn bằng `ghi_tiep` vào tệp tạm cạnh tệp đích, `dong_tep_ghi_dan` mới đổi tên thay tệp cũ. Thêm nguồn nền mới phải thêm máy chủ vào CSP và `NGUON_NEN` (`BanDo2D.tsx`).

**Đồ họa, bộ nhớ.** `DiaCau3D.tsx` chạy `requestRenderMode`: sửa gì làm đổi hình 3D mà không qua camera hay lớp ảnh thì phải gọi `veLai()`, nếu không màn hình đứng ở hình cũ. Ngữ cảnh WebGL không giữ bộ đệm, nên chụp ảnh phải vẽ và chụp trong cùng một lượt. `src-tauri/src/may.rs` đặt biến `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` trước khi tạo cửa sổ khi bật Chế độ đồ họa nhẹ; không dùng `additionalBrowserArgs` của Tauri vì nó thay hết tham số mặc định. Các cửa sổ mở cùng lúc phải cùng tham số, nên lựa chọn mới chờ tới khi mọi cửa sổ đã đóng. Cầu chì RAM: `src/nen/cau-chi-bo-nho.ts`, không bao giờ dừng luồng `ghi`.

**Trần đồ họa.** Các mức ở `src/giao-dien/tran-do-hoa.ts`. 3D: lớp trải ảnh gộp tối đa `NHOM_3D` nhóm liền nhau theo vị trí trong bảng lớp; `henTran` trong `DiaCau3D.tsx` tăng `maximumScreenSpaceError` khi vượt `TRAN_3D`. Đếm ảnh trên card phải cộng cả `texture` và `textureWebMercator` của Cesium. 2D: `VeLopNang.xemTran` giảm độ nét khi tổng ảnh vượt `TRAN_2D`.

**Nhật ký máy.** `src/nen/nhat-ky-may.ts` và `src-tauri/src/nhat_ky.rs`. Thêm hàm nền nặng thì thêm tên vào `TEN_VIEC`. Chỉ gửi số đếm và tên chức năng, không gửi tên lớp, tên tệp, tọa độ. Lối thoát nào không qua `RunEvent::Exit` (như bộ cập nhật) phải tự gọi `nhat_ky::ket_thuc`, nếu không lần sau sẽ báo nhầm là tắt đột ngột.

## CI
`.github/workflows/build-windows.yml`: kiểm thử (Ubuntu) → `cargo test` + bộ cài NSIS (Windows), tệp ở Artifacts `gis-son-la-windows-setup`. Chạy mỗi lần đẩy mã.

## Cập nhật phần mềm tự động
- Mỗi lần đẩy lên `main`, CI đặt phiên bản `1.1.<số lần chạy − 52>`, đóng gói có ký bản cập nhật (secret `TAURI_SIGNING_PRIVATE_KEY`, khóa không mật khẩu; không nằm trong kho), tạo bản phát hành `ban-ve-v0.2.N` (bộ cài + `.sig` + `latest.json`, ghi chú = các commit của lần đẩy) và chép `latest.json` vào bản phát hành cố định `cap-nhat`.
- Phần mềm đã cài (`src-tauri/src/cap_nhat.rs`, `src/giao-dien/CapNhat.tsx`): 4 s sau khi mở và mỗi 3 giờ đọc `https://github.com/letunglam1992/phanmemGIS/releases/download/cap-nhat/latest.json`; có bản mới thì hiện nút cam "Cập nhật phần mềm (x.y.z)" ở thanh trạng thái → xem thay đổi → "Cập nhật ngay": tải, **kiểm chữ ký** với `src-tauri/khoa-cap-nhat.pub` (trùng `plugins.updater.pubkey`, `cargo test` kiểm), cài đè chế độ passive, mở lại. Bấm số phiên bản để kiểm tra thủ công.
- Điều kiện: kho phải công khai (ứng dụng không mang mã truy cập GitHub). Chưa có secret → CI chỉ đóng gói, cảnh báo, không phát hành.
- Mất khóa bí mật → tạo cặp khóa mới (`npx tauri signer generate`), thay `.pub` ở 2 chỗ, cài tay một lần.
- Phiên bản trong `package.json`/`tauri.conf.json` (0.1.0) chỉ dùng khi build tại máy; bản phát hành lấy số từ CI.

## Tên và biểu tượng
- Tên hiển thị "GIS Sơn La" (trước 12/2026: "Bản vẽ – Tọa độ"). **Giữ nguyên** `identifier` `vn.sonla.banve-toado`, đuôi `.bvtd`, tên khóa IndexedDB/localStorage, tên tệp chạy `ban-ve-toa-do.exe`: đổi là mất dữ liệu trên máy đã cài.
- `src-tauri/doi-ten.nsh`: bộ cài tự gỡ bản mang tên cũ (giữ dữ liệu), tạo lại lối tắt. `src-tauri/thu-doi-ten.ps1` thử việc này trên Windows ở mỗi lần CI; không đạt thì không phát hành.
- Biểu tượng: `public/bieu-tuong.svg`; các cỡ ở `src-tauri/icons` (cỡ 16–24 trong `icon.ico` là hình giản lược).
- Tài khoản: `src/loi/tai-khoan.ts` (localStorage `bvtd-tai-khoan`, PBKDF2-SHA256). Dữ liệu riêng từng người đọc, ghi qua `khoaRieng(khoa)`; tài khoản đầu giữ khóa gốc.
- Hướng dẫn từng bước: `src/giao-dien/bai-huong-dan.ts` (nội dung, bộ chọn phần tử) + `HuongDanBuoc.tsx`. Đổi `data-nut`, `data-truong` thì sửa bài tương ứng; `test/dot-20.test.ts` kiểm các mã này còn trong mã nguồn. Nút ? trong hộp thoại tra theo tên hộp ở `PHAN_CUA_HOP` (`van-ban-huong-dan.tsx`).
- Dự án luyện tập: `src/loi/luyen-tap.ts`, số liệu tự đặt.
- Ô gõ tìm: `GoTim.tsx` gắn một lần ở `main.tsx`, tự áp dụng cho mọi `<select>` từ 8 mục; thứ tự khớp ở `src/loi/tim-muc.ts`.
- Nhóm lớp: trường `nhom` của `LopDuLieu`, mọi thao tác ở `src/loi/nhom-lop.ts`; chèn lớp mới phải giữ các lớp cùng nhóm liền nhau (`gomNhom`).
- Trọn bộ hồ sơ: `ho-so.ts` chỉ gọi lại hàm tính, hàm xuất sẵn có. Thêm tài liệu mới: thêm vào `TAI_LIEU`, `LAM`, `NHOM`.
