/**
 * Địa cầu 3D tích hợp (CesiumJS, Apache-2.0) — thay cho nhúng Google Earth: Google không cung cấp API nhúng Google Earth
 * cho ứng dụng (Google Earth API/plugin đã ngừng từ 12/2014; Photorealistic 3D Tiles cần khóa API Google Maps Platform
 * và có tính phí theo lượt dùng) → không dùng mặc định. Nút "Google Earth Pro" xuất KMZ và mở bằng phần mềm đã cài.
 * Không dùng Cesium ion (cần tài khoản/khóa): ảnh nền lấy cùng nguồn ô ảnh với bản đồ 2D, địa hình là ellipsoid WGS-84
 * (chưa có mô hình độ cao — đối tượng đặt trên mặt ellipsoid, độ cao 0).
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as Cesium from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import { cacPhanVung, type DuAn, type ToaDo } from "../loi/kieu";
import { hamDoi, sangWgs84, WGS84, type HeToaDo } from "../loi/he-toa-do";
import type { KetQuaChongLan } from "../loi/phan-tich/chong-lan";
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

export type ApiDiaCau = Pick<ApiBanDo, "phongToi" | "chupAnh" | "phongToiLonLat">;

const mau = (hex: string, a: number) => Cesium.Color.fromCssColorString(hex).withAlpha(a);

const GIOI_HAN_3D = 15_000;

export const DiaCau3D = forwardRef<ApiDiaCau, Props>(function DiaCau3D(p, ref) {
  const khung = useRef<HTMLDivElement>(null);
  const viewer = useRef<Cesium.Viewer | null>(null);
  const daToi = useRef(false);
  const props = useRef(p);
  props.current = p;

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
      const pick = v.scene.pick(e.position) as { id?: Cesium.Entity } | undefined;
      const id = pick?.id?.id;
      if (id && id.includes("::")) {
        const [lopId, dtId] = id.split("::");
        props.current.onChon({ lopId: lopId!, dtId: dtId! });
      } else props.current.onChon(null);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    h.setInputAction((e: Cesium.ScreenSpaceEventHandler.MotionEvent) => {
      const c = v.camera.pickEllipsoid(e.endPosition, v.scene.globe.ellipsoid);
      if (!c) return props.current.onConTro(null);
      const g = Cesium.Cartographic.fromCartesian(c);
      props.current.onConTro([Cesium.Math.toDegrees(g.longitude), Cesium.Math.toDegrees(g.latitude)]);
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);
    viewer.current = v;
    return () => {
      h.destroy();
      v.destroy();
      viewer.current = null;
      daToi.current = false;
    };
  }, []);

  useEffect(() => {
    const v = viewer.current!;
    v.imageryLayers.removeAll();
    if (p.nen !== "khong") {
      const c = NGUON_NEN[p.nen];
      v.imageryLayers.addImageryProvider(new Cesium.UrlTemplateImageryProvider({ url: c.url, maximumLevel: c.toiDa, credit: c.ghiNguon }));
    }
  }, [p.nen]);

  useEffect(() => {
    const v = viewer.current!;
    v.entities.suspendEvents();
    v.entities.removeAll();
    // Địa cầu 3D vẽ từng đối tượng thành thực thể Cesium: quá ~15 000 đối tượng sẽ rất chậm/treo.
    // Lớp vượt ngân sách còn lại thì bỏ qua và báo — xem lớp đó ở bản đồ 2D (vẽ dạng ảnh, chịu được lớp rất lớn).
    let conLai = GIOI_HAN_3D;
    const boQua: string[] = [];
    for (const lop of p.duAn.lop) {
      if (!lop.he || !lop.hien) continue;
      if (lop.doiTuong.length > conLai) {
        boQua.push(`"${lop.ten}" (${lop.doiTuong.length.toLocaleString("vi-VN")} đối tượng)`);
        continue;
      }
      conLai -= lop.doiTuong.length;
      const f = sangWgs84(lop.he);
      const k = lop.kieu;
      const vt = (td: ToaDo[]) => Cesium.Cartesian3.fromDegreesArray(td.flatMap((d) => f(d)));
      for (const d of lop.doiTuong) {
        const id = `${lop.id}::${d.id}`;
        const nhan = k.hienNhan && d.nhan ? { text: d.nhan, font: "13px sans-serif", fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, -14), distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 20000) } : undefined;
        if (d.loai === "diem" || d.loai === "chu") {
          const [lon, lat] = f(d.toaDo[0]!);
          v.entities.add({ id, position: Cesium.Cartesian3.fromDegrees(lon, lat), point: d.loai === "diem" ? { pixelSize: k.coKyHieu * 2, color: mau(k.mau, k.doDuc), outlineColor: Cesium.Color.WHITE, outlineWidth: 1 } : undefined, label: nhan ?? (d.loai === "chu" ? { text: d.nhan ?? "", font: "12px sans-serif", fillColor: mau(k.mau, 1) } : undefined) });
        } else if (d.loai === "duong") {
          v.entities.add({ id, polyline: { positions: vt(d.toaDo), width: k.netDay, material: mau(k.mau, k.doDuc) } });
        } else {
          cacPhanVung(d).forEach((ph, i) => {
          const ngoai = vt(ph.toaDo);
          const tam = Cesium.BoundingSphere.fromPoints(ngoai).center;
          v.entities.add({
            id: i ? `${id}::${i}` : id,
            position: tam,
            polygon: { hierarchy: new Cesium.PolygonHierarchy(ngoai, (ph.lo ?? []).map((l) => new Cesium.PolygonHierarchy(vt(l)))), material: mau(k.mau, k.doDucNen), outline: false, height: 0 },
            polyline: { positions: vt([...ph.toaDo, ph.toaDo[0]!]), width: k.netDay, material: mau(k.mau, k.doDuc) },
            label: i ? undefined : nhan,
          });
          });
        }
      }
    }
    if (boQua.length) p.onCanhBao?.(`Địa cầu 3D không vẽ lớp ${boQua.join(", ")} vì quá nhiều đối tượng (giới hạn ${GIOI_HAN_3D.toLocaleString("vi-VN")}) — xem các lớp này ở bản đồ 2D.`);
    if (p.heKetQua) {
      const f = hamDoi(p.heKetQua, WGS84);
      for (const k of p.ketQua) {
        if (!k.hinh) continue;
        const cao = k.loai.startsWith("CHONG_LAN") || k.loai === "NAM_TRONG";
        const m = cao ? "#ff1744" : "#ffea00";
        k.hinh.phan.forEach((ph, i) => {
          const id = `kq::${k.id}::${i}`;
          const pos = Cesium.Cartesian3.fromDegreesArray(ph.ngoai.flatMap((d) => f(d)));
          if (k.hinh!.loai === "vung") v.entities.add({ id, polygon: { hierarchy: pos, material: mau(m, 0.55), height: 0.5 } });
          else if (k.hinh!.loai === "duong") v.entities.add({ id, polyline: { positions: pos, width: 4, material: mau(m, 1) } });
          else v.entities.add({ id, position: pos[0], point: { pixelSize: 12, color: mau(m, 1) } });
        });
      }
    }
    v.entities.resumeEvents();
    // Lần đầu mở địa cầu: đưa máy ảnh tới dữ liệu thay vì để ở độ cao 250 km (bản vẽ vài trăm mét chỉ thấy một chấm)
    if (!daToi.current && v.entities.values.length) {
      daToi.current = true;
      void v.zoomTo(v.entities);
    }
  }, [p.duAn.lop, p.ketQua, p.heKetQua]);

  useImperativeHandle(ref, () => ({
    phongToi() {
      const v = viewer.current;
      if (v && v.entities.values.length) void v.flyTo(v.entities, { duration: 1 });
    },
    phongToiLonLat(lon, lat) {
      viewer.current?.camera.flyTo({ destination: Cesium.Cartesian3.fromDegrees(lon, lat, 1500), duration: 1 });
    },
    async chupAnh() {
      const v = viewer.current!;
      v.render();
      const b = await new Promise<Blob | null>((ok) => v.scene.canvas.toBlob(ok, "image/png"));
      if (!b) throw new Error("Không chụp được địa cầu 3D");
      return new Uint8Array(await b.arrayBuffer());
    },
  }));

  return <div ref={khung} className="dia-cau-3d" data-ban-do="3d" />;
});

export default DiaCau3D;
