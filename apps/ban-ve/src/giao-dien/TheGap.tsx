/** Thẻ thu gọn được ở bảng bên trái. */
import { useState, type ReactNode } from "react";
import { BieuTuong } from "./BieuTuong";

/** Trạng thái mở/thu gọn của một thẻ, nhớ cho lần mở phần mềm sau. */
export function useMoThe(ma: string, macDinh = true): [boolean, (mo: boolean) => void] {
  const khoa = `bvtd-the-${ma}`;
  const [mo, datMo] = useState(() => (localStorage.getItem(khoa) ?? (macDinh ? "1" : "0")) === "1");
  return [mo, (m) => (localStorage.setItem(khoa, m ? "1" : "0"), datMo(m))];
}

/** Nội dung khi thu gọn chỉ ẩn đi, không gỡ khỏi trang: việc đang chạy (nạp gói, vẽ 75 xã) không bị ngắt. */
export function TheGap(p: { ma: string; bieuTuong: string; ten: string; phu?: string; nhan?: string; tieuDe?: string; children: ReactNode }) {
  const [mo, datMo] = useMoThe(p.ma);
  return (
    <section className="the-gap" data-the={p.ma}>
      <h3>
        <button onClick={() => datMo(!mo)} aria-expanded={mo} title={p.tieuDe}>
          <BieuTuong ten={p.bieuTuong} co={18} />
          <b>{p.ten}</b>
          {p.phu && <span className="phu">{p.phu}</span>}
          <span className="gian" />
          {p.nhan && <span className="vien-so">{p.nhan}</span>}
          <BieuTuong ten={mo ? "len" : "xuong"} co={16} />
        </button>
      </h3>
      <div className="than" hidden={!mo}>{p.children}</div>
    </section>
  );
}
