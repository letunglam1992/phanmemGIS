/** So hai bản của một gói bản đồ: vùng nào đổi loại, bao nhiêu ha, theo từng xã. Không nạp, không thay gói trong máy. */
import { useEffect, useMemo, useRef, useState } from "react";
import { taoLop, type DuAn, type LopDuLieu } from "../loi/kieu";
import { chuDeCua, type ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { xuatDanhSach } from "../loi/xuat/bao-cao";
import { goiNen, huyViecNen } from "../nen/may-nen";
import type { KetQuaSoGoi } from "../nen/so-goi-nen";
import { taiXuong } from "../tai-xuong";
import { Hop } from "./Hop";
import { docCacGoiRung } from "./kho-rung";
import { taiRanh } from "./ranh-xa";

const ngay = (s: string) => s.slice(0, 10).split("-").reverse().join("/");
const ha = (m2: number, n = 2) => (m2 / 1e4).toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n });
const tenGoi = (g: ChiMucGoiRung) => g.tenChuDe ?? "Bản đồ rừng (3 loại rừng, hiện trạng)";
type Nguon = { tep: File } | { chuDe: string } | null;
const MAU = ["#e53935", "#1e88e5", "#fdd835", "#43a047", "#8e24aa", "#fb8c00", "#00acc1", "#6d4c41", "#d81b60", "#7cb342", "#3949ab", "#00897b"];

export function HopSoGoi({ duAn, bao, onThemLop, onDong }: { duAn: DuAn; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string, idPhong?: string): void; onDong(): void }) {
  const [goi, datGoi] = useState<ChiMucGoiRung[]>([]);
  const [cu, datCu] = useState<Nguon>(null), [moi, datMoi] = useState<Nguon>(null);
  const [dang, datDang] = useState<string | null>(null), [loi, datLoi] = useState<string | null>(null);
  const [kq, datKq] = useState<(KetQuaSoGoi & { cu: ChiMucGoiRung; moi: ChiMucGoiRung }) | null>(null);
  const [xa, datXa] = useState("");
  const con = useRef(true);
  useEffect(() => {
    con.current = true;
    docCacGoiRung().then((g) => { datGoi(g); if (g.length) datCu((c) => c ?? { chuDe: chuDeCua(g[0]!) }); }, () => undefined);
    return () => void (con.current = false);
  }, []);
  const so = async () => {
    if (!cu || !moi) return;
    datLoi(null), datDang("Đang mở hai gói…");
    try {
      const d = await goiNen("soGoiMo", [cu, moi]);
      for (const [i, x] of d.xa.entries()) {
        if (!con.current) return;
        datDang(`Đang so ${x.ten} (${i + 1}/${d.xa.length})…`);
        await goiNen("soGoiXa", [x.ma]);
      }
      datDang("Đang cộng diện tích theo xã…");
      const k = await goiNen("soGoiXong", [(await taiRanh()).map(({ ten, vung }) => ({ ten, vung }))]);
      datKq({ ...k, cu: d.cu, moi: d.moi }), datXa("");
    } catch (e) {
      if (con.current) datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const dong = () => (dang && huyViecNen(), onDong());
  const loc = useMemo(() => kq?.dong.filter((d) => !xa || d.xa === xa) ?? [], [kq, xa]);
  const gop = useMemo(() => {
    const m = new Map<string, { lop: string; tu: string; den: string; dienTich: number; xa: Set<string> }>();
    for (const d of loc) { const k = `${d.lop}|${d.tu}|${d.den}`, g = m.get(k) ?? m.set(k, { lop: d.lop, tu: d.tu, den: d.den, dienTich: 0, xa: new Set() }).get(k)!; g.dienTich += d.dienTich; g.xa.add(d.xa); }
    return [...m.values()].sort((a, b) => b.dienTich - a.dienTich);
  }, [loc]);
  const chung = <>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}</>;

  if (kq) {
    const dsXa = [...new Set(kq.dong.map((d) => d.xa))], ten = tenGoi(kq.moi);
    const len = () => {
      const ds = kq.manh.filter((d) => !xa || d.thuocTinh.xa === xa), l = taoLop(`Phần đổi loại · ${xa || ten}`, "ket-qua", kq.he, ds, duAn.lop.length), loai = gop.map((g) => `${g.tu} → ${g.den}`);
      l.kieu = { ...l.kieu, netDay: 1, doDucNen: 0.55, hienNhan: false, mau: "#9e9e9e", mauTheo: { truong: "thay_doi", bang: Object.fromEntries([...new Set(loai)].slice(0, 24).map((t, i) => [t, MAU[i % MAU.length]!])) } };
      l.canhBao = [`So "${ten}": bản lập ${ngay(kq.cu.ngayTao)} và bản lập ${ngay(kq.moi.ngayTao)}.`];
      onThemLop([l], `Đưa phần đổi loại của "${ten}" lên bản vẽ`, l.id), onDong();
    };
    const excel = async () => {
      datDang("Đang ghi tệp Excel…");
      try {
        const u8 = await xuatDanhSach({
          tieuDe: `SO HAI BẢN CỦA "${ten.toLocaleUpperCase("vi")}"`, trang: "Đổi loại theo xã",
          moTa: [`Bản cũ lập ${ngay(kq.cu.ngayTao)}, bản mới lập ${ngay(kq.moi.ngayTao)}. ${xa ? `Chỉ ${xa}.` : `${dsXa.length} xã, phường có thay đổi.`}`, "Chỗ trùng nhau chỉ tính một lần; mảnh không quá 0,5 m² coi như không đổi. Số liệu đo trên bản đồ, không phải kết luận pháp lý.", ...(kq.khongSo.length ? [`Không so: ${kq.khongSo.join("; ")}.`] : [])],
          cot: [{ ten: "Xã, phường", rong: 24 }, { ten: "Bản đồ", rong: 40 }, { ten: "Loại ở bản cũ", rong: 36 }, { ten: "Loại ở bản mới", rong: 36 }, { ten: "Diện tích (ha)", rong: 16, so: "#,##0.0000", cong: true }, { ten: "Số mảnh", rong: 10, so: "#,##0", cong: true }],
          dong: loc.map((d) => [d.xa, d.lop, d.tu, d.den, +(d.dienTich / 1e4).toFixed(6), d.soManh]),
        });
        const noi = await taiXuong(u8, `So-hai-ban_${(xa || ten).replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        if (noi) bao("thong-tin", `Đã xuất bảng so hai bản: ${noi}`);
      } catch (e) {
        datLoi(thongDiepLoi(e));
      } finally {
        datDang(null);
      }
    };
    return (
      <Hop tieuDe={`So hai bản: ${ten}`} rong={960} onDong={dong}
        chan={<>{chung}<button onClick={() => (datKq(null), datLoi(null))} disabled={!!dang}>So gói khác</button><button onClick={() => void excel()} disabled={!!dang || !loc.length} data-nut="so-goi-excel">Xuất Excel</button><button className="chinh" onClick={len} disabled={!!dang || !loc.length} data-nut="so-goi-len">Đưa phần đổi lên bản đồ</button></>}>
        <div data-so-goi={kq.dong.length}>
          <p>Bản cũ lập {ngay(kq.cu.ngayTao)} ({kq.soVung.cu.toLocaleString("vi-VN")} vùng), bản mới lập {ngay(kq.moi.ngayTao)} ({kq.soVung.moi.toLocaleString("vi-VN")} vùng). {kq.dong.length ? <><b>{dsXa.length}</b> xã, phường có thay đổi.</> : <b>Hai bản giống nhau, không có vùng nào đổi loại.</b>}</p>
          {dsXa.length > 1 && <label>Xem riêng một xã<select value={xa} onChange={(e) => datXa(e.target.value)} data-truong="so-goi-xa"><option value="">Mọi xã, phường có thay đổi</option>{dsXa.map((t) => <option key={t}>{t}</option>)}</select></label>}
          {gop.length > 0 && <table className="bang bang-ht bang-phieu">
            <thead><tr><th>Bản đồ</th><th style={{ textAlign: "left" }}>Bản cũ</th><th style={{ textAlign: "left" }}>Bản mới</th><th className="phai">Diện tích (ha)</th>{!xa && <th className="phai">Số xã</th>}</tr></thead>
            <tbody>{gop.slice(0, 200).map((g, i) => <tr key={i}><td>{g.lop}</td><td>{g.tu}</td><td>{g.den}</td><td className="phai">{ha(g.dienTich, 4)}</td>{!xa && <td className="phai">{g.xa.size}</td>}</tr>)}</tbody>
          </table>}
          {gop.length > 200 && <p className="tt">Hiện 200 trong {gop.length} dòng; bản Excel có đủ.</p>}
          {!xa && dsXa.length > 1 && <details><summary>Cộng theo xã ({dsXa.length})</summary><table className="bang bang-ht bang-phieu"><thead><tr><th>Xã, phường</th><th className="phai">Phần đổi (ha)</th></tr></thead><tbody>{dsXa.map((t) => <tr key={t}><td><button className="nho" onClick={() => datXa(t)}>{t}</button></td><td className="phai">{ha(kq.dong.reduce((s, d) => s + (d.xa === t ? d.dienTich : 0), 0), 4)}</td></tr>)}</tbody></table></details>}
          {kq.hong > 0 && <p className="canh-bao">{kq.hong} vùng không dựng hoặc không cắt được hình nên không so.</p>}
          {kq.khongSo.length > 0 && <p className="tt">Không so: {kq.khongSo.join("; ")}.</p>}
          <p className="tt">Mảnh không quá 0,5 m² coi như không đổi. Số liệu đo trên bản đồ, không phải kết luận pháp lý.</p>
        </div>
      </Hop>
    );
  }
  const o = (nhan: string, gt: Nguon, dat: (n: Nguon) => void, ma: string) => (
    <fieldset>
      <legend>{nhan}</legend>
      <select aria-label={nhan} value={gt && "chuDe" in gt ? gt.chuDe : gt ? "tep" : ""} onChange={(e) => dat(e.target.value ? { chuDe: e.target.value } : null)} data-truong={`so-goi-${ma}`}>
        <option value="">Chọn gói…</option>
        {gt && "tep" in gt && <option value="tep" disabled>Tệp {gt.tep.name}</option>}
        {goi.map((g) => <option key={chuDeCua(g)} value={chuDeCua(g)}>Trong máy: {tenGoi(g)}, lập {ngay(g.ngayTao)}</option>)}
      </select>
      <label className="nut-tep">Chọn tệp .gpmbrung…<input type="file" accept=".gpmbrung" onChange={(e) => { const f = e.target.files?.[0]; if (f) dat({ tep: f }); e.target.value = ""; }} data-truong={`so-goi-${ma}-tep`} /></label>
    </fieldset>
  );
  const trung = !!cu && !!moi && "chuDe" in cu && "chuDe" in moi && cu.chuDe === moi.chuDe;
  return (
    <Hop tieuDe="So hai bản của gói bản đồ" rong={640} onDong={dong}
      chan={<>{trung ? <span className="canh-bao">Hai bên đang là cùng một gói.</span> : chung}<button onClick={() => (dang ? huyViecNen() : onDong())}>{dang ? "Dừng" : "Đóng"}</button><button className="chinh" onClick={() => void so()} disabled={!!dang || !cu || !moi || trung} data-nut="so-goi-chay">So hai bản</button></>}>
      <p className="tt">Cho biết vùng nào đổi loại, thêm mới hay không còn, bao nhiêu ha ở từng xã. Gói đang có trong máy giữ nguyên.</p>
      {o("Bản cũ", cu, datCu, "cu")}
      {o("Bản mới", moi, datMoi, "moi")}
    </Hop>
  );
}
