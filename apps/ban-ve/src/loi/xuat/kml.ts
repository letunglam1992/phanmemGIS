/**
 * Ghi KML 2.2 / KMZ — mở được bằng Google Earth Pro, Google Earth Web, QGIS.
 * Tọa độ KML bắt buộc là kinh độ, vĩ độ WGS-84 (OGC 07-147r2): bộ gọi đổi hệ trước (sangWgs84), bộ ghi giữ 8 chữ số
 * thập phân (≈ 1 mm), không làm tròn thêm.
 * - Mỗi lớp → Folder có Style riêng (màu nét, độ dày, màu nền + độ trong suốt). Màu KML theo thứ tự aabbggrr.
 * - Điểm → Placemark/Point có tên; vùng → Polygon (outer + inner); đường → LineString; tessellate + clampToGround.
 * - Bảng thuộc tính → ExtendedData (giữ tên trường gốc) và mô tả HTML có tọa độ gốc (VN-2000) để đối chiếu.
 */
import { zipSync, strToU8 } from "fflate";
import { mauDoiTuong, rgb, type LopXuat } from "./chung";
import { cacPhanVung, type DoiTuong, type ToaDo } from "../kieu";

export interface LopKml {
  ten: string;
  mau: string;
  doDuc: number;
  doDucNen: number;
  netDay: number;
  /** Màu theo loại của lớp, như trên bản đồ. */
  mauTheo?: LopXuat["mauTheo"];
  /** Đối tượng ở WGS-84 [kinh, vĩ]. */
  doiTuong: DoiTuong[];
  /** Đối tượng ở hệ gốc (cùng thứ tự) — để ghi tọa độ gốc vào mô tả; có thể bỏ. */
  goc?: DoiTuong[];
  tenHeGoc?: string;
  /** false: lớp có trong tệp nhưng tắt sẵn. */
  hien?: boolean;
  /** Không ghi bảng thuộc tính. */
  boThuocTinh?: boolean;
}

/** Ảnh phủ mặt đất trong KMZ; khung [Tây, Nam, Đông, Bắc] theo độ WGS-84. */
export interface AnhKml { ten: string; tep: string; khung: [number, number, number, number]; noiDung: Uint8Array }
export interface ThemKml { anh: AnhKml[]; ghiChu: string[] }

/** Bỏ ký tự điều khiển (chữ từ bản vẽ CAD hay lẫn): XML không cho phép, Google Earth từ chối cả tệp. */
export const xmlThoat = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);

/** Màu KML aabbggrr. */
export function mauKml(hex: string, doDuc: number): string {
  const [r, g, b] = rgb(hex);
  const a = Math.round(Math.max(0, Math.min(1, doDuc)) * 255);
  return [a, b, g, r].map((v) => v.toString(16).padStart(2, "0")).join("");
}

const toaDoKml = (ds: ToaDo[], kin: boolean) => {
  const v = kin && ds.length ? [...ds, ds[0]!] : ds;
  return v.map(([x, y]) => `${x.toFixed(8)},${y.toFixed(8)},0`).join(" ");
};

function moTa(dt: DoiTuong, goc: DoiTuong | undefined, tenHe: string | undefined): string {
  const dong: string[] = [];
  for (const [k, v] of Object.entries(dt.thuocTinh)) if (v !== "" && v !== undefined) dong.push(`<tr><td><b>${xmlThoat(k)}</b></td><td>${xmlThoat(String(v))}</td></tr>`);
  if (dt.loai === "diem" || dt.loai === "chu") {
    const [lon, lat] = dt.toaDo[0]!;
    dong.push(`<tr><td><b>Kinh độ, vĩ độ (WGS-84)</b></td><td>${lon.toFixed(8)}, ${lat.toFixed(8)}</td></tr>`);
    if (goc && tenHe) {
      const [e, n] = goc.toaDo[0]!;
      dong.push(`<tr><td><b>${xmlThoat(tenHe)}</b></td><td>X = ${n.toFixed(3)}; Y = ${e.toFixed(3)}</td></tr>`);
    }
  }
  return `<![CDATA[<table border="1" cellpadding="2" style="border-collapse:collapse">${dong.join("")}</table>]]>`;
}

export function ghiKml(tenTaiLieu: string, dsLop: LopKml[], them?: ThemKml): string {
  const o: string[] = [];
  o.push('<?xml version="1.0" encoding="UTF-8"?>');
  o.push('<kml xmlns="http://www.opengis.net/kml/2.2">');
  o.push(`<Document><name>${xmlThoat(tenTaiLieu)}</name>`);
  if (them?.ghiChu.length) o.push(`<description>${xmlThoat(them.ghiChu.join("\n"))}</description>`);
  for (const a of them?.anh ?? []) o.push(`<GroundOverlay><name>${xmlThoat(a.ten)}</name><drawOrder>0</drawOrder><Icon><href>${a.tep}</href></Icon><LatLonBox><north>${a.khung[3]}</north><south>${a.khung[1]}</south><east>${a.khung[2]}</east><west>${a.khung[0]}</west></LatLonBox></GroundOverlay>`);
  const kieu = (id: string, l: LopKml, diem: string, nen: string | null) =>
    `<Style id="${id}"><IconStyle><color>${mauKml(diem, l.doDuc)}</color><scale>0.8</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle>` +
    `<LabelStyle><scale>0.8</scale></LabelStyle><LineStyle><color>${mauKml(nen === null || diem === l.mau ? l.mau : diem, l.doDuc)}</color><width>${l.netDay}</width></LineStyle>` +
    `<PolyStyle><color>${mauKml(nen ?? l.mau, l.doDucNen)}</color><fill>${nen !== null && l.doDucNen > 0 ? 1 : 0}</fill><outline>1</outline></PolyStyle></Style>`;
  const kieuCua = dsLop.map((l, i) => {
    o.push(kieu(`lop${i}`, l, l.mau, l.mau));
    if (!l.mauTheo) return () => `lop${i}`;
    // mỗi màu của bảng phân loại một kiểu; loại chỉ vẽ viền không tô nền
    const da = new Map<string, string>(), mt = l.mauTheo;
    for (const d of l.doiTuong) {
      const goc = mt.bang[String(d.thuocTinh[mt.truong] ?? "")] ?? mt.khac ?? l.mau;
      if (!da.has(goc)) da.set(goc, `lop${i}m${da.size}`), o.push(kieu(da.get(goc)!, l, mauDoiTuong(l, d), goc === "none" ? null : goc));
    }
    return (d: DoiTuong) => da.get(mt.bang[String(d.thuocTinh[mt.truong] ?? "")] ?? mt.khac ?? l.mau)!;
  });
  dsLop.forEach((l, i) => {
    o.push(`<Folder><name>${xmlThoat(l.ten)}</name>${l.hien === false ? "<visibility>0</visibility>" : ""}`);
    l.doiTuong.forEach((d, j) => {
      const ten = d.nhan ?? String(d.thuocTinh.ten ?? "");
      const ed = Object.entries(l.boThuocTinh ? {} : d.thuocTinh)
        .filter(([, v]) => v !== "" && v !== undefined)
        .map(([k, v]) => `<Data name="${xmlThoat(k)}"><value>${xmlThoat(String(v))}</value></Data>`)
        .join("");
      let hinh = "";
      switch (d.loai) {
        case "diem":
        case "chu":
          hinh = `<Point><coordinates>${toaDoKml(d.toaDo, false)}</coordinates></Point>`;
          break;
        case "duong":
          hinh = `<LineString><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><coordinates>${toaDoKml(d.toaDo, false)}</coordinates></LineString>`;
          break;
        case "vung":
          hinh = cacPhanVung(d)
            .map(
              (p) =>
                `<Polygon><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><outerBoundaryIs><LinearRing><coordinates>${toaDoKml(p.toaDo, true)}</coordinates></LinearRing></outerBoundaryIs>` +
                (p.lo ?? []).map((v) => `<innerBoundaryIs><LinearRing><coordinates>${toaDoKml(v, true)}</coordinates></LinearRing></innerBoundaryIs>`).join("") +
                "</Polygon>",
            )
            .join("");
          if (d.phanThem?.length) hinh = `<MultiGeometry>${hinh}</MultiGeometry>`;
          break;
      }
      o.push(`<Placemark>${ten ? `<name>${xmlThoat(ten)}</name>` : ""}${l.hien === false ? "<visibility>0</visibility>" : ""}${l.boThuocTinh ? "" : `<description>${moTa(d, l.goc?.[j], l.tenHeGoc)}</description>`}<styleUrl>#${kieuCua[i]!(d)}</styleUrl>${ed ? `<ExtendedData>${ed}</ExtendedData>` : ""}${hinh}</Placemark>`);
    });
    o.push("</Folder>");
  });
  o.push("</Document></kml>");
  return o.join("\n");
}

export function ghiKmz(tenTaiLieu: string, dsLop: LopKml[], them?: ThemKml): Uint8Array {
  return zipSync({ "doc.kml": strToU8(ghiKml(tenTaiLieu, dsLop, them)), ...Object.fromEntries((them?.anh ?? []).map((a) => [a.tep, [a.noiDung, { level: 0 }] as [Uint8Array, { level: 0 }]])) }, { level: 6 });
}
