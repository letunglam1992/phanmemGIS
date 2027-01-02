/**
 * Tên cột dễ đọc cho màn hình và báo cáo. Chỉ ghi trường đã biết chắc nghĩa (gói mỏ khoáng sản, quy hoạch, bản đồ rừng theo bộ trường
 * của ngành lâm nghiệp); trường lạ giữ nguyên tên. Dữ liệu và tệp GIS xuất ra luôn giữ tên trường gốc.
 */
const TEN: Record<string, string> = {
  // mỏ khoáng sản
  hinh: "Loại hình", MA: "Mã", TEN: "Tên", LOAI_KS: "Loại khoáng sản", PHU_LUC: "Phụ lục", MUC: "Mục trong phụ lục", XA_BIEU: "Xã ghi trong Biểu", XA_TOADO: "Xã theo tọa độ",
  DT_BIEU: "Diện tích theo Biểu (ha)", DT_TINH: "Diện tích tính từ tọa độ (ha)", LECH_PT: "Chênh lệch diện tích (%)", SO_KHU: "Số khu", SO_DIEM: "Số điểm góc", TINH_TRANG: "Tình trạng", GHI_CHU: "Ghi chú", DA_SUA: "Nội dung đã sửa", CAN_KT: "Cần kiểm tra",
  // rừng
  nguon_stt: "Số thứ tự trong tệp gốc", tk: "Tiểu khu", TK: "Tiểu khu", khoanh: "Khoảnh", KHOANH: "Khoảnh", lo_rs: "Lô", LO: "Lô", LOCU: "Lô cũ", ddanh: "Địa danh", DIADANH: "Địa danh", dtich: "Diện tích trong bảng gốc (ha)", DTICH: "Diện tích trong bảng gốc (ha)",
  LDLR: "Trạng thái rừng, đất (ký hiệu)", LDLR_23: "Trạng thái rừng, đất 2023 (ký hiệu)", MALDLR: "Mã trạng thái rừng, đất", MALDLR_23: "Mã trạng thái rừng, đất 2023", MALR3: "Mã 3 loại rừng", MALR3_QD326: "Mã 3 loại rừng (QĐ 326)", malr3_QD3248: "Mã 3 loại rừng (QĐ 3248)",
  nhom_3lr: "Nhóm 3 loại rừng", nhom_hien_trang: "Nhóm hiện trạng rừng", namtr: "Năm trồng", NAMTR: "Năm trồng", captuoi: "Cấp tuổi", CAPTUOI: "Cấp tuổi", NGGOCR: "Nguồn gốc rừng (mã)", NGGOCRT: "Nguồn gốc rừng trồng (mã)", MDSD: "Mục đích sử dụng", MAMDSD: "Mã mục đích sử dụng", THUAD: "Số thửa", TOBANDO: "Số tờ bản đồ",
  xa: "Xã", XA: "Xã", MAXA: "Mã xã", huyen: "Huyện (cũ)", HUYEN: "Địa bàn quản lý", TT: "Số thứ tự",
  // quy hoạch
  ten_level: "Lớp trong bản vẽ", level: "Số lớp (level)", mau: "Màu trong bản vẽ", mau_dgn: "Số màu DGN", nhan: "Ký hiệu trên bản vẽ", ten_cach_m: "Chữ cách ký hiệu (m)", lop_ve: "Lớp vẽ trong bản vẽ", chieu_dai_km: "Chiều dài nét (km)", loai_dat: "Loại đất", giai_doan: "Giai đoạn", nhom: "Nhóm", dien_tich_ha: "Diện tích cả vùng (ha)", so_xa: "Số xã có vùng này", ty_le_trong_xa: "Phần nằm trong xã (%)",
  // phần mềm tự ghi
  tep: "Tệp nguồn", ban_ghi: "Số bản ghi", do_cao_gps_m: "Độ cao GPS (m)", thoi_gian: "Thời gian", so_diem: "Số điểm", bat_dau: "Bắt đầu", ket_thuc: "Kết thúc", doan: "Đoạn", moTa: "Mô tả",
  so_to: "Số tờ bản đồ", so_thua: "Số thửa", ten_chu: "Chủ sử dụng", dien_tich_thua_m2: "Diện tích cả thửa (m²)", dien_tich_thu_hoi_m2: "Diện tích thu hồi (m²)", dien_tich_con_lai_m2: "Diện tích còn lại (m²)", huong_chup: "Hướng chụp (độ)", anh: "Tên tệp ảnh",
  muc_gia: "Mức giá", gia_dat: "Giá đất (đồng/m²)", nguon_gia: "Nguồn giá", tien_du_tru: "Tiền dự trù (đồng)",
  loai: "Loại", dien_tich_m2: "Diện tích (m²)", chu_vi_m: "Chu vi (m)", bien_dong: "Biến động", loai_truoc: "Loại trước", loai_sau: "Loại sau", ten: "Tên", stt: "Số thứ tự", nguon: "Nguồn", tach_tu: "Tách từ",
  lop_a: "Lớp A", doi_tuong_a: "Đối tượng A", loai_a: "Loại của A", loai_b: "Loại của B", ty_le_a: "Tỷ lệ so với A (%)", lop_b: "Lớp B", doi_tuong_b: "Đối tượng B", ty_le_b: "Tỷ lệ so với B (%)", dai_hep: "Dải hẹp dọc ranh",
  chu_dau_tu: "Chủ đầu tư", tinh_trang: "Tình trạng", dien_tich_ho_so_ha: "Diện tích theo hồ sơ (ha)", ghi_chu: "Ghi chú",
  ndvi_truoc: "Chỉ số thực vật trước", ndvi_sau: "Chỉ số thực vật sau", thu_tu_kiem_tra: "Thứ tự cần kiểm tra", trong_loai_chu_y_ha: "Nằm trong loại chú ý (ha)", nam_trong: "Nằm trong",
  ket_qua_td: "Kết quả thực địa", ghi_chu_td: "Ghi chú thực địa", nguoi_ghi: "Người ghi", luc_ghi: "Lúc ghi", vi_tri_td: "Cách lấy vị trí", sai_so_dinh_vi_m: "Sai số định vị (m)", lop_ban_do: "Lớp trên bản đồ", doi_tuong: "Đối tượng", luc_sua_goc: "Lúc sửa (giờ quốc tế)",
};
export const tenCot = (c: string): string => (Object.hasOwn(TEN, c) ? TEN[c]! : c);
/** Tiêu đề cho cả bảng: hai trường cùng tên hiển thị thì ghi kèm tên gốc để không lẫn. */
export function tenCacCot(ds: string[]): string[] {
  const t = ds.map(tenCot), dem = new Map<string, number>();
  for (const x of t) dem.set(x, (dem.get(x) ?? 0) + 1);
  return t.map((x, i) => (dem.get(x)! > 1 ? `${x} [${ds[i]}]` : x));
}
