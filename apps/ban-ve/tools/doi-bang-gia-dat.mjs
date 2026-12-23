#!/usr/bin/env node
/**
 * Chép Bảng giá đất tỉnh Sơn La, mức phí và cấu hình khoản thu từ kho "tra-cuu-tthc-dat-dai-son-la" (cùng tác giả)
 * thành public/du-lieu/bang-gia-dat-son-la.json. Chỉ đổi định dạng, không sửa số liệu.
 * Dùng: node tools/doi-bang-gia-dat.mjs <thư mục kho tra-cuu-tthc-dat-dai-son-la>
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const kho = process.argv[2];
if (!kho) throw new Error("Thiếu thư mục kho tra-cuu-tthc-dat-dai-son-la");
const window = {}, ctx = vm.createContext({ window });
for (const t of ["bang-gia-dat.js", "phi-le-phi.js", "bo-sung.js"]) vm.runInContext(readFileSync(join(kho, "app/du-lieu", t), "utf8"), ctx, { filename: t });
const D = window.QD75_BANG_GIA, P = window.QD75_PHI, nv = Object.values(window).find((x) => x?.nghiaVuTaiChinh)?.nghiaVuTaiChinh;
if (!D || !P || !nv) throw new Error("Không đủ dữ liệu: bảng giá, phí, cấu hình khoản thu");
if (D.xa.length !== 75 || D.donVi !== 1000) throw new Error("Cấu trúc bảng giá khác bản đã biết, cần xem lại");
const commit = execFileSync("git", ["-C", kho, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
const ra = {
  nguon: `Kho tra-cuu-tthc-dat-dai-son-la, bản ${commit}`,
  giaDat: { phienBan: D.phienBan, donVi: D.donVi, vanBan: D.vanBan.map(({ ten, hieuLucTu }) => ({ ten, hieuLucTu })), xa: D.xa, nhom: D.nhom, tenNN: D.tenNN, nn: D.nn, nnToanTinh: D.nnToanTinh, kcn: D.kcn, tuyen: D.tuyen },
  phi: { vanBan: { ten: P.vanBan.ten, ngay: P.vanBan.ngay, hieuLuc: P.vanBan.hieuLuc }, thamDinh: P.thamDinh, lePhi: P.lePhi },
  nghiaVu: { ghiChuChung: nv.ghiChuChung, khoan: nv.khoan, truongHopChuyenMucDich: nv.truongHopChuyenMucDich },
};
const tep = join(dirname(fileURLToPath(import.meta.url)), "../public/du-lieu/bang-gia-dat-son-la.json");
writeFileSync(tep, JSON.stringify(ra));
console.log(`${tep}: ${D.tuyen.length} tuyến, ${D.xa.length} xã, phường, bản ${D.phienBan}`);
