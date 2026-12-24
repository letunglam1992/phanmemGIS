/** Nửa phải khi xem hai tab cạnh nhau: bản đồ của một tab khác, chỉ để xem. Sửa dữ liệu thì chuyển sang tab đó. */
import { useEffect, useRef, useState } from "react";
import type View from "ol/View";
import { BanDo2D, type ApiBanDo, type DoiTuongChon } from "./BanDo2D";
import type { NenBanDo } from "./BanDo2D";
import type { TabDuAn } from "./kho-du-an";
import { chuDienTich } from "../loi/cai-dat";
import { doDoiTuong, heDo } from "../loi/bang-thuoc-tinh";
import { tenCot } from "../loi/ten-cot";
import { BieuTuong } from "./BieuTuong";

interface Props {
  tab: TabDuAn;
  dsTab: TabDuAn[];
  onTab(id: string): void;
  /** Bản đồ của tab đang mở. */
  chinh(): ApiBanDo | null;
  cungDi: boolean;
  onCungDi(b: boolean): void;
  nen: NenBanDo;
  anhLichSu: { url: string; ngay: string } | null;
  dangKy(api: ApiBanDo | null): void;
  onDoi(): void;
  onDong(): void;
  onLoi(s: string): void;
}
const KHONG: never[] = [];

export function BanDoPhu(p: Props) {
  const ban = useRef<ApiBanDo | null>(null);
  const [chon, datChon] = useState<DoiTuongChon | null>(null);
  const [khung, datKhung] = useState<View | null>(null);
  // Cùng di chuyển: hai bản đồ dùng chung một khung nhìn, không phải chép qua lại nên không lệch, không trễ.
  useEffect(() => datKhung(p.cungDi ? (p.chinh()?.khungXem() ?? null) : null), [p.cungDi]);
  useEffect(() => datChon(null), [p.tab.id]);
  useEffect(() => (p.dangKy(ban.current), () => (p.dangKy(null), p.chinh()?.datDauTro(null))), []);
  const da = p.tab.duAn, lop = da.lop.find((l) => l.id === chon?.lopId), dt = lop?.doiTuong.find((d) => d.id === chon?.dtId);
  const chuaHe = da.lop.filter((l) => !l.he && (l.doiTuong.length || l.anh)).length, do_ = dt && lop?.he ? doDoiTuong(dt, lop.he, heDo(lop.he, da.heLamViec)) : null;
  return (
    <section className="ban-do-phu" aria-label="Bản đồ của tab thứ hai" data-ban-do-phu={p.tab.id}>
      <header>
        <select value={p.tab.id} onChange={(e) => p.onTab(e.target.value)} aria-label="Tab ở nửa phải" data-truong="tab-phai">{p.dsTab.map((t) => <option key={t.id} value={t.id}>{t.duAn.ten || "(chưa đặt tên)"}</option>)}</select>
        <label className="chk" title="Kéo, phóng ở một bên thì bên kia đi theo"><input type="checkbox" checked={p.cungDi} onChange={(e) => p.onCungDi(e.target.checked)} data-truong="cung-di" /> Cùng di chuyển</label>
        <button className="nut-vuong" onClick={() => ban.current?.phongToi()} title="Phóng tới dữ liệu của tab này" aria-label="Phóng tới dữ liệu của tab này" data-nut="phu-phong"><BieuTuong ten="phongToan" co={16} /></button>
        <button className="nho" onClick={p.onDoi} title="Đưa tab này sang nửa trái để sửa, tab đang mở sang nửa phải" data-nut="doi-ben">Đổi bên</button>
        <button className="nut-vuong" onClick={p.onDong} title="Thôi xem hai tab" aria-label="Thôi xem hai tab" data-nut="dong-phu"><BieuTuong ten="tat" co={14} /></button>
      </header>
      <div className="khung-phu">
        <BanDo2D ref={ban} duAn={da} nen={p.nen} anhLichSu={p.anhLichSu} cheDo="chon" khungChung={khung} chon={chon} onChon={datChon} ketQua={KHONG} heKetQua={null} ketQuaChon={null} phamVi={null} diemKhongChe={KHONG}
          onChonKetQua={() => {}} onConTro={(c) => p.chinh()?.datDauTro(c)} onTyLe={() => {}} onDo={() => {}} onVeXong={() => {}} onLoiVe={p.onLoi} />
        {!da.lop.length && <div className="nhac-phu">Tab này chưa có dữ liệu.</div>}
        {chuaHe > 0 && <div className="nhac-phu">{chuaHe} lớp chưa khai báo hệ tọa độ nên chưa hiện.</div>}
        {dt && lop && (
          <div className="the-lo" data-the-phu>
            <header><b>{dt.nhan || lop.ten}</b><span className="gian" /><button className="nut-vuong" onClick={() => datChon(null)} aria-label="Đóng"><BieuTuong ten="tat" co={14} /></button></header>
            <div className="than"><details open><summary>{lop.ten}{do_?.dienTich ? ` · ${chuDienTich(do_.dienTich)}` : ""}</summary>
              <table><tbody>{Object.entries(dt.thuocTinh).filter(([, v]) => v !== "").slice(0, 30).map(([k, v]) => <tr key={k}><th>{tenCot(k)}</th><td>{String(v)}</td></tr>)}</tbody></table>
            </details></div>
          </div>
        )}
      </div>
    </section>
  );
}
