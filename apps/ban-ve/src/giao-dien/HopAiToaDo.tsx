/**
 * Tọa độ từ ảnh bằng AI: chọn/dán (Ctrl+V)/kéo thả một hoặc nhiều ảnh bảng tọa độ → AI chép số → xem lại →
 * chuyển sang hộp "Nhập bảng tọa độ" (chọn thứ tự trục, hệ tọa độ, kiểu hình — mặc định điểm + vùng khép kín).
 */
import { useEffect, useRef, useState } from "react";
import { anhTuTep, bocTachToaDo, docCauHinhAi, kiemCauHinh, laLoiTamThoi, luuCauHinhAi } from "../loi/ai/goi-ai";
import { bangTuOcr } from "../loi/nhap/anh";
import { bangTuKetQua, type AnhGui, type CachGoiAi, type CauHinhAi, type KetQuaBocTach } from "../loi/ai/toa-do-anh";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { laBanCai } from "../tai-xuong";
import { Hop } from "./Hop";

interface Props {
  onDong(): void;
  /** bảng chuỗi nguyên văn (dòng 1 là tiêu đề) + ghi chú → hộp Nhập bảng tọa độ */
  onBang(bang: string[][], ghiChu: string, ten: string): void;
}

const TEN_CACH: Record<CachGoiAi, string> = {
  "may-chu": "Qua máy chủ Apps Script của phần mềm Quản lý dự án đầu tư (dùng chung khóa Gemini / Cloudflare đã khai báo ở đó)",
  gemini: "Gemini — khóa API riêng (Google AI Studio)",
  cloudflare: "Cloudflare Workers AI — Account ID + API Token riêng (bản cài)",
};

const doiCho = <T,>(ds: T[], i: number, j: number): T[] => {
  const c = [...ds];
  [c[i], c[j]] = [c[j]!, c[i]!];
  return c;
};

export function HopAiToaDo(p: Props) {
  const [anh, datAnh] = useState<(AnhGui & { url: string; ten: string })[]>([]);
  const [ch, datCh] = useState<CauHinhAi>(docCauHinhAi);
  const [moCaiDat, datMoCaiDat] = useState(() => !!kiemCauHinh(docCauHinhAi()));
  const [dang, datDang] = useState(false);
  const [loi, datLoi] = useState<string | null>(null);
  const [kq, datKq] = useState<(KetQuaBocTach & { nguon: string }) | null>(null);
  const huy = useRef<AbortController | null>(null);

  const them = async (ds: Blob[], nguon: string) => {
    datLoi(null);
    for (const [i, f] of ds.entries()) {
      if (!f.type.startsWith("image/")) continue;
      try {
        const a = await anhTuTep(f);
        datAnh((x) => [...x, { ...a, ten: (f as File).name || `${nguon} ${x.length + i + 1}` }]);
      } catch (e) {
        datLoi(`Không đọc được ảnh: ${thongDiepLoi(e)}`);
      }
    }
    datKq(null);
  };

  /** Nút "Dán ảnh": đọc ảnh trong bộ nhớ tạm (Clipboard API); máy/trình duyệt không cho đọc thì hướng dẫn dùng Ctrl+V. */
  const danTuBoNho = async () => {
    try {
      const ds: Blob[] = [];
      for (const muc of await navigator.clipboard.read()) {
        const kieu = muc.types.find((t) => t.startsWith("image/"));
        if (kieu) ds.push(await muc.getType(kieu));
      }
      if (!ds.length) return datLoi("Bộ nhớ tạm không có ảnh — chụp màn hình (Win+Shift+S) rồi bấm lại, hoặc Ctrl+V.");
      await them(ds, "Ảnh dán");
    } catch {
      datLoi("Không đọc được bộ nhớ tạm bằng nút này — bấm Ctrl+V trong hộp thoại để dán ảnh.");
    }
  };

  useEffect(() => {
    const dan = (e: ClipboardEvent) => {
      const ds = [...(e.clipboardData?.items ?? [])].filter((i) => i.type.startsWith("image/")).map((i) => i.getAsFile()!).filter(Boolean);
      if (ds.length) (e.preventDefault(), void them(ds, "Ảnh dán"));
    };
    window.addEventListener("paste", dan);
    return () => window.removeEventListener("paste", dan);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => anh.forEach((a) => URL.revokeObjectURL(a.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const loiCh = kiemCauHinh(ch);
  const [trangThai, datTrangThai] = useState<string | null>(null);
  const [goiYOcr, datGoiYOcr] = useState(false);
  // Máy chủ AI quá tải (HTTP 503 "high demand") thường hết sau ít giây–ít phút: tự thử lại giãn cách, bấm Hủy để dừng.
  const CHO_THU_LAI = [10, 25, 45];
  const cho = (giay: number, tinHieu: AbortSignal, lan: number) =>
    new Promise<void>((ok, loi) => {
      let con = giay;
      const tick = () => {
        if (tinHieu.aborted) return loi(new DOMException("Đã hủy", "AbortError"));
        if (con <= 0) return ok();
        datTrangThai(`Máy chủ AI đang quá tải — tự thử lại lần ${lan + 1}/${CHO_THU_LAI.length + 1} sau ${con} giây… (Hủy để dừng)`);
        con--;
        setTimeout(tick, 1000);
      };
      tick();
    });
  const chay = async () => {
    datDang(true);
    datLoi(null);
    datKq(null);
    datGoiYOcr(false);
    huy.current = new AbortController();
    const tinHieu = huy.current.signal;
    try {
      luuCauHinhAi(ch);
      for (let lan = 0; ; lan++) {
        try {
          datTrangThai(lan ? `Đang thử lại lần ${lan + 1}/${CHO_THU_LAI.length + 1}…` : null);
          datKq(await bocTachToaDo(anh, ch, tinHieu));
          break;
        } catch (e) {
          const tl = thongDiepLoi(e);
          if ((e as Error).name === "AbortError" || !laLoiTamThoi(tl) || lan >= CHO_THU_LAI.length) throw e;
          await cho(CHO_THU_LAI[lan]!, tinHieu, lan + 1);
        }
      }
    } catch (e) {
      const tl = thongDiepLoi(e);
      datLoi((e as Error).name === "AbortError" ? "Đã hủy." : laLoiTamThoi(tl) ? `Máy chủ AI vẫn quá tải sau ${CHO_THU_LAI.length + 1} lần thử — thử lại sau ít phút, đổi cách gọi AI, hoặc đọc bằng OCR trong máy. (${tl.slice(0, 160)})` : tl);
      if ((e as Error).name !== "AbortError") datGoiYOcr(true);
    } finally {
      datTrangThai(null);
      datDang(false);
    }
  };
  /** Dự phòng không cần mạng: nhận dạng chữ Tesseract (tiếng Việt) ngay trong máy, ghép các ảnh theo thứ tự. */
  const docOcr = async () => {
    datDang(true);
    datLoi(null);
    try {
      const { createWorker, OEM } = await import("tesseract.js");
      const goc = new URL("./ocr/", document.baseURI).href;
      const w = await createWorker("vie", OEM.LSTM_ONLY, {
        workerPath: `${goc}worker.min.js`, corePath: goc.replace(/\/$/, ""), langPath: goc.replace(/\/$/, ""), gzip: true, workerBlobURL: false, cacheMethod: "none",
        logger: (m: { status: string; progress: number }) => datTrangThai(`OCR trong máy: ${m.status} ${(m.progress * 100).toFixed(0)}%`),
      });
      const bang: string[][] = [["Tên điểm", "X", "Y"]];
      let boQua = 0;
      for (const [i, a] of anh.entries()) {
        datTrangThai(`OCR trong máy: ảnh ${i + 1}/${anh.length}…`);
        const r = await w.recognize(a.url);
        const b = bangTuOcr(r.data.text);
        bang.push(...(b.bang.slice(1) as string[][]));
        boQua += b.soDongBoQua;
      }
      await w.terminate();
      if (bang.length < 2) throw new Error("OCR không tìm thấy dòng nào có số tọa độ — chụp ảnh rõ hơn (phóng to bảng trước khi chụp).");
      p.onBang(bang, `Nhận dạng chữ trong máy (Tesseract, tiếng Việt) từ ${anh.length} ảnh — ${bang.length - 1} dòng có số, bỏ ${boQua} dòng.\nOCR dễ đọc sai chữ số (dấu phẩy, số 1/7, 0/8): PHẢI đối chiếu từng dòng với ảnh gốc trước khi dùng.`, "Tọa độ từ ảnh (OCR)");
    } catch (e) {
      datLoi(`Lỗi OCR: ${thongDiepLoi(e)}`);
    } finally {
      datTrangThai(null);
      datDang(false);
    }
  };
  const tiep = () => {
    if (!kq) return;
    const ghi = [
      `Bóc tách bằng AI (${kq.nguon}) từ ${anh.length} ảnh — số liệu chép nguyên văn, cần đối chiếu với ảnh gốc trước khi dùng.`,
      kq.tieuDe && `Tiêu đề trên ảnh: ${kq.tieuDe}`,
      kq.heToaDo && `Hệ tọa độ ghi trên ảnh: "${kq.heToaDo}" — phần mềm không tự áp; chọn hệ (kinh tuyến trục, múi chiếu) ở bước này.`,
      kq.ghiChu && `Ghi chú của AI: ${kq.ghiChu}`,
      ...kq.canhBao,
    ].filter(Boolean).join("\n");
    p.onBang(bangTuKetQua(kq), ghi, kq.tieuDe || "Tọa độ từ ảnh (AI)");
  };
  const o = (k: keyof CauHinhAi, nhan: string, kieu = "text", goiY = "") => (
    <label>{nhan}<input type={kieu} value={ch[k] as string} placeholder={goiY} onChange={(e) => datCh({ ...ch, [k]: e.target.value })} autoComplete="off" spellCheck={false} data-truong={`ai-${k}`} /></label>
  );

  return (
    <Hop tieuDe="Tọa độ từ ảnh (AI)" rong={940} onDong={() => (huy.current?.abort(), p.onDong())}
      chan={<>
        {trangThai && <span className="chu-phu" data-trang-thai="ai"><span className="quay" aria-hidden /> {trangThai}</span>}
        {loi && <span className="loi" data-loi="ai">{loi}</span>}
        {goiYOcr && !dang && anh.length > 0 && <button onClick={() => void docOcr()} data-nut="ai-ocr" title="Không cần mạng; độ chính xác thấp hơn AI — phải soát lại">Đọc bằng OCR trong máy</button>}
        <button onClick={() => (huy.current?.abort(), p.onDong())}>Đóng</button>
        {dang && <button onClick={() => huy.current?.abort()}>Hủy</button>}
        {!kq ? (
          <button className="chinh" disabled={!anh.length || dang || !!loiCh} onClick={() => void chay()} data-nut="ai-boc-tach" title={loiCh ?? ""}>{dang ? "AI đang đọc ảnh…" : "Bóc tách bằng AI"}</button>
        ) : (
          <button className="chinh" disabled={!kq.diem.length} onClick={tiep} data-nut="ai-tiep">Tiếp: chọn hệ, dựng vùng →</button>
        )}
      </>}>
      <div className="luoi-2 ai-toa-do" onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), e.stopPropagation(), void them([...e.dataTransfer.files], "Ảnh"))}>
        <div className="cot">
          <fieldset>
            <legend>Ảnh bảng tọa độ ({anh.length}) — thêm được nhiều ảnh</legend>
            <p className="chu-phu">Chụp màn hình vùng bảng tọa độ rồi bấm <b>Ctrl+V</b> ở đây — mỗi lần dán thêm một ảnh. Bảng dài (nhiều trang) thì chụp từng phần, dán lần lượt theo thứ tự; AI ghép nối tiếp các ảnh. Cũng có thể chọn nhiều tệp một lúc hoặc kéo thả.</p>
            <div className="hang-nut">
              <button className="nho" onClick={() => void danTuBoNho()} data-nut="ai-dan">Dán ảnh từ bộ nhớ tạm</button>
              <label className="nut-tep">Chọn ảnh (nhiều tệp)…<input type="file" accept="image/*" multiple onChange={(e) => (void them([...(e.target.files ?? [])], "Ảnh"), (e.target.value = ""))} data-truong="ai-anh" /></label>
              {anh.length > 1 && <button className="nho" onClick={() => (anh.forEach((a) => URL.revokeObjectURL(a.url)), datAnh([]), datKq(null))}>Bỏ hết ảnh</button>}
            </div>
            <div className="ds-anh">
              {anh.map((a, i) => (
                <figure key={a.url}>
                  <img src={a.url} alt={a.ten} />
                  <figcaption>{i + 1}. {a.ten}
                    {anh.length > 1 && <button className="nho" disabled={i === 0} onClick={() => (datAnh(doiCho(anh, i, i - 1)), datKq(null))} aria-label={`Đưa ảnh ${i + 1} lên trước`} title="Lên trước">↑</button>}
                    {anh.length > 1 && <button className="nho" disabled={i === anh.length - 1} onClick={() => (datAnh(doiCho(anh, i, i + 1)), datKq(null))} aria-label={`Đưa ảnh ${i + 1} xuống sau`} title="Xuống sau">↓</button>}
                    <button className="nho" onClick={() => (URL.revokeObjectURL(a.url), datAnh(anh.filter((x) => x !== a)), datKq(null))} aria-label={`Bỏ ảnh ${i + 1}`}>×</button></figcaption>
                </figure>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="cot">
          <details open={moCaiDat} onToggle={(e) => datMoCaiDat((e.target as HTMLDetailsElement).open)}>
            <summary>Cài đặt AI: {TEN_CACH[ch.cach].split(" (")[0]!.split(" —")[0]} {loiCh ? "— chưa đủ" : ""}</summary>
            {(Object.keys(TEN_CACH) as CachGoiAi[]).map((k) => (
              <label key={k} className="chk"><input type="radio" name="cach-ai" checked={ch.cach === k} onChange={() => datCh({ ...ch, cach: k })} data-truong={`ai-cach-${k}`} disabled={k === "cloudflare" && !laBanCai()} /> {TEN_CACH[k]}</label>
            ))}
            {ch.cach === "may-chu" && <>
              {o("urlMayChu", "URL Web App", "url", "https://script.google.com/macros/s/…/exec")}
              {o("maTruyCap", "Mã truy cập", "password")}
              <label>Nhà cung cấp<select value={ch.nhaCungCapMayChu} onChange={(e) => datCh({ ...ch, nhaCungCapMayChu: e.target.value as "gemini" })}>
                <option value="gemini">Gemini (GEMINI_API_KEY)</option><option value="cloudflare">Cloudflare Workers AI (CF_ACCOUNT_ID, CF_API_TOKEN)</option>
              </select></label>
              {ch.nhaCungCapMayChu === "cloudflare" && <small className="canh-bao">Máy chủ Apps Script (v3.5) chuyển phần đọc ẢNH cho Gemini — cần GEMINI_API_KEY trên máy chủ.</small>}
            </>}
            {ch.cach === "gemini" && <>{o("khoaGemini", "Khóa API Gemini", "password")}{o("modelGemini", "Model", "text", "gemini-3.5-flash")}</>}
            {ch.cach === "cloudflare" && <>{o("cfTaiKhoan", "Account ID")}{o("cfKhoa", "API Token", "password")}{o("cfModel", "Model thị giác", "text", "@cf/meta/llama-4-scout-17b-16e-instruct")}</>}
            <small>Khóa/mã lưu trên máy này (bộ nhớ cục bộ của ứng dụng), không ghi vào tệp dự án. {loiCh && <b className="canh-bao">{loiCh}</b>}</small>
          </details>
          <p className="chu-phu canh-bao">Khi bấm "Bóc tách", ảnh được gửi tới {ch.cach === "cloudflare" ? "Cloudflare" : "Google (Gemini)"}{ch.cach === "may-chu" ? " qua máy chủ Apps Script" : ""}. Chỉ dùng ảnh bảng tọa độ, không gửi ảnh có thông tin cá nhân.</p>
          {kq && (
            <div data-ket-qua="ai">
              <p className="chu-phu">Đọc được <b>{kq.diem.length}</b> điểm — {kq.nguon}.{kq.tieuDe && <> Tiêu đề: <i>{kq.tieuDe}</i>.</>}{kq.heToaDo && <> Hệ ghi trên ảnh: <b>{kq.heToaDo}</b> (chỉ tham khảo, chọn hệ ở bước sau).</>}</p>
              {kq.canhBao.map((c) => <p key={c} className="canh-bao">{c}</p>)}
              {kq.ghiChu && <p className="chu-phu">AI ghi chú: {kq.ghiChu}</p>}
              <div className="rung-cuon"><table className="bang" data-bang="ai-diem"><thead><tr><th>STT</th><th>X</th><th>Y</th></tr></thead>
                <tbody>{kq.diem.map((d, i) => <tr key={i}><td>{d.stt}</td><td>{d.x}</td><td>{d.y}</td></tr>)}</tbody></table></div>
            </div>
          )}
        </div>
      </div>
    </Hop>
  );
}
