/**
 * Gõ để chọn nhanh trong mọi danh sách dài: bấm vào ô chọn (hoặc gõ khi ô đang được chọn) thì hiện danh sách kèm ô tìm, gõ vài ký tự là lọc.
 * Gắn một lần ở gốc, áp dụng cho mọi <select> có từ NHIEU lựa chọn; ô chọn gốc giữ nguyên nên chỗ dùng không phải sửa.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { timMuc, type MucChon } from "../loi/tim-muc";

const NHIEU = 8, HIEN = 300;
const hop = (t: EventTarget | null): t is HTMLSelectElement => t instanceof HTMLSelectElement && !t.multiple && !t.disabled && t.size <= 1 && t.options.length >= NHIEU;

export function GoTim() {
  const [o, datO] = useState<HTMLSelectElement | null>(null);
  const mo = useRef(o);
  mo.current = o;
  useEffect(() => {
    // Chặn danh sách gốc của trình duyệt trước khi nó mở
    const bam = (e: MouseEvent) => {
      if (e.button !== 0 || !hop(e.target)) return;
      e.preventDefault();
      e.target.focus();
      datO(mo.current === e.target ? null : e.target);
    };
    const phim = (e: KeyboardEvent) => {
      if (!hop(e.target) || e.ctrlKey || e.metaKey) return;
      const moNgay = e.key === "Enter" || e.key === " " || e.key === "F4" || (e.altKey && e.key === "ArrowDown");
      if (!moNgay && (e.altKey || e.key.length !== 1)) return;
      if (moNgay) e.preventDefault();
      e.stopPropagation();
      const s = e.target;
      flushSync(() => datO(s)); // ô tìm nhận tiêu điểm ngay nên chính ký tự vừa gõ rơi vào ô tìm (bộ gõ tiếng Việt vẫn chạy)
    };
    document.addEventListener("mousedown", bam, true);
    document.addEventListener("keydown", phim, true);
    return () => {
      document.removeEventListener("mousedown", bam, true);
      document.removeEventListener("keydown", phim, true);
    };
  }, []);
  return o ? <DanhSach key={khoa(o)} o={o} onDong={() => datO(null)} /> : null;
}
const so = new WeakMap<Element, number>();
let dem = 0;
const khoa = (e: Element) => so.get(e) ?? (so.set(e, ++dem), dem);

function DanhSach({ o, onDong }: { o: HTMLSelectElement; onDong(): void }) {
  const ds = useMemo((): (MucChon & { i: number })[] => [...o.options].flatMap((x, i) => (x.hidden ? [] : [{ i, chu: x.text, nhom: x.parentElement instanceof HTMLOptGroupElement ? x.parentElement.label : "", tat: x.disabled }])), [o]);
  const [q, datQ] = useState("");
  const loc = useMemo(() => timMuc(ds, q), [ds, q]);
  const [vt, datVt] = useState(() => Math.max(0, ds.findIndex((x) => x.i === o.selectedIndex)));
  const khung = useRef<HTMLDivElement>(null), vao = useRef<HTMLInputElement>(null), ul = useRef<HTMLUListElement>(null);
  const [cho, datCho] = useState<{ left: number; width: number; top?: number; bottom?: number; cao: number } | null>(null);
  const hien = loc.slice(0, Math.max(HIEN, q ? 0 : vt + 50));
  const dong = (traTieuDiem = true) => {
    onDong();
    if (traTieuDiem) o.focus();
  };
  useLayoutEffect(() => {
    const r = o.getBoundingClientRect(), duoi = window.innerHeight - r.bottom - 12, tren = r.top - 12, rong = Math.min(Math.max(r.width, 260), window.innerWidth - 16), len = duoi < 240 && tren > duoi;
    datCho({ left: Math.max(8, Math.min(r.left, window.innerWidth - rong - 8)), width: rong, cao: Math.min(400, len ? tren : duoi), ...(len ? { bottom: window.innerHeight - r.top + 3 } : { top: r.bottom + 3 }) });
    vao.current?.focus({ preventScroll: true });
  }, [o]);
  useEffect(() => {
    const ngoai = (e: Event) => { if (!khung.current?.contains(e.target as Node) && e.target !== o) dong(false); };
    const doi = () => dong(false);
    document.addEventListener("mousedown", ngoai, true);
    document.addEventListener("scroll", ngoai, true);
    window.addEventListener("resize", doi);
    return () => {
      document.removeEventListener("mousedown", ngoai, true);
      document.removeEventListener("scroll", ngoai, true);
      window.removeEventListener("resize", doi);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o]);
  useLayoutEffect(() => { ul.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [vt, q, cho]);
  const chon = (m: (typeof ds)[number] | undefined) => {
    if (!m || m.tat) return;
    dong();
    if (!o.isConnected || o.selectedIndex === m.i) return;
    // đặt giá trị như người dùng chọn: React nhận sự kiện change của chính ô này
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "selectedIndex")!.set!.call(o, m.i);
    o.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const phim = (e: React.KeyboardEvent) => {
    e.stopPropagation(); // không để Esc, Tab, Ctrl+Z… chạy tới hộp thoại hoặc phím tắt phía sau
    const di = (n: number) => (e.preventDefault(), datVt(Math.max(0, Math.min(hien.length - 1, n))));
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") di(vt + 1);
    else if (e.key === "ArrowUp") di(vt - 1);
    else if (e.key === "PageDown") di(vt + 10);
    else if (e.key === "PageUp") di(vt - 10);
    else if (e.key === "Enter") (e.preventDefault(), chon(hien[vt]));
    else if (e.key === "Escape" || e.key === "Tab") (e.preventDefault(), dong());
  };
  const nhan = o.getAttribute("aria-label") || o.closest("label")?.firstChild?.textContent?.trim() || "danh sách";
  return (
    <div className="go-tim" ref={khung} style={cho ? { left: cho.left, width: cho.width, top: cho.top, bottom: cho.bottom, maxHeight: cho.cao } : { opacity: 0 } /* không dùng visibility: ô ẩn thì không nhận được tiêu điểm */} onKeyDown={phim} data-go-tim>
      <input ref={vao} value={q} onChange={(e) => (datQ(e.target.value), datVt(0))} placeholder="Gõ vài ký tự để tìm" aria-label={`Tìm trong ${nhan}`} role="combobox" aria-expanded aria-controls="go-tim-ds" aria-activedescendant={hien[vt] ? `go-tim-${hien[vt].i}` : undefined} autoComplete="off" spellCheck={false} data-truong="go-tim" />
      <ul ref={ul} id="go-tim-ds" role="listbox" aria-label={nhan} onMouseDown={(e) => e.preventDefault()}>
        {hien.map((m, k) => (
          <li key={m.i} role="presentation">
            {m.nhom && m.nhom !== hien[k - 1]?.nhom && <small>{m.nhom}</small>}
            <div id={`go-tim-${m.i}`} role="option" aria-selected={k === vt} aria-disabled={m.tat || undefined} className={m.i === o.selectedIndex ? "dang" : ""} onClick={() => chon(m)} onMouseMove={() => k !== vt && datVt(k)}>{m.chu || "\u00a0"}</div>
          </li>
        ))}
        {!loc.length && <li className="tt">Không có mục nào khớp "{q}".</li>}
        {loc.length > hien.length && <li className="tt">Còn {(loc.length - hien.length).toLocaleString("vi-VN")} mục, gõ thêm để thu hẹp.</li>}
      </ul>
    </div>
  );
}
