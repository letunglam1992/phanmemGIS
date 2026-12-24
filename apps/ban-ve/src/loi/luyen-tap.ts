/** Dự án luyện tập cho hướng dẫn từng bước: hình và tên tự đặt, ghi rõ ở tên dự án, tên lớp, cảnh báo để không lẫn với hồ sơ thật. */
import { duAnMoi } from "./du-an";
import { taoLop, type DoiTuong, type DuAn, type LopDuLieu, type ToaDo } from "./kieu";
import type { HeToaDo } from "./he-toa-do";

const TEP = "du-lieu-luyen-tap";
export const laLuyenTap = (da: DuAn) => da.lop.some((l) => l.tenTep === TEP);
const HE: HeToaDo = { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 };
const GOC: ToaDo = [500200, 2350100];
const vung = (id: string, nhan: string, ds: [number, number][], thuocTinh: DoiTuong["thuocTinh"] = {}): DoiTuong => ({ id, loai: "vung", nhan, toaDo: ds.map(([x, y]): ToaDo => [GOC[0] + x, GOC[1] + y]), thuocTinh });

export function duAnLuyenTap(): DuAn {
  const loai = ["ODT", "CLN", "LUC", "HNK"], thua: DoiTuong[] = [];
  for (let h = 0; h < 3; h++) for (let c = 0; c < 4; c++) {
    const n = h * 4 + c + 1, x = c * 40, y = 100 - h * 50;
    thua.push(vung(`lt-t${n}`, `${n}`, [[x, y], [x + 40, y], [x + 40, y + 50], [x, y + 50]], { "Số tờ": "1", "Số thửa": String(n), "Chủ sử dụng": `Hộ luyện tập ${Math.ceil(n / 2)}`, "Loại đất": loai[(n - 1) % 4]! }));
  }
  const lop = (ten: string, ds: DoiTuong[], mau: string, nen: number, i: number): LopDuLieu => {
    const l = taoLop(ten, "ve", HE, ds, i);
    return { ...l, tenTep: TEP, kieu: { ...l.kieu, mau, doDucNen: nen, netDay: 2.5, hienNhan: true }, canhBao: ["Dữ liệu luyện tập: hình, tên, loại đất tự đặt, không phải hồ sơ thật."] };
  };
  return {
    ...duAnMoi("LUYỆN TẬP (số liệu tự đặt)"),
    heLamViec: HE,
    lop: [
      lop("Thửa đất (luyện tập)", thua, "#ffd54f", 0.15, 0),
      lop("Dự án liền kề (luyện tập)", [vung("lt-k", "Dự án liền kề", [[110, 60], [220, 60], [220, 140], [110, 140]])], "#42a5f5", 0.25, 1),
      lop("Ranh dự án cũ (luyện tập)", [vung("lt-c", "Ranh cũ", [[15, 10], [115, 10], [115, 85], [15, 85]])], "#ab47bc", 0.05, 2),
      lop("Ranh dự án (luyện tập)", [vung("lt-r", "Ranh dự án", [[20, 20], [130, 20], [130, 110], [60, 120], [20, 90]])], "#e53935", 0.15, 3),
    ],
  };
}
