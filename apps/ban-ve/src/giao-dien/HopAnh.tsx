/**
 * Ảnh (PNG/JPG/TIFF/GeoTIFF, ảnh quét bản đồ, ảnh chụp bảng tọa độ):
 * - Đã có thông tin nắn (GeoTIFF, world file, TAB ảnh MapInfo): dùng nguyên; khai báo hệ nếu tệp không ghi.
 * - Chưa có: người dùng bấm điểm trên ảnh và nhập tọa độ thực của từng điểm khống chế (≥ 2 điểm Helmert, ≥ 3 điểm affine),
 *   xem số dư và RMSE trước khi tạo lớp. Phần mềm không tự đoán vị trí ảnh.
 * - Ảnh chụp có GPS (EXIF): tạo điểm vị trí chụp (WGS-84) — không phải nắn ảnh.
 * - Ảnh chụp bảng tọa độ: nhận dạng chữ (Tesseract, tiếng Việt, chạy trên máy) → hộp nhập bảng để soát lại.
 */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { useEffect, useMemo, useRef, useState } from "react";
import { bangTuOcr, docGeoTiff, docGpsExif, nanAnh, type Affine, type DiemKhongChe, type KetQuaNan } from "../loi/nhap/anh";
import type { O } from "../loi/nhap/bang";
import { tenHe, type HeToaDo } from "../loi/he-toa-do";
import { taoId, taoLop, type LopDuLieu } from "../loi/kieu";
import { ChonHe } from "./ChonHe";
import { Hop } from "./Hop";

export interface ThietLapAnh {
  affine?: Affine;
  he?: HeToaDo | null;
  diem?: DiemKhongChe[];
  ghiChu?: string[];
}

interface Props {
  tenTep: string;
  u8: Uint8Array;
  mime: string;
  thietLap?: ThietLapAnh;
  thuTuLop: number;
  heGoiY: HeToaDo | null;
  onXong(ds: LopDuLieu[]): void;
  onBang(bang: O[][], ghiChu: string): void;
  onDong(): void;
}

const CANH_TOI_DA = 8192;

async function giaiMaAnh(u8: Uint8Array, mime: string): Promise<{ canvas: HTMLCanvasElement; rongGoc: number; caoGoc: number }> {
  let rong: number, cao: number, ve: (ctx: CanvasRenderingContext2D, k: number) => void;
  if (mime === "image/tiff") {
    const { fromArrayBuffer } = await import("geotiff");
    const img = await (await fromArrayBuffer(u8.slice().buffer)).getImage();
    rong = img.getWidth();
    cao = img.getHeight();
    const k0 = Math.min(1, CANH_TOI_DA / Math.max(rong, cao));
    const [w, h] = [Math.round(rong * k0), Math.round(cao * k0)];
    const rgb = (await img.readRGB({ width: w, height: h, interleave: true })) as unknown as Uint8Array;
    ve = (ctx) => {
      const d = ctx.createImageData(w, h);
      for (let i = 0, j = 0; i < w * h; i++, j += 3) {
        d.data[i * 4] = rgb[j]!;
        d.data[i * 4 + 1] = rgb[j + 1]!;
        d.data[i * 4 + 2] = rgb[j + 2]!;
        d.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(d, 0, 0);
    };
  } else {
    const bm = await createImageBitmap(new Blob([u8 as Uint8Array<ArrayBuffer>], { type: mime }));
    rong = bm.width;
    cao = bm.height;
    ve = (ctx, k) => ctx.drawImage(bm, 0, 0, rong * k, cao * k);
  }
  const k = Math.min(1, CANH_TOI_DA / Math.max(rong, cao));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(rong * k);
  canvas.height = Math.round(cao * k);
  ve(canvas.getContext("2d")!, k);
  return { canvas, rongGoc: rong, caoGoc: cao };
}

export function HopAnh(p: Props) {
  const [anh, datAnh] = useState<{ canvas: HTMLCanvasElement; rongGoc: number; caoGoc: number } | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [affineSan, datAffineSan] = useState<Affine | null>(p.thietLap?.affine ?? null);
  const [he, datHe] = useState<HeToaDo | null>(p.thietLap?.he ?? p.heGoiY);
  const [ghiChu, datGhiChu] = useState<string[]>(p.thietLap?.ghiChu ?? []);
  const [gps, datGps] = useState<Awaited<ReturnType<typeof docGpsExif>>>(null);
  const [diem, datDiem] = useState<(DiemKhongChe & { eS: string; nS: string })[]>(() => (p.thietLap?.diem ?? []).map((d) => ({ ...d, eS: String(d.thuc[0]), nS: String(d.thuc[1]) })));
  const [pp, datPp] = useState<"helmert" | "affine">((p.thietLap?.diem?.length ?? 0) >= 3 ? "affine" : "helmert");
  const [cheDo, datCheDo] = useState<"nan" | "ocr">("nan");
  const [ocr, datOcr] = useState<string | null>(null);
  const [dangHe, datHeCho] = useState(0);
  const khung = useRef<HTMLDivElement>(null);
  const [zoom, datZoom] = useState(1);

  useEffect(() => {
    let huy = false;
    (async () => {
      try {
        const a = await giaiMaAnh(p.u8, p.mime);
        if (huy) return;
        datAnh(a);
        datZoom(Math.min(1, 640 / a.canvas.width));
        if (p.mime === "image/tiff" && !p.thietLap?.affine) {
          const g = await docGeoTiff(p.u8);
          if (g.affine) {
            datAffineSan(g.affine);
            if (g.he) datHe(g.he);
            datHeCho((x) => x + 1);
          }
          datGhiChu(g.ghiChu);
        }
        if (p.mime === "image/jpeg" || p.mime === "image/tiff") datGps(await docGpsExif(p.u8).catch(() => null));
      } catch (e) {
        datLoi(`Không đọc được ảnh: ${thongDiepLoi(e)}`);
      }
    })();
    return () => {
      huy = true;
    };
  }, [p.u8, p.mime, p.thietLap?.affine]);

  const k = anh ? anh.canvas.width / anh.rongGoc : 1;
  const hopLe = diem.filter((d) => Number.isFinite(Number(d.eS.replace(",", "."))) && d.eS.trim() && Number.isFinite(Number(d.nS.replace(",", "."))) && d.nS.trim());
  const nan = useMemo((): KetQuaNan | string | null => {
    if (affineSan) return null;
    const ds = hopLe.map((d) => ({ ...d, thuc: [Number(d.eS.replace(",", ".")), Number(d.nS.replace(",", "."))] as [number, number] }));
    if (ds.length < (pp === "helmert" ? 2 : 3)) return `Cần ít nhất ${pp === "helmert" ? 2 : 3} điểm khống chế có đủ tọa độ (hiện có ${ds.length}).`;
    try {
      return nanAnh(ds, pp);
    } catch (e) {
      return thongDiepLoi(e);
    }
  }, [hopLe, pp, affineSan]);
  const affine = affineSan ?? (nan && typeof nan !== "string" ? nan.affine : null);

  const bamAnh = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (affineSan || cheDo !== "nan") return;
    const r = e.currentTarget.getBoundingClientRect();
    const c = ((e.clientX - r.left) / r.width) * anh!.canvas.width / k;
    const h = ((e.clientY - r.top) / r.height) * anh!.canvas.height / k;
    datDiem([...diem, { id: taoId("dkc"), anh: [c, h], thuc: [NaN, NaN], ten: `Điểm ${diem.length + 1}`, eS: "", nS: "" }]);
  };

  const veRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = veRef.current;
    if (!cv || !anh) return;
    cv.width = anh.canvas.width;
    cv.height = anh.canvas.height;
    const ctx = cv.getContext("2d")!;
    ctx.drawImage(anh.canvas, 0, 0);
    const r = Math.max(6, anh.canvas.width / 150);
    ctx.lineWidth = Math.max(2, r / 3);
    ctx.font = `${r * 2}px sans-serif`;
    diem.forEach((d) => {
      const [x, y] = [d.anh[0] * k, d.anh[1] * k];
      ctx.strokeStyle = "#ff1744";
      ctx.beginPath();
      ctx.moveTo(x - r * 2, y);
      ctx.lineTo(x + r * 2, y);
      ctx.moveTo(x, y - r * 2);
      ctx.lineTo(x, y + r * 2);
      ctx.stroke();
      ctx.fillStyle = "#ff1744";
      ctx.fillText(d.ten ?? "", x + r, y - r);
    });
  }, [anh, diem, k]);

  const taoLopAnh = () => {
    if (!anh || !affine) return;
    const a: Affine = [affine[0] / k, affine[1] / k, affine[2], affine[3] / k, affine[4] / k, affine[5]];
    const lop = taoLop(p.tenTep.replace(/\.[^.]+$/, ""), p.mime === "image/tiff" && affineSan ? "geotiff" : "anh", he, [], p.thuTuLop);
    lop.tenTep = p.tenTep;
    lop.anh = { dataUrl: anh.canvas.toDataURL(p.mime === "image/png" ? "image/png" : "image/jpeg", 0.92), rong: anh.canvas.width, cao: anh.canvas.height, affine: a };
    lop.kieu = { ...lop.kieu, doDuc: 0.85 };
    lop.canhBao = [
      affineSan ? "Nắn theo thông tin trong tệp (GeoTIFF / world file / TAB)." : `Nắn ${pp === "helmert" ? "Helmert 4 tham số" : "affine 6 tham số"} từ ${hopLe.length} điểm khống chế; RMSE ${typeof nan === "object" && nan ? nan.rmse.toFixed(3) : "?"} (đơn vị hệ thực).`,
      ...(k < 1 ? [`Ảnh hiển thị thu nhỏ còn ${anh.canvas.width}×${anh.canvas.height} px (gốc ${anh.rongGoc}×${anh.caoGoc}); phép nắn đã quy đổi theo tỷ lệ.`] : []),
      ...ghiChu,
    ];
    const ds: LopDuLieu[] = [lop];
    if (!affineSan && hopLe.length) {
      const l2 = taoLop(`${lop.ten} · điểm khống chế`, "anh", he, hopLe.map((d) => ({ id: taoId(), loai: "diem" as const, toaDo: [[Number(d.eS.replace(",", ".")), Number(d.nS.replace(",", "."))]], nhan: d.ten, thuocTinh: { ten: d.ten ?? "", cot_anh: +d.anh[0].toFixed(2), hang_anh: +d.anh[1].toFixed(2) } })), p.thuTuLop + 1);
      ds.push(l2);
    }
    p.onXong(ds);
  };

  const taoDiemGps = () => {
    if (!gps) return;
    const l = taoLop(`${p.tenTep} · vị trí chụp`, "anh", { loai: "WGS84" }, [{ id: taoId(), loai: "diem", toaDo: [[gps.lon, gps.lat]], nhan: p.tenTep, thuocTinh: { tep: p.tenTep, ...(gps.doCao !== undefined ? { do_cao: gps.doCao } : {}), ...(gps.thoiGian ? { thoi_gian: gps.thoiGian } : {}) } }], p.thuTuLop);
    l.canhBao = ["Vị trí GPS ghi trong EXIF của ảnh (WGS-84) — độ chính xác phụ thuộc thiết bị chụp, thường vài mét đến vài chục mét."];
    p.onXong([l]);
  };

  const chayOcr = async () => {
    if (!anh) return;
    datOcr("Đang nạp bộ nhận dạng chữ (lần đầu vài giây)…");
    try {
      const { createWorker, OEM } = await import("tesseract.js");
      const goc = new URL("./ocr/", document.baseURI).href;
      const w = await createWorker("vie", OEM.LSTM_ONLY, {
        workerPath: `${goc}worker.min.js`, corePath: goc.replace(/\/$/, ""), langPath: goc.replace(/\/$/, ""), gzip: true, workerBlobURL: false, cacheMethod: "none",
        logger: (m: { status: string; progress: number }) => datOcr(`${m.status} ${(m.progress * 100).toFixed(0)}%`),
      });
      const r = await w.recognize(anh.canvas);
      await w.terminate();
      const b = bangTuOcr(r.data.text);
      if (!b.bang.length) return datOcr("Không tìm thấy dòng nào có số tọa độ trong ảnh.");
      p.onBang(b.bang, `Nhận dạng chữ từ ảnh "${p.tenTep}" (Tesseract, tiếng Việt) — ${b.bang.length} dòng có số, bỏ ${b.soDongBoQua} dòng. PHẢI đối chiếu lại với ảnh gốc trước khi dùng.`);
    } catch (e) {
      datOcr(`Lỗi nhận dạng: ${thongDiepLoi(e)}`);
    }
  };

  return (
    <Hop tieuDe={`Ảnh — ${p.tenTep}`} rong={1150} onDong={p.onDong}
      chan={<>
        {cheDo === "nan" && typeof nan === "string" && !affineSan && <span className="canh-bao">{nan}</span>}
        <button onClick={p.onDong}>Hủy</button>
        {gps && <button onClick={taoDiemGps}>Tạo điểm vị trí chụp (GPS)</button>}
        {cheDo === "nan" && <button className="chinh" disabled={!affine || !he} onClick={taoLopAnh} title={!he ? "Khai báo hệ tọa độ của tọa độ khống chế" : ""} data-nut="tao-lop-anh">Đặt ảnh lên bản đồ</button>}
      </>}>
      <div className="tab-nho">
        <button className={cheDo === "nan" ? "chon" : ""} onClick={() => datCheDo("nan")}>Nắn ảnh bản đồ</button>
        <button className={cheDo === "ocr" ? "chon" : ""} onClick={() => datCheDo("ocr")}>Đọc bảng tọa độ trong ảnh</button>
      </div>
      {loi && <div className="loi">{loi}</div>}
      <div className="luoi-anh">
        <div className="khung-anh" ref={khung}>
          {!anh && !loi && <div className="tt">Đang giải mã ảnh…</div>}
          {anh && (
            <>
              <div className="thanh-nho">
                <button className="nho" onClick={() => datZoom(zoom / 1.5)}>−</button>
                <span>{Math.round(zoom * 100)}%</span>
                <button className="nho" onClick={() => datZoom(zoom * 1.5)}>+</button>
                <span className="tt">{anh.rongGoc}×{anh.caoGoc} px{!affineSan && cheDo === "nan" ? " — bấm vào ảnh để thêm điểm khống chế" : ""}</span>
              </div>
              <div className="cuon">
                <canvas ref={veRef} onClick={bamAnh} style={{ width: anh.canvas.width * zoom, height: anh.canvas.height * zoom, cursor: affineSan || cheDo !== "nan" ? "default" : "crosshair" }} />
              </div>
            </>
          )}
        </div>
        <div className="cot">
          {cheDo === "ocr" ? (
            <>
              <p className="tt">Nhận dạng chữ chạy trên máy (Tesseract, dữ liệu tiếng Việt) — không gửi ảnh ra ngoài. Kết quả chỉ là bản nháp: chuyển sang hộp nhập bảng để chọn cột X/Y và đối chiếu từng số với ảnh.</p>
              <button className="chinh" onClick={() => void chayOcr()} disabled={!anh}>Nhận dạng bảng tọa độ</button>
              {ocr && <div className="tt">{ocr}</div>}
            </>
          ) : affineSan ? (
            <>
              <p className="tt">Ảnh đã có thông tin nắn trong tệp: cỡ điểm ảnh {Math.hypot(affineSan[0], affineSan[3]).toPrecision(6)} × {Math.hypot(affineSan[1], affineSan[4]).toPrecision(6)}; góc trên trái ({affineSan[2].toFixed(3)}; {affineSan[5].toFixed(3)}).</p>
              <ChonHe key={`he-${dangHe}`} giaTri={he} onDoi={datHe} nhan="Hệ tọa độ của ảnh" />
              {ghiChu.map((g, i) => <div key={i} className="tt">{g}</div>)}
              <button className="nho" onClick={() => datAffineSan(null)}>Bỏ thông tin nắn sẵn, tự nắn bằng điểm khống chế</button>
            </>
          ) : (
            <>
              <ChonHe giaTri={he} onDoi={datHe} nhan="Hệ tọa độ của điểm khống chế" />
              <label>
                Phương pháp
                <select value={pp} onChange={(e) => datPp(e.target.value as "helmert" | "affine")}>
                  <option value="helmert">Helmert 4 tham số (dịch, xoay, tỷ lệ đều) — ≥ 2 điểm</option>
                  <option value="affine">Affine 6 tham số (tỷ lệ, xiên khác nhau theo trục) — ≥ 3 điểm</option>
                </select>
              </label>
              <table className="bang-nho">
                <thead><tr><th>Tên</th><th>Cột, hàng (px)</th><th>Đông / Y</th><th>Bắc / X</th><th>Số dư</th><th /></tr></thead>
                <tbody>
                  {diem.map((d, i) => {
                    const sd = typeof nan === "object" && nan ? nan.soDu.find((s) => s.id === d.id) : undefined;
                    const sua = (o: Partial<typeof d>) => datDiem(diem.map((x, j) => (j === i ? { ...x, ...o } : x)));
                    return (
                      <tr key={d.id}>
                        <td><input value={d.ten ?? ""} onChange={(e) => sua({ ten: e.target.value })} className="so-nho" /></td>
                        <td>{d.anh[0].toFixed(1)}, {d.anh[1].toFixed(1)}</td>
                        <td><input value={d.eS} onChange={(e) => sua({ eS: e.target.value })} placeholder={he?.loai === "WGS84" ? "kinh độ" : "Y (Đông)"} /></td>
                        <td><input value={d.nS} onChange={(e) => sua({ nS: e.target.value })} placeholder={he?.loai === "WGS84" ? "vĩ độ" : "X (Bắc)"} /></td>
                        <td className={sd && nan && typeof nan === "object" && sd.d > 3 * Math.max(nan.rmse, 1e-9) ? "loi" : ""}>{sd ? sd.d.toFixed(3) : "—"}</td>
                        <td><button className="nho" onClick={() => datDiem(diem.filter((_, j) => j !== i))} aria-label="Xóa điểm">×</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {typeof nan === "object" && nan && (
                <div className="tt">RMSE {nan.rmse.toFixed(4)} · bậc tự do {nan.bacTuDo}{nan.bacTuDo === 0 ? " (vừa đủ điểm — không kiểm tra được sai số, nên thêm điểm)" : ""} · hệ {tenHe(he)}</div>
              )}
            </>
          )}
        </div>
      </div>
    </Hop>
  );
}
