/**
 * Xuất bản vẽ: DGN (MicroStation V7), DXF (R12), DWG (ghi trực tiếp bằng acad-ts, AutoCAD 2000–2018),
 * KML/KMZ (Google Earth). Đổi hệ khi xuất chỉ làm khi mọi lớp đã khai báo hệ; không thì ghi nguyên số liệu gốc.
 */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { useMemo, useState } from "react";
import { ghiDgn } from "../loi/xuat/dgn";
import { ghiDxf } from "../loi/xuat/dxf";
import { ghiDwg, type PhienBanDwg } from "../loi/xuat/dwg";
import { ghiKml, ghiKmz, type LopKml } from "../loi/xuat/kml";
import { TUY_CHON_BAN_VE, type LopXuat, type TuyChonBanVe } from "../loi/xuat/chung";
import { laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { doiHeDoiTuong } from "../loi/phan-tich/chuan-bi";
import type { DuAn, LopDuLieu } from "../loi/kieu";
import { moBangUngDung, taiXuong } from "../tai-xuong";
import { ChonHe } from "./ChonHe";
import { Hop } from "./Hop";

type DinhDang = "dgn" | "dxf" | "dwg" | "kml" | "kmz";

interface Props {
  duAn: DuAn;
  dinhDang: "cad" | "kml";
  lopChon: string | null;
  onBao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void;
  onDong(): void;
}

const tenTepAn = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "_").trim() || "ban-ve";

export function HopXuat(p: Props) {
  const lopVe = p.duAn.lop.filter((l) => l.doiTuong.length > 0);
  const [dd, datDd] = useState<DinhDang>(p.dinhDang === "kml" ? "kmz" : "dgn");
  const [chon, datChon] = useState<Set<string>>(() => new Set(p.lopChon ? [p.lopChon] : lopVe.filter((l) => l.hien).map((l) => l.id)));
  const [giuHe, datGiuHe] = useState(() => {
    const ds = lopVe.filter((l) => (p.lopChon ? l.id === p.lopChon : l.hien));
    return new Set(ds.map((l) => JSON.stringify(l.he))).size <= 1 || !p.duAn.heLamViec;
  });
  const [heDich, datHeDich] = useState<HeToaDo | null>(p.duAn.heLamViec);
  const [tc, datTc] = useState<TuyChonBanVe>({ ...TUY_CHON_BAN_VE });
  const [khongDau, datKhongDau] = useState(false);
  const [banDwg, datBanDwg] = useState<PhienBanDwg>("2018");
  const [level, datLevel] = useState<Record<string, number>>(() => Object.fromEntries(p.duAn.lop.map((l, i) => [l.id, Math.min(63, i + 1)])));
  const [ten, datTen] = useState(tenTepAn(p.duAn.ten));
  const [mot, datMot] = useState(true);
  const [dang, datDang] = useState(false);
  const laKml = dd === "kml" || dd === "kmz";

  const dsLop = lopVe.filter((l) => chon.has(l.id));
  const heCacLop = new Set(dsLop.map((l) => (l.he ? JSON.stringify(l.he) : "null")));
  const loi = useMemo(() => {
    if (!dsLop.length) return "Chưa chọn lớp nào.";
    if (laKml) {
      const thieu = dsLop.filter((l) => !l.he);
      return thieu.length ? `KML dùng WGS-84: cần khai báo hệ tọa độ cho lớp ${thieu.map((l) => `"${l.ten}"`).join(", ")} trước (phần mềm không tự giả định hệ).` : null;
    }
    if (giuHe) return heCacLop.size > 1 ? "Các lớp đã chọn khác hệ tọa độ (hoặc có lớp chưa khai báo) — chọn \"Đổi sang hệ\" hoặc xuất từng nhóm lớp cùng hệ." : null;
    if (!heDich) return "Chọn hệ tọa độ đích.";
    const thieu = dsLop.filter((l) => !l.he);
    if (thieu.length) return `Không đổi hệ được lớp chưa khai báo hệ: ${thieu.map((l) => `"${l.ten}"`).join(", ")}.`;
    return null;
  }, [dsLop, laKml, giuHe, heDich, heCacLop.size]);
  const heRa: HeToaDo | null = laKml ? WGS84 : giuHe ? (dsLop[0]?.he ?? null) : heDich;
  const diaLyRa = heRa ? laHeDiaLy(heRa) : false;

  const lopXuat = (l: LopDuLieu): LopXuat => ({
    ten: l.ten,
    mau: l.kieu.mau,
    level: level[l.id],
    doDucNen: l.kieu.doDucNen,
    netDay: l.kieu.netDay,
    kieuNet: l.kieu.kieuNet,
    doiTuong: giuHe || !heDich || !l.he ? l.doiTuong : doiHeDoiTuong(l.doiTuong, l.he, heDich),
  });
  const lopKml = (l: LopDuLieu): LopKml => ({
    ten: l.ten,
    mau: l.kieu.mau,
    doDuc: l.kieu.doDuc,
    doDucNen: l.kieu.doDucNen,
    netDay: l.kieu.netDay,
    doiTuong: doiHeDoiTuong(l.doiTuong, l.he!, WGS84),
    goc: l.doiTuong,
    tenHeGoc: tenHe(l.he),
  });

  const taoTep = async (ds: LopDuLieu[], tenGoc: string): Promise<{ bytes: Uint8Array; ten: string; mime: string }> => {
    const tcRa = { ...tc, soThapPhan: diaLyRa ? Math.max(tc.soThapPhan, 8) : tc.soThapPhan };
    if (dd === "kml") return { bytes: new TextEncoder().encode(ghiKml(tenGoc, ds.map(lopKml))), ten: `${tenGoc}.kml`, mime: "application/vnd.google-earth.kml+xml" };
    if (dd === "kmz") return { bytes: ghiKmz(tenGoc, ds.map(lopKml)), ten: `${tenGoc}.kmz`, mime: "application/vnd.google-earth.kmz" };
    if (dd === "dgn") return { bytes: ghiDgn(ds.map(lopXuat), { ...tcRa, khongDau }), ten: `${tenGoc}.dgn`, mime: "application/octet-stream" };
    if (dd === "dxf") return { bytes: new TextEncoder().encode(ghiDxf(ds.map(lopXuat), tcRa)), ten: `${tenGoc}.dxf`, mime: "application/dxf" };
    return { bytes: ghiDwg(ds.map(lopXuat), tcRa, banDwg), ten: `${tenGoc}.dwg`, mime: "application/acad" };
  };

  const xuat = async (moGe = false) => {
    datDang(true);
    try {
      const nhom = mot ? [{ ds: dsLop, ten }] : dsLop.map((l) => ({ ds: [l], ten: `${ten}_${tenTepAn(l.ten)}` }));
      for (const n of nhom) {
        const t = await taoTep(n.ds, n.ten);
        if (moGe) {
          const duong = await moBangUngDung(t.bytes, t.ten);
          p.onBao("thong-tin", `Đã mở ${t.ten} bằng ứng dụng mặc định (${duong}).`);
        } else {
          const noi = await taiXuong(t.bytes, t.ten, t.mime);
          if (noi) p.onBao("thong-tin", `Đã xuất ${dd.toUpperCase()}: ${noi} — ${n.ds.length} lớp, ${n.ds.reduce((s, l) => s + l.doiTuong.length, 0)} đối tượng, hệ ${tenHe(heRa)}.`);
        }
      }
      p.onDong();
    } catch (e) {
      p.onBao("loi", `Xuất ${dd.toUpperCase()} không thành công: ${thongDiepLoi(e)}`);
    } finally {
      datDang(false);
    }
  };

  const so = (k: keyof TuyChonBanVe, nhan: string, buoc = 0.1) => (
    <label>
      {nhan}
      <input type="number" step={buoc} min={0} value={tc[k] as number} onChange={(e) => datTc({ ...tc, [k]: Number(e.target.value) })} />
    </label>
  );

  return (
    <Hop tieuDe={laKml ? "Xuất KML / KMZ (Google Earth)" : "Xuất bản vẽ CAD"} rong={860} onDong={p.onDong}
      chan={<>
        {loi && <span className="loi">{loi}</span>}
        <button onClick={p.onDong}>Hủy</button>
        {dd === "kmz" && <button disabled={!!loi || dang} onClick={() => void xuat(true)} title="Ghi KMZ vào thư mục tạm và mở bằng ứng dụng mặc định cho .kmz (Google Earth Pro nếu đã cài)">Mở bằng Google Earth Pro</button>}
        <button className="chinh" disabled={!!loi || dang} onClick={() => void xuat()} data-nut="xuat">{dang ? "Đang xuất…" : `Xuất ${dd.toUpperCase()}`}</button>
      </>}>
      <div className="luoi-2">
        <div className="cot">
          <fieldset>
            <legend>Định dạng</legend>
            {(laKml ? (["kmz", "kml"] as const) : (["dgn", "dxf", "dwg"] as const)).map((k) => (
              <label key={k} className="chk">
                <input type="radio" name="dd" checked={dd === k} onChange={() => datDd(k)} />
                {{ dgn: "DGN — MicroStation V7 (ISFF 2D)", dxf: "DXF — AutoCAD R12 (mở được bằng AutoCAD, MicroStation, QGIS)", dwg: "DWG — AutoCAD (ghi trực tiếp, không cần phần mềm khác)", kmz: "KMZ — KML nén (Google Earth Pro, Google Earth Web)", kml: "KML — văn bản XML" }[k]}
              </label>
            ))}
            {dd === "dwg" && (
              <small>
                Ghi DWG trực tiếp bằng thư viện mã nguồn mở acad-ts (MIT) — không cần AutoCAD hay ODA File Converter. Lớp, màu, kiểu nét, điểm, đường, vùng, chữ như bản DXF; tọa độ ghi nguyên giá trị.{" "}
                <label>Phiên bản: <select value={banDwg} onChange={(e) => datBanDwg(e.target.value as PhienBanDwg)} data-truong="ban-dwg">
                  {(["2018", "2013", "2010", "2007", "2004", "2000"] as const).map((v) => <option key={v} value={v}>AutoCAD {v}</option>)}
                </select></label>
                {banDwg <= "2004" && " Bản trước 2007 không lưu Unicode: chữ tiếng Việt ghi dạng \\U+XXXX (AutoCAD hiển thị đúng dấu)."}
              </small>
            )}
            {dd === "dgn" && <small>DGN V7 ghi trực tiếp (không đổi tên DXF): mỗi lớp một Level, đơn vị chính m, phụ mm, gốc tọa độ toàn cục đặt tại tâm dữ liệu để giữ độ chính xác. MicroStation V8 mở và lưu lại thành V8 được.</small>}
          </fieldset>
          <fieldset>
            <legend>Lớp xuất ({dsLop.length}/{lopVe.length})</legend>
            <div className="ds-chon">
              {lopVe.map((l) => (
                <div key={l.id} className="hang">
                  <label className="chk">
                    <input type="checkbox" checked={chon.has(l.id)} onChange={(e) => { const s = new Set(chon); e.target.checked ? s.add(l.id) : s.delete(l.id); datChon(s); }} />
                    <span className="o-mau" style={{ background: l.kieu.mau }} /> {l.ten} <small>({l.doiTuong.length} — {tenHe(l.he)})</small>
                  </label>
                  {dd === "dgn" && (
                    <input type="number" min={1} max={63} value={level[l.id]} onChange={(e) => datLevel({ ...level, [l.id]: Math.max(1, Math.min(63, Number(e.target.value) || 1)) })} title="Level DGN (1–63)" className="so-nho" />
                  )}
                </div>
              ))}
            </div>
            <label className="chk"><input type="checkbox" checked={mot} onChange={(e) => datMot(e.target.checked)} /> Gộp các lớp vào một tệp (bỏ chọn: mỗi lớp một tệp)</label>
          </fieldset>
        </div>
        <div className="cot">
          {!laKml && (
            <fieldset>
              <legend>Hệ tọa độ bản vẽ</legend>
              <label className="chk"><input type="radio" checked={giuHe} onChange={() => datGiuHe(true)} /> Giữ nguyên hệ của lớp ({heCacLop.size === 1 ? tenHe(dsLop[0]?.he ?? null) : "các lớp khác hệ"})</label>
              <label className="chk"><input type="radio" checked={!giuHe} onChange={() => datGiuHe(false)} /> Đổi sang hệ:</label>
              {!giuHe && <ChonHe giaTri={heDich} onDoi={datHeDich} choPhepTrong={false} nhan="Hệ đích" />}
              <small>Bản vẽ CAD ghi Đông → trục X, Bắc → trục Y (đơn vị mét; hệ địa lý: độ).</small>
            </fieldset>
          )}
          {laKml && <p className="tt">KML/KMZ luôn ở WGS-84 (theo chuẩn OGC KML 2.2). Mô tả mỗi đối tượng ghi kèm tọa độ gốc ({[...new Set(dsLop.map((l) => tenHe(l.he)))].join("; ")}) và toàn bộ thuộc tính. Màu, độ đục, độ dày nét lấy theo kiểu hiển thị từng lớp.</p>}
          {!laKml && (
            <fieldset>
              <legend>Ký hiệu, chữ</legend>
              <div className="luoi-2 nho">
                {so("chieuCaoChu", "Chiều cao chữ (m)")}
                {so("coKyHieu", "Bán kính ký hiệu điểm (m)")}
                {so("soThapPhan", "Số chữ số thập phân", 1)}
                {dd !== "dgn" && (
                  <label>Phông chữ (STYLE DXF)<input value={tc.phong} onChange={(e) => datTc({ ...tc, phong: e.target.value })} /></label>
                )}
              </div>
              <label className="chk"><input type="checkbox" checked={tc.hienNhan} onChange={(e) => datTc({ ...tc, hienNhan: e.target.checked })} /> Ghi nhãn tên điểm</label>
              <label className="chk"><input type="checkbox" checked={tc.nhanToaDo} onChange={(e) => datTc({ ...tc, nhanToaDo: e.target.checked })} /> Ghi kèm tọa độ X, Y cạnh điểm</label>
              {dd === "dgn" && (
                <label className="chk" title="Chữ có dấu được ghi theo cách MicroStation lưu chữ Unicode (đã kiểm bằng GDAL; chưa kiểm trên MicroStation thật)">
                  <input type="checkbox" checked={khongDau} onChange={(e) => datKhongDau(e.target.checked)} /> Ghi nhãn không dấu (an toàn với phông mặc định MicroStation)
                </label>
              )}
            </fieldset>
          )}
          <label>
            Tên tệp (không gồm phần mở rộng)
            <input value={ten} onChange={(e) => datTen(tenTepAn(e.target.value))} />
          </label>
          <small>Nơi lưu: chọn trong hộp thoại "Lưu thành" — phần mềm không ghi đè tệp đầu vào.</small>
        </div>
      </div>
    </Hop>
  );
}

