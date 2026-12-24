/**
 * Danh sách lớp dữ liệu (bảng bên trái):
 * - lớp trên cùng hiện ở đầu danh sách;
 * - các lớp liền nhau của cùng một xã (bật từ "Bản đồ theo xã", tenTep `rung-xa:<mã>:…`) gộp thành một nhóm thu gọn được;
 * - kéo thả bằng chuột trái (giữ và kéo hàng lớp hoặc hàng nhóm) để đổi thứ tự — dùng sự kiện con trỏ, không dùng
 *   kéo thả HTML5 (WebView2 của bản cài dành kéo thả cho mở tệp);
 * - nháy đúp vào lớp hoặc nhóm: phóng bản đồ tới đó; nháy một lần: mở thuộc tính (nhóm: mở, thu gọn);
 * - chuột phải vào lớp hoặc nhóm: menu Phóng tới, Hiện/Ẩn, Đưa lên trên cùng / xuống dưới cùng, Xóa.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { LopDuLieu } from "../loi/kieu";

interface Props {
  lop: LopDuLieu[];
  lopChon: string | null;
  onChon(id: string | null): void;
  onHien(ids: string[], hien: boolean): void;
  onDoiMau(id: string, mau: string): void;
  /** thứ tự mới (dưới → trên, như duAn.lop) */
  onDoiThuTu(lop: LopDuLieu[], moTa: string): void;
  onXoa(ids: string[]): void;
  onPhongToi(id: string): void;
  nhanHe(l: LopDuLieu): ReactNode;
  chiTiet(l: LopDuLieu): ReactNode;
  /** dòng phụ dưới tên lớp (vị trí xã) */
  dongPhu?(l: LopDuLieu): ReactNode;
}

type Muc = { kieu: "lop"; l: LopDuLieu } | { kieu: "nhom"; khoa: string; ten: string; ds: LopDuLieu[] };

const CHO_NHAY_DUP = 280;
const KHOA_MO = "bvtd-nhom-lop-mo";
const nhomCua = (l: LopDuLieu) => /^rung-xa:([^:]+):/.exec(l.tenTep ?? "")?.[1];
/** Tên xã của nhóm: lấy từ lớp ranh ("Ranh · Xã …"), không có thì phần sau dấu "·" của tên lớp. */
const tenNhom = (ds: LopDuLieu[]) => {
  const r = ds.find((l) => l.tenTep?.endsWith(":ranh"));
  return (r ?? ds[0]!).ten.split(" · ").pop()!.trim();
};

export function DanhSachLop(p: Props) {
  const [mo, datMo] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(KHOA_MO) ?? "{}");
    } catch {
      return {};
    }
  });
  useEffect(() => localStorage.setItem(KHOA_MO, JSON.stringify(mo)), [mo]);
  const [menu, datMenu] = useState<{ x: number; y: number; ids: string[]; ten: string } | null>(null);
  const [keo, datKeo] = useState<{ ids: string[]; dich: number; truoc: boolean } | null>(null);
  const ulRef = useRef<HTMLUListElement>(null);

  // trên → dưới
  const tren = useMemo(() => [...p.lop].reverse(), [p.lop]);
  const muc = useMemo(() => {
    const ra: Muc[] = [];
    for (const l of tren) {
      const k = nhomCua(l);
      const cuoi = ra[ra.length - 1];
      if (k && cuoi?.kieu === "nhom" && cuoi.khoa === k) cuoi.ds.push(l);
      else if (k) ra.push({ kieu: "nhom", khoa: k, ten: "", ds: [l] });
      else ra.push({ kieu: "lop", l });
    }
    // nhóm chỉ một lớp → hiện như lớp thường
    return ra.map((m): Muc => (m.kieu === "nhom" && m.ds.length < 2 ? { kieu: "lop", l: m.ds[0]! } : m.kieu === "nhom" ? { ...m, ten: tenNhom(m.ds) } : m));
  }, [tren]);

  useEffect(() => {
    if (!menu) return;
    const dong = () => datMenu(null);
    const phim = (e: KeyboardEvent) => e.key === "Escape" && dong();
    window.addEventListener("pointerdown", dong);
    window.addEventListener("keydown", phim);
    window.addEventListener("blur", dong);
    return () => {
      window.removeEventListener("pointerdown", dong);
      window.removeEventListener("keydown", phim);
      window.removeEventListener("blur", dong);
    };
  }, [menu]);

  /** Chuyển khối `ids` tới trước/sau hàng có chỉ số `dich` (theo thứ tự trên → dưới của `tren`). */
  const chuyen = (ids: string[], dich: number, truoc: boolean) => {
    const dichL = tren[dich];
    if (!dichL || ids.includes(dichL.id)) return;
    const khoi = tren.filter((l) => ids.includes(l.id));
    const con = tren.filter((l) => !ids.includes(l.id));
    let vt = con.indexOf(dichL) + (truoc ? 0 : 1);
    // thả "sau" hàng đầu của một nhóm đang thu gọn = sau cả nhóm
    const k = nhomCua(dichL);
    const m = muc.find((x) => x.kieu === "nhom" && x.ds[0] === dichL);
    if (!truoc && k && m && m.kieu === "nhom" && !mo[m.khoa]) vt = con.indexOf(m.ds[m.ds.length - 1]!) + 1;
    con.splice(vt, 0, ...khoi);
    const moi = con.reverse();
    if (moi.every((l, i) => l === p.lop[i])) return;
    p.onDoiThuTu(moi, khoi.length > 1 ? `Đổi thứ tự ${khoi.length} lớp` : `Đổi thứ tự lớp "${khoi[0]!.ten}"`);
  };

  /** Bắt đầu kéo khi giữ chuột trái và di quá 4 px. */
  const batDauKeo = (e: React.PointerEvent, ids: string[]) => {
    if (e.button !== 0) return;
    const t = e.target as HTMLElement;
    if (t.closest("input, select, button, textarea, .chi-tiet")) return;
    const x0 = e.clientX, y0 = e.clientY;
    let dang = false;
    let kq: { dich: number; truoc: boolean } | null = null;
    const di = (ev: PointerEvent) => {
      if (!dang && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      dang = true;
      document.body.classList.add("dang-keo-lop");
      const hang = [...(ulRef.current?.querySelectorAll<HTMLElement>("[data-idx]") ?? [])];
      let tot: HTMLElement | null = null;
      for (const h of hang) {
        const r = h.getBoundingClientRect();
        if (ev.clientY >= r.top && ev.clientY <= r.bottom) tot = h;
      }
      if (!tot && hang.length) {
        const dau = hang[0]!.getBoundingClientRect(), cuoi = hang[hang.length - 1]!.getBoundingClientRect();
        tot = ev.clientY < dau.top ? hang[0]! : ev.clientY > cuoi.bottom ? hang[hang.length - 1]! : null;
      }
      if (!tot) return;
      const r = tot.getBoundingClientRect();
      // đầu nhóm đang mở: chỉ thả "trước" (thả sau sẽ rơi vào giữa nhóm)
      kq = { dich: Number(tot.dataset.idx), truoc: tot.dataset.mo === "1" || ev.clientY < r.top + r.height / 2 };
      datKeo({ ids, ...kq });
    };
    const tha = () => {
      window.removeEventListener("pointermove", di);
      window.removeEventListener("pointerup", tha);
      window.removeEventListener("pointercancel", huy);
      document.body.classList.remove("dang-keo-lop");
      datKeo(null);
      if (dang && kq) chuyen(ids, kq.dich, kq.truoc);
      if (dang) {
        // chặn cú nhấp sinh ra sau khi thả (không chọn lớp ngoài ý muốn)
        const chan = (c: MouseEvent) => (c.stopPropagation(), window.removeEventListener("click", chan, true));
        window.addEventListener("click", chan, true);
        setTimeout(() => window.removeEventListener("click", chan, true), 0);
      }
    };
    const huy = () => ((kq = null), tha());
    window.addEventListener("pointermove", di);
    window.addEventListener("pointerup", tha);
    window.addEventListener("pointercancel", huy);
  };

  /** Lớp cần phóng tới của một khối: nhóm xã thì lấy lớp ranh. */
  const lopDich = (ids: string[]) => {
    const ds = p.lop.filter((l) => ids.includes(l.id));
    return ds.find((l) => l.tenTep?.endsWith(":ranh")) ?? ds.find((l) => l.he) ?? ds[0];
  };
  const cho = useRef<{ hen: number; ids: string[] }>({ hen: 0, ids: [] });
  useEffect(() => () => window.clearTimeout(cho.current.hen), []);
  /**
   * Nháy một lần chờ CHO_NHAY_DUP rồi mới làm: mở thuộc tính ngay thì danh sách xô lệch, lần nháy thứ hai rơi vào hàng khác.
   * Nháy đúp chậm hơn thời gian chờ vẫn phóng tới lớp đã nháy lần đầu.
   */
  const nhay = (e: React.MouseEvent, ids: string[], motLan: () => void) => {
    if ((e.target as HTMLElement).closest("input, select, button, textarea, .chi-tiet")) return;
    window.clearTimeout(cho.current.hen);
    if (e.detail >= 2) {
      const l = lopDich(cho.current.ids);
      if (e.detail === 2 && l) p.onPhongToi(l.id);
      return;
    }
    cho.current = { ids, hen: window.setTimeout(motLan, CHO_NHAY_DUP) };
  };

  const moMenu = (e: React.MouseEvent, ids: string[], ten: string) => {
    e.preventDefault();
    e.stopPropagation();
    datMenu({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 260), ids, ten });
  };
  const dauKeo = (idx: number) => (keo && keo.dich === idx ? (keo.truoc ? " keo-truoc" : " keo-sau") : "");
  const dangKeo = (ids: string[]) => (keo && ids.some((i) => keo.ids.includes(i)) ? " dang-keo" : "");
  const idx = (l: LopDuLieu) => tren.indexOf(l);

  const hangLop = (l: LopDuLieu, con: boolean) => (
    <li key={l.id} data-idx={idx(l)} data-lop={l.ten} className={`${l.id === p.lopChon ? "chon" : ""}${con ? " con" : ""}${dauKeo(idx(l))}${dangKeo([l.id])}`}
      onClick={(e) => nhay(e, [l.id], () => p.onChon(l.id === p.lopChon ? null : l.id))} onPointerDown={(e) => batDauKeo(e, [l.id])} onContextMenu={(e) => moMenu(e, [l.id], l.ten)}>
      <div className="hang" title="Nháy đúp để phóng tới; giữ chuột trái và kéo để đổi thứ tự; chuột phải để xem thao tác">
        <span className="tay-keo" aria-hidden>⋮⋮</span>
        <input type="checkbox" checked={l.hien} onChange={(e) => p.onHien([l.id], e.target.checked)} title="Hiện/ẩn" onClick={(e) => e.stopPropagation()} />
        <input type="color" value={l.kieu.mau} onChange={(e) => p.onDoiMau(l.id, e.target.value)} title="Màu lớp" onClick={(e) => e.stopPropagation()} />
        <span className="ten-lop" title={`${l.ten}${l.tenTep ? ` — ${l.tenTep}` : ""}`}>{con ? l.ten.split(" · ")[0] : l.ten}</span>
        {p.nhanHe(l)}
      </div>
      {p.dongPhu?.(l)}
      {l.id === p.lopChon && p.chiTiet(l)}
    </li>
  );

  return (
    <>
      <ul className="ds-lop" ref={ulRef}>
        {muc.map((m) => {
          if (m.kieu === "lop") return hangLop(m.l, false);
          const ids = m.ds.map((l) => l.id);
          const soHien = m.ds.filter((l) => l.hien).length;
          const dangMo = !!mo[m.khoa];
          return [
            <li key={`n-${m.khoa}-${m.ds[0]!.id}`} data-idx={idx(m.ds[0]!)} data-nhom={m.ten} data-mo={dangMo ? "1" : "0"} className={`nhom${dangMo ? "" : dauKeo(idx(m.ds[0]!))}${dangKeo(ids)}`}
              onClick={(e) => nhay(e, ids, () => datMo({ ...mo, [m.khoa]: !dangMo }))} onPointerDown={(e) => batDauKeo(e, ids)} onContextMenu={(e) => moMenu(e, ids, m.ten)}>
              <div className="hang" title="Bấm để mở/thu gọn; nháy đúp để phóng tới; giữ chuột trái và kéo để chuyển cả nhóm; chuột phải để xem thao tác">
                <span className="mui-ten" aria-hidden>{dangMo ? "▾" : "▸"}</span>
                <input type="checkbox" checked={soHien === m.ds.length} ref={(el) => el && (el.indeterminate = soHien > 0 && soHien < m.ds.length)}
                  onChange={(e) => p.onHien(ids, e.target.checked)} onClick={(e) => e.stopPropagation()} title="Hiện/ẩn cả nhóm" />
                <span className="ten-lop" title={m.ds.map((l) => l.ten).join("\n")}>{m.ten}</span>
                <small className="so-lop">{soHien}/{m.ds.length} lớp</small>
              </div>
            </li>,
            ...(dangMo ? m.ds.map((l) => hangLop(l, true)) : []),
          ];
        })}
      </ul>
      {menu && (
        <div className="menu-chuot" role="menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()} data-menu="lop">
          <div className="tieu-de" title={menu.ten}>{menu.ten}{menu.ids.length > 1 ? ` (${menu.ids.length} lớp)` : ""}</div>
          {(() => {
            const ds = p.lop.filter((l) => menu.ids.includes(l.id));
            const xong = (f: () => void) => () => (f(), datMenu(null));
            const tatCaHien = ds.every((l) => l.hien);
            return (
              <>
                <button role="menuitem" onClick={xong(() => p.onPhongToi(lopDich(menu.ids)!.id))} disabled={!ds.some((l) => l.he)}>Phóng tới</button>
                <button role="menuitem" onClick={xong(() => p.onHien(menu.ids, !tatCaHien))}>{tatCaHien ? "Ẩn" : "Hiện"}</button>
                {ds.length === 1 && <button role="menuitem" onClick={xong(() => p.onChon(ds[0]!.id))}>Thuộc tính, kiểu hiển thị…</button>}
                <hr />
                <button role="menuitem" onClick={xong(() => chuyen(menu.ids, 0, true))}>Đưa lên trên cùng</button>
                <button role="menuitem" onClick={xong(() => chuyen(menu.ids, tren.length - 1, false))}>Đưa xuống dưới cùng</button>
                <hr />
                <button role="menuitem" className="nguy-hiem" onClick={xong(() => p.onXoa(menu.ids))} data-nut="menu-xoa-lop">{ds.length > 1 ? `Xóa ${ds.length} lớp của nhóm` : "Xóa lớp"}</button>
              </>
            );
          })()}
        </div>
      )}
    </>
  );
}
