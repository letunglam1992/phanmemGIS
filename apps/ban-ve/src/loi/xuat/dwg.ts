/**
 * Ghi DWG trực tiếp (không cần ODA File Converter) bằng @node-projects/acad-ts (MIT, chuyển từ ACadSharp).
 * Nội dung giống DXF (dxf.ts): mỗi lớp dữ liệu → một Layer (màu ACI, kiểu nét), điểm (POINT + vòng ký hiệu + nhãn),
 * đường/vùng (LWPOLYLINE; vùng đóng, lỗ là polyline đóng riêng), chữ (TEXT). Tọa độ ghi nguyên giá trị double, không làm tròn.
 * Mặc định AC1032 (AutoCAD 2018): chuỗi lưu Unicode nên tiếng Việt giữ nguyên dấu.
 */
import { ACadVersion, CadDocument, Circle, Color, Layer, LineType, LineTypeSegment, LwPolyline, LwPolylineVertex, Point, TextEntity, TextStyle, XY, XYZ, DwgWriter } from "@node-projects/acad-ts";
import { chuDxf, mauAci, tenLopDxf } from "./dxf";
import { nhanDiem, TUY_CHON_BAN_VE, type LopXuat, type TuyChonBanVe } from "./chung";
import { khungBao, type ToaDo } from "../kieu";

export type PhienBanDwg = "2018" | "2013" | "2010" | "2007" | "2004" | "2000";
const MA_PHIEN_BAN: Record<PhienBanDwg, ACadVersion> = {
  "2018": ACadVersion.AC1032,
  "2013": ACadVersion.AC1027,
  "2010": ACadVersion.AC1024,
  "2007": ACadVersion.AC1021,
  "2004": ACadVersion.AC1018,
  "2000": ACadVersion.AC1015,
};

function kieuNet(doc: CadDocument, ten: string, moTa: string, mau: number[]): LineType {
  const lt = new LineType(ten);
  lt.description = moTa;
  for (const m of mau) {
    const s = new LineTypeSegment();
    s.length = m;
    lt.addSegment(s);
  }
  doc.lineTypes!.add(lt);
  return lt;
}

export function ghiDwg(dsLop: LopXuat[], tuyChon: Partial<TuyChonBanVe> = {}, phienBan: PhienBanDwg = "2018"): Uint8Array {
  const tc = { ...TUY_CHON_BAN_VE, ...tuyChon };
  const doc = new CadDocument();
  doc.header!.version = MA_PHIEN_BAN[phienBan];
  const unicode = doc.header!.version >= ACadVersion.AC1021;
  const kieu = new TextStyle("VIET");
  kieu.filename = `${tc.phong.toLowerCase()}.ttf`;
  doc.textStyles!.add(kieu);
  const net = { dut: kieuNet(doc, "DASHED", "__ __ __", [2, -1]), cham: kieuNet(doc, "DOT", ". . . .", [0, -0.5]) };
  const ms = doc.modelSpace!;
  const daDung = new Set<string>();
  const them = (e: { layer: Layer }, lop: Layer) => {
    e.layer = lop;
    ms.entities.add(e as never);
  };
  const chu = (lop: Layer, x: number, y: number, s: string, cao: number, xoay = 0) => {
    if (!s) return;
    // Từ R2007 chuỗi lưu Unicode; bản cũ hơn lưu theo trang mã → mã hóa \U+XXXX như DXF (AutoCAD hiển thị đúng dấu)
    const t = new TextEntity(unicode ? s.normalize("NFC") : chuDxf(s));
    t.insertPoint = new XYZ(x, y, 0);
    t.height = cao;
    t.style = kieu;
    if (xoay) t.rotation = (xoay * Math.PI) / 180;
    them(t, lop);
  };
  const poly = (lop: Layer, td: ToaDo[], kin: boolean) => {
    const p = new LwPolyline(td.map(([x, y]) => new LwPolylineVertex(new XY(x, y))));
    p.isClosed = kin;
    them(p, lop);
  };
  const so = (v: number) => {
    const t = v.toFixed(tc.soThapPhan);
    return t.includes(".") ? t.replace(/0+$/, "").replace(/\.$/, "") : t;
  };
  for (const l of dsLop) {
    const lop = new Layer(tenLopDxf(l.ten, daDung));
    lop.color = new Color(mauAci(l.mau));
    if (l.kieuNet === "dut" || l.kieuNet === "cham") lop.lineType = net[l.kieuNet];
    doc.layers!.add(lop);
    for (const d of l.doiTuong) {
      switch (d.loai) {
        case "diem": {
          const [x, y] = d.toaDo[0]!;
          them(new Point(new XYZ(x, y, 0)), lop);
          if (tc.coKyHieu > 0) them(new Circle(new XYZ(x, y, 0), tc.coKyHieu), lop);
          const dx = tc.coKyHieu + tc.chieuCaoChu * 0.3;
          if (tc.hienNhan) chu(lop, x + dx, y + dx, nhanDiem(d), tc.chieuCaoChu);
          if (tc.nhanToaDo) chu(lop, x + dx, y - dx - tc.chieuCaoChu * 0.8, `X=${so(y)} Y=${so(x)}`, tc.chieuCaoChu * 0.7);
          break;
        }
        case "chu": {
          const [x, y] = d.toaDo[0]!;
          const cao = Number(d.thuocTinh.chieuCao) > 0 ? Number(d.thuocTinh.chieuCao) : tc.chieuCaoChu;
          chu(lop, x, y, d.nhan ?? "", cao, Number(d.thuocTinh.gocXoay) || 0);
          break;
        }
        case "duong":
          poly(lop, d.toaDo, false);
          break;
        case "vung":
          poly(lop, d.toaDo, true);
          for (const v of d.lo ?? []) poly(lop, v, true);
          if (tc.hienNhan && d.nhan) {
            const kb = khungBao(d.toaDo)!;
            chu(lop, (kb[0] + kb[2]) / 2, (kb[1] + kb[3]) / 2, d.nhan, tc.chieuCaoChu);
          }
          break;
      }
    }
  }
  return DwgWriter.writeToBuffer(doc);
}
