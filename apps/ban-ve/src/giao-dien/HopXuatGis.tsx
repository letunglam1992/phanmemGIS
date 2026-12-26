/** Xuất dữ liệu GIS: Shapefile, GeoPackage, GeoJSON, MapInfo TAB — giữ toàn bộ thuộc tính và hệ tọa độ (GDAL chạy trên máy). */
import { useState } from "react";
import { layGdalTrinhDuyet } from "../loi/nhap/gdal-mapinfo";
import { xuatGis, type DinhDangGis, type GdalGhi } from "../loi/xuat/gis";
import { gisTam, goiGhi, gpkgNen } from "../nen/may-nen";
import { tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import type { DuAn } from "../loi/kieu";
import { taiXuong } from "../tai-xuong";
import { ChonHe } from "./ChonHe";
import { Hop } from "./Hop";

const TEN: Record<DinhDangGis, string> = {
  gpkg: "GeoPackage (.gpkg) — QGIS, ArcGIS; nhiều lớp trong một tệp, giữ nguyên tên trường tiếng Việt",
  shp: "Shapefile (.zip gồm .shp, .shx, .dbf, .prj, .cpg) — tên trường tối đa 10 ký tự không dấu",
  tab: "MapInfo TAB (.zip gồm .tab, .map, .dat, .id) — tên trường tối đa 31 ký tự không dấu",
  geojson: "GeoJSON (.geojson) — luôn ở WGS-84 theo chuẩn RFC 7946",
};

export function HopXuatGis({ duAn, lopChon, bao, onDong }: { duAn: DuAn; lopChon?: string[] | undefined; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void }) {
  const ds = duAn.lop.filter((l) => l.doiTuong.length);
  const [dd, datDd] = useState<DinhDangGis>("gpkg");
  const [chon, datChon] = useState(() => new Set(ds.filter((l) => (lopChon ? lopChon.includes(l.id) : l.hien)).map((l) => l.id)));
  const [giu, datGiu] = useState(true);
  const [he, datHe] = useState<HeToaDo | null>(duAn.heLamViec);
  const [dang, datDang] = useState(false);
  const [loiChay, datLoiChay] = useState<string | null>(null);
  const lop = ds.filter((l) => chon.has(l.id));
  const thieu = lop.filter((l) => !l.he);
  const loi = !lop.length ? "Chưa chọn lớp nào." : thieu.length ? `Khai báo hệ tọa độ trước cho lớp: ${thieu.map((l) => `"${l.ten}"`).join(", ")}.` : dd !== "geojson" && !giu && !he ? "Chọn hệ tọa độ đích." : null;
  const chay = async () => {
    datDang(true);
    datLoiChay(null);
    try {
      const gdal = (await layGdalTrinhDuyet()) as unknown as GdalGhi;
      const den = dd === "geojson" ? WGS84 : giu ? null : he!;
      const daDoi = den ? await Promise.all(lop.map((l) => goiGhi("doiHe", [l.doiTuong, l.he!, den]))) : [];
      const r = await xuatGis(gdal, (ten, u8) => new File([u8 as BlobPart], ten), lop.map((l, i) => ({ ten: l.ten, he: den ?? l.he!, doiTuong: den ? daDoi[i]! : l.doiTuong })), dd, duAn.ten.replace(/[\\/:*?"<>|]+/g, "_"), gisTam, gpkgNen);
      const noi = await taiXuong(r.bytes, r.ten, r.mime);
      if (noi) {
        bao("thong-tin", `Đã xuất ${dd.toUpperCase()}: ${noi} — ${lop.length} lớp, ${lop.reduce((s, l) => s + l.doiTuong.length, 0)} đối tượng.${r.ghiChu.length ? ` ${r.ghiChu.join(" ")}` : ""}`);
        onDong();
      } else datDang(false);
    } catch (e) {
      datLoiChay(`Xuất không thành công: ${thongDiepLoi(e)}`);
      datDang(false);
    }
  };
  return (
    <Hop tieuDe="Xuất dữ liệu GIS" rong={820} onDong={onDong}
      chan={<>{(loi ?? loiChay) && <span className="loi">{loi ?? loiChay}</span>}<button onClick={onDong}>Đóng</button><button className="chinh" onClick={() => void chay()} disabled={!!loi || dang} data-nut="chay-xuat-gis">{dang ? "Đang xuất…" : `Xuất ${dd.toUpperCase()}`}</button></>}>
      <fieldset>
        <legend>Định dạng</legend>
        {(Object.keys(TEN) as DinhDangGis[]).map((k) => <label key={k} className="chk"><input type="radio" name="gis" checked={dd === k} onChange={() => datDd(k)} data-dd={k} /> {TEN[k]}</label>)}
      </fieldset>
      <div className="luoi-2">
        <fieldset>
          <legend>Lớp xuất ({lop.length}/{ds.length})</legend>
          <div className="ds-chon">
            {ds.map((l) => <label key={l.id} className="chk"><input type="checkbox" checked={chon.has(l.id)} onChange={(e) => { const s = new Set(chon); e.target.checked ? s.add(l.id) : s.delete(l.id); datChon(s); }} /> <span className="o-mau" style={{ background: l.kieu.mau }} /> {l.ten} <small>({l.doiTuong.length} — {tenHe(l.he)})</small></label>)}
          </div>
        </fieldset>
        <fieldset disabled={dd === "geojson"}>
          <legend>Hệ tọa độ</legend>
          <label className="chk"><input type="radio" checked={giu} onChange={() => datGiu(true)} /> Giữ hệ của từng lớp (không đổi số liệu)</label>
          <label className="chk"><input type="radio" checked={!giu} onChange={() => datGiu(false)} /> Đổi sang hệ khác</label>
          {!giu && dd !== "geojson" && <ChonHe giaTri={he} onDoi={datHe} nhan="Hệ đích" />}
        </fieldset>
      </div>
    </Hop>
  );
}
