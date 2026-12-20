/**
 * Bóc bảng tọa độ từ ảnh (ảnh chụp màn hình, ảnh quét) bằng AI — phần thuần: câu lệnh, dựng yêu cầu, đọc kết quả.
 * Nguyên tắc: AI chỉ CHÉP lại chữ số như in trên ảnh (chuỗi), không tính, không đổi hệ, không đoán số mờ.
 * Phần mềm kiểm tra lại (đủ 2 cột số, trùng dòng, khoảng giá trị) và đưa sang hộp "Nhập bảng tọa độ" để người dùng duyệt,
 * chọn hệ tọa độ (ghi chú hệ đọc được trên ảnh chỉ để tham khảo — không tự áp).
 */

export type CachGoiAi = "may-chu" | "gemini" | "cloudflare";

export interface CauHinhAi {
  cach: CachGoiAi;
  /** Apps Script Web App của phần mềm Quản lý dự án đầu tư (dùng chung GEMINI_API_KEY, CF_ACCOUNT_ID, CF_API_TOKEN) */
  urlMayChu: string;
  maTruyCap: string;
  nhaCungCapMayChu: "gemini" | "cloudflare";
  khoaGemini: string;
  modelGemini: string;
  cfTaiKhoan: string;
  cfKhoa: string;
  cfModel: string;
}

export const CAU_HINH_AI_MAC_DINH: CauHinhAi = {
  cach: "may-chu",
  urlMayChu: "",
  maTruyCap: "",
  nhaCungCapMayChu: "gemini",
  khoaGemini: "",
  modelGemini: "gemini-3.5-flash",
  cfTaiKhoan: "",
  cfKhoa: "",
  cfModel: "@cf/meta/llama-4-scout-17b-16e-instruct",
};

export interface AnhGui {
  mime: string;
  /** base64, không kèm tiền tố data: */
  data: string;
}

export const CAU_LENH_HE_THONG =
  "Bạn là công cụ chép số liệu từ ảnh bảng tọa độ trắc địa Việt Nam. Chỉ chép đúng những gì nhìn thấy, không tính toán, " +
  "không làm tròn, không đổi dấu thập phân, không suy đoán chữ số mờ. Trả về JSON đúng lược đồ được yêu cầu, không thêm lời giải thích.";

export function cauLenhNguoiDung(soAnh: number): string {
  return [
    `Có ${soAnh} ảnh, là các phần NỐI TIẾP của cùng một hoặc nhiều bảng tọa độ (theo thứ tự ảnh 1, 2, …).`,
    "Chép MỌI dòng điểm theo đúng thứ tự xuất hiện. Trả về JSON:",
    '{"tieu_de": "tiêu đề bảng nếu có", "he_toa_do": "nguyên văn dòng ghi hệ tọa độ/kinh tuyến trục/múi chiếu nếu có, không có thì chuỗi rỗng",',
    ' "ten_cot": ["tên cột như in trên ảnh, theo thứ tự"],',
    ' "diem": [{"stt": "số thứ tự/tên điểm như in", "x": "giá trị cột X như in", "y": "giá trị cột Y như in"}],',
    ' "ghi_chu": "dòng/ô không đọc chắc chắn (nêu số thứ tự), cột khác ngoài X/Y nếu có"}',
    'Quy tắc: "x" lấy từ cột có tiêu đề X (hoặc cột thứ nhất nếu không ghi), "y" từ cột Y; giữ nguyên dấu phẩy/chấm và mọi chữ số;',
    "ô không đọc được thì để chuỗi rỗng và ghi vào ghi_chu; không chép dòng tiêu đề vào diem; nếu một ảnh lặp lại dòng tiêu đề bảng thì bỏ qua.",
  ].join("\n");
}

/** Yêu cầu Gemini generateContent (gọi thẳng hoặc dạng tương đương mà Apps Script chuyển). */
export function yeuCauGemini(anh: AnhGui[], model: string): unknown {
  const sinh: Record<string, unknown> = { maxOutputTokens: 8000, responseMimeType: "application/json", temperature: 0 };
  if (/gemini-2\.5-pro/.test(model)) sinh.thinkingConfig = { thinkingBudget: 128 };
  else if (/gemini-2\.5/.test(model)) sinh.thinkingConfig = { thinkingBudget: 0 };
  else if (/gemini-[3-9]/.test(model)) sinh.thinkingConfig = { thinkingLevel: "minimal" };
  return {
    systemInstruction: { parts: [{ text: CAU_LENH_HE_THONG }] },
    contents: [{ role: "user", parts: [{ text: cauLenhNguoiDung(anh.length) }, ...anh.map((a) => ({ inline_data: { mime_type: a.mime, data: a.data } }))] }],
    generationConfig: sinh,
  };
}

/** Thân yêu cầu `aiProxy` của Apps Script (phần mềm Quản lý dự án đầu tư, backend v3.5+). */
export function yeuCauMayChu(anh: AnhGui[], c: CauHinhAi): Record<string, unknown> {
  return {
    action: "aiProxy",
    system: CAU_LENH_HE_THONG,
    messages: [{ role: "user", content: [{ type: "text", text: cauLenhNguoiDung(anh.length) }, ...anh.map((a, i) => ({ type: "file", mime: a.mime, data: a.data, name: `anh-${i + 1}` }))] }],
    max_tokens: 8000,
    response_json: true,
    provider: c.nhaCungCapMayChu,
    token: c.maTruyCap.trim(),
    secret: c.maTruyCap.trim(),
  };
}

/** Thân yêu cầu Cloudflare Workers AI (model thị giác, dạng messages kiểu OpenAI). */
export function yeuCauCloudflare(anh: AnhGui[]): Record<string, unknown> {
  return {
    messages: [
      { role: "system", content: CAU_LENH_HE_THONG },
      { role: "user", content: [{ type: "text", text: cauLenhNguoiDung(anh.length) }, ...anh.map((a) => ({ type: "image_url", image_url: { url: `data:${a.mime};base64,${a.data}` } }))] },
    ],
    max_tokens: 4000,
    temperature: 0,
  };
}

/** Lấy văn bản trả lời từ các dạng phản hồi (Gemini, Apps Script aiProxy, Cloudflare). */
export function vanBanTraLoi(json: unknown): string {
  const j = json as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!j || typeof j !== "object") throw new Error("Phản hồi AI không đúng dạng.");
  if (j.error) throw new Error(typeof j.error === "string" ? j.error : j.error.message ?? JSON.stringify(j.error));
  if (Array.isArray(j.candidates)) {
    const c = j.candidates[0];
    if (!c) throw new Error(j.promptFeedback?.blockReason ? `Gemini từ chối (lý do: ${j.promptFeedback.blockReason}).` : "Gemini không trả về nội dung.");
    return (c.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? "").join("");
  }
  if (Array.isArray(j.content)) return j.content.map((p: { text?: string }) => p.text ?? "").join("");
  if (j.result !== undefined) {
    if (j.success === false) throw new Error((j.errors ?? []).map((e: { message?: string }) => e.message).join("; ") || "Cloudflare báo lỗi.");
    const r = j.result;
    if (typeof r.response === "string") return r.response;
    if (r.response && typeof r.response === "object") return JSON.stringify(r.response);
    if (Array.isArray(r.choices)) return r.choices[0]?.message?.content ?? "";
  }
  throw new Error("Không tìm thấy nội dung trả lời trong phản hồi AI.");
}

export interface DiemAi {
  stt: string;
  x: string;
  y: string;
}
export interface KetQuaBocTach {
  tieuDe: string;
  heToaDo: string;
  tenCot: string[];
  diem: DiemAi[];
  ghiChu: string;
  /** cảnh báo do phần mềm tự kiểm tra (không sửa số liệu) */
  canhBao: string[];
}

/** Số kiểu Việt (phẩy thập phân, chấm/space ngăn nghìn) hoặc quốc tế → number; null nếu không phải số. Chỉ để KIỂM TRA. */
export function soDeKiem(s: string): number | null {
  let t = s.trim().replace(/\s+/g, "");
  if (!/^[+-]?[\d.,]+$/.test(t) || !/\d/.test(t)) return null;
  const phay = t.lastIndexOf(","), cham = t.lastIndexOf(".");
  if (phay >= 0 && cham >= 0) t = phay > cham ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (phay >= 0) t = (t.match(/,/g)!.length > 1 ? t.replace(/,/g, "") : t.replace(",", "."));
  else if ((t.match(/\./g) ?? []).length > 1) t = t.replace(/\./g, "");
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

export function docKetQuaAi(van: string): KetQuaBocTach {
  const sach = van.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(sach.slice(sach.indexOf("{"), sach.lastIndexOf("}") + 1));
  } catch {
    throw new Error("AI trả về dữ liệu không phải JSON hợp lệ — thử lại, hoặc chụp ảnh rõ hơn.");
  }
  const chuoi = (v: unknown) => (v == null ? "" : String(v).trim());
  const diem: DiemAi[] = (Array.isArray(j.diem) ? j.diem : []).map((d: Record<string, unknown>) => ({ stt: chuoi(d?.stt), x: chuoi(d?.x), y: chuoi(d?.y) }));
  const canhBao: string[] = [];
  if (!diem.length) canhBao.push("AI không đọc được dòng tọa độ nào.");
  const thieu = diem.filter((d) => soDeKiem(d.x) === null || soDeKiem(d.y) === null).map((d) => d.stt || "?");
  if (thieu.length) canhBao.push(`${thieu.length} dòng thiếu hoặc sai số X/Y (STT ${thieu.slice(0, 12).join(", ")}${thieu.length > 12 ? "…" : ""}) — kiểm tra lại với ảnh.`);
  const daCo = new Map<string, string>();
  for (const d of diem) {
    const k = `${d.x}|${d.y}`;
    if (daCo.has(k)) canhBao.push(`Dòng STT ${d.stt} trùng tọa độ với STT ${daCo.get(k)} (có thể ảnh chụp chồng phần nhau).`);
    else daCo.set(k, d.stt);
  }
  const sttSo = diem.map((d) => Number(d.stt)).filter(Number.isInteger);
  for (let i = 1; i < sttSo.length; i++) if (sttSo[i] !== sttSo[i - 1]! + 1) { canhBao.push(`Số thứ tự không liên tục (${sttSo[i - 1]} → ${sttSo[i]}): kiểm tra thiếu dòng.`); break; }
  const xs = diem.map((d) => soDeKiem(d.x)).filter((v): v is number => v !== null);
  const ys = diem.map((d) => soDeKiem(d.y)).filter((v): v is number => v !== null);
  if (xs.length && ys.length) {
    const tbX = xs.reduce((a, b) => a + b, 0) / xs.length, tbY = ys.reduce((a, b) => a + b, 0) / ys.length;
    // VN-2000 phẳng: X (Bắc) ~ 0,9–2,6 triệu m, Y (Đông) ~ 0,2–0,8 triệu m (đã cộng 500 km)
    if (tbX > 100000 && tbX < 1000000 && tbY > 900000 && tbY < 2700000) canhBao.push("Cột X có giá trị cỡ Đông và cột Y cỡ Bắc — có thể bảng ghi theo quy ước CAD (X = Đông); chọn thứ tự trục cho đúng ở bước sau.");
  }
  return { tieuDe: chuoi(j.tieu_de), heToaDo: chuoi(j.he_toa_do), tenCot: Array.isArray(j.ten_cot) ? j.ten_cot.map(chuoi) : [], diem, ghiChu: chuoi(j.ghi_chu), canhBao };
}

/** Bảng (dòng tiêu đề + dữ liệu, chuỗi nguyên văn) cho hộp Nhập bảng tọa độ. */
export function bangTuKetQua(k: KetQuaBocTach): string[][] {
  return [["STT", "X", "Y"], ...k.diem.map((d) => [d.stt, d.x, d.y])];
}
