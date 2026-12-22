/** Thẻ thu gọn được ở bảng bên trái, và nhóm nút thanh công cụ (màn hình hẹp thì gom thành menu). */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BieuTuong } from "./BieuTuong";

/** Trạng thái mở/thu gọn của một thẻ, nhớ cho lần mở phần mềm sau. */
export function useMoThe(ma: string, macDinh = true): [boolean, (mo: boolean) => void] {
  const khoa = `bvtd-the-${ma}`;
  const [mo, datMo] = useState(() => (localStorage.getItem(khoa) ?? (macDinh ? "1" : "0")) === "1");
  return [mo, (m) => (localStorage.setItem(khoa, m ? "1" : "0"), datMo(m))];
}

/** Nội dung khi thu gọn chỉ ẩn đi, không gỡ khỏi trang: việc đang chạy (nạp gói, vẽ 75 xã) không bị ngắt. */
export function TheGap(p: { ma: string; bieuTuong: string; ten: string; phu?: string; nhan?: string; tieuDe?: string; children: ReactNode }) {
  const [mo, datMo] = useMoThe(p.ma);
  return (
    <section className="the-gap" data-the={p.ma}>
      <h3>
        <button onClick={() => datMo(!mo)} aria-expanded={mo} title={p.tieuDe}>
          <BieuTuong ten={p.bieuTuong} co={18} />
          <b>{p.ten}</b>
          {p.phu && <span className="phu">{p.phu}</span>}
          <span className="gian" />
          {p.nhan && <span className="vien-so">{p.nhan}</span>}
          <BieuTuong ten={mo ? "len" : "xuong"} co={16} />
        </button>
      </h3>
      <div className="than" hidden={!mo}>{p.children}</div>
    </section>
  );
}

/** Nhãn nút chia sẵn thành hai nửa cân nhau (chỗ ngắt duy nhất ở giữa): màn hình hẹp xuống đúng hai dòng, nút gọn. */
export function nhanHaiDong(s: string): string {
  const t = s.split(" ");
  let kq = s, tot = Infinity;
  for (let i = 1; i < t.length; i++) {
    const a = t.slice(0, i).join("\u00a0"), b = t.slice(i).join("\u00a0"), d = Math.max(a.length, b.length);
    if (d < tot) (tot = d), (kq = `${a} ${b}`);
  }
  return kq;
}

export interface MucCongCu { ma: string; nhan: string; bieuTuong: string; tieuDe: string; chay(): void }

const HEP = "(max-width: 1760px)";
export function NhomCongCu(p: { ten: string; bieuTuong: string; muc: MucCongCu[] }) {
  const [hep, datHep] = useState(() => matchMedia(HEP).matches);
  const [cho, datCho] = useState<{ x: number; y: number } | null>(null);
  const goc = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const m = matchMedia(HEP), f = () => (datHep(m.matches), datCho(null));
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  useEffect(() => {
    if (!cho) return;
    menu.current?.querySelector("button")?.focus();
    const dong = () => datCho(null);
    const ngoai = (e: PointerEvent) => !goc.current?.contains(e.target as Node) && dong();
    const phim = (e: KeyboardEvent) => {
      const ds = [...(menu.current?.querySelectorAll("button") ?? [])], i = ds.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Escape") dong(), goc.current?.querySelector("button")?.focus();
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") e.preventDefault(), ds[(i + (e.key === "ArrowDown" ? 1 : -1) + ds.length) % ds.length]?.focus();
    };
    window.addEventListener("pointerdown", ngoai);
    window.addEventListener("keydown", phim);
    window.addEventListener("resize", dong);
    return () => (window.removeEventListener("pointerdown", ngoai), window.removeEventListener("keydown", phim), window.removeEventListener("resize", dong));
  }, [cho]);
  const nut = (m: { ma: string; nhan: string; bieuTuong: string; tieuDe: string }, f: (e: React.MouseEvent<HTMLButtonElement>) => void, laMenu = false) => (
    <button key={m.ma} className={`nut-cong-cu${laMenu && cho ? " chon" : ""}`} onClick={f} title={m.tieuDe} data-nut={m.ma} aria-haspopup={laMenu ? "menu" : undefined} aria-expanded={laMenu ? !!cho : undefined}>
      <span className="bt"><BieuTuong ten={m.bieuTuong} co={19} />{laMenu && <BieuTuong ten="xuong" co={11} />}</span>
      <span>{nhanHaiDong(m.nhan)}</span>
    </button>
  );
  return (
    <div className="nhom" role="group" aria-label={p.ten} ref={goc}>
      <div className="nhom-nut">
        {!hep ? p.muc.map((m) => nut(m, m.chay))
          : nut({ ma: `menu-${p.muc[0]!.ma}`, nhan: p.ten, bieuTuong: p.bieuTuong, tieuDe: p.muc.map((m) => m.nhan).join(", ") }, (e) => {
            const r = e.currentTarget.getBoundingClientRect();
            datCho(cho ? null : { x: Math.max(8, Math.min(r.left, innerWidth - 250)), y: (e.currentTarget.closest("header") ?? e.currentTarget).getBoundingClientRect().bottom + 4 });
          }, true)}
      </div>
      {cho && (
        <div className="menu-chuot menu-cong-cu" role="menu" aria-label={p.ten} ref={menu} style={{ left: cho.x, top: cho.y }}>
          {p.muc.map((m) => <button key={m.ma} role="menuitem" title={m.tieuDe} onClick={() => (datCho(null), m.chay())} data-nut={m.ma}><BieuTuong ten={m.bieuTuong} co={18} /> {m.nhan}</button>)}
        </div>
      )}
    </div>
  );
}
