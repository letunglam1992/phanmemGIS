/** Tab "Chồng lấn" ở bảng dưới: diện tích chồng theo lớp, theo từng đối tượng, và từng cặp; xuất báo cáo, đưa phần chồng thành lớp. */
import { useMemo, useState } from "react";
import type { PhienPhanTich } from "./HopChongLan";
import { MUC_DO, TEN_KET_QUA, coDienTich, TEN_MUC_TIN, type ChongTheoNhom, type KhoangSaiSo, type KetQuaChongLan, type LoaiKetQua, type ThamChieu } from "../loi/phan-tich/chong-lan";
import { dangLoc, LOC_TRONG, type LocKq } from "../loi/phan-tich/loc-ket-qua";
import { lopPhanChong } from "../loi/phan-tich/lop-phan-chong";
import { DUOI_NIEM } from "../loi/niem-phong";
import { goiGhi, goiNen } from "../nen/may-nen";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { chuDienTich } from "../loi/cai-dat";
import { tenHe } from "../loi/he-toa-do";
import type { DuAn, LopDuLieu } from "../loi/kieu";
import { taiXuong } from "../tai-xuong";

interface Props {
  duAn: DuAn;
  phien: PhienPhanTich | null;
  /** Lớp đã kiểm tra bị sửa, đổi hệ hoặc xóa sau khi có kết quả. */
  phienCu: boolean;
  kqChon: string | null;
  onChonKetQua(k: KetQuaChongLan): void;
  onXoaKetQua(): void;
  /** lọc đang dùng cho vùng đỏ trên bản đồ, cũng áp cho danh sách từng cặp */
  loc: LocKq;
  onLoc(l: LocKq): void;
  /** các kết quả còn hiện sau khi lọc */
  ketQuaHien: KetQuaChongLan[];
  onChayLai(): void;
  onThemLop(ds: LopDuLieu[], moTa: string): void;
  chupBanDo(): Promise<Uint8Array>;
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void;
  onNiem(ma: string): void;
}
type Xem = "lop" | "doi-tuong" | "cap";
const HIEN = 2000;
const so = (v: number | undefined, d = 2) => (v === undefined ? "" : v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pt = (a: number, b: number) => `${so(b ? (a / b) * 100 : 0)}%`;
const Tin = ({ x }: { x?: KhoangSaiSo }) => (x ? <><td className="phai">{so(x.nho)} đến {so(x.lon)}</td><td><span className={`muc ${x.muc === "chac" ? "cao" : "trung-binh"}`}>{TEN_MUC_TIN[x.muc]}</span></td></> : <><td /><td /></>);
const TIEU_DE_TIN = <><th className="phai" title="Số nhỏ: cả hai vùng lùi vào hết sai số. Số lớn: cả hai nới ra hết sai số.">Khoảng theo sai số (m²)</th><th>Kết luận</th></>;
const tenDt = (t: ThamChieu) => `${t.nhan || "(không tên)"}${t.nhom ? ` (${t.nhom})` : ""}`;
/** Phần chồng theo từng loại của lớp có chọn loại; loại không tính vẫn nêu để người đọc biết. */
const BangNhom = ({ ds }: { ds: ChongTheoNhom[] }) => (
  <table className="bang cl-bang" data-theo-nhom>
    <thead><tr><th>Theo loại</th><th>Lớp</th><th>Tính là chồng lấn</th><th className="phai">Số vùng</th><th className="phai">Diện tích (m²)</th></tr></thead>
    <tbody>{ds.map((x) => <tr key={`${x.lopId}|${x.nhan}|${x.tinh}`} className={x.tinh ? "" : "mo-nhat"}><td>{x.nhan}</td><td>{x.tenLop}</td><td>{x.tinh ? "Có" : "Không"}</td><td className="phai">{x.soVung.toLocaleString("vi-VN")}</td><td className="phai">{x.tinh ? <b>{so(x.dienTich)}</b> : so(x.dienTich)}</td></tr>)}</tbody>
  </table>
);

export function TabKetQua(p: Props) {
  const { phien, kqChon, onChonKetQua, bao } = p;
  const [xemDat, datXem] = useState<Xem | null>(null);
  const [locDat, datLoc] = useState<LoaiKetQua | "" | "dien-tich" | null>(null);
  const { anHep, chiChac } = p.loc;
  const [dang, datDang] = useState(false);
  const theoMa = useMemo(() => new Map(phien?.ketQua.map((k) => [k.id, k])), [phien]);
  if (!phien) return <div className="trong tt">Chưa chạy kiểm tra. Bấm "Kiểm tra chồng lấn" hoặc "So hai lớp" trên thanh công cụ.</div>;
  const tk = phien.thongKe, coDt = tk.theoLop.length > 0;
  const xem: Xem = !coDt ? "cap" : (xemDat ?? "lop"), loc = locDat ?? (coDt ? "dien-tich" : "");
  const ds = p.ketQuaHien.filter((k) => loc === "" || (loc === "dien-tich" ? coDienTich(k) : k.loai === loc)), loBot = dangLoc(p.loc);
  const nut = async (viec: () => Promise<void>) => {
    datDang(true);
    try {
      await viec();
    } catch (e) {
      bao("loi", `Không thực hiện được: ${thongDiepLoi(e)}`);
    } finally {
      datDang(false);
    }
  };
  const xuat = (loai: "xlsx" | "pdf") => nut(async () => {
    const tt = { tenDuAn: p.duAn.ten, he: phien.he, nguong: phien.tuyChon.nguong, nguongDienTich: phien.tuyChon.nguongDienTich, phamVi: phien.moTaPhamVi, dsLop: phien.dsLop, maNiem: phien.maNiem, ngay: new Date(phien.luc).toLocaleString("vi-VN") };
    let u8: Uint8Array;
    if (loai === "xlsx") u8 = await goiGhi("baoCaoChongLan", ["xlsx", phien.ketQua, tk, tt, null]);
    else {
      const lay = async (f: string) => new Uint8Array(await (await fetch(new URL(`./phong/${f}`, document.baseURI))).arrayBuffer());
      if (loBot) tt.phamVi += `. Ảnh bản đồ chỉ vẽ ${p.ketQuaHien.length.toLocaleString("vi-VN")}/${phien.ketQua.length.toLocaleString("vi-VN")} kết quả đang được lọc, bảng số liệu đủ`;
      const anh = await p.chupBanDo().catch(() => undefined);
      u8 = await goiGhi("baoCaoChongLan", ["pdf", phien.ketQua, tk, tt, { thuong: await lay("LiberationSerif-Regular.ttf"), dam: await lay("LiberationSerif-Bold.ttf") }, anh]);
    }
    const noi = await taiXuong(u8, `${p.duAn.ten.replace(/[\\/:*?"<>|]+/g, "_")}_kiem-tra-chong-lan.${loai}`, loai === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    if (noi) bao("thong-tin", `Đã xuất báo cáo ${loai.toUpperCase()}: ${noi}`);
  });
  const niem = () => nut(async () => {
    const r = await goiNen("niemChongLan", [phien.vao, tk, { ten: p.duAn.ten, he: phien.he, moTa: phien.moTaPhamVi, phanMem: `GIS Sơn La ${__PHIEN_BAN__}` }]);
    const noi = await taiXuong(r.u8, `${p.duAn.ten.replace(/[\\/:*?"<>|]+/g, "_")}_niem-phong-chong-lan.${DUOI_NIEM}`);
    if (noi) p.onNiem(r.ma), bao("thong-tin", `Đã niêm phong số liệu, mã ${r.ma}. Báo cáo Excel, PDF xuất từ giờ sẽ in mã này: ${noi}`);
  });
  const chonMa = (ma: string | undefined) => { const k = ma && theoMa.get(ma); if (k) onChonKetQua(k); };
  const dsHinh = ds.filter(coDienTich);

  return (
    <>
      {p.phienCu && <div className="bang-khoi-phuc" data-kq-cu>Dữ liệu đã thay đổi sau lần kiểm tra này, số liệu dưới đây không còn đúng với bản vẽ hiện tại. <button className="nho" onClick={p.onChayLai} data-nut="chay-lai">Kiểm tra lại</button></div>}
      <div className="cl-dau">
        <div className="cl-so"><small>Diện tích bị chồng lấn</small><b data-dt-chong>{tk.dienTichKhongTrung === null ? "Chưa tính (quá nhiều chỗ)" : chuDienTich(tk.dienTichKhongTrung)}</b></div>
        <div className="cl-so"><small>Số chỗ chồng</small><b>{tk.theoLop.reduce((s, x) => s + x.soCap, 0).toLocaleString("vi-VN")}</b></div>
        {tk.daiHep.so > 0 && <div className="cl-so" title={`Chỗ chồng không nơi nào rộng quá ${so(phien.tuyChon.nguong, 3)} m (ngưỡng khoảng cách), thường do hai bản vẽ lệch nhau rất nhỏ dọc ranh chung. Vẫn được cộng vào tổng.`}><small>Trong đó dải hẹp dọc ranh</small><b>{tk.daiHep.so.toLocaleString("vi-VN")} chỗ, {so(tk.daiHep.dienTich)} m²</b></div>}
        {tk.mucTin && <div className="cl-so" data-muc-tin title="Theo sai số từng bản đồ đã khai"><small>Chắc chắn chồng / trong sai số</small><b>{tk.mucTin.chac.toLocaleString("vi-VN")} / {tk.mucTin["trong-sai-so"].toLocaleString("vi-VN")} chỗ</b></div>}
        <span className="tt cl-chu">{phien.moTaPhamVi}. Tính trên {tenHe(phien.he)}; ngưỡng {phien.tuyChon.nguong} m, {phien.tuyChon.nguongDienTich} m².{phien.maNiem ? ` Mã niêm phong ${phien.maNiem}.` : ""}{tk.mucTin ? ` Sai số ranh: ${phien.dsLop.map((l) => `${l.ten} ± ${so(l.saiSo?.m)} m`).join("; ")}.` : ""}</span>
        <span className="cl-nut">
          <button className="nho" disabled={!dsHinh.length} title="Tạo lớp mới từ các phần chồng đang liệt kê, để in, xuất CAD, GIS hoặc lưu cùng dự án" data-nut="lop-phan-chong"
            onClick={() => { const l = lopPhanChong(dsHinh, phien.he, p.duAn.lop.length); p.onThemLop([l], `Thêm lớp "${l.ten}" (${dsHinh.length} phần chồng)`); }}>Đưa lên bản đồ</button>
          <button className="nho" disabled={dang} onClick={() => void xuat("xlsx")} data-nut="bao-cao-excel">Xuất Excel</button>
          <button className="nho" disabled={dang} onClick={() => void xuat("pdf")} data-nut="bao-cao-pdf">Xuất PDF</button>
          <button className="nho" disabled={dang} onClick={() => void niem()} data-nut="niem-phong" title="Lưu số liệu vào, tham số và kết quả thành một tệp; ai mở tệp cũng tính lại được đúng số này. Nên làm trước khi xuất báo cáo để báo cáo in kèm mã">Niêm phong số liệu</button>
          <button className="nho" onClick={p.onXoaKetQua} title="Bỏ các vùng đỏ và bảng kết quả này; lớp dữ liệu giữ nguyên" data-nut="thoat-chong-lan-bang">Thoát kiểm tra</button>
        </span>
      </div>
      {tk.canhBao.length > 0 && <div className="ds-loi">{tk.canhBao.map((c, i) => <div key={i} className="canh-bao">{c}</div>)}</div>}
      {loBot && <div className="nhac-goi" role="status" data-dang-loc>Đang lọc: bản đồ và danh sách từng cặp hiện {p.ketQuaHien.length.toLocaleString("vi-VN")}/{phien.ketQua.length.toLocaleString("vi-VN")} kết quả. Tổng diện tích vẫn tính đủ. <button className="nho" onClick={() => p.onLoc(LOC_TRONG)}>Bỏ lọc</button></div>}
      <div className="thanh-nho">
        {coDt && <div className="cl-xem" role="group" aria-label="Cách xem">
          {([["lop", "Theo lớp"], ["doi-tuong", `Theo đối tượng (${tk.theoDoiTuong.length})`], ["cap", "Từng cặp"]] as [Xem, string][]).map(([k, t]) =>
            <button key={k} className={`nho${xem === k ? " chon" : ""}`} aria-pressed={xem === k} onClick={() => datXem(k)} data-xem={k}>{t}</button>)}
        </div>}
        {xem === "cap" && phien.ketQua.length > 0 && <>
          <select value={loc} onChange={(e) => datLoc(e.target.value as LoaiKetQua)} aria-label="Lọc loại">
            {coDt && <option value="dien-tich">Có diện tích chồng lấn ({tk.theoLop.reduce((s, x) => s + x.soCap, 0)})</option>}
            <option value="">Mọi loại, gồm chung ranh, chạm điểm, giao cắt ({phien.ketQua.length})</option>
            {(Object.keys(tk.theoLoai) as LoaiKetQua[]).map((k) => <option key={k} value={k}>{TEN_KET_QUA[k]} ({tk.theoLoai[k]})</option>)}
          </select>
          {tk.daiHep.so > 0 && <label className="chk"><input type="checkbox" checked={anHep} onChange={(e) => p.onLoc({ ...p.loc, anHep: e.target.checked })} data-truong="an-hep" /> Ẩn dải hẹp dọc ranh</label>}
          {tk.mucTin && <label className="chk"><input type="checkbox" checked={chiChac} onChange={(e) => p.onLoc({ ...p.loc, chiChac: e.target.checked })} data-truong="chi-chac" /> Chỉ chỗ chắc chắn chồng</label>}
        </>}
        {xem !== "cap" && <span className="tt">{phien.tuyChon.phamVi ? "Diện tích tính phần nằm trong vùng khoanh. " : ""}{xem === "lop" ? "Mỗi vùng chỉ tính một lần dù bị nhiều vùng cùng chồng lên." : "Bấm một dòng để phóng tới chỗ chồng lớn nhất."}</span>}
      </div>

      {!phien.ketQua.length ? (
        <div className="trong tt">Không phát hiện chồng lấn, trùng ranh, giao cắt hay điểm trùng trong phạm vi, ngưỡng và loại đã chọn.</div>
      ) : xem === "lop" ? (
        <>
        <table className="bang cl-bang">
          <thead><tr><th>Lớp</th><th>Chồng với</th><th className="phai">Số vùng bị chồng</th><th className="phai">Tổng diện tích (m²)</th><th className="phai">Bị chồng (m²)</th><th className="phai">Tỷ lệ</th><th className="phai">Còn lại (m²)</th></tr></thead>
          <tbody>
            {tk.theoLop.flatMap((x) => [
              { l: x.tenA, k: x.lopA === x.lopB ? "các vùng cùng lớp" : x.tenB, so: x.soA, tong: x.tongSoA, dt: x.tongA, ch: x.chongA, id: `${x.lopA}|${x.lopB}` },
              ...(x.lopA === x.lopB ? [] : [{ l: x.tenB, k: x.tenA, so: x.soB, tong: x.tongSoB, dt: x.tongB, ch: x.chongB, id: `${x.lopB}|${x.lopA}` }]),
            ]).map((r) => (
              <tr key={r.id} onClick={() => chonMa(tk.theoDoiTuong.find((t) => `${t.dt.lopId}|${t.lopKhac}` === r.id)?.ketQua[0])}>
                <td>{r.l}</td><td>{r.k}</td><td className="phai">{r.so}/{r.tong}</td><td className="phai">{so(r.dt)}</td><td className="phai"><b>{so(r.ch)}</b></td><td className="phai">{pt(r.ch, r.dt)}</td><td className="phai">{so(r.dt - r.ch)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!!tk.theoNhom?.length && <BangNhom ds={tk.theoNhom} />}
        </>
      ) : xem === "doi-tuong" ? (
        <table className="bang cl-bang">
          <thead><tr><th>#</th><th>Đối tượng</th><th>Lớp</th><th>Chồng với lớp</th><th className="phai">Số vùng chồng lên</th><th className="phai">Diện tích (m²)</th><th className="phai">Bị chồng (m²)</th><th className="phai">Tỷ lệ</th><th className="phai">Còn lại (m²)</th>{tk.mucTin && TIEU_DE_TIN}</tr></thead>
          <tbody>
            {tk.theoDoiTuong.slice(0, HIEN).map((x, i) => (
              <tr key={`${x.dt.lopId}|${x.dt.doiTuongId}|${x.lopKhac}`} className={x.ketQua.includes(kqChon ?? "") ? "chon" : ""} onClick={() => chonMa(x.ketQua[0])}>
                <td>{i + 1}</td><td>{tenDt(x.dt)}</td><td>{x.dt.tenLop}</td><td>{x.tenLopKhac}</td><td className="phai">{x.so}</td><td className="phai">{so(x.dt.doLon)}</td><td className="phai"><b>{so(x.dienTich)}</b></td><td className="phai">{so(x.tyLe * 100)}%</td><td className="phai">{so(x.conLai)}</td>{tk.mucTin && <Tin x={x.saiSo} />}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className="bang cl-bang">
          <thead><tr><th>#</th><th>Mức</th><th>Loại</th><th>Đối tượng A</th><th>Đối tượng B</th><th className="phai">Diện tích (m²)</th><th className="phai">So với A</th><th className="phai">So với B</th><th className="phai">Chiều dài (m)</th><th className="phai">K/c (m)</th>{tk.mucTin && TIEU_DE_TIN}<th>Mô tả</th></tr></thead>
          <tbody>
            {ds.slice(0, HIEN).map((k, i) => (
              <tr key={k.id} className={`${MUC_DO[k.loai]}${k.id === kqChon ? " chon" : ""}`} onClick={() => onChonKetQua(k)}>
                <td>{i + 1}</td>
                <td>{k.daiHep ? <span className="muc trung-binh">Dải hẹp</span> : <span className={`muc ${MUC_DO[k.loai]}`}>{{ cao: "Cần xử lý", "trung-binh": "Xem xét", thap: "Thông tin" }[MUC_DO[k.loai]]}</span>}</td>
                <td>{TEN_KET_QUA[k.loai]}</td>
                <td title={k.a.tenTep}>{k.a.tenLop} · {k.a.nhan}{k.a.nhom ? ` (${k.a.nhom})` : ""}</td>
                <td title={k.b.tenTep}>{k.b.tenLop} · {k.b.nhan}{k.b.nhom ? ` (${k.b.nhom})` : ""}</td>
                <td className="phai">{so(k.dienTich)}</td>
                <td className="phai">{k.tyLeA !== undefined ? `${so(k.tyLeA * 100)}%` : ""}</td>
                <td className="phai">{k.tyLeB !== undefined ? `${so(k.tyLeB * 100)}%` : ""}</td>
                <td className="phai">{so(k.chieuDai)}</td>
                <td className="phai">{so(k.khoangCach, 3)}</td>
                {tk.mucTin && <Tin x={k.saiSo} />}
                <td>{k.moTa}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(xem === "cap" ? ds.length : xem === "doi-tuong" ? tk.theoDoiTuong.length : 0) > HIEN && <div className="tt">Hiển thị {HIEN.toLocaleString("vi-VN")} dòng đầu; báo cáo Excel có đủ.</div>}
    </>
  );
}
