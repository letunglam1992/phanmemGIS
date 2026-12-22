/** Phần "Biến động giữa hai bản đồ" trong kết quả hiện trạng: bảng chuyển đổi loại, xuất Excel, đưa khoảnh thay đổi lên bản đồ. */
import { useState } from "react";
import { goiNen } from "../nen/may-nen";
import { KHONG_CO, type KetQuaBienDong, type KetQuaHienTrang } from "../loi/phan-tich/hien-trang";
import { LUU_Y_BIEN_DONG, type ThongTinHT } from "../loi/xuat/bao-cao-hien-trang";
import { taoLop, type LopDuLieu } from "../loi/kieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { taiXuong } from "../tai-xuong";

const f = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const ha = (v: number) => f(v / 1e4, 4);

export function BienDong({ kq, tt, khoa, datDang, datLoi, bao, onThemLop }: {
  kq: KetQuaHienTrang; tt: ThongTinHT; khoa: boolean;
  datDang(s: string | null): void; datLoi(s: string | null): void;
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string): void;
}) {
  const ds = kq.nguon.filter((n) => n.nhom.length);
  const [truoc, datTruoc] = useState(ds[0]?.ma ?? "");
  const [sau, datSau] = useState(ds[1]?.ma ?? "");
  const [bd, datBd] = useState<KetQuaBienDong | null>(null);
  if (ds.length < 2) return null;
  const A = ds.find((n) => n.ma === truoc)!, B = ds.find((n) => n.ma === sau)!;
  const viec = async (chu: string, lam: () => Promise<void>) => {
    datLoi(null);
    datDang(chu);
    try {
      await lam();
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const doi = bd?.manh.filter((d) => d.thuocTinh.loai_truoc !== d.thuocTinh.loai_sau) ?? [];
  const lenBanDo = () => {
    const l = taoLop(`Biến động trong ${kq.ten}`, "ket-qua", tt.he, doi);
    const loai = [...new Set(doi.map((d) => String(d.thuocTinh.bien_dong)))], bang = ["#e53935", "#1e88e5", "#fb8c00", "#8e24aa", "#00897b", "#6d4c41", "#d81b60", "#3949ab", "#7cb342", "#fdd835"];
    l.kieu = { ...l.kieu, netDay: 1, doDucNen: 0.6, hienNhan: false, mau: "#9e9e9e", mauTheo: { truong: "bien_dong", bang: Object.fromEntries(loai.slice(0, bang.length).map((x, i) => [x, bang[i]!])) } };
    l.canhBao = [`Khoảnh khác loại giữa "${bd!.truoc}" và "${bd!.sau}" trong ranh "${kq.ten}".`, ...LUU_Y_BIEN_DONG];
    onThemLop([l], `Biến động ${kq.ten}: ${doi.length} khoảnh`);
  };
  return (
    <section data-bien-dong>
      <h3>Biến động giữa hai bản đồ</h3>
      <div className="luoi-2">
        <label>Bản đồ trước<select value={truoc} disabled={khoa} onChange={(e) => (datTruoc(e.target.value), datBd(null))} data-truong="bd-truoc">{ds.map((n) => <option key={n.ma} value={n.ma}>{n.ten}</option>)}</select></label>
        <label>Bản đồ sau<select value={sau} disabled={khoa} onChange={(e) => (datSau(e.target.value), datBd(null))} data-truong="bd-sau">{ds.map((n) => <option key={n.ma} value={n.ma}>{n.ten}</option>)}</select></label>
      </div>
      <div className="hang-nut">
        <button disabled={khoa || truoc === sau} onClick={() => void viec("Đang lập bảng chuyển đổi…", async () => datBd(await goiNen("bienDong", [A, B])))} data-nut="bd-chay">Lập bảng biến động</button>
        {bd && <button disabled={khoa} onClick={() => void viec("Đang ghi tệp Excel…", async () => { const noi = await taiXuong(await goiNen("bienDongExcel", [kq.ten, bd, [A.moTa, B.moTa], kq.dienTich, tt]), `Bien-dong_${kq.ten.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"); if (noi) bao("thong-tin", `Đã xuất bảng biến động: ${noi}`); })} data-nut="bd-excel">Xuất Excel biến động</button>}
        {bd && <button disabled={khoa || !doi.length} onClick={lenBanDo} data-nut="bd-len-ban-do">Đưa {f(doi.length, 0)} khoảnh thay đổi lên bản đồ</button>}
      </div>
      {bd && (
        <>
          <p>Cùng loại: <b data-bd-giu={bd.giu}>{ha(bd.giu)} ha</b>. Khác loại: <b data-bd-doi={bd.doi}>{ha(bd.doi)} ha</b>.{bd.lech > 0.05 ? <> Chỉ một bản đồ có dữ liệu: <b>{ha(bd.lech)} ha</b>.</> : null}</p>
          <div className="cuon-ngang">
            <table className="bang bang-ht">
              <thead><tr><th>Trước \ Sau (ha)</th>{bd.cot.map((c) => <th key={c}>{c}</th>)}<th>Cộng</th></tr></thead>
              <tbody>{bd.hang.map((a) => <tr key={a}><td>{a}</td>{bd.cot.map((b) => { const x = bd.o[a]?.[b]; return <td key={b} style={a === b && a !== KHONG_CO ? { background: "#ddefe3" } : undefined}>{x ? ha(x.dienTich) : ""}</td>; })}<td><b>{ha(bd.cot.reduce((s, b) => s + (bd.o[a]?.[b]?.dienTich ?? 0), 0))}</b></td></tr>)}</tbody>
            </table>
          </div>
          {[...bd.ghiChu, ...LUU_Y_BIEN_DONG].map((s) => <p key={s} className="tt">{s}</p>)}
        </>
      )}
    </section>
  );
}
