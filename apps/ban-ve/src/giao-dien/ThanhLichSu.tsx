/**
 * Thanh trượt mốc ảnh vệ tinh lịch sử (như "Historical Imagery" của Google Earth Pro), nguồn Esri World Imagery Wayback.
 * Mặc định chỉ hiện các mốc có ảnh THAY ĐỔI tại tâm khung nhìn (dò bằng tilemap); có thể hiện tất cả mốc phát hành.
 * Mỗi mốc ghi: ngày phát hành của Esri và — khi tra được — ngày chụp thật, nguồn ảnh, độ phân giải tại tâm khung nhìn.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { mocCoThayDoi, ngayVn, taiMocWayback, thongTinChup, type MocWayback, type ThongTinChup } from "../loi/nen/wayback";
import { thongDiepLoi } from "../loi/thong-diep-loi";

interface Props {
  /** tâm khung nhìn hiện tại */
  tamNhin(): { lon: number; lat: number; z: number };
  chon: MocWayback | null;
  onChon(m: MocWayback | null): void;
  onDong(): void;
}

export function ThanhLichSu(p: Props) {
  const [tatCa, datTatCa] = useState<MocWayback[] | null>(null);
  const [coDoi, datCoDoi] = useState<MocWayback[] | null>(null);
  const [chiThayDoi, datChiThayDoi] = useState(true);
  const [dang, datDang] = useState<string | null>("Đang tải danh sách mốc ảnh…");
  const [loi, datLoi] = useState<string | null>(null);
  const [tt, datTt] = useState<ThongTinChup | null>(null);
  const [viTriDo, datViTriDo] = useState<string>("");
  const [chiTiet, datChiTiet] = useState(false);
  const lanTt = useRef(0);

  const ds = useMemo(() => [...((chiThayDoi ? coDoi : tatCa) ?? [])].reverse(), [chiThayDoi, coDoi, tatCa]); // cũ → mới (trái → phải)
  const i = p.chon ? ds.findIndex((m) => m.so === p.chon!.so) : ds.length - 1;

  const doTaiDay = async (dsMoc = tatCa) => {
    if (!dsMoc) return;
    const t = p.tamNhin();
    const z = Math.min(Math.max(Math.round(t.z), 10), 19);
    datDang("Đang dò các mốc có ảnh thay đổi tại tâm khung nhìn…");
    datLoi(null);
    try {
      const kq = await mocCoThayDoi(dsMoc, t.lon, t.lat, z);
      datCoDoi(kq);
      datViTriDo(`${t.lat.toFixed(5)}, ${t.lon.toFixed(5)} (mức ${z})`);
      if (!kq.length) datChiThayDoi(false);
    } catch (e) {
      datLoi(`Không dò được mốc thay đổi: ${thongDiepLoi(e)}. Vẫn chọn được trong danh sách mọi mốc.`);
      datChiThayDoi(false);
    } finally {
      datDang(null);
    }
  };

  useEffect(() => {
    let huy = false;
    taiMocWayback()
      .then((d) => {
        if (huy) return;
        datTatCa(d);
        void doTaiDay(d);
      })
      .catch((e) => !huy && (datLoi(`Không tải được danh sách mốc ảnh (cần mạng Internet): ${thongDiepLoi(e)}`), datDang(null), datChiTiet(true)));
    return () => {
      huy = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // thông tin ngày chụp thật tại tâm khung nhìn của mốc đang chọn
  useEffect(() => {
    const m = p.chon ?? ds[ds.length - 1];
    if (!m) return;
    const lan = ++lanTt.current;
    datTt(null);
    const t = p.tamNhin();
    thongTinChup(m, t.lon, t.lat, t.z)
      .then((x) => lan === lanTt.current && datTt(x))
      .catch(() => lan === lanTt.current && datTt({ ngayChup: null, nguon: null, doPhanGiai: null, doChinhXac: null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.chon?.so, ds.length]);

  const chonChiSo = (k: number) => {
    const m = ds[k];
    if (!m) return;
    p.onChon(m);
  };
  const m = ds[i];

  const thongTin = m && (
    <div className="chu-phu" data-ket-qua="lich-su">
      Mốc {i + 1}/{ds.length}: phát hành <b>{ngayVn(m.ngay)}</b>
      {tt ? (tt.ngayChup ? <> · ảnh chụp ngày <b>{ngayVn(tt.ngayChup)}</b>{tt.nguon ? ` (${tt.nguon}` : ""}{tt.doPhanGiai ? `, ${tt.doPhanGiai.toLocaleString("vi-VN")} m/điểm ảnh` : ""}{tt.nguon ? ")" : ""}</> : " · chưa tra được ngày chụp tại tâm khung nhìn") : " · đang tra ngày chụp…"}
      {viTriDo && chiThayDoi ? ` · dò tại ${viTriDo}` : ""}
    </div>
  );

  // Gọn trên thanh bản đồ: ‹ thanh trượt › ngày mốc; tùy chọn, ngày chụp, lỗi nằm trong ô thả xuống.
  return (
    <div className="thanh-lich-su" data-khung="lich-su">
      <button className="nho" disabled={i <= 0} onClick={() => chonChiSo(i - 1)} aria-label="Mốc cũ hơn" title="Mốc cũ hơn">‹</button>
      <input type="range" min={0} max={Math.max(0, ds.length - 1)} step={1} value={Math.max(0, i)} disabled={!ds.length}
        onChange={(e) => chonChiSo(Number(e.target.value))} aria-label="Mốc ảnh (cũ → mới)" data-truong="lich-su-truot"
        title={ds.length ? `${ngayVn(ds[0]!.ngay)} → ${ngayVn(ds[ds.length - 1]!.ngay)}` : undefined} />
      <button className="nho" disabled={i >= ds.length - 1} onClick={() => chonChiSo(i + 1)} aria-label="Mốc mới hơn" title="Mốc mới hơn">›</button>
      <button className={`ngay-moc${loi ? " co-loi" : ""}`} onClick={() => datChiTiet(!chiTiet)} aria-expanded={chiTiet} title="Ngày chụp, tùy chọn mốc ảnh" data-nut="lich-su-chi-tiet">
        {dang ? <><span className="quay" aria-hidden /> Đang tải…</> : loi && !m ? "Lỗi tải mốc" : m ? `${p.chon ? "" : "Hiện hành · "}${ngayVn(m.ngay)}` : "—"} ▾
      </button>
      <button className="nho" onClick={p.onDong} aria-label="Đóng ảnh theo thời gian" title="Đóng, trở lại ảnh hiện hành">×</button>
      {chiTiet && (
        <div className="lich-su-chi-tiet">
          <b>Ảnh vệ tinh theo thời gian (Esri World Imagery Wayback)</b>
          <label className="chk">
            <input type="checkbox" checked={chiThayDoi} disabled={!coDoi?.length} onChange={(e) => datChiThayDoi(e.target.checked)} data-truong="lich-su-thay-doi" />
            Chỉ mốc có ảnh thay đổi tại đây{coDoi ? ` (${coDoi.length})` : ""}
          </label>
          <div className="hang">
            <button className="nho" onClick={() => void doTaiDay()} disabled={!tatCa || !!dang} title="Dò lại tại tâm khung nhìn hiện tại" data-nut="lich-su-do">Dò lại tại đây</button>
            <button className="nho" onClick={() => p.onChon(null)} disabled={!p.chon} data-nut="lich-su-hien-hanh">Ảnh hiện hành</button>
          </div>
          {dang && <div className="chu-phu"><span className="quay" aria-hidden /> {dang}</div>}
          {loi && <div className="canh-bao">{loi}</div>}
          {thongTin}
        </div>
      )}
    </div>
  );
}
