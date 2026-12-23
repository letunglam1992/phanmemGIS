/** Vẽ thửa trên ảnh vệ tinh hoặc lấy hình vẽ từ Google My Maps, Google Earth, rồi xuất tọa độ, bản vẽ như số liệu đo. */
import { useEffect, useMemo, useRef, useState } from "react";
import { heDo } from "../loi/bang-thuoc-tinh";
import { hamDoi, laHeDiaLy, type HeToaDo } from "../loi/he-toa-do";
import { doiToaDo, type DuAn } from "../loi/kieu";
import { duongThanhVung } from "../loi/phan-tich/xu-ly";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { chuNguon, coChuGoiY, lapBangDo, type DangTep } from "../loi/xuat/toa-do-thua";
import { goiNen } from "../nen/may-nen";
import { chonThuMucGhi, laBanCai, taiXuong } from "../tai-xuong";
import { ChonHe } from "./ChonHe";
import { Hop } from "./Hop";

const TOI_DA = 1000;
const DANG: [DangTep, string, string][] = [
  ["xlsx", "Excel", "Bảng tọa độ, cạnh, phương vị, diện tích từng thửa"], ["txt", "TXT", "Tên mốc, X, Y, thửa; cách nhau bằng tab, không có dòng tiêu đề"], ["csv", "CSV", "Tên mốc, X, Y, thửa; có dòng tiêu đề"],
  ["dgn", "DGN", "MicroStation V7"], ["dwg", "DWG", "AutoCAD 2000 trở lên"], ["dxf", "DXF", "AutoCAD, phần mềm đo vẽ khác"], ["kml", "KML", "Google Earth, Google My Maps"], ["kmz", "KMZ", "KML nén"],
];
const MIME: Record<DangTep, string> = { xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", txt: "text/plain", csv: "text/csv", dgn: "application/octet-stream", dwg: "application/acad", dxf: "application/dxf", kml: "application/vnd.google-earth.kml+xml", kmz: "application/vnd.google-earth.kmz" };
const so = (v: number, le: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: le, maximumFractionDigits: le });

export function HopToaDoThua({ duAn, heNho, onNhoHe, lopChon, bao, onVe, onMoTep, onDoiTen, onSoDo, onDong }: { duAn: DuAn; heNho: HeToaDo | null; onNhoHe(h: HeToaDo): void; lopChon: string | null; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onVe(lopId: string | null): void; onMoTep(f: File[]): void; onDoiTen(lopId: string, dtId: string, ten: string): void; onSoDo(lopId: string, ghiChu: string): void; onDong(): void }) {
  const ds = useMemo(() => duAn.lop.filter((l) => !l.anh && l.he && l.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong")), [duAn.lop]);
  const [lopId, datLopId] = useState(() => (ds.find((l) => l.id === lopChon) ?? ds.filter((l) => l.nguon === "ve").pop() ?? ds[ds.length - 1])?.id ?? ""), lop = ds.find((l) => l.id === lopId);
  const [he, datHe] = useState<HeToaDo | null>(() => heNho ?? (lop ? heDo(lop.he, duAn.heLamViec) : null));
  const [bo, datBo] = useState<Set<string>>(new Set());
  const [tienTo, datTienTo] = useState(""), [le, datLe] = useState<2 | 3>(3), [co, datCo] = useState("");
  const [dang, datDang] = useState<Set<DangTep>>(new Set(["xlsx", "dgn"]));
  const [hong, datHong] = useState<Set<string>>(new Set());
  const [ban, datBan] = useState(false), [loi, datLoi] = useState("");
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
  const ly = !lop ? "" : !phang ? "Chọn hệ tọa độ phẳng để có X, Y bằng mét." : lop.doiTuong.length > 20000 ? "Lớp quá lớn: tách các thửa cần xuất ra lớp riêng." : !vung.length ? "Lớp không có vùng khép kín." : !chon.length ? "Chọn ít nhất một thửa." : chon.length > TOI_DA ? `Mỗi lần tối đa ${TOI_DA} thửa.` : xau.length ? `Ranh tự cắt: ${xau.slice(0, 3).map((d) => d.nhan).join(", ")}. Sửa đỉnh hoặc bỏ tích thửa này.` : !(coChu > 0) ? "Cỡ chữ không hợp lệ." : !dang.size ? "Chọn ít nhất một định dạng." : "";
  const heSoDo = lop ? heDo(lop.he, duAn.heLamViec) : null;
  const doiLop = (id: string) => { const l = ds.find((x) => x.id === id); datLopId(id); datBo(new Set()); if (l && !he) datHe(heDo(l.he, duAn.heLamViec)); };

  const xuat = async () => {
    if (!bang) return;
    datLoi("");
    datBan(true);
    const da: string[] = [];
    try {
      const goc = `Toa-do-thua_${chon.length === 1 ? bang.thua[0]!.ten : duAn.ten}`.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 90);
      const ks = DANG.map(([k]) => k).filter((k) => dang.has(k));
      // bản cài, nhiều tệp: chọn thư mục một lần
      const tm = ks.length > 1 && laBanCai() ? await chonThuMucGhi("Chọn thư mục lưu tệp tọa độ") : "khong-ho-tro";
      if (tm === null) return;
      if (tm !== "khong-ho-tro") {
        const trung = ks.map((k) => `${goc}.${k}`).filter((t) => tm.daCo.some((x) => x.toLowerCase() === t.toLowerCase()));
        if (trung.length && !window.confirm(`Thư mục đã có ${trung.join(", ")}. Ghi đè?`)) return;
        for (const k of ks) await tm.ghi(await goiNen("doThua", [k, bang, chon, coChu]), `${goc}.${k}`, true), da.push(`${goc}.${k}`);
        da.push(`thư mục ${tm.ten}`);
      } else for (const k of ks) {
        const noi = await taiXuong(await goiNen("doThua", [k, bang, chon, coChu]), `${goc}.${k}`, MIME[k]);
        if (!noi) break; // bấm Hủy ở hộp chọn nơi lưu
        da.push(noi);
      }
      if (da.length) bao("thong-tin", `Đã xuất tọa độ ${chon.length} thửa, ${bang.moc.length} mốc: ${da.join("; ")}`);
    } catch (e) {
      datLoi(`${da.length ? `Đã xuất ${da.length} tệp, sau đó lỗi: ` : ""}${thongDiepLoi(e)}`);
    } finally {
      datBan(false);
    }
  };

  return (
    <Hop tieuDe="Vẽ thửa, xuất tọa độ" rong={1080} onDong={onDong}
      chan={<>{(loi || ly) && <span className="loi">{loi || ly}</span>}<button onClick={onDong}>Đóng</button>
        {vung.length > 0 && <button onClick={() => onSoDo(lopId, nguon)} disabled={!heSoDo} data-nut="tdt-so-do" title={heSoDo ? "Mở Sơ đồ khu đất để in bản vẽ có khung tên" : "Chọn Hệ làm việc của dự án ở bảng bên trái trước khi in sơ đồ"}>In sơ đồ (PDF, Word)</button>}
        {lop && <button className="chinh" disabled={!!ly || ban || !bang} onClick={() => void xuat()} data-nut="tdt-xuat">{ban ? "Đang xuất…" : `Xuất ${dang.size} tệp`}</button>}</>}>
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
