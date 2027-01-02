/** Khung hộp thoại dùng chung: giữ tiêu điểm trong hộp, Esc để đóng, Enter làm việc chính, trả tiêu điểm khi đóng. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { phanCuaHop, than } from "./van-ban-huong-dan";

const XEP: HTMLElement[] = [];

/** Các ô đi tới được bằng phím Tab, theo thứ tự trong hộp: bỏ ô ẩn, ô khóa; mỗi nhóm nút tròn tính một ô. */
function cacO(hop: HTMLElement): HTMLElement[] {
  return [...hop.querySelectorAll<HTMLElement>("input,select,textarea,button,summary,a[href],[tabindex]")].filter((x) => {
    if (x.tabIndex < 0 || x.matches(":disabled") || !x.getClientRects().length || getComputedStyle(x).visibility === "hidden") return false;
    if (!(x instanceof HTMLInputElement) || x.type !== "radio" || !x.name || x.checked) return true;
    const nhom = [...hop.querySelectorAll<HTMLInputElement>('input[type="radio"]')].filter((y) => y.name === x.name);
    return !nhom.some((y) => y.checked) && nhom[0] === x;
  });
}

/** Enter trong ô nhập, ô tích thì làm việc chính của hộp. Nút, ô nhiều dòng, ô chọn tệp, ô tìm, ô trong bảng và biểu mẫu riêng giữ cách cũ. */
const nhanEnter = (o: HTMLElement, hop: HTMLElement) =>
  hop.contains(o) && !o.closest("form,table") && (o === hop || o instanceof HTMLSelectElement || (o instanceof HTMLInputElement && !["file", "color", "button", "submit", "search"].includes(o.type) && o.getAttribute("role") !== "combobox" && !o.dataset.truong?.endsWith("-tim")));

export function Hop({ tieuDe, children, chan, onDong, rong = 640 }: { tieuDe: string; children: ReactNode; chan?: ReactNode; onDong(): void; rong?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [moHd, datMoHd] = useState(false), hd = phanCuaHop(tieuDe);
  // Esc phải gọi đúng hàm đóng hiện tại (có hộp đang chạy việc nền: đóng là dừng việc), không phải hàm lúc mới mở.
  const dong = useRef(onDong);
  dong.current = onDong;
  useEffect(() => {
    const truoc = document.activeElement as HTMLElement | null, hop = ref.current!;
    XEP.push(hop);
    // Chưa có ô nào (nội dung còn đang đọc) thì giữ tiêu điểm ở khung hộp, để Tab và Esc dùng được ngay.
    (cacO(hop).find((x) => !x.closest("header")) ?? hop).focus();
    const k = (e: KeyboardEvent) => {
      if (XEP[XEP.length - 1] !== hop || e.isComposing) return; // hộp chồng hộp: chỉ hộp trên cùng nhận phím
      if (e.key === "Escape" && !e.defaultPrevented) return dong.current();
      const dang = document.activeElement as HTMLElement | null;
      if (e.key === "Enter") {
        if (e.defaultPrevented || e.repeat || !dang || !nhanEnter(dang, hop)) return;
        e.preventDefault();
        return hop.querySelector<HTMLButtonElement>(":scope > footer button.chinh:not(:disabled)")?.click();
      }
      if (e.key !== "Tab") return;
      const ds = cacO(hop);
      if (!ds.length) return e.preventDefault();
      const dau = ds[0]!, cuoi = ds[ds.length - 1]!;
      if (!dang || !hop.contains(dang)) (e.preventDefault(), dau.focus());
      else if (e.shiftKey && (dang === dau || dang === hop)) (e.preventDefault(), cuoi.focus());
      else if (!e.shiftKey && dang === cuoi) (e.preventDefault(), dau.focus());
    };
    window.addEventListener("keydown", k);
    return () => {
      window.removeEventListener("keydown", k);
      XEP.splice(XEP.indexOf(hop), 1);
      truoc?.focus?.();
    };
  }, []);
  // Nội dung đổi làm mất ô đang chọn (đọc xong dữ liệu, nút vừa bấm bị ẩn): giữ tiêu điểm trong hộp.
  useEffect(() => {
    const hop = ref.current!, dang = document.activeElement;
    if (XEP[XEP.length - 1] === hop && (!dang || dang === document.body)) hop.focus({ preventScroll: true });
  });
  return (
    <div className="man-che" onMouseDown={(e) => e.target === e.currentTarget && onDong()}>
      <div className="hop" role="dialog" aria-modal="true" aria-label={tieuDe} ref={ref} tabIndex={-1} style={{ width: `min(${rong}px, 96vw)` }}>
        <header>
          <h2>{tieuDe}</h2>
          {hd && <button className="dong hoi" onClick={() => datMoHd(!moHd)} aria-expanded={moHd} aria-label="Hướng dẫn hộp này" title="Hướng dẫn hộp này" data-nut="hd-hop">?</button>}
          <button className="dong" onClick={onDong} aria-label="Đóng" title="Đóng (Esc)">×</button>
        </header>
        {hd && moHd && <div className="hd-hop" tabIndex={0} aria-label="Hướng dẫn" data-hd-hop>{than(hd)}</div>}
        <div className="than">{children}</div>
        {chan && <footer>{chan}</footer>}
      </div>
    </div>
  );
}
