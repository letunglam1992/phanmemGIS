/** Hàng chọn mẫu đã lưu: áp dụng, lưu thành mẫu, xóa mẫu. */
import { useState } from "react";
import { docMau, luuMau, xoaMau, type LoaiMau } from "../loi/mau-luu";
import { thongDiepLoi } from "../loi/thong-diep-loi";

export function ChonMau<T>({ loai, nhan, giaTri, onAp }: { loai: LoaiMau; nhan: string; /** giá trị hiện tại để lưu thành mẫu */ giaTri(): T; onAp(gt: T, ten: string): void }) {
  const [ds, datDs] = useState(() => docMau<T>(loai));
  const [chon, datChon] = useState("");
  const [ten, datTen] = useState<string | null>(null);
  const [loi, datLoi] = useState("");
  const trung = ten !== null && ds.some((m) => m.ten === ten.trim());
  const luu = () => {
    const t = ten!.trim();
    if (!t) return datLoi("Nhập tên mẫu.");
    try {
      datDs(luuMau(loai, t, giaTri()));
      datChon(t);
      datTen(null);
      datLoi("");
    } catch (e) {
      datLoi(thongDiepLoi(e));
    }
  };
  return (
    <div className="chon-mau" data-mau={loai}>
      <label>{nhan}
        <select value={chon} onChange={(e) => { datChon(e.target.value); const m = ds.find((x) => x.ten === e.target.value); if (m) onAp(m.gt, m.ten); }} data-truong={`mau-${loai}`}>
          <option value="">{ds.length ? "Chọn mẫu đã lưu" : "Chưa có mẫu nào"}</option>
          {ds.map((m) => <option key={m.ten}>{m.ten}</option>)}
        </select>
      </label>
      {ten === null ? (
        <div className="nut-nho">
          <button type="button" className="nho" onClick={() => datTen(chon)} data-nut={`luu-mau-${loai}`}>Lưu thành mẫu…</button>
          {chon && <button type="button" className="nho" onClick={() => (datDs(xoaMau(loai, chon)), datChon(""))} data-nut={`xoa-mau-${loai}`}>Xóa mẫu này</button>}
        </div>
      ) : (
        <div className="nut-nho">
          <input value={ten} autoFocus placeholder="Tên mẫu" aria-label="Tên mẫu" onChange={(e) => datTen(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), luu())} data-truong={`ten-mau-${loai}`} />
          <button type="button" className="nho" onClick={luu} data-nut={`ghi-mau-${loai}`}>{trung ? "Thay mẫu cũ" : "Lưu"}</button>
          <button type="button" className="nho" onClick={() => (datTen(null), datLoi(""))}>Bỏ</button>
        </div>
      )}
      {loi && <small className="loi">{loi}</small>}
    </div>
  );
}
