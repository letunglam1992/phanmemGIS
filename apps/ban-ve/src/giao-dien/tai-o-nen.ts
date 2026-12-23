/**
 * tileLoadFunction cho OpenLayers: tải ô ảnh nền, nếu ô chưa có ảnh (404 / ô xám Esri) thì lấy ô cha và phóng to phần
 * tương ứng (lùi tối đa `toiLui` mức). Xem loi/nen/o-du-phong.ts.
 */
import type ImageTile from "ol/ImageTile";
import type Tile from "ol/Tile";
import TileState from "ol/TileState";
import { docONen } from "./kho-nen";
import { laOTrongEsri, oCha, urlKhongOTrong, urlO } from "../loi/nen/o-du-phong";

const CANH = 256;
/** Ô lấy từ gói nền ngoại tuyến trong máy, không ra mạng. */
export const URL_NGOAI_TUYEN = "gisnen:{z}/{x}/{y}";

export async function docO(url: string, kiemOTrong: boolean): Promise<ImageBitmap | null> {
  const nt = /^gisnen:(\d+)\/(\d+)\/(\d+)/.exec(url);
  if (nt) {
    const b = await docONen("anh", Number(nt[1]), Number(nt[2]), Number(nt[3]));
    return b && createImageBitmap(new Blob([b as Uint8Array<ArrayBuffer>], { type: "image/jpeg" })).catch(() => null);
  }
  const r = await fetch(url, { mode: "cors" }).catch(() => null);
  if (!r || !r.ok) return null;
  const bm = await createImageBitmap(await r.blob()).catch(() => null);
  if (!bm || !kiemOTrong) return bm;
  const c = new OffscreenCanvas(32, 32);
  const g = c.getContext("2d")!;
  g.drawImage(bm, 0, 0, 32, 32);
  return laOTrongEsri(g.getImageData(0, 0, 32, 32).data, 1) ? (bm.close(), null) : bm;
}

/** `mau`: mẫu URL {z}/{x}/{y}. `kiemOTrong`: nhận diện ô xám của Esri (chỉ bật cho dịch vụ ArcGIS). */
export function taiOCoDuPhong(mau: string, toiLui = 6, kiemOTrong = /arcgis/i.test(mau)) {
  return (tile: Tile, _src: string) => {
    const it = tile as ImageTile;
    const img = it.getImage() as HTMLImageElement;
    const [z, x, y] = it.getTileCoord() as [number, number, number];
    void (async () => {
      for (let k = 0; k <= toiLui; k++) {
        const o = oCha(z, x, y, k);
        if (!o) break;
        const bm = await docO(urlKhongOTrong(urlO(mau, o.z, o.x, o.y)), kiemOTrong);
        if (!bm) continue;
        const c = document.createElement("canvas");
        c.width = c.height = CANH;
        const g = c.getContext("2d")!;
        g.imageSmoothingQuality = "high";
        g.drawImage(bm, o.u * bm.width, o.v * bm.height, o.canh * bm.width, o.canh * bm.height, 0, 0, CANH, CANH);
        bm.close();
        const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
        if (!blob) break;
        const u = URL.createObjectURL(blob);
        img.addEventListener("load", () => URL.revokeObjectURL(u), { once: true });
        img.addEventListener("error", () => URL.revokeObjectURL(u), { once: true });
        img.src = u;
        return;
      }
      it.setState(TileState.ERROR);
    })();
  };
}

/** Ô ảnh ngoại tuyến cho 3D (Cesium nhận canvas); ô không có thì phóng từ ô cha, hết thì để trống. */
export async function veONgoaiTuyen(z: number, x: number, y: number): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = c.height = CANH;
  for (let k = 0; k <= 6; k++) {
    const o = oCha(z, x, y, k), bm = o && (await docO(urlO(URL_NGOAI_TUYEN, o.z, o.x, o.y), false));
    if (!o) break;
    if (!bm) continue;
    c.getContext("2d")!.drawImage(bm, o.u * bm.width, o.v * bm.height, o.canh * bm.width, o.canh * bm.height, 0, 0, CANH, CANH);
    bm.close();
    break;
  }
  return c;
}
