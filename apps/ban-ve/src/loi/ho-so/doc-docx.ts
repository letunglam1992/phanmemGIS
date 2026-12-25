/** Đọc chữ và bảng của tệp Word .docx (không đọc ảnh, đầu trang, chú thích). Bảng lồng trong ô được coi là chữ của ô. */
import { strFromU8, unzipSync } from "fflate";
import type { O } from "../nhap/bang";

export interface NoiDungDocx { doan: string[]; bang: O[][][] }
const giaiMa = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

export function docDocx(u8: Uint8Array): NoiDungDocx {
  let z: Record<string, Uint8Array>;
  try {
    z = unzipSync(u8, { filter: (f) => f.name === "word/document.xml" });
  } catch {
    throw new Error("Tệp Word bị hỏng hoặc đặt mật khẩu.");
  }
  if (!z["word/document.xml"]) throw new Error("Không phải tệp Word .docx.");
  const x = strFromU8(z["word/document.xml"]);
  const kq: NoiDungDocx = { doan: [], bang: [] };
  let sau = 0, chu = "", bang: O[][] = [], hang: O[] = [], o = "", rong = 1;
  // <w:del>: chữ đã xóa khi bật theo dõi thay đổi (nằm ở w:delText) không được đọc
  const re = /<(\/?)w:(tbl|tr|tc|p|t|tab|br|cr|gridSpan)(?=[\s/>])([^>]*?)(\/?)>([^<]*)/g;
  for (let m = re.exec(x); m; m = re.exec(x)) {
    const dong = m[1] === "/", the = m[2]!, rongThe = m[4] === "/";
    if (the === "t") { if (!dong && !rongThe) chu += giaiMa(m[5]!); }
    else if (the === "tab" || the === "br" || the === "cr") { if (!dong && !(the === "tab" && /w:val=/.test(m[3]!))) chu += the === "tab" ? "\t" : "\n"; }
    else if (the === "gridSpan") { if (sau === 1) rong = Number(/w:val="(\d+)"/.exec(m[3]!)?.[1] ?? 1); }
    else if (the === "p") {
      if (!dong && !rongThe) chu = "";
      else if (sau) o += (o && chu ? "\n" : "") + chu, (chu = "");
      else { if (chu.trim()) kq.doan.push(chu.trim()); chu = ""; }
    } else if (the === "tbl") {
      if (!dong) { if (++sau === 1) bang = []; }
      else if (--sau === 0) kq.bang.push(bang);
    } else if (sau === 1 && the === "tr") { if (dong) bang.push(hang); else hang = []; }
    else if (sau === 1 && the === "tc") {
      if (!dong) (o = ""), (rong = 1);
      else { hang.push(o.trim() || null); for (let i = 1; i < rong; i++) hang.push(null); }
    }
  }
  return kq;
}
