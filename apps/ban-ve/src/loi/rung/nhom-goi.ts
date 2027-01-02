/** Nhóm gói bản đồ ở hộp "Bản đồ theo xã": người dùng tự đặt, hoặc tự gom theo phần đầu tên gói. Chỉ là cách bày, không đổi gói. */
export interface NhomGoi {
  id: string;
  ten: string;
  /** gói có tên bắt đầu bằng cụm này thì tự vào nhóm, kể cả gói nạp sau; rỗng: không tự gom */
  dau: string;
  /** chủ đề các gói người dùng tự đưa vào; giữ cả gói đã xóa để nạp lại thì về đúng nhóm */
  goi: string[];
  /** gói khớp `dau` nhưng người dùng bỏ ra */
  bo: string[];
}
export interface GoiTen { cd: string; ten: string }
export const KHOA_NHOM_GOI = "bvtd-nhom-goi";
export const NHOM_SAN: NhomGoi[] = [
  { id: "qh-chung", ten: "Quy hoạch chung", dau: "Quy hoạch chung", goi: [], bo: [] },
  { id: "phan-khu", ten: "Quy hoạch phân khu", dau: "Quy hoạch phân khu", goi: [], bo: [] },
];
const gon = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim(), thap = (s: string) => gon(s).toLocaleLowerCase("vi");
/** Khớp trọn từ: "Quy hoạch chung" không khớp "Quy hoạch chungcư". */
export const khopDau = (ten: string, dau: string) => { const d = thap(dau), t = thap(ten); return !!d && (t === d || t.startsWith(`${d} `)); };
/** Tên trong nhóm: bỏ phần đầu đã có ở tên nhóm. */
export function tenTrongNhom(ten: string, n: Pick<NhomGoi, "dau">): string {
  const t = gon(ten), con = khopDau(t, n.dau) ? t.slice(gon(n.dau).length).replace(/^[\s–:-]+/, "") : "";
  return con ? con.charAt(0).toLocaleUpperCase("vi") + con.slice(1) : t;
}
/** Gói thuộc nhóm nào: nhóm tự đưa vào trước, rồi nhóm đầu tiên khớp tên. */
export const nhomCua = (g: GoiTen, ds: readonly NhomGoi[]): NhomGoi | undefined => ds.find((n) => n.goi.includes(g.cd)) ?? ds.find((n) => khopDau(g.ten, n.dau) && !n.bo.includes(g.cd));

/** Chia để bày. Nhóm tự gom mà chỉ có một gói đang bày thì để gói đó ở ngoài, khỏi phải mở nhóm. */
export function chiaNhom<T extends GoiTen>(goi: readonly T[], ds: readonly NhomGoi[]): { nhom: { n: NhomGoi; goi: T[] }[]; le: T[] } {
  const nhom = ds.map((n) => ({ n, goi: goi.filter((g) => nhomCua(g, ds) === n).sort((a, b) => tenTrongNhom(a.ten, n).localeCompare(tenTrongNhom(b.ten, n), "vi", { numeric: true })) })).filter((x) => x.goi.length > 1 || x.goi.some((g) => x.n.goi.includes(g.cd)));
  const co = new Set(nhom.flatMap((x) => x.goi));
  return { nhom, le: goi.filter((g) => !co.has(g)) };
}
/** Đưa gói vào nhóm hoặc bỏ ra. Một gói chỉ ở một nhóm. */
export function datVaoNhom(ds: readonly NhomGoi[], id: string, g: GoiTen, co: boolean): NhomGoi[] {
  const moi = ds.map((n) => ({ ...n, goi: n.goi.filter((x) => x !== g.cd || (!co && n.id !== id)), bo: n.id === id ? n.bo.filter((x) => x !== g.cd) : n.bo }));
  if ((nhomCua(g, moi)?.id === id) === co) return moi;
  return moi.map((n) => (n.id !== id ? n : co ? { ...n, goi: [...n.goi, g.cd] } : { ...n, bo: [...n.bo, g.cd] }));
}
/** Đọc cài đặt đã lưu; chưa có hoặc hỏng thì dùng nhóm có sẵn. */
export function docNhom(s: string | null): NhomGoi[] {
  try {
    const j = JSON.parse(s ?? "") as unknown, chu = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
    if (!Array.isArray(j)) return NHOM_SAN;
    const co = new Set<string>();
    return j.flatMap((n: Partial<NhomGoi> | null) => {
      if (!n || typeof n.id !== "string" || typeof n.ten !== "string" || !n.ten.trim() || co.has(n.id)) return [];
      co.add(n.id);
      return [{ id: n.id, ten: n.ten, dau: typeof n.dau === "string" ? n.dau : "", goi: chu(n.goi), bo: chu(n.bo) }];
    });
  } catch {
    return NHOM_SAN;
  }
}
/** Lỗi khi lưu, null nếu được. */
export function loiNhom(ds: readonly NhomGoi[]): string | null {
  if (ds.some((n) => !n.ten.trim())) return "Nhập tên cho nhóm còn trống tên.";
  const t = ds.map((n) => thap(n.ten)), i = t.findIndex((x, k) => t.indexOf(x) !== k);
  return i < 0 ? null : `Có hai nhóm cùng tên "${ds[i]!.ten.trim()}". Đổi tên một nhóm.`;
}
