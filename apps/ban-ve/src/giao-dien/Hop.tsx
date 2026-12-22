/** Khung hộp thoại dùng chung: giữ tiêu điểm trong hộp, Esc để đóng, trả tiêu điểm khi đóng. */
import { useEffect, useRef, type ReactNode } from "react";

export function Hop({ tieuDe, children, chan, onDong, rong = 640 }: { tieuDe: string; children: ReactNode; chan?: ReactNode; onDong(): void; rong?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  // Esc phải gọi đúng hàm đóng hiện tại (có hộp đang chạy việc nền: đóng là dừng việc), không phải hàm lúc mới mở.
  const dong = useRef(onDong);
  dong.current = onDong;
  useEffect(() => {
    const truoc = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input,select,textarea,button:not(.dong)")?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") dong.current();
      if (e.key !== "Tab" || !ref.current) return;
      const ds = [...ref.current.querySelectorAll<HTMLElement>("input,select,textarea,button,[tabindex]")].filter((x) => !x.hasAttribute("disabled"));
      if (!ds.length) return;
      const [dau, cuoi] = [ds[0]!, ds[ds.length - 1]!];
      if (e.shiftKey && document.activeElement === dau) (e.preventDefault(), cuoi.focus());
      else if (!e.shiftKey && document.activeElement === cuoi) (e.preventDefault(), dau.focus());
    };
    window.addEventListener("keydown", k);
    return () => {
      window.removeEventListener("keydown", k);
      truoc?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="man-che" onMouseDown={(e) => e.target === e.currentTarget && onDong()}>
      <div className="hop" role="dialog" aria-modal="true" aria-label={tieuDe} ref={ref} style={{ width: `min(${rong}px, 96vw)` }}>
        <header>
          <h2>{tieuDe}</h2>
          <button className="dong" onClick={onDong} aria-label="Đóng" title="Đóng (Esc)">×</button>
        </header>
        <div className="than">{children}</div>
        {chan && <footer>{chan}</footer>}
      </div>
    </div>
  );
}
