/** Nút và khung "Tải xuống gần đây": sau khi xuất tệp hiện tên, nơi lưu, mở tệp, mở thư mục — như trình duyệt. */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { useEffect, useRef, useState } from "react";
import { chuCo, chuLuc, docNhatKyTai, luuNhatKyTai, SU_KIEN_TAI, type TepDaTai } from "../loi/nhat-ky-tai";
import { docCaiDat } from "../loi/cai-dat";
import { laBanCai, moDuoc, moTepDaLuu } from "../tai-xuong";
import { BieuTuong } from "./BieuTuong";

const thuMucCua = (p: string) => p.replace(/[\\/][^\\/]*$/, "") || p;

export function TaiXuongGanDay() {
  const [ds, datDs] = useState<TepDaTai[]>(docNhatKyTai);
  const [mo, datMo] = useState(false);
  const [loi, datLoi] = useState<{ id: string; s: string } | null>(null);
  const goc = useRef<HTMLDivElement>(null);
  const hen = useRef(0);
  const dongSau = (ms: number) => {
    clearTimeout(hen.current);
    hen.current = window.setTimeout(() => datMo(false), ms);
  };
  useEffect(() => {
    const f = (e: Event) => {
      datDs(docNhatKyTai());
      if ((e as CustomEvent<boolean>).detail && docCaiDat().hienTaiXuong) {
        datLoi(null);
        datMo(true);
        dongSau(12_000);
      }
    };
    window.addEventListener(SU_KIEN_TAI, f);
    return () => (window.removeEventListener(SU_KIEN_TAI, f), clearTimeout(hen.current));
  }, []);
  useEffect(() => {
    if (!mo) return;
    const ngoai = (e: PointerEvent) => !goc.current?.contains(e.target as Node) && datMo(false);
    const phim = (e: KeyboardEvent) => e.key === "Escape" && datMo(false);
    window.addEventListener("pointerdown", ngoai);
    window.addEventListener("keydown", phim);
    return () => (window.removeEventListener("pointerdown", ngoai), window.removeEventListener("keydown", phim));
  }, [mo]);
  const chay = async (t: TepDaTai, cach: "tep" | "thu-muc") => {
    clearTimeout(hen.current);
    datLoi(null);
    try {
      await moTepDaLuu(t.noi!, cach);
    } catch (e) {
      datLoi({ id: t.id, s: thongDiepLoi(e) });
    }
  };
  const cai = laBanCai();
  return (
    <div className="tai-xuong" ref={goc} onPointerEnter={() => clearTimeout(hen.current)}>
      <button className={`nut-phu${mo ? " chon" : ""}`} onClick={() => (clearTimeout(hen.current), datMo(!mo))} title="Tải xuống gần đây" aria-label="Tải xuống gần đây" aria-expanded={mo} data-nut="tai-xuong"><BieuTuong ten="taiVe" co={18} /></button>
      {mo && (
        <div className="khung-tai" role="dialog" aria-label="Tải xuống gần đây" data-khung="tai-xuong">
          <div className="dau"><b>Tải xuống gần đây</b><button className="dong" onClick={() => datMo(false)} aria-label="Đóng">×</button></div>
          {!ds.length && <p className="trong tt">Chưa xuất tệp nào. Tệp xuất ra (CAD, KMZ, Excel, PDF…) sẽ hiện ở đây kèm nơi lưu.</p>}
          <ul>
            {ds.map((t) => {
              const duoi = t.soTep ? "" : (/\.([a-z0-9]{1,8})$/i.exec(t.ten)?.[1] ?? "").toLowerCase();
              return (
                <li key={t.id} data-tep-tai={t.ten}>
                  <span className={`loai-tep l-${duoi || "tm"}`} aria-hidden>{duoi ? duoi.slice(0, 4).toUpperCase() : <BieuTuong ten="moTep" co={18} />}</span>
                  <div className="tin">
                    {cai && t.noi && moDuoc(t.ten) && !t.soTep
                      ? <button className="ten-tep" onClick={() => void chay(t, "tep")} title="Mở tệp">{t.ten}</button>
                      : <span className="ten-tep" title={t.ten}>{t.ten}</span>}
                    <small className="noi" title={t.noi ?? undefined}>{t.noi ? (t.soTep ? t.noi : thuMucCua(t.noi)) : "Nơi lưu: thư mục đã chọn, hoặc thư mục tải xuống của trình duyệt"}</small>
                    <small>{t.soTep ? `${t.soTep} tệp · ` : ""}{chuCo(t.co)} · {chuLuc(t.luc)}</small>
                    {loi?.id === t.id && <small className="loi">{loi.s}</small>}
                  </div>
                  {cai && t.noi && <button className="nut-vuong" onClick={() => void chay(t, "thu-muc")} title="Mở thư mục chứa tệp" aria-label={`Mở thư mục chứa ${t.ten}`} data-nut="mo-thu-muc"><BieuTuong ten="moTep" co={17} /></button>}
                </li>
              );
            })}
          </ul>
          {ds.length > 0 && <div className="chan"><button className="nho" onClick={() => luuNhatKyTai([])} data-nut="xoa-nhat-ky-tai" title="Chỉ xóa danh sách, không xóa tệp">Xóa danh sách</button><small className="tt">Không xóa tệp đã lưu</small></div>}
        </div>
      )}
    </div>
  );
}
