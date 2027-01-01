/** Đọc chữ và dựng lại bảng của tệp PDF có lớp chữ, theo vị trí từng chữ trên trang. Trang chỉ là ảnh chụp thì báo số trang. */
import type { O } from "../nhap/bang";

/** Một mẩu chữ: x trái, x phải, y từ trên xuống, cỡ chữ (điểm in). */
export interface MauChu { s: string; x0: number; x1: number; y: number; co: number }
export interface NoiDungPdf { doan: string[]; bang: { trang: number; bang: O[][]; /** trang là ảnh chụp, chữ do máy nhận dạng */ nhanDang: boolean }[]; soTrang: number; trangAnh: number[]; /** trang bỏ qua vì tệp quá dài */ boQua: number }
/** Hồ sơ dài hơn mức này chỉ đọc phần đầu. */
export const TRANG_TOI_DA = 300;

const laSo = (s: string) => /\d/.test(s) && /^[-+]?[\d\s.,'°′″"]+$/.test(s.trim());
interface OChu { s: string; x0: number; x1: number }
/** Chữ của một trang → các dòng, mỗi dòng gồm các ô cách nhau rõ rệt. */
export function dongCuaTrang(mau: MauChu[]): OChu[][] {
  const ds = mau.filter((m) => m.s.trim()).sort((a, b) => a.y - b.y || a.x0 - b.x0), hang: { y: number; co: number; m: MauChu[] }[] = [];
  for (const m of ds) {
    const h = hang[hang.length - 1];
    if (h && Math.abs(m.y - h.y) <= Math.max(h.co, m.co) * 0.45) h.m.push(m), (h.y += (m.y - h.y) / h.m.length);
    else hang.push({ y: m.y, co: m.co, m: [m] });
  }
  return hang.map((h) => {
    const o: OChu[] = [];
    for (const m of h.m.sort((a, b) => a.x0 - b.x0)) {
      const c = o[o.length - 1], ke = c ? m.x0 - c.x1 : 0;
      // chữ cách nhau quá 0,8 cỡ chữ là sang ô khác; hai số đứng cạnh nhau thì 0,45 đã là hai cột
      if (c && ke <= h.co * (laSo(c.s) && laSo(m.s) ? 0.45 : 0.8)) c.s += (ke > h.co * 0.12 && !/\s$/.test(c.s) && !/^\s/.test(m.s) ? " " : "") + m.s, (c.x1 = Math.max(c.x1, m.x1));
      else o.push({ s: m.s, x0: m.x0, x1: m.x1 });
    }
    return o.map((c) => ({ ...c, s: c.s.replace(/\s+/g, " ").trim() })).filter((c) => c.s);
  });
}
const soCot = (d: OChu[]) => d.filter((c) => laSo(c.s)).length;
const soThuTu = (o: O | undefined) => (/^\s*\d{1,4}\s*$/.test(String(o ?? "")) ? Number(o) : null);
/** Các bảng số trong một trang: những dòng liền nhau có từ hai ô số, kèm tiêu đề ngay trên; cột theo khoảng ngang các ô số chiếm. */
export interface BangTrang { dau: O[] | null; than: O[][]; cot: { x0: number; x1: number }[]; /** nằm đúng cột của bảng cuối trang trước */ tiep: boolean }
export function bangCuaTrang(dong: OChu[][], truoc?: BangTrang["cot"]): BangTrang[] {
  const ra: BangTrang[] = [];
  let dauTrang = true;
  for (let i = 0; i < dong.length; ) {
    if (soCot(dong[i]!) < 2) { i++; continue; }
    // dòng xen giữa chỉ có một ô (chiều dài cạnh ghi lệch hàng, tên thửa) không ngắt bảng
    let j = i, cuoi = i;
    while (j < dong.length && j - cuoi <= 2) { if (soCot(dong[j]!) >= 2) cuoi = j; j++; }
    const than = dong.slice(i, cuoi + 1), so = than.filter((d) => soCot(d) >= 2);
    // khối số đầu tiên của trang rơi đúng vào các cột của bảng trang trước: phần còn lại của bảng đó, dù chỉ một, hai dòng
    const tiep = dauTrang && !!truoc && so.every((d) => d.every((c) => !laSo(c.s) || truoc.some((q) => Math.min(q.x1, c.x1) - Math.max(q.x0, c.x0) > 0.5 * (c.x1 - c.x0))));
    dauTrang = false;
    if (so.length >= 3 || tiep) {
      const cot: BangTrang["cot"] = tiep ? truoc!.map((q) => ({ ...q })) : [];
      if (!tiep) for (const c of so.flat().sort((a, b) => a.x0 - b.x0)) {
        const k = cot.find((q) => Math.min(q.x1, c.x1) - Math.max(q.x0, c.x0) > 0.3 * Math.min(q.x1 - q.x0, c.x1 - c.x0));
        if (k) (k.x0 = Math.min(k.x0, c.x0)), (k.x1 = Math.max(k.x1, c.x1));
        else cot.push({ x0: c.x0, x1: c.x1 });
      }
      cot.sort((a, b) => a.x0 - b.x0);
      const xep = (d: OChu[]): O[] => {
        const h: O[] = cot.map(() => null);
        for (const c of d) {
          const g = (c.x0 + c.x1) / 2, k = cot.map((q, n) => [Math.max(0, q.x0 - g, g - q.x1), n] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]![1];
          h[k] = h[k] === null ? c.s : `${String(h[k])} ${c.s}`;
        }
        return h;
      };
      // tiêu đề: tối đa 3 dòng ngay trên, gộp theo cột (X ở dòng dưới "Tọa độ")
      const dau: O[] = cot.map(() => null);
      let coDau = false;
      for (let t = Math.max(0, i - 3); t < i; t++) {
        const d = dong[t]!;
        if (d.length < 2 && !(t === i - 1 && d.length)) continue;
        xep(d).forEach((v, n) => { if (v !== null) (dau[n] = dau[n] === null ? v : `${String(dau[n])} ${String(v)}`), (coDau = true); });
      }
      // "Tọa độ X (m)" do tiêu đề hai tầng (ô "Tọa độ" gộp trên X, Y): chỉ giữ tên trục
      const truc = dau.map((v) => (v === null ? null : /(?:^|\s)([XYZ]\s*(?:\(\s*m\s*\))?)$/i.exec(String(v))?.[1] ?? v));
      ra.push({ dau: coDau ? truc : null, than: than.map(xep), cot, tiep });
    }
    i = cuoi + 1;
  }
  return ra;
}

interface MucPdf { str: string; transform: number[]; width: number; height: number }
export async function docPdf(u8: Uint8Array, tienDo?: (trang: number, tong: number) => void): Promise<NoiDungPdf> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (typeof window !== "undefined") pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  const viec = pdfjs.getDocument({ data: u8.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  let tl: Awaited<typeof viec.promise>;
  try {
    tl = await viec.promise;
  } catch (e) {
    throw new Error((e as Error)?.name === "PasswordException" ? "PDF đặt mật khẩu, mở khóa rồi lưu lại để kiểm." : "Tệp PDF bị hỏng, không đọc được.");
  }
  try {
    const kq: NoiDungPdf = { doan: [], bang: [], soTrang: tl.numPages, trangAnh: [], boQua: Math.max(0, tl.numPages - TRANG_TOI_DA) };
    let cuoi: { trang: number; cot: BangTrang["cot"]; vao: NoiDungPdf["bang"][number] } | null = null;
    for (let t = 1; t <= Math.min(tl.numPages, TRANG_TOI_DA); t++) {
      tienDo?.(t, tl.numPages);
      const noi = cuoi?.trang === t - 1 ? cuoi : null;
      cuoi = null;
      const trang = await tl.getPage(t), v = trang.getViewport({ scale: 1 }), nd = await trang.getTextContent(), ds = (nd.items as MucPdf[]).filter((m) => typeof m.str === "string" && m.str.trim());
      if (ds.reduce((s, m) => s + m.str.trim().length, 0) < 20) {
        // trang trắng không tính là trang chụp
        const op = await trang.getOperatorList();
        if (op.fnArray.some((f) => f === pdfjs.OPS.paintImageXObject || f === pdfjs.OPS.paintInlineImageXObject || f === pdfjs.OPS.paintImageMaskXObject)) kq.trangAnh.push(t);
        trang.cleanup();
        continue;
      }
      // hướng chữ chiếm đa số: bảng in xoay ngang trên trang dọc vẫn đọc theo hàng
      const goc = new Map<number, number>(), huong = ds.map((m) => { const a = pdfjs.Util.transform(v.transform, m.transform), h = (Math.round(Math.atan2(a[1]!, a[0]!) / (Math.PI / 2)) + 4) % 4; goc.set(h, (goc.get(h) ?? 0) + m.str.length); return { a, h }; });
      const chinh = [...goc].sort((a, b) => b[1] - a[1])[0]![0];
      const mau = ds.flatMap((m, i): MauChu[] => {
        const { a, h } = huong[i]!;
        if (h !== chinh) return [];
        const [x, y] = [[a[4]!, a[5]!], [a[5]!, -a[4]!], [-a[4]!, -a[5]!], [-a[5]!, a[4]!]][h]!, co = Math.hypot(a[2]!, a[3]!) || m.height || 10;
        return [{ s: m.str.replace(/[\u0000-\u001f]/g, ""), x0: x!, x1: x! + m.width, y: y!, co }];
      });
      const dong = dongCuaTrang(mau), bang = bangCuaTrang(dong, noi?.cot);
      kq.doan.push(...dong.map((d) => d.map((c) => c.s).join(" ")));
      if (bang.length) {
        const op = await trang.getOperatorList(), an = op.fnArray.some((f, i) => f === pdfjs.OPS.setTextRenderingMode && (op.argsArray[i] as number[])[0] === 3);
        for (const b of bang) {
          // số thứ tự bắt đầu lại từ 1 là bảng của khu khác; một, hai dòng cuối ghi lại điểm 1 để khép ranh thì vẫn là bảng cũ
          const noiDuoc = b.tiep && !(b.than.length >= 3 && soThuTu(b.than[0]![0]) === 1);
          const vao: NoiDungPdf["bang"][number] = noiDuoc ? noi!.vao : { trang: t, bang: b.dau ? [b.dau] : [], nhanDang: false };
          vao.bang.push(...b.than), (vao.nhanDang ||= an);
          if (!noiDuoc) kq.bang.push(vao);
          cuoi = { trang: t, cot: b.cot, vao };
        }
      }
      trang.cleanup();
    }
    return kq;
  } finally {
    await viec.destroy();
  }
}
