/**
 * Tọa độ từ ảnh bằng AI: chọn/dán (Ctrl+V)/kéo thả một hoặc nhiều ảnh bảng tọa độ → AI chép số → xem lại →
 * chuyển sang hộp "Nhập bảng tọa độ" (chọn thứ tự trục, hệ tọa độ, kiểu hình — mặc định điểm + vùng khép kín).
 */
import { useEffect, useRef, useState } from "react";
import { anhTuTep, bocTachToaDo, docCauHinhAi, kiemCauHinh, luuCauHinhAi } from "../loi/ai/goi-ai";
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
  const chay = async () => {
    datDang(true);
    datLoi(null);
    datKq(null);
    huy.current = new AbortController();
    try {
      luuCauHinhAi(ch);
      datKq(await bocTachToaDo(anh, ch, huy.current.signal));
    } catch (e) {
      datLoi((e as Error).name === "AbortError" ? "Đã hủy." : thongDiepLoi(e));
    } finally {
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
        {loi && <span className="loi" data-loi="ai">{loi}</span>}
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
            <legend>Ảnh bảng tọa độ ({anh.length})</legend>
            <p className="chu-phu">Chụp màn hình vùng bảng tọa độ rồi bấm <b>Ctrl+V</b> ở đây, hoặc chọn/kéo thả tệp ảnh. Bảng dài chụp nhiều ảnh: thêm theo thứ tự, AI ghép nối tiếp.</p>
            <label className="nut-tep">Chọn ảnh…<input type="file" accept="image/*" multiple onChange={(e) => (void them([...(e.target.files ?? [])], "Ảnh"), (e.target.value = ""))} data-truong="ai-anh" /></label>
            <div className="ds-anh">
              {anh.map((a, i) => (
                <figure key={a.url}>
                  <img src={a.url} alt={a.ten} />
                  <figcaption>{i + 1}. {a.ten} <button className="nho" onClick={() => (URL.revokeObjectURL(a.url), datAnh(anh.filter((x) => x !== a)), datKq(null))} aria-label={`Bỏ ảnh ${i + 1}`}>×</button></figcaption>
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
