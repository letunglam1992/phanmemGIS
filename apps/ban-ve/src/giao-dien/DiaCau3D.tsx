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
import { NGUON_NEN, type ApiBanDo, type DoiTuongChon, type NenBanDo } from "./BanDo2D";

interface Props {
  duAn: DuAn;
  nen: NenBanDo;
  ketQua: KetQuaChongLan[];
  heKetQua: HeToaDo | null;
  onChon(c: DoiTuongChon | null): void;
  /** Báo lớp không vẽ ở 3D vì quá nhiều đối tượng. */
  onCanhBao?: (thongBao: string) => void;
  onConTro(lonLat: [number, number] | null): void;
}

export type ApiDiaCau = Pick<ApiBanDo, "chupAnh" | "phongToiLonLat" | "phongToiKhung"> & { phongToi(lopId?: string): void };

const mau = (hex: string, a: number) => Cesium.Color.fromCssColorString(hex).withAlpha(a);

/** Lớp từ ngần này đối tượng thì gộp thành lô hình (Primitive) thay cho từng thực thể Cesium: nhẹ hơn nhiều lần, chọn vẫn được. */
const GOP_TU = 800;
/** Trên địa hình, từng thửa bám đất nặng hơn nhiều (676 thửa: 3 giây một khung hình): từ ngần này đối tượng thì trải lớp thành ảnh. */
const DAN_TU = 40;
/** Số nhãn tối đa của một lớp trải thành ảnh. */
const NHAN_DAN = 1500;
/** Tổng số đỉnh vẽ ở 3D; quá mức này bộ nhớ card màn hình không chịu nổi. Lớp nặng (bản đồ xã) vẽ thành ô ảnh nên không tính vào đây. */
const GIOI_HAN_DINH = 3_000_000;
const DT_MOI_LO = 4000;
const GIOI_HAN_DIEM = 15_000;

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
function nguonDan(ve: (z: number, x: number, y: number, co: number) => HTMLCanvasElement | Promise<HTMLCanvasElement> | undefined, kh: [number, number, number, number]): Cesium.ImageryProvider {
  const CO = 512, ts = new Cesium.WebMercatorTilingScheme(), [tx, ty] = chuanHoa([kh[0], kh[3]]), [px, py] = chuanHoa([kh[2], kh[1]]);
  // mức nhỏ nhất: cả lớp nằm gọn trong tối đa 4 ô. Ô thô hơn chỉ còn vài điểm ảnh, kéo giãn ra thành mảng màu đặc
  const nhoNhat = Math.max(0, Math.min(18, Math.floor(-Math.log2(Math.max(px! - tx!, py! - ty!, 1e-7)))));
  const n = {
    tileWidth: CO, tileHeight: CO, maximumLevel: 20, minimumLevel: nhoNhat, tilingScheme: ts, rectangle: Cesium.Rectangle.fromDegrees(...kh), errorEvent: new Cesium.Event(), hasAlphaChannel: true, credit: undefined, proxy: undefined, tileDiscardPolicy: undefined,
    getTileCredits: () => [], pickFeatures: () => undefined,
    requestImage: (x: number, y: number, z: number) => {
      const c = ve(z, x, y, CO);
      return c && Promise.resolve(c);
    },
  };
  return n as unknown as Cesium.ImageryProvider;
}

const veDan = (l: LopDan) => (z: number, x: number, y: number, co: number) => {
  const c = document.createElement("canvas");
  c.width = c.height = co;
  veODan(c.getContext("2d")!, l, z, x, y, co);
  return c;
};

/** Lớp lớn: mỗi lô một Primitive nền và một Primitive viền, dựng ở luồng phụ của Cesium. Id của từng hình = id thực thể cũ để bấm chọn. */
function dungLoHinh(lop: LopDuLieu, f: (d: ToaDo) => ToaDo): { hinh: Cesium.Primitive[]; bao: Cesium.BoundingSphere } {
  const k = lop.kieu, hinh: Cesium.Primitive[] = [], bao: Cesium.BoundingSphere[] = [];
  let nen: Cesium.GeometryInstance[] = [], net: Cesium.GeometryInstance[] = [];
  const vt = (td: ToaDo[]) => Cesium.Cartesian3.fromDegreesArray(td.flatMap((d) => f(d)));
  // cạnh dài hơn ~1 km phải uốn theo mặt cầu; cạnh ngắn nối thẳng (võng dưới 2 cm) để không sinh thêm đỉnh
  const dai = (v: Cesium.Cartesian3[]) => v.some((c, i) => i > 0 && Cesium.Cartesian3.distanceSquared(c, v[i - 1]!) > 1e6);
  const xa = () => {
    const them = (ds: Cesium.GeometryInstance[], appearance: Cesium.Appearance) => ds.length && hinh.push(new Cesium.Primitive({ geometryInstances: ds, appearance, asynchronous: true, releaseGeometryInstances: true, allowPicking: true }));
    them(nen, new Cesium.PerInstanceColorAppearance({ flat: true, translucent: true, closed: false }));
    them(net, new Cesium.PolylineColorAppearance({ translucent: k.doDuc < 1 }));
    nen = [];
    net = [];
  };
  const themNet = (id: string, v: Cesium.Cartesian3[], c: Cesium.Color) => {
    const p = v.filter((x, i) => !i || !Cesium.Cartesian3.equals(x, v[i - 1]));
    if (p.length < 2) return;
    net.push(new Cesium.GeometryInstance({ id, geometry: new Cesium.PolylineGeometry({ positions: p, width: k.netDay, vertexFormat: Cesium.PolylineColorAppearance.VERTEX_FORMAT, arcType: dai(p) ? Cesium.ArcType.GEODESIC : Cesium.ArcType.NONE }), attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(c) } }));
  };
  lop.doiTuong.forEach((d, i) => {
    if (i && i % DT_MOI_LO === 0) xa();
    if (d.loai === "diem" || d.loai === "chu") return;
    const id = `${lop.id}::${d.id}`, m = mauCua(lop, d);
    if (d.loai === "duong") {
      const v = vt(d.toaDo);
      if (v.length) bao.push(Cesium.BoundingSphere.fromPoints(v));
      return themNet(id, v, mau(m === "none" ? k.mau : m, k.doDuc));
    }
    for (const ph of cacPhanVung(d)) {
      if (ph.toaDo.length < 3) continue;
      const v = vt(ph.toaDo), lo = (ph.lo ?? []).map(vt);
      bao.push(Cesium.BoundingSphere.fromPoints(v));
      if (m !== "none") nen.push(new Cesium.GeometryInstance({ id, geometry: new Cesium.PolygonGeometry({ polygonHierarchy: new Cesium.PolygonHierarchy(v, lo.map((x) => new Cesium.PolygonHierarchy(x))), height: 0, vertexFormat: Cesium.PerInstanceColorAppearance.FLAT_VERTEX_FORMAT }), attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(mau(m, k.doDucNen)) } }));
      for (const x of [v, ...lo]) themNet(id, [...x, x[0]!], mau(k.mau, k.doDuc));
    }
  });
  xa();
  return { hinh, bao: Cesium.BoundingSphere.fromBoundingSpheres(bao) };
}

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
  const loHinh = useRef(new Map<string, { lop: LopDuLieu; datDat: boolean; hinh: Cesium.Primitive[]; dan?: LopDan; nang?: OAnhNang; anh?: Cesium.ImageryLayer; bao: Cesium.BoundingSphere }>());
  const anhNen = useRef<Cesium.ImageryLayer | null>(null);
  const goLo = (m: { hinh: Cesium.Primitive[]; nang?: OAnhNang; anh?: Cesium.ImageryLayer }) => {
    m.hinh.forEach((x) => viewer.current!.scene.primitives.remove(x));
    if (m.anh) viewer.current!.imageryLayers.remove(m.anh);
    m.nang?.go();
  };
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
    const v = new Cesium.Viewer(khung.current!, {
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
      selectionIndicator: true,
      terrainProvider: new Cesium.EllipsoidTerrainProvider(),
      contextOptions: { webgl: { preserveDrawingBuffer: true } },
    });
    (v.cesiumWidget.creditContainer as HTMLElement).style.display = "none";
    v.scene.globe.baseColor = Cesium.Color.fromCssColorString("#1d2430");
    v.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(103.9, 21.3, 250000) });
    const h = new Cesium.ScreenSpaceEventHandler(v.scene.canvas);
    h.setInputAction((e: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      const pick = v.scene.pick(e.position) as { id?: Cesium.Entity | string } | undefined;
      if (!pick?.id && loHinh.current.size) {
        // lớp lớn trải trên địa hình, lớp nặng là ảnh: tìm đối tượng theo tọa độ điểm bấm
        const tia = coDiaHinh.current ? v.camera.getPickRay(e.position) : undefined, c = coDiaHinh.current ? tia && v.scene.globe.pick(tia, v.scene) : v.camera.pickEllipsoid(e.position, v.scene.globe.ellipsoid);
        if (c) {
          const g = Cesium.Cartographic.fromCartesian(c), ll: ToaDo = [Cesium.Math.toDegrees(g.longitude), Cesium.Math.toDegrees(g.latitude)], q = chuanHoa(ll);
          const mPx = (Cesium.Cartesian3.distance(v.camera.position, c) * 2 * Math.tan((v.camera.frustum as Cesium.PerspectiveFrustum).fovy! / 2)) / v.canvas.clientHeight;
          for (const l of props.current.duAn.lop) {
            const m = loHinh.current.get(l.id), dt = m?.nang ? timLopNang(l, ll, 6 * mPx) : m?.dan && timLopDan(m.dan, q, (6 * mPx) / 40_075_017 / Math.cos(g.latitude));
            if (dt) return props.current.onChon({ lopId: l.id, dtId: dt });
          }
        }
      }
      const id = typeof pick?.id === "string" ? pick.id : pick?.id?.id;
      if (id && id.includes("::")) {
        const [lopId, dtId] = id.split("::");
        props.current.onChon({ lopId: lopId!, dtId: dtId! });
      } else props.current.onChon(null);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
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
      v.destroy();
      viewer.current = null;
      daToi.current = false;
    };
  }, []);

  useEffect(() => {
    const v = viewer.current!;
    localStorage.setItem("bvtd-dia-hinh-3d", diaHinh ? "1" : "0");
    datMatMang(false);
    v.terrainProvider = diaHinh ? nguonDiaHinh((g) => datMatMang(g ? "ngoai-goi" : "khong-goi")) : new Cesium.EllipsoidTerrainProvider();
    v.scene.globe.depthTestAgainstTerrain = diaHinh;
  }, [diaHinh]);
  useEffect(() => {
    viewer.current!.scene.verticalExaggeration = diaHinh ? heSo : 1;
  }, [diaHinh, heSo]);
  useEffect(() => {
    const v = viewer.current!;
    if (anhNen.current) v.imageryLayers.remove(anhNen.current);
    anhNen.current = null;
    if (p.nen !== "khong") {
      const c = NGUON_NEN[p.nen];
      const np = new Cesium.UrlTemplateImageryProvider({ url: c.url, maximumLevel: c.toiDa, credit: c.ghiNguon });
      if (p.nen === "ngoai-tuyen") np.requestImage = (x, y, z) => veONgoaiTuyen(z, x, y);
      anhNen.current = v.imageryLayers.addImageryProvider(np, 0);
    }
  }, [p.nen]);

  useEffect(() => {
    const v = viewer.current!;
    v.entities.suspendEvents();
    v.entities.removeAll();
    // có địa hình: mọi thứ trải lên mặt đất; không có: đặt ở độ cao 0
    const bamDat = diaHinh ? { heightReference: Cesium.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: 5000 } : {};
    const cao0 = diaHinh ? {} : { height: 0 };
    let conLai = GIOI_HAN_DINH;
    const boQua: string[] = [], dungLo = new Set<string>();
    for (const lop of p.duAn.lop) {
      if (!lop.he || !lop.hien) continue;
      const nang = laLopNang(lop), dinh = nang ? 0 : lop.doiTuong.reduce((s, d) => s + soDinhCua(d), 0);
      if (dinh > conLai) {
        boQua.push(`"${lop.ten}" (${lop.doiTuong.length.toLocaleString("vi-VN")} đối tượng, ${dinh.toLocaleString("vi-VN")} đỉnh)`);
        continue;
      }
      conLai -= dinh;
      const gop = nang || lop.doiTuong.length >= (diaHinh ? DAN_TU : GOP_TU);
      if (gop) {
        dungLo.add(lop.id);
        const cu = loHinh.current.get(lop.id);
        if (!cu || cu.lop.doiTuong !== lop.doiTuong || cu.lop.kieu !== lop.kieu || cu.lop.he !== lop.he || !!cu.nang !== nang || (!nang && cu.datDat !== diaHinh)) {
          const f = sangWgs84(lop.he) as (d: ToaDo) => ToaDo;
          if (nang) {
            const o = new OAnhNang(lop), kh = khungWgs84(lop.doiTuong, lop.he, 0)!;
            loHinh.current.set(lop.id, { lop, datDat: diaHinh, hinh: [], nang: o, anh: v.imageryLayers.addImageryProvider(nguonDan((z, x, y, co) => o.ve(z, x, y, co), kh)), bao: Cesium.BoundingSphere.fromRectangle3D(Cesium.Rectangle.fromDegrees(...kh)) });
          } else if (diaHinh) {
            const dan = dungLopDan(lop.doiTuong, f, (d) => mauCua(lop, d), lop.kieu), kh = khungWgs84(lop.doiTuong, lop.he, 0)!;
            loHinh.current.set(lop.id, { lop, datDat: true, hinh: [], dan, anh: v.imageryLayers.addImageryProvider(nguonDan(veDan(dan), kh)), bao: Cesium.BoundingSphere.fromRectangle3D(Cesium.Rectangle.fromDegrees(...kh)) });
          } else {
            const m = dungLoHinh(lop, f);
            m.hinh.forEach((x) => v.scene.primitives.add(x));
            loHinh.current.set(lop.id, { lop, datDat: false, ...m });
          }
          // gỡ hình cũ sau khi đã có hình mới: lớp nặng chỉ đổi màu thì luồng vẽ giữ nguyên hình đã chiếu
          if (cu) goLo(cu);
        }
      }
      const f = sangWgs84(lop.he);
      const k = lop.kieu;
      const vt = (td: ToaDo[]) => Cesium.Cartesian3.fromDegreesArray(td.flatMap((d) => f(d)));
      // lớp lớn: chỉ điểm và chữ còn là thực thể riêng, có giới hạn số lượng
      const rieng = nang ? (k.hienNhan && lop.doiTuong.length <= NHAN_DAN ? lop.doiTuong.filter((d) => d.nhan) : []) : gop && !(diaHinh && k.hienNhan && lop.doiTuong.length <= NHAN_DAN) ? lop.doiTuong.filter((d) => d.loai === "diem" || d.loai === "chu") : lop.doiTuong;
      if (rieng.length > GIOI_HAN_DIEM) boQua.push(`${rieng.length.toLocaleString("vi-VN")} điểm, chữ của "${lop.ten}"`);
      for (const d of rieng.length > GIOI_HAN_DIEM ? [] : rieng) {
        const id = `${lop.id}::${d.id}`;
        const nhan = k.hienNhan && d.nhan ? { text: d.nhan, font: "13px sans-serif", fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, -14), distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 20000), ...bamDat } : undefined;
        if (nang || (gop && d.loai !== "diem" && d.loai !== "chu")) {
          // hình đã nằm trong ảnh trải trên đất, chỉ còn nhãn
          if (nhan) v.entities.add({ id, position: Cesium.BoundingSphere.fromPoints(vt(d.toaDo)).center, label: nhan });
        } else if (d.loai === "diem" || d.loai === "chu") {
          const [lon, lat] = f(d.toaDo[0]!);
          v.entities.add({ id, position: Cesium.Cartesian3.fromDegrees(lon, lat), point: d.loai === "diem" ? { pixelSize: k.coKyHieu * 2, color: mau(mauCua(lop, d) === "none" ? k.mau : mauCua(lop, d), k.doDuc), outlineColor: Cesium.Color.WHITE, outlineWidth: 1, ...bamDat } : undefined, label: nhan ?? (d.loai === "chu" ? { text: d.nhan ?? "", font: "12px sans-serif", fillColor: mau(k.mau, 1), ...bamDat } : undefined) });
        } else if (d.loai === "duong") {
          v.entities.add({ id, polyline: { positions: vt(d.toaDo), width: k.netDay, material: mau(mauCua(lop, d) === "none" ? k.mau : mauCua(lop, d), k.doDuc), clampToGround: diaHinh } });
        } else {
          cacPhanVung(d).forEach((ph, i) => {
          const ngoai = vt(ph.toaDo);
          const tam = Cesium.BoundingSphere.fromPoints(ngoai).center;
          v.entities.add({
            id: i ? `${id}::${i}` : id,
            position: tam,
            polygon: { hierarchy: new Cesium.PolygonHierarchy(ngoai, (ph.lo ?? []).map((l) => new Cesium.PolygonHierarchy(vt(l)))), material: mau(mauCua(lop, d) === "none" ? k.mau : mauCua(lop, d), mauCua(lop, d) === "none" ? 0 : k.doDucNen), outline: false, ...cao0 },
            polyline: { positions: vt([...ph.toaDo, ph.toaDo[0]!]), width: k.netDay, material: mau(k.mau, k.doDuc), clampToGround: diaHinh },
            label: i ? undefined : nhan,
          });
          });
        }
      }
    }
    for (const [id, m] of loHinh.current) if (!dungLo.has(id)) goLo(m), loHinh.current.delete(id);
    // lớp đứng đầu bảng nằm trên cùng
    for (const l of [...p.duAn.lop].reverse()) { const a = loHinh.current.get(l.id)?.anh; if (a) v.imageryLayers.raiseToTop(a); }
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
          if (k.hinh!.loai === "vung") v.entities.add({ id, polygon: { hierarchy: pos, material: mau(m, 0.55), ...(diaHinh ? {} : { height: 0.5 }) } });
          else if (k.hinh!.loai === "duong") v.entities.add({ id, polyline: { positions: pos, width: 4, material: mau(m, 1), clampToGround: diaHinh } });
          else v.entities.add({ id, position: pos[0], point: { pixelSize: 12, color: mau(m, 1), ...bamDat } });
        });
      }
    }
    v.entities.resumeEvents();
    // Lần đầu mở địa cầu: đưa máy ảnh tới dữ liệu thay vì để ở độ cao 250 km (bản vẽ vài trăm mét chỉ thấy một chấm)
    if (!daToi.current && (v.entities.values.length || loHinh.current.size)) {
      daToi.current = true;
      toiDuLieu(0);
    }
  }, [p.duAn.lop, p.ketQua, p.heKetQua, diaHinh]);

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
    async chupAnh() {
      const v = viewer.current!;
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
