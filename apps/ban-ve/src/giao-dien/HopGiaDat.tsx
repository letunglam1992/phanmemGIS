/** Tra Bảng giá đất tỉnh và dự trù tiền đất cho các thửa trên bản vẽ. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { goiYCot } from "../loi/chon-cot";
import { ngayIso, phanLopCua, tenLop, type LoaiGia, type LoaiPnn } from "../loi/gia-dat/bang-gia";
import { lopGiaDat, TEN_LOP_GIA } from "../loi/gia-dat/ban-do-gia";
import { chiaTheoChieuSau } from "../loi/gia-dat/chieu-sau";
import { cachMoi, canGiaDat, chonGiaMoi, docSo, laCmd, lopChieuSau, lopMot, so, tien, tinhThua, traGia, type CachTinh, type ChonGia, type KetQuaThua, type KieuThu, type LopTinh, type MaKhoan, type ThuaTien, type TsPhi } from "../loi/gia-dat/tinh-tien";
import { tenHe } from "../loi/he-toa-do";
import { taoId, type DuAn, type LopDuLieu, type TienDat, type ToaDo } from "../loi/kieu";
import { soVn } from "../loi/phan-tich/chi-tieu";
import { tenCacCot } from "../loi/ten-cot";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { goiNen, huyViecNen } from "../nen/may-nen";
import { taiXuong } from "../tai-xuong";
import type { DoiTuongChon } from "./BanDo2D";
import { KhungChonGia, KhungDieuChinh, taiGiaDat, type DuLieu } from "./gia-dat";
import { GoiYViTri } from "./GoiYViTri";
import { Hop } from "./Hop";
import { khoiSoDoTien } from "./so-do-tien";
import { layRanh } from "./vi-tri";

type Bao = (muc: "thong-tin" | "canh-bao" | "loi", s: string) => void;
const TOI_DA_THUA = 300;
const TEN_KHOAN: [MaKhoan, string][] = [["chuyen-muc-dich", "Chuyển mục đích sử dụng đất"], ["giao-dat", "Giao đất có thu tiền sử dụng đất"], ["thue-hang-nam", "Thuê đất trả tiền hằng năm"], ["thue-mot-lan", "Thuê đất trả tiền một lần"], ["le-phi-truoc-ba", "Lệ phí trước bạ (phần đất)"], ["thue-tncn", "Thuế thu nhập cá nhân khi chuyển nhượng"]];
const vung = (l: LopDuLieu) => !l.anh && !!l.he && l.doiTuong.some((d) => d.loai !== "diem" && d.loai !== "chu");

/** Danh sách thửa và cách tính nằm trong dự án: lưu cùng tệp .bvtd, hoàn tác được. */
export function HopGiaDat({ duAn, the: the0, lopChon, chon, bao, onDong, onLuu, onLopGia }: { onLopGia(taoLop: (da: DuAn, cu?: LopDuLieu) => LopDuLieu): void; onLuu(moTa: string, x: Partial<TienDat> | ((thua: ThuaTien[]) => Partial<TienDat>), khoaGop?: string): void; duAn: DuAn; the: "tra" | "tinh"; lopChon: string | null; chon: DoiTuongChon | null; bao: Bao; onDong(): void }) {
  const [dl, datDl] = useState<DuLieu | null>(null);
  const [loi, datLoi] = useState("");
  const [the, datThe] = useState(the0);
  useEffect(() => { let song = true; taiGiaDat().then((x) => song && datDl(x), (e) => song && datLoi(thongDiepLoi(e))); return () => { song = false; }; }, []);
  // ── Tra giá
  const [xaTra, datXaTra] = useState<number | null>(null), [ngayTra, datNgayTra] = useState(ngayIso()), [giaTra, datGiaTra] = useState<ChonGia>(chonGiaMoi("o")), [qTra, datQTra] = useState("");
  // ── Tính tiền
  const lopGia = duAn.lop.find((l) => l.id === duAn.tienDat?.lopGia), lopVe = useMemo(() => duAn.lop.filter((l) => l.id !== duAn.tienDat?.lopGia), [duAn.lop, duAn.tienDat?.lopGia]);
  const ds = useMemo(() => lopVe.filter(vung), [lopVe]);
  const thua = useMemo(() => duAn.tienDat?.thua ?? [], [duAn.tienDat]), theo = duAn.tienDat?.theo ?? "đo trên bản vẽ";
  const [dangChon, datDangChon] = useState(() => (thua.find((x) => x.id === chon?.dtId) ?? thua[0])?.id ?? "");
  const [lopId, datLopId] = useState(() => (ds.find((l) => l.id === lopChon) ?? ds[0])?.id ?? ""), lv = ds.find((l) => l.id === lopId);
  const cot = useMemo(() => (lv ? [...new Set(lv.doiTuong.slice(0, 5000).flatMap((d) => Object.keys(d.thuocTinh)))] : []), [lv]);
  const [cotDt, datCotDt] = useState("");
  const [dang, datDang] = useState("");
  const [kemSoDo, datKemSoDo] = useState(true), huy = useRef(false);
  const [qSau, datQSau] = useState(""), [qTruoc, datQTruoc] = useState("");
  /** Thửa lấy từ bản vẽ mà hình đã đổi (số đo mới) hoặc không còn (null). */
  const [hinhDoi, datHinhDoi] = useState<ReadonlyMap<string, Pick<ThuaTien, "dtVe" | "phan" | "he"> | null>>(new Map());
  useEffect(() => {
    let song = true;
    void (async () => {
      const con = new Map(thua.filter((x) => x.dtVe !== null).map((x) => [x.id, x])), m = new Map<string, Pick<ThuaTien, "dtVe" | "phan" | "he"> | null>();
      for (const l of ds) {
        const co = l.doiTuong.filter((d) => con.has(d.id));
        if (!co.length) continue;
        const r = await goiNen("thuaTinhTien", [{ ...l, doiTuong: co }, null, duAn.heLamViec, { to: "", thua: "", dt: "" }, []]).catch(() => null);
        for (const d of co) { const x = r?.thua.find((k) => k.id === d.id), cu = con.get(d.id)!; if (x && Math.abs(x.dtVe - cu.dtVe!) > 0.051) m.set(d.id, { dtVe: x.dtVe, phan: x.phan, he: r!.he }); con.delete(d.id); }
      }
      for (const id of con.keys()) m.set(id, null);
      if (song) datHinhDoi(m);
    })();
    return () => { song = false; };
    // chỉ xét khi mở hộp hoặc bản vẽ, danh sách thửa đổi; sửa cách tính thì không đo lại
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ds, thua.map((x) => `${x.id}:${x.dtVe}`).join()]);
  const layHinhMoi = () => {
    let nhieu = 0;
    const moi = thua.map((x) => {
      const h = hinhDoi.get(x.id);
      if (!h) return x;
      const cu = x.lop.length === 1 && Math.abs((soVn(x.lop[0]!.dienTich) ?? 0) - x.dtVe!) < 0.051;
      if (x.lop.length > 1) nhieu++;
      return { ...x, ...h, matTien: undefined, giap: undefined, ...(cu ? { lop: [{ ...x.lop[0]!, dienTich: so(h.dtVe!, 2) }] } : {}) };
    });
    onLuu("Cập nhật diện tích thửa tính tiền theo bản vẽ", { thua: moi });
    if (nhieu) bao("canh-bao", `${nhieu} thửa đang chia nhiều phần diện tích: chia lại phần theo hình mới.`);
  };
  const t = thua.find((x) => x.id === dangChon);
  const kq = useMemo(() => {
    const m = new Map<string, KetQuaThua | string>();
    if (dl) for (const x of thua) try { m.set(x.id, tinhThua(dl.bg, dl.tep.nghiaVu, dl.tep.phi, x)); } catch (e) { m.set(x.id, thongDiepLoi(e)); }
    return m;
  }, [dl, thua]);
  const xong = [...kq.values()].filter((x): x is KetQuaThua => typeof x !== "string"), thieu = thua.length - xong.length;
  const suaThua = (x: Partial<ThuaTien>) => onLuu(`Sửa cách tính tiền đất: ${t?.ten ?? ""}`, (d) => ({ thua: d.map((r) => (r.id === dangChon ? { ...r, ...x } : r)) }), `tien-dat:${dangChon}`);
  const sua = (x: Partial<CachTinh>) => t && suaThua({ cach: { ...t.cach, ...x } });
  const chonDt = chon && ds.find((l) => l.id === chon.lopId)?.doiTuong.find((d) => d.id === chon.dtId);

  const them = async (chiChon: boolean) => {
    datLoi("");
    const l = chiChon ? ds.find((x) => x.id === chon!.lopId) : lv;
    if (!l || !dl) return;
    const coVung = l.doiTuong.filter((d) => d.loai !== "diem" && d.loai !== "chu").length;
    if (!chiChon && coVung > TOI_DA_THUA) return datLoi(`Lớp có ${coVung.toLocaleString("vi-VN")} đối tượng, mỗi lần tính tối đa ${TOI_DA_THUA}. Chọn từng thửa trên bản đồ hoặc tách phần cần tính ra lớp riêng.`);
    datDang("Đang đo diện tích, xác định xã…");
    try {
      const c = [...new Set(l.doiTuong.slice(0, 5000).flatMap((d) => Object.keys(d.thuocTinh)))], dtCot = l.id === lopId ? cotDt : "";
      const r = await goiNen("thuaTinhTien", [l, chiChon ? [chon!.dtId] : null, duAn.heLamViec, { to: goiYCot(c, "to"), thua: goiYCot(c, "thua"), dt: dtCot }, await layRanh()]);
      if (!r.thua.length) return datLoi(r.hong.length ? `Ranh thửa bị lỗi hình (tự cắt): ${r.hong.slice(0, 3).join(", ")}. Chạy Kiểm tra hình học để sửa trước khi tính.` : "Đối tượng không phải vùng khép kín.");
      const mau = t?.cach ?? cachMoi(ngayIso()), thieuDt: string[] = [];
      const moi = r.thua.filter((x) => !thua.some((y) => y.id === x.id)).map((x): ThuaTien => {
        const v = dtCot ? soVn(x.dtCot) : x.dtVe, i = dl.bg.D.xa.indexOf(x.xa[0] ?? "");
        if (v === null) thieuDt.push(x.ten);
        if (x.xa.length > 1) bao("canh-bao", `${x.ten} nằm trên ${x.xa.length} xã (${x.xa.join(", ")}): đang lấy ${x.xa[0]}, đổi lại nếu cần.`);
        // tuyến đã chọn cho thửa trước chỉ giữ khi cùng xã
        const giu = (g: ChonGia) => (g.tuyen !== null && dl.bg.tuyen(g.tuyen)!.xa !== i ? { ...g, tuyen: null, viTri: null } : g);
        return { id: x.id, ten: x.ten, xa: i < 0 ? null : i, dtVe: x.dtVe, phan: x.phan, he: r.he, lop: lopMot(v === null ? "" : so(v, 2)), chieuSau: false, cach: { ...mau, sau: giu(mau.sau), truoc: giu(mau.truoc) } };
      });
      if (!moi.length) return datLoi("Các thửa này đã có trong danh sách.");
      const cotTen = dtCot ? `theo cột "${tenCacCot([dtCot])[0]}"` : "đo trên bản vẽ";
      onLuu(`Thêm ${moi.length} thửa vào danh sách tính tiền đất`, (d) => ({ thua: [...d, ...moi], theo: d.length && theo !== cotTen ? "đo trên bản vẽ hoặc theo hồ sơ" : cotTen }));
      datDangChon(moi[0]!.id);
      if (r.hong.length) bao("canh-bao", `Bỏ qua ${r.hong.length} thửa bị lỗi hình (tự cắt): ${r.hong.slice(0, 3).join(", ")}${r.hong.length > 3 ? "…" : ""}.`);
      if (thieuDt.length) bao("canh-bao", `${thieuDt.length} thửa không có diện tích ở cột đã chọn, cần nhập tay.`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang("");
    }
  };
  const themTay = () => { const id = taoId("thua"), c = t?.cach ?? cachMoi(ngayIso()); onLuu("Thêm thửa nhập tay vào danh sách tính tiền đất", (d) => ({ thua: [...d, { id, ten: `Thửa ${d.length + 1}`, xa: t?.xa ?? xaTra, dtVe: null, phan: [], lop: lopMot(""), chieuSau: false, cach: c }] })), datDangChon(id); };
  const xoa = (id: string) => { const con = thua.filter((x) => x.id !== id); onLuu(`Bỏ ${thua.find((x) => x.id === id)?.ten ?? "thửa"} khỏi danh sách tính tiền đất`, { thua: con }); if (id === dangChon) datDangChon(con[0]?.id ?? ""); };
  const dungGia = (i: number, viTri: number) => {
    const id = t?.id ?? taoId("thua"), x = dl!.bg.tuyen(i)!, sau: ChonGia = { loai: giaTra.loai, tuyen: i, viTri, tay: "" };
    onLuu("Đưa giá đất đã tra vào tính tiền", { thua: t ? thua.map((r) => (r.id === id ? { ...r, xa: r.xa ?? x.xa, cach: { ...r.cach, sau } } : r)) : [...thua, { id, ten: `Thửa ${thua.length + 1}`, xa: x.xa, dtVe: null, phan: [], lop: lopMot(""), chieuSau: false, cach: { ...cachMoi(ngayTra), sau } }] });
    datDangChon(id), datQSau(""), datThe("tinh");
  };
  const xuat = async (loai: "xlsx" | "docx") => {
    datLoi(""), datDang("Đang ghi tệp…"), (huy.current = false);
    try {
      const gon = xong.map((k) => ({ ...k, thua: { ...k.thua, phan: [] } })), tt = { duAn: duAn.ten, ngayLap: new Date(), tenXa: dl!.bg.D.xa, bangGia: dl!.bg.D.vanBan, ghiChuChung: dl!.tep.nghiaVu.ghiChuChung, dienTichTheo: theo };
      const soDo = loai === "docx" && kemSoDo ? await khoiSoDoTien(xong.map((k) => k.thua), lopVe, (i) => datDang(`Đang vẽ sơ đồ ${i}/${xong.length}…`), () => huy.current) : [];
      if (huy.current) return;
      datDang("Đang ghi tệp…");
      const u8 = await (loai === "xlsx" ? goiNen("tienDatExcel", [gon, tt]) : goiNen("tienDatWord", [gon, tt, soDo]));
      const noi = await taiXuong(u8, `Du-tru-tien-dat_${duAn.ten}`.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 100) + `.${loai}`, `application/vnd.openxmlformats-officedocument.${loai === "xlsx" ? "spreadsheetml.sheet" : "wordprocessingml.document"}`);
      if (noi) bao("thong-tin", `Đã xuất bảng dự trù tiền đất: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang("");
    }
  };
  const td = "Giá đất, tiền đất";
  if (!dl) return <Hop tieuDe={td} rong={540} onDong={onDong} chan={<button onClick={onDong}>Đóng</button>}>{loi ? <p className="loi">{loi}</p> : <p className="tt"><span className="quay" aria-hidden /> Đang mở bảng giá đất…</p>}</Hop>;
  const { bg } = dl, dsXa = (v: number | null, f: (x: number | null) => void, ma: string) => <select value={v ?? ""} onChange={(e) => f(e.target.value === "" ? null : Number(e.target.value))} data-truong={ma}><option value="">{ma === "gd-xa-tra" ? "Toàn tỉnh" : "Chọn xã, phường"}</option>{bg.D.xa.map((x, i) => ({ x, i })).sort((a, b) => a.x.localeCompare(b.x, "vi")).map(({ x, i }) => <option key={i} value={i}>{x}</option>)}</select>;
  const tong = xong.reduce((s, k) => s + k.tong, 0);
  return (
    <Hop tieuDe={td} rong={1180} onDong={() => ((huy.current = true), dang && huyViecNen(), onDong())}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}{!loi && !dang && the === "tinh" && xong.length > 0 && <span className="tt" data-tong={tong}>Tổng {xong.length} thửa: <b>{tien(tong)}</b>{thieu ? `, còn ${thieu} thửa thiếu số liệu` : ""}</span>}
        <button onClick={() => (dang ? ((huy.current = true), huyViecNen()) : onDong())}>{dang ? "Dừng" : "Đóng"}</button>
        {the === "tinh" && xong.length > 0 && <>{xong.some((k) => k.thua.phan.length && k.thua.he) && <label className="chk"><input type="checkbox" checked={kemSoDo} onChange={(e) => datKemSoDo(e.target.checked)} data-truong="gd-kem-so-do" /> Word kèm sơ đồ, tọa độ</label>}<button onClick={() => void xuat("docx")} disabled={!!dang} data-nut="gd-word">Xuất Word</button><button className="chinh" onClick={() => void xuat("xlsx")} disabled={!!dang} data-nut="gd-excel">Xuất Excel</button></>}</>}>
      <div className="tab-nho" role="tablist">{([["tra", "Tra giá đất"], ["tinh", "Tính tiền"]] as const).map(([k, n]) => <button key={k} role="tab" aria-selected={the === k} className={the === k ? "chon" : ""} onClick={() => datThe(k)} data-the={k}>{n}</button>)}</div>
      {the === "tra" ? (
        <div data-tra-gia>
          <div className="luoi-2"><label>Xã, phường{dsXa(xaTra, datXaTra, "gd-xa-tra")}</label><label>Ngày tính giá<input type="date" value={ngayTra} onChange={(e) => e.target.value && datNgayTra(e.target.value)} data-truong="gd-ngay-tra" /></label></div>
          <KhungChonGia bg={bg} ma="tra" xa={xaTra} ngay={ngayTra} loaiCho={["o", "tmdv", "skc", "nn"]} gia={giaTra} q={qTra} onQ={datQTra} onLoai={(l) => datGiaTra(chonGiaMoi(l))} onChon={dungGia} />
          <p className="tt">Giá: đồng/m². Bấm một giá để đưa sang Tính tiền. {bg.D.vanBan.map((v) => v.ten).join("; ")}. Giá đất khu, cụm công nghiệp (Bảng 08): {bg.D.kcn.map(([ten, , g]) => `${ten} ${so(g * bg.D.donVi, 0)}`).join("; ")}.</p>
        </div>
      ) : (
        <div className="tinh-tien">
          <div>
            <fieldset>
              <legend>Thửa đất</legend>
              {chonDt && <button onClick={() => void them(true)} disabled={!!dang} data-nut="gd-them-chon">Thêm thửa đang chọn{chonDt.nhan ? ` (${chonDt.nhan})` : ""}</button>}
              {lv && <details open={!chonDt && !thua.length}><summary>Thêm cả lớp</summary>
                <label>Lớp<select value={lopId} onChange={(e) => (datLopId(e.target.value), datCotDt(""))} data-truong="gd-lop">{ds.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length.toLocaleString("vi-VN")}), {tenHe(l.he)}</option>)}</select></label>
                <label>Diện tích lấy từ<select value={cotDt} onChange={(e) => datCotDt(e.target.value)} data-truong="gd-cot-dt"><option value="">Đo trên bản vẽ</option>{cot.map((c, i) => <option key={c} value={c}>Cột {tenCacCot(cot)[i]}</option>)}</select></label>
                <button onClick={() => void them(false)} disabled={!!dang} data-nut="gd-them-lop">Thêm các thửa của lớp</button></details>}
              <button onClick={themTay} data-nut="gd-them-tay">Nhập thửa không có trên bản vẽ</button>
              {[...hinhDoi.values()].some(Boolean) && <p className="canh-bao" data-hinh-doi={hinhDoi.size}>{[...hinhDoi].filter(([, h]) => h).map(([id]) => thua.find((x) => x.id === id)?.ten).filter(Boolean).slice(0, 3).join(", ")}: hình trên bản vẽ đã đổi sau khi thêm vào danh sách. <button className="nho" onClick={layHinhMoi} data-nut="gd-lay-hinh-moi">Lấy lại diện tích</button></p>}
              {[...hinhDoi.values()].includes(null) && <p className="canh-bao" data-hinh-mat>{[...hinhDoi].filter(([, h]) => !h).map(([id]) => thua.find((x) => x.id === id)?.ten).filter(Boolean).slice(0, 3).join(", ")}: không còn trên bản vẽ (đã xóa, tách hoặc gộp).</p>}
              {thua.some((x) => x.dtVe !== null) && <label>Hiện trên bản đồ<select value={duAn.tienDat?.hien ?? ""} onChange={(e) => onLuu("Đổi nhãn giá đất trên bản đồ", { hien: (e.target.value || undefined) as TienDat["hien"] })} data-truong="gd-hien"><option value="">Không hiện</option><option value="gia">Giá đất</option><option value="tien">Tiền dự trù</option><option value="ca-hai">Giá đất và tiền dự trù</option></select></label>}
              {thua.some((x) => x.dtVe !== null) && <button onClick={() => { try { onLopGia((da, cu) => lopGiaDat(da, bg, dl.tep, cu)); bao("thong-tin", `Đã ${lopGia ? "cập nhật" : "tạo"} lớp "${lopGia?.ten ?? TEN_LOP_GIA}", tô màu theo mức giá. In bằng In bản đồ, chú giải lấy theo lớp này.`); } catch (e) { datLoi(thongDiepLoi(e)); } }} data-nut="gd-lop-gia">{lopGia ? "Cập nhật bản đồ tô màu theo giá" : "Tạo bản đồ tô màu theo giá"}</button>}
              {thua.length > 0 && <div className="xem-truoc" style={{ maxHeight: "34vh" }}><table data-ds-thua={thua.length}>
                <thead><tr><th>Thửa</th><th>Diện tích (m²)</th><th>Dự trù (đồng)</th><th /></tr></thead>
                <tbody>{thua.map((x) => { const k = kq.get(x.id)!; return <tr key={x.id} className={x.id === dangChon ? "dang-chon" : undefined} onClick={() => datDangChon(x.id)} data-thua={x.ten}><td><button className="chon-thua" onClick={() => datDangChon(x.id)} aria-current={x.id === dangChon || undefined}>{x.ten}</button></td><td className="so">{x.lop.length > 1 ? so(x.lop.reduce((s, l) => s + (soVn(l.dienTich) ?? 0), 0)) : x.lop[0]!.dienTich}</td><td className="so">{typeof k === "string" ? <span className="tt" title={k}>Chưa đủ</span> : so(k.tong, 0)}</td><td><button className="nho" onClick={(e) => (e.stopPropagation(), xoa(x.id))} aria-label={`Bỏ ${x.ten}`}>×</button></td></tr>; })}</tbody></table></div>}
            </fieldset>
            {t && <KetQua k={kq.get(t.id)!} />}
          </div>
          {t ? <FormThua key={t.id} dl={dl} lopBanVe={lopVe} t={t} sua={sua} suaThua={suaThua} chonXa={(v, f) => dsXa(v, f, "gd-xa")} q={[qSau, datQSau, qTruoc, datQTruoc]} soThua={thua.length}
            chep={() => { onLuu(`Dùng cách tính của ${t.ten} cho các thửa còn lại`, { thua: thua.map((r) => (r.id === t.id ? r : { ...r, chieuSau: false, lop: lopMot(so(r.lop.reduce((s, l) => s + (soVn(l.dienTich) ?? 0), 0))), cach: { ...t.cach } })) }); bao("thong-tin", `Đã dùng cách tính của ${t.ten} cho ${thua.length - 1} thửa khác. Phân lớp chiều sâu phải chia riêng từng thửa.`); }} />
            : <p className="tt">Thêm thửa từ bản vẽ hoặc nhập tay để tính.</p>}
        </div>
      )}
    </Hop>
  );
}

function KetQua({ k }: { k: KetQuaThua | string }) {
  if (typeof k === "string") return <p className="tt" data-kq-tien="">{k}</p>;
  return (
    <fieldset data-kq-tien={k.tong}>
      <legend>Kết quả: {k.thua.ten}</legend>
      {k.khoan.map((x) => (
        <div key={x.ma} className="khoan" data-khoan={x.ma} data-so-tien={x.soTien}>
          <div><span>{x.ten}{x.ma === "thue-hang-nam" ? " (mỗi năm)" : ""}</span><b>{tien(x.soTien)}</b></div>
          {x.chiTietPhi ? x.chiTietPhi.map((f) => <small key={f.ten}>{f.ten}: {tien(f.soTien)}. {f.ghiChu}</small>) : <small>{x.congThuc}</small>}
          <details><summary>Căn cứ, lưu ý{x.xacMinh ? " (cần đối chiếu)" : ""}</summary>{x.truongHop && <small>{x.truongHop.canCu}</small>}<small>{x.canCu}</small>{x.canhBao.map((c) => <small key={c} className="canh-bao">{c}</small>)}</details>
        </div>))}
      {k.khoan.length > 1 && <div className="khoan"><div><span>Cộng</span><b>{tien(k.tong)}</b></div></div>}
      <small><i>{docSo(k.tong)}</i></small>
      {k.canhBao.map((c) => <small key={c} className="canh-bao">{c}</small>)}
      <small className="tt">Số liệu dự trù. Số phải nộp do cơ quan thuế xác định.</small>
    </fieldset>
  );
}

function FormThua({ dl: { bg, tep }, t, sua, suaThua, chonXa, q: [qSau, datQSau, qTruoc, datQTruoc], soThua, chep, lopBanVe }: { lopBanVe: LopDuLieu[]; dl: DuLieu; t: ThuaTien; sua(x: Partial<CachTinh>): void; suaThua(x: Partial<ThuaTien>): void; chonXa(v: number | null, f: (x: number | null) => void): ReactNode; q: [string, (s: string) => void, string, (s: string) => void]; soThua: number; chep(): void }) {
  const c = t.cach, cmd = laCmd(c), ch = tep.nghiaVu, th = ch.truongHopChuyenMucDich.find((x) => x.id === c.truongHop), canTruoc = cmd && th?.cachTinh !== "bang-0", can = canGiaDat(c), nhieu = t.lop.length > 1;
  const o = (k: "heSo" | "tyLeThu" | "hanMuc" | "canCuHanMuc" | "tyLe" | "giaChuyenNhuong" | "duocTru" | "mienGiam" | "thoiHanGoc" | "daSuDung", nhan: string, goiY = "") => <label>{nhan}<input value={c[k]} onChange={(e) => sua({ [k]: e.target.value })} placeholder={goiY} inputMode={k === "canCuHanMuc" ? "text" : "decimal"} data-truong={`gd-${k}`} /></label>;
  const nguon = (p: "sau" | "truoc") => { const g = traGia(bg, t, p); return g ? <p className="nguon-gia" data-gia-ap={g.gia}><b>{so(g.gia, 0)} đồng/m²</b>{g.heSo !== 1 && <> (giá bảng {so(g.goc, 0)})</>}<small>{[g.moTa, ...g.buoc].join("; ")}</small>{g.canhBao.map((x) => <small key={x} className="canh-bao">{x}</small>)}</p> : null; };
  const tay = (p: "sau" | "truoc") => <label>Hoặc nhập giá khác (đồng/m²)<input value={c[p].tay} onChange={(e) => sua({ [p]: { ...c[p], tay: e.target.value } })} placeholder="Giá đất cụ thể, nếu có quyết định" inputMode="decimal" data-truong={`gd-tay-${p}`} /></label>;
  const suaLop = (i: number, x: Partial<LopTinh>) => suaThua({ lop: t.lop.map((l, j) => (j === i ? { ...l, ...x } : l)) });
  const tongLop = t.lop.reduce((s, l) => s + (soVn(l.dienTich) ?? 0), 0);
  // đổi loại đất: tỷ lệ phân lớp cũ không còn đúng
  const doiLoai = (p: "sau" | "truoc", l: LoaiGia) => suaThua({ cach: { ...c, [p]: chonGiaMoi(l), ...(p === "truoc" ? { xenKep: false, tmdvDatO: false } : {}) }, ...(t.chieuSau ? { chieuSau: false, lop: lopMot(so(tongLop)) } : {}) });
  const cung = c.sau.tuyen !== null && canTruoc && !c.truoc.loai.startsWith("nn:") && c.truoc.loai !== c.sau.loai ? bg.cungTuyen(c.sau.tuyen, c.truoc.loai as LoaiPnn) : null;
  return (
    <div className="form-thua" data-form-thua={t.ten}>
      <fieldset>
        <legend>1. Thửa đất, khoản phải nộp</legend>
        <div className="luoi-2"><label>Tên thửa<input value={t.ten} onChange={(e) => suaThua({ ten: e.target.value })} data-truong="gd-ten" /></label><label>Xã, phường{chonXa(t.xa, (xa) => suaThua({ xa }))}</label>
          <label>Khoản<select value={c.khoan} onChange={(e) => sua({ khoan: e.target.value as MaKhoan, tyLe: "", ...(e.target.value === "chuyen-muc-dich" && c.sau.loai.startsWith("nn:") ? { sau: chonGiaMoi("o") } : {}) })} data-truong="gd-khoan">{TEN_KHOAN.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><label>Ngày tính giá<input type="date" value={c.ngay} onChange={(e) => e.target.value && sua({ ngay: e.target.value })} data-truong="gd-ngay" /></label></div>
        {cmd && <label>Đất trước khi chuyển mục đích<select value={c.truongHop} onChange={(e) => sua({ truongHop: e.target.value })} data-truong="gd-truong-hop">{[...new Set(ch.truongHopChuyenMucDich.map((x) => x.nhom))].map((n) => <optgroup key={n} label={n}>{ch.truongHopChuyenMucDich.filter((x) => x.nhom === n).map((x) => <option key={x.id} value={x.id}>{x.nhan}</option>)}</optgroup>)}</select></label>}
        {cmd && th?.cachTinh === "theo-thoi-han" && <div className="luoi-2">{o("thoiHanGoc", "Thời hạn giao, thuê đất (năm)")}{o("daSuDung", "Đã sử dụng (năm)", "Có thể ghi lẻ: 12,5")}</div>}
        {c.khoan === "thue-tncn" && o("giaChuyenNhuong", "Giá chuyển nhượng (đồng)")}
        <div className="hang-nut">{c.khoan !== "le-phi-truoc-ba" && <label className="chk"><input type="checkbox" checked={c.coTruocBa} onChange={(e) => sua({ coTruocBa: e.target.checked })} data-truong="gd-truoc-ba" /> Cộng lệ phí trước bạ</label>}
          <label className="chk"><input type="checkbox" checked={c.coPhi} onChange={(e) => sua({ coPhi: e.target.checked })} data-truong="gd-phi" /> Cộng phí, lệ phí cấp Giấy chứng nhận</label></div>
        {c.coPhi && <KhungPhi p={c.phi} onDoi={(phi) => sua({ phi })} />}
      </fieldset>
      {can && <fieldset>
        <legend>2. {cmd ? "Giá đất sau khi chuyển mục đích" : "Giá đất"}</legend>
        <KhungChonGia bg={bg} ma="sau" xa={t.xa} ngay={c.ngay} loaiCho={cmd ? ["o", "tmdv", "skc"] : ["o", "tmdv", "skc", "nn"]} gia={c.sau} q={qSau} onQ={datQSau} onLoai={(l) => doiLoai("sau", l)} onChon={(tuyen, viTri) => sua({ sau: { ...c.sau, tuyen, viTri, tay: "" } })} />
        {!c.sau.loai.startsWith("nn:") && t.phan.length > 0 && <GoiYViTri t={t} lop={lopBanVe} gia={c.sau.tuyen === null ? null : bg.tuyen(c.sau.tuyen)!.vt} onViTri={(viTri, x) => suaThua({ ...x, cach: { ...c, sau: { ...c.sau, viTri, tay: "" } } })} onMat={(mat) => sua({ dc: { ...c.dc, mat } })} />}
        {tay("sau")}
        {(!c.sau.loai.startsWith("nn:") || (canTruoc && !c.truoc.loai.startsWith("nn:"))) && <KhungDieuChinh bg={bg} dc={c.dc} ngay={c.ngay} onDoi={(dc) => sua({ dc })} />}
        {nguon("sau")}
      </fieldset>}
      {canTruoc && <fieldset>
        <legend>3. Giá đất trước khi chuyển mục đích</legend>
        <KhungChonGia bg={bg} ma="truoc" xa={t.xa} ngay={c.ngay} loaiCho={["nn", "tmdv", "skc", "o"]} gia={c.truoc} q={qTruoc} onQ={datQTruoc} onLoai={(l) => doiLoai("truoc", l)} onChon={(tuyen, viTri) => sua({ truoc: { ...c.truoc, tuyen, viTri, tay: "" } })} />
        {cung && c.sau.viTri && <button onClick={() => sua({ truoc: { ...c.truoc, tuyen: cung.i, viTri: c.sau.viTri, tay: "" } })} data-nut="gd-cung-tuyen">Lấy cùng tuyến, cùng vị trí với giá sau</button>}
        {tay("truoc")}
        {c.truoc.loai === "tmdv" && <label className="chk"><input type="checkbox" checked={c.tmdvDatO} onChange={(e) => sua({ tmdvDatO: e.target.checked })} data-truong="gd-tmdv-dat-o" /> Đất của hộ gia đình, cá nhân, có nguồn gốc từ đất ở: bằng 90% giá đất ở (khoản 8 Điều 7, từ 01/11/2026)</label>}
        {c.truoc.loai.startsWith("nn:") && <label className="chk"><input type="checkbox" checked={c.xenKep} onChange={(e) => sua({ xenKep: e.target.checked })} data-truong="gd-xen-kep" /> Đất nông nghiệp trong cùng thửa có đất ở hoặc xen kẹt với đất ở: tăng 50% (khoản 1 Điều 6)</label>}
        {nguon("truoc")}
      </fieldset>}
      <fieldset>
        <legend>{canTruoc ? 4 : can ? 3 : 2}. Diện tích{cmd ? ", tỷ lệ thu" : ""}</legend>
        {!nhieu ? <label>Diện tích tính (m²)<input value={t.lop[0]!.dienTich} onChange={(e) => suaLop(0, { dienTich: e.target.value })} inputMode="decimal" data-truong="gd-dien-tich" /></label>
          : <div className="xem-truoc"><table data-lop={t.lop.length}><thead><tr><th>Lớp, vị trí</th><th>Diện tích (m²)</th><th>% giá{cmd ? " sau" : ""}</th>{canTruoc && <th>% giá trước</th>}<th /></tr></thead>
            <tbody>{t.lop.map((l, i) => <tr key={i}><td><input value={l.ten} onChange={(e) => suaLop(i, { ten: e.target.value })} aria-label={`Tên lớp ${i + 1}`} /></td>{(["dienTich", "pSau", ...(canTruoc ? ["pTruoc"] : [])] as const).map((k) => <td key={k}><input value={l[k as "pSau"]} onChange={(e) => suaLop(i, { [k]: e.target.value })} style={{ width: 84, textAlign: "right" }} inputMode="decimal" aria-label={`${k === "dienTich" ? "Diện tích" : k === "pSau" ? "Tỷ lệ giá sau" : "Tỷ lệ giá trước"} lớp ${i + 1}`} data-o={`${k}-${i}`} /></td>)}<td><button className="nho" onClick={() => suaThua({ lop: t.lop.filter((_, j) => j !== i), ...(t.lop.length === 2 ? { chieuSau: false } : {}) })} aria-label={`Bỏ lớp ${i + 1}`}>×</button></td></tr>)}
              <tr style={{ fontWeight: 600 }}><td>Cộng</td><td className="so">{so(tongLop)}</td><td colSpan={3} /></tr></tbody></table></div>}
        {t.dtVe !== null && Math.abs(tongLop - t.dtVe) > 0.051 && <p className="canh-bao">Diện tích tính ({so(tongLop)} m²) khác diện tích đo trên bản vẽ ({so(t.dtVe, 1)} m²).</p>}
        <div className="hang-nut"><button className="nho" onClick={() => suaThua({ lop: [...t.lop, { ten: "", dienTich: "", pSau: "100", pTruoc: "100" }] })} data-nut="gd-them-phan">Thêm phần diện tích</button>
          {nhieu && <button className="nho" onClick={() => suaThua({ lop: lopMot(so(tongLop)), chieuSau: false })} data-nut="gd-gop">Gộp lại một phần</button>}</div>
        {can && t.phan.length > 0 && phanLopCua(c.sau.loai) && <ChiaSau t={t} suaThua={suaThua} />}
        {cmd && <>
          <label>Tỷ lệ thu trên phần chênh lệch<select value={c.kieuThu} onChange={(e) => sua({ kieuThu: e.target.value as KieuThu })} data-truong="gd-kieu-thu"><option value="mot-muc">Một tỷ lệ cho cả thửa</option><option value="han-muc">Theo hạn mức: 30%, 50%, 100% (đất vườn, ao, nông nghiệp cùng thửa có đất ở)</option></select></label>
          {c.kieuThu === "mot-muc" ? o("tyLeThu", "Tỷ lệ thu (%)") : <><div className="luoi-2">{o("hanMuc", "Hạn mức giao đất ở (m²)", "Theo quy định của tỉnh")}{o("canCuHanMuc", "Căn cứ hạn mức", "Số, ngày quyết định")}</div><small className="tt">Điểm c khoản 2 Điều 10 Nghị quyết 254/2025/QH15; Điều 6 Nghị định 50/2026/NĐ-CP. Mỗi hộ gia đình, cá nhân chỉ được áp dụng một lần, cho 01 thửa.</small></>}
        </>}
        {(c.khoan === "thue-hang-nam" || c.khoan === "le-phi-truoc-ba" || c.khoan === "thue-tncn") && o("tyLe", c.khoan === "thue-hang-nam" ? "Tỷ lệ % tính đơn giá thuê đất" : "Mức thu (%)", c.khoan === "thue-hang-nam" ? "Theo quyết định của UBND tỉnh" : `Mặc định ${so(ch.khoan[c.khoan].mucMacDinh ?? 0)}%, cần đối chiếu`)}
        {c.khoan !== "le-phi-truoc-ba" && c.khoan !== "thue-tncn" && <div className="luoi-2">{o("heSo", "Hệ số điều chỉnh giá đất", "Để trống nếu không có")}{o("mienGiam", "Miễn, giảm (%)")}{c.khoan !== "thue-hang-nam" && o("duocTru", "Khoản được trừ (đồng)", "Bồi thường, GPMB đã ứng")}</div>}
      </fieldset>
      {soThua > 1 && <button onClick={chep} data-nut="gd-chep">Dùng cách tính này cho {soThua - 1} thửa còn lại</button>}
    </div>
  );
}

function KhungPhi({ p, onDoi }: { p: TsPhi; onDoi(p: TsPhi): void }) {
  const s = <K extends keyof TsPhi>(k: K, nhan: string, ds: [TsPhi[K] & string, string][]) => <label>{nhan}<select value={p[k] as string} onChange={(e) => onDoi({ ...p, [k]: e.target.value })} data-truong={`phi-${k}`}>{ds.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>;
  return (
    <div className="luoi-2" data-khung-phi>
      {s("doiTuong", "Người nộp", [["ca-nhan", "Cá nhân"], ["to-chuc", "Tổ chức"]])}{s("hoSo", "Loại hồ sơ", [["lan-dau", "Cấp lần đầu"], ["bien-dong", "Cấp lại, cấp đổi, biến động"]])}
      {p.hoSo === "bien-dong" && s("hinhThuc", "Hình thức", [["cap-moi", "Cấp mới Giấy chứng nhận"], ["xac-nhan", "Xác nhận trên Giấy đã cấp"]])}{p.doiTuong === "ca-nhan" && s("mucDich", "Mục đích", [["nha-o", "Làm nhà ở"], ["kinh-doanh", "Kinh doanh"]])}
      <label>Số lần trích lục<input value={p.soTrichLuc} onChange={(e) => onDoi({ ...p, soTrichLuc: e.target.value })} inputMode="numeric" /></label>
      <label className="chk"><input type="checkbox" checked={p.chiQsdd} onChange={(e) => onDoi({ ...p, chiQsdd: e.target.checked })} /> Giấy chỉ có quyền sử dụng đất</label>
      {p.doiTuong === "ca-nhan" && <label className="chk"><input type="checkbox" checked={p.mien} onChange={(e) => onDoi({ ...p, mien: e.target.checked })} data-truong="phi-mien" /> Thuộc đối tượng miễn nộp</label>}
    </div>
  );
}

/** Chọn mặt tiền trên hình thửa rồi chia lớp theo chiều sâu. */
function ChiaSau({ t, suaThua }: { t: ThuaTien; suaThua(x: Partial<ThuaTien>): void }) {
  const [mo, datMo] = useState(false), [a, datA] = useState(t.matTien?.[0] ?? 0), [b, datB] = useState(t.matTien?.[1] ?? 1), [kq, datKq] = useState("");
  useEffect(() => { if (t.matTien) datA(t.matTien[0]), datB(t.matTien[1]); }, [t.matTien]);
  const v = t.phan[0]!.toaDo, pl = phanLopCua(t.cach.sau.loai)!;
  const [x0, y0, x1, y1] = v.reduce((k, p) => [Math.min(k[0]!, p[0]), Math.min(k[1]!, p[1]), Math.max(k[2]!, p[0]), Math.max(k[3]!, p[1])], [Infinity, Infinity, -Infinity, -Infinity]) as [number, number, number, number];
  const R = 340, C = 220, le = 22, tl = Math.min((R - 2 * le) / Math.max(x1 - x0, 0.01), (C - 2 * le) / Math.max(y1 - y0, 0.01)), xy = (p: ToaDo) => [R / 2 + (p[0] - (x0 + x1) / 2) * tl, C / 2 - (p[1] - (y0 + y1) / 2) * tl] as const, ra = (p: ToaDo) => { const [x, y] = xy(p), dx = x - R / 2, dy = y - C / 2, h = Math.hypot(dx, dy) || 1; return [x + (dx / h) * 11, y + (dy / h) * 11 + 3.5] as const; }, dg = (ds: ToaDo[]) => ds.map((p) => xy(p).join(",")).join(" ");
  const canh = v.map((p, i) => ({ i, j: (i + 1) % v.length, dai: Math.hypot(v[(i + 1) % v.length]![0] - p[0], v[(i + 1) % v.length]![1] - p[1]) })), nhan = v.length <= 40;
  const chia = () => {
    try {
      const r = chiaTheoChieuSau(t.phan, v[a]!, v[b]!, pl.moc);
      if (r.lop.length < 2) return datKq(`Thửa sâu ${so(r.sauNhat, 1)} m, chưa quá ${pl.moc[0]} m nên không phải phân lớp.`), suaThua({ matTien: [a, b] });
      suaThua({ chieuSau: true, matTien: [a, b], lop: lopChieuSau(r.lop, t.cach.sau.loai, t.cach.truoc.loai, (i) => tenLop(t.cach.sau.loai, i + 1)) });
      const cu = t.lop.reduce((x, l) => x + (soVn(l.dienTich) ?? 0), 0), moi = r.lop.reduce((x, v) => x + v, 0);
      datKq(`Thửa sâu ${so(r.sauNhat, 1)} m, chia ${r.lop.length} lớp.${cu && Math.abs(cu - moi) > 0.051 ? ` Diện tích các lớp lấy theo bản vẽ (${so(moi, 1)} m²), thay cho ${so(cu)} m² đã nhập; sửa lại từng lớp nếu tính theo giấy tờ.` : ""}`);
    } catch (e) {
      datKq(thongDiepLoi(e));
    }
  };
  return (
    <details open={mo} onToggle={(e) => datMo((e.target as HTMLDetailsElement).open)} data-chia-sau>
      <summary>Phân lớp theo chiều sâu từ bản vẽ (khoản 6 Điều 4)</summary>
      {mo && <>
        {t.giap && t.matTien && <p data-chon-san>Đã chọn sẵn mặt tiền giáp "{t.giap.duong}", mốc {t.matTien[0] + 1} đến mốc {t.matTien[1] + 1}. Kiểm tra trên hình trước khi chia.</p>}
        <p className="tt">Bấm cạnh giáp đường trên hình. Mặt tiền gồm nhiều cạnh thì chọn mốc đầu và mốc cuối. Chiều sâu đo vuông góc với đường thẳng nối hai mốc. Lô đất ở trong khu đấu giá, đấu thầu không phân lớp.</p>
        <svg viewBox={`0 0 ${R} ${C}`} className="hinh-thua" role="img" aria-label="Hình thửa đất, bấm cạnh để chọn mặt tiền">
          <polygon points={dg(v)} className="than-thua" />{(t.phan[0]!.lo ?? []).map((l, i) => <polygon key={i} points={dg(l)} className="lo-thua" />)}{t.phan.slice(1).map((p, i) => <polygon key={`p${i}`} points={dg(p.toaDo)} className="than-thua" />)}
          <line x1={xy(v[a]!)[0]} y1={xy(v[a]!)[1]} x2={xy(v[b]!)[0]} y2={xy(v[b]!)[1]} className="mat-tien" />
          {canh.map(({ i, j }) => <line key={i} x1={xy(v[i]!)[0]} y1={xy(v[i]!)[1]} x2={xy(v[j]!)[0]} y2={xy(v[j]!)[1]} className="canh-bam" onClick={() => (datA(i), datB(j))} data-canh={i}><title>{`Cạnh ${i + 1}-${j + 1}: ${so(canh[i]!.dai)} m`}</title></line>)}
          {nhan && v.map((p, i) => <text key={i} x={ra(p)[0]} y={ra(p)[1]} textAnchor="middle">{i + 1}</text>)}
        </svg>
        <div className="hang-nut"><label>Mặt tiền từ mốc <select value={a} onChange={(e) => datA(Number(e.target.value))} data-truong="gd-moc-a">{v.map((_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label><label>đến mốc <select value={b} onChange={(e) => datB(Number(e.target.value))} data-truong="gd-moc-b">{v.map((_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label>
          <button onClick={chia} data-nut="gd-chia">Chia lớp</button></div>
        {kq && <p className="tt" data-kq-chia>{kq}</p>}
      </>}
    </details>
  );
}
