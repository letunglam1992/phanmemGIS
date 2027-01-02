/** Các bài hướng dẫn từng bước. `tim`: phần tử được khoanh sáng; `toi`: phần tử xuất hiện thì tự sang bước sau. */
import { khoaRieng } from "../loi/tai-khoan";

export interface Buoc { tim: string; chu: string; toi?: string; /** nhắc khi chưa thấy phần tử */ thieu?: string }
export interface Bai { ten: string; moTa: string; luyenTap?: boolean; buoc: Buoc[] }
const nut = (ma: string) => `[data-nut="${ma}"]`, tr = (ma: string) => `[data-truong="${ma}"]`, HOP = ".man-che .hop";

const bai = {
  "lam-quen": { ten: "Làm quen màn hình", moTa: "Các khu vực chính và cách đi giữa chúng.", buoc: [
    { tim: ".thanh-cong-cu", chu: "Thanh công cụ chia nhóm theo việc: Tệp, Tọa độ, Kiểm tra và xử lý, Bản đồ tỉnh, Đất đai, Hồ sơ dự án, In và xuất tệp. Bấm tên nhóm để xổ các nút, để chuột lên một nút để xem nút đó làm gì. Bên phải là các nút hay dùng." },
    { tim: nut("he-lam-viec"), chu: "Hệ làm việc của dự án: hệ tọa độ dùng để đo, tính diện tích và so các lớp khác hệ. Bấm vào để chọn nhanh; tích \"Dùng cho cả các dự án sau\" thì chỉ phải chọn một lần." },
    { tim: ".bang-lop", chu: "Bảng lớp: mỗi bản vẽ, bảng tọa độ mở vào là một lớp. Tích để hiện, nháy đúp để phóng tới, chuột phải để mở thêm lệnh. Kéo mép phải của bảng để nới rộng." },
    { tim: '[aria-label="Công cụ bản đồ"]', chu: "Công cụ trên bản đồ: chọn đối tượng, đo dài, đo diện tích, vẽ, sửa đỉnh, tách thửa." },
    { tim: tr("tim-ban-do"), chu: "Ô tìm: gõ tên xã, số thửa, tên chủ hoặc cặp tọa độ X Y rồi Enter." },
    { tim: ".bang-duoi", chu: "Bảng dưới: bảng tọa độ, thông tin đối tượng, dữ liệu của lớp, kết quả kiểm tra, nhật ký." },
    { tim: nut("huong-dan"), chu: "Nút dấu hỏi hoặc phím F1 mở lại danh sách bài này. Trong mỗi hộp thoại cũng có dấu hỏi riêng." },
  ] },
  "mo-ban-ve": { ten: "Mở bản vẽ và đặt hệ tọa độ", moTa: "Mở DGN, DWG, KML, Excel…; hiện đúng vị trí trên bản đồ.", buoc: [
    { tim: nut("he-lam-viec"), chu: "Đặt hệ làm việc trước: bấm vào đây rồi bấm hệ ghi trên bản vẽ. Hồ sơ địa chính tại Sơn La dùng kinh tuyến trục 104°, múi 3°." },
    { tim: nut("mo-du-lieu"), chu: "Bấm Mở để chọn tệp, hoặc kéo tệp từ thư mục thả vào cửa sổ. Mở được nhiều tệp một lần.", toi: HOP },
    { tim: `${HOP} footer`, chu: "Hộp vừa hiện tùy loại tệp. Kiểm tra tên lớp, hệ tọa độ của tệp rồi bấm nút xanh. Tệp DGN, DWG không ghi hệ tọa độ nên phải chọn đúng theo hồ sơ.", thieu: "Chưa có hộp mở tệp. Bấm Trước để chọn tệp, hoặc Tiếp nếu tệp đã vào bảng lớp." },
    { tim: ".bang-lop .ds-lop", chu: "Lớp mới nằm ở đây. Nháy đúp để phóng tới. Dòng dưới tên lớp ghi dữ liệu thuộc xã nào: sai xã hoặc \"Ngoài ranh 75 xã\" thường do chọn sai kinh tuyến trục.", thieu: "Chưa có lớp nào trong dự án." },
    { tim: nut("chuyen-he"), chu: "Chọn lớp rồi bấm Chuyển hệ tọa độ để khai lại hệ cho lớp đặt sai, hoặc đổi số liệu sang hệ khác." },
  ] },
  "nhap-toa-do": { ten: "Nhập bảng tọa độ thành thửa", moTa: "Dán từ Excel, Word; chọn cột X, Y; tạo vùng.", buoc: [
    { tim: nut("nhap-tay"), chu: "Bấm Nhập tọa độ.", toi: tr("nhap-tay") },
    { tim: tr("nhap-tay"), chu: "Dán bảng tọa độ vào đây, mỗi điểm một dòng. Cột cách nhau bằng Tab như khi chép từ Excel.", thieu: "Hộp nhập tọa độ đã đóng. Bấm Trước để mở lại." },
    { tim: nut("tiep-nhap-tay"), chu: "Bấm Tiếp: chọn cột.", toi: tr("cotX"), thieu: "Hộp nhập tọa độ đã đóng. Bấm Trước để mở lại." },
    { tim: tr("cotX"), chu: "Kiểm tra cột X và cột Y. Trong hồ sơ Việt Nam, X là Bắc (khoảng 2.300.000), Y là Đông (khoảng 500.000). Có cột số thửa thì chọn ở Cột nhóm để tách từng thửa." },
    { tim: nut("tao-lop"), chu: "Chọn hệ tọa độ, xem số điểm hợp lệ ở góc dưới, rồi bấm Tạo lớp từ bảng." },
    { tim: ".bang-lop .ds-lop", chu: "Xong: lớp mới đã vào bảng lớp và hiện trên bản đồ.", thieu: "Chưa có lớp nào. Bấm Trước để tạo lớp." },
  ] },
  "chong-lan": { ten: "Kiểm tra chồng lấn ra diện tích", moTa: "Chọn lớp, chạy kiểm tra, đọc kết quả, xuất báo cáo.", luyenTap: true, buoc: [
    { tim: ".bang-lop .ds-lop", chu: "Dự án luyện tập có thửa đất, ranh dự án, ranh cũ và một dự án liền kề. Số liệu tự đặt." },
    { tim: nut("chong-lan"), chu: "Bấm Kiểm tra chồng lấn.", toi: nut("chay-chong-lan") },
    { tim: `${HOP} .than`, chu: "Chọn \"Hai lớp\" rồi lấy Ranh dự án và Dự án liền kề, hoặc để tất cả lớp. Diện tích tính trên hệ phẳng ghi trong hộp.", thieu: "Hộp kiểm tra đã đóng. Bấm Trước để mở lại." },
    { tim: nut("chay-chong-lan"), chu: "Bấm nút này để tính.", toi: ".cl-dau", thieu: "Hộp kiểm tra đã đóng. Bấm Trước để mở lại." },
    { tim: ".bang-duoi", chu: "Kết quả ở bảng dưới: tổng diện tích bị chồng, xem theo lớp, theo đối tượng hoặc từng cặp. Bấm một dòng để phóng tới chỗ chồng." },
    { tim: nut("bao-cao-excel"), chu: "Xuất Excel hoặc PDF để kèm hồ sơ. \"Đưa lên bản đồ\" tạo lớp phần chồng lấn để in, xuất CAD.", thieu: "Chưa có kết quả. Bấm Trước để chạy kiểm tra." },
  ] },
  "ve-thua": { ten: "Vẽ thửa trên ảnh vệ tinh, xuất tọa độ", moTa: "Vẽ, đặt tên, xuất Excel, DGN, DWG, KML và ảnh vệ tinh của thửa.", buoc: [
    { tim: nut("toa-do-thua"), chu: "Bấm Vẽ thửa, xuất tọa độ.", toi: nut("tdt-ve") },
    { tim: nut("tdt-ve"), chu: "Bấm nút này để vẽ ngay trên ảnh vệ tinh. Đã vẽ sẵn trên Google thì dùng nút mở hình vẽ bên cạnh.", toi: "[data-ve-thua]", thieu: "Hộp vẽ thửa đã đóng. Bấm Trước để mở lại." },
    { tim: ".khung-ban-do", chu: "Phóng tới khu đất, bấm từng góc thửa, bấm đúp để khép. Vẽ xong các thửa thì bấm \"Xong, xuất tọa độ\".", toi: tr("tdt-lop") },
    { tim: tr("tdt-lop"), chu: "Kiểm tra lớp, tên thửa và hệ tọa độ xuất.", thieu: "Chưa mở hộp xuất. Bấm \"Xong, xuất tọa độ\" trên bản đồ." },
    { tim: tr("tdt-co-anh"), chu: "Tích ô này nếu muốn kèm ảnh vệ tinh của thửa.", thieu: "Mục này nằm trong hộp Vẽ thửa, xuất tọa độ." },
    { tim: nut("tdt-xuat"), chu: "Tích loại tệp rồi bấm Xuất. Tọa độ vẽ trên ảnh có thể lệch vài mét so với thực địa, không thay kết quả đo đạc.", thieu: "Mục này nằm trong hộp Vẽ thửa, xuất tọa độ." },
  ] },
  "hien-trang": { ten: "Báo cáo hiện trạng dự án", moTa: "Đối chiếu ranh với rừng, quy hoạch, mỏ; xuất Word, Excel.", buoc: [
    { tim: nut("rung-xa"), chu: "Báo cáo lấy số liệu từ các gói bản đồ của tỉnh nạp trong máy. Bấm đây để mở bảng Bản đồ theo xã, xem máy đã có gói nào rồi bấm Xong." },
    { tim: nut("hien-trang"), chu: "Mở hoặc vẽ ranh dự án trước, rồi bấm Hiện trạng dự án.", toi: `${tr("ht-ranh")}, ${HOP}`, thieu: "Chưa thấy nút này." },
    { tim: tr("ht-ranh"), chu: "Chọn lớp ranh, đặt tên dự án, tích các bản đồ cần đối chiếu.", thieu: "Hộp chưa có mục chọn ranh: dự án cần có lớp ranh đã khai báo hệ tọa độ và hệ làm việc là hệ phẳng." },
    { tim: nut("ht-chay"), chu: "Bấm nút này để tính.", toi: nut("ht-word"), thieu: "Mục này nằm trong hộp Hiện trạng dự án." },
    { tim: nut("ht-word"), chu: "Xem diện tích theo xã, theo loại rồi xuất Word hoặc Excel. Báo cáo chỉ nêu số liệu và nguồn, không kết luận thay cơ quan chuyên môn.", thieu: "Chưa có kết quả. Bấm Trước để tính." },
  ] },
  "thu-hoi": { ten: "Thống kê thu hồi theo thửa", moTa: "Diện tích thu hồi, còn lại; cộng theo chủ, loại đất.", luyenTap: true, buoc: [
    { tim: nut("thu-hoi"), chu: "Bấm Thống kê thu hồi.", toi: nut("th-tinh") },
    { tim: `${HOP} .than`, chu: "Lớp thửa: Thửa đất (luyện tập). Ranh: Ranh dự án (luyện tập). Các cột tờ, thửa, chủ, loại đất được đoán sẵn, hãy đối chiếu lại.", thieu: "Hộp thống kê đã đóng. Bấm Trước để mở lại." },
    { tim: nut("th-tinh"), chu: "Bấm Tính.", toi: nut("th-excel"), thieu: "Hộp thống kê đã đóng. Bấm Trước để mở lại." },
    { tim: nut("th-excel"), chu: "Xem theo thửa, theo chủ, theo loại đất rồi xuất Excel. Số liệu là diện tích đo trên bản vẽ, đối chiếu với Giấy chứng nhận trước khi dùng.", thieu: "Chưa có kết quả. Bấm Trước để tính." },
  ] },
  "ho-so": { ten: "Xuất trọn bộ hồ sơ một dự án", moTa: "Chọn một lần, ra đủ báo cáo, sơ đồ, bản đồ, CAD kèm danh mục tệp.", luyenTap: true, buoc: [
    { tim: nut("ho-so"), chu: "Bấm Trọn bộ hồ sơ.", toi: tr("hs-ranh") },
    { tim: tr("hs-ranh"), chu: "Chọn lớp ranh, lớp thửa (nếu có) và đặt tên dự án.", thieu: "Hộp đã đóng. Bấm Trước để mở lại." },
    { tim: '[data-hs="tai-lieu"]', chu: "Tích các tài liệu cần xuất. Mục nào thiếu điều kiện thì phần mềm ghi rõ lý do trong danh mục, không bỏ qua trong im lặng.", thieu: "Hộp đã đóng. Bấm Trước để mở lại." },
    { tim: '[data-mau="hoSo"]', chu: "Hay dùng một kiểu thì lưu thành mẫu, lần sau chỉ cần chọn mẫu.", thieu: "Hộp đã đóng. Bấm Trước để mở lại." },
    { tim: nut("hs-zip"), chu: "Xuất thành một tệp ZIP, hoặc ghi thẳng vào thư mục.", thieu: "Hộp đã đóng. Bấm Trước để mở lại." },
  ] },
  luu: { ten: "Lưu, mở lại và sao lưu", moTa: "Giữ dự án thành một tệp, chuyển sang máy khác.", buoc: [
    { tim: nut("luu"), chu: "Lưu (Ctrl+S) ghi mọi lớp vào một tệp .bvtd. Tệp bản vẽ gốc không bị sửa." },
    { tim: nut("moi"), chu: "Mới (Ctrl+N) mở màn hình bắt đầu, có danh sách dự án gần đây và bản tự lưu." },
    { tim: nut("tai-khoan"), chu: "Nút hình người: sao lưu tài khoản, cài đặt, gói bản đồ thành một tệp để chuyển sang máy mới.", thieu: "Nút hình người ở góc trên bên phải." },
  ] },
} satisfies Record<string, Bai>;
export type MaBai = keyof typeof bai;
export const BAI: Record<MaBai, Bai> = bai;

const KHOA = "bvtd-bai-da-xong";
export function baiDaXong(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(khoaRieng(KHOA)) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
export const ghiBaiXong = (ma: MaBai) => localStorage.setItem(khoaRieng(KHOA), JSON.stringify([...baiDaXong().add(ma)]));
