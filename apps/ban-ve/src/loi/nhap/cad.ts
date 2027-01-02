/**
 * Nhập bản vẽ DGN (V7, V8/V8i) và DXF bằng bộ đọc của packages/gis (docDgn tự nhận dạng V7/V8/DXF).
 * Phần tử → đối tượng: VUNG/VUNG_PHUC/ELIP → vùng; DUONG/DUONG_GAP/CHUOI_PHUC/CUNG → đường; CHU → chữ (điểm có nhãn).
 * Thành phần của phần tử phức đã được bộ đọc gộp vào phần tử đầu → bỏ qua thành phần để không đếm hai lần.
 * Tọa độ lấy nguyên giá trị đơn vị chính (master unit) của bản vẽ; hệ tọa độ do người dùng khai báo sau khi nhập.
 */
import { docDgn, docDxf, giaiMaTcvn3, laDxf, type KetQuaDocDgn, type PhanTu } from "@gpmb/gis";
import { cacPhanVung, hinhTuPhan, khungBao, taoId, type DoiTuong, type ToaDo } from "../kieu";

import { vungTuRegion } from "./mapinfo";

export interface KetQuaNhapCad {
  doiTuong: DoiTuong[];
  canhBao: string[];
  /** Thông tin bản vẽ (đơn vị, gốc tọa độ, số phần tử theo lớp). */
  thongTin: { donVi: string; soPhanTu: number; theoLop: Map<string, number> };
}

export function chuCuaPhanTu(pt: PhanTu): string {
  if (pt.loai !== "CHU") return "";
  return pt.chuUnicode ?? giaiMaTcvn3(pt.byteChu).chu;
}

const kinVanh = (td: ToaDo[]): ToaDo[] => {
  const v = td.slice();
  if (v.length > 1) {
    const a = v[0]!, b = v[v.length - 1]!;
    if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) v.pop();
  }
  return v;
};

/** Lớp riêng cho phần tử trình bày của DXF/DWG, để không lẫn với đường ranh. */
const TEN_NGUON_DXF = { HATCH: "nền tô", DIMENSION: "kích thước", SOLID: "tô đặc", "3DFACE": "mặt 3D", LEADER: "đường dẫn" } as const;

export function phanTuSangDoiTuong(ban: KetQuaDocDgn, tenTep: string): KetQuaNhapCad {
  const doiTuong: DoiTuong[] = [];
  const canhBao = [...ban.canhBao];
  const theoLop = new Map<string, number>();
  let boQua = 0;
  for (const pt of ban.phanTu) {
    if (pt.laThanhPhan || pt.oDungChung !== undefined) continue;
    const tenLop = (ban.tenLop?.[pt.lop] ?? String(pt.lop)) + (pt.tuDxf ? ` (${TEN_NGUON_DXF[pt.tuDxf]})` : "");
    const tt: Record<string, string | number> = { tep: tenTep, lop: tenLop, mau: pt.mau, kieuPhanTu: pt.kieu, stt: pt.stt };
    let dt: DoiTuong | null = null;
    switch (pt.loai) {
      case "VUNG":
      case "VUNG_PHUC":
      case "ELIP": {
        if (pt.loai === "VUNG" && pt.vanhThem?.length) {
          const phan = vungTuRegion([pt.diem, ...pt.vanhThem].map((r) => r.map((d) => [d.x, d.y] as ToaDo)));
          if (phan.length) dt = { id: taoId(), loai: "vung", ...hinhTuPhan(phan), thuocTinh: tt };
          break;
        }
        const v = kinVanh(pt.diem.map((d) => [d.x, d.y] as ToaDo));
        if (v.length >= 3) dt = { id: taoId(), loai: "vung", toaDo: v, thuocTinh: tt };
        break;
      }
      case "DUONG":
      case "DUONG_GAP":
      case "CHUOI_PHUC":
      case "CUNG":
        // Quy ước DGN: điểm = đường độ dài 0 (mọi đỉnh trùng nhau) → nhập là điểm.
        if (pt.diem.length >= 2 && pt.diem.every((d) => d.x === pt.diem[0]!.x && d.y === pt.diem[0]!.y)) dt = { id: taoId(), loai: "diem", toaDo: [[pt.diem[0]!.x, pt.diem[0]!.y]], thuocTinh: tt };
        else if (pt.diem.length >= 2) dt = { id: taoId(), loai: "duong", toaDo: pt.diem.map((d) => [d.x, d.y] as ToaDo), thuocTinh: tt };
        break;
      case "CHU": {
        const chu = chuCuaPhanTu(pt);
        if (chu.trim()) dt = { id: taoId(), loai: "chu", toaDo: [[pt.goc.x, pt.goc.y]], nhan: chu, thuocTinh: { ...tt, chu, chieuCao: pt.chieuCao, gocXoay: pt.gocXoay } };
        break;
      }
      default:
        boQua++;
    }
    if (dt) {
      doiTuong.push(dt);
      theoLop.set(tenLop, (theoLop.get(tenLop) ?? 0) + 1);
    }
  }
  const soGan = ganNhanTuChu(doiTuong);
  if (soGan) canhBao.push(`Gán nhãn cho ${soGan} vùng từ chữ duy nhất nằm trong vùng cùng Level/Layer (vd. số thửa) — vùng chứa 0 hoặc nhiều chữ không gán.`);
  if (boQua) canhBao.push(`Bỏ qua ${boQua} phần tử không phải hình học/chữ (ô, kích thước, dữ liệu phụ…)`);
  const donVi = ban.tcb.donViChinh ? `${ban.tcb.donViChinh}` : "đơn vị chính của bản vẽ";
  return { doiTuong, canhBao, thongTin: { donVi, soPhanTu: doiTuong.length, theoLop } };
}

export function nhapCad(u8: Uint8Array, tenTep: string, vungNgoai?: Float64Array[][]): KetQuaNhapCad {
  const ban = vungNgoai ? docDxf(u8, vungNgoai) : docDgn(u8);
  // DXF chữ luôn kết thúc bằng "EOF": thiếu → tệp bị cắt cụt (chép/tải dở). Phần tử cuối có thể mang tọa độ đứt → bỏ và báo rõ.
  if (laDxf(u8) && u8[0] !== 0x41 && u8.includes(0)) ban.canhBao.unshift("TỆP DXF CÓ ĐOẠN BỊ HỎNG (có byte rỗng giữa phần chữ): bản đồ mở ra có thể THIẾU đối tượng, chưa dùng để tính diện tích. Chép hoặc tải lại tệp gốc rồi mở lại.");
  if (laDxf(u8) && !/\bEOF\s*$/.test(new TextDecoder("latin1").decode(u8.subarray(Math.max(0, u8.length - 64))))) {
    ban.phanTu.splice(-1, 1);
    ban.canhBao.unshift(`TỆP DXF BỊ CẮT CỤT (không có dấu kết thúc EOF): chỉ đọc được ${ban.phanTu.length} phần tử đầu, phần còn lại đã mất — sao chép/tải lại tệp gốc trước khi dùng số liệu.`);
  }
  return phanTuSangDoiTuong(ban, tenTep);
}

/** Tách đối tượng theo lớp (Level DGN / Layer DXF) — để mỗi lớp bản vẽ thành một lớp dữ liệu riêng khi người dùng chọn. */
export function tachTheoLop(ds: DoiTuong[]): Map<string, DoiTuong[]> {
  const m = new Map<string, DoiTuong[]>();
  for (const d of ds) {
    const k = String(d.thuocTinh.lop ?? "");
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(d);
  }
  return m;
}

function trongVanh([x, y]: ToaDo, v: ToaDo[]): boolean {
  let tr = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const [xi, yi] = v[i]!;
    const [xj, yj] = v[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) tr = !tr;
  }
  return tr;
}

/** Vùng chưa có nhãn + đúng MỘT chữ (cùng lớp) có điểm đặt nằm trong vùng → nhãn vùng = chữ đó. Lưới ô để chạy nhanh. */
export function ganNhanTuChu(ds: DoiTuong[]): number {
  const chu = ds.filter((d) => d.loai === "chu" && d.nhan?.trim());
  if (!chu.length) return 0;
  const vung = ds.filter((d) => d.loai === "vung" && !d.nhan);
  const kb = khungBao(chu.map((c) => c.toaDo[0]!))!;
  const oLuoi = Math.max((kb[2] - kb[0]) / 256, (kb[3] - kb[1]) / 256, 1e-6);
  const luoi = new Map<string, DoiTuong[]>();
  for (const c of chu) {
    const k = `${Math.floor(c.toaDo[0]![0] / oLuoi)},${Math.floor(c.toaDo[0]![1] / oLuoi)}`;
    const o = luoi.get(k);
    if (o) o.push(c);
    else luoi.set(k, [c]);
  }
  let n = 0;
  for (const v of vung) {
    const phan = cacPhanVung(v), b = khungBao(v.phanThem ? phan.flatMap((p) => p.toaDo) : v.toaDo)!;
    const thay: DoiTuong[] = [];
    // Chỉ duyệt phần khung vùng có chữ: một vùng rất lớn hoặc tọa độ hỏng từng làm vòng lặp này chạy hàng tỷ ô (treo).
    const [a0, b0, a1, b1] = [Math.max(b[0], kb[0]), Math.max(b[1], kb[1]), Math.min(b[2], kb[2]), Math.min(b[3], kb[3])];
    for (let i = Math.floor(a0 / oLuoi); i <= Math.floor(a1 / oLuoi); i++)
      for (let j = Math.floor(b0 / oLuoi); j <= Math.floor(b1 / oLuoi); j++)
        for (const c of luoi.get(`${i},${j}`) ?? []) if (c.thuocTinh.lop === v.thuocTinh.lop && phan.some((p) => trongVanh(c.toaDo[0]!, p.toaDo) && !(p.lo ?? []).some((l) => trongVanh(c.toaDo[0]!, l)))) thay.push(c);
    if (thay.length === 1) {
      v.nhan = thay[0]!.nhan!.trim();
      v.thuocTinh.nhan_tu_chu = v.nhan;
      n++;
    }
  }
  return n;
}
