/**
 * Ghi bản vẽ AutoCAD DXF dạng chữ, phiên bản R12 (AC1009) — phiên bản DXF được mọi phần mềm CAD/GIS đọc được
 * (AutoCAD, MicroStation, QGIS, GDAL, BricsCAD, LibreCAD…), không cần mã định danh (handle).
 *
 * - Mỗi lớp dữ liệu → một LAYER (tên đổi về ký tự an toàn A–Z, 0–9, _ -; tên gốc ghi ở nhãn tiêu đề lớp không cần thiết).
 * - Điểm → POINT (+ CIRCLE ký hiệu nếu coKyHieu > 0) + TEXT nhãn; đường → POLYLINE 2D mở; vùng → POLYLINE 2D đóng (cờ 70 = 1),
 *   lỗ thủng → POLYLINE đóng riêng cùng lớp; chữ → TEXT.
 * - Chữ tiếng Việt: mã hóa \U+XXXX (cách AutoCAD đọc ký tự Unicode trong DXF), giữ nguyên chữ ASCII.
 * - Tọa độ ghi đúng giá trị nhận được (x = Đông, y = Bắc), làm tròn đến `soThapPhan` chữ số.
 */
import { bangMauAci } from "@gpmb/gis";
import { mauDoiTuong, nhanDiem, rgb, TUY_CHON_BAN_VE, type LopXuat, type TuyChonBanVe } from "./chung";
import { choNhan } from "./cho-nhan";
import { khungBao, moiToaDo, vanhCua, type ToaDo } from "../kieu";

const ACI = bangMauAci();

const daTra = new Map<string, number>();
/** Màu ACI (1–255) gần nhất với màu hex. */
export function mauAci(hex: string): number {
  const co = daTra.get(hex);
  if (co) return co;
  const [r, g, b] = rgb(hex);
  let tot = 7, kc = Infinity;
  for (let i = 1; i < 256; i++) {
    const [r2, g2, b2] = rgb(ACI[i] ?? "#000000");
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (d < kc) {
      kc = d;
      tot = i;
    }
  }
  // gần đen: màu 7, AutoCAD tự đổi trắng hoặc đen theo nền
  if (Math.max(r, g, b) < 24) tot = 7;
  daTra.set(hex, tot);
  return tot;
}

/** Tên lớp DXF an toàn: bỏ dấu, thay ký tự lạ bằng "_", tối đa 31 ký tự (giới hạn R12). */
export function tenLopDxf(ten: string, daDung: Set<string>): string {
  let s = ten
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9_\-$]/g, "_")
    .toUpperCase()
    .slice(0, 31) || "LOP";
  const goc = s;
  for (let i = 2; daDung.has(s); i++) s = `${goc.slice(0, 27)}_${i}`;
  daDung.add(s);
  return s;
}

/** Mã hóa chuỗi cho DXF: ASCII giữ nguyên, ký tự khác → \U+XXXX; bỏ ký tự điều khiển. */
export function chuDxf(s: string): string {
  let kq = "";
  for (const ch of s.normalize("NFC")) {
    const c = ch.codePointAt(0)!;
    if (c < 32) continue;
    kq += c < 128 ? ch : c <= 0xffff ? `\\U+${c.toString(16).toUpperCase().padStart(4, "0")}` : "?";
  }
  return kq;
}

export function ghiDxf(dsLop: LopXuat[], tuyChon: Partial<TuyChonBanVe> = {}): string {
  const tc = { ...TUY_CHON_BAN_VE, ...tuyChon };
  const so = (v: number) => {
    const t = v.toFixed(tc.soThapPhan);
    return t.includes(".") ? t.replace(/0+$/, "").replace(/\.$/, "") : t;
  };
  const out: string[] = [];
  const g = (ma: number, v: string | number) => {
    out.push(String(ma).padStart(3, " "), typeof v === "number" ? so(v) : v);
  };
  const daDung = new Set<string>();
  const lop = dsLop.map((l) => ({ ...l, tenDxf: tenLopDxf(l.ten, daDung), aci: mauAci(l.mau) }));
  const tatCa: ToaDo[] = [];
  for (const l of dsLop) for (const d of l.doiTuong) for (const t of moiToaDo(d)) tatCa.push(t);
  const kb = khungBao(tatCa) ?? [0, 0, 0, 0];

  // HEADER
  g(999, "Xuat tu phan mem GIS Son La");
  g(0, "SECTION");
  g(2, "HEADER");
  g(9, "$ACADVER");
  g(1, "AC1009");
  g(9, "$DWGCODEPAGE");
  g(3, "ANSI_1252");
  g(9, "$INSBASE");
  g(10, 0); g(20, 0); g(30, 0);
  g(9, "$EXTMIN");
  g(10, kb[0]); g(20, kb[1]); g(30, 0);
  g(9, "$EXTMAX");
  g(10, kb[2]); g(20, kb[3]); g(30, 0);
  g(9, "$PDMODE");
  g(70, "34");
  g(9, "$PDSIZE");
  g(40, tc.coKyHieu > 0 ? tc.coKyHieu * 2 : 0);
  g(0, "ENDSEC");

  // TABLES
  g(0, "SECTION");
  g(2, "TABLES");
  // Khung nhìn *Active bao trọn dữ liệu: thiếu bảng này AutoCAD có thể mở ở gốc (0,0) và trông như trống
  {
    const le = tc.coKyHieu + tc.chieuCaoChu * 2;
    const rong = Math.max(kb[2] - kb[0] + 2 * le, 1), cao = Math.max(kb[3] - kb[1] + 2 * le, 1);
    g(0, "TABLE"); g(2, "VPORT"); g(70, "1");
    g(0, "VPORT"); g(2, "*ACTIVE"); g(70, "0");
    g(10, 0); g(20, 0); g(11, 1); g(21, 1);
    g(12, (kb[0] + kb[2]) / 2); g(22, (kb[1] + kb[3]) / 2);
    g(13, 0); g(23, 0); g(14, 1); g(24, 1); g(15, 0); g(25, 0);
    g(16, 0); g(26, 0); g(36, 1); g(17, 0); g(27, 0); g(37, 0);
    g(40, Math.max(cao, rong / 1.6) * 1.1); g(41, 1.6); g(42, 50); g(43, 0); g(44, 0); g(50, 0); g(51, 0);
    g(71, "0"); g(72, "100"); g(73, "1"); g(74, "3"); g(75, "0"); g(76, "0"); g(77, "0"); g(78, "0");
    g(0, "ENDTAB");
  }
  g(0, "TABLE"); g(2, "LTYPE"); g(70, "3");
  const ltype = (ten: string, moTa: string, mau: number[]) => {
    g(0, "LTYPE"); g(2, ten); g(70, "0"); g(3, moTa); g(72, "65"); g(73, String(mau.length));
    g(40, mau.reduce((a, b) => a + Math.abs(b), 0));
    for (const m of mau) g(49, m);
  };
  ltype("CONTINUOUS", "Solid line", []);
  ltype("DASHED", "__ __ __", [2, -1]);
  ltype("DOT", ". . . .", [0, -0.5]);
  g(0, "ENDTAB");
  g(0, "TABLE"); g(2, "LAYER"); g(70, String(lop.length + 1));
  g(0, "LAYER"); g(2, "0"); g(70, "0"); g(62, "7"); g(6, "CONTINUOUS");
  for (const l of lop) {
    g(0, "LAYER"); g(2, l.tenDxf); g(70, "0"); g(62, String(l.aci));
    g(6, l.kieuNet === "dut" ? "DASHED" : l.kieuNet === "cham" ? "DOT" : "CONTINUOUS");
  }
  g(0, "ENDTAB");
  g(0, "TABLE"); g(2, "STYLE"); g(70, "1");
  g(0, "STYLE"); g(2, "STANDARD"); g(70, "0"); g(40, 0); g(41, 1); g(50, 0); g(71, "0"); g(42, tc.chieuCaoChu); g(3, `${tc.phong.toLowerCase()}.ttf`); g(4, "");
  g(0, "ENDTAB");
  g(0, "ENDSEC");

  g(0, "SECTION"); g(2, "BLOCKS"); g(0, "ENDSEC");

  // ENTITIES
  g(0, "SECTION");
  g(2, "ENTITIES");
  /** Màu riêng của đối tượng đang ghi; null = theo lớp. */
  let mau: string | null = null;
  const lopMau = (ten: string) => {
    g(8, ten);
    if (mau) g(62, mau);
  };
  const polyline = (tenLop: string, td: ToaDo[], kin: boolean) => {
    g(0, "POLYLINE"); lopMau(tenLop); g(66, "1"); g(10, 0); g(20, 0); g(30, 0); g(70, kin ? "1" : "0");
    for (const [x, y] of td) {
      g(0, "VERTEX"); g(8, tenLop); g(10, x); g(20, y); g(30, 0);
    }
    g(0, "SEQEND"); g(8, tenLop);
  };
  const text = (tenLop: string, x: number, y: number, chu: string, cao: number, xoay = 0) => {
    if (!chu) return;
    g(0, "TEXT"); lopMau(tenLop); g(10, x); g(20, y); g(30, 0); g(40, cao); g(1, chuDxf(chu));
    if (xoay) g(50, xoay);
  };
  for (const l of lop) {
    for (const d of l.doiTuong) {
      const c = mauAci(mauDoiTuong(l, d));
      mau = c === l.aci ? null : String(c);
      switch (d.loai) {
        case "diem": {
          const [x, y] = d.toaDo[0]!;
          g(0, "POINT"); lopMau(l.tenDxf); g(10, x); g(20, y); g(30, 0);
          if (tc.coKyHieu > 0) {
            g(0, "CIRCLE"); lopMau(l.tenDxf); g(10, x); g(20, y); g(30, 0); g(40, tc.coKyHieu);
          }
          const dx = tc.coKyHieu + tc.chieuCaoChu * 0.3;
          if (tc.hienNhan) text(l.tenDxf, x + dx, y + dx, nhanDiem(d), tc.chieuCaoChu);
          if (tc.nhanToaDo) text(l.tenDxf, x + dx, y - dx - tc.chieuCaoChu * 0.8, `X=${so(y)} Y=${so(x)}`, tc.chieuCaoChu * 0.7);
          break;
        }
        case "chu": {
          const [x, y] = d.toaDo[0]!;
          const cao = Number(d.thuocTinh.chieuCao) > 0 ? Number(d.thuocTinh.chieuCao) : tc.chieuCaoChu;
          text(l.tenDxf, x, y, d.nhan ?? "", cao, Number(d.thuocTinh.gocXoay) || 0);
          break;
        }
        case "duong":
          polyline(l.tenDxf, d.toaDo, false);
          if (tc.hienNhan && d.nhan) text(l.tenDxf, ...choNhan(d), d.nhan, tc.chieuCaoChu);
          break;
        case "vung":
          for (const v of vanhCua(d)) polyline(l.tenDxf, v, true);
          if (tc.hienNhan && d.nhan) text(l.tenDxf, ...choNhan(d), d.nhan, tc.chieuCaoChu);
          break;
      }
    }
  }
  g(0, "ENDSEC");
  g(0, "EOF");
  return out.join("\r\n") + "\r\n";
}
