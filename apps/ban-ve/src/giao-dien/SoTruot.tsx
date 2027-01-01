/**
 * So hai bản đồ trên một khung bằng thanh trượt: bên trái là bản đồ đang làm việc, bên phải là nền, mốc ảnh, lớp khác
 * hoặc tab khác. Hai bản đồ dùng chung một khung nhìn nên luôn đúng chỗ của nhau.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type View from "ol/View";
import { mocCoThayDoi, ngayVn, taiMocWayback, thongTinChup, type MocWayback } from "../loi/nen/wayback";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import type { KetQuaChongLan } from "../loi/phan-tich/chong-lan";
import type { HeToaDo } from "../loi/he-toa-do";
import type { DuAn } from "../loi/kieu";
import { BanDo2D, type ApiBanDo, type CheDo, type DoiTuongChon, type NenBanDo } from "./BanDo2D";
import { BieuTuong } from "./BieuTuong";
import type { TabDuAn } from "./kho-du-an";
import type { ChonToanTinh } from "./toan-tinh-ban-do";

const KHONG: never[] = [];
const NEN: [NenBanDo, string][] = [["ve-tinh", "Ảnh vệ tinh hiện hành"], ["dia-hinh", "Bản đồ địa hình"], ["ban-do", "Bản đồ đường"], ["ngoai-tuyen", "Ảnh Sentinel-2 ngoại tuyến"], ["khong", "Không nền"]];

interface Props {
  duAn: DuAn;
  tabKhac: TabDuAn[];
  coNen: boolean;
  nen: NenBanDo;
  moc: MocWayback | null;
  /** Đổi nền, mốc ảnh của bên trái. */
  onTrai(nen: NenBanDo, moc: MocWayback | null): void;
  chinh(): ApiBanDo | null;
  cheDo: CheDo;
  chon: DoiTuongChon | null;
  onChon(c: DoiTuongChon | null): void;
  onConTro(c: [number, number] | null): void;
  toanTinh: ChonToanTinh | null;
  ketQua: KetQuaChongLan[];
  heKetQua: HeToaDo | null;
  dangKy(chup: (() => Promise<{ anh: Uint8Array; vach: number }>) | null): void;
  onLoi(s: string): void;
  onDong(): void;
}

export function SoTruot(p: Props) {
  const ban = useRef<ApiBanDo | null>(null), khung = useRef<HTMLDivElement>(null), tay = useRef<HTMLDivElement>(null), vach = useRef(50);
  const [xem, datXem] = useState<View | null>(null);
  const [nen, datNen] = useState<NenBanDo>(p.nen === "ve-tinh" || p.nen === "khong" ? p.nen : "ve-tinh"), [moc, datMoc] = useState<MocWayback | null>(null);
  const [dsMoc, datDsMoc] = useState<MocWayback[]>([]), [dang, datDang] = useState(false), [loiMoc, datLoiMoc] = useState<string | null>(null);
  /** "nhu-trai" | "chon" | mã tab */
  const [nguon, datNguon] = useState("nhu-trai"), [tich, datTich] = useState<Set<string>>(() => new Set(p.duAn.lop.filter((l) => l.hien).map((l) => l.id))), [moLop, datMoLop] = useState(false);
  const [chup, datChup] = useState<{ so: number; chu: string } | null>(null);

  const datVach = (v: number) => {
    vach.current = Math.min(98, Math.max(2, v));
    khung.current?.style.setProperty("--vach", `${vach.current}%`);
    tay.current?.setAttribute("aria-valuenow", String(Math.round(vach.current)));
  };
  useEffect(() => { datVach(50); datXem(p.chinh()?.khungXem() ?? null); p.dangKy(async () => ({ anh: await ban.current!.chupAnh(), vach: vach.current / 100 })); return () => { p.dangKy(null); p.chinh()?.datDauTro(null); }; }, []);

  const doMoc = async () => {
    datDang(true), datLoiMoc(null);
    try {
      const ds = await taiMocWayback(), t = p.chinh()?.tamNhin() ?? { lon: 103.9, lat: 21.3, z: 12 };
      const co = await mocCoThayDoi(ds, t.lon, t.lat, Math.min(19, Math.max(10, Math.round(t.z)))).catch(() => []);
      datDsMoc(co.length ? co : ds);
    } catch (e) {
      datLoiMoc(`Không tải được danh sách ảnh cũ: ${thongDiepLoi(e)}`);
    } finally {
      datDang(false);
    }
  };
  useEffect(() => void doMoc(), []);
  useEffect(() => {
    if (!moc) return datChup(null);
    let con = true;
    const t = p.chinh()?.tamNhin();
    if (t) thongTinChup(moc, t.lon, t.lat, t.z).then((x) => con && datChup({ so: moc.so, chu: x.ngayChup ? `chụp ${ngayVn(x.ngayChup)}` : "chưa rõ ngày chụp" }), () => undefined);
    return () => void (con = false);
  }, [moc]);

  const tab = p.tabKhac.find((t) => t.id === nguon), loai = tab ? "tab" : nguon === "chon" ? "chon" : "nhu-trai";
  const da = useMemo((): DuAn => tab?.duAn ?? (loai === "chon" ? { ...p.duAn, lop: p.duAn.lop.filter((l) => tich.has(l.id)).map((l) => (l.hien ? l : { ...l, hien: true })) } : p.duAn), [tab, loai, tich, p.duAn]);
  const cung = loai === "nhu-trai";

  const keo = (e: React.PointerEvent) => {
    e.preventDefault();
    const r = khung.current!.getBoundingClientRect(), di = (x: PointerEvent) => datVach(((x.clientX - r.left) / r.width) * 100), thoi = () => (window.removeEventListener("pointermove", di), window.removeEventListener("pointerup", thoi), window.removeEventListener("pointercancel", thoi));
    window.addEventListener("pointermove", di), window.addEventListener("pointerup", thoi), window.addEventListener("pointercancel", thoi);
  };
  const phim = (e: React.KeyboardEvent) => {
    const b = e.shiftKey ? 10 : 2, v = e.key === "ArrowLeft" ? vach.current - b : e.key === "ArrowRight" ? vach.current + b : e.key === "Home" ? 2 : e.key === "End" ? 98 : null;
    if (v !== null) (e.preventDefault(), e.stopPropagation(), datVach(v));
  };
  const chonNen = (nhan: string, n: NenBanDo, m: MocWayback | null, dat: (n: NenBanDo, m: MocWayback | null) => void, ma: string) => (
    <select aria-label={nhan} title={nhan} value={n === "ve-tinh" && m ? `moc:${m.so}` : n} data-truong={ma}
      onChange={(e) => { const v = e.target.value, x = v.startsWith("moc:") ? dsMoc.find((y) => String(y.so) === v.slice(4)) ?? m : null; dat(x ? "ve-tinh" : (v as NenBanDo), x); }}>
      <optgroup label="Nền">{NEN.filter(([k]) => k !== "ngoai-tuyen" || p.coNen).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</optgroup>
      {(dsMoc.length > 0 || m) && <optgroup label="Ảnh vệ tinh cũ, theo ngày phát hành">{[...(m && !dsMoc.some((x) => x.so === m.so) ? [m] : []), ...dsMoc].map((x) => <option key={x.so} value={`moc:${x.so}`}>Ảnh {ngayVn(x.ngay)}</option>)}</optgroup>}
    </select>
  );
  return (
    <div className="so-truot" ref={khung} data-khung="so-truot">
      <div className="nua-phai" style={p.cheDo === "chon" ? undefined : { pointerEvents: "none" }}>
        <BanDo2D ref={ban} duAn={da} nen={nen} anhLichSu={moc} cheDo="chon" khungChung={xem} toanTinh={cung ? p.toanTinh : null} chon={cung ? p.chon : null} onChon={loai === "tab" ? () => {} : p.onChon} ketQua={cung ? p.ketQua : KHONG} heKetQua={cung ? p.heKetQua : null} ketQuaChon={null} phamVi={null} diemKhongChe={KHONG}
          onChonKetQua={() => {}} onConTro={p.onConTro} onTyLe={() => {}} onDo={() => {}} onVeXong={() => {}} onLoiVe={p.onLoi} />
      </div>
      <div className="vach" ref={tay} role="slider" tabIndex={0} aria-label="Thanh trượt so hai bản đồ" aria-orientation="horizontal" aria-valuemin={2} aria-valuemax={98} aria-valuenow={50} onPointerDown={keo} onKeyDown={phim} title="Kéo sang trái, phải để so (phím mũi tên cũng được)" data-nut="vach-truot"><span><BieuTuong ten="soTruot" co={18} /></span></div>
      <div className="thanh-so" role="group" aria-label="Chọn hai bản đồ để so">
        <label>Trái {chonNen("Nền bên trái", p.nen, p.moc, p.onTrai, "truot-trai")}</label>
        <label>Phải {chonNen("Nền bên phải", nen, moc, (n, m) => (datNen(n), datMoc(m)), "truot-phai")}</label>
        <select aria-label="Dữ liệu bên phải" title="Lớp dữ liệu hiện ở bên phải" value={tab ? tab.id : loai} onChange={(e) => (datNguon(e.target.value), datMoLop(e.target.value === "chon"))} data-truong="truot-du-lieu">
          <option value="nhu-trai">Lớp như bên trái</option>
          <option value="chon">Chọn lớp khác…</option>
          {p.tabKhac.map((t) => <option key={t.id} value={t.id}>Tab: {t.duAn.ten || "(chưa đặt tên)"}</option>)}
        </select>
        {loai === "chon" && <button className="nho" aria-expanded={moLop} onClick={() => datMoLop(!moLop)} data-nut="truot-lop">{tich.size} lớp ▾</button>}
        {(dang || loiMoc) && <button className="nho" onClick={() => void doMoc()} disabled={dang} title={loiMoc ?? "Đang tìm các mốc ảnh cũ tại đây"}>{dang ? <span className="quay" aria-hidden /> : "Tải lại ảnh cũ"}</button>}
        <button className="nut-vuong" onClick={p.onDong} title="Thôi so" aria-label="Thôi so bằng thanh trượt" data-nut="dong-truot"><BieuTuong ten="tat" co={14} /></button>
        {moLop && loai === "chon" && <div className="chon-lop-so" data-khung="truot-lop">{p.duAn.lop.length ? [...p.duAn.lop].reverse().map((l) => <label key={l.id} className="chk"><input type="checkbox" checked={tich.has(l.id)} onChange={(e) => { const s = new Set(tich); e.target.checked ? s.add(l.id) : s.delete(l.id); datTich(s); }} /> {l.ten}</label>) : "Dự án chưa có lớp nào."}</div>}
      </div>
      {(moc || p.moc || loiMoc) && <div className="ghi-so">{loiMoc ?? <>{chup?.so === moc?.so && chup ? `Ảnh bên phải ${chup.chu}. ` : ""}Ảnh hai mốc có thể lệch nhau vài mét.</>}</div>}
      {tab && !da.lop.length && <div className="ghi-so">Tab "{da.ten}" chưa có dữ liệu.</div>}
    </div>
  );
}
