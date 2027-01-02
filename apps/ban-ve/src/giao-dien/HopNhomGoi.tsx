/** Tạo, sửa, xóa nhóm gói bản đồ. Chỉ đổi cách bày ở bước 1, không đụng dữ liệu của gói. */
import { useState } from "react";
import { datVaoNhom, khopDau, loiNhom, nhomCua, type GoiTen, type NhomGoi } from "../loi/rung/nhom-goi";
import { taoId } from "../loi/kieu";
import { Hop } from "./Hop";

const chuan = (s: string) => s.normalize("NFC").toLocaleLowerCase("vi").trim();
export function HopNhomGoi({ goi, nhom: dau, onLuu, onDong }: { goi: GoiTen[]; nhom: NhomGoi[]; onLuu(ds: NhomGoi[]): void; onDong(): void }) {
  const [ds, datDs] = useState(dau), [id, datId] = useState(dau[0]?.id ?? ""), [loc, datLoc] = useState(""), [loi, datLoi] = useState<string | null>(null);
  const n = ds.find((x) => x.id === id), sua = (f: Partial<NhomGoi>) => (datLoi(null), datDs(ds.map((x) => (x.id === id ? { ...x, ...f } : x))));
  const tao = () => { const m: NhomGoi = { id: taoId("nhom"), ten: "", dau: "", goi: [], bo: [] }; datLoi(null), datDs([...ds, m]), datId(m.id), datLoc(""); };
  const xoa = () => { const con = ds.filter((x) => x.id !== id); datLoi(null), datDs(con), datId(con[0]?.id ?? ""); };
  const luu = () => { const l = loiNhom(ds); if (l) { datLoi(l); datId(ds.find((x) => !x.ten.trim())?.id ?? id); } else onLuu(ds.map((x) => ({ ...x, ten: x.ten.trim(), dau: x.dau.trim() }))); };
  const bay = goi.filter((g) => !loc.trim() || chuan(g.ten).includes(chuan(loc))), trong = (g: GoiTen) => nhomCua(g, ds)?.id === id;
  const doi = (cac: GoiTen[], co: boolean) => (datLoi(null), datDs(cac.reduce((a, g) => ((nhomCua(g, a)?.id === id) === co ? a : datVaoNhom(a, id, g, co)), ds)));
  const dem = (x: NhomGoi) => goi.filter((g) => nhomCua(g, ds) === x).length;
  return (
    <Hop tieuDe="Nhóm bản đồ" rong={820} onDong={onDong}
      chan={<>{loi && <span className="loi" role="alert">{loi}</span>}<button onClick={onDong}>Hủy</button><button className="chinh" onClick={luu} data-nut="nhom-luu">Lưu nhóm</button></>}>
      <div className="hop-nhom" data-khung="nhom-goi">
        <div className="ds-nhom">
          <ul>{ds.map((x) => <li key={x.id}><button className={x.id === id ? "chon" : undefined} aria-pressed={x.id === id} onClick={() => (datId(x.id), datLoc(""))} data-nhom-goi={x.ten}><span>{x.ten.trim() || "Nhóm mới"}</span><small>{dem(x)}</small></button></li>)}</ul>
          <button onClick={tao} data-nut="nhom-tao">+ Tạo nhóm</button>
        </div>
        {n ? <div className="sua-nhom" key={n.id}>
          <label>Tên nhóm<input autoFocus={!n.ten} value={n.ten} maxLength={80} onChange={(e) => sua({ ten: e.target.value })} data-truong="nhom-ten" /></label>
          <label>Tự đưa vào nhóm gói có tên bắt đầu bằng (không bắt buộc)<input value={n.dau} maxLength={80} onChange={(e) => sua({ dau: e.target.value })} placeholder="Ví dụ: Quy hoạch chung" data-truong="nhom-dau" /></label>
          {n.dau.trim() && <p className="tt">{goi.filter((g) => khopDau(g.ten, n.dau)).length} gói trong máy khớp. Gói nạp sau có tên như vậy cũng tự vào nhóm.</p>}
          <div className="tim-goi"><input value={loc} onChange={(e) => datLoc(e.target.value)} placeholder="Tìm gói bản đồ…" aria-label="Tìm gói bản đồ" data-truong="nhom-tim" />
            <button onClick={() => doi(bay, true)} disabled={!bay.some((g) => !trong(g))} data-nut="nhom-tich-het">Tích hết</button><button onClick={() => doi(bay, false)} disabled={!bay.some(trong)}>Bỏ hết</button></div>
          <ul className="ds-goi">{bay.map((g) => { const o = nhomCua(g, ds); return <li key={g.cd}><label className="chk"><input type="checkbox" checked={o?.id === id} onChange={(e) => doi([g], e.target.checked)} data-goi-nhom={g.cd} /> <span>{g.ten}</span>{o && o.id !== id && <small className="tt">đang ở nhóm {o.ten.trim() || "mới"}</small>}</label></li>; })}
            {!bay.length && <li className="tt">Không có gói nào có tên chứa "{loc.trim()}".</li>}</ul>
          <div><button className="nguy-hiem" onClick={xoa} title="Các gói bản đồ vẫn còn, chỉ bỏ nhóm" data-nut="nhom-xoa">Xóa nhóm này</button> <span className="tt">Các gói vẫn còn trong máy.</span></div>
        </div> : <p className="tt">Chưa có nhóm nào. Bấm Tạo nhóm.</p>}
      </div>
    </Hop>
  );
}
