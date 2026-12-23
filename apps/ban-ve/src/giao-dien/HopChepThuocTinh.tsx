/** Chọn cột cần chép từ đối tượng mẫu sang các đối tượng đang chọn, xem giá trị cũ và mới trước khi áp dụng. */
import { useState } from "react";
import { cotChepDuoc, cotRieng } from "../loi/bien-tap-ranh";
import type { DoiTuong } from "../loi/kieu";
import { tenCacCot } from "../loi/ten-cot";
import { Hop } from "./Hop";

const chu = (v: unknown) => (v === undefined || v === "" ? "trống" : String(v));
/** Giá trị đang có ở các đối tượng nhận: ghi tối đa hai giá trị khác nhau. */
const hienCo = (ds: DoiTuong[], f: (d: DoiTuong) => unknown) => { const s = [...new Set(ds.map((d) => chu(f(d))))]; return s.length > 2 ? `${s.slice(0, 2).join("; ")} và ${s.length - 2} giá trị khác` : s.join("; "); };

export function HopChepThuocTinh({ nguon, dich, onDong, onChep }: { nguon: DoiTuong; dich: DoiTuong[]; onDong(): void; onChep(cot: string[], nhan: boolean): void }) {
  const cot = cotChepDuoc(nguon), ten = tenCacCot(cot);
  const [tich, datTich] = useState(() => new Set(cot.filter((c) => !cotRieng(c) && String(nguon.thuocTinh[c]).trim() !== ""))), [nhan, datNhan] = useState(false);
  const doi = (c: string) => datTich((s) => { const m = new Set(s); return m.delete(c) || m.add(c), m; });
  return (
    <Hop tieuDe="Chép thuộc tính" rong={680} onDong={onDong} chan={<><button onClick={onDong}>Hủy</button><button className="chinh" disabled={!tich.size && !nhan} onClick={() => onChep(cot.filter((c) => tich.has(c)), nhan)} data-nut="chep-tt">Chép cho {dich.length.toLocaleString("vi-VN")} đối tượng</button></>}>
      <p className="tt">Mẫu: <b>{nguon.nhan || "đối tượng không nhãn"}</b>. Diện tích, chu vi, số thửa thường khác nhau ở từng thửa nên chưa tích sẵn.</p>
      <div className="xem-truoc" style={{ maxHeight: "52vh" }}><table data-chep-tt={cot.length}>
        <thead><tr><th /><th>Cột</th><th>Giá trị đang có</th><th>Giá trị chép sang</th></tr></thead>
        <tbody>
          {nguon.nhan && <tr><td><input type="checkbox" checked={nhan} onChange={(e) => datNhan(e.target.checked)} aria-label="Nhãn trên bản đồ" data-cot="@nhan" /></td><td>Nhãn trên bản đồ</td><td>{hienCo(dich, (d) => d.nhan)}</td><td>{nguon.nhan}</td></tr>}
          {cot.map((c, i) => <tr key={c}><td><input type="checkbox" checked={tich.has(c)} onChange={() => doi(c)} aria-label={ten[i]} data-cot={c} /></td><td>{ten[i]}</td><td>{hienCo(dich, (d) => d.thuocTinh[c])}</td><td>{chu(nguon.thuocTinh[c])}</td></tr>)}
        </tbody></table></div>
      {!cot.length && !nguon.nhan && <p className="tt">Đối tượng này không có thuộc tính nào để chép.</p>}
    </Hop>
  );
}
