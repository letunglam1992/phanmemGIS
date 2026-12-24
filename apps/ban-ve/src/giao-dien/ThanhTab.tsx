/** Dải tab ở đầu cửa sổ: mỗi tab một dự án đang mở. */
import { useEffect, useRef } from "react";
import { coNoiDung } from "../loi/du-an";
import { BieuTuong } from "./BieuTuong";
import { tabChuaLuu, type TabDuAn } from "./kho-du-an";

export function ThanhTab({ ds, dang, onChon, onDong, onMoi, onDoiTen }: { ds: readonly TabDuAn[]; dang: string; onChon(id: string): void; onDong(id: string): void; onMoi(): void; onDoiTen(): void }) {
  const goc = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // không trả kết quả ra ngoài: trình duyệt mới trả về Promise, React sẽ coi là hàm dọn dẹp
    void goc.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [dang, ds.length]);
  return (
    <div className="thanh-tab" ref={goc}>
      <div className="ds-tab" role="tablist" aria-label="Dự án đang mở">
        {ds.map((t) => {
          const chua = tabChuaLuu(t), chon = t.id === dang;
          return (
            <div key={t.id} className={`tab-da${chon ? " chon" : ""}`} data-tab={t.id} title={`${t.duAn.ten} · ${t.duAn.lop.length} lớp${t.tep.noi ? `\n${t.tep.noi}` : ""}${chua ? "\nCó thay đổi chưa lưu ra tệp" : ""}`}
              onAuxClick={(e) => e.button === 1 && onDong(t.id)}>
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
