/**
 * Lời báo lỗi cho người dùng. Lỗi do phần mềm tự viết (tiếng Việt) giữ nguyên; lỗi của Windows, của trình duyệt hoặc lỗi
 * lập trình thì đổi sang lời nói rõ: chuyện gì xảy ra, dữ liệu còn không, bấm gì tiếp. Câu gốc để trong ngoặc cho người hỗ trợ.
 *
 * Lệnh Tauri (invoke) từ chối bằng CHUỖI, không phải Error → `(e as Error).message` ra `undefined`
 * (đã gặp: "Xuất DWG không thành công: undefined").
 */
export function loiGoc(e: unknown): string {
  if (e instanceof Error) return e.message || e.name;
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") return (e as { message: string }).message;
  try {
    return JSON.stringify(e) ?? String(e);
  } catch {
    return String(e);
  }
}

const CON = "Dữ liệu đang mở trong phần mềm vẫn còn.";
/** Mã lỗi hệ thống (Rust ghi "… (os error N)"): Windows, kèm mã Linux cùng nghĩa khi không trùng mã Windows khác. */
const MA_HE_THONG: Record<number, string> = {
  2: "Không tìm thấy tệp: tệp đã bị đổi tên, chuyển chỗ hoặc xóa. Chọn lại tệp hoặc chọn nơi lưu khác.",
  3: "Không tìm thấy thư mục: thư mục đã bị đổi tên, chuyển chỗ hoặc ổ đĩa đã rút ra. Chọn nơi khác rồi làm lại.",
  5: "Windows không cho ghi vào chỗ này: thư mục cần quyền quản trị, hoặc tệp đang để chế độ chỉ đọc. Chọn thư mục khác (ví dụ Documents) rồi làm lại.",
  19: "Ổ đĩa đang khóa ghi. Chọn ổ đĩa khác rồi làm lại.",
  21: "Ổ đĩa chưa sẵn sàng. Cắm lại ổ đĩa hoặc chọn nơi khác rồi làm lại.",
  28: "Ổ đĩa đã hết chỗ. Xóa bớt tệp hoặc chọn ổ đĩa khác rồi làm lại.",
  32: "Tệp đang mở ở phần mềm khác (Excel, Word, AutoCAD…). Đóng tệp đó lại, hoặc lưu bằng tên khác.",
  33: "Tệp đang bị phần mềm khác khóa. Đóng phần mềm đó, hoặc lưu bằng tên khác.",
  53: "Không tới được máy hoặc thư mục mạng. Kiểm tra mạng nội bộ, hoặc lưu vào ổ đĩa của máy.",
  64: "Mất kết nối với thư mục mạng. Kiểm tra mạng nội bộ, hoặc lưu vào ổ đĩa của máy.",
  67: "Không tìm thấy thư mục mạng. Kiểm tra lại đường dẫn, hoặc lưu vào ổ đĩa của máy.",
  112: "Ổ đĩa đã hết chỗ. Xóa bớt tệp hoặc chọn ổ đĩa khác rồi làm lại.",
  123: "Tên tệp có ký tự Windows không cho phép. Đặt tên khác, bỏ các ký tự \\ / : * ? \" < > |",
  206: "Đường dẫn quá dài. Lưu vào thư mục ngắn hơn hoặc đặt tên ngắn lại.",
  1224: "Tệp đang mở ở phần mềm khác. Đóng tệp đó lại, hoặc lưu bằng tên khác.",
};
const LAP_TRINH = new Set(["TypeError", "ReferenceError", "SyntaxError", "URIError", "EvalError"]);
/** Chữ có dấu tiếng Việt: câu do phần mềm viết cho người dùng. */
const CO_DAU = /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i;

export function thongDiepLoi(e: unknown): string {
  const goc = loiGoc(e).trim(), ten = e instanceof Error || e instanceof Object ? String((e as { name?: unknown }).name ?? "") : "";
  const kem = (s: string) => `${s} ${CON} (Chi tiết: ${goc.slice(0, 200)})`;
  const ma = /\(os error (\d+)\)/.exec(goc);
  if (ma && MA_HE_THONG[Number(ma[1])]) return kem(MA_HE_THONG[Number(ma[1])]!);
  if (/^(\{\}|\[\]|\[\{\}\]|)$/.test(goc) || /invalid zip|corrupted zip|central directory|xmldom|unexpected (eof|end of)|is not valid json|invalid (distance|block type|length\/literal|stored block)|unknown compression|data size mismatch|corrupted|incorrect header|attribute without value|unclosed|unexpected close tag|not recognized as (a supported|being in a supported)/i.test(goc))
    return `Tệp bị hỏng, tải về chưa đủ, hoặc nội dung không đúng với đuôi tệp. ${CON} Chép hoặc tải lại tệp gốc rồi mở lại.${goc.length > 4 ? ` (Chi tiết: ${goc.slice(0, 120)})` : ""}`;
  if (CO_DAU.test(goc)) return goc;
  if (ten === "QuotaExceededError" || /quota/i.test(goc)) return kem("Chỗ lưu của phần mềm trên máy đã đầy. Xóa bớt gói bản đồ không dùng (mục Bản đồ theo xã, nút Xóa gói), giải phóng ổ đĩa rồi làm lại.");
  if (/out of memory|allocation failed|invalid (array|typed array) (buffer )?length|cannot enlarge memory/i.test(goc)) return kem("Máy không đủ bộ nhớ cho việc này. Lưu dự án, đóng bớt tab hoặc bỏ bớt lớp rồi làm lại.");
  if (ten === "NotReadableError" || ten === "NotFoundError") return kem("Không đọc được tệp: tệp đã bị đổi, chuyển chỗ, hoặc đang bị phần mềm khác khóa. Chọn lại tệp rồi làm lại.");
  if (/failed to fetch|networkerror|load failed|err_(internet|network|name|connection)|error sending request/i.test(goc)) return kem("Không kết nối được mạng. Kiểm tra Internet rồi làm lại.");
  if (LAP_TRINH.has(ten)) return kem("Phần mềm gặp lỗi khi làm việc này. Làm lại một lần; nếu vẫn lỗi, mở Giới thiệu, bấm Báo lỗi để lưu tệp báo lỗi.");
  return goc;
}
