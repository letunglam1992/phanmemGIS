/** Kiểm tra tệp niêm phong: tệp còn nguyên không, tính lại có ra đúng các số đã ghi không. */
import { useEffect, useRef, useState } from "react";
import { goiNen, huyViecNen } from "../nen/may-nen";
import type { KetQuaKiemNiem } from "../nen/niem-phong-nen";
import { chuanMa, DUOI_NIEM } from "../loi/niem-phong";
import { taoId, type LopDuLieu } from "../loi/kieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { Hop } from "./Hop";

const f = (v: number | null | undefined, dv: string) => (v === undefined ? "không có" : v === null ? "chưa tính" : v.toLocaleString("vi-VN", dv ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 }));
const HIEN = 500;

export function HopNiemPhong({ tep, bao, onThemLop, onDong }: { tep?: File; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string, idPhong?: string): void; onDong(): void }) {
  const [k, datK] = useState<KetQuaKiemNiem | null>(null);
  const [ten, datTen] = useState("");
  const [dang, datDang] = useState(false);
  const [loi, datLoi] = useState<string | null>(null);
  const [ma, datMa] = useState("");
  const vao = useRef<HTMLInputElement>(null);
  const mo = async (t: File) => {
    datLoi(null), datK(null), datTen(t.name), datDang(true);
    try {
      datK(await goiNen("kiemNiem", [new Uint8Array(await t.arrayBuffer())]));
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(false);
    }
  };
  useEffect(() => { if (tep) void mo(tep); }, [tep]);
  const lech = k?.so.filter((x) => !x.khop) ?? [], go = chuanMa(ma), khopMa = !!k && go === chuanMa(k.ma);
  const dat = !!k && !k.hong.length && !lech.length;
  return (
    <Hop tieuDe="Kiểm tra tệp niêm phong" rong={900} onDong={() => (dang && huyViecNen(), onDong())}
      chan={<>{loi && <span className="loi">{loi}</span>}<button onClick={onDong}>Đóng</button>
        {k && <button data-nut="niem-dua-len" onClick={() => { const ds = k.lop.map((l) => ({ ...l, id: taoId() })); onThemLop(ds, `Đưa số liệu niêm phong ${k.ma} lên bản đồ`, ds.find((l) => l.he)?.id); bao("thong-tin", `Đã đưa ${k.lop.length} lớp trong tệp niêm phong lên bản đồ.`); onDong(); }}>Đưa dữ liệu lên bản đồ</button>}
        <button className="chinh" disabled={dang} onClick={() => vao.current?.click()}>{k ? "Chọn tệp khác…" : "Chọn tệp niêm phong…"}</button></>}>
      <input ref={vao} type="file" hidden accept={`.${DUOI_NIEM}`} data-tep="niem-phong" onChange={(e) => { const t = e.target.files?.[0]; e.target.value = ""; if (t) void mo(t); }} />
      {!k && !dang && <p className="tt">Tệp niêm phong (.{DUOI_NIEM}) được lưu từ bảng kết quả chồng lấn hoặc từ báo cáo Hiện trạng dự án. Phần mềm kiểm tra tệp còn nguyên, rồi tính lại từ số liệu trong tệp và so với từng con số đã ghi.</p>}
      {dang && <p className="tt"><span className="quay" aria-hidden /> Đang kiểm tra và tính lại {ten}…</p>}
      {k && <div data-ket-qua-niem={dat ? "dat" : "khong"}>
        <p className={dat ? "niem-dat" : "loi"}><b>{dat ? `Tính lại ra đúng ${k.so.length} con số đã ghi.` : k.hong.length ? "Tệp không còn nguyên như lúc niêm phong." : `${lech.length}/${k.so.length} con số tính lại không khớp số đã ghi.`}</b></p>
        {k.hong.map((h) => <p key={h} className="loi">{h}.</p>)}
        <div className="luoi-2">
          <div>
            <p>Mã của tệp: <b data-ma-niem>{k.ma}</b></p>
            <label>Mã in trên báo cáo (gõ để đối chiếu)<input value={ma} onChange={(e) => datMa(e.target.value)} data-truong="ma-niem" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" /></label>
            {go && <p className={khopMa ? "niem-dat" : "loi"} data-khop-ma={khopMa}>{khopMa ? "Đúng tệp của báo cáo này." : "Mã khác: tệp này không phải tệp lập kèm báo cáo, hoặc biên bản đã bị sửa."}</p>}
          </div>
          <div>
            <p>{k.bb.loai === "chong-lan" ? "Kiểm tra chồng lấn" : "Hiện trạng dự án"}: <b>{k.bb.ten}</b></p>
            <p className="tt">Lập lúc {new Date(k.bb.luc).toLocaleString("vi-VN")} bằng {k.bb.phanMem}; tính lại bằng GIS Sơn La {__PHIEN_BAN__}. Tính trên {k.bb.he}.</p>
          </div>
        </div>
        <details open><summary>Nguồn số liệu ({k.bb.nguon.length})</summary><ul>{k.bb.nguon.map((x, i) => <li key={i}>{x}</li>)}</ul></details>
        <details><summary>Các bước tính</summary><ol>{k.bb.buoc.map((x) => <li key={x}>{x}</li>)}</ol></details>
        <div className="cuon-ngang cao-vua">
          <table className="bang">
            <thead><tr><th>Con số</th><th className="phai">Số đã ghi</th><th className="phai">Tính lại</th><th>Đơn vị</th><th>Kết quả</th></tr></thead>
            <tbody>{[...lech, ...k.so.filter((x) => x.khop)].slice(0, HIEN).map((x, i) => <tr key={i}><td>{x.nhan}</td><td className="phai">{f(x.ghi, x.dv)}</td><td className="phai">{f(x.tinh, x.dv)}</td><td>{x.dv}</td><td className={x.khop ? "" : "loi"}>{x.khop ? "Khớp" : "Không khớp"}</td></tr>)}</tbody>
          </table>
        </div>
        {k.so.length > HIEN && <p className="tt">Bảng hiện {HIEN} dòng đầu, dòng không khớp xếp trước.</p>}
        <p className="tt">Mã niêm phong cho biết tệp có đúng là tệp lập kèm báo cáo hay không; mã không thay cho chữ ký số. Tệp chứa số liệu bản đồ quanh khu đất, gửi cho ai thì theo quy định quản lý của số liệu đó.</p>
      </div>}
    </Hop>
  );
}
