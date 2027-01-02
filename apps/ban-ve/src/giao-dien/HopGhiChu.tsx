/** Nạp ghi chú thực địa lưu từ bản đồ trên điện thoại: chọn tệp hoặc dán nội dung, xem trước, đưa lên bản đồ. */
import { useEffect, useRef, useState } from "react";
import { docGhiChu, ghiVaoDoiTuong, gopGhiChu, KET_QUA_TD, maLopGhiChu, MAU_TD, timDoiTuong, type KetQuaTd, type TepGhiChu } from "../loi/ghi-chu-thuc-dia";
import { tenHe } from "../loi/he-toa-do";
import { nhanHeTuLop } from "../loi/he-nhanh";
import type { DuAn } from "../loi/kieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { Hop } from "./Hop";

const gopTep = (ds: TepGhiChu[]) => { const m = new Map<string, TepGhiChu>(); for (const t of ds) { const c = m.get(t.ma); m.set(t.ma, c ? { ...c, ds: [...c.ds, ...t.ds], hong: c.hong + t.hong } : t); } return [...m.values()]; };

export function HopGhiChu({ duAn, vanBan, capNhat, onPhongToi, bao, onDong }: {
  duAn: DuAn; /** nội dung tệp mở từ nút Mở hoặc kéo thả */ vanBan?: string[] | undefined;
  capNhat(moTa: string, f: (d: DuAn) => DuAn): void; onPhongToi(lopId: string): void; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void;
}) {
  const docHet = (ds: string[]): { tep: TepGhiChu[]; loi: string | null } => {
    const tep: TepGhiChu[] = [], loi: string[] = [];
    for (const s of ds) try { tep.push(docGhiChu(s)); } catch (e) { loi.push(thongDiepLoi(e)); }
    return { tep: gopTep(tep), loi: loi.length ? loi.join(" ") : null };
  };
  const [dau] = useState(() => docHet(vanBan ?? [])), [tep, datTep] = useState(dau.tep), [loi, datLoi] = useState(dau.loi), [dan, datDan] = useState(""), [ghiVao, datGhiVao] = useState(true);
  const vao = useRef<HTMLInputElement>(null);
  const them = (ds: string[]) => { const r = docHet(ds); datLoi(r.loi); if (r.tep.length) (datTep(gopTep([...tep, ...r.tep])), datDan("")); };
  // thả thêm tệp khi hộp đang mở
  const daDoc = useRef(vanBan);
  useEffect(() => { if (vanBan && vanBan !== daDoc.current) (daDoc.current = vanBan, them(vanBan)); }, [vanBan]);
  const ds = tep.flatMap((t) => t.ds), hong = tep.reduce((s, t) => s + t.hong, 0), theo = timDoiTuong(duAn, ds), soDt = [...theo.values()].reduce((s, m) => s + m.size, 0);
  const coGan = new Set(ds.filter((g) => g.dtId).map((g) => `${g.lopId}|${g.dtId}`)).size;
  const nap = () => {
    let d = duAn, moi = 0, sua = 0, giu = 0, phong = "";
    const them = tep.filter((t) => t.ds.length).map((t) => {
      const cu = duAn.lop.find((l) => l.tenTep === maLopGhiChu(t)) ?? null, r = gopGhiChu(cu, t, duAn.lop.length);
      (moi += r.moi), (sua += r.sua), (giu += r.giu), (phong = r.lop.id);
      return r.lop;
    });
    d = { ...d, lop: [...d.lop.map((l) => them.find((x) => x.id === l.id) ?? l), ...them.filter((x) => !duAn.lop.some((l) => l.id === x.id))] };
    if (ghiVao && soDt) d = ghiVaoDoiTuong(d, theo);
    d = nhanHeTuLop(d);
    capNhat(`Nạp ${ds.length} ghi chú thực địa`, () => d);
    bao(hong ? "canh-bao" : "thong-tin", `Ghi chú thực địa: thêm ${moi}${sua ? `, cập nhật ${sua}` : ""}${giu ? `, ${giu} đã có sẵn` : ""}${ghiVao && soDt ? `; ghi kết quả vào ${soDt} đối tượng` : ""}.${hong ? ` Bỏ ${hong} ghi chú thiếu thông tin.` : ""}`);
    onDong();
    setTimeout(() => onPhongToi(phong), 100);
  };
  return (
    <Hop tieuDe="Ghi chú thực địa" rong={680} onDong={onDong}
      chan={<>{loi && <span className="loi">{loi}</span>}<button onClick={onDong}>Đóng</button><button className="chinh" onClick={nap} disabled={!ds.length} data-nut="gc-nap">Đưa lên bản đồ</button></>}>
      <p className="tt">Nạp tệp ghi chú lưu từ bản đồ HTML trên điện thoại. Nhiều người cùng ghi trên một bản đồ thì nạp lần lượt, phần mềm gộp vào một lớp.</p>
      <div className="luoi-2">
        <div><input ref={vao} type="file" multiple hidden accept=".geojson,.json,.txt" data-tep="ghi-chu" onChange={async (e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; them(await Promise.all(f.map((x) => x.text()))); }} />
          <button onClick={() => vao.current?.click()}>Chọn tệp ghi chú…</button></div>
        <label>Hoặc dán nội dung đã chép từ điện thoại<textarea rows={2} value={dan} onChange={(e) => datDan(e.target.value)} data-truong="gc-dan" /><button className="nho" onClick={() => them([dan])} disabled={!dan.trim()} data-nut="gc-doc-dan">Đọc nội dung</button></label>
      </div>
      {tep.map((t) => <div key={t.ma} data-gc={t.ds.length}>
        <p><b>{t.ten}</b>: {t.ds.length} ghi chú, tọa độ {tenHe(t.he)}. {(Object.keys(KET_QUA_TD) as KetQuaTd[]).map((k) => [k, t.ds.filter((g) => g.ketQua === k).length] as const).filter(([, n]) => n).map(([k, n]) => `${KET_QUA_TD[k]}: ${n}`).join(", ")}.</p>
        <table className="bang bang-ht bang-phieu"><thead><tr><th style={{ textAlign: "left" }}>Kết quả</th><th style={{ textAlign: "left" }}>Nội dung</th><th style={{ textAlign: "left" }}>Đối tượng</th><th style={{ textAlign: "left" }}>Người ghi</th></tr></thead>
          <tbody>{t.ds.slice(0, 100).map((g) => <tr key={g.id}><td><span className="o-mau" style={{ background: MAU_TD[g.ketQua] }} /> {KET_QUA_TD[g.ketQua]}</td><td>{g.noiDung}</td><td>{g.doiTuong}</td><td>{g.nguoi}</td></tr>)}</tbody></table>
        {t.ds.length > 100 && <p className="tt">Hiện 100 ghi chú đầu, nạp đủ {t.ds.length}.</p>}
      </div>)}
      {soDt > 0 && <label className="chk"><input type="checkbox" checked={ghiVao} onChange={(e) => datGhiVao(e.target.checked)} data-truong="gc-ghi-vao" /> Ghi kết quả vào hai cột "Kết quả thực địa", "Ghi chú thực địa" của {soDt} đối tượng; hình và cột khác giữ nguyên</label>}
      {coGan > soDt && <p className="canh-bao">{coGan - soDt} đối tượng gắn với ghi chú không còn trong dự án đang mở. Ghi chú vẫn lên bản đồ; muốn ghi vào đối tượng thì mở đúng dự án đã xuất bản đồ.</p>}
      {hong > 0 && <p className="canh-bao">{hong} ghi chú thiếu kết quả hoặc tọa độ, sẽ bỏ qua.</p>}
    </Hop>
  );
}
