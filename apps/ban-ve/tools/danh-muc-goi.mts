/**
 * Lập danh-muc-goi.json cho các gói .gpmbrung đặt trên trang phát hành: phần mềm dựa vào đây để báo gói mới và kiểm tệp tải về.
 * Chạy: npx tsx tools/danh-muc-goi.mts <ra.json> <gói 1> [gói 2 …] [nền.gisnen]
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { chuDeCua, moGoi } from "../src/loi/rung/goi-du-lieu";
import { docDanhMucGoi, docMucNen } from "../src/giao-dien/goi-tren-mang";
import { docDauGoiNen } from "../src/loi/nen/goi-nen";
import { tenGoi } from "../src/giao-dien/tu-nap-goi";

const [ra, ...het] = process.argv.slice(2);
const tep = het.filter((t) => !t.endsWith(".gisnen")), tepNen = het.find((t) => t.endsWith(".gisnen"));
if (!ra || !tep.length) throw new Error("Thiếu đường dẫn tệp ra hoặc gói");
const goi = tep.map((t) => {
  const u8 = new Uint8Array(readFileSync(t)), g = moGoi(u8).chiMuc;
  return { tep: basename(t), chuDe: chuDeCua(g), ten: tenGoi(g), ngayTao: g.ngayTao, co: u8.length, sha256: createHash("sha256").update(u8).digest("hex"), soXa: g.xa.length };
});
let nen;
if (tepNen) {
  const u8 = new Uint8Array(readFileSync(tepNen)), { dau } = await docDauGoiNen({ co: u8.length, doc: async (tu, dai) => u8.slice(tu, tu + dai) });
  nen = { tep: basename(tepNen), ten: dau.ten, ngayTao: dau.ngayTao, co: u8.length, sha256: createHash("sha256").update(u8).digest("hex") };
}
const chu = JSON.stringify({ goi, ...(nen ? { nen } : {}) }, null, 1);
// đọc lại bằng đúng hàm của phần mềm
if (docDanhMucGoi(chu).length !== goi.length || !!docMucNen(chu) !== !!nen) throw new Error("Danh mục không đọc lại được đủ gói");
writeFileSync(ra, chu);
console.log(chu);
