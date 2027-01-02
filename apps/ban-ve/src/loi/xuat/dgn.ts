/**
 * Ghi bản vẽ MicroStation DGN phiên bản 7 (ISFF — Intergraph Standard File Format), 2D — định dạng gốc mà MicroStation
 * J/SE/V8/V8i/CONNECT đều mở và sửa tiếp được (V8 mở tệp V7 trực tiếp hoặc File → Save As V8).
 *
 * KHÔNG phải DXF đổi đuôi: tệp ghi đúng cấu trúc bản ghi ISFF theo cách của thư viện GDAL (dgnwrite.cpp, MIT):
 * - Chép 3 phần tử đầu của tệp mẫu seed_2d.dgn (TCB, Digitizer Setup, Level Symbology) như GDAL `DGNCreate`.
 * - Đặt đơn vị: đơn vị chính "m", đơn vị phụ "mm", 1000 mm/m; độ phân giải 10 UOR/mm (0,1 mm) khi bản vẽ rộng ≤ 400 km,
 *   ngược lại 1 UOR/mm. Gốc tọa độ toàn cục (TCB byte 1240, số thực VAX D) đặt ở tâm dữ liệu (làm tròn mét) để tọa độ
 *   VN-2000 (Bắc ≈ 2 300 000 m) nằm trong giới hạn số nguyên 32 bit của UOR.
 * - Phần tử: điểm → đoạn thẳng độ dài 0 (kiểu 3, cách GDAL ghi điểm), đường → Line String (4), vùng → Shape (6);
 *   quá 101 đỉnh → Complex Chain (12) / Complex Shape (14) gồm các Line String nối tiếp; chữ → Text (17).
 * - Màu: ghi kèm bảng màu (kiểu 5, level 1) chứa đúng mã màu của từng loại, tối đa 247 màu khác nhau, nhiều hơn thì lấy màu gần nhất.
 * - Khung nhìn: cả 8 view trong TCB đặt vừa dữ liệu, mở ra thấy ngay bản vẽ (không phải Fit View).
 * - Chữ ngoài ASCII ghi dạng Unicode của DGN V7 (tiền tố 0xFF 0xFD + UTF-16LE). Phông số 0 của MicroStation không có
 *   glyph tiếng Việt: chọn `khongDau` để ghi nhãn không dấu, hoặc đổi phông trong MicroStation sau khi mở.
 * Kiểm chứng: đọc lại bằng bộ đọc packages/gis (test/xuat-cad.test.ts) và bằng GDAL/OGR (driver DGN) — docs/03-kiem-thu.md.
 */
import { SEED_2D_BASE64 } from "./seed-dgn";
import { mauDoiTuong, nhanDiem, rgb, TUY_CHON_BAN_VE, type LopXuat, type TuyChonBanVe } from "./chung";
import { choNhan } from "./cho-nhan";
import { khungBao, moiToaDo, vanhCua, type ToaDo } from "../kieu";

export class LoiGhiDgn extends Error {}

const giaiBase64 = (s: string): Uint8Array => {
  if (typeof atob === "function") return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return new Uint8Array(Buffer.from(s, "base64"));
};

/** IEEE 754 double → VAX D-float 8 byte theo thứ tự từ 16 bit của DGN (nghịch đảo vaxDouble của bộ đọc). */
export function vaxTuIeee(v: number): Uint8Array {
  const kq = new Uint8Array(8);
  if (v === 0) return kq;
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, v);
  const bits = dv.getBigUint64(0);
  const dau = bits >> 63n;
  const mu = Number((bits >> 52n) & 0x7ffn);
  const dinhTri = bits & 0xfffffffffffffn;
  const muVax = mu - 1022 + 128;
  if (muVax <= 0 || muVax > 255) throw new LoiGhiDgn(`Giá trị ${v} vượt giới hạn số thực VAX`);
  const vax = (dau << 63n) | (BigInt(muVax) << 55n) | (dinhTri << 3n);
  const b = new Uint8Array(8);
  for (let i = 0; i < 8; i++) b[i] = Number((vax >> BigInt(56 - i * 8)) & 0xffn);
  // VAX lưu theo từ 16 bit little-endian: [b1 b0 b3 b2 b5 b4 b7 b6]
  for (let i = 0; i < 8; i += 2) {
    kq[i] = b[i + 1]!;
    kq[i + 1] = b[i]!;
  }
  return kq;
}

/** Ghi int32 "middle-endian" DGN: từ cao trước, mỗi từ little-endian. */
function ghiInt32(u8: Uint8Array, o: number, v: number) {
  const n = v | 0;
  const hi = (n >>> 16) & 0xffff, lo = n & 0xffff;
  u8[o] = hi & 0xff;
  u8[o + 1] = hi >> 8;
  u8[o + 2] = lo & 0xff;
  u8[o + 3] = lo >> 8;
}

/** Bảng màu mặc định MicroStation (chỉ số 0–7) dùng để chọn màu gần nhất. */
const MAU_MS: [number, number, number][] = [
  [255, 255, 255], [0, 0, 255], [0, 255, 0], [255, 0, 0], [255, 255, 0], [255, 0, 255], [255, 127, 0], [0, 255, 255],
];
/** Chỉ số màu gần nhất trong `bang` (mặc định 8 màu đầu của MicroStation). Gần đen → 0: nền bản vẽ đen, màu 0 luôn đọc được. */
export function mauMicroStation(hex: string, bang = MAU_MS): number {
  const [r, g, b] = rgb(hex);
  if (Math.max(r, g, b) < 24) return 0;
  let tot = 3, kc = Infinity;
  bang.forEach(([r2, g2, b2], i) => {
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (d < kc) {
      kc = d;
      tot = i;
    }
  });
  return tot;
}

/** Bảng màu của tệp: 8 màu đầu như MicroStation, các ô sau là đúng mã màu dùng trong bản vẽ; chỗ thừa lặp lại 8 màu đầu. */
class BangMau {
  private bang = [...MAU_MS];
  private so = new Map<string, number>();
  chiSo(hex: string): number {
    let i = this.so.get(hex);
    if (i !== undefined) return i;
    i = mauMicroStation(hex, this.bang);
    const m = rgb(hex);
    // gần đen giữ màu 0, còn lại chưa có trong bảng thì thêm đúng mã màu
    if (Math.max(...m) >= 24 && this.bang.length < 255 && this.bang[i]!.some((v, k) => v !== m[k])) i = this.bang.push(m) - 1;
    this.so.set(hex, i);
    return i;
  }
  /** Phần tử kiểu 5 level 1: cờ màn hình, màu nền (đen), rồi màu 0 đến 254. */
  phanTu(): Uint8Array {
    const raw = new Uint8Array(806);
    raw.set([1, 5, 401 & 0xff, 401 >> 8]);
    raw[30] = 387 & 0xff;
    raw[31] = 387 >> 8;
    for (let i = 0; i < 255; i++) raw.set(this.bang[i] ?? MAU_MS[i % 8]!, 41 + i * 3);
    return raw;
  }
}

interface PhanTuTho {
  raw: Uint8Array;
  min: ToaDo;
  max: ToaDo;
}

export interface TuyChonDgn extends TuyChonBanVe {
  /** Ghi nhãn không dấu (ASCII) để hiển thị được bằng phông chuẩn của MicroStation. */
  khongDau: boolean;
}

const MAX_DINH = 101;

export function ghiDgn(dsLop: LopXuat[], tuyChon: Partial<TuyChonDgn> = {}): Uint8Array {
  const tc: TuyChonDgn = { ...TUY_CHON_BAN_VE, khongDau: false, ...tuyChon };
  const tatCa: ToaDo[] = [];
  for (const l of dsLop) for (const d of l.doiTuong) for (const t of moiToaDo(d)) tatCa.push(t);
  const kb = khungBao(tatCa) ?? [0, 0, 0, 0];
  const rong = Math.max(kb[2] - kb[0], kb[3] - kb[1]);
  const uorTrenSu = rong <= 400_000 ? 10 : 1;
  const suTrenMu = 1000;
  const uorTrenM = uorTrenSu * suTrenMu;
  const gioiHan = 2_147_000_000 / uorTrenM;
  if (rong / 2 > gioiHan) throw new LoiGhiDgn(`Bản vẽ rộng ${Math.round(rong / 1000)} km vượt giới hạn tọa độ DGN V7 — hệ tọa độ phải là hệ phẳng (mét)`);
  const cx = Math.round((kb[0] + kb[2]) / 2), cy = Math.round((kb[1] + kb[3]) / 2);
  const sangUor = (x: number, y: number): [number, number] => [Math.round((x - cx) * uorTrenM), Math.round((y - cy) * uorTrenM)];

  // --- TCB và 2 phần tử kế tiếp từ seed ---
  const seed = giaiBase64(SEED_2D_BASE64);
  const dau: Uint8Array[] = [];
  let o = 0;
  for (let i = 0; i < 3; i++) {
    const tu = seed[o + 2]! | (seed[o + 3]! << 8);
    dau.push(seed.slice(o, o + 4 + tu * 2));
    o += 4 + tu * 2;
  }
  const tcb = dau[0]!;
  ghiInt32(tcb, 1112, suTrenMu);
  ghiInt32(tcb, 1116, uorTrenSu);
  tcb.set([0x6d, 0x20, 0x6d, 0x6d], 1120); // "m " / "mm"
  tcb.set(vaxTuIeee(-cx * uorTrenM), 1240);
  tcb.set(vaxTuIeee(-cy * uorTrenM), 1248);
  tcb.set(vaxTuIeee(0), 1256);

  // Khung nhìn vừa dữ liệu, giữ tỷ lệ cửa sổ của tệp mẫu; số đo UOR không vượt giới hạn 32 bit
  {
    const le = tc.coKyHieu + tc.chieuCaoChu * 2, TI_LE = 2103866 / 1629608;
    let cao = Math.max(kb[3] - kb[1] + 2 * le, (kb[2] - kb[0] + 2 * le) / TI_LE, 1) * 1.05;
    cao = Math.min(cao, 4_294_000_000 / uorTrenM / TI_LE);
    const dx = Math.round(cao * TI_LE * uorTrenM), dy = Math.round(cao * uorTrenM);
    const [tx, ty] = sangUor((kb[0] + kb[2]) / 2, (kb[1] + kb[3]) / 2);
    for (let v = 0; v < 8; v++) {
      const p = 46 + v * 118;
      tcb.fill(0xff, p + 2, p + 10); // bật mọi level
      [Math.max(-2_147_000_000, Math.round(tx - dx / 2)), Math.max(-2_147_000_000, Math.round(ty - dy / 2)), 0, dx, dy, 0].forEach((n, i) => ghiInt32(tcb, p + 10 + i * 4, n));
      for (let i = 0; i < 9; i++) tcb.set(vaxTuIeee(i % 4 ? 0 : 1), p + 34 + i * 8);
      tcb.set(vaxTuIeee(1279 / dx), p + 106);
      ghiInt32(tcb, p + 114, 0);
    }
  }

  const bangMau = new BangMau();
  const phanTu: Uint8Array[] = [];

  const loi = (lop: number, kieu: number, rawBytes: number, mau: number, netDay: number, kieuNet: number, pt: { min: ToaDo; max: ToaDo }): Uint8Array => {
    const raw = new Uint8Array(rawBytes + (rawBytes % 2));
    raw[0] = lop & 0x3f;
    raw[1] = kieu;
    const soTu = raw.length / 2 - 2;
    raw[2] = soTu & 0xff;
    raw[3] = soTu >> 8;
    // khung bao (binary offset: đảo bit dấu)
    const [x0, y0] = sangUor(pt.min[0], pt.min[1]), [x1, y1] = sangUor(pt.max[0], pt.max[1]);
    ghiInt32(raw, 4, x0);
    ghiInt32(raw, 8, y0);
    ghiInt32(raw, 16, x1);
    ghiInt32(raw, 20, y1);
    for (const i of [5, 9, 13, 17, 21, 25]) raw[i]! ^= 0x80;
    // chỉ số thuộc tính → cuối phần tử (không có liên kết thuộc tính)
    const att = (raw.length - 32) / 2;
    raw[30] = att & 0xff;
    raw[31] = att >> 8;
    raw[34] = (kieuNet & 7) | ((netDay & 31) << 3);
    raw[35] = mau & 0xff;
    return raw;
  };

  const kbCua = (td: ToaDo[]) => {
    const k = khungBao(td)!;
    return { min: [k[0], k[1]] as ToaDo, max: [k[2], k[3]] as ToaDo };
  };

  const nhieuDiem = (lop: number, kieu: 3 | 4 | 6, td: ToaDo[], mau: number, nd: number, kn: number): PhanTuTho => {
    const k = kbCua(td);
    if (kieu === 3) {
      const raw = loi(lop, 3, 36 + 16, mau, nd, kn, k);
      td.slice(0, 2).forEach(([x, y], i) => {
        const [ux, uy] = sangUor(x, y);
        ghiInt32(raw, 36 + i * 8, ux);
        ghiInt32(raw, 40 + i * 8, uy);
      });
      return { raw, ...k };
    }
    const raw = loi(lop, kieu, 38 + td.length * 8, mau, nd, kn, k);
    raw[36] = td.length & 0xff;
    raw[37] = td.length >> 8;
    td.forEach(([x, y], i) => {
      const [ux, uy] = sangUor(x, y);
      ghiInt32(raw, 38 + i * 8, ux);
      ghiInt32(raw, 42 + i * 8, uy);
    });
    return { raw, ...k };
  };

  const ghiDuongHoacVung = (lop: number, td: ToaDo[], kin: boolean, mau: number, nd: number, kn: number) => {
    const ds = kin ? [...td, td[0]!] : td;
    if (ds.length <= MAX_DINH) {
      phanTu.push(nhieuDiem(lop, kin ? 6 : 4, ds, mau, nd, kn).raw);
      return;
    }
    // chuỗi/vùng phức: các Line String nối tiếp, mỗi đoạn ≤ 101 đỉnh, chung điểm nối
    const thanh: PhanTuTho[] = [];
    for (let i = 0; i < ds.length - 1; i += MAX_DINH - 1) thanh.push(nhieuDiem(lop, 4, ds.slice(i, Math.min(ds.length, i + MAX_DINH)), mau, nd, kn));
    for (const t of thanh) t.raw[0]! |= 0x80; // cờ thành phần phức
    const tong = 5 + thanh.reduce((a, t) => a + t.raw.length / 2, 0);
    const k = kbCua(ds);
    const hd = loi(lop, kin ? 14 : 12, 48, mau, nd, kn, k);
    hd[0]! |= 0x80;
    hd[36] = tong & 0xff;
    hd[37] = tong >> 8;
    hd[38] = thanh.length & 0xff;
    hd[39] = thanh.length >> 8;
    // 8 byte liên kết thuộc tính rỗng (phần tử phải dài ≥ 48 byte — như GDAL); chỉ số thuộc tính trỏ byte 40
    hd[30] = 4;
    hd[31] = 0;
    hd[33]! |= 0x08; // thuộc tính có liên kết (DGNPF_ATTRIBUTES = 0x0800)
    phanTu.push(hd, ...thanh.map((t) => t.raw));
  };

  const ghiChu = (lop: number, x: number, y: number, chuGoc: string, cao: number, xoay: number, mau: number) => {
    let chu = chuGoc.normalize("NFC");
    if (tc.khongDau) chu = chu.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
    let byte: Uint8Array;
    if ([...chu].every((c) => c.charCodeAt(0) < 128)) byte = new TextEncoder().encode(chu.slice(0, 255));
    else {
      const cu = chu.slice(0, 126);
      byte = new Uint8Array(2 + cu.length * 2);
      byte[0] = 0xff;
      byte[1] = 0xfd;
      for (let i = 0; i < cu.length; i++) {
        const c = cu.charCodeAt(i);
        byte[2 + i * 2] = c & 0xff;
        byte[3 + i * 2] = c >> 8;
      }
    }
    if (!byte.length) return;
    const soKyTu = [...chu].length;
    const min: ToaDo = [x - cao * soKyTu, y - cao], max: ToaDo = [x + cao * soKyTu, y + cao];
    const raw = loi(lop, 17, 60 + byte.length, mau, 0, 0, { min, max });
    raw[36] = 0; // phông 0
    raw[37] = 0; // canh trái dưới
    // GDAL: giá trị = chiều cao × 1000 / (scale × 6), scale = 1 / UOR mỗi đơn vị chính
    const mult = Math.round((cao * 1000 * uorTrenM) / 6);
    ghiInt32(raw, 38, mult);
    ghiInt32(raw, 42, mult);
    ghiInt32(raw, 46, Math.round(xoay * 360000));
    const [ux, uy] = sangUor(x, y);
    ghiInt32(raw, 50, ux);
    ghiInt32(raw, 54, uy);
    raw[58] = byte.length;
    raw[59] = 0;
    raw.set(byte, 60);
    phanTu.push(raw);
  };

  const so = (v: number) => v.toFixed(tc.soThapPhan);
  dsLop.forEach((l, i) => {
    const lop = Math.min(63, Math.max(1, l.level ?? i + 1));
    const nd = Math.max(0, Math.min(31, Math.round((l.netDay ?? 1) - 1)));
    const kn = l.kieuNet === "dut" ? 2 : l.kieuNet === "cham" ? 1 : 0;
    for (const d of l.doiTuong) {
      const mau = bangMau.chiSo(mauDoiTuong(l, d));
      switch (d.loai) {
        case "diem": {
          const [x, y] = d.toaDo[0]!;
          phanTu.push(nhieuDiem(lop, 3, [[x, y], [x, y]], mau, nd, 0).raw);
          const dx = tc.coKyHieu + tc.chieuCaoChu * 0.3;
          if (tc.hienNhan) {
            const n = nhanDiem(d);
            if (n) ghiChu(lop, x + dx, y + dx, n, tc.chieuCaoChu, 0, mau);
          }
          if (tc.nhanToaDo) ghiChu(lop, x + dx, y - dx - tc.chieuCaoChu, `X=${so(y)} Y=${so(x)}`, tc.chieuCaoChu * 0.7, 0, mau);
          break;
        }
        case "chu": {
          const [x, y] = d.toaDo[0]!;
          const cao = Number(d.thuocTinh.chieuCao) > 0 ? Number(d.thuocTinh.chieuCao) : tc.chieuCaoChu;
          ghiChu(lop, x, y, d.nhan ?? "", cao, Number(d.thuocTinh.gocXoay) || 0, mau);
          break;
        }
        case "duong":
          if (d.toaDo.length >= 2) {
            ghiDuongHoacVung(lop, d.toaDo, false, mau, nd, kn);
            if (tc.hienNhan && d.nhan) ghiChu(lop, ...choNhan(d), d.nhan, tc.chieuCaoChu, 0, mau);
          }
          break;
        case "vung":
          if (d.toaDo.length >= 3) {
            for (const v of vanhCua(d)) if (v.length >= 3) ghiDuongHoacVung(lop, v, true, mau, nd, kn);
            if (tc.hienNhan && d.nhan) ghiChu(lop, ...choNhan(d), d.nhan, tc.chieuCaoChu, 0, mau);
          }
          break;
      }
    }
  });

  dau.push(bangMau.phanTu());
  const tong = dau.reduce((a, p) => a + p.length, 0) + phanTu.reduce((a, p) => a + p.length, 0) + 2;
  const kq = new Uint8Array(tong);
  let p = 0;
  for (const x of [...dau, ...phanTu]) {
    kq.set(x, p);
    p += x.length;
  }
  kq[p] = 0xff;
  kq[p + 1] = 0xff;
  return kq;
}
