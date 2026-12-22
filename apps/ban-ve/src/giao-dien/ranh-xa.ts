/** Ranh giới 75 xã/phường tỉnh Sơn La (GeoJSON WGS-84, đóng sẵn trong phần mềm) — đọc một lần. */
import type { ToaDo } from "../loi/kieu";

const URL_RANH = "./du-lieu/ranh-75-xa-phuong-son-la.geojson";

export type Ranh = { ten: string; stt: number; vung: ToaDo[][][] };
let ranhNho: Promise<Ranh[]> | null = null;
export function taiRanh(): Promise<Ranh[]> {
  ranhNho ??= fetch(new URL(URL_RANH, document.baseURI))
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((g: { features: { properties: { ten: string; stt: number }; geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] }) =>
      g.features.map((f) => ({
        ten: f.properties.ten,
        stt: Number(f.properties.stt),
        vung: (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as ToaDo[][][],
      })),
    )
    .catch((e) => {
      ranhNho = null;
      throw e;
    });
  return ranhNho;
}
