/**
 * Ảnh Sentinel-2 L2A miễn phí, không cần khóa: kho mở trên AWS (bucket sentinel-cogs, dữ liệu Copernicus).
 * Tìm cảnh theo mảnh lưới 100 km và tháng, đọc đúng phần ảnh của khu đang xem (COG, đọc từng đoạn).
 * Giá trị phản xạ: từ bản xử lý 04.00 (25/01/2022) nhà sản xuất cộng thêm 1000; kho này đã trừ lại và ghi
 * `earthsearch:boa_offset_applied` ở tệp mô tả. Cảnh nào chưa trừ thì trừ ở đây, để hai mốc so được với nhau.
 */
export const KHO_SENTINEL = "https://sentinel-cogs.s3.us-west-2.amazonaws.com";
export const GHI_NGUON_SENTINEL = "Có dữ liệu Copernicus Sentinel đã xử lý";

/** Khung theo UTM: [Đông nhỏ, Bắc nhỏ, Đông lớn, Bắc lớn], đã căn theo lưới 10 m. */
export type Khung = [number, number, number, number];
export interface Canh {
  /** thư mục của cảnh trong kho */
  goc: string;
  ma: string;
  /** YYYY-MM-DD */
  ngay: string;
  /** % mây cả cảnh */
  may: number;
  /** giá trị phải trừ khỏi số đọc được */
  tru: number;
}
export type LayChu = (url: string) => Promise<string>;
/** Kho trả lời rõ là không có tệp, khác với mạng lỗi. */
export class KhongCo extends Error {}
const layChuMacDinh: LayChu = async (url) => {
  for (let lan = 1; ; lan++) {
    let loi: Error;
    try {
      const r = await fetch(url);
      if (r.ok) return await r.text();
      if (r.status === 403 || r.status === 404) throw new KhongCo(`Kho ảnh Sentinel-2 không có ${url}`);
      loi = new Error(`Kho ảnh Sentinel-2 trả lời HTTP ${r.status}`);
    } catch (e) {
      if (e instanceof KhongCo) throw e;
      loi = e as Error;
    }
    if (lan >= 4) throw loi;
    await new Promise((x) => setTimeout(x, 400 * 2 ** lan));
  }
};

const COT = ["ABCDEFGH", "JKLMNPQR", "STUVWXYZ"], HANG = "ABCDEFGHJKLMNPQRSTUV", DAI = "CDEFGHJKLMNPQRSTUVWX";
export const muiUtm = (lon: number) => Math.floor((lon + 180) / 6) + 1;

/** Các mảnh ảnh phủ khung: mỗi mảnh là ô 100 km, nới thêm 9,8 km về phía Đông và Nam. */
export function manhPhu(k: Khung, mui: number, lat: number): { dai: string; o: string }[] {
  const ra: { dai: string; o: string }[] = [], dai = DAI[Math.min(19, Math.floor((lat + 80) / 8))]!;
  for (let c = Math.floor(k[0] / 1e5); c <= Math.floor((k[2] - 1) / 1e5); c++)
    for (let h = Math.floor(k[1] / 1e5); h <= Math.floor((k[3] - 1) / 1e5); h++) {
      const x = COT[(mui - 1) % 3]![c - 1], y = HANG[(h + (mui % 2 ? 0 : 5)) % 20];
      if (x && y) ra.push({ dai, o: x + y });
    }
  return ra;
}

/** Mọi cảnh chụp trong các tháng đã chọn, ít mây trước. Cùng vệ tinh, cùng ngày, cùng mảnh: lấy bản xử lý sau cùng. */
export async function timCanh(k: Khung, mui: number, lat: number, nam: number, thang: number[], layChu: LayChu = layChuMacDinh): Promise<Canh[]> {
  const viec = manhPhu(k, mui, lat).flatMap((m) => thang.map((t) => `sentinel-s2-l2a-cogs/${mui}/${m.dai}/${m.o}/${nam}/${t}/`));
  const ds = (await Promise.all(viec.map((g) => layChu(`${KHO_SENTINEL}/?list-type=2&delimiter=/&prefix=${g}`)))).flatMap((x) => [...x.matchAll(/<Prefix>([^<]*\/(S2[^/<]*))\/<\/Prefix>/g)].map((m) => ({ goc: m[1]!, ma: m[2]! })));
  const moi = new Map<string, { goc: string; ma: string }>();
  for (const c of ds.sort((a, b) => a.ma.localeCompare(b.ma))) moi.set(c.ma.split("_").slice(0, 3).join("_"), c);
  const ra: Canh[] = [];
  const cho = [...moi.values()];
  const lam = async () => {
    for (let c = cho.pop(); c; c = cho.pop()) {
      let chu: string, p: Record<string, unknown> | undefined;
      try {
        chu = await layChu(`${KHO_SENTINEL}/${c.goc}/${c.ma}.json`);
      } catch (e) {
        // mạng lỗi thì phải báo: bỏ qua thì thiếu cảnh mà kết quả vẫn ra, mỗi lần một khác
        if (e instanceof KhongCo) continue;
        throw e;
      }
      try {
        p = (JSON.parse(chu) as { properties?: Record<string, unknown> }).properties;
      } catch { /* mô tả hỏng: như không có */ }
      if (!p) continue; // không biết đã trừ 1000 hay chưa
      const n = /_(\d{4})(\d{2})(\d{2})_/.exec(c.ma)!, ban = Number(p["s2:processing_baseline"] ?? 0);
      ra.push({ ...c, ngay: `${n[1]}-${n[2]}-${n[3]}`, may: Number(p["eo:cloud_cover"] ?? 100), tru: ban >= 4 && p["earthsearch:boa_offset_applied"] === false ? 1000 : 0 });
    }
  };
  await Promise.all(Array.from({ length: 8 }, lam));
  return ra.sort((a, b) => a.may - b.may || a.ngay.localeCompare(b.ngay) || a.ma.localeCompare(b.ma));
}

/** Gom các mảnh chụp cùng ngày thành một lượt, ít mây trước. */
export function theoNgay(ds: Canh[]): { ngay: string; may: number; canh: Canh[] }[] {
  const m = new Map<string, Canh[]>();
  for (const c of ds) (m.get(c.ngay) ?? m.set(c.ngay, []).get(c.ngay)!).push(c);
  return [...m].map(([ngay, canh]) => ({ ngay, canh, may: canh.reduce((s, c) => s + c.may, 0) / canh.length })).sort((a, b) => a.may - b.may || b.ngay.localeCompare(a.ngay));
}

/** Ngày thứ mấy trong năm. */
const thuTu = (ngay: string) => (Date.parse(`${ngay}T00:00:00Z`) - Date.parse(`${ngay.slice(0, 4)}-01-01T00:00:00Z`)) / 864e5;
const giua = (ds: string[]) => ds.reduce((s, n) => s + thuTu(n), 0) / ds.length;
/** Hai mốc lệch nhau trung bình bao nhiêu ngày trong năm. */
export const lechMua = (a: string[], b: string[]) => (a.length && b.length ? Math.abs(giua(a) - giua(b)) : 0);
/** Xếp lại ngày của mốc sau: ít mây và gần cùng thời điểm trong năm với mốc trước, để bớt nhầm do mùa vụ. Lệch 2 ngày tính như thêm 1% mây. */
export function xepTheoMua<T extends { ngay: string; may: number }>(ds: T[], moc: string[]): T[] {
  if (!moc.length) return ds;
  const g = giua(moc), d = (x: T) => x.may + Math.abs(thuTu(x.ngay) - g) / 2;
  return [...ds].sort((a, b) => d(a) - d(b));
}

/** Một lớp của cảnh, đúng khung cần; ngoài phạm vi cảnh là 0. Lớp 20 m được nhân đôi điểm về lưới 10 m. */
export async function docBang(c: Canh, bang: "B04" | "B08" | "SCL", k: Khung, tin?: AbortSignal): Promise<Uint16Array> {
  const { fromUrl } = await import("geotiff");
  const tep = await fromUrl(`${KHO_SENTINEL}/${c.goc}/${bang}.tif`, { allowFullFile: false, blockSize: 1 << 17, cacheSize: 128 } as never, tin);
  const anh = await tep.getImage(), [x0, y0] = anh.getOrigin() as [number, number], m = Math.abs((anh.getResolution() as number[])[0]!);
  const rong = (k[2] - k[0]) / 10, cao = (k[3] - k[1]) / 10, ra = new Uint16Array(rong * cao);
  const a0 = Math.max(0, Math.floor((k[0] - x0) / m)), b0 = Math.max(0, Math.floor((y0 - k[3]) / m));
  const a1 = Math.min(anh.getWidth(), Math.ceil((k[2] - x0) / m)), b1 = Math.min(anh.getHeight(), Math.ceil((y0 - k[1]) / m));
  if (a1 <= a0 || b1 <= b0) return ra;
  const [o] = (await anh.readRasters({ window: [a0, b0, a1, b1], ...(tin ? { signal: tin } : {}) })) as unknown as [Uint16Array | Uint8Array];
  const w = a1 - a0;
  for (let r = 0; r < cao; r++) {
    const hr = Math.floor((y0 - (k[3] - r * 10 - 5)) / m) - b0;
    if (hr < 0 || hr >= b1 - b0) continue;
    for (let c2 = 0; c2 < rong; c2++) {
      const hc = Math.floor((k[0] + c2 * 10 + 5 - x0) / m) - a0;
      if (hc >= 0 && hc < w) ra[r * rong + c2] = o![hr * w + hc]!;
    }
  }
  return ra;
}
