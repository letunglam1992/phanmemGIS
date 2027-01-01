/** Thẻ thông tin lô bấm trên bản đồ 75 xã: thuộc tính, diện tích tính từ hình gốc, đưa lô vào dự án hoặc bật xã. */
import { chuDienTich } from "../loi/cai-dat";
import type { MoTaLopGoi } from "../loi/rung/goi-du-lieu";
import { tenCot } from "../loi/ten-cot";
import type { LoChon } from "./toan-tinh-ban-do";

const f = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
export const loaiLo = (l: MoTaLopGoi, tt: Record<string, string | number>) => l.bang[String(tt[l.truongMau] ?? "")]?.nhan ?? "Khác";
const AN = new Set(["hinh", "muc", "nguon_stt"]);
export function TheLo({ ds, onDong, onThem, onBatXa }: { ds: LoChon[]; onDong(): void; onThem(c: LoChon): void; onBatXa(c: LoChon): void }) {
  return (
    <aside className="the-lo" data-the-lo={ds.length} aria-label="Thông tin tại điểm bấm">
      <header><b>{ds[0]!.tenXa}</b><span className="gian" /><button className="nho" onClick={onDong} aria-label="Đóng">✕</button></header>
      <div className="than">
        {ds.map((c, i) => (
          <details key={`${c.x.l.ma}-${i}`} open={i === 0} data-lo-lop={c.x.l.ma}>
            <summary><span className="o-mau" style={{ background: c.x.l.bang[String(c.lo.thuocTinh[c.x.l.truongMau] ?? "")]?.mau.replace("none", "transparent") ?? c.x.l.mauKhac ?? "#9e9e9e" }} /> <b>{loaiLo(c.x.l, c.lo.thuocTinh)}</b><br /><small>{c.x.l.tenNgan ?? c.x.l.ten}</small></summary>
            <table>
              <tbody>
                {c.lo.dienTich > 0 && <tr><th>Diện tích tính từ hình</th><td data-dt-lo={c.lo.dienTich.toFixed(2)}>{chuDienTich(c.lo.dienTich)}</td></tr>}
                {Object.entries(c.lo.thuocTinh).filter(([k]) => !AN.has(k)).map(([k, v]) => <tr key={k}><th>{tenCot(k)}</th><td>{typeof v === "number" ? v.toLocaleString("vi-VN", { maximumFractionDigits: 4, useGrouping: Math.abs(v) >= 1e4 && !/ma|so|stt/i.test(k) }) : v}</td></tr>)}
              </tbody>
            </table>
            <div className="hang-nut"><button className="nho" onClick={() => onThem(c)} data-nut="lo-them">Thêm lô này vào dự án</button><button className="nho" onClick={() => onBatXa(c)} data-nut="lo-bat-xa">Bật lớp của {c.tenXa}</button></div>
          </details>
        ))}
      </div>
      <small>Diện tích tính trên mặt phẳng chiếu của hệ tọa độ gói, không phải số đo thực địa.</small>
    </aside>
  );
}
