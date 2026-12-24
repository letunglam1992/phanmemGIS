/** Vạch kéo để đổi bề rộng bảng bên trái; nháy đúp trả về mặc định. Nhớ cho lần sau. */
import { useState } from "react";

const KHOA = "bvtd-rong-trai", NHO = 240, LON = 720;
const chu = (n: number) => `min(${n}px, 60vw)`;
export function rongTrai(): string | null {
  const n = Number(localStorage.getItem(KHOA));
  return n >= NHO && n <= LON ? chu(n) : null;
}
export function KeoRong() {
  const [dang, datDang] = useState(false);
  const dat = (el: HTMLElement, n: number | null) => {
    const cha = el.parentElement!;
    if (n === null) return cha.style.removeProperty("--trai"), localStorage.removeItem(KHOA);
    const r = Math.round(Math.max(NHO, Math.min(LON, window.innerWidth * 0.6, n)));
    cha.style.setProperty("--trai", chu(r));
    localStorage.setItem(KHOA, String(r));
  };
  return (
    <div className={`keo-rong${dang ? " dang" : ""}`} role="separator" aria-orientation="vertical" aria-label="Bề rộng bảng lớp" tabIndex={0} title="Kéo để đổi bề rộng bảng lớp; nháy đúp để về mặc định" data-nut="keo-rong"
      onPointerDown={(e) => (e.preventDefault(), e.currentTarget.setPointerCapture(e.pointerId), datDang(true))}
      onPointerMove={(e) => dang && dat(e.currentTarget, e.clientX - e.currentTarget.parentElement!.getBoundingClientRect().left)}
      onPointerUp={() => datDang(false)} onPointerCancel={() => datDang(false)}
      onDoubleClick={(e) => dat(e.currentTarget, null)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        dat(e.currentTarget, e.currentTarget.nextElementSibling!.getBoundingClientRect().width + (e.key === "ArrowRight" ? 20 : -20));
      }} />
  );
}
