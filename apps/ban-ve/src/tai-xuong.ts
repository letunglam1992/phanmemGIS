/**
 * Lưu tệp xuất ra máy — mọi nút xuất của phần mềm đều đi qua `taiXuong` (cùng quy ước với phần mềm GPMB).
 * - Bản cài Windows (Tauri): hộp thoại "Lưu thành" của Windows (lệnh Rust `luu_tep_chon_noi`) — người dùng chọn thư mục,
 *   tên tệp; KHÔNG ghi đè tệp gốc trừ khi người dùng chọn đúng tệp đó và xác nhận trong hộp thoại của Windows.
 * - Trình duyệt: `showSaveFilePicker` nếu có, không thì tải xuống thư mục Downloads.
 * Trả về đường dẫn/tên đã lưu; null khi người dùng Hủy.
 */
import { ghiNhatKyTai } from "./loi/nhat-ky-tai";

export const laBanCai = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const MO_TA: Record<string, string> = {
  dgn: "Bản vẽ MicroStation DGN",
  dxf: "Bản vẽ DXF",
  dwg: "Bản vẽ AutoCAD DWG",
  kml: "Google Earth KML",
  kmz: "Google Earth KMZ",
  xlsx: "Bảng tính Excel",
  docx: "Văn bản Word",
  pdf: "Tệp PDF",
  png: "Ảnh PNG",
  bvtd: "Dự án GIS Sơn La",
  jgw: "World file",
  pgw: "World file",
  csv: "Bảng CSV",
  gpkg: "GeoPackage",
  txt: "Văn bản",
  geojson: "GeoJSON",
  zip: "Tệp nén ZIP",
  html: "Bản đồ xem trên điện thoại",
  gisluu: "Sao lưu GIS Sơn La",
};

type TayCamTep = { name: string; createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }> };
const tayCamDaLuu = new Map<string, TayCamTep>();

/** Ghi vào danh sách "Tải xuống gần đây". Bản cài biết đường dẫn đầy đủ; trình duyệt chỉ biết tên tệp. */
const ghiVaoNhatKy = (r: string, co: number) => ghiNhatKyTai({ ten: r.split(/[\\/]/).pop() || r, noi: laBanCai() ? r : null, co });

export async function taiXuong(bytes: Uint8Array, ten: string, mime = "application/octet-stream"): Promise<string | null> {
  const r = await chonNoiVaGhi(bytes, ten, mime);
  if (r) ghiVaoNhatKy(r, bytes.length);
  return r;
}

async function chonNoiVaGhi(bytes: Uint8Array, ten: string, mime: string): Promise<string | null> {
  const duoi = (/\.([a-z0-9]+)$/i.exec(ten)?.[1] ?? "").toLowerCase();
  if (laBanCai()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string | null>("luu_tep_chon_noi", bytes as never, {
      headers: { "ten-tep": encodeURIComponent(ten), "loai-tep": encodeURIComponent(MO_TA[duoi] ?? "Tệp") },
    });
  }
  const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ name: string; createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }> };
  if (typeof w.showSaveFilePicker === "function") {
    try {
      const tep = await w.showSaveFilePicker({ suggestedName: ten, types: duoi ? [{ description: MO_TA[duoi] ?? "Tệp", accept: { [mime]: [`.${duoi}`] } }] : undefined });
      const ghi = await tep.createWritable();
      await ghi.write(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));
      await ghi.close();
      tayCamDaLuu.set(tep.name, tep);
      return tep.name;
    } catch (e) {
      if ((e as Error).name === "AbortError") return null;
      // trình duyệt chặn (khung nhúng): tải xuống thường
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));
  a.download = ten;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
  return ten;
}

/** Tệp ghi dần từng đoạn (dự án lớn, sao lưu vài trăm MB): không gom cả tệp vào bộ nhớ. */
export interface TepGhiDan { noi: string; ghi(b: Uint8Array): Promise<void>; xong(): Promise<string>; huy(): Promise<void> }

/** `noi`: ghi lại đúng tệp này, không hỏi (tệp đã mở hoặc đã chọn trong phiên). */
async function ghiDanBanCai(ten: string, noi: string | null): Promise<TepGhiDan | null> {
  const duoi = (/\.([a-z0-9]+)$/i.exec(ten)?.[1] ?? "").toLowerCase(), { invoke } = await import("@tauri-apps/api/core");
  const dich = noi ? await invoke<string>("mo_tep_ghi_lai", { duongDan: noi }) : await invoke<string | null>("mo_tep_ghi_dan", { ten, loai: MO_TA[duoi] ?? "Tệp" });
  if (!dich) return null;
  let co = 0;
  return {
    noi: dich,
    ghi: async (b) => ((co += b.length), void (await invoke("ghi_tiep", b as never, { headers: { "duong-dan": encodeURIComponent(dich) } }))),
    xong: async () => {
      await invoke("dong_tep_ghi_dan", { duongDan: dich, giu: true });
      ghiVaoNhatKy(dich, co);
      return dich;
    },
    huy: async () => void (await invoke("dong_tep_ghi_dan", { duongDan: dich, giu: false })),
  };
}

export async function taiXuongDan(ten: string): Promise<TepGhiDan | null> {
  if (laBanCai()) return ghiDanBanCai(ten, null);
  let co = 0;
  const phan: Blob[] = [];
  return {
    noi: ten,
    ghi: async (b) => ((co += b.length), void phan.push(new Blob([b as Uint8Array<ArrayBuffer>]))),
    xong: async () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(phan));
      a.download = ten;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      ghiVaoNhatKy(ten, co);
      return ten;
    },
    huy: async () => void (phan.length = 0),
  };
}

/**
 * Mở tệp để lưu dự án: hỏi nơi lưu TRƯỚC khi ghi. `noi` là tệp đã lưu trước đó thì ghi lại, không hỏi.
 * Tệp cũ còn nguyên cho tới khi ghi xong (bản cài ghi qua tệp tạm, trình duyệt ghi qua bản nháp). null: người dùng Hủy.
 */
export async function moTepLuu(ten: string, noi: string | null): Promise<TepGhiDan | null> {
  if (laBanCai()) return ghiDanBanCai(ten, noi);
  const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<TayCamTep> };
  let tay = noi ? tayCamDaLuu.get(noi) : undefined;
  if (!tay && typeof w.showSaveFilePicker === "function") {
    try {
      const duoi = (/\.([a-z0-9]+)$/i.exec(ten)?.[1] ?? "").toLowerCase();
      tay = await w.showSaveFilePicker({ suggestedName: ten, types: duoi ? [{ description: MO_TA[duoi] ?? "Tệp", accept: { "application/octet-stream": [`.${duoi}`] } }] : undefined });
    } catch (e) {
      if ((e as Error).name === "AbortError") return null;
      // trình duyệt chặn (khung nhúng): tải xuống thường
    }
  }
  if (!tay) return taiXuongDan(ten);
  const t = tay, g = await t.createWritable();
  let co = 0;
  return {
    noi: t.name,
    ghi: async (b) => ((co += b.length), void (await g.write(new Blob([b as Uint8Array<ArrayBuffer>])))),
    xong: async () => {
      await g.close();
      tayCamDaLuu.set(t.name, t);
      ghiVaoNhatKy(t.name, co);
      return t.name;
    },
    huy: async () => void (await g.abort?.()),
  };
}

/**
 * Mở tệp bằng phần mềm mặc định của Windows (vd. KMZ → Google Earth Pro): bản cài ghi tệp vào thư mục tạm rồi mở.
 * Trình duyệt không có quyền mở phần mềm khác → tải tệp xuống để người dùng mở. Trả mô tả kết quả.
 */
export async function moBangUngDung(bytes: Uint8Array, ten: string): Promise<string> {
  if (laBanCai()) {
    const { invoke } = await import("@tauri-apps/api/core");
    const p = await invoke<string>("mo_bang_ung_dung_mac_dinh", bytes as never, { headers: { "ten-tep": encodeURIComponent(ten) } });
    return `Đã mở ${p} bằng phần mềm mặc định (Google Earth Pro nếu đã cài và gắn với tệp .kmz)`;
  }
  await taiXuong(bytes, ten, "application/vnd.google-earth.kmz");
  return `Đã tải ${ten} — mở tệp bằng Google Earth Pro (bản trình duyệt không mở được phần mềm khác)`;
}

/** Mở tệp đã xuất bằng phần mềm mặc định, hoặc mở thư mục chứa và chọn sẵn tệp (chỉ bản cài; tệp phải còn ở chỗ cũ). */
export async function moTepDaLuu(duongDan: string, cach: "tep" | "thu-muc"): Promise<void> {
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("mo_tep_da_luu", { duongDan, thuMuc: cach === "thu-muc" });
}
/** Loại tệp nút "Mở" nhận — khớp DUOI_MO_DUOC ở cong_cu.rs. */
export const moDuoc = (ten: string) => /\.(kmz|kml|dgn|dxf|dwg|pdf|xlsx|docx|png|csv|txt)$/i.test(ten);

/** Chuyển DWG ↔ DXF bằng ODA File Converter (miễn phí, người dùng tự cài) — chỉ bản cài. */
export async function chuyenDwg(bytes: Uint8Array, ten: string, chieu: "dwg-sang-dxf" | "dxf-sang-dwg", phienBan = "ACAD2018"): Promise<Uint8Array> {
  if (!laBanCai()) throw new Error("Chuyển đổi DWG cần bản cài Windows và ODA File Converter.");
  const { invoke } = await import("@tauri-apps/api/core");
  const kq = await invoke<ArrayBuffer>("chuyen_dwg", bytes as never, { headers: { "ten-tep": encodeURIComponent(ten), chieu, "phien-ban": phienBan } });
  return new Uint8Array(kq);
}

/** Thư mục đích để ghi nhiều tệp (gói bản đồ rừng theo xã). */
export interface ThuMucGhi {
  ten: string;
  /** Tên các tệp đã có trong thư mục (để hỏi trước khi ghi đè). */
  daCo: string[];
  ghi(bytes: Uint8Array, ten: string, ghiDe: boolean): Promise<void>;
}

/** Ghi nhiều tệp vào một thư mục: một dòng trong danh sách tải xuống, cộng dồn số tệp và cỡ. */
const demThuMuc = (ten: string, noi: string | null) => {
  let soTep = 0, co = 0;
  return (n: number) => ghiNhatKyTai({ ten: ten.split(/[\\/]/).filter(Boolean).pop() || ten, noi, co: (co += n), soTep: ++soTep });
};

/**
 * Chọn thư mục rồi ghi lần lượt từng tệp (không gom thành một tệp lớn trong bộ nhớ).
 * Bản cài: hộp thoại chọn thư mục của Windows (lệnh Rust `chon_thu_muc_ghi`/`ghi_vao_thu_muc`, chỉ ghi vào đúng thư mục đã chọn).
 * Trình duyệt: `showDirectoryPicker` (Chromium/Edge); không có thì null — giao diện báo dùng bản cài.
 */
export async function chonThuMucGhi(tieuDe: string): Promise<ThuMucGhi | null | "khong-ho-tro"> {
  if (laBanCai()) {
    const { invoke } = await import("@tauri-apps/api/core");
    const r = await invoke<[string, string[]] | null>("chon_thu_muc_ghi", { tieuDeHop: tieuDe });
    if (!r) return null;
    const congThuMuc = demThuMuc(r[0], r[0]);
    return {
      ten: r[0],
      daCo: r[1],
      ghi: async (bytes, ten, ghiDe) => {
        await invoke<string>("ghi_vao_thu_muc", bytes as never, { headers: { "ten-tep": encodeURIComponent(ten), "ghi-de": ghiDe ? "1" : "0" } });
        congThuMuc(bytes.length);
      },
    };
  }
  type Tep = { createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> };
  type ThuMuc = { name: string; values(): AsyncIterable<{ name: string }>; getFileHandle(t: string, o?: { create: boolean }): Promise<Tep> };
  const w = window as unknown as { showDirectoryPicker?: (o: unknown) => Promise<ThuMuc> };
  if (typeof w.showDirectoryPicker !== "function") return "khong-ho-tro";
  let d: ThuMuc;
  try {
    d = await w.showDirectoryPicker({ mode: "readwrite" });
  } catch (e) {
    if ((e as Error).name === "AbortError") return null;
    throw e;
  }
  const daCo: string[] = [];
  for await (const f of d.values()) daCo.push(f.name);
  const congThuMuc = demThuMuc(d.name, null);
  return {
    ten: d.name,
    daCo,
    ghi: async (bytes, ten, ghiDe) => {
      if (!ghiDe && daCo.includes(ten)) throw new Error(`Đã có tệp ${ten} — không ghi đè khi chưa xác nhận`);
      const t = await d.getFileHandle(ten, { create: true });
      const g = await t.createWritable();
      await g.write(new Blob([bytes as Uint8Array<ArrayBuffer>]));
      await g.close();
      congThuMuc(bytes.length);
    },
  };
}
