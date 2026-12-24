/** Vẽ thửa trên ảnh vệ tinh hoặc lấy hình vẽ từ Google My Maps, Google Earth, rồi xuất tọa độ, bản vẽ như số liệu đo. */
import { useEffect, useMemo, useRef, useState } from "react";
import { heDo } from "../loi/bang-thuoc-tinh";
import { hamDoi, laHeDiaLy, type HeToaDo } from "../loi/he-toa-do";
import { doiToaDo, type DuAn } from "../loi/kieu";
import { duongThanhVung } from "../loi/phan-tich/xu-ly";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { chuNguon, coChuGoiY, lapBangDo, type DangTep } from "../loi/xuat/toa-do-thua";
import { goiNen } from "../nen/may-nen";
import { ghiWkt } from "../loi/wkt";
import { khungAnh, rongAnhNen, tepJgw, veRanhLenAnh, type AnhExcel, type Khung } from "../loi/xuat/anh-thua";
import { chonThuMucGhi, laBanCai, taiXuong } from "../tai-xuong";
import { canvasSangTep } from "./anh-nen-in";
import { ChonNguonAnh, nguonMacDinh, taiAnhVeTinh, type AnhTai, type MaNguon, type TinhTrangAnh } from "./anh-ve-tinh";
import { ChonHe } from "./ChonHe";
import { Hop } from "./Hop";

const TOI_DA = 1000;
/** Nhiều thửa hơn số này thì Excel chỉ có ảnh chung. */
const TOI_DA_ANH = 30, RONG_ANH = 1600;
type KieuAnh = "excel" | "ranh" | "cad";
const DANG: [DangTep, string, string][] = [
  ["xlsx", "Excel", "Bảng tọa độ, cạnh, phương vị, diện tích từng thửa"], ["txt", "TXT", "Tên mốc, X, Y, thửa; cách nhau bằng tab, không có dòng tiêu đề"], ["csv", "CSV", "Tên mốc, X, Y, thửa; có dòng tiêu đề"],
  ["dgn", "DGN", "MicroStation V7"], ["dwg", "DWG", "AutoCAD 2000 trở lên"], ["dxf", "DXF", "AutoCAD, phần mềm đo vẽ khác"], ["kml", "KML", "Google Earth, Google My Maps"], ["kmz", "KMZ", "KML nén"],
];
const MIME: Record<DangTep, string> = { xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", txt: "text/plain", csv: "text/csv", dgn: "application/octet-stream", dwg: "application/acad", dxf: "application/dxf", kml: "application/vnd.google-earth.kml+xml", kmz: "application/vnd.google-earth.kmz" };
const prj = (h: HeToaDo) => { const w = ghiWkt(h); return w && !w.startsWith("EPSG:") ? w : null; };
const so = (v: number, le: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: le, maximumFractionDigits: le });

export function HopToaDoThua({ anhVt, duAn, heNho, onNhoHe, lopChon, bao, onVe, onMoTep, onDoiTen, onSoDo, onDong }: { anhVt: TinhTrangAnh; duAn: DuAn; heNho: HeToaDo | null; onNhoHe(h: HeToaDo): void; lopChon: string | null; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onVe(lopId: string | null): void; onMoTep(f: File[]): void; onDoiTen(lopId: string, dtId: string, ten: string): void; onSoDo(lopId: string, ghiChu: string, anh: boolean): void; onDong(): void }) {
  const ds = useMemo(() => duAn.lop.filter((l) => !l.anh && l.he && l.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong")), [duAn.lop]);
  const [lopId, datLopId] = useState(() => (ds.find((l) => l.id === lopChon) ?? ds.filter((l) => l.nguon === "ve").pop() ?? ds[ds.length - 1])?.id ?? ""), lop = ds.find((l) => l.id === lopId);
  const [he, datHe] = useState<HeToaDo | null>(() => heNho ?? (lop ? heDo(lop.he, duAn.heLamViec) : null));
  const [bo, datBo] = useState<Set<string>>(new Set());
  const [tienTo, datTienTo] = useState(""), [le, datLe] = useState<2 | 3>(3), [co, datCo] = useState("");
  const [dang, datDang] = useState<Set<DangTep>>(new Set(["xlsx", "dgn"]));
  const [hong, datHong] = useState<Set<string>>(new Set());
  const [ban, datBan] = useState(false), [loi, datLoi] = useState("");
  const [coAnh, datCoAnh] = useState(false), [kieuAnh, datKieuAnh] = useState<Set<KieuAnh>>(new Set(["excel", "ranh"])), [nguonAnh, datNguonAnh] = useState<MaNguon>(() => nguonMacDinh(anhVt));
  const [xemAnh, datXemAnh] = useState<{ url?: string; dang?: boolean; loi?: string }>({}), [tienDo, datTienDo] = useState("");
  const oTep = useRef<HTMLInputElement>(null);
  const phang = !!he && !laHeDiaLy(he);
  const { vung, ho } = useMemo(() => {
    if (!lop?.he || !he || !phang || lop.doiTuong.length > 20000) return { vung: [], ho: 0 };
    const f = hamDoi(lop.he, he), goc = lop.doiTuong.map((d) => doiToaDo(d, f)), v = duongThanhVung(goc, 0.01).doiTuong;
    let n = 0;
    return { vung: v.map((d, i) => ({ ...d, id: goc[i]!.id, nhan: d.nhan?.trim() || (d.loai === "vung" ? `Thửa ${++n}` : d.nhan) })).filter((d) => d.loai === "vung"), ho: v.filter((d) => d.loai === "duong").length };
  }, [lop, he, phang]);
  useEffect(() => { let song = true; datHong(new Set()); if (vung.length) goiNen("vungHong", [vung]).then((x) => song && datHong(new Set(x)), () => undefined); return () => { song = false; }; }, [vung]);
  const chon = useMemo(() => vung.filter((d) => !bo.has(d.id)), [vung, bo]);
  const nguon = lop ? chuNguon(lop.nguon, lop.tenTep) : "";
  const bang = useMemo(() => (he && phang && chon.length && chon.length <= TOI_DA ? lapBangDo(chon, { he, tienTo: tienTo.trim(), le, nguon, duAn: duAn.ten }) : null), [chon, he, phang, tienTo, le, nguon, duAn.ten]);
  const coGoiY = bang ? coChuGoiY(bang) : 2, coChu = co.trim() ? Number(co.replace(",", ".")) : coGoiY;
  const xau = chon.filter((d) => hong.has(d.id));
  const ly = !lop ? "" : !phang ? "Chọn hệ tọa độ phẳng để có X, Y bằng mét." : lop.doiTuong.length > 20000 ? "Lớp quá lớn: tách các thửa cần xuất ra lớp riêng." : !vung.length ? "Lớp không có vùng khép kín." : !chon.length ? "Chọn ít nhất một thửa." : chon.length > TOI_DA ? `Mỗi lần tối đa ${TOI_DA} thửa.` : xau.length ? `Ranh tự cắt: ${xau.slice(0, 3).map((d) => d.nhan).join(", ")}. Sửa đỉnh hoặc bỏ tích thửa này.` : !(coChu > 0) ? "Cỡ chữ không hợp lệ." : !dang.size && !(coAnh && (kieuAnh.has("ranh") || kieuAnh.has("cad"))) ? "Chọn ít nhất một định dạng." : "";
  const soTep = dang.size + (coAnh ? (kieuAnh.has("ranh") ? 1 : 0) + (kieuAnh.has("cad") ? (he && prj(he) ? 3 : 2) : 0) : 0);
  const khungChung = useMemo(() => (bang ? khungAnh(bang) : null), [bang]);
  const heSoDo = lop ? heDo(lop.he, duAn.heLamViec) : null;
  const doiLop = (id: string) => { const l = ds.find((x) => x.id === id); datLopId(id); datBo(new Set()); if (l && !he) datHe(heDo(l.he, duAn.heLamViec)); };

  /** Ảnh có ranh thửa, tên mốc, thước và dòng ghi nguồn phía dưới. */
  const anhCoRanh = (t: AnhTai, k: Khung, chinh?: number): HTMLCanvasElement => {
    const { width: W, height: H } = t.canvas, c = document.createElement("canvas"), g = c.getContext("2d")!, co = W / 80, dong = [t.nguon, `${bang!.nguon}.`];
    c.width = W;
    c.height = H + Math.round(co * 1.5 * (dong.length + 0.5));
    g.fillStyle = "#fff";
    g.fillRect(0, 0, W, c.height);
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    g.drawImage(t.canvas, 0, 0);
    veRanhLenAnh(g, W, H, k, bang!, chinh);
    g.restore();
    g.fillStyle = "#222";
    g.textAlign = "left";
    g.textBaseline = "top";
    g.font = `${co}px "Be Vietnam Pro", Arial, sans-serif`;
    dong.forEach((s, i) => g.fillText(s, co * 0.6, H + co * (0.5 + 1.5 * i), W - co * 1.2));
    return c;
  };
  useEffect(() => {
    if (!coAnh || !bang || !khungChung) return void datXemAnh({});
    let song = true;
    datXemAnh((x) => ({ ...x, dang: true }));
    const t = setTimeout(() => {
      taiAnhVeTinh(khungChung, bang.he, 900, nguonAnh, anhVt).then((a) => song && datXemAnh({ url: anhCoRanh(a, khungChung).toDataURL("image/jpeg", 0.85), ...(a.canhBao ? { loi: a.canhBao } : {}) }), (e) => song && datXemAnh({ loi: thongDiepLoi(e) }));
    }, 400);
    return () => { song = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coAnh, bang, khungChung, nguonAnh]);

  /** Các tệp ảnh rời và ảnh đưa vào Excel. */
  const lapAnh = async (goc: string): Promise<{ excel: AnhExcel[]; tep: { ten: string; u8: Uint8Array; mime: string }[]; canhBao: string[] }> => {
    const ra = { excel: [] as AnhExcel[], tep: [] as { ten: string; u8: Uint8Array; mime: string }[], canhBao: new Set<string>() }, b = bang!, chung = khungChung!;
    const lay = async (k: Khung, px: number, t: string) => { const a = await taiAnhVeTinh(k, b.he, px, nguonAnh, anhVt, (s) => datTienDo(`${t}: ${s}`)); if (a.canhBao) ra.canhBao.add(a.canhBao); return a; };
    const excel = kieuAnh.has("excel") && dang.has("xlsx");
    if (excel || kieuAnh.has("ranh")) {
      const c = anhCoRanh(await lay(chung, RONG_ANH, "Ảnh khu đất"), chung), u8 = await canvasSangTep(c, "image/jpeg");
      if (kieuAnh.has("ranh")) ra.tep.push({ ten: `${goc}_anh-ve-tinh.jpg`, u8, mime: "image/jpeg" });
      if (excel) ra.excel.push({ ten: b.thua.length === 1 ? b.thua[0]!.ten : `Toàn khu: ${b.thua.length} thửa`, jpg: u8, rong: c.width, cao: c.height, ghiChu: `Khung ảnh: X ${chung[1].toFixed(2)} đến ${chung[3].toFixed(2)}, Y ${chung[0].toFixed(2)} đến ${chung[2].toFixed(2)} (m).` });
    }
    if (excel && b.thua.length > 1 && b.thua.length <= TOI_DA_ANH) for (let i = 0; i < b.thua.length; i++) {
      const k = khungAnh(b, i), c = anhCoRanh(await lay(k, 1200, `Ảnh thửa ${i + 1}/${b.thua.length}`), k, i);
      ra.excel.push({ ten: b.thua[i]!.ten, jpg: await canvasSangTep(c, "image/jpeg"), rong: c.width, cao: c.height, ghiChu: `Diện tích ${so(b.thua[i]!.dienTich, 1)} m², chu vi ${so(b.thua[i]!.chuVi, 2)} m.` });
    }
    if (kieuAnh.has("cad")) {
      const px = rongAnhNen(chung), a = await lay(chung, px, "Ảnh nền bản vẽ"), g = a.canvas.getContext("2d")!, co = Math.max(11, px / 110), wkt = prj(b.he), ten = `${goc}_anh-nen`;
      // ảnh nền không vẽ ranh, chỉ ghi nguồn ở góc
      g.font = `${co}px "Be Vietnam Pro", Arial, sans-serif`;
      g.lineWidth = co / 4;
      g.strokeStyle = "rgba(0,0,0,.8)";
      g.strokeText(a.nguon, co / 2, a.canvas.height - co / 2);
      g.fillStyle = "#fff";
      g.fillText(a.nguon, co / 2, a.canvas.height - co / 2);
      ra.tep.push({ ten: `${ten}.jpg`, u8: await canvasSangTep(a.canvas, "image/jpeg"), mime: "image/jpeg" }, { ten: `${ten}.jgw`, u8: new TextEncoder().encode(tepJgw(chung, px)), mime: "text/plain" });
      if (wkt) ra.tep.push({ ten: `${ten}.prj`, u8: new TextEncoder().encode(wkt), mime: "text/plain" });
    }
    return { ...ra, canhBao: [...ra.canhBao] };
  };

  const xuat = async () => {
    if (!bang) return;
    datLoi("");
    datBan(true);
    const da: string[] = [];
    try {
      const goc = `Toa-do-thua_${chon.length === 1 ? bang.thua[0]!.ten : duAn.ten}`.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 90);
      const ks = DANG.map(([k]) => k).filter((k) => dang.has(k)), tenTep = [...ks.map((k) => `${goc}.${k}`), ...(coAnh && kieuAnh.has("ranh") ? [`${goc}_anh-ve-tinh.jpg`] : []), ...(coAnh && kieuAnh.has("cad") ? ["jpg", "jgw", ...(prj(bang.he) ? ["prj"] : [])].map((d) => `${goc}_anh-nen.${d}`) : [])];
      // bản cài, nhiều tệp: chọn thư mục một lần
      const tm = tenTep.length > 1 && laBanCai() ? await chonThuMucGhi("Chọn thư mục lưu tệp tọa độ") : "khong-ho-tro";
      if (tm === null) return;
      if (tm !== "khong-ho-tro") {
        const trung = tenTep.filter((t) => tm.daCo.some((x) => x.toLowerCase() === t.toLowerCase()));
        if (trung.length && !window.confirm(`Thư mục đã có ${trung.join(", ")}. Ghi đè?`)) return;
      }
      const anh = coAnh ? await lapAnh(goc) : { excel: [], tep: [], canhBao: [] };
      datTienDo("");
      if (tm !== "khong-ho-tro") {
        for (const k of ks) await tm.ghi(await goiNen("doThua", [k, bang, chon, coChu, anh.excel]), `${goc}.${k}`, true), da.push(`${goc}.${k}`);
        for (const t of anh.tep) await tm.ghi(t.u8, t.ten, true), da.push(t.ten);
        da.push(`thư mục ${tm.ten}`);
      } else {
        const viec = [...ks.map((k) => async () => taiXuong(await goiNen("doThua", [k, bang, chon, coChu, anh.excel]), `${goc}.${k}`, MIME[k])), ...anh.tep.map((t) => async () => taiXuong(t.u8, t.ten, t.mime))];
        for (const v of viec) {
          const noi = await v();
          if (!noi) break; // bấm Hủy ở hộp chọn nơi lưu
          da.push(noi);
        }
      }
      anh.canhBao.forEach((s) => bao("canh-bao", s));
      if (da.length) bao("thong-tin", `Đã xuất tọa độ ${chon.length} thửa, ${bang.moc.length} mốc: ${da.join("; ")}`);
    } catch (e) {
      datLoi(`${da.length ? `Đã xuất ${da.length} tệp, sau đó lỗi: ` : ""}${thongDiepLoi(e)}`);
    } finally {
      datTienDo("");
      datBan(false);
    }
  };

  return (
    <Hop tieuDe="Vẽ thửa, xuất tọa độ" rong={1080} onDong={onDong}
      chan={<>{tienDo && <span className="tt"><span className="quay" aria-hidden /> {tienDo}</span>}{(loi || ly) && <span className="loi">{loi || ly}</span>}<button onClick={onDong}>Đóng</button>
        {vung.length > 0 && <button onClick={() => onSoDo(lopId, nguon, coAnh)} disabled={!heSoDo} data-nut="tdt-so-do" title={heSoDo ? "Mở Sơ đồ khu đất để in bản vẽ có khung tên" : "Chọn Hệ làm việc của dự án ở bảng bên trái trước khi in sơ đồ"}>In sơ đồ (PDF, Word)</button>}
        {lop && <button className="chinh" disabled={!!ly || ban || !bang} onClick={() => void xuat()} data-nut="tdt-xuat">{ban ? "Đang xuất…" : `Xuất ${soTep} tệp`}</button>}</>}>
      <div className="luoi-2 tdt">
        <div className="cot">
          <fieldset>
            <legend>1. Vẽ thửa</legend>
            <button className={ds.length ? "" : "chinh"} onClick={() => onVe(lop?.nguon === "ve" ? lop.id : null)} data-nut="tdt-ve">{lop?.nguon === "ve" ? "Vẽ thêm thửa trên ảnh vệ tinh" : "Vẽ thửa trên ảnh vệ tinh"}</button>
            <button onClick={() => oTep.current?.click()} data-nut="tdt-mo">Mở hình vẽ từ Google (KML, KMZ)</button>
            <input ref={oTep} type="file" hidden accept=".kml,.kmz" multiple onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) onMoTep(f); }} data-tep="tdt" />
            <details><summary>Cách vẽ trên Google Maps</summary>
              <ol><li>Mở Google My Maps (google.com/mymaps), tạo bản đồ mới, chọn nền Vệ tinh.</li><li>Bấm <b>Vẽ đường</b>, chọn thêm đường hoặc hình dạng, bấm từng góc thửa rồi bấm lại góc đầu để khép kín. Đặt tên là số thửa.</li><li>Mở menu ba chấm cạnh tên bản đồ, chọn <b>Xuất sang KML/KMZ</b>, tích ô xuất KML thay cho KMZ, tải về.</li><li>Bấm <b>Mở hình vẽ từ Google</b> ở trên và chọn tệp vừa tải.</li></ol>
              <p className="tt">Google Earth Pro: dùng công cụ Đa giác, sau đó bấm chuột phải vào hình, chọn lưu địa điểm thành tệp KML.</p></details>
          </fieldset>
          {lop && <fieldset>
            <legend>2. Thửa cần xuất{vung.length ? ` (${chon.length}/${vung.length})` : ""}</legend>
            <label>Lớp<select value={lopId} onChange={(e) => doiLop(e.target.value)} data-truong="tdt-lop">{ds.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length.toLocaleString("vi-VN")})</option>)}</select></label>
            {!phang && <p className="tt" data-tdt-cho-he>Chọn hệ tọa độ ở mục 3 để hiện danh sách thửa và diện tích.</p>}
            {vung.length > 0 && <div className="xem-truoc" style={{ maxHeight: "36vh" }}><table data-tdt-thua={vung.length}>
              <thead><tr><th><input type="checkbox" checked={!bo.size} onChange={() => datBo(bo.size ? new Set() : new Set(vung.map((d) => d.id)))} aria-label="Chọn tất cả thửa" /></th><th>Tên thửa</th><th>Số mốc</th><th>Diện tích (m²)</th></tr></thead>
              <tbody>{vung.slice(0, 300).map((d) => { const t = bang?.thua[chon.indexOf(d)]; return <tr key={d.id}><td><input type="checkbox" checked={!bo.has(d.id)} onChange={(e) => datBo((b) => { const n = new Set(b); if (e.target.checked) n.delete(d.id); else n.add(d.id); return n; })} aria-label={`Chọn ${d.nhan}`} /></td><td><input value={d.nhan ?? ""} onChange={(e) => onDoiTen(lopId, d.id, e.target.value)} aria-label={`Tên thửa ${d.nhan}`} data-tdt-ten={d.nhan} /></td><td className="so">{t ? t.vanh.reduce((s, v) => s + v.canh.length, 0) : ""}</td><td className="so">{hong.has(d.id) ? <span className="loi">Ranh tự cắt</span> : t ? so(t.dienTich, 1) : ""}</td></tr>; })}</tbody></table>
              {vung.length > 300 && <p className="tt">Hiện 300 thửa đầu trong {vung.length.toLocaleString("vi-VN")} thửa.</p>}</div>}
            {ho > 0 && <p className="canh-bao">{ho} đường chưa khép kín không được xuất. Điểm cuối phải trùng điểm đầu.</p>}
          </fieldset>}
        </div>
        {lop && <div className="cot">
          <fieldset>
            <legend>3. Hệ tọa độ, cách ghi</legend>
            <ChonHe key={lopId} giaTri={he} onDoi={(h) => { datHe(h); if (h) onNhoHe(h); }} choPhepTrong={false} nhan="Xuất theo hệ" />
            <div className="luoi-2"><label>Chữ đứng trước số mốc<input value={tienTo} onChange={(e) => datTienTo(e.target.value.slice(0, 8))} placeholder="Ví dụ: M" data-truong="tdt-tien-to" /></label>
              <label>Số lẻ của X, Y<select value={le} onChange={(e) => datLe(Number(e.target.value) as 2 | 3)} data-truong="tdt-le"><option value={3}>3 (mm)</option><option value={2}>2 (cm)</option></select></label></div>
          </fieldset>
          <fieldset>
            <legend>4. Tệp xuất</legend>
            <div className="tdt-dang">{DANG.map(([k, t, m]) => <label key={k} className="chk" title={m}><input type="checkbox" checked={dang.has(k)} onChange={(e) => datDang((d) => { const n = new Set(d); if (e.target.checked) n.add(k); else n.delete(k); return n; })} data-dang={k} /> <span><b>{t}</b> <small>{m}</small></span></label>)}</div>
            {(["dgn", "dwg", "dxf"] as const).some((k) => dang.has(k)) && <label>Cỡ chữ trên bản vẽ (m)<input value={co} onChange={(e) => datCo(e.target.value)} placeholder={`Tự chọn: ${so(coGoiY, 1)}`} inputMode="decimal" data-truong="tdt-co-chu" /></label>}
          </fieldset>
          <fieldset data-tdt-anh>
            <legend>5. Ảnh vệ tinh</legend>
            <label className="chk"><input type="checkbox" checked={coAnh} onChange={(e) => datCoAnh(e.target.checked)} data-truong="tdt-co-anh" /> <span>Kèm ảnh vệ tinh của thửa</span></label>
            {coAnh && <>
              <ChonNguonAnh tt={anhVt} giaTri={nguonAnh} onDoi={datNguonAnh} />
              <div className="tdt-dang">{([["excel", "Trong Excel", !dang.has("xlsx") ? "Cần tích Excel ở mục 4" : chon.length > TOI_DA_ANH ? `Một ảnh chung (trên ${TOI_DA_ANH} thửa không làm ảnh từng thửa)` : chon.length > 1 ? "Ảnh chung và ảnh từng thửa" : "Thêm trang Ảnh vệ tinh"], ["ranh", "Ảnh JPG có ranh thửa", "Để chèn vào Word, gửi kèm"], ["cad", "Ảnh nền cho bản vẽ", "JPG kèm JGW, đúng tọa độ, không vẽ ranh"]] as const).map(([k, t, m]) => <label key={k} className="chk"><input type="checkbox" checked={kieuAnh.has(k)} disabled={k === "excel" && !dang.has("xlsx")} onChange={(e) => datKieuAnh((d) => { const n = new Set(d); if (e.target.checked) n.add(k); else n.delete(k); return n; })} data-kieu-anh={k} /> <span><b>{t}</b> <small>{m}</small></span></label>)}</div>
              {xemAnh.url && <img className={`tdt-xem-anh${xemAnh.dang ? " cho" : ""}`} src={xemAnh.url} alt="Xem trước ảnh vệ tinh có ranh thửa" data-tdt-xem-anh />}
              {xemAnh.dang && <p className="tt"><span className="quay" aria-hidden /> Đang tải ảnh…</p>}
              {xemAnh.loi && !xemAnh.dang && <p className="canh-bao">{xemAnh.loi}</p>}
              {kieuAnh.has("cad") && khungChung && <p className="tt" data-tdt-chen>MicroStation, QGIS đọc tệp JGW để đặt ảnh đúng chỗ. AutoCAD bản thường không đọc JGW: chèn ảnh bằng lệnh IMAGEATTACH tại góc dưới bên trái {khungChung[0].toFixed(3)},{khungChung[1].toFixed(3)} với tỷ lệ {(khungChung[2] - khungChung[0]).toFixed(3)}.</p>}
            </>}
          </fieldset>
          {bang && <fieldset>
            <legend>Xem trước: {bang.moc.length} mốc, {so(bang.thua.reduce((s, t) => s + t.dienTich, 0), 1)} m²</legend>
            <div className="xem-truoc" style={{ maxHeight: "24vh" }}><table data-tdt-moc={bang.moc.length}><thead><tr><th>Mốc</th><th>X (Bắc)</th><th>Y (Đông)</th><th>Thửa</th></tr></thead>
              <tbody>{bang.moc.slice(0, 100).map((m) => <tr key={m.ten}><td>{m.ten}</td><td className="so">{m.p[1].toFixed(le)}</td><td className="so">{m.p[0].toFixed(le)}</td><td>{m.thua.join("; ")}</td></tr>)}</tbody></table>
              {bang.moc.length > 100 && <p className="tt">Hiện 100 mốc đầu.</p>}</div>
          </fieldset>}
          <p className="canh-bao" data-tdt-nguon>{nguon}. Dòng này được ghi trong Excel, bản vẽ và KML.</p>
          {(lop.nguon === "ve" || lop.nguon === "kml" || lop.nguon === "kmz") && <p className="tt">Ảnh vệ tinh có thể lệch vài mét so với thực địa. Dùng để khảo sát sơ bộ, lập phương án; không dùng thay trích đo địa chính, cắm mốc hoặc cấp Giấy chứng nhận.</p>}
        </div>}
      </div>
    </Hop>
  );
}
