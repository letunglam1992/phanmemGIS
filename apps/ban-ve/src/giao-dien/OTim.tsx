/** Ô tìm trên thanh bản đồ: tọa độ, tên xã, hoặc nhãn/thuộc tính của đối tượng đang hiện (số thửa, tên chủ, mã mỏ…). */
import { useEffect, useRef, useState } from "react";
import type { LopDuLieu } from "../loi/kieu";
import { khongDau } from "../loi/nhap/bang";
import { docToaDo, timDoiTuong, type KetQuaTim } from "../loi/tim-kiem";
import { taiRanh, type Ranh } from "./ranh-xa";

export function OTim({ lop, onToaDo, onXa, onDoiTuong }: { lop: LopDuLieu[]; onToaDo(a: number, b: number): void; onXa(x: Ranh): void; onDoiTuong(k: KetQuaTim): void }) {
  const [q, datQ] = useState("");
  const [kq, datKq] = useState<{ xa: Ranh[]; ds: KetQuaTim[]; tong: number } | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!kq) return;
    const f = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && datKq(null);
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, [kq]);
  const tim = async () => {
    const s = q.trim();
    if (!s) return datKq(null);
    const td = docToaDo(s);
    if (td) return datKq(null), onToaDo(td[0], td[1]);
    const k = khongDau(s).replace(/\s+/g, " ");
    const xa = (await taiRanh().catch(() => [] as Ranh[])).filter((r) => khongDau(r.ten).includes(k));
    const r = timDoiTuong(lop, s);
    if (xa.length === 1 && !r.tong) return datKq(null), onXa(xa[0]!);
    datKq({ xa: xa.slice(0, 8), ...r });
  };
  const chon = (f: () => void) => (datKq(null), f());
  return (
    <form className="tim" ref={ref} onSubmit={(e) => (e.preventDefault(), void tim())} onKeyDown={(e) => e.key === "Escape" && datKq(null)}>
      <input value={q} onChange={(e) => (datQ(e.target.value), datKq(null))} placeholder="Tìm tọa độ, xã, số thửa, tên…" title="Vĩ độ, kinh độ; X Y theo hệ làm việc; tên xã; hoặc chữ có trong nhãn, bảng dữ liệu của lớp đang hiện (gõ không dấu được)" aria-label="Tìm trên bản đồ" data-truong="tim-ban-do" />
      <button type="submit" className="nho" data-nut="tim-ban-do">Tìm</button>
      {kq && (
        <div className="kq-tim" data-kq-tim>
          {!kq.xa.length && !kq.tong && <p className="tt">Không thấy "{q.trim()}" trong tên xã và các lớp đang hiện.</p>}
          {kq.xa.map((x) => <button type="button" key={x.stt} onClick={() => chon(() => onXa(x))}><b>{x.ten}</b><small>Ranh giới xã, phường</small></button>)}
          {kq.ds.map((k) => <button type="button" key={k.lopId + k.dtId} onClick={() => chon(() => onDoiTuong(k))}><b>{k.ten}</b><small>{k.phu}</small></button>)}
          {kq.tong > kq.ds.length && <p className="tt">Hiện {kq.ds.length}/{kq.tong.toLocaleString("vi-VN")} đối tượng: gõ thêm chữ để thu hẹp.</p>}
        </div>
      )}
    </form>
  );
}
