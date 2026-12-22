/**
 * Hộp nhập bản vẽ CAD (DGN/DXF/DWG đã chuyển) và bản đồ MapInfo/Shapefile: khai báo hệ tọa độ (bắt buộc để hiện
 * trên ảnh vệ tinh — CAD không lưu hệ), tách lớp theo Level/Layer, chọn bảng mã và cột nhãn (MapInfo).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { goiNen } from "../nen/may-nen";
import { tachTheoLop, type KetQuaNhapCad } from "../loi/nhap/cad";
import { docLopMif } from "../loi/nhap/gdal-mapinfo";
import { TEN_MA_HOA, type MaHoaMapInfo } from "../loi/nhap/mapinfo";
import type { LopGdal } from "../loi/nhap/gdal-mapinfo";
import { kiemTraBatThuong, tenHe, type HeToaDo } from "../loi/he-toa-do";
import { taoLop, type LopDuLieu, type NguonLop } from "../loi/kieu";
import { ChonHe } from "./ChonHe";
import { Hop } from "./Hop";

const kiemTraMau = (lop: { doiTuong: { toaDo: [number, number][] }[] }, he: HeToaDo | null) => {
  if (!he) return [];
  const ds = new Set<string>();
  for (const d of lop.doiTuong.slice(0, 300)) for (const c of kiemTraBatThuong(d.toaDo[0]!, he)) ds.add(c);
  return [...ds].slice(0, 5);
};

export function HopNhapCad(p: { tenTep: string; nguon: NguonLop; kq: KetQuaNhapCad; thuTuLop: number; heGoiY: HeToaDo | null; onXong(ds: LopDuLieu[]): void; onDong(): void }) {
  const [he, datHe] = useState<HeToaDo | null>(p.heGoiY);
  const [tach, datTach] = useState(p.kq.thongTin.theoLop.size > 1 && p.kq.thongTin.theoLop.size <= 64);
  const [boChu, datBoChu] = useState(false);
  const theoLop = useMemo(() => tachTheoLop(p.kq.doiTuong), [p.kq]);
  const canhBaoHe = kiemTraMau(p.kq, he);
  const nhap = () => {
    const ds0 = boChu ? p.kq.doiTuong.filter((d) => d.loai !== "chu") : p.kq.doiTuong;
    const nhom = tach ? [...tachTheoLop(ds0)] : [[p.tenTep.replace(/\.[^.]+$/, ""), ds0] as const];
    const lop = nhom
      .filter(([, ds]) => ds.length)
      .map(([ten, ds], i) => {
        const l = taoLop(tach ? `${p.tenTep.replace(/\.[^.]+$/, "")} · ${ten}` : ten, p.nguon, he, [...ds], p.thuTuLop + i);
        l.tenTep = p.tenTep;
        l.canhBao = [`Đơn vị bản vẽ: ${p.kq.thongTin.donVi}; ${p.kq.thongTin.soPhanTu} phần tử.`, ...p.kq.canhBao, ...(he ? [] : ["Chưa khai báo hệ tọa độ: lớp chưa hiển thị trên ảnh vệ tinh."])];
        return l;
      });
    p.onXong(lop);
  };
  return (
    <Hop tieuDe={`Mở bản vẽ — ${p.tenTep}`} rong={720} onDong={p.onDong}
      chan={<>
        <button onClick={p.onDong}>Hủy</button>
        <button className="chinh" onClick={nhap} data-nut="nhap-cad">{he ? "Nhập và hiển thị trên bản đồ" : "Nhập (chưa khai báo hệ)"}</button>
      </>}>
      <p className="tt">{p.kq.doiTuong.length} đối tượng · {p.kq.thongTin.theoLop.size} Level/Layer · đơn vị {p.kq.thongTin.donVi}. Tệp CAD không lưu hệ tọa độ — để chồng lên ảnh vệ tinh cần khai báo hệ của bản vẽ (VN-2000 cần đúng kinh tuyến trục của tỉnh/vùng lập bản đồ).</p>
      <ChonHe giaTri={he} onDoi={datHe} nhan="Hệ tọa độ của bản vẽ" />
      {canhBaoHe.length > 0 && <div className="ds-loi">{canhBaoHe.map((c, i) => <div key={i} className="canh-bao">{c}</div>)}</div>}
      <label className="chk"><input type="checkbox" checked={tach} onChange={(e) => datTach(e.target.checked)} /> Tách mỗi Level/Layer thành một lớp ({theoLop.size})</label>
      <label className="chk"><input type="checkbox" checked={boChu} onChange={(e) => datBoChu(e.target.checked)} /> Bỏ qua đối tượng chữ</label>
      {p.kq.canhBao.length > 0 && (
        <details open={p.kq.canhBao.some((c) => /^(CHƯA ĐỌC ĐƯỢC|Bỏ qua phần tử|TỆP .*CẮT CỤT|\d+ phần tử ở trang in)/.test(c))}>
          <summary>Ghi chú của bộ đọc ({p.kq.canhBao.length})</summary>
          <ul>{p.kq.canhBao.slice(0, 50).map((c, i) => <li key={i} className={/^(CHƯA ĐỌC ĐƯỢC|TỆP .*CẮT CỤT)/.test(c) ? "canh-bao" : undefined}>{c}</li>)}</ul>
        </details>
      )}
    </Hop>
  );
}

export function HopNhapMapInfo(p: { tenTep: string; lop: LopGdal[]; quaGdal: boolean; thuTuLop: number; onXong(ds: LopDuLieu[]): void; onDong(): void }) {
  const [ma, datMa] = useState<MaHoaMapInfo | undefined>(undefined);
  // Đọc MIF/MID ở luồng nền (bản đồ rừng toàn tỉnh có thể hàng trăm nghìn vùng) — đọc lại khi đổi bảng mã.
  const [doc, datDoc] = useState<{ l: LopGdal; r: ReturnType<typeof docLopMif> }[] | string | null>(null);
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
          datHe(d[0]?.l.heGoc ? d[0].l.heGoc.he : (d[0]?.r.coordSys?.he ?? null));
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
  const nhap = () => {
    if (!Array.isArray(doc)) return;
    p.onXong(
      doc.map(({ l, r }, i) => {
        const lop = taoLop(p.lop.length > 1 ? l.tenLop : p.tenTep.replace(/\.[^.]+$/, ""), /\.shp$/i.test(p.tenTep) ? "shp" : "mapinfo", he, r.doiTuong.map((d) => (cotNhan && d.loai !== "chu" ? { ...d, nhan: String(d.thuocTinh[cotNhan] ?? "") } : d)), p.thuTuLop + i);
        lop.tenTep = p.tenTep;
        lop.kieu = { ...lop.kieu, hienNhan: !!cotNhan };
        lop.canhBao = [
          `${p.quaGdal ? "Đọc qua GDAL (chuyển sang MIF trong bộ nhớ)" : "Đọc MIF/MID trực tiếp"}; ${r.soBanGhi} bản ghi; bảng mã ${TEN_MA_HOA[r.maHoa]}.`,
          ...(r.coordSys?.goc ? [`CoordSys trong tệp: ${r.coordSys.goc}`] : []),
          ...(l.heGoc?.ghiChu ?? r.coordSys?.ghiChu ?? []),
          ...r.canhBao,
        ];
        return lop;
      }),
    );
  };
  return (
    <Hop tieuDe={`Mở bản đồ MapInfo — ${p.tenTep}`} rong={980} onDong={p.onDong}
      chan={<>
        <button onClick={p.onDong}>Hủy</button>
        <button className="chinh" disabled={!Array.isArray(doc)} onClick={nhap} data-nut="nhap-mapinfo">{he ? "Nhập và hiển thị trên bản đồ" : "Nhập (chưa khai báo hệ)"}</button>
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
