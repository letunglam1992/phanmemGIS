/**
 * Cửa sổ bản đồ 2D (OpenLayers, BSD-2): nền ảnh vệ tinh / bản đồ / địa hình trực tuyến (hoặc không nền khi không có mạng),
 * các lớp dữ liệu chiếu từ hệ gốc của lớp sang Web Mercator CHỈ để hiển thị (dữ liệu gốc không đổi).
 * Công cụ: chọn đối tượng, đo khoảng cách / diện tích, khoanh phạm vi, vẽ điểm/đường/vùng, đặt điểm khống chế ảnh.
 * Đo đạc tính trên hệ phẳng làm việc của dự án nếu có (cùng cách tính với bản vẽ CAD); chưa có thì tính trắc địa trên mặt cầu
 * (ol/sphere) và ghi rõ trên kết quả.
 */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import OlMap from "ol/Map";
import View from "ol/View";
import Overlay from "ol/Overlay";
import TileLayer from "ol/layer/Tile";
import VectorLayer from "ol/layer/Vector";
import VectorImageLayer from "ol/layer/VectorImage";
import ImageLayer from "ol/layer/Image";
import XYZ from "ol/source/XYZ";
import { taiOCoDuPhong, URL_NGOAI_TUYEN } from "./tai-o-nen";
import Collection from "ol/Collection";
import VectorSource from "ol/source/Vector";
import ImageCanvasSource from "ol/source/ImageCanvas";
import Feature, { type FeatureLike } from "ol/Feature";
import { Point, LineString, MultiPolygon, Polygon, type Geometry } from "ol/geom";
import { Style, Stroke, Fill, Circle as CircleStyle, Text } from "ol/style";
import { fromLonLat, toLonLat, transformExtent } from "ol/proj";
import { getLength, getArea } from "ol/sphere";
import Draw from "ol/interaction/Draw";
import Snap from "ol/interaction/Snap";
import { noModifierKeys } from "ol/events/condition";
import ScaleLine from "ol/control/ScaleLine";
import { boundingExtent, isEmpty as extentRong, type Extent } from "ol/extent";
import type { DuAn, LopDuLieu, ToaDo } from "../loi/kieu";
import { cacPhanVung, chieuDai, dienTichVanh } from "../loi/kieu";
import { hamDoi, laHeDiaLy, sangWgs84, WGS84, type HeToaDo } from "../loi/he-toa-do";
import type { KetQuaChongLan } from "../loi/phan-tich/chong-lan";
import { chuDienTich } from "../loi/cai-dat";
import { apDung } from "../loi/nhap/anh";
import { chieuPhang, lamPhang, type HinhPhang } from "../nen/chieu";
import { goiNen } from "../nen/may-nen";
import { BanDoToanTinh, type ChonToanTinh, type LoChon, type TienDoToanTinh } from "./toan-tinh-ban-do";
import { taiRanh } from "./ranh-xa";
import { ganSuaDinh, type LopHien, type ThaoTacDinh } from "./sua-dinh-ban-do";
import { docCaiDat } from "../loi/cai-dat";
import { doiTuongTai, laLopNang, NguonNang, VeLopNang } from "./lop-nang";
import type { BamPhai } from "./MenuBanDo";
import { ganBienTap, type BienTapApi, type CauHinhBienTap } from "./bien-tap-ban-do";

export type NenBanDo = "ngoai-tuyen" | "ve-tinh" | "ban-do" | "dia-hinh" | "khong";
export type CheDo = "chon" | "do-dai" | "do-dien-tich" | "khoanh" | "ve-diem" | "ve-duong" | "ve-vung" | "diem-khong-che" | "sua-dinh" | "tach-duong" | "bien-tap";

export const NGUON_NEN: Record<Exclude<NenBanDo, "khong">, { ten: string; url: string; ghiNguon: string; toiDa: number }> = {
  "ve-tinh": { ten: "Ảnh vệ tinh (Esri World Imagery)", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", ghiNguon: "Ảnh: Esri, Maxar, Earthstar Geographics", toiDa: 20 },
  "ban-do": { ten: "Bản đồ OpenStreetMap", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", ghiNguon: "© Những người đóng góp OpenStreetMap", toiDa: 19 },
  "ngoai-tuyen": { ten: "Ảnh vệ tinh ngoại tuyến (Sentinel-2, 10 m)", url: URL_NGOAI_TUYEN, ghiNguon: "Có dữ liệu Copernicus Sentinel-2 đã xử lý (2025, 2026)", toiDa: 14 },
  "dia-hinh": { ten: "Bản đồ địa hình (Esri World Topo)", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", ghiNguon: "Bản đồ: Esri, HERE, Garmin, USGS", toiDa: 19 },
};

export interface DoiTuongChon {
  lopId: string;
  dtId: string;
}

export interface KetQuaDo {
  loai: "dai" | "dien-tich";
  giaTri: number;
  /** "phẳng (hệ làm việc)" | "trắc địa trên mặt cầu" */
  cachTinh: string;
}

export interface ApiBanDo {
  /** false = chưa có hình nào để phóng tới (lớp lớn còn đang dựng). */
  phongToi(lopId?: string): boolean;
  phongToiDoiTuong(lopId: string, dtId: string): void;
  phongToiKetQua(kq: KetQuaChongLan): void;
  phongToiLonLat(lon: number, lat: number, z?: number): void;
  /** Khung kinh, vĩ độ [minLon, minLat, maxLon, maxLat]. */
  phongToiKhung(k: readonly number[]): void;
  chupAnh(): Promise<Uint8Array>;
  /** Đang vẽ dở: bỏ điểm vừa bấm. false = không có hình nào đang vẽ. */
  boDiemCuoi(): boolean;
  /** Bộ lệnh biên tập đang chạy (chế độ "bien-tap"). */
  bienTap(): BienTapApi | null;
  /** Khung nhìn hiện tại [minLon, minLat, maxLon, maxLat]. */
  khungNhin(): [number, number, number, number];
  /** Tâm khung nhìn (kinh, vĩ độ) và mức zoom. */
  /** Khung nhìn của bản đồ, để bản đồ thứ hai dùng chung. */
  khungXem(): View;
  /** Dấu chữ thập chỉ vị trí con trỏ ở bản đồ bên kia; null = ẩn. */
  datDauTro(lonLat: [number, number] | null): void;
  tamNhin(): { lon: number; lat: number; z: number };
  /** Kéo rồi phóng bản đồ qua lại, mỗi việc `ms`, ghi thời gian từng khung hình; xong trả về đúng chỗ đang xem. */
  doKhung(ms: number, dung: () => boolean): Promise<{ keo: number[]; phong: number[]; veXong: number | null }>;
}

interface Props {
  duAn: DuAn;
  /** Lỗi khi dựng hình một lớp ở luồng nền (vd. hết bộ nhớ). */
  onLoiVe?: (thongBao: string) => void;
  nen: NenBanDo;
  /** Mốc ảnh vệ tinh lịch sử (Esri Wayback) thay cho ảnh hiện hành — chỉ khi nền là "ve-tinh". */
  anhLichSu?: { url: string; ngay: string } | null;
  cheDo: CheDo;
  /** Dùng chung khung nhìn với bản đồ khác; null = khung nhìn riêng, giữ nguyên chỗ đang xem. */
  khungChung?: View | null;
  /** Hiện bản đồ của cả 75 xã (chỉ để xem); null = tắt. */
  toanTinh?: ChonToanTinh | null;
  onToanTinh?(t: TienDoToanTinh | null): void;
  /** Bấm vào chỗ không có đối tượng của dự án khi đang hiện 75 xã: các lô tại đó (rỗng = không có). */
  onLoToanTinh?(ds: LoChon[]): void;
  /** Lô đang xem, vẽ viền sáng. */
  loSang?: LoChon | null;
  chon: DoiTuongChon | null;
  ketQua: KetQuaChongLan[];
  heKetQua: HeToaDo | null;
  ketQuaChon: string | null;
  /** Phạm vi khoanh, WGS-84 [kinh, vĩ]. */
  phamVi: ToaDo[] | null;
  /** Hiện diện tích, chiều dài ngay khi đang vẽ. */
  doKhiVe?: boolean;
  /** Bắt vào đỉnh, cạnh có sẵn khi vẽ/đo. */
  batDiem?: boolean;
  /** Bắt điểm vào lớp từ 20.000 đối tượng: "co" đang bắt, "xa" phải phóng gần thêm, null không có lớp như vậy. */
  onBatLon?(t: "co" | "xa" | null): void;
  /** Lớp đang sửa đỉnh (chế độ "sua-dinh"). */
  lopSua?: string | null;
  giuRanh?: boolean;
  onSuaDinh?(t: ThaoTacDinh): void;
  /** Trạng thái và nơi nhận kết quả của chế độ "bien-tap". */
  bienTap?: Omit<CauHinhBienTap, "lopHien" | "taiDiem">;
  /** Nhãn giá đất, tiền dự trù của thửa. */
  nhanGia?: { lonLat: ToaDo; chu: string }[];
  diemKhongChe: { id: string; lonLat: [number, number]; ten: string }[];
  onChon(c: DoiTuongChon | null): void;
  onChonKetQua(id: string | null): void;
  /** Bấm chuột phải (trừ lúc sửa đỉnh, biên tập: chuột phải ở đó có việc riêng). */
  onChuotPhai?(b: BamPhai): void;
  onConTro(lonLat: [number, number] | null): void;
  onTyLe(tyLe: number): void;
  onDo(kq: KetQuaDo | null): void;
  /** Hình vẽ xong — tọa độ WGS-84 [kinh, vĩ]. */
  onVeXong(loai: "diem" | "duong" | "vung" | "khoanh" | "diem-khong-che" | "tach-duong", lonLat: ToaDo[]): void;
}

const mauRgba = (hex: string, a: number) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const NET = { lien: undefined, dut: [10, 6], cham: [2, 5] } as const;

/** Lớp từ ngưỡng này: vẽ dạng ảnh (VectorImage — kéo/phóng mượt với hàng trăm nghìn vùng), nhãn chỉ hiện khi phóng gần. */
const LOP_LON = 20000;
/** Số đỉnh tối đa trong khung nhìn để bắt điểm vào lớp lớn; nhiều hơn thì phải phóng gần. */
const BAT_TOI_DA = 60_000;
/** Lớp nhỏ hơn ngưỡng này: chiếu ngay trên luồng giao diện (tránh trễ); lớn hơn: chiếu ở luồng nền. */
const CHIEU_NGAY = 3000;
type LopVe = VectorLayer<VectorSource> | VectorImageLayer<VectorSource>;
type MucLop = { lop: LopDuLieu; layer: LopVe | null; /** lớp nặng: vẽ thành ảnh ở luồng riêng, đối tượng chỉ dựng khi cần */ nang: NguonNang | null; anh: ImageLayer<ImageCanvasSource> | null; phien: number; thuTu: number };

const nguonCua = (v: MucLop | undefined): VectorSource | null => (v?.nang ?? v?.layer?.getSource() ?? null) as VectorSource | null;
const zCua = (v: MucLop) => 100 + v.thuTu * 2 + 1;
/** Dựng đủ hình cho một ít đối tượng, chiếu ngay. */
function dungIt(lop: LopDuLieu, ds: LopDuLieu["doiTuong"]) {
  const ra: Feature<Geometry>[] = [];
  if (ds.length) dungDoiTuong(lop.id, ds, chieuPhang(lop.he!, lamPhang(ds)), 0, ds.length, ra, lop.kieu.mauTheo?.truong);
  return ra;
}

/** Dựng đối tượng OpenLayers [tu, den) từ hình đã chiếu (mảng phẳng, không tạo mảng con cho từng đỉnh). */
function dungDoiTuong(lopId: string, ds: LopDuLieu["doiTuong"], h: HinhPhang, tu: number, den: number, ra: Feature<Geometry>[], truongMau?: string) {
  for (let k = tu; k < den; k++) {
    const d = ds[k]!;
    const v0 = h.vanhDau[k]!, v1 = h.vanhDau[k + 1]!;
    if (v1 <= v0) continue;
    const dau = v0 ? h.ketThuc[v0 - 1]! : 0;
    const flat = Array.from(h.toaDo.subarray(dau, h.ketThuc[v1 - 1]!));
    let g: Geometry;
    if (d.loai === "diem" || d.loai === "chu") g = new Point([flat[0]!, flat[1]!]);
    else if (d.loai === "duong") g = new LineString(flat, "XY");
    else {
      const ends: number[] = [];
      for (let j = v0; j < v1; j++) ends.push(h.ketThuc[j]! - dau);
      if (d.phanThem?.length) {
        const cac: number[][] = [];
        let j = 0;
        for (const ph of cacPhanVung(d)) cac.push(ends.slice(j, (j += 1 + (ph.lo?.length ?? 0))));
        g = new MultiPolygon(flat, "XY", cac);
      } else g = new Polygon(flat, "XY", ends);
    }
    const ft = new Feature(g);
    ft.setId(d.id);
    ft.setProperties({ lopId, nhan: d.nhan ?? "", loaiDt: d.loai, ...(d.loai === "chu" ? { cao: Number(d.thuocTinh.chieuCao) || 0, xoay: Number(d.thuocTinh.gocXoay) || 0 } : {}), ...(truongMau ? { nhomMau: String(d.thuocTinh[truongMau] ?? "") } : {}) }, true);
    ra.push(ft);
  }
}
/** Số đối tượng đổi tối đa để vá thay vì dựng lại lớp lớn. */
const VA_TOI_DA = 2000;
/** Vá lớp đang hiện theo danh sách đối tượng mới; false = đổi quá nhiều, phải dựng lại. */
function vaDoiTuong(v: MucLop, lop: LopDuLieu): boolean {
  const cu = v.lop.doiTuong, moi = lop.doiTuong, bo: string[] = [], them: LopDuLieu["doiTuong"] = [];
  if (cu.length === moi.length) {
    for (let i = 0; i < cu.length; i++) {
      if (cu[i] === moi[i]) continue;
      if (bo.length >= VA_TOI_DA) return false;
      bo.push(cu[i]!.id);
      them.push(moi[i]!);
    }
  } else {
    // thêm, xóa, tách thửa
    const con = new Set(moi), coSan = new Set(cu);
    for (const d of cu) if (!con.has(d)) bo.push(d.id);
    for (const d of moi) if (!coSan.has(d)) them.push(d);
    if (bo.length + them.length > VA_TOI_DA) return false;
  }
  const src = v.layer!.getSource()!;
  for (const id of bo) {
    const f = src.getFeatureById(id);
    if (f) src.removeFeature(f);
  }
  src.addFeatures(dungIt(lop, them));
  return true;
}
const GOI_VE = 15_000;
const nghi = () => new Promise<void>((ok) => setTimeout(ok, 0));

export const BanDo2D = forwardRef<ApiBanDo, Props>(function BanDo2D(p, ref) {
  const khung = useRef<HTMLDivElement>(null);
  const banDo = useRef<OlMap | null>(null);
  const lopNen = useRef<TileLayer<XYZ> | null>(null);
  const lopDuLieu = useRef(new Map<string, MucLop>());
  const lopKetQua = useRef<LopVe | null>(null), lopKqChon = useRef<VectorLayer<VectorSource> | null>(null);
  const lopTam = useRef<VectorLayer<VectorSource> | null>(null);
  const veNang = useRef<VeLopNang | null>(null);
  /** Trên lớp nặng: nhãn các đối tượng trong khung nhìn, và đối tượng đang chọn. */
  const lopNhan = useRef(new Map<string, VectorLayer<VectorSource>>());
  const lopChon = useRef<VectorLayer<VectorSource> | null>(null);
  const dsNang = () => [...lopDuLieu.current.values()].filter((v) => v.nang && v.lop.hien).map((v) => ({ lop: v.lop, source: v.nang! as VectorSource, z: zCua(v) }));
  const props = useRef(p);
  props.current = p;
  const dauTro = useRef<Overlay | null>(null);
  const chonRef = useRef(p.chon);
  chonRef.current = p.chon;
  const toanTinh = useRef<BanDoToanTinh | null>(null);
  /** lần bấm gần nhất: kết quả đọc lô của lần trước về muộn thì bỏ */
  const lanLo = useRef(0);

  // Khởi tạo bản đồ một lần
  useEffect(() => {
    const nen = new TileLayer<XYZ>({ zIndex: 0 });
    lopNen.current = nen;
    const kq = new VectorLayer({ source: new VectorSource(), zIndex: 901, style: (ft, res) => kieuKetQua(ft, res, true) });
    lopKqChon.current = kq;
    const tam = new VectorLayer({ source: new VectorSource(), zIndex: 950 });
    lopTam.current = tam;
    const map = new OlMap({
      target: khung.current!,
      layers: [nen, kq, tam],
      view: new View({ center: fromLonLat([103.9, 21.3]), zoom: 9, maxZoom: 23 }),
      controls: [new ScaleLine({ units: "metric" })],
      ...(docCaiDat().mayYeu ? { pixelRatio: 1 } : {}),
    });
    banDo.current = map;
    map.on("pointermove", (e) => props.current.onConTro(toLonLat(e.coordinate) as [number, number]));
    map.getViewport()!.addEventListener("mouseleave", () => props.current.onConTro(null));
    const baoTyLe = () => {
      const v = map.getView();
      const res = v.getResolution() ?? 1;
      const lat = toLonLat(v.getCenter() ?? [0, 0])[1]!;
      props.current.onTyLe(Math.round((res * Math.cos((lat * Math.PI) / 180) * 96) / 0.0254));
    };
    map.on("moveend", baoTyLe);
    baoTyLe();
    map.on("singleclick", (e) => {
      if (props.current.cheDo !== "chon") return;
      let thay = false;
      // Ranh xã là nền tham chiếu nằm trên cùng: chỉ chọn khi dưới con trỏ không có đối tượng nào khác
      const ranhXa = new Set(props.current.duAn.lop.filter((l) => /^rung-xa:[^:]+:ranh$/.test(l.tenTep ?? "")).map((l) => l.id));
      let ranh: DoiTuongChon | null = null;
      for (const t of doiTuongTai(map, e.pixel, dsNang())) {
        if (t.kq !== undefined) props.current.onChonKetQua(t.kq);
        else if (!t.lopId) continue;
        else if (ranhXa.has(t.lopId)) {
          ranh ??= { lopId: t.lopId, dtId: t.id };
          continue;
        } else props.current.onChon({ lopId: t.lopId, dtId: t.id });
        thay = true;
        break;
      }
      if (!thay) props.current.onChon(ranh);
      const tt = toanTinh.current;
      if (!props.current.toanTinh || !tt) return;
      const lan = ++lanLo.current;
      if (thay) return props.current.onLoToanTinh?.([]);
      tt.loTai(e.coordinate, map.getView().getResolution() ?? 1)
        .then((ds) => lan === lanLo.current && props.current.onLoToanTinh?.(ds))
        .catch((err: Error) => err.message !== "Đã bỏ" && props.current.onLoiVe?.(`Không đọc được lô tại điểm bấm: ${err.message}`));
    });
    map.getViewport()!.addEventListener("contextmenu", (e) => {
      const { cheDo, onChuotPhai, duAn } = props.current;
      if (cheDo === "sua-dinh" || cheDo === "bien-tap") return;
      e.preventDefault();
      if (!onChuotPhai) return;
      const px = map.getEventPixel(e), ranhXa = new Set(duAn.lop.filter((l) => /^rung-xa:[^:]+:ranh$/.test(l.tenTep ?? "")).map((l) => l.id)), co = new Set<string>();
      const trung = doiTuongTai(map, px, dsNang()).filter((t, _i, ds) => t.dung || !ds[0]!.dung);
      const tai = trung.flatMap((t) => (t.lopId && !co.has(`${t.lopId}/${t.id}`) ? (co.add(`${t.lopId}/${t.id}`), [{ lopId: t.lopId, dtId: t.id }]) : []));
      onChuotPhai({ x: e.clientX, y: e.clientY, lonLat: toLonLat(map.getCoordinateFromPixel(px)) as [number, number], tai: [...tai.filter((t) => !ranhXa.has(t.lopId)), ...tai.filter((t) => ranhXa.has(t.lopId))], dangVe: !!dangVe.current });
    });
    veNang.current = new VeLopNang(map, (t) => props.current.onLoiVe?.(t));
    lopChon.current = new VectorLayer({ source: new VectorSource() });
    map.addLayer(lopChon.current);
    map.on("moveend", () => datNhan());
    return () => (veNang.current?.go(), map.setTarget(undefined));
  }, []);
  /** Nhãn của lớp nặng: chỉ dựng cho đối tượng trong khung nhìn, khi đã phóng gần (như lớp lớn). */
  const datNhan = () => {
    const map = banDo.current!, res = map.getView().getResolution() ?? 1, co = lopNhan.current, kh = map.getSize() ? map.getView().calculateExtent(map.getSize()) : null;
    const can = new Map(kh && res < 4 ? [...lopDuLieu.current.values()].filter((v) => v.nang && v.lop.hien && v.lop.kieu.hienNhan).map((v) => [v.lop.id, v]) : []);
    for (const [id, l] of co) if (!can.has(id)) map.removeLayer(l), co.delete(id);
    for (const [id, v] of can) {
      let l = co.get(id);
      if (!l) {
        l = new VectorLayer({ source: new VectorSource(), style: (ft, r) => { const c = kieuDoiTuong(ft, r, v.lop, null, true); return Array.isArray(c) ? c.slice(1) : []; } });
        map.addLayer(l);
        co.set(id, l);
      }
      l.setZIndex(veNang.current!.zNhom(id) + 0.5);
      const src = l.getSource()!;
      src.clear(true);
      src.addFeatures(v.nang!.trongKhung(kh!, BAT_TOI_DA) ?? []);
    }
  };
  const datChonNang = () => {
    const c = chonRef.current, v = c ? lopDuLieu.current.get(c.lopId) : undefined, l = lopChon.current!, src = l.getSource()!, f = v?.nang && v.lop.hien ? v.nang.getFeatureById(c!.dtId) : null;
    src.clear();
    if (!f || !v) return;
    l.setZIndex(veNang.current!.zNhom(v.lop.id) + 0.3);
    l.setStyle((ft, res) => kieuDoiTuong(ft, res, v.lop, chonRef.current, true));
    src.addFeature(f);
  };

  useEffect(() => {
    if (p.khungChung === undefined) return;
    const map = banDo.current!, v = map.getView();
    if (p.khungChung) map.setView(p.khungChung);
    else map.setView(new View({ center: v.getCenter(), zoom: v.getZoom(), maxZoom: 23 }));
  }, [p.khungChung]);

  // Nền
  useEffect(() => {
    const n = lopNen.current!;
    if (p.nen === "khong") {
      n.setVisible(false);
      return;
    }
    const c0 = NGUON_NEN[p.nen];
    const ls = p.nen === "ve-tinh" ? p.anhLichSu : null;
    const c = ls ? { ...c0, url: ls.url, ghiNguon: `${c0.ghiNguon} — Esri World Imagery Wayback, bản phát hành ${ls.ngay.split("-").reverse().join("/")}` } : c0;
    // Phóng to quá mức có ảnh: lấy ô cha phóng lên thay vì để ô xám "Map data not yet available" (tai-o-nen.ts)
    n.setSource(new XYZ({ url: c.url, crossOrigin: "anonymous", maxZoom: c.toiDa, attributions: c.ghiNguon, tileLoadFunction: taiOCoDuPhong(c.url) }));
    n.setVisible(true);
  }, [p.nen, p.anhLichSu]);

  // Bản đồ toàn tỉnh
  useEffect(() => {
    if (!p.toanTinh && !toanTinh.current) return;
    toanTinh.current ??= new BanDoToanTinh(banDo.current!, (t) => props.current.onToanTinh?.(t), taiRanh);
    toanTinh.current.dat(p.toanTinh ?? null);
  }, [p.toanTinh]);
  useEffect(() => () => toanTinh.current?.dat(null), []);

  // Lớp dữ liệu: dựng lại chỉ lớp có đối tượng thay đổi
  useEffect(() => {
    const map = banDo.current!;
    const hien = lopDuLieu.current;
    const idMoi = new Set(p.duAn.lop.map((l) => l.id));
    for (const [id, v] of hien) {
      if (!idMoi.has(id)) {
        if (v.layer) map.removeLayer(v.layer);
        if (v.anh) map.removeLayer(v.anh);
        hien.delete(id);
      }
    }
    const apKieu = (v: MucLop) => {
      const lop = v.lop;
      if (v.layer) {
        v.layer.setZIndex(100 + v.thuTu * 2 + 1);
        v.layer.setVisible(lop.hien);
        v.layer.setStyle((ft: FeatureLike, res: number) => kieuDoiTuong(ft, res, lop, chonRef.current, lop.doiTuong.length >= LOP_LON));
      }
      if (v.anh) {
        v.anh.setZIndex(100 + v.thuTu * 2);
        v.anh.setVisible(lop.hien);
        v.anh.setOpacity(lop.kieu.doDuc);
      }
    };
    p.duAn.lop.forEach((lop, i) => {
      let v = hien.get(lop.id);
      const nang = laLopNang(lop);
      const doiHinh = !v || !!v.nang !== nang || v.lop.doiTuong !== lop.doiTuong || v.lop.he !== lop.he || v.lop.anh !== lop.anh || v.lop.kieu.mauTheo?.truong !== lop.kieu.mauTheo?.truong;
      if (v?.layer && lop.doiTuong.length >= LOP_LON && doiHinh && v.lop.he === lop.he && v.lop.kieu.mauTheo?.truong === lop.kieu.mauTheo?.truong && vaDoiTuong(v, lop)) {
        // lớp lớn, chỉ vài đối tượng đổi (sửa đỉnh, vẽ thêm, hoàn tác): thay đúng các đối tượng đó, không dựng lại cả lớp
      } else if (!v || doiHinh) {
        if (v?.layer) map.removeLayer(v.layer);
        if (v?.anh) map.removeLayer(v.anh);
        const anh = lop.anh && lop.he ? lopAnh(lop) : null;
        if (anh) map.addLayer(anh);
        const phien = (v?.phien ?? 0) + 1;
        const muc: MucLop = { lop, layer: null, nang: nang ? new NguonNang(lop, (ds) => dungIt(lop, ds)) : null, anh, phien, thuTu: i };
        hien.set(lop.id, muc);
        v = muc;
        if (lop.he && lop.doiTuong.length && !nang) {
          const he = lop.he, ds = lop.doiTuong;
          const gan = async (h: HinhPhang) => {
            const conHieuLuc = () => hien.get(lop.id)?.phien === phien; // lớp đã đổi/xóa trong lúc chiếu → bỏ
            const ft: Feature<Geometry>[] = [];
            for (let tu = 0; tu < ds.length; tu += GOI_VE) {
              if (!conHieuLuc()) return;
              dungDoiTuong(lop.id, ds, h, tu, Math.min(ds.length, tu + GOI_VE), ft, lop.kieu.mauTheo?.truong);
              if (tu + GOI_VE < ds.length) await nghi();
            }
            const cur = hien.get(lop.id);
            if (!cur || cur.phien !== phien) return;
            const src = new VectorSource({ features: ft });
            cur.layer = ds.length >= LOP_LON ? new VectorImageLayer({ source: src, imageRatio: 1.5 }) : new VectorLayer({ source: src, declutter: false });
            map.addLayer(cur.layer);
            apKieu(cur);
          };
          const h = lamPhang(ds);
          if (ds.length < CHIEU_NGAY) void gan(chieuPhang(he, h));
          else
            goiNen("chieuPhang", [he, h], [h.toaDo.buffer as ArrayBuffer])
              .then(gan)
              .catch((e: Error) => props.current.onLoiVe?.(`Không vẽ được lớp "${lop.ten}": ${e.message}`));
        }
      }
      v.lop = lop;
      v.thuTu = i;
      apKieu(v);
    });
    // lớp nặng liền nhau (không có lớp thường đang hiện xen giữa) vẽ chung một lớp ảnh
    const nhom: { lop: LopDuLieu; z: number }[][] = [];
    let lien = false;
    for (const lop of p.duAn.lop) {
      const v = hien.get(lop.id)!;
      if (!lop.hien || (!v.nang && !v.anh && !lop.doiTuong.length)) continue;
      if (!v.nang) lien = false;
      else {
        if (!lien) nhom.push([]);
        lien = true;
        nhom[nhom.length - 1]!.push({ lop, z: zCua(v) });
      }
    }
    try {
      veNang.current!.dat(nhom, p.duAn.lop.filter((l) => !l.hien && hien.get(l.id)?.nang));
    } catch (e) {
      props.current.onLoiVe?.(`Không vẽ được lớp: ${thongDiepLoi(e)}`);
    }
    // nhãn dựng lại theo kiểu, dữ liệu mới
    for (const l of lopNhan.current.values()) map.removeLayer(l);
    lopNhan.current.clear();
    datNhan();
    datChonNang();
  }, [p.duAn.lop]);

  // Đổi đối tượng chọn → vẽ lại kiểu
  const chonCu = useRef<string | undefined>(undefined);
  useEffect(() => {
    // chỉ vẽ lại lớp có đối tượng vừa chọn, vừa bỏ chọn
    for (const id of new Set([chonCu.current, p.chon?.lopId])) if (id) lopDuLieu.current.get(id)?.layer?.changed();
    chonCu.current = p.chon?.lopId;
    datChonNang();
  }, [p.chon]);

  // Kết quả phân tích: dựng theo gói, hàng chục nghìn kết quả không làm đứng giao diện
  useEffect(() => {
    const map = banDo.current!, src = new VectorSource(), f = p.heKetQua ? hamDoi(p.heKetQua, WGS84) : null, m = (d: ToaDo) => fromLonLat(f!(d));
    const lop: LopVe = p.ketQua.length > KQ_LON ? new VectorImageLayer({ source: src, imageRatio: 1.3, zIndex: 900 }) : new VectorLayer({ source: src, zIndex: 900 });
    lop.setStyle((ft, res) => kieuKetQua(ft, res, false));
    if (lopKetQua.current) map.removeLayer(lopKetQua.current);
    lopKetQua.current = lop;
    map.addLayer(lop);
    if (!f) return;
    let huy = false;
    const dung = (tu: number) => {
      if (huy) return;
      const ra: Feature<Geometry>[] = [], het = performance.now() + 30;
      let i = tu;
      for (; i < p.ketQua.length && (i % 64 || performance.now() < het); i++) {
        const k = p.ketQua[i]!;
        for (const ph of k.hinh?.phan ?? []) {
          let geom: Geometry;
          if (k.hinh!.loai === "vung") geom = new Polygon([ph.ngoai, ...ph.lo].map((v) => v.map(m)));
          else if (k.hinh!.loai === "duong") geom = new LineString(ph.ngoai.map(m));
          else geom = new Point(m(ph.ngoai[0]!));
          const ft = new Feature(geom);
          // không dùng setId: một kết quả có thể nhiều phần
          ft.set("kq", k.id, true);
          ft.set("loai", k.loai, true);
          if (k.dienTich && k.hinh!.loai === "vung") ft.set("dt", k.hinh!.phan.length === 1 ? k.dienTich : dienTichVanh(ph.ngoai) - ph.lo.reduce((s, v) => s + dienTichVanh(v), 0), true);
          ra.push(ft);
        }
      }
      src.addFeatures(ra);
      if (i < p.ketQua.length) setTimeout(dung, 0, i);
      else datKqChon();
    };
    dung(0);
    return () => void (huy = true);
  }, [p.ketQua, p.heKetQua]);
  const datKqChon = () => {
    const src = lopKqChon.current!.getSource()!, id = props.current.ketQuaChon;
    src.clear();
    if (id !== null) src.addFeatures(lopKetQua.current!.getSource()!.getFeatures().filter((f) => f.get("kq") === id));
  };
  useEffect(datKqChon, [p.ketQuaChon, p.ketQua]);

  // Lớp tạm: phạm vi khoanh, điểm khống chế
  useEffect(() => {
    const src = lopTam.current!.getSource()!;
    src.clear();
    if (p.phamVi && p.phamVi.length >= 3) {
      const pv = new Feature(new Polygon([[...p.phamVi, p.phamVi[0]!].map((d) => fromLonLat(d))]));
      pv.setStyle(new Style({ stroke: new Stroke({ color: "#00e5ff", width: 2, lineDash: [8, 6] }), fill: new Fill({ color: "rgba(0,229,255,0.06)" }) }));
      src.addFeature(pv);
    }
    for (const d of p.diemKhongChe) {
      const ft = new Feature(new Point(fromLonLat(d.lonLat)));
      ft.setStyle(new Style({ image: new CircleStyle({ radius: 6, stroke: new Stroke({ color: "#fff", width: 2 }), fill: new Fill({ color: "#e91e63" }) }), text: new Text({ text: d.ten, offsetY: -14, font: "600 12px 'Be Vietnam Pro', sans-serif", fill: new Fill({ color: "#fff" }), stroke: new Stroke({ color: "#000", width: 3 }) }) }));
      src.addFeature(ft);
    }
    if (p.loSang) {
      const { x, lo } = p.loSang, f = sangWgs84(x.g.he), m = (r: ToaDo[]) => r.map((t) => fromLonLat(f(t)));
      const net = new Style({ stroke: new Stroke({ color: "#00e5ff", width: 3.5 }), image: new CircleStyle({ radius: 9, stroke: new Stroke({ color: "#00e5ff", width: 3 }) }) });
      const diem = lo.phan.length === 1 && lo.phan[0]!.length === 1 && lo.phan[0]![0]!.length === 1;
      const g = diem ? [new Point(m(lo.phan[0]![0]!)[0]!)] : lo.dienTich > 0 ? [new MultiPolygon(lo.phan.map((p) => p.map(m)))] : lo.phan.flat().map((r) => new LineString(m(r)));
      for (const h of g) {
        const ft = new Feature<Geometry>(h);
        ft.setStyle(net);
        src.addFeature(ft);
      }
    }
  }, [p.phamVi, p.diemKhongChe, p.loSang]);

  // Nhãn giá đất: bên dưới số thửa, chỉ hiện khi phóng đủ gần
  useEffect(() => {
    if (!p.nhanGia?.length) return;
    const map = banDo.current!, lop = new VectorLayer({
      source: new VectorSource({ features: p.nhanGia.map((x) => { const f = new Feature(new Point(fromLonLat(x.lonLat))); f.set("chu", x.chu); return f; }) }), zIndex: 940, declutter: true, maxResolution: 5,
      style: (f) => new Style({ text: new Text({ text: f.get("chu") as string, offsetY: 20 + 6 * ((f.get("chu") as string).split("\n").length - 1), font: "600 11.5px 'Be Vietnam Pro', sans-serif", fill: NEN_CHU, backgroundFill: new Fill({ color: "rgba(15,81,50,.92)" }), padding: [2, 5, 1, 5] }) }),
    });
    map.addLayer(lop);
    return () => void map.removeLayer(lop);
  }, [p.nhanGia]);

  // Công cụ vẽ / đo
  const dangVe = useRef<Draw | null>(null);
  const boBienTap = useRef<BienTapApi | null>(null);
  useEffect(() => boBienTap.current?.veLai(), [p.bienTap?.tap, p.bienTap?.congCu, p.bienTap?.lopSua, p.duAn.lop]);
  useEffect(() => {
    const map = banDo.current!;
    if (p.cheDo === "chon") return;
    if (p.cheDo === "bien-tap") {
      const bt = ganBienTap(map, () => ({ ...props.current.bienTap!, lopHien: () => [...lopDuLieu.current.values()].flatMap((v): LopHien[] => { const source = v.lop.hien ? nguonCua(v) : null; return source ? [{ lop: v.lop, source }] : []; }), taiDiem: (px) => doiTuongTai(map, px, dsNang()) }));
      boBienTap.current = bt;
      return () => ((boBienTap.current = null), bt.go());
    }
    if (p.cheDo === "sua-dinh") {
      const lay = (v: MucLop | undefined) => { const source = v?.lop.hien ? nguonCua(v) : null; return source ? { lop: v!.lop, source } : null; };
      return ganSuaDinh(map, {
        lopSua: () => lay(lopDuLieu.current.get(props.current.lopSua ?? "")),
        lopBat: () => (props.current.batDiem ? [...lopDuLieu.current.values()].map(lay).filter((x) => !!x) : []),
        giuRanh: () => props.current.giuRanh !== false,
        uuTien: () => chonRef.current?.dtId ?? null,
        onSua: (t) => props.current.onSuaDinh?.(t),
      });
    }
    const loai = p.cheDo === "do-dai" || p.cheDo === "tach-duong" || p.cheDo === "ve-duong" ? "LineString" : p.cheDo === "ve-diem" || p.cheDo === "diem-khong-che" ? "Point" : "Polygon";
    const src = new VectorSource();
    const lop = new VectorLayer({ source: src, zIndex: 980, style: new Style({ stroke: new Stroke({ color: "#00e5ff", width: 2 }), fill: new Fill({ color: "rgba(0,229,255,0.15)" }), image: new CircleStyle({ radius: 5, fill: new Fill({ color: "#00e5ff" }) }) }) });
    map.addLayer(lop);
    const draw = new Draw({ source: src, type: loai, condition: (e) => noModifierKeys(e) && !(e.originalEvent as PointerEvent).button }); // chuột phải mở menu, không đặt điểm
    map.addInteraction(draw);
    const tinhDo = (g: Geometry): KetQuaDo | null => {
      const he = props.current.duAn.heLamViec;
      const lonlat = (g instanceof Polygon ? g.getCoordinates()[0]! : g instanceof LineString ? g.getCoordinates() : []).map((c) => toLonLat(c) as ToaDo);
      if (g instanceof LineString) {
        if (he && !laHeDiaLy(he)) return { loai: "dai", giaTri: chieuDai(lonlat.map(hamDoi(WGS84, he))), cachTinh: "trên mặt phẳng chiếu của hệ làm việc" };
        return { loai: "dai", giaTri: getLength(g), cachTinh: "trắc địa trên mặt cầu (chưa chọn hệ phẳng làm việc)" };
      }
      if (g instanceof Polygon) {
        if (he && !laHeDiaLy(he)) return { loai: "dien-tich", giaTri: dienTichVanh(lonlat.slice(0, -1).map(hamDoi(WGS84, he))), cachTinh: "trên mặt phẳng chiếu của hệ làm việc" };
        return { loai: "dien-tich", giaTri: getArea(g), cachTinh: "trắc địa trên mặt cầu (chưa chọn hệ phẳng làm việc)" };
      }
      return null;
    };
    let ngheThayDoi: (() => void) | null = null;
    draw.on("drawabort", () => void (dangVe.current = null));
    draw.on("drawstart", (e) => {
      dangVe.current = draw;
      src.clear();
      const g = e.feature.getGeometry()!;
      const f = () => (p.cheDo === "do-dai" || p.cheDo === "do-dien-tich" || props.current.doKhiVe ? props.current.onDo(tinhDo(g)) : undefined);
      g.on("change", f);
      ngheThayDoi = () => g.un("change", f);
    });
    draw.on("drawend", (e) => {
      dangVe.current = null;
      ngheThayDoi?.();
      const g = e.feature.getGeometry()!;
      const cd = props.current.cheDo;
      if (cd === "do-dai" || cd === "do-dien-tich") {
        props.current.onDo(tinhDo(g));
        return;
      }
      const td: ToaDo[] =
        g instanceof Point ? [toLonLat(g.getCoordinates()) as ToaDo] : g instanceof LineString ? g.getCoordinates().map((c) => toLonLat(c) as ToaDo) : (g as Polygon).getCoordinates()[0]!.slice(0, -1).map((c) => toLonLat(c) as ToaDo);
      setTimeout(() => src.clear(), 0);
      props.current.onVeXong(cd === "ve-diem" ? "diem" : cd === "ve-duong" ? "duong" : cd === "ve-vung" ? "vung" : cd === "khoanh" ? "khoanh" : cd === "tach-duong" ? "tach-duong" : "diem-khong-che", td);
    });
    return () => {
      dangVe.current = null;
      map.removeInteraction(draw);
      map.removeLayer(lop);
    };
  }, [p.cheDo]);

  // Bắt điểm khi vẽ, đo: Snap phải thêm SAU Draw; cập nhật theo lớp để bắt được cả hình vừa vẽ, bỏ lớp vừa ẩn.
  // Lớp lớn: chỉ lập chỉ mục các đối tượng trong khung đang nhìn (lập cho cả lớp sẽ đứng hình), đổi theo khung nhìn.
  const batHut = useRef(new Map<VectorSource, Snap>());
  useEffect(() => {
    const map = banDo.current!, cu = batHut.current;
    const can = new Set(p.batDiem && p.cheDo !== "chon" && p.cheDo !== "sua-dinh" && p.cheDo !== "bien-tap" ? [...lopDuLieu.current.values()].filter((v) => v.lop.hien && v.layer && v.lop.doiTuong.length < LOP_LON).map((v) => v.layer!.getSource()! as VectorSource) : []);
    for (const [s, x] of cu) if (!can.has(s)) map.removeInteraction(x), cu.delete(s);
    for (const s of can) {
      if (cu.has(s)) continue;
      const x = new Snap({ source: s, pixelTolerance: 12 });
      map.addInteraction(x);
      cu.set(s, x);
    }
  }, [p.cheDo, p.batDiem, p.duAn.lop]);
  useEffect(() => {
    const map = banDo.current!;
    let hut: Snap | null = null;
    const go = () => {
      if (hut) map.removeInteraction(hut);
      hut = null;
    };
    const dat = () => {
      go();
      const lon = p.batDiem && p.cheDo !== "chon" && p.cheDo !== "sua-dinh" && p.cheDo !== "bien-tap" ? [...lopDuLieu.current.values()].filter((v) => v.lop.hien && (v.nang || (v.layer && v.lop.doiTuong.length >= LOP_LON))) : [];
      if (!lon.length) return props.current.onBatLon?.(null);
      const kh = map.getView().calculateExtent(map.getSize()), ds: Feature<Geometry>[] = [];
      let dinh = 0;
      for (const v of lon) {
        if (v.nang) {
          const x = v.nang.trongKhung(kh, BAT_TOI_DA - dinh);
          if (!x) return props.current.onBatLon?.("xa");
          for (const f of x) (dinh += (f.getGeometry() as Point).getFlatCoordinates().length / 2), ds.push(f);
          continue;
        }
        for (const f of v.layer!.getSource()!.getFeaturesInExtent(kh) as Feature<Geometry>[]) {
          dinh += (f.getGeometry() as Point).getFlatCoordinates().length / 2;
          if (dinh > BAT_TOI_DA) return props.current.onBatLon?.("xa");
          ds.push(f);
        }
      }
      hut = new Snap({ features: new Collection(ds), pixelTolerance: 12 });
      map.addInteraction(hut);
      props.current.onBatLon?.("co");
    };
    // chờ một nhịp: Snap phải thêm sau Draw, và lớp lớn vừa đổi đã vá xong
    const h = setTimeout(dat, 0);
    map.on("moveend", dat);
    return () => (clearTimeout(h), map.un("moveend", dat), go());
  }, [p.cheDo, p.batDiem, p.duAn.lop]);
  // đổi công cụ là có Draw mới: gỡ hết để lần sau thêm lại phía sau Draw
  useEffect(() => () => {
    for (const x of batHut.current.values()) banDo.current?.removeInteraction(x);
    batHut.current.clear();
  }, [p.cheDo]);

  useImperativeHandle(ref, () => ({
    phongToi(lopId) {
      const map = banDo.current!;
      let ext: Extent | null = null;
      for (const [id, v] of lopDuLieu.current) {
        if (lopId && id !== lopId) continue;
        if (!v.lop.hien && !lopId) continue;
        const e = nguonCua(v)?.getExtent();
        if (e && !extentRong(e) && Number.isFinite(e[0])) ext = ext ? [Math.min(ext[0]!, e[0]!), Math.min(ext[1]!, e[1]!), Math.max(ext[2]!, e[2]!), Math.max(ext[3]!, e[3]!)] : e;
        if (v.anh && v.lop.anh && v.lop.he) {
          const f = sangWgs84(v.lop.he);
          const a = v.lop.anh;
          const g = [[0, 0], [a.rong, 0], [a.rong, a.cao], [0, a.cao]].map((c) => fromLonLat(f(apDung(a.affine, c as [number, number]))));
          const e2 = boundingExtent(g);
          ext = ext ? [Math.min(ext[0]!, e2[0]!), Math.min(ext[1]!, e2[1]!), Math.max(ext[2]!, e2[2]!), Math.max(ext[3]!, e2[3]!)] : e2;
        }
      }
      if (ext) map.getView().fit(ext, { padding: [40, 40, 40, 40], maxZoom: 20, duration: 300 });
      return !!ext;
    },
    phongToiDoiTuong(lopId, dtId) {
      const ft = nguonCua(lopDuLieu.current.get(lopId))?.getFeatureById(dtId);
      const g = ft?.getGeometry();
      if (g) banDo.current!.getView().fit(g.getExtent(), { padding: [80, 80, 80, 80], maxZoom: 20, duration: 300 });
    },
    phongToiKetQua(kq) {
      const ds = lopKetQua.current!.getSource()!.getFeatures().filter((f) => f.get("kq") === kq.id);
      if (!ds.length) return;
      const e = boundingExtent(ds.flatMap((f) => {
        const x = f.getGeometry()!.getExtent();
        return [[x[0]!, x[1]!], [x[2]!, x[3]!]];
      }));
      banDo.current!.getView().fit(e, { padding: [120, 120, 120, 120], maxZoom: 21, duration: 300 });
    },
    phongToiLonLat(lon, lat, z = 17) {
      banDo.current!.getView().animate({ center: fromLonLat([lon, lat]), zoom: z, duration: 300 });
    },
    phongToiKhung(k) {
      banDo.current!.getView().fit(transformExtent([...k], "EPSG:4326", "EPSG:3857"), { padding: [30, 30, 30, 30], duration: 300 });
    },
    bienTap: () => boBienTap.current,
    boDiemCuoi() {
      if (boBienTap.current?.boDiem()) return true;
      if (!dangVe.current) return false;
      dangVe.current.removeLastPoint();
      return true;
    },
    async chupAnh() {
      const map = banDo.current!;
      return new Promise<Uint8Array>((ok, loi) => {
        map.once("rendercomplete", () => {
          try {
            const size = map.getSize()!;
            const c = document.createElement("canvas");
            c.width = size[0]!;
            c.height = size[1]!;
            const ctx = c.getContext("2d")!;
            ctx.fillStyle = "#fff";
            ctx.fillRect(0, 0, c.width, c.height);
            for (const cv of Array.from(map.getViewport()!.querySelectorAll<HTMLCanvasElement>(".ol-layer canvas, canvas.ol-layer"))) {
              if (cv.width <= 0) continue;
              const op = (cv.parentNode as HTMLElement | null)?.style.opacity || cv.style.opacity;
              ctx.globalAlpha = op === "" ? 1 : Number(op);
              const m = cv.style.transform.match(/^matrix\(([^)]*)\)$/);
              if (m) ctx.setTransform(...(m[1]!.split(",").map(Number) as [number, number, number, number, number, number]));
              else ctx.setTransform(1, 0, 0, 1, 0, 0);
              ctx.drawImage(cv, 0, 0);
            }
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            c.toBlob(async (b) => (b ? ok(new Uint8Array(await b.arrayBuffer())) : loi(new Error("Không tạo được ảnh (ảnh nền chặn chia sẻ chéo nguồn — thử tắt nền)"))), "image/png");
          } catch (e) {
            loi(e as Error);
          }
        });
        map.renderSync();
      });
    },
    khungXem: () => banDo.current!.getView(),
    datDauTro(c) {
      if (!dauTro.current) {
        if (!c) return;
        const e = document.createElement("div");
        e.className = "dau-tro";
        dauTro.current = new Overlay({ element: e, positioning: "center-center", stopEvent: false });
        banDo.current!.addOverlay(dauTro.current);
      }
      dauTro.current.setPosition(c ? fromLonLat(c) : undefined);
    },
    async doKhung(ms, dung) {
      const map = banDo.current!, v = map.getView(), tam = v.getCenter()!, res = v.getResolution()!, rong = (map.getSize()?.[0] ?? 800) * res;
      // đổi khung nhìn từng khung hình như khi kéo bằng chuột: bản đồ coi là đang thao tác
      const chay = (f: (t: number) => void) => new Promise<number[]>((ok) => {
        const ra: number[] = [], dau = performance.now();
        let cu = 0;
        const buoc = (n: number) => {
          if (cu) ra.push(n - cu);
          cu = n;
          const t = (performance.now() - dau) / ms;
          if (t >= 1 || dung()) return ok(ra.slice(1));
          f(t);
          map.renderSync();
          requestAnimationFrame(buoc);
        };
        requestAnimationFrame(buoc);
      });
      v.beginInteraction();
      let keo: number[] = [], phong: number[] = [], veXong: number | null = null;
      try {
        keo = await chay((t) => v.setCenter([tam[0]! + Math.sin(t * 4 * Math.PI) * rong * 0.3, tam[1]! + Math.sin(t * 2 * Math.PI) * rong * 0.15]));
        v.setCenter(tam);
        phong = await chay((t) => v.setResolution(res * 2 ** (Math.sin(t * 4 * Math.PI) * 1.5)));
      } finally {
        // dừng ở chỗ chưa vẽ (lệch gần một màn hình) để đo thời gian vẽ thật, xong mới về chỗ cũ
        v.setCenter([tam[0]! + rong * 0.8, tam[1]!]);
        v.setResolution(res);
        const t = performance.now();
        const xong = new Promise<number | null>((ok) => {
          const h = setTimeout(() => ok(null), 15_000);
          map.once("rendercomplete", () => (clearTimeout(h), ok(performance.now() - t)));
        });
        v.endInteraction(0);
        map.render();
        veXong = await xong;
        v.setCenter(tam);
      }
      return { keo, phong, veXong };
    },
    tamNhin() {
      const v = banDo.current!.getView();
      const [lon, lat] = toLonLat(v.getCenter() ?? [0, 0]);
      return { lon: lon!, lat: lat!, z: v.getZoom() ?? 10 };
    },
    khungNhin() {
      const map = banDo.current!;
      const e = transformExtent(map.getView().calculateExtent(map.getSize()), "EPSG:3857", "EPSG:4326");
      return [e[0]!, e[1]!, e[2]!, e[3]!];
    },
  }));

  return <div ref={khung} className="ban-do-2d" data-ban-do="2d" />;
});

/** Kiểu nền dùng chung theo (kiểu lớp, loại đối tượng, đang chọn) — không tạo Style mới cho từng đối tượng mỗi lần vẽ. */
const boKieu = new WeakMap<object, Map<string, Style>>();
function kieuNen(k: LopDuLieu["kieu"], loai: string, daChon: boolean, mauRieng?: string): Style {
  let m = boKieu.get(k);
  if (!m) boKieu.set(k, (m = new Map()));
  const khoa = `${loai}|${daChon ? 1 : 0}|${mauRieng ?? ""}`;
  let st = m.get(khoa);
  if (!st) {
    const mau = daChon ? "#00e5ff" : (mauRieng ?? k.mau);
    // "none": chỉ vẽ viền mảnh, không tô nền (vd. lô ngoài quy hoạch — để thấy ảnh nền).
    if (mau === "none") {
      st = new Style({ stroke: new Stroke({ color: "rgba(255,255,255,0.45)", width: 0.8 }), image: new CircleStyle({ radius: k.coKyHieu, stroke: new Stroke({ color: "rgba(255,255,255,0.8)", width: 1 }) }) });
      m.set(khoa, st);
      return st;
    }
    st = new Style({
      stroke: new Stroke({ color: mauRgba(mau, k.doDuc), width: daChon ? k.netDay + 2 : k.netDay, lineDash: NET[k.kieuNet] as number[] | undefined }),
      fill: new Fill({ color: mauRgba(mau, daChon ? Math.max(0.35, k.doDucNen) : k.doDucNen) }),
      image: new CircleStyle({ radius: k.coKyHieu, fill: new Fill({ color: mauRgba(mau, k.doDuc) }), stroke: new Stroke({ color: "rgba(255,255,255,0.9)", width: 1.5 }) }),
    });
    m.set(khoa, st);
  }
  return st;
}
/** Nhiều kết quả hơn ngưỡng này thì vẽ dạng ảnh. */
const KQ_LON = 5000;
const boKieuKq = new Map<string, Style>(), chuKq = new WeakMap<object, Style>();
function kieuKetQua(ft: FeatureLike, res: number, chon: boolean): Style | Style[] {
  const loai = ft.get("loai") as string, khoa = `${loai}|${chon ? 1 : 0}`;
  let st = boKieuKq.get(khoa);
  if (!st) {
    const cao = loai.startsWith("CHONG_LAN") || loai === "NAM_TRONG", mau = cao ? "#ff1744" : loai === "GAN_KE" || loai === "GAN_TRUNG_DIEM" ? "#ff9100" : "#ffea00";
    st = new Style({
      stroke: new Stroke({ color: chon ? "#00e5ff" : mau, width: chon ? 4 : 3 }),
      fill: new Fill({ color: mauRgba(mau, chon ? 0.55 : 0.4) }),
      image: new CircleStyle({ radius: chon ? 9 : 7, stroke: new Stroke({ color: chon ? "#00e5ff" : mau, width: 3 }), fill: new Fill({ color: "rgba(0,0,0,0.2)" }) }),
    });
    boKieuKq.set(khoa, st);
  }
  const dt = ft.get("dt") as number | undefined, e = dt ? ft.getGeometry()!.getExtent() : null;
  // chữ diện tích chỉ hiện khi lọt trong phần chồng: phần hẹp hơn 24 điểm ảnh thì khỏi dựng chữ
  if (!e || (e[2]! - e[0]!) / res < 24) return st;
  let ch = chuKq.get(ft);
  if (!ch) chuKq.set(ft, (ch = new Style({ text: new Text({ text: chuDienTich(dt!), font: "600 12px 'Be Vietnam Pro', sans-serif", fill: new Fill({ color: "#fff" }), stroke: new Stroke({ color: "rgba(90,0,20,.9)", width: 3.5 }) }) })));
  return [st, ch];
}
const NEN_CHU = new Fill({ color: "#fff" });
const VIEN_CHU = new Stroke({ color: "rgba(0,0,0,0.85)", width: 3 });

function kieuDoiTuong(ft: FeatureLike, res: number, lop: LopDuLieu, chon: DoiTuongChon | null, lopLon: boolean): Style | Style[] {
  const k = lop.kieu;
  const daChon = chon?.lopId === lop.id && chon.dtId === ft.getId();
  const loai = ft.get("loaiDt") as string;
  // Lớp lớn: nhãn chỉ khi phóng gần (≤ 4 m/điểm ảnh) để không vẽ hàng trăm nghìn chữ cùng lúc.
  const nguongNhan = lopLon ? 4 : 20;
  const nhan = k.hienNhan && res < nguongNhan ? (ft.get("nhan") as string) : "";
  if (loai === "chu") {
    if (lopLon && res >= nguongNhan && !daChon) return [];
    const mau = daChon ? "#00e5ff" : k.mau;
    // chữ đặt bằng công cụ biên tập: đúng cỡ (mét) và hướng như khi xuất CAD
    if (lop.nguon === "ve" && Number(ft.get("cao")) > 0) {
      const co = (ft.get("cao") as number) / (res * Math.cos((21.3 * Math.PI) / 180)) * 1.35;
      return co < 5 ? [] : new Style({ text: new Text({ text: (ft.get("nhan") as string) || "", font: `${Math.min(200, co).toFixed(1)}px 'Be Vietnam Pro', sans-serif`, textAlign: "left", textBaseline: "alphabetic", rotation: (-(ft.get("xoay") as number) * Math.PI) / 180, fill: new Fill({ color: mauRgba(mau, k.doDuc) }), stroke: new Stroke({ color: "rgba(0,0,0,0.7)", width: 3 }) }) });
    }
    return new Style({ text: new Text({ text: (ft.get("nhan") as string) || "", font: "12px 'Be Vietnam Pro', sans-serif", fill: new Fill({ color: mauRgba(mau, k.doDuc) }), stroke: new Stroke({ color: "rgba(0,0,0,0.7)", width: 3 }) }) });
  }
  const mt = k.mauTheo;
  const nen = kieuNen(k, loai, daChon, mt ? (mt.bang[ft.get("nhomMau") as string] ?? mt.khac ?? k.mau) : undefined);
  if (!nhan) return nen;
  return [nen, new Style({ text: new Text({ text: nhan, offsetY: loai === "diem" ? -12 : 0, overflow: loai !== "vung", font: "600 12px 'Be Vietnam Pro', sans-serif", fill: NEN_CHU, stroke: VIEN_CHU }) })];
}

/** Lớp ảnh đã nắn: vẽ ảnh lên canvas theo phép affine ảnh → bản đồ (tuyến tính hóa tại 3 góc ảnh — đúng cho khu vực nhỏ). */
function lopAnh(lop: LopDuLieu): ImageLayer<ImageCanvasSource> {
  const a = lop.anh!;
  const f = sangWgs84(lop.he!);
  const img = new Image();
  img.src = a.dataUrl;
  const goc = [[0, 0], [a.rong, 0], [0, a.cao]].map((c) => fromLonLat(f(apDung(a.affine, c as [number, number]))));
  const src = new ImageCanvasSource({
    canvasFunction: (extent, _res, _pr, size) => {
      const c = document.createElement("canvas");
      c.width = size[0]!;
      c.height = size[1]!;
      if (!img.complete || !img.naturalWidth) return c;
      const sx = size[0]! / (extent[2]! - extent[0]!), sy = size[1]! / (extent[3]! - extent[1]!);
      const px = goc.map(([x, y]) => [(x! - extent[0]!) * sx, (extent[3]! - y!) * sy] as const);
      const ctx = c.getContext("2d")!;
      ctx.setTransform((px[1]![0] - px[0]![0]) / a.rong, (px[1]![1] - px[0]![1]) / a.rong, (px[2]![0] - px[0]![0]) / a.cao, (px[2]![1] - px[0]![1]) / a.cao, px[0]![0], px[0]![1]);
      ctx.drawImage(img, 0, 0);
      return c;
    },
    ratio: 1,
  });
  img.onload = () => src.changed();
  return new ImageLayer({ source: src });
}
