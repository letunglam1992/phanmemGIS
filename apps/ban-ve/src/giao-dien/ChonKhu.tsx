/** Chọn khu làm việc: một lớp, đối tượng đang chọn, một xã, hoặc phần bản đồ đang xem. Dùng cho vùng biến động và bản đồ điện thoại. */
import { useEffect, useMemo, useState } from "react";
import { hamDoi, WGS84 } from "../loi/he-toa-do";
import { cacPhanVung, doiToaDo, type DoiTuong, type DuAn, type ToaDo } from "../loi/kieu";
import type { DoiTuongChon } from "./BanDo2D";
import { taiRanh, type Ranh } from "./ranh-xa";

export type CachKhu = "lop" | "chon" | "xa" | "khung";
/** `doiTuong`: ranh khu theo WGS-84. */
export interface KhuChon { cach: CachKhu; ten: string; doiTuong: DoiTuong[]; lopId?: string }
export const vungKhu = (k: KhuChon): ToaDo[][][] => k.doiTuong.flatMap((d) => cacPhanVung(d).map((p) => [p.toaDo, ...(p.lo ?? [])]));

export function useKhu(duAn: DuAn, lopChon: string | null, chon: DoiTuongChon | null, khungNhin: [number, number, number, number], uuTienLop = true) {
  const dsLop = useMemo(() => duAn.lop.filter((l) => l.he && !l.anh && l.doiTuong.some((d) => d.loai === "vung")), [duAn.lop]);
  const lopCuaChon = duAn.lop.find((l) => l.id === chon?.lopId), dt = lopCuaChon?.he ? lopCuaChon.doiTuong.find((d) => d.id === chon?.dtId && d.loai === "vung") : undefined;
  const [cach, datCach] = useState<CachKhu>(dt ? "chon" : uuTienLop && dsLop.some((l) => l.id === lopChon) ? "lop" : "khung");
  const [lopId, datLopId] = useState(() => dsLop.find((l) => l.id === lopChon)?.id ?? dsLop[0]?.id ?? "");
  const [xa, datXa] = useState(""), [dsXa, datDsXa] = useState<Ranh[]>([]);
  useEffect(() => void taiRanh().then((r) => datDsXa([...r].sort((a, b) => a.ten.localeCompare(b.ten, "vi"))), () => undefined), []);
  /** Khu đang chọn; chuỗi = lý do chưa dùng được. */
  const lay = (): KhuChon | string => {
    if (cach === "khung") {
      const [a, b, c, d] = khungNhin;
      return { cach, ten: "Phần bản đồ đang xem", doiTuong: [{ id: "khu", loai: "vung", toaDo: [[a, b], [c, b], [c, d], [a, d]], thuocTinh: {} }] };
    }
    if (cach === "xa") {
      const x = dsXa.find((r) => r.ten === xa);
      return x ? { cach, ten: x.ten, doiTuong: x.vung.map((v, i): DoiTuong => ({ id: `khu${i}`, loai: "vung", toaDo: v[0]!, ...(v.length > 1 ? { lo: v.slice(1) } : {}), thuocTinh: {} })) } : "Chọn xã, phường.";
    }
    const l = cach === "chon" ? lopCuaChon : dsLop.find((x) => x.id === lopId), ds = cach === "chon" ? (dt ? [dt] : []) : (l?.doiTuong.filter((d) => d.loai === "vung") ?? []);
    if (!l?.he || !ds.length) return cach === "chon" ? "Chưa chọn vùng nào trên bản đồ." : "Chọn lớp có ranh khu.";
    const f = hamDoi(l.he, WGS84);
    return { cach, lopId: l.id, ten: (cach === "chon" && dt?.nhan?.split("\n")[0]) || l.ten, doiTuong: ds.map((d) => doiToaDo(d, f)) };
  };
  const o = (
    <fieldset data-khung="chon-khu">
      <legend>Khu cần xem</legend>
      <div className="luoi-2">
        <select aria-label="Cách chọn khu" value={cach} onChange={(e) => datCach(e.target.value as CachKhu)} data-truong="khu-cach">
          {dt && <option value="chon">Vùng đang chọn{dt.nhan ? `: ${dt.nhan.split("\n")[0]}` : ""}</option>}
          {dsLop.length > 0 && <option value="lop">Theo ranh của một lớp</option>}
          <option value="xa">Một xã, phường</option>
          <option value="khung">Phần bản đồ đang xem</option>
        </select>
        {cach === "lop" && <select aria-label="Lớp làm ranh" value={lopId} onChange={(e) => datLopId(e.target.value)} data-truong="khu-lop">{dsLop.map((l) => <option key={l.id} value={l.id}>{l.ten}</option>)}</select>}
        {cach === "xa" && <select aria-label="Xã, phường" value={xa} onChange={(e) => datXa(e.target.value)} data-truong="khu-xa"><option value="">Chọn xã, phường</option>{dsXa.map((r) => <option key={r.stt} value={r.ten}>{r.ten}</option>)}</select>}
      </div>
    </fieldset>
  );
  return { o, lay, khoa: `${cach}|${lopId}|${xa}` };
}
