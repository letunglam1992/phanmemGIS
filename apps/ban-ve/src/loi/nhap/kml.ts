/**
 * Đọc KML/KMZ (OGC KML 2.2): Placemark với Point, LineString, LinearRing, Polygon (outer/inner), MultiGeometry.
 * Tọa độ KML luôn là kinh độ, vĩ độ WGS-84 (OGC 07-147r2 §6.2) → lớp nhập vào có hệ WGS-84.
 * Giữ name, description, ExtendedData (Data/SimpleData) và thư mục (Folder) làm thuộc tính.
 * Dùng @xmldom/xmldom (chạy cả trong trình duyệt lẫn Node để kiểm thử).
 */
import { DOMParser } from "@xmldom/xmldom";
import { unzipSync, strFromU8 } from "fflate";
import { cacPhanVung, hinhTuPhan, taoId, type DoiTuong, type ToaDo } from "../kieu";

type El = Element;

const con = (e: El, ten: string): El[] => {
  const kq: El[] = [];
  for (let n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 1 && tenNut(n as El) === ten) kq.push(n as El);
  return kq;
};
const tenNut = (e: El) => (e.localName ?? e.nodeName).replace(/^.*:/, "");
const conDau = (e: El, ten: string) => con(e, ten)[0];
const chuCon = (e: El, ten: string) => conDau(e, ten)?.textContent?.trim() ?? "";
function hauDue(e: El, ten: string): El[] {
  const kq: El[] = [];
  const duyet = (x: El) => {
    for (let n = x.firstChild; n; n = n.nextSibling) {
      if (n.nodeType !== 1) continue;
      if (tenNut(n as El) === ten) kq.push(n as El);
      duyet(n as El);
    }
  };
  duyet(e);
  return kq;
}

/** `hong.n` đếm các bộ tọa độ thiếu số/không phải số/ngoài phạm vi kinh vĩ độ — đỉnh bị bỏ làm sai hình nên phải báo. */
export function docChuoiToaDo(s: string, hong = { n: 0 }): ToaDo[] {
  const kq: ToaDo[] = [];
  for (const bo of s.trim().split(/\s+/)) {
    if (!bo) continue;
    const [a, b] = bo.split(",");
    const lon = a ? Number(a) : NaN, lat = b ? Number(b) : NaN; // Number("") = 0: ô trống không phải tọa độ 0
    if (Math.abs(lon) <= 180 && Math.abs(lat) <= 90) kq.push([lon, lat]);
    else hong.n++;
  }
  return kq;
}

const kinVanh = (v: ToaDo[]) => {
  if (v.length > 1) {
    const a = v[0]!, b = v[v.length - 1]!;
    if (a[0] === b[0] && a[1] === b[1]) v.pop();
  }
  return v;
};

export interface KetQuaKml {
  ten: string;
  doiTuong: DoiTuong[];
  canhBao: string[];
}

function docXml(xml: string, loi: string[]): Document {
  return new DOMParser({
    onError: (muc: string, msg: string) => {
      if (muc !== "warning") loi.push(msg);
    },
    // @xmldom/xmldom 0.8 dùng errorHandler (0.9 dùng onError)
    errorHandler: { warning: () => undefined, error: (m: string) => void loi.push(m), fatalError: (m: string) => { throw new Error(m); } },
  } as never).parseFromString(xml, "text/xml") as unknown as Document;
}

export function docKml(xml: string): KetQuaKml {
  const loiXml: string[] = [];
  let doc: Document;
  try {
    doc = docXml(xml, loiXml);
  } catch (e) {
    throw new Error(`Tệp KML bị hỏng hoặc bị cắt cụt, không đọc được (${(e as Error).message.slice(0, 120)}) — sao chép/tải lại tệp gốc.`);
  }
  const goc = doc.documentElement as El | null;
  if (!goc || tenNut(goc) !== "kml") throw new Error(`Không phải tệp KML hợp lệ${loiXml.length ? `: ${loiXml[0]}` : ""}`);
  const canhBao: string[] = [];
  if (loiXml.length || !/<\/(\w+:)?kml>\s*$/.test(xml.slice(-200))) canhBao.push(`TỆP KML CÓ LỖI CẤU TRÚC (có thể bị cắt cụt): có thể THIẾU đối tượng — đối chiếu với tệp gốc trước khi dùng.${loiXml[0] ? ` Chi tiết: ${loiXml[0].replace(/\s+/g, " ").slice(0, 160)}` : ""}`);
  const doiTuong: DoiTuong[] = [];
  const docEl = hauDue(goc, "Document")[0];
  const ten = docEl ? chuCon(docEl, "name") : "";
  let boQua = 0;
  const hong = { n: 0 };
  for (const pm of hauDue(goc, "Placemark")) {
    const tt: Record<string, string | number> = {};
    const name = chuCon(pm, "name");
    if (name) tt.ten = name;
    const mota = chuCon(pm, "description");
    if (mota) tt.moTa = mota;
    // thư mục chứa
    const thuMuc: string[] = [];
    for (let p = pm.parentNode as El | null; p && p.nodeType === 1; p = p.parentNode as El | null) if (tenNut(p) === "Folder") thuMuc.unshift(chuCon(p, "name"));
    if (thuMuc.length) tt.thuMuc = thuMuc.join(" / ");
    for (const ed of con(pm, "ExtendedData")) {
      for (const d of hauDue(ed, "Data")) tt[d.getAttribute("name") ?? "?"] = chuCon(d, "value");
      for (const d of hauDue(ed, "SimpleData")) tt[d.getAttribute("name") ?? "?"] = d.textContent?.trim() ?? "";
    }
    const them = (dt: Omit<DoiTuong, "id" | "thuocTinh" | "nhan">) => doiTuong.push({ id: taoId(), ...dt, nhan: name || undefined, thuocTinh: { ...tt } });
    const hinh = (e: El) => {
      switch (tenNut(e)) {
        case "Point": {
          const td = docChuoiToaDo(chuCon(e, "coordinates"), hong);
          if (td.length) them({ loai: "diem", toaDo: [td[0]!] });
          else boQua++;
          break;
        }
        case "LineString": {
          const td = docChuoiToaDo(chuCon(e, "coordinates"), hong);
          if (td.length >= 2) them({ loai: "duong", toaDo: td });
          else boQua++;
          break;
        }
        case "LinearRing": {
          const td = kinVanh(docChuoiToaDo(chuCon(e, "coordinates"), hong));
          if (td.length >= 3) them({ loai: "vung", toaDo: td });
          else boQua++;
          break;
        }
        case "Polygon": {
          const ngoai = conDau(e, "outerBoundaryIs");
          const vanh = ngoai ? hauDue(ngoai, "coordinates")[0] : undefined;
          const td = kinVanh(docChuoiToaDo(vanh?.textContent ?? "", hong));
          if (td.length < 3) {
            boQua++;
            break;
          }
          const lo = con(e, "innerBoundaryIs")
            .map((ib) => kinVanh(docChuoiToaDo(hauDue(ib, "coordinates")[0]?.textContent ?? "", hong)))
            .filter((v) => v.length >= 3);
          them({ loai: "vung", toaDo: td, ...(lo.length ? { lo } : {}) });
          break;
        }
        case "MultiGeometry":
          {
            const tu = doiTuong.length;
            for (let n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 1) hinh(n as El);
            // các Polygon trong một MultiGeometry là một thửa nhiều mảnh → một đối tượng
            const moi = doiTuong.splice(tu), vung = moi.filter((d) => d.loai === "vung");
            if (vung.length > 1) doiTuong.push(...moi.filter((d) => d.loai !== "vung"), { ...vung[0]!, ...hinhTuPhan(vung.flatMap((d) => cacPhanVung(d).map((p) => ({ ngoai: p.toaDo, lo: p.lo ?? [] })))) });
            else doiTuong.push(...moi);
          }
          break;
        default:
          break;
      }
    };
    for (let n = pm.firstChild; n; n = n.nextSibling) if (n.nodeType === 1) hinh(n as El);
  }
  if (hong.n) canhBao.push(`${hong.n} đỉnh có tọa độ hỏng (thiếu số, không phải số hoặc ngoài phạm vi kinh/vĩ độ) đã bị bỏ: HÌNH CỦA ĐỐI TƯỢNG CÓ THỂ SAI — đối chiếu tệp gốc.`);
  if (boQua) canhBao.push(`Bỏ qua ${boQua} hình không đủ điểm`);
  if (!doiTuong.length && hauDue(goc, "NetworkLink").length) throw new Error("Tệp chỉ chứa liên kết mạng, không có hình vẽ. Trong Google My Maps chọn Xuất sang KML/KMZ, bỏ ô giữ dữ liệu cập nhật bằng liên kết mạng rồi tải lại");
  const soAnh = hauDue(goc, "GroundOverlay").length;
  if (soAnh) canhBao.push(`Tệp có ${soAnh} ảnh phủ (GroundOverlay) — chưa nhập ảnh phủ KML`);
  return { ten, doiTuong, canhBao };
}

/** KMZ = ZIP chứa doc.kml (hoặc tệp .kml đầu tiên ở gốc). */
export function docKmz(u8: Uint8Array): KetQuaKml {
  const tep = unzipSync(u8);
  const ten = Object.keys(tep).find((t) => /^doc\.kml$/i.test(t)) ?? Object.keys(tep).find((t) => /\.kml$/i.test(t));
  if (!ten) throw new Error("Tệp KMZ không chứa tệp .kml");
  return docKml(strFromU8(tep[ten]!));
}
