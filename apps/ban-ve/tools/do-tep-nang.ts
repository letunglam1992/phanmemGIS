/**
 * Đo hiệu năng đọc tệp bản vẽ lớn (dữ liệu tổng hợp, không phải dữ liệu thật).
 *   npx vite-node tools/do-tep-nang.ts -- <số vùng> [số đỉnh/vùng]   → sinh DGN rồi đo từng bước
 *   GPMB_DGN_NANG=/đường/dẫn/tep.dgn npx vite-node tools/do-tep-nang.ts → đo tệp có sẵn
 */
import { readFileSync, writeFileSync } from "node:fs";
import { docDgn } from "@gpmb/gis";
import { phanTuSangDoiTuong } from "../src/loi/nhap/cad";
import { ghiDgn } from "../src/loi/xuat/dgn";
import { taoId, type DoiTuong } from "../src/loi/kieu";

const thoiGian = <T,>(ten: string, f: () => T): T => {
  const t0 = performance.now();
  const r = f();
  console.log(`${ten}: ${Math.round(performance.now() - t0)} ms, heap ${Math.round(process.memoryUsage().heapUsed / 1e6)} MB`);
  return r;
};

let u8: Uint8Array;
const tep = process.env.GPMB_DGN_NANG;
if (tep) u8 = new Uint8Array(readFileSync(tep));
else {
  const n = Number(process.argv[2] ?? 50000), k = Number(process.argv[3] ?? 30);
  const ds: DoiTuong[] = [];
  const cot = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i++) {
    const x0 = 420000 + (i % cot) * 60, y0 = 2330000 + Math.floor(i / cot) * 60;
    const v = Array.from({ length: k }, (_, j) => [x0 + 25 + 22 * Math.cos((2 * Math.PI * j) / k), y0 + 25 + 22 * Math.sin((2 * Math.PI * j) / k)] as [number, number]);
    ds.push({ id: taoId(), loai: "vung", toaDo: [...v, v[0]!], thuocTinh: {} });
    ds.push({ id: taoId(), loai: "chu", toaDo: [[x0 + 25, y0 + 25]], nhan: `${i % 900}`, thuocTinh: {} });
  }
  u8 = thoiGian("Sinh DGN", () => ghiDgn([{ ten: "Lo rung", mau: "#2e7d32", doiTuong: ds }], { hienNhan: false }));
  writeFileSync("/tmp/claude-0/s/311936888404/scratchpad/nang/tong-hop.dgn", u8);
}
console.log(`Kích thước: ${(u8.length / 1e6).toFixed(1)} MB`);
const ban = thoiGian("docDgn (packages/gis)", () => docDgn(u8));
const kq = thoiGian("phanTuSangDoiTuong", () => phanTuSangDoiTuong(ban, "do.dgn"));
console.log(`Đối tượng: ${kq.doiTuong.length}`);
thoiGian("JSON.stringify (tự lưu)", () => JSON.stringify(kq.doiTuong).length);
