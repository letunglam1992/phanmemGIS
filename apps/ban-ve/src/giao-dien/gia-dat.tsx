/** Bảng giá đất: nạp dữ liệu và khung chọn giá (loại đất → tuyến → vị trí). */
import { useEffect, useMemo, useState } from "react";
import { MAT, ngayVn, taoBangGia, TEN_LOAI, tyLeMatTiepGiap, type BangGia, type DieuChinhGia, type LoaiGia, type LoaiPnn } from "../loi/gia-dat/bang-gia";
import { nhanGiaDat, type NhanGia } from "../loi/gia-dat/nhan-gia";
import type { ChonGia, TepGiaDat } from "../loi/gia-dat/tinh-tien";
import type { DuAn } from "../loi/kieu";

export interface DuLieu { bg: BangGia; tep: TepGiaDat }
let nho: Promise<DuLieu> | null = null;
export const taiGiaDat = () => (nho ??= fetch(new URL("./du-lieu/bang-gia-dat-son-la.json", document.baseURI)).then((r) => { if (!r.ok) throw new Error(`Không đọc được bảng giá đất (HTTP ${r.status}).`); return r.json() as Promise<TepGiaDat>; }).then((tep) => ({ bg: taoBangGia(tep.giaDat), tep })).catch((e) => ((nho = null), Promise.reject(e))));
const KHONG: NhanGia[] = [];
/** Nhãn giá trên bản đồ; bảng giá chỉ nạp khi người dùng bật nhãn. */
export function useNhanGia({ lop, tienDat }: DuAn): NhanGia[] {
  const [dl, datDl] = useState<DuLieu | null>(null), can = !!tienDat?.hien && tienDat.thua.length > 0;
  useEffect(() => { if (can && !dl) taiGiaDat().then(datDl, () => {}); }, [can, dl]);
  return useMemo(() => (can && dl ? nhanGiaDat({ lop, tienDat }, dl.bg, dl.tep) : KHONG), [can, dl, lop, tienDat]);
}
const d = (v: number) => v.toLocaleString("vi-VN");

/** `chon` nhận giá trị mới; chỉ để xem thì không truyền `onChon`. */
export function KhungChonGia({ bg, xa, ngay, loaiCho, gia, q, onQ, onLoai, onChon, ma }: { bg: BangGia; xa: number | null; ngay: string; loaiCho: ("nn" | LoaiPnn)[]; gia: ChonGia; q: string; onQ(q: string): void; onLoai(l: LoaiGia): void; onChon?(tuyen: number, viTri: number): void; ma: string }) {
  const nn = gia.loai.startsWith("nn:"), du = xa !== null || q.trim().length > 1;
  const kq = useMemo(() => (nn || !du ? null : bg.timTuyen({ loai: gia.loai as LoaiPnn, xa, q, ngay })), [bg, nn, du, gia.loai, xa, q, ngay]);
  const g = nn ? bg.giaNN(xa, gia.loai.slice(3)) : null;
  return (
    <div className="chon-gia" data-chon-gia={ma}>
      <div className="luoi-2">
        <label>Loại đất<select value={gia.loai} onChange={(e) => onLoai(e.target.value as LoaiGia)} data-truong={`${ma}-loai`}>{loaiCho.flatMap((l) => (l === "nn" ? bg.maNN.map((m) => [`nn:${m}`, bg.D.tenNN[m]!]) : [[l, TEN_LOAI[l]]])).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        {!nn && <label>Tìm tuyến đường, khu vực<input type="search" value={q} onChange={(e) => onQ(e.target.value)} placeholder="Ví dụ: Quốc lộ 6, Tô Hiệu, trung tâm xã" data-truong={`${ma}-tim`} /></label>}
      </div>
      {nn ? (g ? <p data-gia-nn={g.goc}><b>{d(g.goc)} đồng/m²</b> <span className="tt">{g.moTa}</span></p> : <p className="tt">Chọn xã, phường để có giá đất nông nghiệp.</p>)
        : !du ? <p className="tt">Chọn xã, phường hoặc gõ ít nhất 2 ký tự để tìm trên toàn tỉnh.</p>
        : kq!.ds.length ? (
          <div className="ds-tuyen">
            {kq!.ds.map((t) => (
              <div key={t.i} className={`tuyen${t.daBaiBo || t.chuaHieuLuc ? " mo" : ""}`}>
                <div><b>{t.ten}</b><small>{[xa === null && bg.D.xa[t.xa], t.nhom.replace(/^\d+\.\s*/, ""), t.stt && `STT ${t.stt}`, `Bảng ${t.bang}`, t.vb === 1 ? "Nghị quyết 28/2026" : "Nghị quyết 152/2025"].filter(Boolean).join(" · ")}</small>
                  {t.tenCu && <small>Tên cũ: {t.tenCu}</small>}
                  {t.chuaHieuLuc && <small className="canh-bao">Có hiệu lực từ {ngayVn(bg.D.vanBan[t.vb]!.hieuLucTu)}</small>}
                  {t.daBaiBo && <small className="canh-bao">Đã bãi bỏ từ {ngayVn(t.daBaiBo.tu)} ({t.daBaiBo.can})</small>}
                  {t.canhBao.map((c) => <small key={c} className="canh-bao">{c} (đúng như văn bản)</small>)}</div>
                <div className="vt">{t.vt.map((v, i) => { const chon = !gia.tay.trim() && gia.tuyen === t.i && gia.viTri === i + 1, nd = <><small>VT{i + 1}</small>{v == null ? "–" : d(v * bg.D.donVi)}</>; return onChon ? <button key={i} type="button" disabled={v == null || !!t.daBaiBo} aria-pressed={chon} onClick={() => onChon(t.i, i + 1)} title={v == null ? undefined : `Vị trí ${i + 1}: ${d(v * bg.D.donVi)} đồng/m²`} data-gia={`${t.i}-${i + 1}`}>{nd}</button> : <span key={i}>{nd}</span>; })}</div>
              </div>))}
            {kq!.tong > kq!.ds.length && <p className="tt">Đang hiện {kq!.ds.length}/{d(kq!.tong)} tuyến. Gõ thêm từ khóa để thu hẹp.</p>}
          </div>
        ) : <p className="tt">Không có tuyến phù hợp. Gõ không dấu cũng tìm được.</p>}
    </div>
  );
}

/** Mặt tiếp giáp, chênh cao, đường đất (khoản 3, 4, 5 Điều 4). */
export function KhungDieuChinh({ bg, dc, ngay, onDoi }: { bg: BangGia; dc: DieuChinhGia; ngay: string; onDoi(dc: DieuChinhGia): void }) {
  const m = tyLeMatTiepGiap(dc.mat), bo = bg.boChenhCao(ngay);
  return (
    <details className="dieu-chinh" open={!!m.soMat || dc.duongDat || dc.chenhCao || undefined} data-dieu-chinh>
      <summary>Điều chỉnh giá theo vị trí thửa{m.phanTram ? `: tăng ${m.phanTram}%` : ""}</summary>
      <p className="tt">Số mặt tiếp giáp của thửa, kể cả mặt dùng để xác định vị trí. Bỏ trống nếu thửa chỉ có 01 mặt (khoản 5 Điều 4).</p>
      <div className="hang-nut">{MAT.map(([k, ten]) => <label key={k}>Mặt {ten} <input type="number" min={0} max={9} step={1} value={dc.mat?.[k] || ""} onChange={(e) => onDoi({ ...dc, mat: { ...dc.mat, [k]: Math.max(0, Math.floor(Number(e.target.value) || 0)) } })} style={{ width: 52 }} data-mat={k} /></label>)}</div>
      {m.soMat > 1 && <p className="tt" data-mat-kq={m.phanTram}>{m.chiTiet.join("; ")}: tăng {m.phanTram}%{m.vuotTran ? ` (tổng ${m.tong}%, áp mức tối đa 20% tại điểm d)` : ""}.</p>}
      <label className="chk"><input type="checkbox" checked={!!dc.duongDat} onChange={(e) => onDoi({ ...dc, duongDat: e.target.checked })} data-truong="gd-duong-dat" /> Vị trí 2 đến 5, mặt đường là đường đất: bằng 70% (khoản 4 Điều 4)</label>
      {!bo && <label className="chk"><input type="checkbox" checked={!!dc.chenhCao} onChange={(e) => onDoi({ ...dc, chenhCao: e.target.checked })} data-truong="gd-chenh-cao" /> Chênh cao bình quân so với mặt đường từ 1,5 m: giảm 30% (khoản 3 Điều 4)</label>}
      {bo && <p className="tt">Mức giảm 30% do chênh cao (khoản 3 Điều 4) đã bị bãi bỏ từ 01/11/2026 theo Điều 2 Nghị quyết 28/2026.</p>}
    </details>
  );
}
