/** Bảng lệnh và dòng lệnh của chế độ biên tập trên bản đồ 2D. */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { docSo } from "../loi/bien-tap";
import type { LopDuLieu } from "../loi/kieu";
import { BieuTuong } from "./BieuTuong";
import type { BienTapApi, CongCu, ThamSo } from "./bien-tap-ban-do";

export type LenhTap = "chon-het" | "noi" | "gop" | "pha" | "xoa";
/** [mã, tên, tên tắt gõ ở dòng lệnh (theo AutoCAD), giải thích] */
type Muc<T> = [T, string, string, string];
const CHON: Muc<CongCu>[] = [["chon", "Chọn", "SE", "Bấm đối tượng, hoặc kéo khung. Shift để chọn thêm, bỏ bớt"]];
const VE: Muc<CongCu>[] = [
  ["duong", "Đường", "L", "Vẽ đường gấp khúc"], ["vung", "Vùng", "PL", "Vẽ vùng khép kín"], ["chu-nhat", "Chữ nhật", "REC", "Một cạnh rồi bề rộng"], ["tron", "Hình tròn", "C", "Tâm rồi bán kính"],
  ["cung", "Cung tròn", "A", "Cung qua ba điểm"], ["chu", "Chữ", "T", "Đặt chữ lên bản vẽ"], ["kich-thuoc", "Kích thước", "D", "Ghi chiều dài giữa hai điểm"],
];
const SUA: Muc<CongCu>[] = [
  ["di-chuyen", "Di chuyển", "M", "Dời đối tượng đã chọn"], ["sao-chep", "Sao chép", "CO", "Đặt một hoặc nhiều bản sao"], ["xoay", "Xoay", "RO", "Xoay quanh một tâm"], ["ti-le", "Thu phóng", "SC", "Đổi kích thước theo tỷ lệ"], ["doi-xung", "Đối xứng", "MI", "Lật qua một trục"],
  ["keo-gian", "Kéo giãn", "S", "Kéo các đỉnh nằm trong khung, ranh chung của các thửa đi theo"], ["day", "Sao chép dãy", "AR", "Chép thành nhiều cột, nhiều hàng cách đều"], ["chep-tt", "Chép thuộc tính", "MA", "Lấy thuộc tính từ một đối tượng mẫu cho các đối tượng đã chọn"],
  ["song-song", "Song song", "O", "Tạo đường, ranh cách đều"], ["cat", "Cắt", "TR", "Cắt bỏ phần đường, phần thửa nằm giữa các đường cắt ngang"], ["keo-dai", "Kéo dài", "EX", "Kéo đầu mút của đường, cạnh của thửa tới đường gần nhất"], ["be", "Bẻ đường", "BR", "Chia đường tại một điểm"], ["bo-goc", "Bo góc", "F", "Bo tròn hoặc vát góc"],
];
const TAP: Muc<LenhTap>[] = [["chon-het", "Chọn hết lớp", "ALL", "Chọn mọi đối tượng của lớp đang sửa (Ctrl+A)"], ["noi", "Nối đường", "J", "Nối các đường đã chọn, khép kín thì thành vùng"], ["gop", "Gộp vùng", "UNI", "Gộp các vùng đã chọn thành một, giữ thuộc tính của vùng chọn đầu tiên"], ["pha", "Phá hình", "X", "Vùng thành đường ranh, đường thành từng đoạn"], ["xoa", "Xóa", "E", "Xóa đối tượng đã chọn (Delete)"]];
const GIU_RANH = new Set<CongCu>(["di-chuyen", "xoay", "ti-le"]);
const COT_BA = new Set<CongCu>(["xoay", "ti-le", "doi-xung"]);

/** Ô số nhận dấu phẩy; chỉ báo giá trị khi hiểu được. `am`: cho nhập số âm; `nguyen`: số đếm từ 1. */
function OSo(p: { nhan: string; v: number; ma: string; f: (v: number) => void; am?: boolean; nguyen?: boolean }) {
  const [s, dat] = useState(String(p.v).replace(".", ","));
  const hop = (x: number | null): x is number => x !== null && (p.nguyen ? Number.isInteger(x) && x >= 1 : !!p.am || x >= 0);
  return <label className="bt-o">{p.nhan} <input value={s} inputMode="decimal" aria-invalid={!hop(docSo(s))} data-truong={p.ma} onChange={(e) => { dat(e.target.value); const x = docSo(e.target.value); if (hop(x)) p.f(x); }} />{p.nguyen ? "" : " m"}</label>;
}

export function ThanhBienTap(p: {
  api: () => BienTapApi | null;
  congCu: CongCu; onCongCu: (c: CongCu) => void;
  thamSo: ThamSo; onThamSo: (t: ThamSo) => void;
  lop: LopDuLieu | null; dsLop: LopDuLieu[]; onLop: (id: string | null) => void;
  soChon: number; cungHe: LopDuLieu[]; onChuyenLop: (id: string) => void;
  nhac: string; loi: string | null; onLoi: (s: string | null) => void;
  khoa: boolean; onKhoa: () => void; batDiem: boolean; onBatDiem: () => void;
  onLenh: (l: LenhTap) => void; onHoanTac: () => void; onThoat: () => void;
}) {
  const [go, datGo] = useState("");
  const o = useRef<HTMLInputElement>(null), pr = useRef(p);
  pr.current = p;
  const chonLenh = (c: CongCu) => { p.onLoi(null); p.onCongCu(c); };
  const chay = () => {
    const s = go.trim();
    p.onLoi(null);
    if (!s) return p.api()?.xong();
    datGo("");
    if (/^[a-z]+$/i.test(s)) {
      const u = s.toUpperCase(), c = [...CHON, ...VE, ...SUA].find((x) => x[2] === u), l = TAP.find((x) => x[2] === u);
      return c ? chonLenh(c[0]) : l ? p.onLenh(l[0]) : u === "U" ? p.onHoanTac() : p.onLoi(`Không có lệnh "${s}". Rê chuột lên nút để xem tên tắt.`);
    }
    const loi = p.api()?.nhap(s);
    if (loi) p.onLoi(loi); // không có lỗi thì giữ nguyên cảnh báo mà lệnh vừa phát ra
  };
  /** Esc: bỏ thao tác dở → về lệnh Chọn → thoát biên tập. */
  const lui = () => { p.onLoi(null); if (go) return datGo(""); if (p.api()?.huy()) return; if (p.congCu !== "chon") p.onCongCu("chon"); else p.onThoat(); };
  const goi = useRef({ lui, chay });
  goi.current = { lui, chay };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement, q = pr.current;
      if ([...document.querySelectorAll('[aria-modal="true"]')].some((x) => x.getClientRects().length)) return;
      if (e.key === "F3") return e.preventDefault(), q.onBatDiem();
      if (e.key === "F8") return e.preventDefault(), q.onKhoa();
      if (t.closest("input,textarea,select,[contenteditable],[role=menu]")) return;
      if (e.key === "Escape") return goi.current.lui();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") return e.preventDefault(), q.onLenh("chon-het");
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Delete") return q.onLenh("xoa");
      if (e.key === "Enter") return void (t.closest("button,a") || (e.preventDefault(), goi.current.chay()));
      if (/^[\w@.,+-]$/.test(e.key)) o.current?.focus(); // ký tự vừa gõ rơi vào dòng lệnh
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  // bấm chuột xong thì trả bàn phím về bản đồ để gõ lệnh, Enter
  const bam = (f: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => { if (e.detail) e.currentTarget.blur(); f(); };
  const nut = ([ma, ten, tat, gt]: Muc<string>, f: () => void, chon = false, khoa = false) => (
    <button key={ma} className={`nut-vuong${chon ? " chon" : ""}`} title={`${ten} (${tat}): ${gt}`} aria-label={ten} aria-pressed={chon} disabled={khoa} onClick={bam(f)} data-bt={ma}><BieuTuong ten={`bt-${ma}`} co={18} /></button>
  );
  const ts = p.thamSo, dat = (t: Partial<ThamSo>) => p.onThamSo({ ...ts, ...t });
  const c = p.congCu, ten = [...CHON, ...VE, ...SUA].find((x) => x[0] === c)![1];
  return (
    <>
      {createPortal(<div className="bt-bang" role="toolbar" aria-label="Lệnh biên tập" data-khung="bien-tap">
        <div className="bt-nhom">{CHON.map((m) => nut(m, () => chonLenh(m[0]), c === m[0]))}{nut(TAP[0]!, () => p.onLenh("chon-het"), false, !p.lop)}</div>
        <div className="bt-nhom">{VE.map((m) => nut(m, () => chonLenh(m[0]), c === m[0]))}</div>
        <div className="bt-nhom">{SUA.map((m) => nut(m, () => chonLenh(m[0]), c === m[0]))}</div>
        <div className="bt-nhom">{TAP.slice(1).map((m) => nut(m, () => p.onLenh(m[0]), false, !p.soChon))}</div>
      </div>, document.querySelector(".khung-ban-do")!)}
      <div className="bt-lenh" data-khung="dong-lenh">
        <div className="bt-dong">
          <label className="bt-o">Lớp đang sửa <select value={p.lop?.id ?? ""} onChange={(e) => p.onLop(e.target.value || null)} data-truong="bt-lop"><option value="">Lớp mới</option>{p.dsLop.map((l) => <option key={l.id} value={l.id}>{l.ten}</option>)}</select></label>
          {c === "song-song" && <OSo nhan="Cách" ma="bt-cach" v={ts.cach} f={(cach) => dat({ cach })} />}
          {c === "bo-goc" && <><label className="bt-o"><select value={ts.vat ? "vat" : "tron"} onChange={(e) => dat({ vat: e.target.value === "vat" })} aria-label="Kiểu góc" data-truong="bt-vat"><option value="tron">Bo tròn, bán kính</option><option value="vat">Vát, cách đỉnh</option></select></label><OSo nhan="" ma="bt-r" v={ts.r} f={(r) => dat({ r })} /></>}
          {c === "chu" && <label className="bt-o">Nội dung <input className="rong" value={ts.noiDung} onChange={(e) => dat({ noiDung: e.target.value })} data-truong="bt-noi-dung" /></label>}
          {(c === "chu" || c === "kich-thuoc") && <OSo nhan="Cỡ chữ" ma="bt-cao" v={ts.cao} f={(cao) => dat({ cao })} />}
          {COT_BA.has(c) && <label className="chk"><input type="checkbox" checked={ts.giuGoc} onChange={(e) => dat({ giuGoc: e.target.checked })} data-truong="bt-giu-goc" /> Giữ bản gốc</label>}
          {GIU_RANH.has(c) && !(c !== "di-chuyen" && ts.giuGoc) && <label className="chk" title="Đỉnh của thửa bên nằm trên ranh thửa được chọn đi theo, không bị hở hoặc chồng ranh"><input type="checkbox" checked={ts.giuRanh} onChange={(e) => dat({ giuRanh: e.target.checked })} data-truong="bt-giu-ranh" /> Giữ ranh chung</label>}
          {c === "day" && <><OSo nhan="Số cột" ma="bt-cot" nguyen v={ts.cot} f={(cot) => dat({ cot })} /><OSo nhan="Số hàng" ma="bt-hang" nguyen v={ts.hang} f={(hang) => dat({ hang })} />{ts.hang > 1 && <span title="Hàng xếp về bên trái hướng của cột; nhập số âm để xếp về bên phải"><OSo nhan="Cách hàng" ma="bt-cach-hang" am v={ts.cachHang} f={(cachHang) => dat({ cachHang })} /></span>}</>}
          {c === "chon" && p.soChon > 1 && <><OSo nhan="Khoảng hở khi nối" ma="bt-ho" v={ts.ho} f={(ho) => dat({ ho })} /><label className="chk"><input type="checkbox" checked={ts.kinVung} onChange={(e) => dat({ kinVung: e.target.checked })} data-truong="bt-kin-vung" /> Khép kín thành vùng</label></>}
          {c === "chon" && p.soChon > 0 && p.cungHe.length > 0 && <label className="bt-o"><select value="" onChange={(e) => p.onChuyenLop(e.target.value)} aria-label="Chuyển sang lớp" data-truong="bt-chuyen-lop"><option value="">Chuyển sang lớp…</option>{p.cungHe.map((l) => <option key={l.id} value={l.id}>{l.ten}</option>)}</select></label>}
          <span className="bt-phai">
            <button className={`nho${p.khoa ? " chon" : ""}`} aria-pressed={p.khoa} onClick={bam(p.onKhoa)} title="Khóa hướng theo Bắc, Đông hoặc vuông góc với cạnh vừa vẽ (F8)" data-nut="bt-khoa">Khóa hướng</button>
            <button className={`nho${p.batDiem ? " chon" : ""}`} aria-pressed={p.batDiem} onClick={bam(p.onBatDiem)} title="Bắt đỉnh, trung điểm, giao điểm, vuông góc, trên cạnh (F3)" data-nut="bt-bat">Bắt điểm</button>
            <button className="nho" onClick={p.onThoat} data-nut="bt-thoat">Xong</button>
          </span>
        </div>
        <div className="bt-dong">
          <b>{ten}</b>
          <span className={`bt-nhac${p.loi ? " loi" : ""}`} role="status" data-bt-nhac>{p.loi || p.nhac}</span>
          <input ref={o} className="bt-go" value={go} onChange={(e) => datGo(e.target.value)} placeholder="X Y · @ΔX ΔY · dài<phương vị" title="X là Bắc, Y là Đông. Ví dụ: 2356111,14 499481,14 · @5 -2,5 · 25,5<90 · 25,5<45-30-00. Hoặc gõ tên tắt của lệnh." aria-label="Dòng lệnh" data-truong="bt-go" autoComplete="off" spellCheck={false}
            onKeyDown={(e) => {
              if (e.key === "Enter") chay(), !go.trim() && e.currentTarget.blur();
              else if (e.key === "Escape") e.stopPropagation(), lui(), e.currentTarget.blur();
              else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !go) e.preventDefault(), p.onHoanTac();
            }} />
        </div>
      </div>
    </>
  );
}
