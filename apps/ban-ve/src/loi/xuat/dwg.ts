/**
 * Ghi DWG trực tiếp (không cần ODA File Converter) bằng @node-projects/acad-ts (MIT, chuyển từ ACadSharp).
 * Nội dung giống DXF (dxf.ts): mỗi lớp dữ liệu → một Layer (màu ACI, kiểu nét), điểm (POINT + vòng ký hiệu + nhãn),
 * đường/vùng (LWPOLYLINE; vùng đóng, lỗ là polyline đóng riêng), chữ (TEXT). Tọa độ ghi nguyên giá trị double, không làm tròn.
 * Mặc định và là định dạng duy nhất trên giao diện: AC1015 (AutoCAD 2000). Bản acad-ts ghi AC1018–AC1032 bị lỗi cấu trúc
 * (LibreDWG báo CRC sai, AppInfo hỏng, số class tối đa 499) → AutoCAD mở ra trống; chỉ giữ để kiểm thử, không đưa ra giao diện.
 */
import { ACadVersion, CadDocument, Circle, Color, Layer, LineType, LineTypeSegment, LwPolyline, LwPolylineVertex, Point, TextEntity, TextStyle, XY, XYZ, DwgWriter } from "@node-projects/acad-ts";
import { chuDxf, mauAci, tenLopDxf } from "./dxf";
import { mauDoiTuong, nhanDiem, TUY_CHON_BAN_VE, type LopXuat, type TuyChonBanVe } from "./chung";
import { choNhan } from "./cho-nhan";
import { moiToaDo, vanhCua, type ToaDo } from "../kieu";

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

export function ghiDwg(dsLop: LopXuat[], tuyChon: Partial<TuyChonBanVe> = {}, phienBan: PhienBanDwg = "2000"): Uint8Array {
  const tc = { ...TUY_CHON_BAN_VE, ...tuyChon };
  const doc = new CadDocument();
  doc.header!.version = MA_PHIEN_BAN[phienBan];
  // TILEMODE = 1: tệp mở ra ở trang Model, nơi chứa bản vẽ. acad-ts để mặc định 0 → AutoCAD, MicroStation mở vào Layout1 trống.
  doc.header!.showModelSpace = true;
  const unicode = doc.header!.version >= ACadVersion.AC1021;
  const kieu = new TextStyle("VIET");
  kieu.filename = `${tc.phong.toLowerCase()}.ttf`;
  doc.textStyles!.add(kieu);
  const net = { dut: kieuNet(doc, "DASHED", "__ __ __", [2, -1]), cham: kieuNet(doc, "DOT", ". . . .", [0, -0.5]) };
  const ms = doc.modelSpace!;
  const daDung = new Set<string>();
  /** Màu riêng của đối tượng đang ghi; null = theo lớp. */
  let mau: Color | null = null;
  const them = (e: { layer: Layer; color: Color }, lop: Layer) => {
    e.layer = lop;
    if (mau) e.color = mau;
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
    const aci = mauAci(l.mau);
    lop.color = new Color(aci);
    if (l.kieuNet === "dut" || l.kieuNet === "cham") lop.lineType = net[l.kieuNet];
    doc.layers!.add(lop);
    for (const d of l.doiTuong) {
      const c = mauAci(mauDoiTuong(l, d));
      mau = c === aci ? null : new Color(c);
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
          if (tc.hienNhan && d.nhan) chu(lop, ...choNhan(d), d.nhan, tc.chieuCaoChu);
          break;
        case "vung":
          for (const v of vanhCua(d)) poly(lop, v, true);
          if (tc.hienNhan && d.nhan) chu(lop, ...choNhan(d), d.nhan, tc.chieuCaoChu);
          break;
      }
    }
  }
  datKhungNhin(doc, dsLop, tc.coKyHieu + tc.chieuCaoChu * 2);
  return DwgWriter.writeToBuffer(doc);
}

/**
 * Ghi phạm vi bản vẽ ($EXTMIN/$EXTMAX) và khung nhìn *Active bao trọn dữ liệu.
 * Mặc định acad-ts để khung nhìn ở gốc (0,0) cao 10 đơn vị → AutoCAD mở ra trống dù đủ đối tượng
 * (tọa độ VN-2000 ở hàng trăm nghìn mét). Chỉ đổi vùng nhìn, không đổi tọa độ đối tượng.
 */
function datKhungNhin(doc: CadDocument, dsLop: LopXuat[], le: number) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of dsLop) for (const d of l.doiTuong) for (const [x, y] of moiToaDo(d)) {
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (!Number.isFinite(x0)) return;
  x0 -= le; y0 -= le; x1 += le; y1 += le;
  const h = doc.header!;
  h.modelSpaceExtMin = new XYZ(x0, y0, 0);
  h.modelSpaceExtMax = new XYZ(x1, y1, 0);
  const rong = Math.max(x1 - x0, 1), cao = Math.max(y1 - y0, 1);
  const tiLe = 1.6; // tỷ lệ khung màn hình thường gặp; AutoCAD tự co theo cửa sổ thật
  for (const vp of doc.vPorts!) {
    if (vp.name.toLowerCase() !== "*active") continue;
    vp.center = new XY((x0 + x1) / 2, (y0 + y1) / 2);
    vp.viewHeight = Math.max(cao, rong / tiLe) * 1.1;
    vp.aspectRatio = tiLe;
  }
}
