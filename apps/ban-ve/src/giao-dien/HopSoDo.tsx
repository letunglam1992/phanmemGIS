/** Sơ đồ khu đất: chọn một hay nhiều thửa, xem trước, xuất PDF hoặc Word (mỗi thửa một trang). */
import { useEffect, useMemo, useRef, useState } from "react";
import { heDo, sangSo } from "../loi/bang-thuoc-tinh";
import { goiYCot } from "../loi/chon-cot";
import { hamDoi, tenHe } from "../loi/he-toa-do";
import { dienTichDoiTuong, doiToaDo, khungBao, moiToaDo, type DoiTuong, type DuAn } from "../loi/kieu";
import { khongDau } from "../loi/nhap/bang";
import { phienHienTai } from "../loi/tai-khoan";
import { tenCacCot } from "../loi/ten-cot";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { soTyLe, TY_LE_CHUAN } from "../loi/xuat/ban-in";
import { ghiDocx, type Khoi } from "../loi/xuat/docx";
import { hinhSoDo, khoiSoDo, khungNenSoDo, KHUNG_WORD, timKe, veSoDo, type AnhNenKhu, type Khu, type TuyChonSoDo } from "../loi/xuat/so-do";
import { goiNen, huyViecNen } from "../nen/may-nen";
import { taiXuong } from "../tai-xuong";
import { canvasSangTep } from "./anh-nen-in";
import { ChonNguonAnh, nguonMacDinh, taiAnhVeTinh, type MaNguon, type TinhTrangAnh } from "./anh-ve-tinh";
import type { DoiTuongChon } from "./BanDo2D";
import { ChonMau } from "./ChonMau";
import { docPhongPdf } from "./HopBanIn";
import { Hop } from "./Hop";

const TOI_DA = 500, TOI_DA_ANH = 50, HIEN = 400;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
type Mau = Pick<TuyChonSoDo, "tieuDe" | "danhSo" | "hienCanh" | "hienKe" | "donVi" | "nguoiLap" | "nguoiKiem" | "ghiChu">;

export function HopSoDo({ anhVt, coAnhSan = false, duAn, lopChon, chon, ghiChu = "", bao, onDong }: { anhVt: TinhTrangAnh; coAnhSan?: boolean; ghiChu?: string; duAn: DuAn; lopChon: string | null; chon: DoiTuongChon | null; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void }) {
  const ds = useMemo(() => duAn.lop.filter((l) => !l.anh && l.doiTuong.some((d) => d.loai === "vung")), [duAn.lop]);
  const [lopId, datLopId] = useState(() => (ds.find((l) => l.id === chon?.lopId) ?? ds.find((l) => l.id === lopChon) ?? ds[ds.length - 1])?.id ?? "");
  const lop = ds.find((l) => l.id === lopId);
  const he = lop ? heDo(lop.he, duAn.heLamViec) : null;
  const vung = useMemo(() => {
    if (!lop?.he || !he) return [];
    const f = he === lop.he ? null : hamDoi(lop.he, he);
    // thửa chưa có nhãn: lấy số thửa, số tờ làm tên trên sơ đồ (chỉ khi in, không ghi vào dữ liệu)
    const cot = [...new Set(lop.doiTuong.slice(0, 5000).flatMap((d) => Object.keys(d.thuocTinh)))], cThua = goiYCot(cot, "thua"), cTo = goiYCot(cot, "to");
    const ten = (d: DoiTuong) => { const [a, b] = [cThua, cTo].map((c) => String((c && d.thuocTinh[c]) ?? "").trim()); return a ? `Thửa ${a}${b ? `, tờ ${b}` : ""}` : ""; };
    return lop.doiTuong.filter((d) => d.loai === "vung").map((d) => { const x = f ? doiToaDo(d, f) : d; return d.nhan || !ten(d) ? x : { ...x, nhan: ten(d) }; });
  }, [lop, he]);
  const hop = useMemo(() => new Map(vung.map((d) => [d.id, khungBao(moiToaDo(d))])), [vung]);
  const dau = () => (chon?.lopId === lopId && vung.some((d) => d.id === chon.dtId) ? [chon.dtId] : vung.length <= 50 ? vung.map((d) => d.id) : []);
  const [tich, datTich] = useState<Set<string>>(() => new Set(dau()));
  const [tim, datTim] = useState("");
  const cot = useMemo(() => [...new Set(vung.slice(0, 5000).flatMap((d) => Object.keys(d.thuocTinh)))], [vung]);
  const tieuDeCot = useMemo(() => tenCacCot(cot), [cot]);
  const goiY = () => new Set((["to", "thua", "chu", "loai"] as const).map((v) => goiYCot(cot, v)).filter(Boolean));
  const [cotIn, datCotIn] = useState<Set<string>>(goiY);
  const doiLop = useRef(lopId);
  useEffect(() => {
    if (doiLop.current === lopId) return;
    doiLop.current = lopId;
    datTich(new Set(dau()));
    datCotIn(goiY());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lopId]);
  const [m, datM] = useState<Mau>({ tieuDe: "SƠ ĐỒ KHU ĐẤT", danhSo: "tay-bac", hienCanh: true, hienKe: true, donVi: duAn.thongTin?.donVi || phienHienTai()?.donVi || "", nguoiLap: "", nguoiKiem: "", ghiChu });
  const [ngay, datNgay] = useState("");
  const [tyLe, datTyLe] = useState("");
  const [xem, datXem] = useState(0);
  const [dang, datDang] = useState("");
  const [loi, datLoi] = useState("");
  const [coAnh, datCoAnh] = useState(coAnhSan), [nguonAnh, datNguonAnh] = useState<MaNguon>(() => nguonMacDinh(anhVt));
  const [anhXem, datAnhXem] = useState<(AnhNenKhu & { d: DoiTuong; canvas: HTMLCanvasElement }) | null>(null), [loiAnh, datLoiAnh] = useState("");
  const huy = useRef(false);
  const cv = useRef<HTMLCanvasElement>(null);

  const nhan = (d: (typeof vung)[number]) => d.nhan || "(không nhãn)";
  const loc = useMemo(() => { const t = khongDau(tim.trim()); return t ? vung.filter((d) => khongDau(`${d.nhan ?? ""} ${Object.values(d.thuocTinh).join(" ")}`).includes(t)) : vung; }, [vung, tim]);
  const daChon = useMemo(() => vung.filter((d) => tich.has(d.id)), [vung, tich]);
  const tl = tyLe.trim() ? sangSo(tyLe.replace(/^1\s*:\s*/, "").replace(/\.(?=\d{3}(\D|$))/g, "")) : null;
  const tlLoi = !!tyLe.trim() && !(tl && tl > 0);
  const tc: TuyChonSoDo | null = he ? { he, ...m, tyLe: tl, ngay, cot: cot.flatMap((c, i): [string, string][] => (cotIn.has(c) ? [[c, tieuDeCot[i]!]] : [])) } : null;
  const i = Math.min(xem, Math.max(0, daChon.length - 1)), dXem = daChon[i];

  useEffect(() => {
    datAnhXem(null);
    datLoiAnh("");
    if (!coAnh || !dXem || !he || tlLoi) return;
    let song = true;
    const t = setTimeout(() => {
      const khung = khungNenSoDo(dXem, tl);
      taiAnhVeTinh(khung, he, 1100, nguonAnh, anhVt).then((a) => song && (datAnhXem({ d: dXem, khung, nguon: a.nguon, canvas: a.canvas }), datLoiAnh(a.canhBao)), (e) => song && datLoiAnh(thongDiepLoi(e)));
    }, 300);
    return () => { song = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coAnh, nguonAnh, dXem, he, tl, tlLoi]);
  useEffect(() => {
    const c = cv.current;
    if (!c || !dXem || !tc || tlLoi) return;
    const t = setTimeout(() => {
      try {
        const nen = anhXem?.d === dXem ? anhXem : null, h = hinhSoDo({ d: dXem, ke: timKe(dXem, vung, hop), tuCat: false, ...(nen ? { anh: nen } : {}) }, tc, KHUNG_WORD.W, KHUNG_WORD.H), px = Math.round(c.clientWidth * (window.devicePixelRatio || 1));
        c.width = px;
        c.height = Math.round((px * h.H) / h.W);
        veSoDo(c.getContext("2d")!, h, px, nen && { anh: nen.canvas, khung: nen.khung });
        c.dataset.tyLe = String(h.tyLe);
        datLoi("");
      } catch (e) {
        datLoi(thongDiepLoi(e));
      }
    }, 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dXem, vung, tl, tlLoi, m.danhSo, m.hienCanh, m.hienKe, anhXem]);

  const xuat = async (loai: "pdf" | "docx") => {
    if (!tc || !lop) return;
    huy.current = false;
    datLoi("");
    datDang("Đang kiểm tra hình…");
    try {
      const hong = new Set(await goiNen("vungHong", [daChon]));
      const khu: Khu[] = daChon.map((d) => ({ d, ke: tc.hienKe ? timKe(d, vung, hop) : [], tuCat: hong.has(d.id) }));
      let u8: Uint8Array;
      const canhBao: string[] = [];
      const layAnh = async (n: number): Promise<HTMLCanvasElement> => {
        const khung = khungNenSoDo(khu[n]!.d, tc.tyLe), a = await taiAnhVeTinh(khung, tc.he, 1800, nguonAnh, anhVt, (s) => datDang(`Sơ đồ ${n + 1}/${khu.length}: ${s}`));
        if (a.canhBao) canhBao.push(`"${nhan(khu[n]!.d)}": ${a.canhBao}`);
        khu[n]!.anh = { khung, nguon: a.nguon };
        return a.canvas;
      };
      if (loai === "pdf") {
        if (coAnh) for (let n = 0; n < khu.length; n++) {
          if (huy.current) return;
          const c = await layAnh(n);
          khu[n]!.anh!.jpg = await canvasSangTep(c, "image/jpeg");
        }
        if (huy.current) return;
        datDang(`Đang dựng ${khu.length} sơ đồ…`);
        const r = await goiNen("soDoPdf", [khu, tc, await docPhongPdf()]);
        u8 = r.pdf;
        canhBao.push(...r.canhBao);
      } else {
        const khoi: Khoi[] = [], c = document.createElement("canvas");
        c.width = 1600;
        c.height = Math.round((1600 * KHUNG_WORD.H) / KHUNG_WORD.W);
        for (let n = 0; n < khu.length; n++) {
          if (huy.current) return;
          datDang(`Đang vẽ sơ đồ ${n + 1}/${khu.length}…`);
          const nen = coAnh ? await layAnh(n) : null, h = hinhSoDo(khu[n]!, tc, KHUNG_WORD.W, KHUNG_WORD.H);
          veSoDo(c.getContext("2d")!, h, 1600, nen && { anh: nen, khung: khu[n]!.anh!.khung });
          if (n) khoi.push({ loai: "sang-trang" });
          khoi.push(...khoiSoDo(khu[n]!, h, await canvasSangTep(c, coAnh ? "image/jpeg" : "image/png"), tc));
        }
        if (hong.size) canhBao.push(`${hong.size} khu đất có ranh tự cắt: diện tích trên sơ đồ không dùng được.`);
        u8 = ghiDocx(khoi, { tieuDe: tc.tieuDe, taoLuc: new Date() });
      }
      if (huy.current) return;
      const ten = `So-do_${(daChon.length === 1 ? nhan(daChon[0]!) : `${lop.ten}_${daChon.length}-khu`).replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80)}.${loai}`;
      const noi = await taiXuong(u8, ten, loai === "pdf" ? "application/pdf" : DOCX);
      if (noi) {
        canhBao.slice(0, 20).forEach((s) => bao("canh-bao", s));
        bao(canhBao.length ? "canh-bao" : "thong-tin", `Đã xuất ${daChon.length} sơ đồ khu đất: ${noi}${canhBao.length ? `. Có ${canhBao.length} cảnh báo, xem Nhật ký` : ""}.${loai === "pdf" ? " Khi in chọn \"Kích thước thực\" (100 %) để giữ đúng tỷ lệ." : ""}`);
      }
    } catch (e) {
      if (!huy.current) datLoi(thongDiepLoi(e));
    } finally {
      datDang("");
    }
  };
  const dung = () => ((huy.current = true), huyViecNen(), datDang(""));
  const ly = !daChon.length ? "Chọn ít nhất một thửa." : daChon.length > TOI_DA ? `Mỗi lần tối đa ${TOI_DA} thửa: lọc rồi xuất từng phần.` : coAnh && daChon.length > TOI_DA_ANH ? `Có ảnh vệ tinh thì mỗi lần tối đa ${TOI_DA_ANH} thửa.` : tlLoi ? "Tỷ lệ không hợp lệ." : "";
  const doiTich = (ids: string[], co: boolean) => datTich((t) => { const n = new Set(t); ids.forEach((x) => (co ? n.add(x) : n.delete(x))); return n; });
  const o = (k: "tieuDe" | "donVi" | "nguoiLap" | "nguoiKiem" | "ghiChu", t: string) => <label>{t}<input value={m[k]} onChange={(e) => datM({ ...m, [k]: e.target.value })} data-truong={`sd-${k}`} /></label>;

  if (!ds.length) return <Hop tieuDe="Sơ đồ khu đất" rong={520} onDong={onDong} chan={<button onClick={onDong}>Đóng</button>}><p>Chưa có lớp nào chứa vùng (thửa, ranh). Mở bản vẽ hoặc nhập tọa độ trước; ranh là đường khép kín thì đổi bằng <b>Xử lý lớp</b> &gt; Đường khép kín thành vùng.</p></Hop>;
  return (
    <Hop tieuDe="Sơ đồ khu đất" rong={1120} onDong={() => (dang && dung(), onDong())}
      chan={<>{(loi || (ly && !dang)) && <span className="loi">{loi || ly}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={dang ? dung : onDong}>{dang ? "Dừng" : "Đóng"}</button><button onClick={() => void xuat("docx")} disabled={!!dang || !!ly || !he} data-nut="sd-word">Xuất Word</button><button className="chinh" onClick={() => void xuat("pdf")} disabled={!!dang || !!ly || !he} data-nut="sd-pdf">Xuất PDF{daChon.length > 1 ? ` (${daChon.length} trang)` : ""}</button></>}>
      <div className="ban-in">
        <div className="cot">
          <label>Lớp<select value={lopId} onChange={(e) => datLopId(e.target.value)} data-truong="sd-lop">{ds.map((l) => <option key={l.id} value={l.id}>{l.ten} — {tenHe(l.he)}</option>)}</select></label>
          {!he && <p className="canh-bao">{lop?.he ? "Lớp ở hệ kinh, vĩ độ: chọn Hệ làm việc VN-2000 của dự án ở thanh phía trên để có tọa độ, chiều dài, diện tích bằng mét." : "Lớp chưa khai báo hệ tọa độ: khai báo ở mục Hệ tọa độ của lớp trước."}</p>}
          <fieldset className="sd-ds">
            <legend>Thửa, khu đất ({daChon.length}/{vung.length} đã chọn)</legend>
            <input value={tim} onChange={(e) => datTim(e.target.value)} placeholder="Tìm số thửa, tên chủ…" aria-label="Tìm thửa" data-truong="sd-tim" />
            <div className="nut-nho"><button className="nho" onClick={() => doiTich(loc.map((d) => d.id), true)} data-nut="sd-tat-ca">Chọn {tim.trim() ? `${loc.length} thửa tìm thấy` : "tất cả"}</button><button className="nho" onClick={() => datTich(new Set())} data-nut="sd-bo-het">Bỏ chọn hết</button></div>
            <div className="ds-cuon">
              {loc.slice(0, HIEN).map((d) => <label key={d.id} className="chk"><input type="checkbox" checked={tich.has(d.id)} onChange={(e) => doiTich([d.id], e.target.checked)} /> <span>{nhan(d)}</span> <small>{dienTichDoiTuong(d).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} m²</small></label>)}
              {loc.length > HIEN && <small>Còn {(loc.length - HIEN).toLocaleString("vi-VN")} thửa: gõ để tìm.</small>}
            </div>
          </fieldset>
          <fieldset>
            <legend>Thông tin in trên sơ đồ</legend>
            <div className="ds-cuon thap">{cot.map((c, j) => <label key={c} className="chk"><input type="checkbox" checked={cotIn.has(c)} onChange={(e) => datCotIn((t) => { const n = new Set(t); if (e.target.checked) n.add(c); else n.delete(c); return n; })} /> {tieuDeCot[j]}</label>)}{!cot.length && <small>Lớp không có cột dữ liệu. Diện tích, chu vi, hệ tọa độ luôn được in.</small>}</div>
          </fieldset>
        </div>
        <div className="cot">
          <canvas ref={cv} className="sd-xem" style={{ aspectRatio: `${KHUNG_WORD.W} / ${KHUNG_WORD.H}` }} aria-label="Xem trước sơ đồ" data-xem-so-do />
          {daChon.length > 1 && <div className="nut-nho"><button className="nho" disabled={!i} onClick={() => datXem(i - 1)}>Thửa trước</button><span>{i + 1}/{daChon.length}: {dXem && nhan(dXem)}</span><button className="nho" disabled={i >= daChon.length - 1} onClick={() => datXem(i + 1)}>Thửa sau</button></div>}
          <div className="luoi-2">
            <label>Tỷ lệ 1:<input value={tyLe} onChange={(e) => datTyLe(e.target.value)} placeholder="tự chọn vừa khung" list="ds-ty-le-sd" inputMode="numeric" data-truong="sd-ty-le" /><datalist id="ds-ty-le-sd">{TY_LE_CHUAN.slice(0, 12).map((t) => <option key={t} value={t}>{soTyLe(t)}</option>)}</datalist></label>
            <label>Đánh số góc<select value={m.danhSo} onChange={(e) => datM({ ...m, danhSo: e.target.value as Mau["danhSo"] })} data-truong="sd-danh-so"><option value="tay-bac">Từ góc Tây Bắc, theo chiều kim đồng hồ</option><option value="goc">Theo thứ tự điểm trong bản vẽ</option></select></label>
          </div>
          <div className="nut-nho">
            <label className="chk"><input type="checkbox" checked={m.hienCanh} onChange={(e) => datM({ ...m, hienCanh: e.target.checked })} /> Ghi chiều dài cạnh</label>
            <label className="chk"><input type="checkbox" checked={m.hienKe} onChange={(e) => datM({ ...m, hienKe: e.target.checked })} /> Vẽ thửa kề</label>
            <label className="chk"><input type="checkbox" checked={coAnh} onChange={(e) => datCoAnh(e.target.checked)} data-truong="sd-co-anh" /> Nền ảnh vệ tinh</label>
          </div>
          {coAnh && <ChonNguonAnh tt={anhVt} giaTri={nguonAnh} onDoi={datNguonAnh} />}
          {coAnh && !loiAnh && dXem && !anhXem && <p className="tt"><span className="quay" aria-hidden /> Đang tải ảnh…</p>}
          {coAnh && loiAnh && <p className="canh-bao">{loiAnh}</p>}
          <ChonMau<Mau> loai="soDo" nhan="Mẫu khung" giaTri={() => m} onAp={(g) => datM({ ...m, ...g })} />
          <fieldset>
            <legend>Khung tên (ô để trống không in)</legend>
            <div className="luoi-2">{o("tieuDe", "Tên sơ đồ")}{o("donVi", "Đơn vị")}{o("nguoiLap", "Người lập")}{o("nguoiKiem", "Người kiểm tra")}</div>
            <div className="luoi-2"><label>Địa danh, ngày tháng<input value={ngay} onChange={(e) => datNgay(e.target.value)} placeholder="Ví dụ: Sơn La, ngày … tháng … năm …" data-truong="sd-ngay" /></label>{o("ghiChu", "Ghi chú")}</div>
          </fieldset>
          <p className="tt">Diện tích, chiều dài tính từ tọa độ trên bản vẽ{he ? `, hệ ${tenHe(he)}` : ""}. Sơ đồ dùng để tham khảo, lập hồ sơ nội bộ; không thay thế trích lục, trích đo địa chính.</p>
        </div>
      </div>
    </Hop>
  );
}
