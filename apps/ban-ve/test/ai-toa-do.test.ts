import { describe, expect, it } from "vitest";
import { bangTuKetQua, docKetQuaAi, soDeKiem, vanBanTraLoi, yeuCauCloudflare, yeuCauGemini, chuanCauHinhAi, CAU_HINH_AI_MAC_DINH } from "../src/loi/ai/toa-do-anh";

// số liệu tự lập (dạng bảng "STT | X | Y", VN-2000, dấu phẩy thập phân) — không phải hồ sơ thật
const traLoi = {
  tieu_de: "TỌA ĐỘ KHẢO SÁT DỰ ÁN MẪU",
  he_toa_do: "HỆ TỌA ĐỘ VN-2000 TRỤC 104°00'",
  ten_cot: ["STT", "X", "Y"],
  diem: [
    { stt: "1", x: "2353700,125", y: "488600,0750" },
    { stt: "2", x: "2353530,005", y: "488590,3248" },
    { stt: "3", x: "2353430,654", y: "488520,4983" },
    { stt: "4", x: "2353270,003", y: "488490,7344" },
  ],
  ghi_chu: "",
};
const anh = [{ mime: "image/png", data: "iVBORw0KGgo=" }];

describe("AI bóc bảng tọa độ", () => {
  it("số kiểu Việt và quốc tế (chỉ để kiểm tra)", () => {
    expect(soDeKiem("2353706,244")).toBe(2353706.244);
    expect(soDeKiem("2.353.706,244")).toBe(2353706.244);
    expect(soDeKiem("2,353,706.244")).toBe(2353706.244);
    expect(soDeKiem("488601.0754")).toBe(488601.0754);
    expect(soDeKiem("48860l,07")).toBeNull();
    expect(soDeKiem("")).toBeNull();
  });
  it("đọc JSON trả lời (kể cả bọc ```json), giữ nguyên văn chuỗi số, không cảnh báo khi đủ", () => {
    const k = docKetQuaAi("```json\n" + JSON.stringify(traLoi) + "\n```");
    expect(k.diem).toHaveLength(4);
    expect(k.diem[0]).toEqual({ stt: "1", x: "2353700,125", y: "488600,0750" });
    expect(k.heToaDo).toMatch(/104/);
    expect(k.canhBao).toEqual([]);
    expect(bangTuKetQua(k)).toEqual([["STT", "X", "Y"], ["1", "2353700,125", "488600,0750"], ["2", "2353530,005", "488590,3248"], ["3", "2353430,654", "488520,4983"], ["4", "2353270,003", "488490,7344"]]);
  });
  it("cảnh báo: thiếu số, trùng dòng, nhảy STT, đảo trục", () => {
    const d = [...traLoi.diem, { stt: "6", x: "2353270,003", y: "488490,7344" }, { stt: "7", x: "", y: "488000" }];
    const k = docKetQuaAi(JSON.stringify({ ...traLoi, diem: d }));
    expect(k.canhBao.join("\n")).toMatch(/1 dòng thiếu .*STT 7/);
    expect(k.canhBao.join("\n")).toMatch(/STT 6 trùng tọa độ với STT 4/);
    expect(k.canhBao.join("\n")).toMatch(/không liên tục \(4 → 6\)/);
    const dao = docKetQuaAi(JSON.stringify({ ...traLoi, diem: traLoi.diem.map((x) => ({ ...x, x: x.y, y: x.x })) }));
    expect(dao.canhBao.join("\n")).toMatch(/quy ước CAD/);
    expect(() => docKetQuaAi("không phải JSON")).toThrow(/JSON/);
  });
  it("dựng yêu cầu Gemini / Cloudflare", () => {
    const g = yeuCauGemini(anh, CAU_HINH_AI_MAC_DINH.modelGemini) as { contents: { parts: unknown[] }[]; generationConfig: Record<string, unknown> };
    expect(g.contents[0]!.parts[1]).toEqual({ inline_data: { mime_type: "image/png", data: "iVBORw0KGgo=" } });
    expect(g.generationConfig).toMatchObject({ responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "minimal" } });
    expect(g.generationConfig).not.toHaveProperty("temperature");
    expect(CAU_HINH_AI_MAC_DINH.modelGemini).toBe("gemini-3.6-flash");
    const c = yeuCauCloudflare(anh) as { messages: { content: unknown }[] };
    expect((c.messages[1]!.content as { image_url?: { url: string } }[])[1]!.image_url!.url).toBe("data:image/png;base64,iVBORw0KGgo=");
  });
  it("cấu hình cũ: bỏ cách qua máy chủ, 3.5 lên 3.6, giữ khóa và model tự nhập", () => {
    const c = chuanCauHinhAi({ cach: "may-chu", urlMayChu: "u", maTruyCap: "m", khoaGemini: "K", modelGemini: "gemini-3.5-flash" });
    expect(c).toMatchObject({ cach: "gemini", khoaGemini: "K", modelGemini: "gemini-3.6-flash" });
    expect(c).not.toHaveProperty("maTruyCap");
    expect(chuanCauHinhAi({ cach: "cloudflare", modelGemini: "gemini-3.8-flash" })).toMatchObject({ cach: "cloudflare", modelGemini: "gemini-3.8-flash" });
    expect(chuanCauHinhAi(null)).toEqual(CAU_HINH_AI_MAC_DINH);
  });
  it("lấy văn bản từ các dạng phản hồi", () => {
    expect(vanBanTraLoi({ candidates: [{ content: { parts: [{ text: "nghĩ", thought: true }, { text: "{}" }] } }] })).toBe("{}");
    expect(vanBanTraLoi({ content: [{ type: "text", text: "{\"a\":1}" }], provider: "gemini" })).toBe("{\"a\":1}");
    expect(vanBanTraLoi({ success: true, result: { response: "{}" } })).toBe("{}");
    expect(vanBanTraLoi({ success: true, result: { response: { diem: [] } } })).toBe("{\"diem\":[]}");
    expect(vanBanTraLoi({ result: { choices: [{ message: { content: "x" } }] } })).toBe("x");
    expect(() => vanBanTraLoi({ error: "Chưa cấu hình GEMINI_API_KEY" })).toThrow(/GEMINI_API_KEY/);
    expect(() => vanBanTraLoi({ candidates: [], promptFeedback: { blockReason: "SAFETY" } })).toThrow(/SAFETY/);
  });
});
