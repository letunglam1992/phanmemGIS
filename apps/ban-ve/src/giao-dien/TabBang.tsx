/** Bảng dữ liệu của lớp: tìm, lọc, sắp xếp, sửa giá trị, thống kê theo trường, tô màu theo trường, tách lớp, xuất Excel. */
import { chuDienTich } from "../loi/cai-dat";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { COT_TINH, giaTri, heDo, lapBang, loc, mauTheoTruong, sangSo, sapXep, TEN_PHEP, thongKe, type DieuKien, type DongBang, type PhepLoc } from "../loi/bang-thuoc-tinh";
import { tenHe } from "../loi/he-toa-do";
import { tenCacCot, tenCot as tenTruong } from "../loi/ten-cot";
import { taoId, taoLop, type DuAn, type LopDuLieu } from "../loi/kieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { goiNen } from "../nen/may-nen";
import { taiXuong } from "../tai-xuong";
import type { DoiTuongChon } from "./BanDo2D";
import { HopCot } from "./HopCot";
import { useCuonDan } from "./cuon-dan";

const TRANG = 200;
/** Đến mức này thì đo diện tích ngay khi mở bảng. */
const DO_NGAY = 1000;
/** Lớp nhiều đối tượng hơn mức này không tự dò vùng tự cắt khi mở bảng (dùng nút "Kiểm tra lỗi hình"). */
const GIOI_HAN_DO = 20_000;
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const boSo = new Map<number, Intl.NumberFormat>(), SO_THUONG = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 6, useGrouping: false });
const so = (v: number, d = 2) => (boSo.get(d) ?? boSo.set(d, new Intl.NumberFormat("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d })).get(d)!).format(v);
const hienSo = (v: string | number) => (typeof v === "number" ? SO_THUONG.format(v) : v);
/** Dò vùng tự cắt: gửi sang luồng nền từng đợt chừng này đối tượng. */
const DOT_DO = 1000;
const tenCot = (c: string) => (COT_TINH as Record<string, string>)[c] ?? tenTruong(c);

interface Props {
  duAn: DuAn;
  lop: LopDuLieu | null;
  chon: DoiTuongChon | null;
  suaLop(id: string, moTa: string, f: (l: LopDuLieu) => LopDuLieu): void;
  onThemLop(ds: LopDuLieu[], moTa: string): void;
  onChonDoiTuong(c: DoiTuongChon): void;
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void;
}

export function TabBang(p: Props) {
  if (!p.lop) return <div className="trong tt">Chọn một lớp ở bảng bên trái để xem dữ liệu.</div>;
  if (p.lop.anh || !p.lop.doiTuong.length) return <div className="trong tt">Lớp này không có đối tượng.</div>;
  return <Bang key={p.lop.id} {...p} lop={p.lop} />;
}

function Bang({ duAn, lop, chon, suaLop, onThemLop, onChonDoiTuong, bao }: Props & { lop: LopDuLieu }) {
  const [tim, datTim] = useState("");
  const [dk, datDk] = useState<DieuKien>({ cot: "", phep: "=", gt: "" });
  const [sx, datSx] = useState<{ cot: string; giam: boolean } | null>(null);
  const [trang, datTrang] = useState(0);
  const [cotNhom, datCotNhom] = useState("");
  const [cotTong, datCotTong] = useState("");
  const [sua, datSua] = useState<{ id: string; cot: string } | null>(null);
  const [moCot, datMoCot] = useState(false);
  const [timCham, dkCham] = [useDeferredValue(tim), useDeferredValue(dk)];
  const he = heDo(lop.he, duAn.heLamViec);
  const { dong, cot } = useMemo(() => lapBang(lop.doiTuong, lop.he, duAn.heLamViec), [lop.doiTuong, lop.he, duAn.heLamViec]);
  const coLoc = !!timCham.trim() || !!dkCham.cot;
  const daLoc = useMemo(() => (coLoc ? loc(dong, cot, timCham, dkCham.cot ? dkCham : null) : dong), [dong, cot, timCham, dkCham, coLoc]);
  const ds = useMemo(() => (sx ? sapXep(daLoc, sx.cot, sx.giam) : daLoc), [daLoc, sx]);
  const nhom = useMemo(() => (cotNhom ? thongKe(daLoc, cotNhom, cotTong || null) : []), [daLoc, cotNhom, cotTong]);
  // Vùng tự cắt: công thức diện tích theo đỉnh cho số sai (hình nơ = 0) → dò ở luồng nền và báo ngay cạnh tổng diện tích.
  const [hong, datHong] = useState<Set<string>>(new Set());
  const quaLon = lop.doiTuong.length > GIOI_HAN_DO;
  useEffect(() => {
    let con = true;
    datHong(new Set());
    const lam = async () => {
      const r: string[] = [];
      for (let i = 0; i < lop.doiTuong.length; i += DOT_DO) {
        r.push(...(await goiNen("vungHong", [lop.doiTuong.slice(i, i + DOT_DO)])));
        if (!con) return;
      }
      datHong(new Set(r));
    };
    const hen = quaLon ? 0 : window.setTimeout(() => void lam().catch(() => undefined), 60);
    return () => (clearTimeout(hen), void (con = false));
  }, [lop.doiTuong, quaLon]);
  const soHong = useMemo(() => (hong.size ? daLoc.filter((r) => hong.has(r.d.id)).length : 0), [daLoc, hong]);
  useEffect(() => datTrang(0), [timCham, dkCham, sx]);
  const moiCot = [...Object.keys(COT_TINH), ...cot];
  const tenMoiCot = [...Object.values(COT_TINH), ...tenCacCot(cot)];
  const soTrang = Math.max(1, Math.ceil(ds.length / TRANG)), tr = Math.min(trang, soTrang - 1);
  // Lớp nhiều đối tượng: đo diện tích từng đợt ngắn lúc rảnh, bảng hiện trước, tổng hiện sau.
  const [daDo, datDaDo] = useState<DongBang[] | null>(null);
  const doXong = dong.length <= DO_NGAY || daDo === dong || !!cotNhom;
  useEffect(() => {
    if (doXong) return;
    let i = 0, hen = 0;
    const lam = () => {
      for (const t = performance.now(); i < dong.length && performance.now() - t < 10; i++) void dong[i]!.dienTich;
      if (i < dong.length) hen = window.setTimeout(lam, 4);
      else datDaDo(dong);
    };
    hen = window.setTimeout(lam, 50);
    return () => clearTimeout(hen);
  }, [dong, doXong]);
  const tongDt = useMemo(() => (doXong ? daLoc.reduce((s, r) => s + (r.dienTich ?? 0), 0) : 0), [daLoc, doXong]);
  const ghiHong = soHong ? `CẢNH BÁO: ${soHong} vùng tự cắt/không hợp lệ, diện tích của các vùng này và tổng không đúng` : quaLon ? "Chưa dò vùng tự cắt; diện tích vùng tự cắt (nếu có) sẽ sai" : "";
  const moTaLoc = [tim.trim() && `tìm "${tim.trim()}"`, dk.cot && `${tenCot(dk.cot)} ${TEN_PHEP[dk.phep]}${dk.phep === "trong" || dk.phep === "co" ? "" : ` "${dk.gt}"`}`].filter(Boolean).join(", ");

  const ghi = async (viec: string, f: () => Promise<Uint8Array>, ten: string) => {
    try {
      const noi = await taiXuong(await f(), `${lop.ten.replace(/[\\/:*?"<>|]+/g, "_")}_${ten}.xlsx`, XLSX);
      if (noi) bao("thong-tin", `Đã xuất ${viec}: ${noi}`);
    } catch (e) {
      bao("loi", `Xuất ${viec} không thành công: ${thongDiepLoi(e)}`);
    }
  };
  const tachLop = () => {
    const l = taoLop(`${lop.ten} — lọc`, "ket-qua", lop.he, daLoc.map((r) => ({ ...r.d, id: taoId() })), duAn.lop.length);
    l.canhBao = [`Tách ${daLoc.length}/${dong.length} đối tượng từ lớp "${lop.ten}" theo điều kiện: ${moTaLoc}. Lớp gốc giữ nguyên.`];
    onThemLop([l], `Tách ${daLoc.length} đối tượng của lớp "${lop.ten}" ra lớp mới (${moTaLoc})`);
  };
  const toMau = () => {
    const { mauTheo, soGiaTri } = mauTheoTruong(dong, cotNhom);
    suaLop(lop.id, `Tô màu lớp "${lop.ten}" theo trường "${cotNhom}"`, (l) => ({ ...l, kieu: { ...l.kieu, mauTheo } }));
    if (soGiaTri > 12) bao("canh-bao", `Trường "${cotNhom}" có ${soGiaTri} giá trị: tô riêng 12 giá trị nhiều nhất, còn lại màu xám.`);
  };
  const ghiO = (r: DongBang, c: string, v: string) => {
    datSua(null);
    const cu = giaTri(r, c);
    if (v === String(cu)) return;
    // Cột đang là số thì giữ kiểu số; nhập chữ vào cột số vẫn cho nhưng báo rõ.
    const s = typeof cu === "number" ? sangSo(v) : null;
    if (typeof cu === "number" && s === null && v.trim()) bao("canh-bao", `"${v}" không phải số — ghi dạng chữ vào trường "${c}".`);
    const moi = s ?? v;
    suaLop(lop.id, `Sửa "${tenCot(c)}" đối tượng ${r.i + 1}: ${cu === "" ? "(trống)" : cu} → ${moi === "" ? "(trống)" : moi}`, (l) => ({ ...l, doiTuong: l.doiTuong.map((d) => (d.id !== r.d.id ? d : c === "@nhan" ? { ...d, nhan: String(moi) || undefined } : { ...d, thuocTinh: { ...d.thuocTinh, [c]: moi } })) }));
  };

  const trongTrang = Math.min(TRANG, Math.max(0, ds.length - tr * TRANG));
  const { soDong, moc } = useCuonDan(trongTrang, `${tr}|${timCham}|${dkCham.cot}${dkCham.phep}${dkCham.gt}|${sx?.cot}${sx?.giam}`);
  // việc khác trên màn hình (mở hộp, đổi lớp khác) không phải dựng lại các dòng
  const f = useRef({ ghiO, onChonDoiTuong });
  f.current = { ghiO, onChonDoiTuong };
  const dtChon = chon?.dtId;
  const cacDong = useMemo(
    () =>
      cotNhom ? null : ds.slice(tr * TRANG, tr * TRANG + soDong).map((r) => (
              <tr key={r.d.id} className={dtChon === r.d.id ? "chon" : ""} onClick={() => f.current.onChonDoiTuong({ lopId: lop.id, dtId: r.d.id })}>
                <td>{r.i + 1}</td>
                {moiCot.map((c) => {
                  const v = giaTri(r, c), tinh = c === "@dien-tich" || c === "@dai";
                  if (sua?.id === r.d.id && sua.cot === c)
                    return <td key={c}><input autoFocus defaultValue={String(v)} aria-label={`Sửa ${tenCot(c)}`} onClick={(e) => e.stopPropagation()} onBlur={(e) => f.current.ghiO(r, c, e.target.value)} onKeyDown={(e) => (e.key === "Enter" ? (e.target as HTMLInputElement).blur() : e.key === "Escape" ? datSua(null) : undefined)} /></td>;
                  return <td key={c} onDoubleClick={() => !tinh && datSua({ id: r.d.id, cot: c })} title={tinh ? "Phần mềm tính từ hình học" : "Bấm đúp để sửa"}>{tinh ? (v === "" ? "" : so(v as number)) : hienSo(v)}</td>;
                })}
              </tr>
                  )),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ds, tr, soDong, cot, sua, dtChon, cotNhom, lop.id],
  );

  return (
    <>
      {moCot && <HopCot duAn={duAn} lop={lop} cot={cot} dong={dong} daLoc={daLoc} coLoc={coLoc} soHong={soHong} suaLop={suaLop} bao={bao} onDong={() => datMoCot(false)} />}
      <div className="thanh-nho">
        <input type="search" placeholder="Tìm trong mọi trường" aria-label="Tìm trong mọi trường" value={tim} onChange={(e) => datTim(e.target.value)} data-truong="bang-tim" />
        <select aria-label="Lọc theo trường" value={dk.cot} onChange={(e) => datDk({ ...dk, cot: e.target.value })} data-truong="loc-cot">
          <option value="">Lọc theo trường…</option>
          {moiCot.map((c) => <option key={c} value={c}>{tenCot(c)}</option>)}
        </select>
        {dk.cot && (
          <>
            <select aria-label="Phép so sánh" value={dk.phep} onChange={(e) => datDk({ ...dk, phep: e.target.value as PhepLoc })} data-truong="loc-phep">
              {(Object.keys(TEN_PHEP) as PhepLoc[]).map((k) => <option key={k} value={k}>{TEN_PHEP[k]}</option>)}
            </select>
            {dk.phep !== "trong" && dk.phep !== "co" && <input aria-label="Giá trị lọc" placeholder="Giá trị" value={dk.gt} onChange={(e) => datDk({ ...dk, gt: e.target.value })} data-truong="loc-gt" />}
          </>
        )}
        {coLoc && <button className="nho" onClick={() => (datTim(""), datDk({ cot: "", phep: "=", gt: "" }))}>Bỏ lọc</button>}
        <span className="tt" data-dem-bang>
          {coLoc ? `${daLoc.length.toLocaleString("vi-VN")}/` : ""}{dong.length.toLocaleString("vi-VN")} đối tượng{!doXong && he ? " · đang cộng diện tích…" : tongDt > 0 ? ` · tổng ${chuDienTich(tongDt)}` : ""}{he ? ` · đo trên ${tenHe(he)}` : " · chưa đo được diện tích: lớp cần có hệ tọa độ, dự án cần Hệ làm việc phẳng"}
        </span>
        <span className="gian" />
        <button className="nho" onClick={() => datMoCot(true)} title="Thêm, tính cột; đặt nhãn bản đồ theo cột; nối Excel; đổi tên, xóa cột" data-nut="cot-nhan">Cột và nhãn…</button>
        <button className="nho" onClick={tachLop} disabled={!coLoc || !daLoc.length} title={coLoc ? "Tạo lớp mới từ các đối tượng đang lọc" : "Cần lọc hoặc tìm trước"} data-nut="tach-lop-loc">Tách thành lớp mới</button>
        <button className="nho" onClick={() => void ghi("bảng dữ liệu", async () => (await import("../loi/xuat/bao-cao")).xuatBangThuocTinh(lop.ten, tenHe(lop.he), moTaLoc, moiCot.map((c, i) => [c, tenMoiCot[i]!]), ds, ghiHong), "du-lieu")} data-nut="xuat-thuoc-tinh">Xuất Excel</button>
      </div>
      <div className="thanh-nho">
        <select aria-label="Thống kê theo trường" value={cotNhom} onChange={(e) => datCotNhom(e.target.value)} data-truong="tk-cot">
          <option value="">Thống kê theo trường…</option>
          {cot.map((c) => <option key={c} value={c}>{tenCot(c)}</option>)}
        </select>
        {cotNhom && (
          <>
            <select aria-label="Cộng thêm cột" value={cotTong} onChange={(e) => datCotTong(e.target.value)} data-truong="tk-tong">
              <option value="">Không cộng cột nào khác</option>
              {cot.filter((c) => c !== cotNhom).map((c) => <option key={c} value={c}>Cộng "{tenCot(c)}"</option>)}
            </select>
            <button className="nho" onClick={toMau} data-nut="to-mau-truong">Tô màu bản đồ theo trường này</button>
            <button className="nho" onClick={() => void ghi("thống kê", async () => (await import("../loi/xuat/bao-cao")).xuatThongKe(lop.ten, tenHe(he), moTaLoc, tenCot(cotNhom), cotTong ? tenCot(cotTong) : null, nhom, ghiHong), "thong-ke")} data-nut="xuat-thong-ke">Xuất thống kê</button>
            <button className="nho" onClick={() => datCotNhom("")}>Đóng thống kê</button>
          </>
        )}
        {lop.kieu.mauTheo && (
          <button className="nho" onClick={() => suaLop(lop.id, `Bỏ tô màu theo trường của lớp "${lop.ten}"`, (l) => ({ ...l, kieu: { ...l.kieu, mauTheo: undefined } }))}>Bỏ tô màu theo "{tenCot(lop.kieu.mauTheo.truong)}"</button>
        )}
        <span className="gian" />
        {soTrang > 1 && (
          <>
            <button className="nho" disabled={tr === 0} onClick={() => datTrang(tr - 1)} aria-label="Trang trước">‹</button>
            <span>Trang {tr + 1}/{soTrang}</span>
            <button className="nho" disabled={tr >= soTrang - 1} onClick={() => datTrang(tr + 1)} aria-label="Trang sau">›</button>
          </>
        )}
      </div>
      {(soHong > 0 || quaLon) && (
        <div className="ds-loi" data-bao-hong><div className="canh-bao">
          {soHong > 0
            ? `${soHong} vùng tự cắt / không hợp lệ: diện tích của các vùng này và tổng ở đây không đúng. Chạy "Kiểm tra lỗi hình" rồi "Tạo lớp đã sửa" trước khi dùng số liệu.`
            : `Lớp trên ${GIOI_HAN_DO.toLocaleString("vi-VN")} đối tượng chưa được dò vùng tự cắt; diện tích vùng tự cắt (nếu có) sẽ sai — chạy "Kiểm tra lỗi hình" trước khi dùng số liệu.`}
        </div></div>
      )}
      {cotNhom && (
        <table className="bang" data-bang="thong-ke">
          <thead><tr><th>{tenCot(cotNhom)}</th><th>Số đối tượng</th><th>Diện tích (m²)</th><th>Diện tích (ha)</th><th>Tỷ lệ</th><th>Chu vi / dài (m)</th>{cotTong && <th>Tổng "{tenCot(cotTong)}"</th>}</tr></thead>
          <tbody>
            {nhom.slice(0, 500).map((n) => (
              <tr key={n.gt} onClick={() => (datDk(n.gt === "" ? { cot: cotNhom, phep: "trong", gt: "" } : { cot: cotNhom, phep: "=", gt: n.gt }), datCotNhom(""))} title="Bấm để lọc các đối tượng của nhóm này">
                <td>{lop.kieu.mauTheo?.truong === cotNhom && <span className="o-mau" style={{ background: lop.kieu.mauTheo.bang[n.gt] ?? lop.kieu.mauTheo.khac }} />} {n.gt || "(trống)"}</td>
                <td>{n.so.toLocaleString("vi-VN")}</td><td>{so(n.dienTich)}</td><td>{so(n.dienTich / 10000, 4)}</td>
                <td>{tongDt ? `${so((n.dienTich / tongDt) * 100)}%` : `${so((n.so / daLoc.length) * 100)}%`}</td><td>{so(n.dai)}</td>
                {cotTong && <td>{so(n.tong, 4)}{n.thieu ? ` (${n.thieu} ô không phải số)` : ""}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {nhom.length > 500 && <div className="tt">Hiển thị 500/{nhom.length} nhóm — bản Excel có đủ.</div>}
      {!cotNhom && (
        <table className="bang" data-bang="du-lieu">
          <thead>
            <tr>
              <th>#</th>
              {moiCot.map((c, i) => (
                <th key={c} aria-sort={sx?.cot === c ? (sx.giam ? "descending" : "ascending") : "none"}>
                  <button className="tieu-de-cot" onClick={() => datSx(sx?.cot !== c ? { cot: c, giam: false } : sx.giam ? null : { cot: c, giam: true })} title={`Bấm để sắp xếp${tenCot(c) !== c && !c.startsWith("@") ? ` (tên trường gốc: ${c})` : ""}`}>{tenMoiCot[i]}{sx?.cot === c ? (sx.giam ? " ▼" : " ▲") : ""}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cacDong}
            {soDong < trongTrang && <tr ref={moc} className="moc-cuon" key={`moc-${soDong}`}><td colSpan={moiCot.length + 1} /></tr>}
          </tbody>
        </table>
      )}
      {!daLoc.length && <div className="trong tt">Không có đối tượng nào khớp điều kiện lọc.</div>}
    </>
  );
}
