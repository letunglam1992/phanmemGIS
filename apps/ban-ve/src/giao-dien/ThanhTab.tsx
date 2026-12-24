/** Dải tab ở đầu cửa sổ: mỗi tab một dự án đang mở. */
import { useEffect, useRef, useState } from "react";
import { coNoiDung } from "../loi/du-an";
import { BieuTuong } from "./BieuTuong";
import { tabChuaLuu, type TabDuAn } from "./kho-du-an";

export function ThanhTab({ ds, dang, onChon, onDong, onMoi, onDoiTen, onDoiCho }: { ds: readonly TabDuAn[]; dang: string; onChon(id: string): void; onDong(id: string): void; onMoi(): void; onDoiTen(): void; onDoiCho(id: string, den: number): void }) {
  const goc = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // không trả kết quả ra ngoài: trình duyệt mới trả về Promise, React sẽ coi là hàm dọn dẹp
    void goc.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [dang, ds.length]);
  const [keo, datKeo] = useState<string | null>(null);
  const moiNhat = useRef({ ds, onDoiCho });
  moiNhat.current = { ds, onDoiCho };
  /** Giữ chuột trái và kéo ngang: qua nửa tab bên cạnh thì đổi chỗ ngay. */
  const batDauKeo = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0 || ds.length < 2 || (e.target as Element).closest(".tat")) return;
    const x0 = e.clientX;
    let dang = false;
    const di = (m: PointerEvent) => {
      if (!dang && Math.abs(m.clientX - x0) < 6) return;
      if (!dang) datKeo(id);
      dang = true;
      const { ds: d, onDoiCho: doi } = moiNhat.current, i = d.findIndex((t) => t.id === id);
      const giua = (j: number) => { const t = d[j], r = t && goc.current?.querySelector(`[data-tab="${t.id}"]`)?.getBoundingClientRect(); return r ? r.left + r.width / 2 : null; };
      const sau = giua(i + 1), truoc = giua(i - 1);
      if (sau !== null && m.clientX > sau) doi(id, i + 1);
      else if (truoc !== null && m.clientX < truoc) doi(id, i - 1);
    };
    const tha = () => {
      window.removeEventListener("pointermove", di);
      window.removeEventListener("pointerup", tha);
      window.removeEventListener("pointercancel", tha);
      if (!dang) return;
      datKeo(null);
      // chặn cú nhấp sinh ra sau khi thả (không chuyển tab ngoài ý muốn)
      const chan = (c: MouseEvent) => c.stopPropagation();
      window.addEventListener("click", chan, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", chan, true), 0);
    };
    window.addEventListener("pointermove", di);
    window.addEventListener("pointerup", tha);
    window.addEventListener("pointercancel", tha);
  };
  return (
    <div className="thanh-tab" ref={goc}>
      <div className="ds-tab" role="tablist" aria-label="Dự án đang mở">
        {ds.map((t) => {
          const chua = tabChuaLuu(t), chon = t.id === dang;
          return (
            <div key={t.id} className={`tab-da${chon ? " chon" : ""}${keo === t.id ? " dang-keo" : ""}`} data-tab={t.id} title={`${t.duAn.ten} · ${t.duAn.lop.length} lớp${t.tep.noi ? `\n${t.tep.noi}` : ""}${chua ? "\nCó thay đổi chưa lưu ra tệp" : ""}${ds.length > 1 ? "\nGiữ chuột trái và kéo để đổi chỗ" : ""}`}
              onPointerDown={(e) => batDauKeo(e, t.id)} onAuxClick={(e) => e.button === 1 && onDong(t.id)}>
              <button role="tab" aria-selected={chon} onClick={() => onChon(t.id)} onDoubleClick={onDoiTen}>{chua && <i aria-label="Chưa lưu" />}<span>{t.duAn.ten || "(chưa đặt tên)"}</span></button>
              {(ds.length > 1 || coNoiDung(t.duAn)) && <button className="tat" onClick={() => onDong(t.id)} aria-label={`Đóng tab ${t.duAn.ten}`} title="Đóng tab"><BieuTuong ten="tat" co={12} /></button>}
            </div>
          );
        })}
      </div>
      <button className="nut-phu" onClick={onMoi} title="Tab mới (Ctrl+T)" aria-label="Tab mới" data-nut="tab-moi"><BieuTuong ten="them" co={16} /></button>
    </div>
  );
}
