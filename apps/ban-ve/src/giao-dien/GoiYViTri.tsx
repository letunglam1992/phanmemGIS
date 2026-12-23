/** Gợi ý vị trí thửa từ các đường gần thửa trên bản vẽ; người dùng khai vai trò, bề rộng rồi tự bấm dùng kết quả. */
import { useMemo, useState } from "react";
import { docSo } from "../loi/bien-tap";
import type { SoMat } from "../loi/gia-dat/bang-gia";
import type { ThuaTien } from "../loi/gia-dat/tinh-tien";
import { goiYViTri, TEN_VAI, timDuongGan, type GoiYViTri as KQ, type VaiDuong } from "../loi/gia-dat/vi-tri";
import type { LopDuLieu } from "../loi/kieu";

const BAN_KINH = 50, so = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
export function GoiYViTri({ t, lop, gia, onViTri, onMat }: { t: ThuaTien; lop: LopDuLieu[]; /** giá các vị trí của tuyến đang chọn; null = chưa chọn tuyến */ gia: (number | null)[] | null; onViTri(v: number): void; onMat(m: SoMat): void }) {
  const [mo, datMo] = useState(false), [khai, datKhai] = useState<Record<string, { vai: VaiDuong; rong: string }>>({}), [tim, datTim] = useState(true), [saiSo, datSaiSo] = useState("0,5"), [het, datHet] = useState(false), [kq, datKq] = useState<KQ | string | null>(null);
  const ds = useMemo(() => (mo && t.he ? timDuongGan(t.phan, t.he, lop, t.id, BAN_KINH) : []), [mo, t.he, t.phan, t.id, lop]);
  const dong = (id: string, rong: number | null) => khai[id] ?? { vai: "" as VaiDuong, rong: rong === null ? "" : so(rong) };
  const sua = (id: string, cu: { vai: VaiDuong; rong: string }, x: Partial<{ vai: VaiDuong; rong: string }>) => (datKhai({ ...khai, [id]: { ...cu, ...x } }), datKq(null));
  const xet = () => {
    const e = docSo(saiSo);
    if (e === null || e < 0) return datKq("Sai số bản vẽ là số từ 0 trở lên.");
    try { datKq(goiYViTri(ds.map((d) => { const k = dong(d.id, d.rong); return { ten: d.ten, loai: d.loai, cach: d.cach, vai: k.vai, rong: docSo(k.rong) }; }), tim, e)); } catch (x) { datKq((x as Error).message); }
  };
  const hien = het ? ds : ds.slice(0, 12), r = typeof kq === "object" ? kq : null, coGia = r && gia ? gia[r.viTri - 1] != null : null, soMat = r ? Object.values(r.soMat).reduce((s, x) => s + x, 0) : 0;
  return (
    <details open={mo} onToggle={(e) => datMo((e.target as HTMLDetailsElement).open)} data-goi-y-vi-tri>
      <summary>Gợi ý vị trí từ các đường trên bản vẽ (khoản 1 Điều 4)</summary>
      {mo && (!t.he ? <p className="tt">Thửa này được thêm từ bản cũ hoặc nhập tay. Bỏ khỏi danh sách rồi thêm lại từ bản vẽ để dùng gợi ý.</p>
        : !ds.length ? <p className="tt">Trong {BAN_KINH} m quanh thửa không có đường hoặc vùng nào ở các lớp đang hiện. Mở thêm bản đồ địa chính, bản đồ hiện trạng có đường giao thông, hoặc vẽ đường bằng công cụ Biên tập.</p>
        : <>
          <p className="tt">Chọn vai trò của từng đường. Trục đường chính là đường có tên trong bảng giá; ngõ thông thẳng ra trục đường chính; ngách thông ra ngõ; hẻm nối sau ngách.</p>
          <div className="xem-truoc" style={{ maxHeight: 230 }}><table data-ds-duong={ds.length}>
            <thead><tr><th>Đối tượng</th><th>Cách thửa (m)</th><th>Vai trò</th><th>Bề rộng (m)</th></tr></thead>
            <tbody>{hien.map((d) => { const k = dong(d.id, d.rong); return (
              <tr key={d.id} className={k.vai ? "dang-chon" : undefined}><td>{d.ten}<small className="tt"> ({d.loai === "duong" ? "đường" : "vùng"}, {d.lop})</small></td><td className="so">{so(d.cach)}</td>
                <td><select value={k.vai} onChange={(e) => sua(d.id, k, { vai: e.target.value as VaiDuong })} aria-label={`Vai trò của ${d.ten}`} data-vai={d.ten}><option value="">Bỏ qua</option>{Object.entries(TEN_VAI).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></td>
                <td><input value={k.rong} onChange={(e) => sua(d.id, k, { rong: e.target.value })} style={{ width: 70, textAlign: "right" }} inputMode="decimal" aria-label={`Bề rộng của ${d.ten}`} data-rong={d.ten} /></td></tr>); })}</tbody></table></div>
          {ds.length > hien.length && <button className="nho" onClick={() => datHet(true)}>Hiện cả {ds.length} đối tượng</button>}
          <div className="hang-nut"><label>Đường vẽ theo <select value={tim ? "tim" : "mep"} onChange={(e) => (datTim(e.target.value === "tim"), datKq(null))} data-truong="gd-tim-mep"><option value="tim">tim đường</option><option value="mep">mép đường</option></select></label><label>Sai số bản vẽ (m) <input value={saiSo} onChange={(e) => (datSaiSo(e.target.value), datKq(null))} style={{ width: 60 }} inputMode="decimal" data-truong="gd-sai-so" /></label><button onClick={xet} data-nut="gd-xet-vi-tri">Xác định vị trí</button></div>
        </>)}
      {typeof kq === "string" && <p className="canh-bao" data-kq-vi-tri="">{kq}</p>}
      {r && <div data-kq-vi-tri={r.viTri}>
        <p><b>Gợi ý: vị trí {r.viTri}</b></p>
        <ul className="ds-gon">{r.lyDo.map((x) => <li key={x}>{x}</li>)}</ul>
        {r.luuY.map((x) => <p key={x} className="tt">{x}</p>)}
        <p className="tt">Kết quả để tham khảo. Đối chiếu thực địa và hồ sơ trước khi dùng.</p>
        {!gia ? <p className="canh-bao">Chọn tuyến đường ở danh sách phía trên trước khi dùng gợi ý này.</p> : !coGia && <p className="canh-bao">Tuyến đang chọn không có giá vị trí {r.viTri} trong bảng.</p>}
        <div className="hang-nut"><button disabled={!coGia} onClick={() => onViTri(r.viTri)} data-nut="gd-dung-vi-tri">Dùng vị trí {r.viTri}</button>{soMat > 1 && <button onClick={() => onMat(Object.fromEntries(Object.entries(r.soMat).filter(([, n]) => n)))} data-nut="gd-dung-mat">Điền {soMat} mặt tiếp giáp</button>}</div>
      </div>}
    </details>
  );
}
