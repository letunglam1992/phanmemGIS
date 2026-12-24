/** Báo dữ liệu của người dùng nằm ở xã nào (kể cả khi lớp ranh 75 xã chưa bật) và nút bật bản đồ xã đó. */
import { useEffect, useMemo, useRef, useState } from "react";
import type { DoiTuong, LopDuLieu, ToaDo } from "../loi/kieu";
import { apDung } from "../loi/nhap/anh";
import { khungWgs84, layMau, xaGanKhung, type KetQuaViTri, type RanhMa } from "../loi/phan-tich/vi-tri-xa";
import { goiNen } from "../nen/may-nen";
import { taiRanh } from "./ranh-xa";

type KQ = KetQuaViTri & { gan: boolean };
const pt = (v: number) => (v >= 0.9995 ? "" : ` ${(v * 100).toLocaleString("vi-VN", { maximumFractionDigits: v < 0.01 ? 2 : 1 })}%`);
let ranhMa: Promise<RanhMa[]> | null = null;
export const layRanh = () => (ranhMa ??= taiRanh().then((ds) => ds.map((r) => ({ ma: String(r.stt), ten: r.ten, vung: r.vung }))).catch((e) => ((ranhMa = null), Promise.reject(e))));
const cuaToi = (l: LopDuLieu) => !!l.he && !l.tenTep?.startsWith("rung-xa:") && (l.doiTuong.length > 0 || !!l.anh);
/** Ảnh đã nắn: xét khung ảnh như một vùng. */
const khungAnh = (l: LopDuLieu): DoiTuong[] => {
  const a = l.anh!, g = ([[0, 0], [a.rong, 0], [a.rong, a.cao], [0, a.cao]] as [number, number][]).map((c) => apDung(a.affine, c) as ToaDo);
  return [{ id: "anh", loai: "vung", toaDo: g, thuocTinh: {} }];
};

/** Kết quả đã tính của từng bộ đối tượng: sang tab khác rồi quay lại không tính, không báo lại. */
const daTinh = new WeakMap<object, { he: string; r: KQ }>();
export function useViTriXa(lop: LopDuLieu[], bat: boolean, bao: (muc: "thong-tin" | "canh-bao" | "loi", s: string) => void) {
  const [kq, datKq] = useState<ReadonlyMap<string, KQ>>(new Map());
  /** kết quả gắn với đúng bộ đối tượng + hệ đã tính */
  const da = useRef(new Map<string, { dt: unknown; he: string }>());
  useEffect(() => {
    const con = new Set(lop.map((l) => l.id));
    if (!bat) {
      da.current.clear();
      return datKq((m) => (m.size ? new Map() : m));
    }
    for (const id of da.current.keys()) if (!con.has(id)) da.current.delete(id);
    datKq((m) => ([...m.keys()].some((k) => !con.has(k)) ? new Map([...m].filter(([k]) => con.has(k))) : m));
    // đợi một nhịp: khi đang kéo sửa đỉnh thì chỉ tính lần cuối
    const t = setTimeout(async () => {
      for (const l of lop) {
        if (!cuaToi(l)) continue;
        const he = JSON.stringify(l.he), nguon = l.anh && !l.doiTuong.length ? l.anh : l.doiTuong, cu = da.current.get(l.id);
        if (cu && cu.dt === nguon && cu.he === he) continue;
        da.current.set(l.id, { dt: nguon, he });
        const nho = daTinh.get(nguon);
        if (nho?.he === he) {
          datKq((x) => new Map(x).set(l.id, nho.r));
          continue;
        }
        try {
          const m = layMau(l.anh && !l.doiTuong.length ? khungAnh(l) : l.doiTuong), k = khungWgs84(m.ds, l.he!);
          const ranh = await layRanh();
          const gan = k ? xaGanKhung(ranh, k) : [];
          const r: KQ = { ...(gan.length ? await goiNen("viTriXa", [m.ds, l.he!, gan]) : { xa: [], ngoai: 1 }), gan: m.gan };
          if (da.current.get(l.id)?.dt !== nguon) continue;
          daTinh.set(nguon, { he, r });
          datKq((x) => new Map(x).set(l.id, r));
          if (!cu) bao(r.xa.length ? "thong-tin" : "canh-bao", r.xa.length ? `"${l.ten}" nằm ở ${r.xa.slice(0, 4).map((x) => x.ten + pt(x.tyLe)).join(", ")}${r.xa.length > 4 ? ` và ${r.xa.length - 4} xã khác` : ""}.` : `"${l.ten}" nằm ngoài ranh 75 xã, phường của tỉnh — kiểm tra lại hệ tọa độ, kinh tuyến trục.`);
        } catch {
          // hủy việc nền hoặc không đọc được ranh: để lần thay đổi sau tính lại
          da.current.delete(l.id);
        }
      }
    }, 500);
    return () => clearTimeout(t);
  }, [lop, bat, bao]);
  const theoXa = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const l of lop) for (const x of kq.get(l.id)?.xa ?? []) (m.get(x.ma) ?? m.set(x.ma, []).get(x.ma)!).push(l.ten);
    return m;
  }, [lop, kq]);
  return { kq, theoXa };
}

export function DongViTri({ kq, daBat, onBat }: { kq?: KQ; daBat(ma: string): boolean; onBat(x: { ma: string; ten: string }): void }) {
  if (!kq) return null;
  return (
    <div className="vi-tri-xa" onClick={(e) => e.stopPropagation()} data-vi-tri>
      {!kq.xa.length && <span className="canh-bao">Ngoài ranh 75 xã — kiểm tra hệ tọa độ, kinh tuyến trục</span>}
      {kq.xa.slice(0, 4).map((x) => (
        <span key={x.ma} className="xa">
          <span>{kq.gan ? "≈ " : ""}<b>{x.ten}</b>{pt(x.tyLe)}</span>
          {!daBat(x.ma) && <button className="nho" onClick={() => onBat(x)} title={`Bật các lớp bản đồ của ${x.ten}, đặt dưới lớp này`} data-nut="bat-xa">Bật bản đồ xã</button>}
        </span>
      ))}
      {kq.xa.length > 4 && <span title={kq.xa.slice(4).map((x) => x.ten + pt(x.tyLe)).join("\n")}>và {kq.xa.length - 4} xã khác</span>}
      {kq.xa.length > 0 && kq.ngoai > 0.0005 && <span>ngoài tỉnh{pt(kq.ngoai)}</span>}
    </div>
  );
}
