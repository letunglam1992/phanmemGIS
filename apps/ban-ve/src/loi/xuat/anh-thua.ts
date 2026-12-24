/** Ảnh vệ tinh của thửa: khung ảnh theo hệ phẳng, tệp định vị JGW, vẽ ranh lên ảnh. Không tải ảnh ở đây (xem giao-dien/anh-ve-tinh.tsx). */
import { dienTichVanh, khungBao, type ToaDo } from "../kieu";
import type { BangDo } from "./toa-do-thua";

/** [Đông min, Bắc min, Đông max, Bắc max] (m). */
export type Khung = [number, number, number, number];
export interface AnhExcel { ten: string; jpg: Uint8Array; rong: number; cao: number; ghiChu: string }

/** Khung ảnh tỷ lệ 4:3 quanh thửa, chừa mỗi phía ít nhất 20% cạnh dài và 10 m. `chi`: số thứ tự thửa, trống là mọi thửa. */
export function khungAnh(b: BangDo, chi?: number): Khung {
  const t = chi === undefined ? b.thua : [b.thua[chi]!], k = khungBao(t.flatMap((x) => x.vanh.flatMap((v) => v.canh.map((c) => b.moc[c.tu]!.p))))!;
  const le = Math.max(10, Math.max(k[2] - k[0], k[3] - k[1]) * 0.2);
  let w = k[2] - k[0] + 2 * le, h = k[3] - k[1] + 2 * le;
  if (w / h < 4 / 3) w = (h * 4) / 3; else h = (w * 3) / 4;
  const x = (k[0] + k[2]) / 2, y = (k[1] + k[3]) / 2;
  return [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
}

/** Số điểm ảnh ngang của ảnh nền bản vẽ: khoảng 0,15 m một điểm, trong khoảng 800 đến 4000. */
export const rongAnhNen = (k: Khung) => Math.round(Math.min(4000, Math.max(800, (k[2] - k[0]) / 0.15)));

/** World file: cỡ điểm ảnh và tọa độ TÂM điểm ảnh trên cùng bên trái. */
export function tepJgw(k: Khung, px: number): string {
  const s = (k[2] - k[0]) / px;
  return [s, 0, 0, -s, k[0] + s / 2, k[3] - s / 2].map((v) => v.toFixed(8)).join("\r\n") + "\r\n";
}

type NguCanh = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const vien = (g: NguCanh, t: string, x: number, y: number, mau: string) => { g.strokeStyle = "rgba(0,0,0,.85)"; g.strokeText(t, x, y); g.fillStyle = mau; g.fillText(t, x, y); };

/** `chinh`: thửa cần nêu bật, các thửa khác vẽ màu trắng. Vẽ ranh, tên thửa, diện tích, tên mốc, mũi tên Bắc, thước lên ảnh `k` rộng `W` điểm. */
export function veRanhLenAnh(g: NguCanh, W: number, H: number, k: Khung, b: BangDo, chinh?: number): void {
  const s = W / (k[2] - k[0]), P = (p: ToaDo): ToaDo => [(p[0] - k[0]) * s, (k[3] - p[1]) * s], co = W / 48;
  g.lineJoin = "round";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const vanh = b.thua.map((t) => t.vanh.map((v) => v.canh.map((c) => b.moc[c.tu]!.p)));
  for (const [day, mau] of [[W / 220, "rgba(0,0,0,.6)"], [W / 400, "#ffeb3b"]] as const) {
    g.lineWidth = day;
    // thửa chính vẽ sau cùng để nằm trên
    for (const [i, v] of vanh.flatMap((r, i) => r.map((v) => [i, v] as const)).sort((x, y) => Number(x[0] === chinh) - Number(y[0] === chinh))) { g.strokeStyle = mau === "#ffeb3b" && chinh !== undefined && i !== chinh ? "#fff" : mau; g.beginPath(); v.forEach((p, i) => { const [x, y] = P(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.stroke(); }
  }
  const trong = b.moc.map((m) => P(m.p)).filter(([x, y]) => x >= 0 && y >= 0 && x <= W && y <= H).length;
  g.lineWidth = co / 5;
  if (trong <= 60) {
    g.font = `bold ${co * 0.8}px "Be Vietnam Pro", Arial, sans-serif`;
    b.moc.forEach((m) => {
      const [x, y] = P(m.p), v = vanh.flat().find((r) => r.includes(m.p)), kb = v && khungBao(v), t = kb ? P([(kb[0] + kb[2]) / 2, (kb[1] + kb[3]) / 2]) : [x, y + 1], d = Math.hypot(x - t[0]!, y - t[1]!) || 1;
      g.beginPath(); g.arc(x, y, co / 5, 0, 7); g.fillStyle = "#fff"; g.fill();
      vien(g, m.ten, x + ((x - t[0]!) / d) * co, y + ((y - t[1]!) / d) * co, "#fff");
    });
  }
  g.font = `bold ${co}px "Be Vietnam Pro", Arial, sans-serif`;
  b.thua.forEach((t, i) => {
    // phần lớn nhất của thửa
    const v = vanh[i]!.filter((_, n) => t.vanh[n]!.dau === 1).sort((x, y) => dienTichVanh(y) - dienTichVanh(x))[0]!, kb = khungBao(v)!, [x, y] = P([(kb[0] + kb[2]) / 2, (kb[1] + kb[3]) / 2]);
    if (x < 0 || y < 0 || x > W || y > H || (b.thua.length > 1 && (kb[2] - kb[0]) * s < co * 3)) return;
    const mau = chinh === undefined || i === chinh ? "#ffeb3b" : "#fff";
    vien(g, t.ten, x, y - co * 0.65, mau);
    vien(g, `${t.dienTich.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`, x, y + co * 0.65, mau);
  });
  const bx = W - co * 2, by = co * 2;
  g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + co * 0.6, by + co * 2); g.lineTo(bx, by + co * 1.5); g.lineTo(bx - co * 0.6, by + co * 2); g.closePath();
  g.fillStyle = "#fff"; g.strokeStyle = "rgba(0,0,0,.85)"; g.lineWidth = co / 8; g.stroke(); g.fill();
  g.lineWidth = co / 5;
  vien(g, "B", bx, by - co * 0.7, "#fff");
  const met = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].filter((m) => m * s <= W / 5).pop() ?? 1, tx = co, ty = H - co;
  for (const [day, mau] of [[co / 2, "rgba(0,0,0,.85)"], [co / 5, "#fff"]] as const) { g.lineWidth = day; g.strokeStyle = mau; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + met * s, ty); g.stroke(); }
  g.lineWidth = co / 5;
  vien(g, `${met.toLocaleString("vi-VN")} m`, tx + (met * s) / 2, ty - co, "#fff");
}
