/**
 * Địa cầu 3D tích hợp (CesiumJS, Apache-2.0) — thay cho nhúng Google Earth: Google không cung cấp API nhúng Google Earth
 * cho ứng dụng (Google Earth API/plugin đã ngừng từ 12/2014; Photorealistic 3D Tiles cần khóa API Google Maps Platform
 * và có tính phí theo lượt dùng) → không dùng mặc định. Nút "Google Earth Pro" xuất KMZ và mở bằng phần mềm đã cài.
 * Không dùng Cesium ion (cần tài khoản/khóa): ảnh nền lấy cùng nguồn ô ảnh với bản đồ 2D.
 * Địa hình: ô độ cao mở của AWS (do-cao.ts), đối tượng trải lên mặt đất; tắt đi hoặc mất mạng thì là mặt phẳng WGS-84, độ cao 0.
 * Độ cao nguồn tính từ mực nước biển, đặt thẳng lên ellipsoid (bỏ qua độ lệch geoid khoảng 30 m): mọi thứ cùng nằm trên mặt đất nên hình xem không đổi.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import * as Cesium from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import { cacPhanVung, type DoiTuong, type DuAn, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { hamDoi, sangWgs84, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { khungWgs84 } from "../loi/phan-tich/vi-tri-xa";
import type { KetQuaChongLan } from "../loi/phan-tich/chong-lan";
import { chuanHoa, dungLopDan, timLopDan, timLopNang, veODan, type LopDan } from "./lop-dan-dat";
import { laLopNang, OAnhNang } from "./lop-nang";
import { soDinhCua } from "../loi/hinh-gon";
import { coGoiMaXaTinh, luoiDoCao, NGUON_DO_CAO } from "./do-cao";
import { docTtNen } from "./kho-nen";
import { veONgoaiTuyen } from "./tai-o-nen";
import { batDau3D, ghiSuKien } from "../nen/nhat-ky-may";
import { chiaNhom, CHI_TIET_THO_NHAT, DINH_DAN, giamChiTiet, TRAN_3D } from "./tran-do-hoa";
import { docCaiDat } from "../loi/cai-dat";
import type { BamPhai } from "./MenuBanDo";
import { NGUON_NEN, type ApiBanDo, type DoiTuongChon, type NenBanDo } from "./BanDo2D";

interface Props {
  duAn: DuAn;
  nen: NenBanDo;
  /** mốc ảnh vệ tinh cũ đang xem; null: ảnh hiện hành */
  anhLichSu: { url: string; ngay: string } | null;
  ketQua: KetQuaChongLan[];
  heKetQua: HeToaDo | null;
  /** Đối tượng đang chọn (ở 2D, bảng thuộc tính hoặc 3D): tô sáng. */
  chon: DoiTuongChon | null;
  onChon(c: DoiTuongChon | null): void;
  onChuotPhai?(b: BamPhai): void;
  /** Báo lớp không vẽ ở 3D vì quá nhiều đối tượng. */
  onCanhBao?: (thongBao: string) => void;
  onConTro(lonLat: [number, number] | null): void;
  /** Card đồ họa ngắt giữa chừng hoặc 3D vẽ lỗi: bên ngoài đóng 3D, quay về 2D. */
  onHong(loi: string): void;
}

export type ApiDiaCau = Pick<ApiBanDo, "chupAnh" | "phongToiLonLat" | "phongToiKhung" | "tamNhin"> & { phongToi(lopId?: string): void };

const mau = (hex: string, a: number) => Cesium.Color.fromCssColorString(hex).withAlpha(a);

/** Từng thửa trải lên mặt đất rất nặng (676 thửa: 3 giây một khung hình): từ ngần này đối tượng thì trải cả lớp thành ảnh. */
const DAN_TU = 40;
/** Số nhãn tối đa của một lớp trải thành ảnh. */
const NHAN_DAN = 1500;
/** Tổng số đỉnh vẽ ở 3D; quá mức này bộ nhớ card màn hình không chịu nổi. Lớp nặng (bản đồ xã) vẽ thành ô ảnh nên không tính vào đây. */
const GIOI_HAN_DINH = 3_000_000;
const GIOI_HAN_DIEM = 15_000;
/** Thứ tự trên mặt đất: các lớp, rồi kết quả chồng lấn, rồi viền đối tượng đang chọn. */
const Z_KET_QUA = 100_000, Z_CHON = 200_000;
const MAU_CHON = "#00e5ff";

const DIEM_LUOI = 33;
/** Nguồn địa hình cho Cesium; `loi` gọi khi không tải được ô nào quanh chỗ đang xem. */
const nguonDiaHinh = (loi: (coGoi: boolean) => void) => new Cesium.CustomHeightmapTerrainProvider({
  width: DIEM_LUOI, height: DIEM_LUOI, tilingScheme: new Cesium.WebMercatorTilingScheme(),
  callback: async (x, y, z) => {
    const l = await luoiDoCao(z, x, y, DIEM_LUOI);
    // có gói ngoại tuyến thì ô toàn cầu, ô xa Sơn La thiếu là bình thường, không báo
    if (!l) {
      const coGoi = !!(await docTtNen());
      if (!coGoi || !coGoiMaXaTinh(z, x, y)) loi(coGoi);
    }
    return l ?? new Float32Array(DIEM_LUOI * DIEM_LUOI);
  },
});

/** Nguồn ảnh cho lớp lớn trải trên địa hình. */
function nguonDan(ve: (z: number, x: number, y: number, co: number) => Promise<HTMLCanvasElement> | undefined, kh: [number, number, number, number]): Cesium.ImageryProvider {
  const CO = 512, ts = new Cesium.WebMercatorTilingScheme(), [tx, ty] = chuanHoa([kh[0], kh[3]]), [px, py] = chuanHoa([kh[2], kh[1]]);
  // mức nhỏ nhất: cả lớp nằm gọn trong tối đa 4 ô. Ô thô hơn chỉ còn vài điểm ảnh, kéo giãn ra thành mảng màu đặc
  const nhoNhat = Math.max(0, Math.min(18, Math.floor(-Math.log2(Math.max(px! - tx!, py! - ty!, 1e-7)))));
  const n = {
    tileWidth: CO, tileHeight: CO, maximumLevel: 20, minimumLevel: nhoNhat, tilingScheme: ts, rectangle: Cesium.Rectangle.fromDegrees(...kh), errorEvent: new Cesium.Event(), hasAlphaChannel: true, credit: undefined, proxy: undefined, tileDiscardPolicy: undefined,
    getTileCredits: () => [], pickFeatures: () => undefined,
    requestImage: (x: number, y: number, z: number) => {
      return ve(z, x, y, CO);
    },
  };
  return n as unknown as Cesium.ImageryProvider;
}

/** 3D chỉ vẽ khi có thay đổi, nhiều nhất ngần này hình một giây. */
const FPS_3D = 30;
/** Còn ô, hình đang tải thì vẽ tiếp theo nhịp này. */
const NHIP_TAI = 60;
const MAT_DO_HOA = "Card đồ họa vừa ngắt nên đã đóng địa cầu 3D, về bản đồ 2D. Dữ liệu không bị ảnh hưởng. Bấm 3D để mở lại; nếu lặp lại, bật \"Chế độ đồ họa nhẹ\" trong Cài đặt.";

function tenCard(c: HTMLCanvasElement): string {
  const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null, x = gl?.getExtension("WEBGL_debug_renderer_info");
  return gl ? String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "";
}
/** Ô ảnh đang nằm trên card, cộng từ bộ đệm của từng lớp ảnh. Cesium không công bố số này: bản sau đổi tên trường thì ra 0. */
function anhTrenCard(v: Cesium.Viewer): { o: number; mb: number } {
  type Anh = { sizeInBytes?: number };
  let o = 0, b = 0;
  for (let i = 0; i < v.imageryLayers.length; i++)
    for (const a of Object.values((v.imageryLayers.get(i) as unknown as { _imageryCache?: Record<string, { texture?: Anh; textureWebMercator?: Anh }> })._imageryCache ?? {})) {
      // ô nhỏ chỉ có bản Web Mercator, ô lớn có bản đã nắn theo kinh vĩ độ, có lúc có cả hai
      const ds = new Set([a.texture, a.textureWebMercator].filter((x): x is Anh => !!x));
      if (ds.size) o++;
      for (const x of ds) b += x.sizeInBytes ?? 0;
    }
  return { o, mb: b / 2 ** 20 };
}

type KhungDo = [number, number, number, number];
/** Hình của một lớp trải trên đất; nhiều lớp liền nhau vẽ chung vào một bộ ô ảnh. */
interface LoHinh { lop: LopDuLieu; dan?: LopDan; nang?: OAnhNang; khung: KhungDo; bao: Cesium.BoundingSphere }
/** Vẽ một ô từ các lớp của nhóm, lớp dưới trước. */
const veNhom = (ds: LoHinh[]) => {
  const k = ds.map((m) => { const [a, b] = chuanHoa([m.khung[0], m.khung[3]]), [c, d] = chuanHoa([m.khung[2], m.khung[1]]); return [a!, b!, c!, d!]; });
  return (z: number, x: number, y: number, co: number): Promise<HTMLCanvasElement> | undefined => {
    const n = 2 ** z, cham = ds.filter((_, i) => k[i]![0]! <= (x + 1) / n && k[i]![2]! >= x / n && k[i]![1]! <= (y + 1) / n && k[i]![3]! >= y / n);
    if (cham.some((m) => m.nang?.ban)) return undefined;
    // một lớp lỗi (luồng vẽ sập) thì thử lại một lần rồi bỏ riêng lớp đó, các lớp cùng nhóm vẫn hiện
    const veNang = (o: OAnhNang) => o.ve(z, x, y, co).catch(() => o.ve(z, x, y, co)).catch(() => () => undefined);
    return Promise.all(cham.map((m) => (m.nang ? veNang(m.nang) : (g: CanvasRenderingContext2D) => veODan(g, m.dan!, z, x, y, co)))).then((ve) => {
      const c = document.createElement("canvas");
      c.width = c.height = co;
      const g = c.getContext("2d")!;
      for (const v of ve) g.save(), v(g), g.restore();
      return c;
    });
  };
};
const hopKhung = (ds: LoHinh[]) => ds.reduce<KhungDo>((a, { khung: b }) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [180, 90, -180, -90]);

/** Màu nền theo bảng phân loại của lớp (như bản đồ 2D); "none" = chỉ vẽ viền. */
const mauCua = (lop: LopDuLieu, d: DoiTuong) => {
  const mt = lop.kieu.mauTheo;
  return mt ? (mt.bang[String(d.thuocTinh[mt.truong] ?? "")] ?? mt.khac ?? lop.kieu.mau) : lop.kieu.mau;
};

export const DiaCau3D = forwardRef<ApiDiaCau, Props>(function DiaCau3D(p, ref) {
  const khung = useRef<HTMLDivElement>(null);
  const viewer = useRef<Cesium.Viewer | null>(null);
  const daToi = useRef(false);
  /** Lô hình của lớp lớn; giữ lại khi lớp không đổi để không dựng lại lúc bật tắt lớp khác. */
  const loHinh = useRef(new Map<string, LoHinh>());
  /** Ảnh trải trên đất theo nhóm lớp, từ dưới lên. `cu`: ảnh trước đó, còn hiện tới khi ảnh mới tải xong để lớp khác không nháy. */
  const nhomAnh = useRef<{ ds: LoHinh[]; anh: Cesium.ImageryLayer; cu?: Cesium.ImageryLayer[]; khungVe: number; luc: number }[]>([]);
  const anhNen = useRef<Cesium.ImageryLayer | null>(null);
  const props = useRef(p);
  props.current = p;
  const [diaHinh, datDiaHinh] = useState(() => localStorage.getItem("bvtd-dia-hinh-3d") !== "0");
  const [heSo, datHeSo] = useState(1);
  const [matMang, datMatMang] = useState<false | "khong-goi" | "ngoai-goi">(false);
  const [doCao, datDoCao] = useState<number | null>(null);
  const coDiaHinh = useRef(diaHinh);
  coDiaHinh.current = diaHinh;

  useEffect(() => {
    Cesium.Ion.defaultAccessToken = "";
    const nhe = docCaiDat().mayYeu;
    let v: Cesium.Viewer;
    try {
      v = new Cesium.Viewer(khung.current!, {
      baseLayer: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: true,
      sceneModePicker: true,
      navigationHelpButton: false,
      animation: false,
      timeline: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false, // khung của Cesium nằm ở tâm hình, độ cao 0: lệch trên địa hình; đã có viền tô sáng
      terrainProvider: new Cesium.EllipsoidTerrainProvider(),
      requestRenderMode: true,
      maximumRenderTimeChange: Infinity,
      targetFrameRate: FPS_3D,
      msaaSamples: nhe ? 1 : 4,
      showRenderLoopErrors: false,
      // mặc định của Cesium là "high-performance" (ép card rời); xem bản đồ không cần tới
      contextOptions: { webgl: { powerPreference: "low-power", antialias: !nhe } },
    });
    } catch (e) {
      props.current.onHong(`Không mở được địa cầu 3D trên máy này (${e instanceof Error ? e.message : String(e)}). Bản đồ 2D vẫn dùng bình thường.`);
      return;
    }
    if (nhe) {
      v.scene.globe.maximumScreenSpaceError = 3;
      v.scene.globe.tileCacheSize = 40;
      v.scene.globe.preloadAncestors = false;
    }
    let henTai = 0, daHong = false;
    const hong = (s: string) => {
      if (daHong) return;
      daHong = true;
      ghiSuKien(s === MAT_DO_HOA ? "Card đồ họa ngắt, đóng 3D" : "3D vẽ lỗi, đóng 3D");
      v.useDefaultRenderLoop = false;
      // ra khỏi lượt vẽ đang lỗi rồi mới gỡ địa cầu
      setTimeout(() => viewer.current === v && props.current.onHong(s), 0);
    };
    const matNguCanh = () => hong(MAT_DO_HOA);
    v.scene.canvas.addEventListener("webglcontextlost", matNguCanh);
    v.scene.renderError.addEventListener((_: unknown, e: unknown) => hong((v.scene as unknown as { context?: { _gl?: WebGLRenderingContext } }).context?._gl?.isContextLost() ? MAT_DO_HOA : `Địa cầu 3D vẽ lỗi nên đã đóng, về bản đồ 2D. Dữ liệu không bị ảnh hưởng. (${e instanceof Error ? e.message : String(e)})`));
    // ô ảnh, độ cao tự cấp và hình trải trên đất xong lúc nào Cesium không biết để vẽ lại: còn việc dở thì vẽ tiếp theo nhịp, xong thì thôi
    v.scene.postRender.addEventListener(() => {
      // nhóm ảnh mới đã tải đủ (hoặc chờ quá 4 giây): hiện lên, bỏ ảnh cũ
      for (const n of nhomAnh.current) {
        if (!n.cu) continue;
        if ((++n.khungVe > 3 && v.scene.globe.tilesLoaded) || performance.now() - n.luc > 4000) {
          n.anh.alpha = 1;
          n.cu.forEach((a) => v.imageryLayers.remove(a));
          n.cu = undefined;
        }
        henTai ||= window.setTimeout(() => ((henTai = 0), v.isDestroyed() || v.scene.requestRender()), NHIP_TAI);
      }
      if (!henTai && (!v.scene.globe.tilesLoaded || !v.dataSourceDisplay.ready)) henTai = window.setTimeout(() => ((henTai = 0), v.isDestroyed() || v.scene.requestRender()), NHIP_TAI);
    });
    // số đo cho nhật ký máy
    let hinh = 0, lauNhat = 0, t0 = 0;
    v.scene.preRender.addEventListener(() => void (t0 = performance.now()));
    v.scene.postRender.addEventListener(() => (hinh++, void (lauNhat = Math.max(lauNhat, performance.now() - t0))));
    const thoiDo = batDau3D(tenCard(v.scene.canvas), () => {
      const r = { hinh, lauNhat, ...anhTrenCard(v) };
      hinh = lauNhat = 0;
      return r;
    });
    // trần ảnh trên card: vượt thì bớt chi tiết, Cesium tự bỏ các ô không còn dùng
    const tran = TRAN_3D(nhe);
    const henTran = window.setInterval(() => {
      if (document.hidden || daHong) return;
      const g = v.scene.globe, { mb } = anhTrenCard(v), moi = giamChiTiet(mb, tran, g.maximumScreenSpaceError);
      if (moi === g.maximumScreenSpaceError) return;
      if (g.tileCacheSize > 20) props.current.onCanhBao?.(`Địa cầu 3D dùng nhiều bộ nhớ card đồ họa (${Math.round(mb)} MB) nên đã tự giảm độ chi tiết. Tắt bớt lớp, hoặc về 2D rồi mở lại 3D để nét như cũ.`);
      g.maximumScreenSpaceError = moi;
      g.tileCacheSize = 20;
      ghiSuKien(`3D vượt trần ${tran} MB ảnh trên card, giảm chi tiết còn ${moi.toFixed(1)}/${CHI_TIET_THO_NHAT}`);
      v.scene.requestRender();
    }, 3000);
    const anHien = () => {
      if (daHong) return;
      v.useDefaultRenderLoop = !document.hidden;
      if (!document.hidden) v.scene.requestRender();
    };
    document.addEventListener("visibilitychange", anHien);
    (v.cesiumWidget.creditContainer as HTMLElement).style.display = "none";
    v.scene.globe.baseColor = Cesium.Color.fromCssColorString("#1d2430");
    v.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(103.9, 21.3, 250000) });
    const h = new Cesium.ScreenSpaceEventHandler(v.scene.canvas);
    const diemTren = (vt: Cesium.Cartesian2) => { const tia = coDiaHinh.current ? v.camera.getPickRay(vt) : undefined; return coDiaHinh.current ? tia && v.scene.globe.pick(tia, v.scene) : v.camera.pickEllipsoid(vt, v.scene.globe.ellipsoid); };
    /** Đối tượng dưới con trỏ. */
    const tim = (vt: Cesium.Cartesian2): DoiTuongChon | null => {
      const pick = v.scene.pick(vt) as { id?: Cesium.Entity | string } | undefined;
      if (!pick?.id && loHinh.current.size) {
        // lớp lớn, lớp nặng trải thành ảnh: tìm đối tượng theo tọa độ điểm bấm
        const c = diemTren(vt);
        if (c) {
          const g = Cesium.Cartographic.fromCartesian(c), ll: ToaDo = [Cesium.Math.toDegrees(g.longitude), Cesium.Math.toDegrees(g.latitude)], q = chuanHoa(ll);
          const mPx = (Cesium.Cartesian3.distance(v.camera.position, c) * 2 * Math.tan((v.camera.frustum as Cesium.PerspectiveFrustum).fovy! / 2)) / v.canvas.clientHeight;
          for (const l of [...props.current.duAn.lop].reverse()) { // lớp trên cùng trước
            const m = loHinh.current.get(l.id), dt = m?.nang ? timLopNang(l, ll, 6 * mPx) : m?.dan && timLopDan(m.dan, q, (6 * mPx) / 40_075_017 / Math.cos(g.latitude));
            if (dt) return { lopId: l.id, dtId: dt };
          }
        }
      }
      const id = typeof pick?.id === "string" ? pick.id : pick?.id?.id;
      if (id && id.includes("::")) {
        const [lopId, dtId] = id.split("::");
        return { lopId: lopId!, dtId: dtId! };
      }
      return null;
    };
    h.setInputAction((e: Cesium.ScreenSpaceEventHandler.PositionedEvent) => props.current.onChon(tim(e.position)), Cesium.ScreenSpaceEventType.LEFT_CLICK);
    // bấm chuột phải không kéo: menu (giữ và kéo chuột phải vẫn là phóng to, thu nhỏ)
    h.setInputAction((e: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      const c = diemTren(e.position), g = c && Cesium.Cartographic.fromCartesian(c), t = tim(e.position), r = v.canvas.getBoundingClientRect();
      props.current.onChuotPhai?.({ x: r.left + e.position.x, y: r.top + e.position.y, lonLat: g ? [Cesium.Math.toDegrees(g.longitude), Cesium.Math.toDegrees(g.latitude)] : null, tai: t ? [t] : [], dangVe: false });
    }, Cesium.ScreenSpaceEventType.RIGHT_CLICK);
    h.setInputAction((e: Cesium.ScreenSpaceEventHandler.MotionEvent) => {
      const tia = coDiaHinh.current ? v.camera.getPickRay(e.endPosition) : undefined;
      const c = tia ? v.scene.globe.pick(tia, v.scene) : v.camera.pickEllipsoid(e.endPosition, v.scene.globe.ellipsoid);
      if (!c) return datDoCao(null), props.current.onConTro(null);
      const g = Cesium.Cartographic.fromCartesian(c);
      datDoCao(coDiaHinh.current ? Math.round(v.scene.globe.getHeight(g) ?? NaN) : null);
      props.current.onConTro([Cesium.Math.toDegrees(g.longitude), Cesium.Math.toDegrees(g.latitude)]);
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);
    viewer.current = v;
    return () => {
      h.destroy();
      loHinh.current.forEach((m) => m.nang?.go());
      loHinh.current.clear();
      thoiDo();
      clearInterval(henTran);
      nhomAnh.current = [];
      clearTimeout(henTai);
      document.removeEventListener("visibilitychange", anHien);
      v.scene.canvas.removeEventListener("webglcontextlost", matNguCanh);
      const cv = v.scene.canvas, gl = (cv.getContext("webgl2") ?? cv.getContext("webgl")) as WebGLRenderingContext | null;
      v.destroy();
      viewer.current = null;
      daToi.current = false;
      // trả bộ nhớ card ngay, không chờ trình duyệt dọn
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  /** Vẽ lại sau khi đổi dữ liệu, cách hiện. */
  const veLai = () => viewer.current?.scene.requestRender();
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    localStorage.setItem("bvtd-dia-hinh-3d", diaHinh ? "1" : "0");
    datMatMang(false);
    v.terrainProvider = diaHinh ? nguonDiaHinh((g) => datMatMang(g ? "ngoai-goi" : "khong-goi")) : new Cesium.EllipsoidTerrainProvider();
    v.scene.globe.depthTestAgainstTerrain = diaHinh;
    veLai();
  }, [diaHinh]);
  useEffect(() => {
    if (viewer.current) viewer.current.scene.verticalExaggeration = diaHinh ? heSo : 1;
    veLai();
  }, [diaHinh, heSo]);
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    if (anhNen.current) v.imageryLayers.remove(anhNen.current);
    anhNen.current = null;
    if (p.nen !== "khong") {
      const c = NGUON_NEN[p.nen];
      const np = new Cesium.UrlTemplateImageryProvider({ url: (p.nen === "ve-tinh" && p.anhLichSu?.url) || c.url, maximumLevel: c.toiDa, credit: c.ghiNguon });
      if (p.nen === "ngoai-tuyen") np.requestImage = (x, y, z) => veONgoaiTuyen(z, x, y);
      anhNen.current = v.imageryLayers.addImageryProvider(np, 0);
    }
    veLai();
  }, [p.nen, p.anhLichSu]);

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    v.entities.suspendEvents();
    v.entities.removeAll();
    // có hay không có địa hình, mọi thứ đều trải lên mặt đất và xếp theo zIndex: đặt cùng độ cao 0 thì các lớp lẫn vào nhau
    const bamDat = { heightReference: Cesium.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: 5000 };
    let conLai = GIOI_HAN_DINH;
    const boQua: string[] = [], dungLo = new Set<string>();
    // Ảnh trải trên đất luôn nằm dưới hình vẽ rời: lớp nằm dưới một lớp ảnh thì cũng trải thành ảnh, thứ tự mới đúng như bản đồ 2D
    const laAnh = new Set<string>();
    for (const l of [...p.duAn.lop].reverse())
      if (l.he && l.hien && (laLopNang(l) || l.doiTuong.length >= DAN_TU || (!l.doiTuong.some((d) => d.loai === "diem" || d.loai === "chu") && l.doiTuong.reduce((s, d) => s + soDinhCua(d), 0) > DINH_DAN) || (laAnh.size && l.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong")))) laAnh.add(l.id);
    for (const [thuTu, lop] of p.duAn.lop.entries()) {
      if (!lop.he || !lop.hien) continue;
      const anh = laAnh.has(lop.id);
      const nang = laLopNang(lop), dinh = nang ? 0 : lop.doiTuong.reduce((s, d) => s + soDinhCua(d), 0);
      if (dinh > conLai) {
        boQua.push(`"${lop.ten}" (${lop.doiTuong.length.toLocaleString("vi-VN")} đối tượng, ${dinh.toLocaleString("vi-VN")} đỉnh)`);
        continue;
      }
      conLai -= dinh;
      if (anh) {
        dungLo.add(lop.id);
        const cu = loHinh.current.get(lop.id);
        if (!cu || cu.lop.doiTuong !== lop.doiTuong || cu.lop.kieu !== lop.kieu || cu.lop.he !== lop.he || !!cu.nang !== nang) {
          const f = sangWgs84(lop.he) as (d: ToaDo) => ToaDo;
          if (nang) {
            const kh = khungWgs84(lop.doiTuong, lop.he, 0)!;
            loHinh.current.set(lop.id, { lop, nang: new OAnhNang(lop), khung: kh, bao: Cesium.BoundingSphere.fromRectangle3D(Cesium.Rectangle.fromDegrees(...kh)) });
          } else {
            const dan = dungLopDan(lop.doiTuong, f, (d) => mauCua(lop, d), lop.kieu), kh = khungWgs84(lop.doiTuong, lop.he, 0)!;
            loHinh.current.set(lop.id, { lop, dan, khung: kh, bao: Cesium.BoundingSphere.fromRectangle3D(Cesium.Rectangle.fromDegrees(...kh)) });
          }
          // gỡ hình cũ sau khi đã có hình mới: lớp nặng chỉ đổi màu thì luồng vẽ giữ nguyên hình đã chiếu
          cu?.nang?.go();
        }
      }
      const f = sangWgs84(lop.he);
      const k = lop.kieu;
      const vt = (td: ToaDo[]) => Cesium.Cartesian3.fromDegreesArray(td.flatMap((d) => f(d)));
      // lớp lớn: chỉ điểm và chữ còn là thực thể riêng, có giới hạn số lượng
      const rieng = nang ? (k.hienNhan && lop.doiTuong.length <= NHAN_DAN ? lop.doiTuong.filter((d) => d.nhan) : []) : anh && !(k.hienNhan && lop.doiTuong.length <= NHAN_DAN) ? lop.doiTuong.filter((d) => d.loai === "diem" || d.loai === "chu") : lop.doiTuong;
      if (rieng.length > GIOI_HAN_DIEM) boQua.push(`${rieng.length.toLocaleString("vi-VN")} điểm, chữ của "${lop.ten}"`);
      for (const d of rieng.length > GIOI_HAN_DIEM ? [] : rieng) {
        const id = `${lop.id}::${d.id}`;
        const nhan = k.hienNhan && d.nhan ? { text: d.nhan, font: "13px sans-serif", fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, -14), distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 20000), ...bamDat } : undefined;
        if (nang || (anh && d.loai !== "diem" && d.loai !== "chu")) {
          // hình đã nằm trong ảnh trải trên đất, chỉ còn nhãn
          if (nhan) v.entities.add({ id, position: Cesium.BoundingSphere.fromPoints(vt(d.toaDo)).center, label: nhan });
        } else if (d.loai === "diem" || d.loai === "chu") {
          const [lon, lat] = f(d.toaDo[0]!);
          v.entities.add({ id, position: Cesium.Cartesian3.fromDegrees(lon, lat), point: d.loai === "diem" ? { pixelSize: k.coKyHieu * 2, color: mau(mauCua(lop, d) === "none" ? k.mau : mauCua(lop, d), k.doDuc), outlineColor: Cesium.Color.WHITE, outlineWidth: 1, ...bamDat } : undefined, label: nhan ?? (d.loai === "chu" ? { text: d.nhan ?? "", font: "12px sans-serif", fillColor: mau(k.mau, 1), ...bamDat } : undefined) });
        } else if (d.loai === "duong") {
          v.entities.add({ id, polyline: { positions: vt(d.toaDo), width: k.netDay, material: mau(mauCua(lop, d) === "none" ? k.mau : mauCua(lop, d), k.doDuc), clampToGround: true, zIndex: thuTu } });
        } else {
          cacPhanVung(d).forEach((ph, i) => {
          const ngoai = vt(ph.toaDo);
          const tam = Cesium.BoundingSphere.fromPoints(ngoai).center;
          v.entities.add({
            id: i ? `${id}::${i}` : id,
            position: tam,
            polygon: { hierarchy: new Cesium.PolygonHierarchy(ngoai, (ph.lo ?? []).map((l) => new Cesium.PolygonHierarchy(vt(l)))), material: mau(mauCua(lop, d) === "none" ? k.mau : mauCua(lop, d), mauCua(lop, d) === "none" ? 0 : k.doDucNen), outline: false, zIndex: thuTu },
            polyline: { positions: vt([...ph.toaDo, ph.toaDo[0]!]), width: k.netDay, material: mau(k.mau, k.doDuc), clampToGround: true, zIndex: thuTu },
            label: i ? undefined : nhan,
          });
          });
        }
      }
    }
    for (const [id, m] of loHinh.current) if (!dungLo.has(id)) m.nang?.go(), loHinh.current.delete(id);
    // `lop` xếp từ dưới lên (cuối danh sách = đầu bảng lớp): đưa lên lần lượt thì lớp cuối nằm trên cùng, như bản đồ 2D
    const cuNhom = nhomAnh.current, dung = new Set<(typeof cuNhom)[number]>();
    const moi = chiaNhom(p.duAn.lop.map((l) => l.id), dungLo).map((ids) => {
      const ds = ids.map((i) => loHinh.current.get(i)!), co = cuNhom.find((n) => !dung.has(n) && n.ds.length === ds.length && n.ds.every((m, i) => m === ds[i]));
      if (co) return dung.add(co), co;
      const kh = hopKhung(ds);
      return { ds, anh: v.imageryLayers.addImageryProvider(nguonDan(veNhom(ds), kh)), khungVe: 0, luc: performance.now() } as (typeof cuNhom)[number];
    });
    for (const n of cuNhom) {
      if (dung.has(n)) continue;
      // nhóm mới có chung lớp với nhóm cũ: nhóm cũ hiện tiếp cho tới khi nhóm mới đủ ảnh
      const ke = moi.filter((m) => !dung.has(m) && m.ds.some((x) => n.ds.some((y) => y.lop.id === x.lop.id)) && (m.ds.length > 1 || n.ds.length > 1)), thay = ke[0];
      if (!thay) { [n.anh, ...(n.cu ?? [])].forEach((a) => v.imageryLayers.remove(a)); continue; }
      // ảnh chưa kịp hiện thì bỏ, giữ ảnh đang hiện trước nó
      if (n.cu) v.imageryLayers.remove(n.anh);
      for (const m of ke) (m.cu ??= []), (m.anh.alpha = 0);
      thay.cu!.push(...(n.cu ?? [n.anh]));
    }
    nhomAnh.current = moi;
    for (const n of moi) for (const a of [...(n.cu ?? []), n.anh]) v.imageryLayers.raiseToTop(a);
    if (boQua.length) p.onCanhBao?.(`Địa cầu 3D không vẽ ${boQua.join(", ")} vì quá lớn (giới hạn ${GIOI_HAN_DINH.toLocaleString("vi-VN")} đỉnh, ${GIOI_HAN_DIEM.toLocaleString("vi-VN")} điểm mỗi lớp) — xem ở bản đồ 2D.`);
    if (p.heKetQua) {
      const f = hamDoi(p.heKetQua, WGS84);
      for (const k of p.ketQua) {
        if (!k.hinh) continue;
        const cao = k.loai.startsWith("CHONG_LAN") || k.loai === "NAM_TRONG";
        const m = cao ? "#ff1744" : "#ffea00";
        k.hinh.phan.forEach((ph, i) => {
          const id = `kq::${k.id}::${i}`;
          const pos = Cesium.Cartesian3.fromDegreesArray(ph.ngoai.flatMap((d) => f(d)));
          if (k.hinh!.loai === "vung") v.entities.add({ id, polygon: { hierarchy: pos, material: mau(m, 0.55), zIndex: Z_KET_QUA } });
          else if (k.hinh!.loai === "duong") v.entities.add({ id, polyline: { positions: pos, width: 4, material: mau(m, 1), clampToGround: true, zIndex: Z_KET_QUA } });
          else v.entities.add({ id, position: pos[0], point: { pixelSize: 12, color: mau(m, 1), ...bamDat } });
        });
      }
    }
    v.entities.resumeEvents();
    veLai();
    // Lần đầu mở địa cầu: đưa máy ảnh tới dữ liệu thay vì để ở độ cao 250 km (bản vẽ vài trăm mét chỉ thấy một chấm)
    if (!daToi.current && (v.entities.values.length || loHinh.current.size)) {
      daToi.current = true;
      toiDuLieu(0);
    }
  }, [p.duAn.lop, p.ketQua, p.heKetQua]);

  const dtChon = (() => {
    const l = p.chon && p.duAn.lop.find((x) => x.id === p.chon!.lopId);
    return l && l.he && l.hien ? { he: l.he, d: l.doiTuong.find((x) => x.id === p.chon!.dtId) } : null;
  })();
  useEffect(() => {
    const v = viewer.current, d = dtChon?.d;
    if (!v || !d) return;
    const f = sangWgs84(dtChon.he), nguon = new Cesium.CustomDataSource("dang-chon"), id = `${p.chon!.lopId}::${d.id}`;
    const vt = (td: ToaDo[]) => Cesium.Cartesian3.fromDegreesArray(td.flatMap((x) => f(x)));
    if (d.loai === "diem" || d.loai === "chu") nguon.entities.add({ id, position: vt(d.toaDo.slice(0, 1))[0], point: { pixelSize: 18, color: mau(MAU_CHON, 0.35), outlineColor: mau(MAU_CHON, 1), outlineWidth: 3, disableDepthTestDistance: 5000, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND } });
    else
      (d.loai === "duong" ? [d.toaDo] : cacPhanVung(d).flatMap((ph) => [ph.toaDo, ...(ph.lo ?? [])]).map((r) => [...r, r[0]!])).forEach((r, i) => {
        if (r.length > 1) nguon.entities.add({ id: `${id}::${i}`, polyline: { positions: vt(r), width: 5, material: mau(MAU_CHON, 1), clampToGround: true, zIndex: Z_CHON } });
      });
    void v.dataSources.add(nguon).then(veLai);
    return () => { if (viewer.current === v) v.dataSources.remove(nguon, true), veLai(); };
  }, [dtChon?.d, dtChon?.he]);

  /** Bay tới hình cầu bao ở độ cao 0; có địa hình thì nâng lên đúng mặt đất trước (nếu không máy ảnh sẽ chui dưới núi). */
  const bay = async (b: Cesium.BoundingSphere, giay: number) => {
    const v = viewer.current!;
    if (coDiaHinh.current) {
      const c = Cesium.Cartographic.fromCartesian(b.center), [m] = await Cesium.sampleTerrain(v.terrainProvider, 11, [c]).catch(() => [c]);
      if (viewer.current !== v) return;
      b = new Cesium.BoundingSphere(Cesium.Cartesian3.fromRadians(c.longitude, c.latitude, (m?.height || 0) * v.scene.verticalExaggeration), Math.max(b.radius, 60));
    }
    v.camera.flyToBoundingSphere(b, { duration: giay });
  };
  const toiDuLieu = (giay: number) => {
    const v = viewer.current;
    if (!v) return;
    if (!loHinh.current.size && !coDiaHinh.current) {
      if (v.entities.values.length) void (giay ? v.flyTo(v.entities, { duration: giay }) : v.zoomTo(v.entities));
      return;
    }
    const t = v.clock.currentTime, bao = [...loHinh.current.values()].map((m) => m.bao);
    for (const e of v.entities.values) { const c = e.position?.getValue(t) ?? (e.polyline?.positions?.getValue(t) as Cesium.Cartesian3[] | undefined)?.[0]; if (c) bao.push(new Cesium.BoundingSphere(c, 50)); }
    if (bao.length) void bay(Cesium.BoundingSphere.fromBoundingSpheres(bao), giay);
  };
  useImperativeHandle(ref, () => ({
    phongToi(lopId) {
      const lop = lopId ? props.current.duAn.lop.find((l) => l.id === lopId) : undefined, k = lop?.he ? khungWgs84(lop.doiTuong, lop.he, 0) : null;
      if (k) this.phongToiKhung(k);
      else if (!lopId) toiDuLieu(1);
    },
    phongToiKhung([x0, y0, x1, y1]) {
      const b = Cesium.BoundingSphere.fromRectangle3D(Cesium.Rectangle.fromDegrees(x0!, y0!, x1!, y1!));
      b.radius = Math.max(b.radius, 60);
      if (viewer.current) void bay(b, 1);
    },
    phongToiLonLat(lon, lat) {
      if (coDiaHinh.current && viewer.current) void bay(new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(lon, lat), 600), 1);
      else viewer.current?.camera.flyTo({ destination: Cesium.Cartesian3.fromDegrees(lon, lat, 1500), duration: 1 });
    },
    tamNhin() {
      const v = viewer.current!, r = v.canvas, tam = new Cesium.Cartesian2(r.clientWidth / 2, r.clientHeight / 2), tia = v.camera.getPickRay(tam);
      // nhìn lên trời: lấy chỗ ngay dưới máy ảnh
      const c = (tia && v.scene.globe.pick(tia, v.scene)) || v.camera.positionWC, g = Cesium.Cartographic.fromCartesian(c), xa = c === v.camera.positionWC ? g.height : Cesium.Cartesian3.distance(v.camera.positionWC, c);
      const mPx = (Math.max(1, xa) * 2 * Math.tan((v.camera.frustum as Cesium.PerspectiveFrustum).fovy! / 2)) / r.clientHeight;
      return { lon: Cesium.Math.toDegrees(g.longitude), lat: Cesium.Math.toDegrees(g.latitude), z: Math.min(20, Math.max(1, Math.log2((156543.034 * Math.cos(g.latitude)) / mPx))) };
    },
    async chupAnh() {
      const v = viewer.current!;
      // vẽ và chụp liền một mạch: không giữ sẵn bộ đệm hình nên chụp muộn hơn sẽ ra ảnh trống
      v.scene.requestRender();
      v.render();
      const b = await new Promise<Blob | null>((ok) => v.scene.canvas.toBlob(ok, "image/png"));
      if (!b) throw new Error("Không chụp được địa cầu 3D");
      return new Uint8Array(await b.arrayBuffer());
    },
  }));

  return (
    <div className="dia-cau-3d">
      <div ref={khung} className="dia-cau-3d" data-ban-do="3d" />
      <div className="hop-dia-hinh" data-dia-hinh={diaHinh ? 1 : 0}>
        <label className="chk"><input type="checkbox" checked={diaHinh} onChange={(e) => datDiaHinh(e.target.checked)} data-truong="dia-hinh-3d" /> Địa hình núi, sông</label>
        {diaHinh && <label>Phóng độ cao <select value={heSo} onChange={(e) => datHeSo(Number(e.target.value))} data-truong="phong-do-cao"><option value={1}>đúng tỷ lệ</option><option value={1.5}>1,5 lần</option><option value={2}>2 lần</option><option value={3}>3 lần</option></select></label>}
        {diaHinh && matMang !== "khong-goi" && doCao !== null && Math.abs(doCao) >= 1 && Number.isFinite(doCao) && <span data-do-cao={doCao}>Độ cao tại con trỏ: khoảng {doCao.toLocaleString("vi-VN")} m</span>}
        {diaHinh && matMang === "khong-goi" && <span className="loi">Chưa tải được dữ liệu độ cao (cần mạng): chỗ thiếu hiện mặt phẳng.</span>}
        {diaHinh && matMang === "ngoai-goi" && <span>Đang dùng độ cao trong máy. Ngoài tỉnh Sơn La không có số liệu, hiện mặt phẳng.</span>}
        {diaHinh && <small>{NGUON_DO_CAO}. Chỉ để xem.</small>}
      </div>
    </div>
  );
});

export default DiaCau3D;
