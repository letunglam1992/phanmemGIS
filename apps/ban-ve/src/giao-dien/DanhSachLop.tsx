/**
 * Danh sách lớp dữ liệu (bảng bên trái):
 * - lớp trên cùng hiện ở đầu danh sách;
 * - các lớp liền nhau của cùng một xã (bật từ "Bản đồ theo xã", tenTep `rung-xa:<mã>:…`) gộp thành một nhóm thu gọn được;
 * - kéo thả bằng chuột trái (giữ và kéo hàng lớp hoặc hàng nhóm) để đổi thứ tự — dùng sự kiện con trỏ, không dùng
 *   kéo thả HTML5 (WebView2 của bản cài dành kéo thả cho mở tệp);
 * - nháy đúp vào lớp hoặc nhóm: phóng bản đồ tới đó; nháy một lần: mở thuộc tính (nhóm: mở, thu gọn);
 * - nhóm tự đặt tên (LopDuLieu.nhom): tạo, sửa, bỏ bằng menu chuột phải hoặc nút Tạo nhóm; kéo lớp vào, ra khỏi nhóm;
 * - ô tìm lọc theo tên; "Chỉ hiện lớp này" ẩn tạm các lớp khác, bấm "Hiện lại như trước" để trả về;
 * - chuột phải vào lớp hoặc nhóm: menu Phóng tới, Hiện/Ẩn, Đưa lên trên cùng / xuống dưới cùng, Xóa.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { LopDuLieu } from "../loi/kieu";
import { boNhom, cacNhom, chiaMuc, chuyenLop, datNhom, khoaNhom, timLop, type Muc } from "../loi/nhom-lop";
import { Hop } from "./Hop";

interface Props {
  lop: LopDuLieu[];
  lopChon: string | null;
  onChon(id: string | null): void;
  onHien(ids: string[], hien: boolean): void;
  onDoiMau(id: string, mau: string): void;
  /** thứ tự mới (dưới → trên, như duAn.lop) */
  onDoiThuTu(lop: LopDuLieu[], moTa: string): void;
  /** chỉ hiện các lớp này */
  onChiHien(ids: string[], ten: string): void;
  /** có khi đang chỉ hiện một phần: trả các lớp về như trước */
  onHienLai: (() => void) | null;
  onXoa(ids: string[]): void;
  onPhongToi(id: string): void;
  nhanHe(l: LopDuLieu): ReactNode;
  chiTiet(l: LopDuLieu): ReactNode;
  /** dòng phụ dưới tên lớp (vị trí xã) */
  dongPhu?(l: LopDuLieu): ReactNode;
}

const CHO_NHAY_DUP = 280;
const KHOA_MO = "bvtd-nhom-lop-mo";
export function DanhSachLop(p: Props) {
  const [mo, datMo] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(KHOA_MO) ?? "{}");
    } catch {
      return {};
    }
  });
  useEffect(() => localStorage.setItem(KHOA_MO, JSON.stringify(mo)), [mo]);
  const [menu, datMenu] = useState<{ x: number; y: number; ids: string[]; ten: string; /** mở từ đầu một nhóm tự đặt tên */ nhom?: string } | null>(null);
  const [keo, datKeo] = useState<{ ids: string[]; dich: number; truoc: boolean; con: boolean } | null>(null);
  const ulRef = useRef<HTMLUListElement>(null);

  // trên → dưới
  const tren = useMemo(() => [...p.lop].reverse(), [p.lop]);
  const [tim, datTim] = useState("");
  const loc = useMemo(() => timLop(tren, tim), [tren, tim]);
  const dangTim = tim.trim() !== "";
  const muc = useMemo((): Muc[] => (dangTim ? loc.map((l) => ({ kieu: "lop", l })) : chiaMuc(tren)), [tren, loc, dangTim]);
  const nhomCo = useMemo(() => cacNhom(p.lop), [p.lop]);
  const [suaNhom, datSuaNhom] = useState<{ cu: string | null; ids: string[] } | null>(null);
  const luuNhom = (cu: string | null, ten: string, ids: string[]) => {
    p.onDoiThuTu(datNhom(p.lop, cu, ten, ids), cu === null ? `Đưa ${ids.length} lớp vào nhóm "${ten}"` : `Sửa nhóm "${ten}"`);
    datMo((m) => ({ ...m, [khoaNhom(ten)]: cu === null ? true : !!m[khoaNhom(cu)] }));
    datSuaNhom(null);
  };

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

  /** Chuyển khối `ids` tới trước/sau hàng `dich`. `con`: hàng đích là lớp nằm trong nhóm đang mở. */
  const chuyen = (ids: string[], dich: number, truoc: boolean, con = false) => {
    const d = tren[dich];
    if (!d) return;
    // thả "sau" đầu của một nhóm theo xã đang thu gọn = sau cả nhóm
    const m = muc.find((x) => x.kieu === "nhom" && x.ds[0] === d), thu = !truoc && !con && m?.kieu === "nhom" && !mo[m.khoa] ? m.ds.at(-1)! : d;
    const moi = chuyenLop(p.lop, ids, thu.id, truoc, con);
    if (moi.every((l, i) => l === p.lop[i])) return;
    p.onDoiThuTu(moi, ids.length > 1 ? `Đổi thứ tự ${ids.length} lớp` : `Đổi thứ tự lớp "${p.lop.find((l) => l.id === ids[0])!.ten}"`);
  };

  /** Bắt đầu kéo khi giữ chuột trái và di quá 4 px. */
  const batDauKeo = (e: React.PointerEvent, ids: string[]) => {
    if (e.button !== 0 || dangTim) return;
    const t = e.target as HTMLElement;
    if (t.closest("input, select, button, textarea, .chi-tiet")) return;
    const x0 = e.clientX, y0 = e.clientY;
    let dang = false;
    let kq: { dich: number; truoc: boolean; con: boolean } | null = null;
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
      kq = { dich: Number(tot.dataset.idx), truoc: tot.dataset.mo === "1" || ev.clientY < r.top + r.height / 2, con: tot.classList.contains("con") };
      datKeo({ ids, ...kq });
    };
    const tha = () => {
      window.removeEventListener("pointermove", di);
      window.removeEventListener("pointerup", tha);
      window.removeEventListener("pointercancel", huy);
      document.body.classList.remove("dang-keo-lop");
      datKeo(null);
      if (dang && kq) chuyen(ids, kq.dich, kq.truoc, kq.con);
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

  const moMenu = (e: React.MouseEvent, ids: string[], ten: string, nhom?: string) => {
    e.preventDefault();
    e.stopPropagation();
    datMenu({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.max(8, Math.min(e.clientY, window.innerHeight - 330)), ids, ten, ...(nhom ? { nhom } : {}) });
  };
  const dauKeo = (idx: number, con: boolean) => (keo && keo.dich === idx && keo.con === con ? (keo.truoc ? " keo-truoc" : " keo-sau") : "");
  const dangKeo = (ids: string[]) => (keo && ids.some((i) => keo.ids.includes(i)) ? " dang-keo" : "");
  const idx = (l: LopDuLieu) => tren.indexOf(l);

  const hangLop = (l: LopDuLieu, con: boolean) => (
    <li key={l.id} data-idx={idx(l)} data-lop={l.ten} className={`${l.id === p.lopChon ? "chon" : ""}${con ? " con" : ""}${dauKeo(idx(l), con)}${dangKeo([l.id])}`}
      onClick={(e) => nhay(e, [l.id], () => p.onChon(l.id === p.lopChon ? null : l.id))} onPointerDown={(e) => batDauKeo(e, [l.id])} onContextMenu={(e) => moMenu(e, [l.id], l.ten)}>
      <div className="hang" title="Nháy đúp để phóng tới; giữ chuột trái và kéo để đổi thứ tự; chuột phải để xem thao tác">
        <span className="tay-keo" aria-hidden>⋮⋮</span>
        <input type="checkbox" checked={l.hien} onChange={(e) => p.onHien([l.id], e.target.checked)} title="Hiện/ẩn" onClick={(e) => e.stopPropagation()} />
        <input type="color" value={l.kieu.mau} onChange={(e) => p.onDoiMau(l.id, e.target.value)} title="Màu lớp" onClick={(e) => e.stopPropagation()} />
        <span className="ten-lop" title={`${l.ten}${l.tenTep ? ` — ${l.tenTep}` : ""}`}>{con && !l.nhom ? l.ten.split(" · ")[0] : l.ten}</span>
        {p.nhanHe(l)}
      </div>
      {dangTim && l.nhom && <small className="tt trong-nhom">Nhóm {l.nhom}</small>}
      {p.dongPhu?.(l)}
      {l.id === p.lopChon && p.chiTiet(l)}
    </li>
  );

  return (
    <>
      {tren.length > 1 && (
        <div className="lop-dau">
          {tren.length > 4 && <input type="search" value={tim} onChange={(e) => datTim(e.target.value)} placeholder="Tìm lớp theo tên" aria-label="Tìm lớp" data-truong="tim-lop" />}
          <div className="lop-nut">
            <button className="nho" onClick={() => p.onHien(loc.map((l) => l.id), true)} disabled={!loc.length || loc.every((l) => l.hien)} title={dangTim ? "Hiện các lớp tìm thấy" : "Hiện mọi lớp"} data-nut="hien-het">Hiện hết</button>
            <button className="nho" onClick={() => p.onHien(loc.map((l) => l.id), false)} disabled={!loc.some((l) => l.hien)} title={dangTim ? "Ẩn các lớp tìm thấy" : "Ẩn mọi lớp"} data-nut="an-het">Ẩn hết</button>
            <button className="nho" onClick={() => datSuaNhom({ cu: null, ids: dangTim ? loc.map((l) => l.id) : [] })} title="Gom nhiều lớp vào một nhóm có tên" data-nut="tao-nhom">Tạo nhóm…</button>
            {dangTim && <small className="tt" data-so-tim>{loc.length}/{tren.length} lớp</small>}
          </div>
          {p.onHienLai && <button className="nho hien-lai" onClick={p.onHienLai} data-nut="hien-lai">Hiện lại như trước</button>}
        </div>
      )}
      {dangTim && !loc.length && <p className="tt">Không có lớp nào có tên chứa "{tim.trim()}".</p>}
      <ul className="ds-lop" ref={ulRef}>
        {muc.map((m) => {
          if (m.kieu === "lop") return hangLop(m.l, false);
          const ids = m.ds.map((l) => l.id);
          const soHien = m.ds.filter((l) => l.hien).length;
          const dangMo = !!mo[m.khoa];
          return [
            <li key={`n-${m.khoa}-${m.ds[0]!.id}`} data-idx={idx(m.ds[0]!)} data-nhom={m.ten} data-mo={dangMo ? "1" : "0"} className={`nhom${m.rieng ? " rieng" : ""}${dangMo ? "" : dauKeo(idx(m.ds[0]!), false)}${dangKeo(ids)}`}
              onClick={(e) => nhay(e, ids, () => datMo({ ...mo, [m.khoa]: !dangMo }))} onPointerDown={(e) => batDauKeo(e, ids)} onContextMenu={(e) => moMenu(e, ids, m.ten, m.rieng ? m.ten : undefined)}>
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
            const tatCaHien = ds.every((l) => l.hien), nhomMenu = menu.nhom;
            return (
              <>
                <button role="menuitem" onClick={xong(() => p.onPhongToi(lopDich(menu.ids)!.id))} disabled={!ds.some((l) => l.he)}>Phóng tới</button>
                <button role="menuitem" onClick={xong(() => p.onHien(menu.ids, !tatCaHien))}>{tatCaHien ? "Ẩn" : "Hiện"}</button>
                <button role="menuitem" onClick={xong(() => p.onChiHien(menu.ids, menu.ten))} disabled={ds.length === p.lop.length} data-nut="menu-chi-hien">{ds.length > 1 ? "Chỉ hiện nhóm này" : "Chỉ hiện lớp này"}</button>
                {ds.length === 1 && <button role="menuitem" onClick={xong(() => p.onChon(ds[0]!.id))}>Thuộc tính, kiểu hiển thị…</button>}
                <hr />
                <button role="menuitem" onClick={xong(() => chuyen(menu.ids, 0, true))}>Đưa lên trên cùng</button>
                <button role="menuitem" onClick={xong(() => chuyen(menu.ids, tren.length - 1, false))}>Đưa xuống dưới cùng</button>
                <hr />
                {nhomMenu ? (
                  <>
                    <button role="menuitem" onClick={xong(() => datSuaNhom({ cu: nhomMenu, ids: menu.ids }))} data-nut="menu-sua-nhom">Đổi tên, chọn lại lớp của nhóm…</button>
                    <button role="menuitem" onClick={xong(() => p.onDoiThuTu(boNhom(p.lop, menu.ids), `Bỏ nhóm "${nhomMenu}"`))} data-nut="menu-bo-nhom">Bỏ nhóm (giữ các lớp)</button>
                  </>
                ) : (
                  <>
                    {nhomCo.filter((n) => ds[0]?.nhom !== n).slice(0, 6).map((n) => <button key={n} role="menuitem" onClick={xong(() => luuNhom(null, n, menu.ids))} data-vao-nhom={n}>Đưa vào nhóm "{n}"</button>)}
                    <button role="menuitem" onClick={xong(() => datSuaNhom({ cu: null, ids: menu.ids }))} data-nut="menu-tao-nhom">Tạo nhóm mới…</button>
                    {ds.some((l) => l.nhom) && <button role="menuitem" onClick={xong(() => p.onDoiThuTu(boNhom(p.lop, menu.ids), `Đưa lớp "${menu.ten}" ra khỏi nhóm`))} data-nut="menu-ra-nhom">Đưa ra khỏi nhóm</button>}
                  </>
                )}
                <hr />
                <button role="menuitem" className="nguy-hiem" onClick={xong(() => p.onXoa(menu.ids))} data-nut="menu-xoa-lop">{ds.length > 1 ? `Xóa ${ds.length} lớp của nhóm` : "Xóa lớp"}</button>
              </>
            );
          })()}
        </div>
      )}
      {suaNhom && <HopNhom lop={tren} {...suaNhom} nhomCo={nhomCo} onLuu={luuNhom} onDong={() => datSuaNhom(null)} />}
    </>
  );
}

function HopNhom({ lop, cu, ids, nhomCo, onLuu, onDong }: { lop: LopDuLieu[]; cu: string | null; ids: string[]; nhomCo: string[]; onLuu(cu: string | null, ten: string, ids: string[]): void; onDong(): void }) {
  const [ten, datTen] = useState(cu ?? "");
  const [chon, datChon] = useState(() => new Set(ids));
  const t = ten.trim(), ly = !t ? "Nhập tên nhóm." : t !== cu && nhomCo.includes(t) ? "Đã có nhóm tên này." : !chon.size ? "Chọn ít nhất một lớp." : "";
  const luu = () => ly || onLuu(cu, t, lop.filter((l) => chon.has(l.id)).map((l) => l.id));
  return (
    <Hop tieuDe={cu === null ? "Tạo nhóm lớp" : `Sửa nhóm "${cu}"`} rong={480} onDong={onDong}
      chan={<>{ly && <span className="tt">{ly}</span>}<button onClick={onDong}>Hủy</button><button className="chinh" disabled={!!ly} onClick={luu} data-nut="luu-nhom">{cu === null ? "Tạo nhóm" : "Lưu nhóm"}</button></>}>
      <label>Tên nhóm<input value={ten} onChange={(e) => datTen(e.target.value)} onKeyDown={(e) => e.key === "Enter" && luu()} placeholder="Ví dụ: Bản vẽ chủ đầu tư gửi" maxLength={80} data-truong="ten-nhom" /></label>
      <fieldset>
        <legend>Lớp trong nhóm ({chon.size})</legend>
        <div className="ds-chon">{lop.map((l) => <label key={l.id} className="chk"><input type="checkbox" checked={chon.has(l.id)} onChange={(e) => datChon((c) => { const n = new Set(c); e.target.checked ? n.add(l.id) : n.delete(l.id); return n; })} data-lop-nhom={l.ten} /> {l.ten}{l.nhom && l.nhom !== cu && <small className="tt"> đang ở nhóm {l.nhom}</small>}</label>)}</div>
      </fieldset>
    </Hop>
  );
}
