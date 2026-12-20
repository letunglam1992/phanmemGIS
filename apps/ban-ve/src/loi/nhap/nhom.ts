/**
 * Mở nhiều tệp một lần, gom theo tên gốc: bộ MapInfo TAB (.tab + .map + .dat + .id), MIF + MID, Shapefile
 * (.shp + .shx + .dbf + .prj), ảnh + world file / TAB ảnh. Tệp lẻ còn lại đi qua `nhapTep`.
 */
import { thongDiepLoi } from "../thong-diep-loi";
import { DUOI_CHINH_GDAL, DUOI_GDAL, chuyenSangMif, type GdalJs, type LopGdal } from "./gdal-mapinfo";
import { docTabRaster, loaiTab, type KetQuaTabRaster } from "./mapinfo";
import { LoiNhap, loaiAnh, nhapTep, type KetQuaNhapTep } from "./tep";
import { docWorldFile, type Affine } from "./anh";

export interface TepVao {
  ten: string;
  u8: Uint8Array;
  /** Đối tượng gốc (File trên trình duyệt / đường dẫn trên Node) để chuyển cho GDAL. */
  nguon: unknown;
}

export type KetQuaNhom =
  | KetQuaNhapTep
  | { dang: "mif"; tenTep: string; lop: LopGdal[]; quaGdal: boolean }
  | { dang: "tab-anh"; tenTep: string; tab: KetQuaTabRaster; anh: { ten: string; u8: Uint8Array; mime: string } | null }
  | { dang: "anh-world"; tenTep: string; u8: Uint8Array; mime: string; affine: Affine; tenWorld: string };

const duoi = (ten: string) => (/\.([a-z0-9]+)$/i.exec(ten)?.[1] ?? "").toLowerCase();
const goc = (ten: string) => ten.replace(/\.[^.]+$/, "").toLowerCase();
const WORLD = ["jgw", "pgw", "tfw", "wld", "bpw", "gfw"];

export async function nhapNhomTep(ds: TepVao[], layGdal: () => Promise<GdalJs>, nhap: (ten: string, u8: Uint8Array) => Promise<KetQuaNhapTep> = nhapTep): Promise<{ ketQua: KetQuaNhom[]; loi: { ten: string; loi: string }[] }> {
  const theoGoc = new Map<string, TepVao[]>();
  for (const t of ds) theoGoc.set(goc(t.ten), [...(theoGoc.get(goc(t.ten)) ?? []), t]);
  const ketQua: KetQuaNhom[] = [];
  const loi: { ten: string; loi: string }[] = [];
  const daDung = new Set<TepVao>();
  const tim = (nhom: TepVao[], d: string) => nhom.find((t) => duoi(t.ten) === d);

  for (const [, nhom] of theoGoc) {
    const tab = tim(nhom, "tab");
    try {
      if (tab) {
        const vb = new TextDecoder("latin1").decode(tab.u8);
        daDung.add(tab);
        if (loaiTab(vb) === "raster") {
          const r = docTabRaster(vb);
          const anh = ds.find((t) => t.ten.toLowerCase() === r.tepAnh.toLowerCase()) ?? nhom.find((t) => loaiAnh(t.u8));
          if (anh) daDung.add(anh);
          ketQua.push({ dang: "tab-anh", tenTep: tab.ten, tab: r, anh: anh ? { ten: anh.ten, u8: anh.u8, mime: loaiAnh(anh.u8) ?? "image/jpeg" } : null });
          continue;
        }
        const kem = nhom.filter((t) => DUOI_GDAL.includes(duoi(t.ten)));
        const thieu = ["map", "dat", "id"].filter((d) => !tim(nhom, d));
        if (thieu.length) throw new LoiNhap(`Bộ MapInfo "${tab.ten}" thiếu tệp .${thieu.join(", .")} — chọn cùng lúc mọi tệp cùng tên (TAB, MAP, DAT, ID).`);
        kem.forEach((t) => daDung.add(t));
        ketQua.push({ dang: "mif", tenTep: tab.ten, lop: await chuyenSangMif(await layGdal(), kem.map((t) => t.nguon)), quaGdal: true });
        continue;
      }
      const mif = tim(nhom, "mif");
      if (mif) {
        const mid = tim(nhom, "mid");
        daDung.add(mif);
        if (mid) daDung.add(mid);
        ketQua.push({ dang: "mif", tenTep: mif.ten, lop: [{ tenLop: mif.ten.replace(/\.[^.]+$/, ""), mif: mif.u8, mid: mid?.u8 ?? null }], quaGdal: false });
        continue;
      }
      const chinh = nhom.find((t) => DUOI_CHINH_GDAL.includes(duoi(t.ten)));
      if (chinh) {
        const kem = nhom.filter((t) => DUOI_GDAL.includes(duoi(t.ten)));
        if (duoi(chinh.ten) === "shp" && (!tim(nhom, "shx") || !tim(nhom, "dbf"))) throw new LoiNhap(`Shapefile "${chinh.ten}" cần chọn kèm .shx và .dbf (và .prj nếu có).`);
        kem.forEach((t) => daDung.add(t));
        ketQua.push({ dang: "mif", tenTep: chinh.ten, lop: await chuyenSangMif(await layGdal(), kem.map((t) => t.nguon)), quaGdal: true });
        continue;
      }
      const anh = nhom.find((t) => loaiAnh(t.u8));
      const wf = nhom.find((t) => WORLD.includes(duoi(t.ten)));
      if (anh && wf) {
        const a = docWorldFile(new TextDecoder().decode(wf.u8));
        if (a) {
          daDung.add(anh);
          daDung.add(wf);
          ketQua.push({ dang: "anh-world", tenTep: anh.ten, u8: anh.u8, mime: loaiAnh(anh.u8)!, affine: a, tenWorld: wf.ten });
          continue;
        }
      }
    } catch (e) {
      loi.push({ ten: nhom.map((t) => t.ten).join(", "), loi: thongDiepLoi(e) });
      nhom.forEach((t) => daDung.add(t));
    }
  }
  for (const t of ds) {
    if (daDung.has(t)) continue;
    if (["mid", "map", "dat", "id", "ind", "shx", "dbf", "prj", "cpg", ...WORLD].includes(duoi(t.ten))) {
      loi.push({ ten: t.ten, loi: "Tệp đi kèm nhưng không thấy tệp chính cùng tên (.tab/.mif/.shp/ảnh)." });
      continue;
    }
    try {
      ketQua.push(await nhap(t.ten, t.u8));
    } catch (e) {
      loi.push({ ten: t.ten, loi: thongDiepLoi(e) });
    }
  }
  return { ketQua, loi };
}
