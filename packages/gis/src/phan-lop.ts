/**
 * Bảng phân lớp đối tượng bản đồ địa chính — mục I Phụ lục số 21 kèm theo Thông tư số 26/2024/TT-BTNMT
 * (quy định kỹ thuật về đo đạc lập bản đồ địa chính; điểm d khoản 1 Điều 16). Điểm b khoản 8 Điều 8 Thông tư
 * số 23/2025/TT-BNNMT bãi bỏ các đối tượng "Địa giới huyện" (lớp 44) và "Mốc địa giới huyện" (lớp 45) tại mục I
 * Phụ lục 21 — hai lớp này không còn trong bảng; các lớp khác giữ nguyên.
 *
 * Dùng để hiển thị ý nghĩa lớp khi cán bộ cấu hình và để cảnh báo khi lớp được chọn làm ranh thu hồi
 * trùng một lớp đã có nghĩa khác theo Phụ lục 21. Điểm d khoản 1 Điều 16 cho phép "tận dụng các lớp bản đồ số
 * còn bỏ trống để thể hiện yếu tố thuộc tính khác của thửa đất" — nên lớp địa phương (vd. 40 thửa đã thu hồi,
 * 62 ghi chú GPMB) là hợp lệ nhưng phải do cán bộ xác nhận, phần mềm không tự khẳng định.
 */
export const LOP_PL21: Readonly<Record<number, string>> = {
  1: "Đường bình độ",
  2: "Loại đất hiện trạng",
  3: "Ghi chú độ cao, bình độ",
  4: "Diện tích thửa đất",
  5: "Tỷ sâu, tỷ cao",
  6: "Điểm thiên văn, tọa độ, độ cao Quốc gia",
  7: "Điểm độ cao kỹ thuật",
  8: "Điểm địa chính, điểm khống chế đo vẽ",
  9: "Ghi chú số hiệu điểm, độ cao",
  10: "Ranh giới thửa đất hiện trạng",
  11: "Điểm nhãn thửa (tâm thửa)",
  12: "Ký hiệu/ghi chú độ rộng bờ thửa",
  13: "Số thứ tự thửa đất và đường kẻ nhãn thửa",
  14: "Tường nhà",
  15: "Điểm nhãn nhà",
  16: "Ký hiệu tường, ghi chú về nhà",
  17: "Đối tượng điểm có tính kinh tế",
  18: "Đối tượng điểm có tính văn hóa",
  19: "Đối tượng điểm có tính xã hội",
  20: "Đường ray",
  21: "Chỉ giới đường sắt",
  22: "Phần trải mặt, lòng đường",
  23: "Chỉ giới đường (là ranh thửa)",
  24: "Chỉ giới đường nằm trong thửa",
  25: "Đường nửa tỷ lệ (1 nét)",
  26: "Ký hiệu/ghi chú độ rộng đường",
  27: "Cầu",
  28: "Tên đường, tên phố",
  29: "Loại đất pháp lý (theo giấy tờ)",
  30: "Đường mép nước",
  31: "Đường bờ",
  32: "Kênh, mương, rãnh thoát nước",
  33: "Giới hạn thủy văn nằm trong thửa",
  34: "Suối, kênh, mương nửa tỷ lệ",
  35: "Ký hiệu/ghi chú thủy văn",
  36: "Cống, đập",
  37: "Đường mặt đê",
  38: "Giới hạn chân đê",
  39: "Tên sông, hồ, ao, suối, kênh, mương",
  40: "Biên giới quốc gia",
  41: "Mốc biên giới quốc gia",
  42: "Địa giới tỉnh",
  43: "Mốc địa giới tỉnh",
  46: "Địa giới xã",
  47: "Mốc địa giới xã",
  48: "Tên địa danh, cụm dân cư",
  49: "Loại đất trước chỉnh lý",
  50: "Chỉ giới quy hoạch, hành lang giao thông",
  51: "Mốc giới quy hoạch",
  52: "Phân vùng địa danh",
  53: "Phân vùng chất lượng",
  54: "Phân mảnh bản đồ",
  55: "Mạng lưới điện",
  56: "Mạng thoát nước thải",
  57: "Mạng viễn thông",
  58: "Mạng cấp nước",
  59: "Ranh giới hành lang lưới điện",
  61: "Ranh giới thửa đất theo giấy tờ",
  63: "Trình bày khung",
};

/** Lớp ranh thửa theo Phụ lục 21: 10 (hiện trạng), 61 (theo giấy tờ). */
export const LOP_RANH_THUA_PL21 = [10, 61] as const;

/** Tên lớp theo Phụ lục 21; lớp không có trong bảng là lớp bỏ trống (địa phương tận dụng). */
export function tenLopPl21(lop: number): string | null {
  return LOP_PL21[lop] ?? null;
}

/** BĐ-21 (1.3.11): Phụ lục 21 ghi "Là ranh giới thửa" — lớp tham gia khép thửa ngoài lớp 10, 61. */
export const LOP_LA_RANH_THUA_PL21 = [21, 23, 31, 32, 38] as const;
/** BĐ-21 (1.3.11): Phụ lục 21 ghi "Không là ranh giới thửa" / "Không tham gia vào tạo thửa" — không dùng khép thửa. */
export const LOP_KHONG_RANH_THUA_PL21: readonly number[] = [24, 33];

export type VaiTroLop = "RANH_THUA" | "NHAN_THUA" | "SO_THUA" | "DIEN_TICH" | "LOAI_DAT" | "SO_TO" | "CHU_SU_DUNG" | "RANH_GPMB" | "NUT_THUOC_TINH" | "NHAN_HIEN_TRANG" | "DO_VUOT_RANH";
export const TEN_VAI_TRO: Record<VaiTroLop, string> = {
  RANH_THUA: "Ranh thửa",
  NHAN_THUA: "Nhãn thửa",
  SO_THUA: "Số thửa",
  DIEN_TICH: "Diện tích",
  LOAI_DAT: "Loại đất",
  SO_TO: "Số tờ",
  CHU_SU_DUNG: "Chủ sử dụng",
  RANH_GPMB: "Ranh GPMB / thu hồi",
  NUT_THUOC_TINH: "Nút thuộc tính",
  NHAN_HIEN_TRANG: "Nhãn hiện trạng GPMB",
  DO_VUOT_RANH: "Nét đo vượt ranh thu hồi",
};
/** Lớp đúng vai trò theo Phụ lục 21 (vai trò không có lớp trong PL 21 → danh sách trống). */
const LOP_DUNG: Record<VaiTroLop, readonly number[]> = {
  RANH_THUA: [10, 61, ...LOP_LA_RANH_THUA_PL21],
  NHAN_THUA: [13],
  SO_THUA: [13],
  DIEN_TICH: [4],
  LOAI_DAT: [2, 29],
  SO_TO: [63],
  CHU_SU_DUNG: [],
  RANH_GPMB: [],
  NUT_THUOC_TINH: [],
  NHAN_HIEN_TRANG: [],
  DO_VUOT_RANH: [],
};
const GHI_CHU_VAI_TRO: Partial<Record<VaiTroLop, string>> = {
  CHU_SU_DUNG: "PL 21 không có lớp tên chủ — tên người sử dụng đất thuộc sổ mục kê (điểm b khoản 6 Điều 13)",
  RANH_GPMB: "PL 21 không có lớp ranh thu hồi — chỉ giới thu hồi bổ sung lên bản đồ theo khoản 7 Điều 13",
  SO_TO: "PL 21: số hiệu mảnh ghi ở khung (lớp 63)",
  DO_VUOT_RANH: "Đo không trọn thửa, đo vượt ra ngoài ranh thu hồi 1,5–2,0 cm trên bản đồ (khoản 3 Điều 15)",
};

export interface DongDoiChieuPl21 {
  /** Khóa xác nhận: "VAI_TRO:lớp" */
  khoa: string;
  vaiTro: VaiTroLop;
  lop: number;
  /** Nghĩa của lớp theo PL 21 (null = lớp bỏ trống trong PL 21) */
  tenPl21: string | null;
  /** DUNG: đúng vai trò PL 21; TAN_DUNG: lớp bỏ trống được tận dụng (điểm d khoản 1 Điều 16); LECH: lớp đã có nghĩa khác */
  trangThai: "DUNG" | "TAN_DUNG" | "LECH";
  ghiChu: string;
}

/**
 * BĐ-20 (1.3.11, QD-55) — Đối chiếu cấu hình lớp đang dùng với mục I Phụ lục số 21 TT 26/2024/TT-BTNMT. Lớp đúng vai trò →
 * "Đúng PL 21"; lớp không có trong PL 21 → "Tận dụng lớp bỏ trống" (điểm d khoản 1 Điều 16 cho phép); lớp đã có nghĩa khác
 * trong PL 21 → "Lệch PL 21" (cán bộ xác nhận trước khi tạo hồ sơ từ bản đồ). Lớp 24, 33 làm ranh thửa luôn là lệch.
 */
export function doiChieuPl21(ch: {
  ranhThua: number[]; nhanThua: number[]; soThua: number[]; soTo: number[]; chuSuDung: number[]; ranhGpmb: number[];
  dienTich?: number[]; loaiDat?: number[]; nutThuocTinh?: { lop: number[] } | null; nhanHienTrang?: number[]; doVuotRanh?: number[];
}): DongDoiChieuPl21[] {
  const vaiTro: [VaiTroLop, number[]][] = [
    ["RANH_THUA", ch.ranhThua], ["NHAN_THUA", ch.nhanThua], ["SO_THUA", ch.soThua], ["DIEN_TICH", ch.dienTich ?? []],
    ["LOAI_DAT", ch.loaiDat ?? []], ["SO_TO", ch.soTo], ["CHU_SU_DUNG", ch.chuSuDung], ["RANH_GPMB", ch.ranhGpmb],
    ["NUT_THUOC_TINH", ch.nutThuocTinh?.lop ?? []], ["NHAN_HIEN_TRANG", ch.nhanHienTrang ?? []], ["DO_VUOT_RANH", ch.doVuotRanh ?? []],
  ];
  const out: DongDoiChieuPl21[] = [];
  for (const [v, ds] of vaiTro)
    for (const lop of [...new Set(ds)]) {
      const ten = tenLopPl21(lop);
      const khongRanh = v === "RANH_THUA" && LOP_KHONG_RANH_THUA_PL21.includes(lop);
      const trangThai = LOP_DUNG[v].includes(lop) && !khongRanh ? "DUNG" : ten || khongRanh ? "LECH" : "TAN_DUNG";
      const ghiChu = khongRanh
        ? "PL 21 ghi lớp này không là ranh giới thửa — không dùng khép thửa"
        : trangThai === "DUNG"
          ? v === "RANH_THUA" && lop !== 10 && lop !== 61 ? "PL 21: là ranh giới thửa" : "Đúng vai trò theo PL 21"
          : trangThai === "TAN_DUNG"
            ? `Lớp bỏ trống trong PL 21, được tận dụng (điểm d khoản 1 Điều 16)${GHI_CHU_VAI_TRO[v] ? ` · ${GHI_CHU_VAI_TRO[v]}` : ""}`
            : `PL 21: lớp ${lop} là “${ten}”${GHI_CHU_VAI_TRO[v] ? ` · ${GHI_CHU_VAI_TRO[v]}` : ""}`;
      out.push({ khoa: `${v}:${lop}`, vaiTro: v, lop, tenPl21: ten, trangThai, ghiChu });
    }
  return out;
}

/** Khóa các dòng lệch PL 21 chưa được xác nhận. */
export const lechChuaXacNhan = (ds: DongDoiChieuPl21[], daXacNhan: string[] | undefined) => ds.filter((d) => d.trangThai === "LECH" && !(daXacNhan ?? []).includes(d.khoa));
