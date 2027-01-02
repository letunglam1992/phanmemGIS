/**
 * Hộp nhập bản vẽ CAD (DGN/DXF/DWG đã chuyển) và bản đồ MapInfo/Shapefile: khai báo hệ tọa độ (bắt buộc để hiện
 * trên ảnh vệ tinh — CAD không lưu hệ), tách lớp theo Level/Layer, chọn bảng mã và cột nhãn (MapInfo).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { goiNen } from "../nen/may-nen";
import { tachTheoLop, type KetQuaNhapCad } from "../loi/nhap/cad";
import { heCuaMif, kiemTraMau, lopTuCad, lopTuMif, type DocMif, type MauNhapCad, type MauNhapMapInfo } from "../loi/nhap/lop-tu-tep";
import { TEN_MA_HOA, type MaHoaMapInfo } from "../loi/nhap/mapinfo";
import type { LopGdal } from "../loi/nhap/gdal-mapinfo";
import { tenHe, type HeToaDo } from "../loi/he-toa-do";
import type { LopDuLieu, NguonLop } from "../loi/kieu";
import { diemMau } from "../loi/he-nhanh";
import { ChonHe } from "./ChonHe";
import { Hop } from "./Hop";

/** Ô tích dùng khai báo này cho các tệp cùng loại còn chờ. */
function OApDung(p: { so: number; co: boolean; dat(b: boolean): void; ghiChu: string }) {
  if (!p.so) return null;
  return <label className="chk ap-dung-het" title={p.ghiChu}><input type="checkbox" checked={p.co} onChange={(e) => p.dat(e.target.checked)} data-truong="ap-dung-het" /> Áp dụng cho {p.so} tệp còn lại <small className="tt">({p.ghiChu})</small></label>;
}

export function HopNhapCad(p: { tenTep: string; nguon: NguonLop; kq: KetQuaNhapCad; thuTuLop: number; heGoiY: HeToaDo | null; /** số tệp CAD còn chờ */ conLai: number; onXong(ds: LopDuLieu[], chung?: MauNhapCad): void; onDong(): void }) {
  const [he, datHe] = useState<HeToaDo | null>(p.heGoiY);
  const mau = useMemo(() => diemMau(p.kq.doiTuong), [p.kq]);
  const [tach, datTach] = useState(p.kq.thongTin.theoLop.size > 1 && p.kq.thongTin.theoLop.size <= 64);
  const [boChu, datBoChu] = useState(false);
  const theoLop = useMemo(() => tachTheoLop(p.kq.doiTuong), [p.kq]);
  const canhBaoHe = kiemTraMau(p.kq, he);
  const [het, datHet] = useState(false);
  const nhap = () => {
    const m = { he, tach, boChu };
    p.onXong(lopTuCad(p.tenTep, p.nguon, p.kq, m, p.thuTuLop), het ? m : undefined);
  };
  return (
    <Hop tieuDe={`Mở bản vẽ — ${p.tenTep}`} rong={720} onDong={p.onDong}
      chan={<>
        <button onClick={p.onDong}>Hủy</button>
        {!he && <span className="tt">Bấm một hệ ở mục Chọn nhanh để bản vẽ nằm đúng chỗ.</span>}
        <button className={he ? "chinh" : ""} onClick={nhap} data-nut="nhap-cad">{he ? "Nhập và hiển thị trên bản đồ" : "Nhập, khai hệ sau"}</button>
      </>}>
      <p className="tt">{p.kq.doiTuong.length} đối tượng · {p.kq.thongTin.theoLop.size} Level/Layer · đơn vị {p.kq.thongTin.donVi}. Tệp CAD không lưu hệ tọa độ — để chồng lên ảnh vệ tinh cần khai báo hệ của bản vẽ (VN-2000 cần đúng kinh tuyến trục của tỉnh/vùng lập bản đồ).</p>
      <ChonHe giaTri={he} onDoi={datHe} nhan="Hệ tọa độ của bản vẽ" mau={mau} />
      {canhBaoHe.length > 0 && <div className="ds-loi">{canhBaoHe.map((c, i) => <div key={i} className="canh-bao">{c}</div>)}</div>}
      <label className="chk"><input type="checkbox" checked={tach} onChange={(e) => datTach(e.target.checked)} /> Tách mỗi Level/Layer thành một lớp ({theoLop.size})</label>
      <label className="chk"><input type="checkbox" checked={boChu} onChange={(e) => datBoChu(e.target.checked)} /> Bỏ qua đối tượng chữ</label>
      <OApDung so={p.conLai} co={het} dat={datHet} ghiChu="cùng hệ tọa độ và cách tách lớp; tệp có tọa độ không hợp với hệ này vẫn hỏi riêng" />
      {p.kq.canhBao.length > 0 && (
        <details open={p.kq.canhBao.some((c) => /^(CHƯA ĐỌC ĐƯỢC|Bỏ qua phần tử|TỆP .*CẮT CỤT|\d+ phần tử ở trang in)/.test(c))}>
          <summary>Ghi chú của bộ đọc ({p.kq.canhBao.length})</summary>
          <ul>{p.kq.canhBao.slice(0, 50).map((c, i) => <li key={i} className={/^(CHƯA ĐỌC ĐƯỢC|TỆP .*CẮT CỤT)/.test(c) ? "canh-bao" : undefined}>{c}</li>)}</ul>
        </details>
      )}
    </Hop>
  );
}

export function HopNhapMapInfo(p: { tenTep: string; lop: LopGdal[]; quaGdal: boolean; thuTuLop: number; /** số tệp MapInfo, Shapefile còn chờ */ conLai: number; onXong(ds: LopDuLieu[], chung?: MauNhapMapInfo): void; onDong(): void }) {
  const [ma, datMa] = useState<MaHoaMapInfo | undefined>(undefined);
  // Đọc MIF/MID ở luồng nền (bản đồ rừng toàn tỉnh có thể hàng trăm nghìn vùng) — đọc lại khi đổi bảng mã.
  const [doc, datDoc] = useState<DocMif[] | string | null>(null);
  const [he, datHe] = useState<HeToaDo | null>(null);
  const [khoaHe, datKhoaHe] = useState(0);
  const nguoiChonHe = useRef(false);
  useEffect(() => {
    let huy = false;
    datDoc(null);
    Promise.all(p.lop.map(async (l) => ({ l, r: await goiNen("docLopMif", [l.mif, l.mid, p.lop.length > 1 ? l.tenLop : p.tenTep, ma]) })))
      .then((d) => {
        if (huy) return;
        datDoc(d);
        if (!nguoiChonHe.current) {
          datHe(heCuaMif(d[0]));
          datKhoaHe((k) => k + 1);
        }
      })
      .catch((e: Error) => !huy && datDoc(e.message));
    return () => {
      huy = true;
    };
  }, [p.lop, p.tenTep, ma]);
  const dau = Array.isArray(doc) ? doc[0]?.r : undefined;
  const [cotNhan, datCotNhan] = useState<string>("");
  const [het, datHet] = useState(false);
  const nhap = () => {
    if (!Array.isArray(doc)) return;
    const m = { he, ma, cotNhan };
    p.onXong(lopTuMif(p.tenTep, doc, m, p.quaGdal, p.thuTuLop), het ? m : undefined);
  };
  return (
    <Hop tieuDe={`Mở bản đồ MapInfo — ${p.tenTep}`} rong={980} onDong={p.onDong}
      chan={<>
        <button onClick={p.onDong}>Hủy</button>
        {!he && Array.isArray(doc) && <span className="tt">Bấm một hệ ở mục Chọn nhanh để bản đồ nằm đúng chỗ.</span>}
        <button className={he ? "chinh" : ""} disabled={!Array.isArray(doc)} onClick={nhap} data-nut="nhap-mapinfo">{he ? "Nhập và hiển thị trên bản đồ" : "Nhập, khai hệ sau"}</button>
      </>}>
      {doc === null ? (
        <div className="tt">Đang đọc {p.lop.length > 1 ? `${p.lop.length} lớp` : p.tenTep} ở luồng nền…</div>
      ) : typeof doc === "string" ? (
        <div className="loi">{doc}</div>
      ) : (
        <div className="luoi-2">
          <div className="cot">
            <p className="tt">{doc.map(({ l, r }) => `${l.tenLop}: ${r.doiTuong.length} đối tượng, ${r.cot.length} cột`).join(" · ")}</p>
            {dau?.coordSys && (
              <div className={dau.coordSys.he ? "tt" : "canh-bao"}>
                {dau.coordSys.he ? <>Hệ đọc từ tệp: <b>{tenHe(dau.coordSys.he)}</b>. </> : null}
                {dau.coordSys.ghiChu.join(" ")}
              </div>
            )}
            <ChonHe key={khoaHe} giaTri={he} onDoi={(h) => ((nguoiChonHe.current = true), datHe(h))} nhan="Hệ tọa độ của lớp" />
            <label>
              Bảng mã chữ ({dau?.goiY.chacChan ? "xác định từ tệp" : "cần kiểm tra"}: {dau?.goiY.lyDo})
              <select value={ma ?? dau?.maHoa} onChange={(e) => datMa(e.target.value as MaHoaMapInfo)} data-truong="ma-hoa">
                {(Object.keys(TEN_MA_HOA) as MaHoaMapInfo[]).map((k) => <option key={k} value={k}>{TEN_MA_HOA[k]}</option>)}
              </select>
            </label>
            <label>
              Cột làm nhãn
              <select value={cotNhan} onChange={(e) => datCotNhan(e.target.value)}>
                <option value="">— không ghi nhãn —</option>
                {dau?.cot.map((c) => <option key={c.ten} value={c.ten}>{c.ten} ({c.kieu})</option>)}
              </select>
            </label>
            <OApDung so={p.conLai} co={het} dat={datHet} ghiChu="tệp ghi sẵn hệ tọa độ thì theo hệ của tệp; tệp không rõ hệ hoặc tọa độ không hợp vẫn hỏi riêng" />
            {dau && dau.canhBao.length > 0 && <div className="ds-loi">{dau.canhBao.map((c, i) => <div key={i} className="canh-bao">{c}</div>)}</div>}
          </div>
          <div className="cot">
            <div className="xem-truoc">
              <table>
                <thead><tr><th>#</th><th>Loại</th>{dau?.cot.map((c) => <th key={c.ten}>{c.ten}</th>)}</tr></thead>
                <tbody>
                  {dau?.doiTuong.slice(0, 40).map((d, i) => (
                    <tr key={i}><td>{String(d.thuocTinh.ban_ghi)}</td><td>{{ diem: "Điểm", duong: "Đường", vung: "Vùng", chu: "Chữ" }[d.loai]}</td>{dau.cot.map((c) => <td key={c.ten}>{String(d.thuocTinh[c.ten] ?? "")}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </Hop>
  );
}
