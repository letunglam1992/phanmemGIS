/** Dẫn từng bước trên màn hình thật: khoanh sáng nút cần bấm, thẻ chỉ dẫn bên cạnh; không chặn thao tác nào của người dùng. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BAI, ghiBaiXong, type MaBai } from "./bai-huong-dan";

const thay = (s: string) => [...document.querySelectorAll<HTMLElement>(s)].find((e) => e.getClientRects().length > 0) ?? null;
/** nút đang ẩn trong một nhóm của thanh công cụ: khoanh tên nhóm để người dùng mở ra */
const nhomCua = (s: string) => document.querySelector(s)?.closest(".nhom")?.querySelector<HTMLElement>(".nhom-ten") ?? null;

export function HuongDanBuoc({ ma, onDong, onTiep, onDanhSach }: { ma: MaBai; onDong(): void; onTiep(ma: MaBai): void; onDanhSach(): void }) {
  const b = BAI[ma], [i, datI] = useState(0), buoc = b.buoc[i];
  const [o, datO] = useState<{ x: number; y: number; w: number; h: number } | null>(null), [cho, datCho] = useState({ x: 8, y: 8 }), [nhom, datNhom] = useState<string | null>(null);
  const the = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!buoc) return ghiBaiXong(ma);
    thay(buoc.tim)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    // phần tử đích của bước đã có sẵn từ đầu (người dùng bấm Trước để đọc lại) thì không tự nhảy
    let coSan = !!buoc.toi && !!thay(buoc.toi);
    const xem = () => {
      const thayNut = thay(buoc.tim), n = thayNut ? null : nhomCua(buoc.tim), r = (thayNut ?? n)?.getBoundingClientRect();
      datNhom(n?.dataset.nhom ?? null);
      datO((c) => (!r ? null : c && c.x === r.x && c.y === r.y && c.w === r.width && c.h === r.height ? c : { x: r.x, y: r.y, w: r.width, h: r.height }));
      if (!buoc.toi) return;
      const co = !!thay(buoc.toi);
      if (!co) coSan = false;
      else if (!coSan) datI((n) => (n === i ? n + 1 : n));
    };
    xem();
    const t = setInterval(xem, 200);
    window.addEventListener("resize", xem);
    return () => { clearInterval(t); window.removeEventListener("resize", xem); };
  }, [buoc, i, ma]);
  // Đặt thẻ cạnh phần được khoanh: dưới, trên, phải, trái; không còn chỗ thì vào góc trong của nó
  useLayoutEffect(() => {
    const t = the.current!.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight, L = 14;
    if (!o) return datCho({ x: (W - t.width) / 2, y: H - t.height - 24 });
    const giuaX = Math.max(8, Math.min(o.x + o.w / 2 - t.width / 2, W - t.width - 8)), giuaY = Math.max(8, Math.min(o.y + o.h / 2 - t.height / 2, H - t.height - 8));
    datCho(o.y + o.h + L + t.height < H ? { x: giuaX, y: o.y + o.h + L } : o.y - L - t.height > 0 ? { x: giuaX, y: o.y - L - t.height }
      : o.x + o.w + L + t.width < W ? { x: o.x + o.w + L, y: giuaY } : o.x - L - t.width > 0 ? { x: o.x - L - t.width, y: giuaY } : { x: Math.max(8, W - t.width - 24), y: Math.max(8, H - t.height - 24) });
  }, [o, i]);
  const ds = Object.keys(BAI) as MaBai[], sau = ds[ds.indexOf(ma) + 1];
  return (
    <>
      {buoc && o && <div className="hd-khoanh" style={{ left: o.x - 4, top: o.y - 4, width: o.w + 8, height: o.h + 8 }} data-hd-khoanh />}
      <div className="hd-the" ref={the} role="region" aria-label={`Hướng dẫn: ${b.ten}`} aria-live="polite" style={{ left: cho.x, top: cho.y }} data-hd-the={buoc ? i + 1 : "xong"}>
        <header><b>{b.ten}</b><span>{buoc ? `Bước ${i + 1}/${b.buoc.length}` : "Đã xong"}</span></header>
        {buoc ? <p>{buoc.chu}</p> : <p>Anh/chị đã đi hết bài này.{sau ? ` Bài tiếp theo: ${BAI[sau].ten}.` : ""}</p>}
        {buoc && nhom && <p className="nhom-can-mo">Nút này nằm trong nhóm <b>{nhom}</b>: bấm tên nhóm đang khoanh để mở.</p>}
        {buoc && !o && <p className="thieu">{buoc.thieu ?? "Phần này đang không hiện trên màn hình."}</p>}
        <footer>
          <button className="nho" onClick={onDong} data-nut="hd-dong">Thoát</button>
          <span className="gian" />
          {buoc ? (
            <>
              <button className="nho" onClick={() => datI(i - 1)} disabled={!i} data-nut="hd-truoc">Trước</button>
              <button className="nho chinh" onClick={() => datI(i + 1)} data-nut="hd-tiep">{i + 1 < b.buoc.length ? "Tiếp" : "Kết thúc"}</button>
            </>
          ) : (
            <>
              <button className="nho" onClick={onDanhSach}>Danh sách bài</button>
              {sau && <button className="nho chinh" onClick={() => onTiep(sau)} data-nut="hd-bai-sau">Bài tiếp theo</button>}
            </>
          )}
        </footer>
      </div>
    </>
  );
}
