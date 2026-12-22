/** Danh mục dự án: thêm từ lớp ranh, sửa thông tin, hiện trên bản đồ, đối chiếu chồng lấn, xuất Excel. */
import { useEffect, useMemo, useState } from "react";
import { goiNen } from "../nen/may-nen";
import { docSo, khongDau } from "../loi/nhap/bang";
import { taoId, taoLop, type DoiTuong, type DuAn, type LopDuLieu } from "../loi/kieu";
import { heDo, type DuAnDanhMuc } from "../loi/danh-muc";
import { chuoiProj, tenHe } from "../loi/he-toa-do";
import { khungWgs84, xaGanKhung } from "../loi/phan-tich/vi-tri-xa";
import { doiHeDoiTuong } from "../loi/phan-tich/chuan-bi";
import { tenCot } from "../loi/ten-cot";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { xuatDanhSach } from "../loi/xuat/bao-cao";
import { taiXuong } from "../tai-xuong";
import { Hop } from "./Hop";
import { docDanhMuc, ghiDanhMuc, xoaDanhMuc } from "./kho-danh-muc";
import { taiRanh } from "./ranh-xa";

const ha = (m2: number) => (m2 / 1e4).toLocaleString("vi-VN", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
type Truong = "ten" | "chuDauTu" | "tinhTrang" | "dienTichHoSo";
const TEN_TRUONG: Record<Truong, string> = { ten: "Tên dự án", chuDauTu: "Chủ đầu tư", tinhTrang: "Tình trạng", dienTichHoSo: "Diện tích theo hồ sơ (ha)" };
const DOAN: Record<Truong, RegExp> = { ten: /^(ten|ten.?du.?an|ten_da|name|du.?an)$/, chuDauTu: /chu.?dau.?tu|nha.?dau.?tu|^cdt$/, tinhTrang: /tinh.?trang|trang.?thai|status/, dienTichHoSo: /dien.?tich.?ho.?so/ };

/** Đưa các dự án thành một lớp; mỗi dự án một hay nhiều vùng mang cùng thông tin. */
export function lopDanhMuc(ds: DuAnDanhMuc[], thuTu: number, ten = "Danh mục dự án"): LopDuLieu {
  const he = ds[0]!.he;
  const l = taoLop(ten, "ket-qua", he, ds.flatMap((d) => (chuoiProj(d.he) === chuoiProj(he) ? d.ranh : doiHeDoiTuong(d.ranh, d.he, he)).map((r, i): DoiTuong => ({
    ...r, id: `${d.id}-${i}`, nhan: d.ten,
    thuocTinh: { ten: d.ten, chu_dau_tu: d.chuDauTu, tinh_trang: d.tinhTrang, ...(d.dienTichHoSo !== null ? { dien_tich_ho_so_ha: d.dienTichHoSo } : {}), ...(d.ghiChu ? { ghi_chu: d.ghiChu } : {}), ma_danh_muc: d.id },
  }))), thuTu);
  l.tenTep = `danh-muc:${Date.now()}`;
  l.kieu = { ...l.kieu, mau: "#6a1b9a", hienNhan: true };
  l.canhBao = ["Lấy từ Danh mục dự án trên máy. Sửa lớp này không đổi danh mục."];
  return l;
}

export function HopDanhMuc({ duAn, lopChon, bao, onThemLop, onDong }: {
  duAn: DuAn; lopChon: string | null; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string): void; onDong(): void;
}) {
  const [ds, datDs] = useState<DuAnDanhMuc[] | null>(null);
  const [q, datQ] = useState("");
  const [sua, datSua] = useState<DuAnDanhMuc | null>(null);
  const [them, datThem] = useState(false);
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [chong, datChong] = useState<{ a: string; b: string; dt: number }[] | null>(null);
  const docLai = () => docDanhMuc().then(datDs).catch((e) => (datDs([]), datLoi(thongDiepLoi(e))));
  useEffect(() => void docLai(), []);
  const loc = useMemo(() => {
    const tu = khongDau(q).split(/\s+/).filter(Boolean);
    return (ds ?? []).filter((d) => tu.every((t) => khongDau(`${d.ten} ${d.chuDauTu} ${d.tinhTrang} ${d.xa.join(" ")}`).includes(t)));
  }, [ds, q]);

  const doiChieuHet = async () => {
    if (!ds) return;
    datDang("Đang đối chiếu các dự án với nhau…");
    datLoi(null);
    try {
      const ra: { a: string; b: string; dt: number }[] = [];
      for (let i = 0; i < ds.length - 1; i++) {
        const r = await goiNen("doiChieuDanhMuc", [ds[i]!.ranh, ds[i]!.he, ds[i]!.heTinh, ds.slice(i + 1)]);
        for (const c of r.chong) ra.push({ a: ds[i]!.ten, b: c.ten, dt: c.chong });
      }
      datChong(ra);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const xuat = async () => {
    try {
      const u8 = await xuatDanhSach({
        tieuDe: "DANH MỤC DỰ ÁN", moTa: [`${loc.length} dự án${q.trim() ? ` (lọc theo "${q.trim()}")` : ""}. Diện tích theo ranh đo trên mặt phẳng ghi ở cột hệ tọa độ.`], trang: "Danh muc du an",
        cot: [{ ten: TEN_TRUONG.ten, rong: 48 }, { ten: TEN_TRUONG.chuDauTu, rong: 32 }, { ten: TEN_TRUONG.tinhTrang, rong: 22 }, { ten: "Xã, phường", rong: 30 }, { ten: TEN_TRUONG.dienTichHoSo, rong: 16, so: "#,##0.00##", cong: true }, { ten: "Diện tích theo ranh (ha)", rong: 16, so: "#,##0.0000", cong: true }, { ten: "Hệ tọa độ đo", rong: 28 }, { ten: "Nguồn ranh", rong: 30 }, { ten: "Ghi chú", rong: 30 }],
        dong: loc.map((d) => [d.ten, d.chuDauTu, d.tinhTrang, d.xa.join("; "), d.dienTichHoSo, d.dienTich / 1e4, tenHe(d.heTinh), d.nguon, d.ghiChu]),
      });
      const noi = await taiXuong(u8, `Danh-muc-du-an_${loc.length}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (noi) bao("thong-tin", `Đã xuất danh mục ${loc.length} dự án: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    }
  };
  const xoa = async (d: DuAnDanhMuc) => {
    if (!window.confirm(`Xóa dự án "${d.ten}" khỏi danh mục? Lớp ranh trên bản đồ không bị xóa.`)) return;
    await xoaDanhMuc([d.id]);
    await docLai();
  };

  if (them) return <ThemTuLop duAn={duAn} lopChon={lopChon} daCo={ds ?? []} onDong={() => datThem(false)} onXong={(s) => (datThem(false), datChong(null), bao("thong-tin", s), void docLai())} />;
  if (sua) return <SuaDuAn d={sua} tinhTrang={[...new Set((ds ?? []).map((x) => x.tinhTrang).filter(Boolean))]} onDong={() => datSua(null)} onLuu={async (d) => { await ghiDanhMuc([d]); datSua(null); await docLai(); }} />;
  return (
    <Hop tieuDe={`Danh mục dự án${ds?.length ? ` (${ds.length})` : ""}`} rong={1100} onDong={onDong}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={onDong}>Đóng</button>{!!ds?.length && <><button onClick={() => void doiChieuHet()} disabled={!!dang || ds.length < 2} data-nut="dm-doi-chieu">Kiểm tra chồng lấn</button><button onClick={() => (onThemLop([lopDanhMuc(loc, duAn.lop.length)], `Đưa ${loc.length} dự án của danh mục lên bản đồ`), onDong())} disabled={!loc.length} data-nut="dm-len-ban-do">Hiện trên bản đồ</button><button onClick={() => void xuat()} disabled={!loc.length} data-nut="dm-excel">Xuất Excel</button></>}<button className="chinh" onClick={() => datThem(true)} disabled={!ds} data-nut="dm-them">Thêm từ lớp ranh</button></>}>
      {ds?.length === 0 && <p>Danh mục đang trống. Mở tệp ranh dự án lên bản đồ rồi bấm <b>Thêm từ lớp ranh</b>. Sau đó, mỗi lần mở ranh mới phần mềm tự báo nếu chồng lấn với dự án trong danh mục.</p>}
      {!!ds?.length && <>
        <label>Tìm dự án<input value={q} onChange={(e) => datQ(e.target.value)} placeholder="Tên, chủ đầu tư, tình trạng, xã" data-truong="dm-tim" /></label>
        {chong && <div className={chong.length ? "canh-bao" : "tot"} role="status" data-dm-chong={chong.length}>{chong.length ? <>{chong.length} cặp dự án chồng lấn:<ul>{chong.map((c, i) => <li key={i}>{c.a} và {c.b}: {ha(c.dt)} ha</li>)}</ul></> : "Không có dự án nào trong danh mục chồng lấn nhau."}</div>}
        <div className="cuon-ngang cao-vua">
          <table className="bang">
            <thead><tr><th>Tên dự án</th><th>Chủ đầu tư</th><th>Tình trạng</th><th>Xã, phường</th><th>Theo hồ sơ (ha)</th><th>Theo ranh (ha)</th><th /></tr></thead>
            <tbody>{loc.map((d) => (
              <tr key={d.id} data-dm={d.ten} onClick={() => datSua(d)} title="Bấm để sửa thông tin">
                <td>{d.ten}</td><td>{d.chuDauTu}</td><td>{d.tinhTrang}</td><td>{d.xa.join("; ")}</td><td className="so">{d.dienTichHoSo?.toLocaleString("vi-VN", { maximumFractionDigits: 4 }) ?? ""}</td><td className="so">{ha(d.dienTich)}</td>
                <td className="so"><button className="nho" onClick={(e) => (e.stopPropagation(), onThemLop([lopDanhMuc([d], duAn.lop.length, d.ten)], `Đưa dự án "${d.ten}" lên bản đồ`), onDong())}>Xem</button> <button className="nho" onClick={(e) => (e.stopPropagation(), datSua(d))}>Sửa</button> <button className="nho nguy-hiem" onClick={(e) => (e.stopPropagation(), void xoa(d))}>Xóa</button></td>
              </tr>))}</tbody>
          </table>
        </div>
      </>}
    </Hop>
  );
}

function SuaDuAn({ d, tinhTrang, onLuu, onDong }: { d: DuAnDanhMuc; tinhTrang: string[]; onLuu(d: DuAnDanhMuc): Promise<void>; onDong(): void }) {
  const [v, datV] = useState({ ...d, dt: d.dienTichHoSo === null ? "" : String(d.dienTichHoSo).replace(".", ",") });
  const [loi, datLoi] = useState<string | null>(null);
  const luu = () => {
    const so = v.dt.trim() ? docSo(v.dt) : null;
    if (!v.ten.trim()) return datLoi("Chưa nhập tên dự án.");
    if (v.dt.trim() && !(so !== null && so > 0)) return datLoi("Diện tích theo hồ sơ phải là số lớn hơn 0.");
    const { dt: _, ...con } = v;
    onLuu({ ...con, ten: v.ten.trim(), chuDauTu: v.chuDauTu.trim(), tinhTrang: v.tinhTrang.trim(), ghiChu: v.ghiChu.trim(), dienTichHoSo: so }).catch((e) => datLoi(thongDiepLoi(e)));
  };
  return (
    <Hop tieuDe="Sửa thông tin dự án" rong={620} onDong={onDong} chan={<>{loi && <span className="loi">{loi}</span>}<button onClick={onDong}>Hủy</button><button className="chinh" onClick={luu} data-nut="dm-luu">Lưu</button></>}>
      <label>{TEN_TRUONG.ten}<input value={v.ten} onChange={(e) => datV({ ...v, ten: e.target.value })} data-truong="dm-ten" /></label>
      <div className="luoi-2">
        <label>{TEN_TRUONG.chuDauTu}<input value={v.chuDauTu} onChange={(e) => datV({ ...v, chuDauTu: e.target.value })} data-truong="dm-cdt" /></label>
        <label>{TEN_TRUONG.tinhTrang}<input value={v.tinhTrang} list="dm-ds-tt" onChange={(e) => datV({ ...v, tinhTrang: e.target.value })} data-truong="dm-tt" /><datalist id="dm-ds-tt">{tinhTrang.map((t) => <option key={t} value={t} />)}</datalist></label>
        <label>{TEN_TRUONG.dienTichHoSo}<input value={v.dt} inputMode="decimal" onChange={(e) => datV({ ...v, dt: e.target.value })} data-truong="dm-dt" /></label>
        <label>Ghi chú<input value={v.ghiChu} onChange={(e) => datV({ ...v, ghiChu: e.target.value })} /></label>
      </div>
      <p className="tt">Ranh: {ha(d.dienTich)} ha đo trên {tenHe(d.heTinh)}; {d.xa.join("; ") || "ngoài ranh 75 xã"}; nguồn {d.nguon}.</p>
    </Hop>
  );
}

function ThemTuLop({ duAn, lopChon, daCo, onXong, onDong }: { duAn: DuAn; lopChon: string | null; daCo: DuAnDanhMuc[]; onXong(s: string): void; onDong(): void }) {
  const dsLop = useMemo(() => duAn.lop.filter((l) => l.he && !l.anh && !/^(rung-xa|danh-muc):/.test(l.tenTep ?? "") && l.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong")), [duAn.lop]);
  const [lopId, datLopId] = useState(() => dsLop.find((l) => l.id === lopChon)?.id ?? dsLop[0]?.id ?? "");
  const lop = dsLop.find((l) => l.id === lopId);
  const dt = useMemo(() => (lop?.doiTuong ?? []).filter((d) => d.loai === "vung" || d.loai === "duong"), [lop]);
  const cot = useMemo(() => [...new Set(dt.slice(0, 2000).flatMap((d) => Object.keys(d.thuocTinh)))], [dt]);
  const [tung, datTung] = useState(false);
  const [ax, datAx] = useState<Partial<Record<Truong, string>>>({});
  const [chung, datChung] = useState({ ten: "", chuDauTu: "", tinhTrang: "", dienTichHoSo: "" });
  const [dang, datDang] = useState(false);
  const [loi, datLoi] = useState<string | null>(null);
  const cotCua = (t: Truong) => ax[t] ?? cot.find((c) => DOAN[t].test(khongDau(c))) ?? "";
  const them = async () => {
    if (!lop?.he) return;
    datLoi(null);
    datDang(true);
    try {
      const so = (v: string, ten: string) => {
        if (!v.trim()) return null;
        const s = docSo(v);
        if (s === null || !(s > 0)) throw new Error(`Diện tích theo hồ sơ của "${ten}" không phải số lớn hơn 0: ${v}`);
        return s;
      };
      const nhom: { ten: string; chuDauTu: string; tinhTrang: string; dt: string; ds: DoiTuong[] }[] = [];
      if (!tung) nhom.push({ ten: chung.ten.trim() || lop.ten, chuDauTu: chung.chuDauTu.trim(), tinhTrang: chung.tinhTrang.trim(), dt: chung.dienTichHoSo, ds: dt });
      else dt.forEach((d, i) => {
        const l = (t: Truong) => String(d.thuocTinh[cotCua(t)] ?? "").trim(), ten = (cotCua("ten") ? l("ten") : "") || d.nhan || `${lop.ten} ${i + 1}`;
        const cu = cotCua("ten") && l("ten") ? nhom.find((n) => n.ten === ten) : undefined; // cùng tên trong cùng cột: một dự án nhiều vùng
        if (cu) cu.ds.push(d);
        else nhom.push({ ten, chuDauTu: l("chuDauTu"), tinhTrang: l("tinhTrang"), dt: l("dienTichHoSo"), ds: [d] });
      });
      const trung = nhom.filter((n) => daCo.some((x) => x.ten === n.ten));
      if (trung.length && !window.confirm(`Danh mục đã có dự án cùng tên: ${trung.slice(0, 5).map((n) => `"${n.ten}"`).join(", ")}${trung.length > 5 ? "…" : ""}. Vẫn thêm thành dự án riêng?`)) return;
      const heTinh = heDo(lop.he, duAn.heLamViec), ranhXa = (await taiRanh()).map((r) => ({ ma: String(r.stt), ten: r.ten, vung: r.vung }));
      const moi: DuAnDanhMuc[] = [], bo: string[] = [], luc = new Date().toISOString();
      for (const n of nhom) {
        const dtHs = so(n.dt, n.ten);
        let s: { dienTich: number; ranh: DoiTuong[] };
        try {
          s = await goiNen("soLieuRanh", [n.ds, lop.he, heTinh]);
        } catch (e) {
          bo.push(`${n.ten} (${thongDiepLoi(e)})`);
          continue;
        }
        const k = khungWgs84(n.ds, lop.he), gan = k ? xaGanKhung(ranhXa, k) : [];
        const xa = gan.length ? (await goiNen("viTriXa", [n.ds, lop.he, gan])).xa.map((x) => x.ten) : [];
        moi.push({ id: taoId(), ten: n.ten, chuDauTu: n.chuDauTu, tinhTrang: n.tinhTrang, dienTichHoSo: dtHs, ghiChu: "", he: lop.he, ranh: s.ranh, dienTich: s.dienTich, heTinh, xa, nguon: lop.tenTep && !lop.tenTep.includes(":") ? lop.tenTep : `lớp ${lop.ten}`, taoLuc: luc, lopGoc: lop.id });
      }
      if (!moi.length) return datLoi("Lớp này không có vùng khép kín nào để đưa vào danh mục.");
      const chong: string[] = [];
      if (daCo.length) for (const m of moi) for (const c of (await goiNen("doiChieuDanhMuc", [m.ranh, m.he, m.heTinh, daCo])).chong) chong.push(`"${m.ten}" chồng "${c.ten}" ${ha(c.chong)} ha`);
      await ghiDanhMuc(moi);
      onXong(`Đã thêm ${moi.length} dự án vào danh mục.${bo.length ? ` Bỏ qua ${bo.length} đối tượng: ${bo.slice(0, 3).join("; ")}.` : ""}${chong.length ? ` Chồng lấn với dự án đã có: ${chong.slice(0, 5).join("; ")}${chong.length > 5 ? "…" : ""}.` : daCo.length ? " Không chồng lấn với dự án đã có." : ""}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(false);
    }
  };
  if (!lop) return <Hop tieuDe="Thêm dự án vào danh mục" rong={560} onDong={onDong} chan={<button onClick={onDong}>Quay lại</button>}><p>Chưa có lớp ranh nào đã khai báo hệ tọa độ. Đóng hộp này, mở tệp ranh dự án hoặc nhập tọa độ, rồi quay lại.</p></Hop>;
  return (
    <Hop tieuDe="Thêm dự án vào danh mục" rong={720} onDong={onDong}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> Đang đo diện tích, đối chiếu…</span>}<button onClick={onDong} disabled={dang}>Quay lại</button><button className="chinh" onClick={() => void them()} disabled={dang} data-nut="dm-them-chay">Thêm {tung ? "các dự án" : "dự án"}</button></>}>
      <label>Lớp ranh<select value={lopId} onChange={(e) => (datLopId(e.target.value), datAx({}))} data-truong="dm-lop">{dsLop.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length})</option>)}</select></label>
      {dt.length > 1 && <div className="hang-nut" role="radiogroup" aria-label="Cách thêm">
        <label className="chk"><input type="radio" name="dm-cach" checked={!tung} onChange={() => datTung(false)} /> Cả lớp là một dự án</label>
        <label className="chk"><input type="radio" name="dm-cach" checked={tung} onChange={() => datTung(true)} data-cach="dm-tung" /> Mỗi đối tượng là một dự án ({dt.length})</label>
      </div>}
      <div className="luoi-2">
        {(Object.keys(TEN_TRUONG) as Truong[]).map((t) => tung
          ? <label key={t}>{TEN_TRUONG[t]} lấy từ<select value={cotCua(t)} onChange={(e) => datAx({ ...ax, [t]: e.target.value })} data-truong={`dm-cot-${t}`}><option value="">{t === "ten" ? "nhãn của đối tượng" : "để trống"}</option>{cot.map((c) => <option key={c} value={c}>cột {tenCot(c)}</option>)}</select></label>
          : <label key={t}>{TEN_TRUONG[t]}<input value={chung[t]} placeholder={t === "ten" ? lop.ten : ""} onChange={(e) => datChung({ ...chung, [t]: e.target.value })} data-truong={`dm-moi-${t}`} /></label>)}
      </div>
      <p className="tt">Ranh được chép vào danh mục trên máy, giữ nguyên tọa độ và hệ {tenHe(lop.he)}. Diện tích theo ranh do phần mềm đo.</p>
    </Hop>
  );
}
