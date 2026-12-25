/**
 * Nhập bảng tọa độ từ TXT / CSV / Excel (sau khi đã đọc ra mảng ô): nhận dạng dấu phân cách, dòng tiêu đề, gợi ý cột,
 * đọc số theo cả kiểu Việt (2.352.123,45) và kiểu quốc tế (2352123.45), phát hiện dòng lỗi.
 *
 * Gợi ý cột chỉ là gợi ý: giao diện hiển thị lý do và người dùng xác nhận cột X, Y, thứ tự trục trước khi tạo điểm.
 * Không bỏ đi số liệu nào: dòng lỗi được liệt kê kèm lý do để người dùng sửa trên bảng.
 */
import { docDoPhutGiay } from "../he-toa-do";
import { taoId, type DoiTuong, type ToaDo } from "../kieu";

export type O = string | number | null;

/** Bỏ dấu tiếng Việt, chữ thường — để so tiêu đề cột. */
export const khongDau = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().trim();

/** Đọc số: 2352123,456 | 2.352.123,456 | 2352123.456 | 2,352,123.456 | "2 352 123,456". Không đọc được → null. */
export function docSo(v: O): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v === null) return null;
  let s = v.trim().replace(/[\s\u00a0']/g, "");
  if (!s) return null;
  if (/^[+-]?\d+$/.test(s)) return Number(s);
  const coPhay = s.includes(","), coCham = s.includes(".");
  if (coPhay && coCham) {
    // dấu xuất hiện sau cùng là dấu thập phân
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (coPhay) {
    const n = (s.match(/,/g) ?? []).length;
    // nhiều dấu phẩy = phân cách hàng nghìn; một dấu phẩy = thập phân (kiểu Việt)
    s = n > 1 ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (coCham) {
    const n = (s.match(/\./g) ?? []).length;
    if (n > 1) s = s.replace(/\./g, "");
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null;
  const x = Number(s);
  return Number.isFinite(x) ? x : null;
}

/** Số thập phân có trong chuỗi gốc (để giữ độ chính xác khi hiển thị/xuất). */
export function soChuSoThapPhan(v: O): number {
  if (typeof v === "number") {
    const s = String(v);
    const i = s.indexOf(".");
    return i < 0 ? 0 : s.length - i - 1;
  }
  if (!v) return 0;
  const m = /[.,](\d+)\s*$/.exec(v.trim());
  return m ? m[1]!.length : 0;
}

const UNG_VIEN_PHAN_CACH = ["\t", ";", ",", "|"] as const;

/** Tách văn bản TXT/CSV thành bảng. Tự chọn dấu phân cách cho số cột ổn định nhất; không có thì tách theo khoảng trắng. */
export function tachVanBan(vb: string): { bang: string[][]; phanCach: string } {
  const dong = vb.replace(/^\ufeff/, "").split(/\r\n|\n|\r/);
  const coNoiDung = dong.filter((d) => d.trim());
  const mau = coNoiDung.slice(0, 200);
  let tot: { pc: string; diem: number } = { pc: "khoảng trắng", diem: -1 };
  for (const pc of UNG_VIEN_PHAN_CACH) {
    const so = mau.map((d) => tachDong(d, pc).length);
    if (!so.length || Math.max(...so) < 2) continue;
    const pho = new Map<number, number>();
    so.forEach((n) => pho.set(n, (pho.get(n) ?? 0) + 1));
    const [nPho, dem] = [...pho.entries()].sort((a, b) => b[1] - a[1])[0]!;
    // dấu phẩy dễ trùng với dấu thập phân kiểu Việt: chỉ chọn khi ổn định hơn hẳn
    const diem = dem / so.length + (nPho >= 2 ? 0.01 * Math.min(nPho, 10) : 0) - (pc === "," ? 0.05 : 0);
    if (diem > tot.diem) tot = { pc, diem };
  }
  if (tot.diem < 0.6) {
    return { bang: dong.map((d) => (d.trim() ? d.trim().split(/\s+/) : [])), phanCach: "khoảng trắng" };
  }
  return { bang: dong.map((d) => (d.trim() ? tachDong(d, tot.pc) : [])), phanCach: tot.pc === "\t" ? "tab" : tot.pc };
}

/** Tách một dòng CSV có ngoặc kép. */
function tachDong(d: string, pc: string): string[] {
  const kq: string[] = [];
  let cur = "", trongNgoac = false;
  for (let i = 0; i < d.length; i++) {
    const c = d[i]!;
    if (trongNgoac) {
      if (c === '"') {
        if (d[i + 1] === '"') {
          cur += '"';
          i++;
        } else trongNgoac = false;
      } else cur += c;
    } else if (c === '"' && !cur.trim()) trongNgoac = true;
    else if (c === pc) {
      kq.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  kq.push(cur.trim());
  return kq;
}

export type ThuTuTruc =
  /** Quy ước trắc địa VN-2000: cột X = Bắc (N), cột Y = Đông (E). */
  | "X_BAC"
  /** Quy ước CAD/toán học: cột X = Đông (E), cột Y = Bắc (N). */
  | "X_DONG"
  /** Cột X = kinh độ, cột Y = vĩ độ. */
  | "KINH_VI"
  /** Cột X = vĩ độ, cột Y = kinh độ. */
  | "VI_KINH";

export interface AnhXaCot {
  dongTieuDe: number | null;
  cotX: number;
  cotY: number;
  cotTen: number | null;
  cotStt: number | null;
  /** Cột gom nhóm (vùng/thửa): đổi giá trị = bắt đầu đối tượng mới khi nối điểm. */
  cotNhom: number | null;
  thuTu: ThuTuTruc;
}

export interface GoiYCot extends AnhXaCot {
  lyDo: string[];
}

export const TU_X = /^(x|toa do x|x \(m\)|x\(m\)|bac|toa do bac|n|northing|north)$/;
export const TU_Y = /^(y|toa do y|y \(m\)|y\(m\)|dong|toa do dong|e|easting|east)$/;
const TU_KINH = /^(lon|long|longitude|kinh do|kinh_do|lng)$/;
const TU_VI = /^(lat|latitude|vi do|vi_do)$/;
const TU_TEN = /^(ten|ten diem|ten moc|so hieu|so hieu diem|so hieu moc|diem|moc|point|name|ma diem|ky hieu)$/;
const TU_STT = /^(stt|tt|so tt|so thu tu|no|#)$/;
const TU_NHOM = /^(vung|khu|thua|so thua|ranh|nhom|doi tuong|group)$/;

/** Gợi ý ánh xạ cột từ tiêu đề và giá trị; luôn trả về để giao diện điền sẵn, người dùng xác nhận. */
export function goiYCot(bang: O[][]): GoiYCot {
  const lyDo: string[] = [];
  let dongTieuDe: number | null = null;
  let cotX = -1, cotY = -1, cotTen: number | null = null, cotStt: number | null = null, cotNhom: number | null = null;
  let thuTu: ThuTuTruc | null = null;
  for (let r = 0; r < Math.min(bang.length, 20) && dongTieuDe === null; r++) {
    const hang = bang[r] ?? [];
    const chu = hang.map((o) => (typeof o === "string" ? khongDau(o).replace(/[.:]/g, "").replace(/\s+/g, " ") : ""));
    const iX = chu.findIndex((t) => TU_X.test(t)), iY = chu.findIndex((t) => TU_Y.test(t));
    const iK = chu.findIndex((t) => TU_KINH.test(t)), iV = chu.findIndex((t) => TU_VI.test(t));
    if ((iX >= 0 && iY >= 0) || (iK >= 0 && iV >= 0)) {
      dongTieuDe = r;
      if (iK >= 0 && iV >= 0) {
        cotX = iK;
        cotY = iV;
        thuTu = "KINH_VI";
        lyDo.push(`Dòng ${r + 1} có tiêu đề kinh độ/vĩ độ`);
      } else {
        cotX = iX;
        cotY = iY;
        const tX = chu[iX]!;
        if (/bac|^n$|north/.test(tX)) thuTu = "X_BAC";
        else if (/dong|^e$|east/.test(tX)) thuTu = "X_DONG";
        lyDo.push(`Dòng ${r + 1} có tiêu đề cột "${String(hang[iX])}", "${String(hang[iY])}"`);
      }
      const iT = chu.findIndex((t) => TU_TEN.test(t));
      const iS = chu.findIndex((t) => TU_STT.test(t));
      const iN = chu.findIndex((t) => TU_NHOM.test(t));
      cotTen = iT >= 0 ? iT : null;
      cotStt = iS >= 0 ? iS : null;
      cotNhom = iN >= 0 ? iN : null;
    }
  }
  const batDau = dongTieuDe === null ? 0 : dongTieuDe + 1;
  const mau = bang.slice(batDau, batDau + 300).filter((h) => h.some((o) => o !== null && String(o).trim()));
  if (cotX < 0) {
    // không có tiêu đề: chọn hai cột số có độ lớn kiểu tọa độ
    const soCot = Math.max(0, ...mau.map((h) => h.length));
    const thongKe = Array.from({ length: soCot }, (_, c) => {
      const so = mau.map((h) => docSo(h[c] ?? null) ?? docDoPhutGiaySo(h[c] ?? null)).filter((v): v is number => v !== null);
      const tb = so.length ? so.reduce((a, b) => a + b, 0) / so.length : 0;
      const nguyen = so.length > 0 && so.every((v) => Number.isInteger(v));
      return { c, ty: so.length / Math.max(1, mau.length), tb, nguyen };
    });
    const ung = thongKe.filter((t) => t.ty >= 0.8 && Math.abs(t.tb) >= 1 && !(t.nguyen && Math.abs(t.tb) < 10000));
    if (ung.length >= 2) {
      const [a, b] = ung.slice(-2);
      cotX = a!.c;
      cotY = b!.c;
      lyDo.push(`Không có tiêu đề X/Y: chọn hai cột số cuối có giá trị dạng tọa độ (cột ${a!.c + 1}, ${b!.c + 1})`);
      const chu = thongKe.find((t) => t.ty < 0.5 && t.c < a!.c);
      if (a!.c > 0) {
        const c0 = thongKe[0]!;
        if (c0.nguyen && c0.ty >= 0.8) cotStt = 0;
        else cotTen = chu ? chu.c : 0;
        if (cotStt === 0 && a!.c > 1) cotTen = 1;
      }
    }
  }
  if (cotX >= 0 && cotY >= 0 && thuTu === null) {
    const tb = (c: number) => {
      const v = mau.map((h) => docSo(h[c] ?? null) ?? docDoPhutGiaySo(h[c] ?? null)).filter((x): x is number => x !== null);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
    };
    const tx = tb(cotX), ty = tb(cotY);
    if (Math.abs(tx) <= 180 && Math.abs(ty) <= 180) {
      thuTu = Math.abs(tx) > Math.abs(ty) ? "KINH_VI" : "VI_KINH";
      lyDo.push(`Giá trị nhỏ hơn 180: có thể là kinh độ/vĩ độ (${thuTu === "KINH_VI" ? "cột X là kinh độ" : "cột X là vĩ độ"})`);
    } else if (tx > ty) {
      thuTu = "X_BAC";
      lyDo.push(`Cột X (TB ${Math.round(tx).toLocaleString("vi-VN")}) lớn hơn cột Y (TB ${Math.round(ty).toLocaleString("vi-VN")}): theo quy ước VN-2000, X là tọa độ Bắc`);
    } else {
      thuTu = "X_DONG";
      lyDo.push("Cột X nhỏ hơn cột Y: có thể X là tọa độ Đông (quy ước CAD) — cần kiểm tra lại");
    }
  }
  return { dongTieuDe, cotX, cotY, cotTen, cotStt, cotNhom, thuTu: thuTu ?? "X_BAC", lyDo };
}

const docDoPhutGiaySo = (o: O) => (typeof o === "string" && /[°º'′"″]/.test(o) ? docDoPhutGiay(o) : null);

export type LoaiLoiDong = "TRONG" | "THIEU_TOA_DO" | "KHONG_PHAI_SO" | "TRUNG_TOA_DO" | "TRUNG_TEN";

export interface LoiDong {
  dong: number;
  loai: LoaiLoiDong;
  moTa: string;
  /** true: dòng vẫn tạo được điểm (cảnh báo), false: bỏ qua dòng. */
  vanTaoDiem: boolean;
}

export interface DiemBang {
  dong: number;
  ten: string;
  stt: string;
  nhom: string;
  toaDo: ToaDo;
  /** Số chữ số thập phân nhỏ nhất trong hai cột (độ chính xác ghi). */
  doChinhXac: number;
  thuocTinh: Record<string, string | number>;
}

export interface KetQuaBang {
  diem: DiemBang[];
  loi: LoiDong[];
  soDongDuLieu: number;
}

const giaTriSo = (o: O) => docSo(o) ?? docDoPhutGiaySo(o);

/** Tạo danh sách điểm [Đông, Bắc] từ bảng theo ánh xạ cột người dùng đã xác nhận. Giữ nguyên mọi cột khác làm thuộc tính. */
export function docDiemTuBang(bang: O[][], ax: AnhXaCot): KetQuaBang {
  const loi: LoiDong[] = [];
  const diem: DiemBang[] = [];
  const batDau = ax.dongTieuDe === null ? 0 : ax.dongTieuDe + 1;
  const tieuDe = ax.dongTieuDe === null ? [] : (bang[ax.dongTieuDe] ?? []).map((o, i) => (o === null || String(o).trim() === "" ? `Cột ${i + 1}` : String(o).trim()));
  const daCo = new Map<string, number>();
  const tenDaCo = new Map<string, number>();
  let soDong = 0;
  let nhomCuoi = "";
  for (let r = batDau; r < bang.length; r++) {
    const hang = bang[r] ?? [];
    const so = r + 1; // số dòng như trong tệp (1-based)
    if (!hang.some((o) => o !== null && String(o).trim() !== "")) {
      // dòng trống giữa bảng: ghi nhận (dùng để tách nhóm khi không có cột nhóm)
      if (diem.length && r < bang.length - 1) {
        loi.push({ dong: so, loai: "TRONG", moTa: "Dòng trống", vanTaoDiem: false });
        nhomCuoi = `__trong_${r}`;
      }
      continue;
    }
    soDong++;
    const ox = hang[ax.cotX] ?? null, oy = hang[ax.cotY] ?? null;
    const coX = ox !== null && String(ox).trim() !== "", coY = oy !== null && String(oy).trim() !== "";
    if (!coX || !coY) {
      loi.push({ dong: so, loai: "THIEU_TOA_DO", moTa: `Thiếu tọa độ ${!coX && !coY ? "X và Y" : !coX ? "X" : "Y"}`, vanTaoDiem: false });
      continue;
    }
    const vx = giaTriSo(ox), vy = giaTriSo(oy);
    if (vx === null || vy === null) {
      loi.push({ dong: so, loai: "KHONG_PHAI_SO", moTa: `Không đọc được số: ${vx === null ? `X = "${String(ox)}"` : ""} ${vy === null ? `Y = "${String(oy)}"` : ""}`.trim(), vanTaoDiem: false });
      continue;
    }
    let toaDo: ToaDo;
    switch (ax.thuTu) {
      case "X_BAC":
        toaDo = [vy, vx];
        break;
      case "X_DONG":
      case "KINH_VI":
        toaDo = [vx, vy];
        break;
      case "VI_KINH":
        toaDo = [vy, vx];
        break;
    }
    const ten = ax.cotTen !== null ? String(hang[ax.cotTen] ?? "").trim() : "";
    const stt = ax.cotStt !== null ? String(hang[ax.cotStt] ?? "").trim() : "";
    const nhomGoc = ax.cotNhom !== null ? String(hang[ax.cotNhom] ?? "").trim() : "";
    const nhom = ax.cotNhom !== null ? nhomGoc || nhomCuoi : nhomCuoi;
    if (ax.cotNhom !== null && nhomGoc) nhomCuoi = nhomGoc;
    const khoa = `${toaDo[0]}|${toaDo[1]}`;
    if (daCo.has(khoa)) loi.push({ dong: so, loai: "TRUNG_TOA_DO", moTa: `Trùng tọa độ với dòng ${daCo.get(khoa)}`, vanTaoDiem: true });
    else daCo.set(khoa, so);
    if (ten) {
      const khoaTen = `${nhom}|${ten}`;
      if (tenDaCo.has(khoaTen)) loi.push({ dong: so, loai: "TRUNG_TEN", moTa: `Trùng tên điểm "${ten}" với dòng ${tenDaCo.get(khoaTen)}`, vanTaoDiem: true });
      else tenDaCo.set(khoaTen, so);
    }
    const thuocTinh: Record<string, string | number> = { dong: so };
    hang.forEach((o, i) => {
      if (o === null || String(o).trim() === "") return;
      thuocTinh[tieuDe[i] ?? `Cột ${i + 1}`] = typeof o === "number" ? o : String(o).trim();
    });
    diem.push({ dong: so, ten, stt, nhom, toaDo, doChinhXac: Math.min(soChuSoThapPhan(ox), soChuSoThapPhan(oy)), thuocTinh });
  }
  return { diem, loi, soDongDuLieu: soDong };
}

export type KieuTao = "diem" | "duong" | "vung" | "diem-va-duong" | "diem-va-vung";

/**
 * Tạo đối tượng từ danh sách điểm: điểm riêng lẻ, đường nối theo thứ tự, vùng khép kín — theo nhóm (cột nhóm hoặc dòng
 * trống). Thứ tự nối = thứ tự dòng trong bảng (không tự sắp xếp lại).
 */
export function taoDoiTuong(ds: DiemBang[], kieu: KieuTao): { doiTuong: DoiTuong[]; canhBao: string[] } {
  const doiTuong: DoiTuong[] = [];
  const canhBao: string[] = [];
  const coDiem = kieu === "diem" || kieu === "diem-va-duong" || kieu === "diem-va-vung";
  if (coDiem) {
    for (const d of ds) {
      doiTuong.push({ id: taoId(), loai: "diem", toaDo: [d.toaDo], nhan: d.ten || d.stt || undefined, thuocTinh: { ...d.thuocTinh, ten: d.ten, stt: d.stt } });
    }
  }
  if (kieu === "diem") return { doiTuong, canhBao };
  const nhom = new Map<string, DiemBang[]>();
  for (const d of ds) {
    const k = d.nhom;
    if (!nhom.has(k)) nhom.set(k, []);
    nhom.get(k)!.push(d);
  }
  const laVung = kieu === "vung" || kieu === "diem-va-vung";
  let i = 0;
  for (const [ten, nd] of nhom) {
    i++;
    const tenHien = ten.startsWith("__trong_") || !ten ? `${laVung ? "Vùng" : "Đường"} ${i}` : ten;
    const td = nd.map((d) => d.toaDo);
    // vành khép: bỏ điểm cuối nếu trùng điểm đầu
    if (laVung && td.length > 1) {
      const a = td[0]!, b = td[td.length - 1]!;
      if (a[0] === b[0] && a[1] === b[1]) td.pop();
    }
    if (laVung && td.length < 3) {
      canhBao.push(`${tenHien}: chỉ có ${td.length} điểm, không tạo được vùng khép kín (cần ≥ 3)`);
      continue;
    }
    if (!laVung && td.length < 2) {
      canhBao.push(`${tenHien}: chỉ có ${td.length} điểm, không tạo được đường (cần ≥ 2)`);
      continue;
    }
    doiTuong.push({ id: taoId(), loai: laVung ? "vung" : "duong", toaDo: td, nhan: tenHien, thuocTinh: { ten: tenHien, soDiem: td.length, tuDong: nd[0]!.dong, denDong: nd[nd.length - 1]!.dong } });
  }
  return { doiTuong, canhBao };
}
