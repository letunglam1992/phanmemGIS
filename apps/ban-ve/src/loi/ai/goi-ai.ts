/**
 * Gửi ảnh tới AI theo cấu hình người dùng. Chỉ gọi khi người dùng bấm nút (ảnh rời khỏi máy — giao diện báo trước).
 * - "may-chu": Apps Script Web App của phần mềm Quản lý dự án đầu tư (khóa giữ trên máy chủ, không lưu trên máy này).
 * - "gemini": khóa Google AI Studio người dùng nhập, gọi thẳng generativelanguage.googleapis.com.
 * - "cloudflare": Account ID + API Token Workers AI; bản cài gọi qua lệnh Rust (API Cloudflare không mở CORS).
 */
import { khoaRieng } from "../tai-khoan";
import { laBanCai } from "../../tai-xuong";
import { docKetQuaAi, vanBanTraLoi, yeuCauCloudflare, yeuCauGemini, yeuCauMayChu, CAU_HINH_AI_MAC_DINH, type AnhGui, type CauHinhAi, type KetQuaBocTach } from "./toa-do-anh";

const KHOA_LUU = "bvtd-cau-hinh-ai";

export function docCauHinhAi(): CauHinhAi {
  try {
    return { ...CAU_HINH_AI_MAC_DINH, ...(JSON.parse(localStorage.getItem(khoaRieng(KHOA_LUU)) ?? "{}") as Partial<CauHinhAi>) };
  } catch {
    return { ...CAU_HINH_AI_MAC_DINH };
  }
}
export function luuCauHinhAi(c: CauHinhAi): void {
  localStorage.setItem(khoaRieng(KHOA_LUU), JSON.stringify(c));
}

export function kiemCauHinh(c: CauHinhAi): string | null {
  if (c.cach === "may-chu") {
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(c.urlMayChu.trim())) return "URL Web App phải có dạng https://script.google.com/macros/s/…/exec (lấy ở phần mềm Quản lý dự án đầu tư → Cài đặt đồng bộ).";
    if (!c.maTruyCap.trim()) return "Nhập mã truy cập (mã người dùng của phần mềm Quản lý dự án đầu tư, quyền xem trở lên).";
  } else if (c.cach === "gemini") {
    if (!c.khoaGemini.trim()) return "Nhập khóa API Gemini (lấy tại aistudio.google.com/apikey).";
  } else {
    if (!/^[0-9a-f]{32}$/i.test(c.cfTaiKhoan.trim())) return "Account ID Cloudflare gồm 32 ký tự 0–9, a–f.";
    if (!c.cfKhoa.trim()) return "Nhập API Token Workers AI.";
    if (!laBanCai()) return "Gọi Cloudflare trực tiếp chỉ có ở bản cài Windows (trình duyệt chặn CORS) — dùng cách qua máy chủ Apps Script hoặc Gemini.";
  }
  return null;
}

async function json(r: Response, nguon: string): Promise<unknown> {
  const t = await r.text();
  try {
    return JSON.parse(t);
  } catch {
    throw new Error(`${nguon} trả về dữ liệu không phải JSON (HTTP ${r.status}).${nguon === "Apps Script" ? ' Kiểm tra Web App đặt quyền truy cập "Anyone".' : ""}`);
  }
}

export async function bocTachToaDo(anh: AnhGui[], c: CauHinhAi, huy?: AbortSignal): Promise<KetQuaBocTach & { nguon: string }> {
  const loi = kiemCauHinh(c);
  if (loi) throw new Error(loi);
  if (!anh.length) throw new Error("Chưa có ảnh.");
  let van: string;
  let nguon: string;
  if (c.cach === "may-chu") {
    // text/plain: "simple request", không có preflight (Apps Script không hỗ trợ preflight)
    const r = await fetch(c.urlMayChu.trim(), { method: "POST", body: JSON.stringify(yeuCauMayChu(anh, c)), signal: huy }).catch(() => {
      throw new Error("Không kết nối được máy chủ Apps Script (mất mạng, mạng chặn, hoặc URL sai).");
    });
    const j = (await json(r, "Apps Script")) as { note?: string; provider?: string; model?: string };
    van = vanBanTraLoi(j);
    nguon = `máy chủ Apps Script — ${j.provider ?? c.nhaCungCapMayChu}${j.model ? ` (${j.model})` : ""}${j.note ? `; ${j.note}` : ""}`;
  } else if (c.cach === "gemini") {
    const model = c.modelGemini.trim() || CAU_HINH_AI_MAC_DINH.modelGemini;
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": c.khoaGemini.trim() },
      body: JSON.stringify(yeuCauGemini(anh, model)),
      signal: huy,
    }).catch(() => {
      throw new Error("Không kết nối được Gemini API (mất mạng hoặc mạng chặn generativelanguage.googleapis.com).");
    });
    const j = await json(r, "Gemini");
    if (!r.ok) throw new Error(`Gemini báo lỗi (HTTP ${r.status}): ${((j as { error?: { message?: string } }).error?.message ?? "").slice(0, 300)}`);
    van = vanBanTraLoi(j);
    nguon = `Gemini (${model})`;
  } else {
    const { invoke } = await import("@tauri-apps/api/core");
    const model = c.cfModel.trim() || CAU_HINH_AI_MAC_DINH.cfModel;
    const t = await invoke<string>("goi_cloudflare_ai", { taiKhoan: c.cfTaiKhoan.trim(), khoa: c.cfKhoa, model, thanJson: JSON.stringify(yeuCauCloudflare(anh)) });
    van = vanBanTraLoi(JSON.parse(t));
    nguon = `Cloudflare Workers AI (${model})`;
  }
  return { ...docKetQuaAi(van), nguon };
}

/** Đọc tệp ảnh → base64. Ảnh lớn được thu nhỏ (cạnh dài ≤ 2400 px, PNG giữ nét chữ) để gửi nhanh. */
export async function anhTuTep(f: Blob): Promise<AnhGui & { url: string }> {
  const bm = await createImageBitmap(f);
  const k = Math.min(1, 2400 / Math.max(bm.width, bm.height));
  let blob: Blob = f;
  if (k < 1 || !/^image\/(png|jpeg|webp)$/.test(f.type)) {
    const c = document.createElement("canvas");
    c.width = Math.round(bm.width * k);
    c.height = Math.round(bm.height * k);
    c.getContext("2d")!.drawImage(bm, 0, 0, c.width, c.height);
    blob = await new Promise<Blob>((ok, loi) => c.toBlob((b) => (b ? ok(b) : loi(new Error("Không đọc được ảnh."))), "image/png"));
  }
  bm.close();
  const u8 = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768));
  return { mime: blob.type || "image/png", data: btoa(s), url: URL.createObjectURL(blob) };
}

/** Lỗi tạm thời của dịch vụ AI (quá tải, hết hạn mức theo phút) — nên tự thử lại sau ít giây. */
export function laLoiTamThoi(thongDiep: string): boolean {
  return /HTTP (429|500|502|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|quá tải|try again later/i.test(thongDiep);
}
