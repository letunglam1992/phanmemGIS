/** Đọc và hiển thị tài liệu docs/02-huong-dan-su-dung.md; dùng cho hộp F1 và nút dấu hỏi trong từng hộp thoại. */
import { Fragment, type ReactNode } from "react";
import vanBan from "../../../../docs/02-huong-dan-su-dung.md?raw";

export interface Muc { ten: string; dong: string[] }
export function tachMuc(vb: string): Muc[] {
  const ra: Muc[] = [];
  for (const d of vb.replace(/\r/g, "").split("\n")) {
    const m = /^## +(.+)$/.exec(d);
    if (m) ra.push({ ten: m[1]!.replace(/^\d+[a-z]?\. +/, ""), dong: [] });
    else ra.at(-1)?.dong.push(d);
  }
  return ra;
}
/** Chữ đậm, mã, liên kết (chỉ hiện chữ). */
function chu(s: string): ReactNode[] {
  return s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((x, i) =>
    x.startsWith("**") ? <b key={i}>{x.slice(2, -2)}</b> : x.startsWith("`") ? <code key={i}>{x.slice(1, -1)}</code> : <Fragment key={i}>{x.replace(/\*\*/g, "").replace(/\\\\/g, "\\")}</Fragment>);
}
const oBang = (d: string) => d.replace(/^\||\|$/g, "").split("|").map((x) => x.trim());
export function than(dong: string[]): ReactNode[] {
  const ra: ReactNode[] = [];
  for (let i = 0; i < dong.length; i++) {
    const d = dong[i]!;
    if (!d.trim()) continue;
    if (d.startsWith("|")) {
      const b: string[] = [];
      while (dong[i]?.startsWith("|")) b.push(dong[i++]!);
      i--;
      const h = b.filter((x) => !/^\|[\s:|-]+\|$/.test(x)).map(oBang);
      ra.push(<table className="bang" key={i}><thead><tr>{h[0]!.map((x, j) => <th key={j}>{chu(x)}</th>)}</tr></thead><tbody>{h.slice(1).map((r, k) => <tr key={k}>{r.map((x, j) => <td key={j}>{chu(x)}</td>)}</tr>)}</tbody></table>);
      continue;
    }
    const td = /^#{3,} +(.+)$/.exec(d), gach = /^(\s*)(?:[-*]|(\d+)\.) +(.+)$/.exec(d);
    if (td) ra.push(<h4 key={i}>{chu(td[1]!)}</h4>);
    else if (gach) ra.push(<div key={i} className="hd-gach" style={{ marginLeft: gach[1]!.length * 8 }}><span>{gach[2] ? `${gach[2]}.` : "•"}</span><div>{chu(gach[3]!)}</div></div>);
    else ra.push(<p key={i}>{chu(d.trim())}</p>);
  }
  return ra;
}

export const MUC_HD = tachMuc(vanBan);
/** Một mục, hoặc phần của mục bắt đầu bằng chữ đậm `dau` (tới chữ đậm đầu dòng kế tiếp). */
export function layPhan(ten: string, dau?: string): string[] | null {
  const m = MUC_HD.find((x) => x.ten.startsWith(ten));
  if (!m || !dau) return m?.dong ?? null;
  const de = m.dong.findIndex((d) => d.startsWith(`### ${dau}`));
  if (de >= 0) {
    const het = m.dong.slice(de + 1).findIndex((d) => d.startsWith("### "));
    return m.dong.slice(de, het < 0 ? undefined : de + 1 + het);
  }
  const i = m.dong.findIndex((d) => d.startsWith(`**${dau}`));
  if (i < 0) return null;
  const n = m.dong.slice(i + 1).findIndex((d) => d.startsWith("**"));
  return m.dong.slice(i, n < 0 ? undefined : i + 1 + n);
}
/** Tên hộp thoại → phần hướng dẫn tương ứng. */
export const PHAN_CUA_HOP: [RegExp, string, string?][] = [
  [/^Tạo dự án mới/, "Tạo dự án mới"],
  [/^Tài khoản/, "Tài khoản"],
  [/^(Sao lưu|Khôi phục từ tệp)/, "Tài khoản"],
  [/^Cài đặt mặc định/, "Cài đặt mặc định"],
  [/^Hệ làm việc/, "Chọn hệ làm việc"],
  [/^(Nhập tọa độ|Nhập bảng tọa độ|Mở bản vẽ|Ảnh —)/, "Mở dữ liệu"],
  [/^(Tạo nhóm lớp|Sửa nhóm)/, "Bảng lớp"],
  [/^Tọa độ từ ảnh/, "Tọa độ từ ảnh"],
  [/^Hệ tọa độ/, "Chuyển hệ"],
  [/^(Kiểm tra chồng lấn|Kiểm tra tệp niêm phong)/, "So hai lớp"],
  [/^(Kiểm hồ sơ|Kết quả kiểm hồ sơ|Soạn công văn yêu cầu)/, "Kiểm hồ sơ đầu vào"],
  [/^(Tìm khu đất|Khu đất gợi ý)/, "Tìm khu đất"],
  [/^(Kiểm tra lỗi hình|Cắt, gộp lớp|Cột và nhãn|Chép thuộc tính)/, "Bảng dữ liệu"],
  [/^Tách thửa/, "Biên tập"],
  [/^Đối chiếu chỉ tiêu/, "Đối chiếu chỉ tiêu"],
  [/^(Hiện trạng|Đối chiếu)/, "Hiện trạng dự án"],
  [/^(Kiểm tra nhanh vị trí|Phiếu kiểm tra|Danh mục dự án|Tìm mỏ|Thêm dự án|Sửa thông tin dự án)/, "Kiểm tra vị trí"],
  [/^Vẽ thửa/, "Lập hồ sơ", "Vẽ thửa"],
  [/^Sơ đồ khu đất/, "Lập hồ sơ", "Sơ đồ khu đất"],
  [/^Thống kê thu hồi/, "Lập hồ sơ", "Thống kê thu hồi"],
  [/^So ranh cũ, mới/, "Lập hồ sơ", "So ranh cũ, mới"],
  [/^Ảnh hiện trường/, "Lập hồ sơ", "Ảnh hiện trường"],
  [/^Trọn bộ hồ sơ/, "Lập hồ sơ", "Trọn bộ hồ sơ"],
  [/^(Bản đồ theo xã|Kiểm tra gói bản đồ|Tự nạp gói|Diện tích theo xã|Nhóm bản đồ)/, "Bản đồ theo xã"],
  [/^Giá đất, tiền đất/, "Tra giá đất"],
  [/^Báo lỗi/, "Báo lỗi"],
  [/^Bản đồ (rừng )?MapInfo|^Mở bản đồ MapInfo/, "Quản lý bản đồ rừng MapInfo"],
  [/^Đối chiếu vùng biến động/, "Quét mọi bản đồ", "Đối chiếu vùng biến động"],
  [/^Ghi chú thực địa/, "Xuất", "Ghi chú thực địa"],
  [/^Vùng biến động/, "Quét mọi bản đồ", "Vùng biến động"],
  [/^Bản đồ cho điện thoại/, "Xuất", "Bản đồ cho điện thoại"],
  [/^(Xuất bản vẽ CAD|Xuất KML|Xuất dữ liệu GIS|In bản đồ|Xuất báo cáo Word)/, "Xuất"],
];
export const phanCuaHop = (tieuDe: string) => { const p = PHAN_CUA_HOP.find(([r]) => r.test(tieuDe)); return p ? layPhan(p[1], p[2]) : null; };
