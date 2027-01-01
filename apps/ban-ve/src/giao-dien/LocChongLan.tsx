/** Khung chọn vùng đỏ nào hiện trên bản đồ: theo loại, theo diện tích. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { soVn } from "../loi/phan-tich/chi-tieu";
import { dangLoc, LOC_TRONG, type LoaiLoc, type LocKq } from "../loi/phan-tich/loc-ket-qua";

const f = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
export function LocChongLan({ loc, loai, coHep, coSaiSo, onDoi, onDong }: { loc: LocKq; loai: LoaiLoc[]; coHep: boolean; coSaiSo: boolean; onDoi(l: LocKq): void; onDong(): void }) {
  const [tu, datTu] = useState(loc.tu === null ? "" : loc.tu.toLocaleString("vi-VN")), khung = useRef<HTMLDivElement>(null);
  useEffect(() => { khung.current?.querySelector("input")?.focus(); }, []);
  // Đặt ngoài khung bản đồ: khung bản đồ thấp (đang mở bảng bên dưới) không cắt mất nút
  const [cho, datCho] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  useLayoutEffect(() => {
    const tinh = () => {
      const t = document.querySelector('[data-khung="kq-chong-lan"]')?.getBoundingClientRect();
      if (!t) return;
      const top = Math.max(8, Math.min(t.bottom + 6, innerHeight - 380));
      datCho({ left: Math.max(8, Math.min(t.left, innerWidth - 388)), top, maxHeight: innerHeight - top - 12 });
    };
    tinh(), window.addEventListener("resize", tinh);
    return () => window.removeEventListener("resize", tinh);
  }, []);
  const an = new Set(loc.an), sai = tu.trim() !== "" && !(soVn(tu)! > 0), nhieuLop = new Set(loai.map((l) => l.lop)).size > 1;
  const doi = (ks: string[], hien: boolean) => { const n = new Set(an); for (const k of ks) if (hien) n.delete(k); else n.add(k); onDoi({ ...loc, an: [...n] }); };
  return createPortal(
    <div className="loc-cl" ref={khung} style={cho ?? undefined} role="dialog" aria-label="Lọc vùng đỏ" onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onDong())} data-khung="loc-chong-lan">
      <label className="loc-so"><span>Ẩn chỗ nhỏ hơn (m²)</span><input inputMode="decimal" value={tu} placeholder="Để trống: hiện hết" aria-invalid={sai} onChange={(e) => { datTu(e.target.value); const v = soVn(e.target.value); onDoi({ ...loc, tu: v! > 0 ? v : null }); }} data-truong="loc-tu" /></label>
      {sai ? <small className="loi">Nhập số lớn hơn 0, tính bằng m².</small> : loc.tu !== null && <small className="tt">Cũng ẩn chỗ chỉ chạm cạnh, chạm điểm.</small>}
      {coHep && <label className="chk"><input type="checkbox" checked={loc.anHep} onChange={(e) => onDoi({ ...loc, anHep: e.target.checked })} data-truong="loc-hep" /> Ẩn dải hẹp dọc ranh</label>}
      {coSaiSo && <label className="chk"><input type="checkbox" checked={loc.chiChac} onChange={(e) => onDoi({ ...loc, chiChac: e.target.checked })} data-truong="loc-chac" /> Chỉ chỗ chắc chắn chồng</label>}
      {loai.length > 1 && <>
        <div className="loc-dau"><b>Loại được hiện</b><button className="nho" onClick={() => doi(loai.map((l) => l.khoa), true)}>Chọn hết</button><button className="nho" onClick={() => doi(loai.map((l) => l.khoa), false)}>Bỏ hết</button></div>
        <div className="loc-ds">{loai.map((l, i) => (
          <div key={l.khoa}>
            {nhieuLop && l.lop && l.lop !== loai[i - 1]?.lop && <small className="tt">{l.lop}</small>}
            <label className="chk"><input type="checkbox" checked={!an.has(l.khoa)} onChange={(e) => doi([l.khoa], e.target.checked)} data-loc-loai={l.nhan} /><span>{l.nhan}</span><small className="tt">{l.so.toLocaleString("vi-VN")} chỗ{l.dienTich ? `, ${f(l.dienTich)} m²` : ""}</small></label>
          </div>
        ))}</div>
      </>}
      <small className="tt">Chỉ đổi phần hiện trên bản đồ. Tổng diện tích và báo cáo vẫn tính đủ.</small>
      <div className="loc-chan"><button className="nho" disabled={!dangLoc(loc)} onClick={() => (datTu(""), onDoi(LOC_TRONG))} data-nut="bo-loc-cl">Bỏ lọc</button><button className="nho chinh" onClick={onDong}>Xong</button></div>
    </div>,
    document.body,
  );
}
