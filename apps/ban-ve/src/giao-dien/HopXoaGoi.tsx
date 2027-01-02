/** Hộp xóa gói bản đồ đã nạp khỏi máy: tích một hay nhiều gói, chọn có gỡ luôn các lớp của gói đang có trên bản vẽ không. */
import { useState } from "react";
import { chuDeCua, type ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { Hop } from "./Hop";

export function HopXoaGoi({ goi, tenGoi, chonSan, soLop, onXoa, onDong }: {
  goi: ChiMucGoiRung[]; tenGoi(g: ChiMucGoiRung): string;
  /** chủ đề tích sẵn */
  chonSan?: string;
  /** số lớp của gói đang có trên bản vẽ đang mở */
  soLop(g: ChiMucGoiRung): number;
  onXoa(ds: ChiMucGoiRung[], goLop: boolean): Promise<void>; onDong(): void;
}) {
  const [chon, datChon] = useState<Set<string>>(() => new Set(chonSan ? [chonSan] : [])), [goLop, datGoLop] = useState(true), [dang, datDang] = useState(false);
  const ds = goi.filter((g) => chon.has(chuDeCua(g))), tongLop = ds.reduce((s, g) => s + soLop(g), 0);
  const xoa = async () => { datDang(true); await onXoa(ds, goLop && tongLop > 0); };
  return (
    <Hop tieuDe="Xóa gói bản đồ khỏi máy" rong={620} onDong={() => dang || onDong()}
      chan={<><span className="tt nhac-chon" role="status">{dang ? <><span className="quay" aria-hidden /> Đang xóa…</> : ds.length ? `Sẽ xóa ${ds.length} gói` : "Tích gói cần xóa"}</span>
        <button onClick={onDong} disabled={dang} data-nut="thoi-xoa-goi">Thôi</button>
        <button className="nguy-hiem" onClick={() => void xoa()} disabled={dang || !ds.length} data-nut="xac-nhan-xoa-goi">Xóa {ds.length || ""} gói</button></>}>
      <div className="rung-xa bang-xa xoa-goi" data-khung="xoa-goi">
        <p>Chỉ xóa bản đã nạp trong phần mềm, không đụng tới tệp <b>.gpmbrung</b> gốc. Muốn dùng lại thì nạp lại tệp đó.</p>
        <ul>
          {goi.map((g) => {
            const cd = chuDeCua(g), n = soLop(g);
            return (
              <li key={cd} className={chon.has(cd) ? "chon" : undefined}>
                <label className="chk" title={g.nguon.tep}>
                  <input type="checkbox" checked={chon.has(cd)} disabled={dang} onChange={(e) => { const m = new Set(chon); if (e.target.checked) m.add(cd); else m.delete(cd); datChon(m); }} data-xoa-goi={cd} />
                  <span className="ten"><b>{tenGoi(g)}</b><small className="tt">Lập ngày {g.ngayTao.slice(0, 10).split("-").reverse().join("/")} · {g.xa.length} đơn vị · {g.xa.reduce((s, x) => s + x.soLo, 0).toLocaleString("vi-VN")} đối tượng{n ? ` · ${n} lớp đang có trên bản vẽ` : ""}</small></span>
                </label>
              </li>
            );
          })}
        </ul>
        {tongLop > 0 && <label className="chk"><input type="checkbox" checked={goLop} disabled={dang} onChange={(e) => datGoLop(e.target.checked)} data-truong="xoa-goi-go-lop" /> Gỡ luôn {tongLop} lớp của các gói này khỏi bản vẽ đang mở (hoàn tác được)</label>}
      </div>
    </Hop>
  );
}
