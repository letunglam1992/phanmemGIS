/** Ranh vừa đưa vào dự án tự đối chiếu với Danh mục dự án; chỉ báo khi có chồng lấn. */
import { useEffect, useRef, useState } from "react";
import { heDo } from "../loi/danh-muc";
import type { DuAn } from "../loi/kieu";
import type { TrungDanhMuc } from "../loi/danh-muc";
import { goiNen } from "../nen/may-nen";
import { docDanhMuc } from "./kho-danh-muc";

const TOI_DA = 2000;
export interface BaoTrung { lopId: string; ten: string; dienTich: number; chong: TrungDanhMuc[] }
export function useDoiChieuDanhMuc(duAn: DuAn) {
  const { lop, heLamViec, taoLuc } = duAn;
  const [ds, datDs] = useState<BaoTrung[]>([]);
  const da = useRef(new Set<string>()), duAnCu = useRef(taoLuc);
  useEffect(() => {
    if (duAnCu.current !== taoLuc) {
      // mở dự án khác: các lớp có sẵn không phải ranh mới
      duAnCu.current = taoLuc;
      lop.forEach((l) => da.current.add(l.id));
    }
    const con = new Set(lop.map((l) => l.id));
    datDs((x) => (x.some((b) => !con.has(b.lopId)) ? x.filter((b) => con.has(b.lopId)) : x));
    const moi = lop.filter((l) => !da.current.has(l.id) && l.he && !l.anh && l.nguon !== "ket-qua" && l.nguon !== "ve" && !/^(rung-xa|danh-muc):/.test(l.tenTep ?? "") && l.doiTuong.length <= TOI_DA && l.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong"));
    if (!moi.length) return;
    const t = setTimeout(async () => {
      moi.forEach((l) => da.current.add(l.id));
      try {
        const dm = await docDanhMuc();
        if (!dm.length) return;
        for (const l of moi) {
          const r = await goiNen("doiChieuDanhMuc", [l.doiTuong, l.he!, heDo(l.he!, heLamViec), dm.filter((d) => d.lopGoc !== l.id)]);
          if (r.chong.length) datDs((x) => [...x.filter((b) => b.lopId !== l.id), { lopId: l.id, ten: l.ten, ...r }]);
        }
      } catch {
        moi.forEach((l) => da.current.delete(l.id)); // việc nền bị hủy: lần đổi sau tính lại
      }
    }, 700);
    return () => clearTimeout(t);
  }, [lop, heLamViec, taoLuc]);
  return { ds, bo: (id: string) => datDs((x) => x.filter((b) => b.lopId !== id)) };
}
