/** Menu chuột phải dùng chung: tự lùi vào trong cửa sổ, mũi tên lên/xuống để chọn, Esc hoặc bấm ra ngoài để đóng. Bấm một nút trong menu là đóng. */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function MenuChuot({ x, y, ma, ten, onDong, children }: { x: number; y: number; ma: string; ten?: string; onDong(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), dong = useRef(onDong);
  dong.current = onDong;
  useLayoutEffect(() => {
    const e = ref.current!, r = e.getBoundingClientRect();
    e.style.left = `${Math.max(6, Math.min(x, window.innerWidth - r.width - 6))}px`;
    e.style.top = `${Math.max(6, Math.min(y, window.innerHeight - r.height - 6))}px`;
    e.focus({ preventScroll: true });
  }, [x, y]);
  useEffect(() => {
    const f = () => dong.current(), ngoai = (e: Event) => { if (!ref.current?.contains(e.target as Node)) f(); };
    window.addEventListener("pointerdown", ngoai, true);
    window.addEventListener("wheel", ngoai, true);
    window.addEventListener("blur", f);
    window.addEventListener("resize", f);
    return () => {
      window.removeEventListener("pointerdown", ngoai, true);
      window.removeEventListener("wheel", ngoai, true);
      window.removeEventListener("blur", f);
      window.removeEventListener("resize", f);
    };
  }, []);
  const phim = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Tab") return e.preventDefault(), e.stopPropagation(), onDong();
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const ds = [...ref.current!.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")], i = ds.indexOf(document.activeElement as HTMLButtonElement);
    ds[e.key === "ArrowDown" ? (i + 1) % ds.length : i <= 0 ? ds.length - 1 : i - 1]?.focus();
  };
  return createPortal(
    <div className="menu-chuot" role="menu" ref={ref} tabIndex={-1} style={{ left: x, top: y }} data-menu={ma} onKeyDown={phim}
      onContextMenu={(e) => e.preventDefault()} onClick={(e) => (e.target as HTMLElement).closest("button") && onDong()}>
      {ten && <div className="tieu-de" title={ten}>{ten}</div>}
      {children}
    </div>,
    document.body,
  );
}

/** Một dòng của menu; `phim` là phím tắt ghi bên phải. */
export function MucMenu({ ma, chu, phim, tat, nguyHiem, onBam }: { ma: string; chu: string; phim?: string; tat?: boolean | string | null; nguyHiem?: boolean; onBam(): void }) {
  return (
    <button role="menuitem" className={nguyHiem ? "nguy-hiem" : undefined} disabled={!!tat} title={typeof tat === "string" ? tat : undefined} onClick={onBam} data-nut={ma}>
      <span>{chu}</span>{phim && <kbd>{phim}</kbd>}
    </button>
  );
}
