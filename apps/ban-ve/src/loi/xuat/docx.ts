/** Ghi tệp Word (.docx) tối giản: đoạn văn, bảng, ảnh PNG — OOXML đóng gói bằng fflate, không cần thư viện thêm. */
import { strToU8, zipSync } from "fflate";

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export type Khoi =
  | { loai: "doan"; chu: string; dam?: boolean; nghieng?: boolean; giua?: boolean; co?: number; giuVoiSau?: boolean; de?: 1 | 2 }
  | { loai: "bang"; cot: number[]; dau: string[]; dong: O[][]; cuoi?: O[] }
  | { loai: "anh"; png: Uint8Array; rongMm: number; caoMm: number; moTa: string }
  | { loai: "sang-trang" };
export type O = string | { chu: string; phai?: boolean; nen?: string; dam?: boolean };

const run = (s: string, o: { dam?: boolean; nghieng?: boolean; co?: number } = {}) =>
  `<w:r><w:rPr>${o.dam ? "<w:b/>" : ""}${o.nghieng ? "<w:i/>" : ""}${o.co ? `<w:sz w:val="${Math.round(o.co * 2)}"/><w:szCs w:val="${Math.round(o.co * 2)}"/>` : ""}</w:rPr><w:t xml:space="preserve">${xml(s)}</w:t></w:r>`;

/** Khổ A4 dọc, lề trên/dưới 20 mm, trái 30 mm, phải 20 mm; phông Times New Roman 13. */
export function ghiDocx(khoi: Khoi[], tt: { tieuDe: string; taoLuc: Date }): Uint8Array {
  const TW = (mm: number) => Math.round((mm / 25.4) * 1440), EMU = (mm: number) => Math.round(mm * 36000);
  const anh: { ten: string; u8: Uint8Array }[] = [];
  const o = (c: O, w: number, dau = false) => {
    const x = typeof c === "string" ? { chu: c } : c;
    return `<w:tc><w:tcPr><w:tcW w:w="${TW(w)}" w:type="dxa"/>${x.nen || dau ? `<w:shd w:val="clear" w:color="auto" w:fill="${(x.nen ?? "E8EEF6").replace("#", "")}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20"/><w:jc w:val="${dau ? "center" : x.phai ? "right" : "left"}"/></w:pPr>${run(x.chu, { dam: dau || x.dam, co: 11 })}</w:p></w:tc>`;
  };
  const than = khoi.map((k) => {
    if (k.loai === "sang-trang") return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    if (k.loai === "doan") return `<w:p><w:pPr>${k.de ? `<w:pStyle w:val="Heading${k.de}"/>` : ""}${k.giuVoiSau || k.de ? "<w:keepNext/>" : ""}${k.de ? "" : `<w:spacing w:before="60" w:after="60"/>`}<w:jc w:val="${k.giua ? "center" : k.de ? "left" : "both"}"/></w:pPr>${run(k.chu, k.de ? {} : k)}</w:p>`;
    if (k.loai === "bang") {
      const dong = (ds: O[], dau = false, dam = false) => `<w:tr><w:trPr><w:cantSplit/>${dau ? "<w:tblHeader/>" : ""}</w:trPr>${ds.map((c, i) => o(dam ? { ...(typeof c === "string" ? { chu: c } : c), dam: true } : c, k.cot[i]!, dau)).join("")}</w:tr>`;
      const vien = ["top", "left", "bottom", "right", "insideH", "insideV"].map((v) => `<w:${v} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join("");
      return `<w:tbl><w:tblPr><w:tblW w:w="${TW(k.cot.reduce((a, b) => a + b, 0))}" w:type="dxa"/><w:tblBorders>${vien}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${k.cot.map((c) => `<w:gridCol w:w="${TW(c)}"/>`).join("")}</w:tblGrid>${dong(k.dau, true)}${k.dong.map((d) => dong(d)).join("")}${k.cuoi ? dong(k.cuoi, false, true) : ""}</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>`;
    }
    const i = anh.push({ ten: `anh${anh.length + 1}.png`, u8: k.png }), kt = `cx="${EMU(k.rongMm)}" cy="${EMU(k.caoMm)}"`;
    return `<w:p><w:pPr><w:keepNext/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${kt}/><wp:docPr id="${i}" name="Anh ${i}" descr="${xml(k.moTa)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${i}" name="anh${i}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdA${i}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${kt}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  });
  const D = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PR = "http://schemas.openxmlformats.org/package/2006";
  const de = (n: number, co: number) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${co * 2}"/></w:rPr></w:style>`;
  const tep: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`${D}<Types xmlns="${PR}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`),
    "_rels/.rels": strToU8(`${D}<Relationships xmlns="${PR}/relationships"><Relationship Id="rId1" Type="${RT}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${PR}/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`),
    "docProps/core.xml": strToU8(`${D}<cp:coreProperties xmlns:cp="${PR}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(tt.tieuDe)}</dc:title><dc:creator>Bản vẽ – Tọa độ</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${tt.taoLuc.toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`),
    "word/styles.xml": strToU8(`${D}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${de(1, 13)}${de(2, 13)}</w:styles>`),
    "word/footer1.xml": strToU8(`${D}<w:ftr ${W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`),
    "word/document.xml": strToU8(`${D}<w:document ${W} xmlns:r="${RT}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${than.join("")}<w:sectPr><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${TW(20)}" w:right="${TW(20)}" w:bottom="${TW(20)}" w:left="${TW(30)}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`),
    "word/_rels/document.xml.rels": strToU8(`${D}<Relationships xmlns="${PR}/relationships"><Relationship Id="rIdS" Type="${RT}/styles" Target="styles.xml"/><Relationship Id="rIdF" Type="${RT}/footer" Target="footer1.xml"/>${anh.map((_, i) => `<Relationship Id="rIdA${i + 1}" Type="${RT}/image" Target="media/anh${i + 1}.png"/>`).join("")}</Relationships>`),
  };
  for (const a of anh) tep[`word/media/${a.ten}`] = a.u8;
  return zipSync(tep, { level: 6 });
}
