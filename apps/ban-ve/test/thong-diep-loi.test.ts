import { describe, expect, it } from "vitest";
import { thongDiepLoi } from "../src/loi/thong-diep-loi";

describe("Lời báo lỗi", () => {
  const du = (s: string) => {
    expect(s).toMatch(/Dữ liệu đang mở trong phần mềm vẫn còn/);
    expect(s).toMatch(/rồi làm lại|làm lại một lần|lưu bằng tên khác|Đóng|Chọn|Lưu vào|Đặt tên khác/i);
  };
  it("lỗi Windows: nói nguyên nhân, việc cần bấm, giữ câu gốc", () => {
    const s = thongDiepLoi("Không ghi được D:\\Hồ sơ\\a.xlsx: The process cannot access the file because it is being used by another process. (os error 32)");
    expect(s).toMatch(/^Tệp đang mở ở phần mềm khác/);
    expect(s).toContain("a.xlsx");
    for (const m of [2, 3, 5, 28, 32, 53, 112, 123]) du(thongDiepLoi(`x (os error ${m})`));
  });
  it("lỗi trình duyệt, lỗi lập trình: không đưa nguyên câu tiếng Anh", () => {
    for (const e of [new TypeError("Cannot read properties of undefined (reading 'x')"), new RangeError("Invalid typed array length: 1e10"), new TypeError("Failed to fetch"), Object.assign(new Error("full"), { name: "QuotaExceededError" })]) du(thongDiepLoi(e));
    expect(thongDiepLoi(new TypeError("Failed to fetch"))).toMatch(/^Không kết nối được mạng/);
    expect(thongDiepLoi(new RangeError("Array buffer allocation failed"))).toMatch(/^Máy không đủ bộ nhớ/);
  });
  it("tệp hỏng: GDAL ném đối tượng rỗng, thư viện nén báo tiếng Anh", () => {
    for (const e of [{}, [{}], new Error("invalid zip data"), new Error("Corrupted zip: can't find end of central directory"), new Error("Không phải tệp KML hợp lệ: [xmldom error] x")]) expect(thongDiepLoi(e)).toMatch(/^Tệp bị hỏng.*mở lại\./);
  });
  it("lời phần mềm tự viết giữ nguyên; mã hệ thống lạ thì giữ câu gốc", () => {
    expect(thongDiepLoi(new Error("Chọn đủ lớp."))).toBe("Chọn đủ lớp.");
    expect(thongDiepLoi("Không mở được tệp: lạ (os error 9999)")).toBe("Không mở được tệp: lạ (os error 9999)");
    expect(thongDiepLoi({ message: "abc" })).toBe("abc");
  });
});
