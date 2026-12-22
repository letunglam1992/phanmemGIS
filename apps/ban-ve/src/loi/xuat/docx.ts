/** Ghi tệp Word (.docx) tối giản: đoạn văn, bảng, ảnh PNG — OOXML đóng gói bằng fflate, không cần thư viện thêm. */
import { strToU8, zipSync } from "fflate";

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export type Khoi =
  | { loai: "doan"; chu: string; dam?: boolean; nghieng?: boolean; giua?: boolean; co?: number; giuVoiSau?: boolean; de?: 1 | 2; sat?: boolean }
  | { loai: "gach"; dai: number }
  | { loai: "bang"; cot: number[]; dau: string[]; dong: O[][]; cuoi?: O[] }
  | { loai: "anh"; /** PNG hoặc JPEG */ png: Uint8Array; rongMm: number; caoMm: number; moTa: string }
  | { loai: "sang-trang" }
  /** Bảng không viền (khối đầu, khối ký): mỗi ô là nhiều dòng; `lui` mm so với lề trái. */
  | { loai: "khung"; cot: number[]; lui: number; o: DongKhung[][] };
/** `gach`: gạch ngang ngắn, giá trị là độ dài mm. */
export type DongKhung = { chu: string; dam?: boolean; nghieng?: boolean; co?: number; trai?: boolean } | { gach: number };
export type O = string | { chu: string; phai?: boolean; nen?: string; dam?: boolean };

const run = (s: string, o: { dam?: boolean; nghieng?: boolean; co?: number } = {}) =>
  `<w:r><w:rPr>${o.dam ? "<w:b/>" : ""}${o.nghieng ? "<w:i/>" : ""}${o.co ? `<w:sz w:val="${Math.round(o.co * 2)}"/><w:szCs w:val="${Math.round(o.co * 2)}"/>` : ""}</w:rPr><w:t xml:space="preserve">${xml(s)}</w:t></w:r>`;

/** Đoạn rỗng chỉ có đường kẻ, thụt hai bên cho còn `dai` mm. */
const doanGach = (rong: number, dai: number) => { const l = Math.round((Math.max(0, rong - dai) / 2 / 25.4) * 1440); return `<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr><w:spacing w:before="20" w:after="0" w:line="80" w:lineRule="exact"/><w:ind w:left="${l}" w:right="${l}"/></w:pPr></w:p>`; };

/** `hanhChinh`: thể thức văn bản hành chính của Sở — chữ 14, thụt đầu dòng 12,7 mm, cách dòng 17 pt, số trang ở giữa lề trên từ trang 2. Khổ A4 dọc, lề trên/dưới 20 mm, trái 30 mm, phải 20 mm; phông Times New Roman 13. */
export function ghiDocx(khoi: Khoi[], tt: { tieuDe: string; taoLuc: Date; hanhChinh?: boolean }): Uint8Array {
  const hc = !!tt.hanhChinh;
  const TW = (mm: number) => Math.round((mm / 25.4) * 1440), EMU = (mm: number) => Math.round(mm * 36000);
  const anh: { ten: string; u8: Uint8Array }[] = [];
  const o = (c: O, w: number, dau = false) => {
    const x = typeof c === "string" ? { chu: c } : c;
    return `<w:tc><w:tcPr><w:tcW w:w="${TW(w)}" w:type="dxa"/>${x.nen || dau ? `<w:shd w:val="clear" w:color="auto" w:fill="${(x.nen ?? "E8EEF6").replace("#", "")}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20"/><w:jc w:val="${dau ? "center" : x.phai ? "right" : "left"}"/></w:pPr>${run(x.chu, { dam: dau || x.dam, co: hc ? 12 : 11 })}</w:p></w:tc>`;
  };
  const than = khoi.map((k) => {
    if (k.loai === "sang-trang") return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    if (k.loai === "gach") return doanGach(160, k.dai);
    if (k.loai === "khung") {
      const oK = (ds: DongKhung[], w: number) => `<w:tc><w:tcPr><w:tcW w:w="${TW(w)}" w:type="dxa"/></w:tcPr>${ds.map((d) => ("gach" in d ? doanGach(w - 3.8, d.gach) : `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="${d.trai ? "left" : "center"}"/></w:pPr>${run(d.chu, d)}</w:p>`)).join("")}${!ds.length || "gach" in ds[ds.length - 1]! ? '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>' : ""}</w:tc>`;
      return `<w:tbl><w:tblPr><w:tblW w:w="${TW(k.cot.reduce((a, b) => a + b, 0))}" w:type="dxa"/><w:tblInd w:w="${TW(k.lui)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${k.cot.map((c) => `<w:gridCol w:w="${TW(c)}"/>`).join("")}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${k.o.map((d, i) => oK(d, k.cot[i]!)).join("")}</w:tr></w:tbl>`;
    }
    if (hc && k.loai === "doan") {
      const than = !k.giua && !k.co, thut = than ? '<w:ind w:firstLine="720"/>' : "";
      return `<w:p><w:pPr>${k.de ? `<w:pStyle w:val="Heading${k.de}"/>` : ""}${k.giuVoiSau || k.de ? "<w:keepNext/>" : ""}<w:spacing w:before="${k.sat ? 0 : 120}" w:after="0"${than ? ' w:line="340" w:lineRule="exact"' : ""}/>${thut}<w:jc w:val="${k.giua ? "center" : "both"}"/></w:pPr>${run(k.chu, k)}</w:p>`;
    }
    if (k.loai === "doan") return `<w:p><w:pPr>${k.de ? `<w:pStyle w:val="Heading${k.de}"/>` : ""}${k.giuVoiSau || k.de ? "<w:keepNext/>" : ""}${k.de ? "" : `<w:spacing w:before="60" w:after="60"/>`}<w:jc w:val="${k.giua ? "center" : k.de ? "left" : "both"}"/></w:pPr>${run(k.chu, k.de ? {} : k)}</w:p>`;
    if (k.loai === "bang") {
      const dong = (ds: O[], dau = false, dam = false) => `<w:tr><w:trPr><w:cantSplit/>${dau ? "<w:tblHeader/>" : ""}</w:trPr>${ds.map((c, i) => o(dam ? { ...(typeof c === "string" ? { chu: c } : c), dam: true } : c, k.cot[i]!, dau)).join("")}</w:tr>`;
      const vien = ["top", "left", "bottom", "right", "insideH", "insideV"].map((v) => `<w:${v} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join("");
      return `<w:tbl><w:tblPr><w:tblW w:w="${TW(k.cot.reduce((a, b) => a + b, 0))}" w:type="dxa"/><w:tblBorders>${vien}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${k.cot.map((c) => `<w:gridCol w:w="${TW(c)}"/>`).join("")}</w:tblGrid>${dong(k.dau, true)}${k.dong.map((d) => dong(d)).join("")}${k.cuoi ? dong(k.cuoi, false, true) : ""}</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>`;
    }
    const i = anh.push({ ten: `anh${anh.length + 1}.${k.png[0] === 0xff && k.png[1] === 0xd8 ? "jpg" : "png"}`, u8: k.png }), kt = `cx="${EMU(k.rongMm)}" cy="${EMU(k.caoMm)}"`;
    return `<w:p><w:pPr><w:keepNext/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${kt}/><wp:docPr id="${i}" name="Anh ${i}" descr="${xml(k.moTa)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${i}" name="${anh[i - 1]!.ten}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdA${i}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${kt}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  });
  const D = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PR = "http://schemas.openxmlformats.org/package/2006";
  const de = (n: number, co: number) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${co * 2}"/></w:rPr></w:style>`;
  const tepSo = hc ? "word/header1.xml" : "word/footer1.xml";
  const tep: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`${D}<Types xmlns="${PR}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/${tepSo}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${hc ? "header" : "footer"}+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`),
    "_rels/.rels": strToU8(`${D}<Relationships xmlns="${PR}/relationships"><Relationship Id="rId1" Type="${RT}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${PR}/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`),
    "docProps/core.xml": strToU8(`${D}<cp:coreProperties xmlns:cp="${PR}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(tt.tieuDe)}</dc:title><dc:creator>GIS Sơn La</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${tt.taoLuc.toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`),
    "word/styles.xml": strToU8(`${D}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="${hc ? 28 : 26}"/><w:szCs w:val="${hc ? 28 : 26}"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${de(1, hc ? 14 : 13)}${de(2, hc ? 14 : 13)}</w:styles>`),
    [tepSo]: strToU8(`${D}<w:${hc ? "hdr" : "ftr"} ${W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:${hc ? "hdr" : "ftr"}>`),
    "word/document.xml": strToU8(`${D}<w:document ${W} xmlns:r="${RT}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${than.join("")}<w:sectPr>${hc ? '<w:headerReference w:type="default" r:id="rIdF"/>' : '<w:footerReference w:type="default" r:id="rIdF"/>'}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${TW(20)}" w:right="${TW(20)}" w:bottom="${TW(20)}" w:left="${TW(30)}" w:header="${hc ? 720 : 567}" w:footer="567" w:gutter="0"/>${hc ? "<w:titlePg/>" : ""}</w:sectPr></w:body></w:document>`),
    "word/_rels/document.xml.rels": strToU8(`${D}<Relationships xmlns="${PR}/relationships"><Relationship Id="rIdS" Type="${RT}/styles" Target="styles.xml"/><Relationship Id="rIdF" Type="${RT}/${hc ? "header" : "footer"}" Target="${tepSo.slice(5)}"/>${anh.map((a, i) => `<Relationship Id="rIdA${i + 1}" Type="${RT}/image" Target="media/${a.ten}"/>`).join("")}</Relationships>`),
  };
  for (const a of anh) tep[`word/media/${a.ten}`] = a.u8;
  return zipSync(tep, { level: 6 });
}
