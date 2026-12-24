/** Vạch nắm ở mép trên bảng dưới: kéo đổi chiều cao, kéo sát đáy thì thu còn hàng thẻ. Nhớ chiều cao cho lần sau. */
import { useLayoutEffect, useRef, useState } from "react";
import { caoHopLe, KHOA_CAO, MAC_DINH, thaVach } from "./cao-bang";

const BUOC = 24;
const daNho = () => caoHopLe(Number(localStorage.getItem(KHOA_CAO)), window.innerHeight) ?? MAC_DINH;

export function KeoCao({ an, datAn }: { an: boolean; datAn(an: boolean): void }) {
  const o = useRef<HTMLDivElement>(null);
  const [cao, datCao] = useState(daNho);
  /** Đang kéo: điểm bắt đầu và chiều cao trước khi kéo (để trả lại khi kéo sát đáy). */
  const keo = useRef<{ y: number; lech: number; truoc: number; moi: number | null; da: boolean } | null>(null);
  const [dang, datDang] = useState(false);

  useLayoutEffect(() => o.current!.closest<HTMLElement>(".than-chinh")!.style.setProperty("--duoi", `${cao}px`), [cao]);
  const nho = (n: number) => (datCao(n), localStorage.setItem(KHOA_CAO, String(n)));
  const theo = (n: number) => {
    const c = thaVach(n, window.innerHeight);
    datAn(c === null);
    if (c !== null) datCao(c);
    return c;
  };
  const xong = () => {
    const k = keo.current;
    keo.current = null;
    datDang(false);
    if (k?.da) nho(k.moi ?? k.truoc);
  };
  const bang = () => o.current!.parentElement!.getBoundingClientRect();

  return (
    <div ref={o} className={`keo-cao${dang ? " dang" : ""}`} role="separator" aria-orientation="horizontal" aria-label="Chiều cao bảng dưới" tabIndex={0}
      aria-valuemin={0} aria-valuenow={an ? 0 : cao} aria-valuetext={an ? "đang thu gọn" : `${cao} điểm ảnh`} data-nut="keo-cao"
      title="Kéo để đổi chiều cao bảng, kéo sát đáy để thu gọn; nháy đúp để thu, mở. Bàn phím: mũi tên lên, xuống, Enter"
      onMouseDown={(e) => (e.preventDefault(), e.currentTarget.focus({ preventScroll: true }))} // không để trình duyệt bôi chữ rồi ngắt lần kéo
      onPointerDown={(e) => {
        if (e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        keo.current = { y: e.clientY, lech: e.clientY - bang().top, truoc: cao, moi: null, da: false };
        datDang(true);
      }}
      onPointerMove={(e) => {
        const k = keo.current;
        if (!k || (!k.da && Math.abs(e.clientY - k.y) < 4)) return;
        k.da = true;
        k.moi = theo(bang().bottom - e.clientY + k.lech);
      }}
      onPointerUp={xong} onPointerCancel={xong}
      onDoubleClick={() => datAn(!an)}
      onKeyDown={(e) => {
        if (e.key === "Enter") return e.preventDefault(), datAn(!an);
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        if (an) return void (e.key === "ArrowUp" && datAn(false));
        const c = thaVach(cao + (e.key === "ArrowUp" ? BUOC : -BUOC), window.innerHeight);
        if (c === null) datAn(true);
        else nho(c);
      }} />
  );
}
