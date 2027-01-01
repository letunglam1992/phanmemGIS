/** Đặt thư mục để phần mềm tự nạp gói bản đồ mới (thư mục Google Drive trên máy). */
import { useState } from "react";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { laBanCai } from "../tai-xuong";
import { Hop } from "./Hop";
import { canXem, chuTacDong } from "./tac-dong";
import { chonThuMucGoi, docThuMucGoi, luuThuMucGoi, TEN_TRANG_THAI, tuNapGoi, type GoiThay } from "./tu-nap-goi";

export function HopThuMucGoi({ bao, onDong }: { bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void }) {
  const [t, datT] = useState(docThuMucGoi);
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [ds, datDs] = useState<GoiThay[] | null>(null);
  const duong = t.duongDan.trim().replace(/^"|"$/g, "");
  const luu = (x: Partial<typeof t>) => {
    const m = { ...t, ...x };
    datT(m);
    luuThuMucGoi({ ...docThuMucGoi(), duongDan: m.duongDan.trim().replace(/^"|"$/g, ""), tu: m.tu });
  };
  const chay = async (d: string) => {
    datLoi(null);
    datDs(null);
    datDang("Đang xem thư mục…");
    try {
      const r = await tuNapGoi(d, datDang);
      if (!r) return datLoi("Phần mềm đang nạp gói từ thư mục này, đợi xong rồi kiểm tra lại.");
      datDs(r.ds);
      if (r.daNap.length) bao(r.tacDong.some(canXem) ? "canh-bao" : "thong-tin", [`Đã nạp gói bản đồ mới: ${r.daNap.join(", ")}.`, ...r.tacDong.map(chuTacDong)].join(" "));
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const chon = async () => {
    const d = await chonThuMucGoi().catch((e) => (datLoi(thongDiepLoi(e)), null));
    if (d) luu({ duongDan: d }), void chay(d);
  };
  return (
    <Hop tieuDe="Tự nạp gói bản đồ từ thư mục" rong={720} onDong={onDong}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={onDong}>Đóng</button><button className="chinh" onClick={() => (luu({}), void chay(duong))} disabled={!!dang || !duong || !laBanCai()} data-nut="tm-kiem-tra">Kiểm tra và nạp ngay</button></>}>
      {!laBanCai() && <p className="canh-bao">Chỉ bản cài trên Windows đọc được thư mục trên máy.</p>}
      <p>Đặt các tệp gói bản đồ (.gpmbrung) vào một thư mục, ví dụ thư mục Google Drive trên máy. Có gói mới hơn thì phần mềm tự nạp, không phải chọn tệp.</p>
      <label>Thư mục chứa gói bản đồ<input value={t.duongDan} onChange={(e) => luu({ duongDan: e.target.value })} placeholder="J:\My Drive\…" spellCheck={false} data-truong="tm-duong-dan" /></label>
      <div className="hang-nut">
        <button onClick={() => void chon()} disabled={!!dang || !laBanCai()} data-nut="tm-chon">Chọn thư mục…</button>
        <label className="chk"><input type="checkbox" checked={t.tu} onChange={(e) => luu({ tu: e.target.checked })} data-truong="tm-tu" /> Tự kiểm tra mỗi khi mở phần mềm</label>
      </div>
      {ds && (ds.length ? (
        <table className="bang bang-ht bang-phieu" data-ds-goi={ds.length}>
          <thead><tr><th>Gói bản đồ</th><th>Tệp</th><th>Ngày lập</th><th>Trạng thái</th></tr></thead>
          <tbody>{ds.map((g) => <tr key={g.tep} className={g.tt === "loi" ? "loi" : undefined} data-tt={g.tt}><td>{g.ten}</td><td>{g.tep}</td><td>{g.ngayTao.slice(0, 10).split("-").reverse().join("/")}</td><td title={g.loi}>{TEN_TRANG_THAI[g.tt]}{g.loi ? `: ${g.loi}` : ""}</td></tr>)}</tbody>
        </table>
      ) : <p className="canh-bao">Thư mục này không có tệp .gpmbrung nào. Tệp phải nằm ngay trong thư mục, không nằm trong thư mục con.</p>)}
      <small>Phần mềm chỉ đọc thư mục này. Google Drive phải đang chạy và đã đăng nhập; tệp chỉ có trên mây sẽ được Drive tải về khi đọc.</small>
    </Hop>
  );
}
