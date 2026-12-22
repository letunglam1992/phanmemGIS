/**
 * Hệ tọa độ dạng WKT (tệp .prj của Shapefile, GeoPackage, GeoJSON qua GDAL).
 * Đọc: cần vì GDAL khi chuyển sang MIF ghi datum "Vietnam 2000" thành datum 104 (WGS-84) — EPSG:3405 (VN-2000 / UTM 48N)
 * bị nhận nhầm là WGS-84 / UTM 48N, bản đồ lệch khoảng 200 m. Ở đây đọc tên datum trong WKT gốc để quyết định.
 * Ghi: datum mang tên "Vietnam 2000" (không để "unknown") để QGIS, ArcGIS và chính phần mềm này nhận lại đúng.
 */
import { laHeDiaLy, tenHe, THAM_SO_QD05_2007, type HeToaDo } from "./he-toa-do";

export interface KetQuaWkt {
  he: HeToaDo | null;
  ghiChu: string[];
}

const so = (wkt: string, ten: RegExp): number | null => {
  const m = new RegExp(`PARAMETER\\s*\\[\\s*"(?:${ten.source})"\\s*,\\s*(-?[\\d.]+(?:e[-+]?\\d+)?)`, "i").exec(wkt);
  return m ? Number(m[1]) : null;
};

/** null = WKT là WGS-84 chuẩn hoặc không có gì để sửa → dùng hệ đọc từ MIF. */
export function docWkt(wkt: string): KetQuaWkt | null {
  const datum = /DATUM\s*\[\s*"([^"]*)"/i.exec(wkt)?.[1] ?? "";
  if (!datum) return null;
  if (/^(D_)?(WGS[ _]?(19)?84|World Geodetic System 1984)( ensemble)?$/i.test(datum)) return null;
  // Tệp do chính phần mềm / QGIS / GDAL ghi có 7 tham số ngay trong tên datum hoặc BOUNDCRS (-191,904…) = VN-2000 theo QĐ 05/2007.
  const laVn = /viet\s*_?nam[ _]?2000|vn[-_ ]?2000/i.test(datum) || (/-191[._]90/.test(wkt) && /-39[._]30/.test(wkt));
  if (!laVn) {
    // Ellipsoid WGS-84 nhưng datum không rõ tên: GDAL coi như WGS-84 → không được tự nhận.
    if (/unknown|user|custom|undefined/i.test(datum)) return { he: null, ghiChu: [`Tệp ghi datum không rõ tên ("${datum.slice(0, 60)}") — không tự coi là WGS-84; cần khai báo hệ tọa độ cho lớp.`] };
    return null;
  }
  const k = so(wkt, /Scale factor at natural origin|scale_factor/), lon = so(wkt, /Longitude of natural origin|central_meridian/);
  const fe = so(wkt, /False easting|false_easting/), fn = so(wkt, /False northing|false_northing/), lat0 = so(wkt, /Latitude of natural origin|latitude_of_origin/);
  const nguon = `Datum VN-2000 đọc từ tệp ("${datum.slice(0, 40)}"); tính chuyển WGS-84 theo 7 tham số Quyết định 05/2007/QĐ-BTNMT.`;
  if (!/PROJ(CS|CRS)\s*\[/i.test(wkt)) return { he: { loai: "VN2000_DIA_LY" }, ghiChu: [nguon] };
  if (lon === null || k === null || fe !== 500000 || (fn ?? 0) !== 0 || (lat0 ?? 0) !== 0 || !/Transverse[ _]Mercator|Gauss[ _]Kruger/i.test(wkt) || !(Math.abs(k - 0.9999) < 1e-9 || Math.abs(k - 0.9996) < 1e-9))
    return { he: null, ghiChu: [`Tệp ghi datum VN-2000 nhưng phép chiếu khác quy ước (kinh tuyến trục ${lon ?? "?"}, hệ số ${k ?? "?"}, dịch Đông ${fe ?? "?"}) — cần khai báo hệ tọa độ cho lớp.`] };
  const mui = Math.abs(k - 0.9999) < 1e-9 ? 3 : 6;
  return { he: { loai: "VN2000", kinhTuyenTruc: lon, mui }, ghiChu: [nguon, `VN-2000 phẳng, kinh tuyến trục ${lon}°, múi ${mui}° — đọc từ tệp.`] };
}

/** Hệ của phần mềm → WKT 1 để ghi tệp GIS. null = hệ tự khai báo (dùng thẳng chuỗi PROJ). */
export function ghiWkt(he: HeToaDo): string | null {
  const geo = (ten: string, datum: string, tw: string) => `GEOGCS["${ten}",DATUM["${datum}",SPHEROID["WGS 84",6378137,298.257223563]${tw}],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]`;
  const tm = (ten: string, g: string, lon: number, k: number) =>
    `PROJCS["${ten}",${g},PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",${lon}],PARAMETER["scale_factor",${k}],PARAMETER["false_easting",500000],PARAMETER["false_northing",0],UNIT["metre",1],AXIS["Easting",EAST],AXIS["Northing",NORTH]]`;
  if (he.loai === "WGS84") return "EPSG:4326";
  if (he.loai === "UTM") return `EPSG:326${he.mui}`;
  if (he.loai === "PROJ") return null;
  const t = he.thamSo ?? THAM_SO_QD05_2007;
  const vn = geo("VN-2000", "Vietnam_2000", `,TOWGS84[${[t.dx, t.dy, t.dz, t.rx, t.ry, t.rz, t.ppm].join(",")}]`);
  if (laHeDiaLy(he)) return vn;
  return he.loai === "VN2000" ? tm(tenHe({ ...he, thamSo: undefined }).normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/ +/g, " "), vn, he.kinhTuyenTruc, he.mui === 3 ? 0.9999 : 0.9996) : null;
}
