/**
 * Đọc tệp không gian làm việc MapInfo (.WOR) — chỉ lấy thông tin, không chạy lệnh: danh sách bảng mở, cửa sổ bản đồ
 * (thứ tự lớp, CoordSys hiển thị), bản đồ chuyên đề "shade … with <trường> … values" (trường và màu từng giá trị).
 * Dùng để gợi ý trường quy hoạch 03 loại rừng (trường đang được tô màu) và màu gốc; người dùng vẫn phải xác nhận mã.
 */
export interface ChuyenDeWor {
  /** Số thứ tự lớp trong cửa sổ bản đồ (1 = trên cùng) */
  lop: number;
  bang: string | null;
  truong: string;
  giaTri: { v: string; mau: string }[];
}

export interface KetQuaWor {
  bang: { ten: string; duongDan: string }[];
  thuTuLop: string[];
  coordSys: string | null;
  chuyenDe: ChuyenDeWor[];
}

/** Màu MapInfo (số nguyên R·65536 + G·256 + B) → "#rrggbb". */
export const mauMapInfo = (n: number) => `#${(n & 0xffffff).toString(16).padStart(6, "0")}`;

export function docWor(vanBan: string): KetQuaWor {
  const bang: KetQuaWor["bang"] = [];
  for (const m of vanBan.matchAll(/^\s*Open\s+Table\s+"([^"]+)"(?:\s+As\s+(\S+))?/gim)) bang.push({ duongDan: m[1]!, ten: m[2] ?? m[1]!.split(/[\\/]/).pop()! });
  // "Map From a,b,c" — danh sách có thể nối sang dòng sau (dòng bắt đầu hoặc dòng trước kết thúc bằng dấu phẩy).
  const map = /^\s*Map\s+From\s+([^\n]*(?:\n(?:[^\n]*,\s*|\s*,[^\n]*))*)/im.exec(vanBan);
  let ds = "";
  if (map) {
    const dong = (`Map From ${map[1]}`.slice(9) + "\n" + vanBan.slice(map.index + map[0].length)).split(/\r?\n/);
    for (let i = 0; i < dong.length; i++) {
      const d = dong[i]!.trim();
      if (i > 0 && !d.startsWith(",") && !ds.trim().endsWith(",")) break;
      ds += d;
    }
  }
  const thuTuLop = ds.split(",").map((s) => s.trim().replace(/^"|"$/g, "")).filter(Boolean);
  const coordSys = /^\s*CoordSys\s+([^\n]+)/im.exec(vanBan)?.[1]?.trim() ?? null;
  const chuyenDe: ChuyenDeWor[] = [];
  for (const m of vanBan.matchAll(/^\s*shade\s+(?:window\s+\S+\s+)?(\d+)\s+with\s+(\S+)[^\n]*values\s*\n([\s\S]*?)(?=^\s*(?:Set|shade|Map|Dim|Open|Create)\b|$(?![\s\S]))/gim)) {
    const giaTri: ChuyenDeWor["giaTri"] = [];
    for (const g of m[3]!.matchAll(/^\s*("?)([^"\s]+)\1\s+Brush\s*\(\s*\d+\s*,\s*(\d+)/gim)) if (g[2]!.toLowerCase() !== "default") giaTri.push({ v: g[2]!, mau: mauMapInfo(Number(g[3])) });
    const lop = Number(m[1]);
    chuyenDe.push({ lop, bang: thuTuLop[lop - 1] ?? null, truong: m[2]!, giaTri });
  }
  return { bang, thuTuLop, coordSys, chuyenDe };
}
