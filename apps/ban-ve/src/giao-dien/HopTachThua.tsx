/** Hộp "Tách thửa": theo đường vẽ trên bản đồ, hoặc theo diện tích cho trước (xem trước ngay trong hộp). */
import { useMemo, useState } from "react";
import { cacPhanVung, dienTichDoiTuong, khungBao, moiToaDo, vanhCua, type DoiTuong, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { sangSo } from "../loi/bang-thuoc-tinh";
import { canhCua, tachTheoDienTich, type HuongTach } from "../loi/phan-tich/tach-thua";
import { Hop } from "./Hop";

const so = (v: number, d = 2) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const HUONG: [HuongTach, string][] = [
  ["song-song", "Song song với cạnh, phần tách nằm sát cạnh"],
  ["vuong-goc-dau", "Vuông góc với cạnh, tính từ đầu cạnh"],
  ["vuong-goc-cuoi", "Vuông góc với cạnh, tính từ cuối cạnh"],
];

export function HopTachThua({ lop, d, onVe, onXong, onDong }: { lop: LopDuLieu; d: DoiTuong; onVe(): void; onXong(con: DoiTuong[]): void; onDong(): void }) {
  const S = useMemo(() => dienTichDoiTuong(d), [d]);
  const canh = useMemo(() => canhCua(d), [d]);
  const [f, datF] = useState("");
  const [donVi, datDonVi] = useState<"m2" | "pt">("m2");
  const [i, datI] = useState(() => canh.reduce((a, c) => (c.dai > a.dai ? c : a)).i);
  const [huong, datHuong] = useState<HuongTach>("vuong-goc-dau");
  const v = sangSo(f), F = v === null ? null : donVi === "m2" ? v : (S * v) / 100;
  const kq = useMemo(() => {
    if (F === null) return null;
    try {
      return { con: tachTheoDienTich(d, { dienTich: F, canh: i, huong }).doiTuong, loi: null };
    } catch (e) {
      return { con: null, loi: (e as Error).message };
    }
  }, [d, F, i, huong]);

  const kb = khungBao(moiToaDo(d))!, W = 340, H = 260, tl = Math.min((W - 40) / (kb[2] - kb[0] || 1), (H - 40) / (kb[3] - kb[1] || 1));
  const sv = ([x, y]: ToaDo): [number, number] => [(W - (kb[2] - kb[0]) * tl) / 2 + (x - kb[0]) * tl, (H + (kb[3] - kb[1]) * tl) / 2 - (y - kb[1]) * tl];
  const duong = (x: DoiTuong) => vanhCua(x).map((r) => `M${r.map((p) => sv(p).map((n) => n.toFixed(1)).join(" ")).join("L")}Z`).join("");
  const [a, b] = [sv(d.toaDo[i]!), sv(d.toaDo[(i + 1) % d.toaDo.length]!)];
  const nhieuDinh = d.toaDo.length > 60;
  return (
    <Hop tieuDe={`Tách thửa ${d.nhan ? `"${d.nhan}"` : ""} — ${so(S)} m²`} rong={820} onDong={onDong}
      chan={<>{kq?.loi && <span className="loi">{kq.loi}</span>}<button onClick={onDong}>Đóng</button><button className="chinh" disabled={!kq?.con} onClick={() => onXong(kq!.con!)} data-nut="tach-dien-tich">Tách theo diện tích</button></>}>
      <fieldset>
        <legend>Cách 1: vẽ đường tách</legend>
        <p className="tt">Bấm các điểm trên bản đồ, bấm đúp để kết thúc. Đường phải đi từ ranh này sang ranh kia của thửa; bật Bắt điểm để dính vào đỉnh, cạnh có sẵn.</p>
        <button onClick={onVe} data-nut="tach-ve">Vẽ đường tách trên bản đồ</button>
      </fieldset>
      <fieldset>
        <legend>Cách 2: theo diện tích</legend>
        <div className="luoi-2">
          <div className="cot">
            <label>Diện tích phần tách<span className="hang"><input value={f} onChange={(e) => datF(e.target.value)} inputMode="decimal" data-truong="tach-dt" /><select value={donVi} onChange={(e) => datDonVi(e.target.value as "m2")} aria-label="Đơn vị" data-truong="tach-dv"><option value="m2">m²</option><option value="pt">% thửa</option></select></span></label>
            <label>Cạnh làm chuẩn<select value={i} onChange={(e) => datI(Number(e.target.value))} data-truong="tach-canh">{canh.map((c) => <option key={c.i} value={c.i}>Cạnh {c.i + 1}–{((c.i + 1) % canh.length) + 1} ({so(c.dai)} m)</option>)}</select></label>
            <label>Hướng đường tách<select value={huong} onChange={(e) => datHuong(e.target.value as HuongTach)} data-truong="tach-huong">{HUONG.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
            {kq?.con && <p data-ket-qua-tach>{kq.con.map((x) => <span key={x.id}>Thửa {x.nhan}: <b>{so(dienTichDoiTuong(x))} m²</b>{cacPhanVung(x).length > 1 ? ` (${cacPhanVung(x).length} phần rời)` : ""}<br /></span>)}</p>}
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Xem trước hình thửa và cạnh làm chuẩn" className="hinh-tach">
            <path d={duong(d)} fill="#e7efe9" stroke="#0d3327" strokeWidth={1.5} fillRule="evenodd" />
            {kq?.con && <path d={duong(kq.con[0]!)} fill="#f3c14b" fillOpacity={0.75} stroke="#7f520c" strokeWidth={1.5} fillRule="evenodd" />}
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#d0342c" strokeWidth={4} />
            {!nhieuDinh && d.toaDo.map((p, k) => { const [x, y] = sv(p); return <text key={k} x={x + 5} y={y - 5} fontSize={11} fill="#0d3327">{k + 1}</text>; })}
          </svg>
        </div>
      </fieldset>
      <p className="tt">Hai thửa mới thay thửa gốc trong lớp "{lop.ten}", giữ thuộc tính cũ và thêm cột diện tích, "tach_tu"; số thửa, chủ sử dụng cần sửa lại theo hồ sơ. Hoàn tác bằng Ctrl+Z. Diện tích là diện tích phẳng theo tọa độ, dùng để chuẩn bị phương án; tách thửa về pháp lý phải qua đo đạc và thủ tục theo quy định.</p>
    </Hop>
  );
}
