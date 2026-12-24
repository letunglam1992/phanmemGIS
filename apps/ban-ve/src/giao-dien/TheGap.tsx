/** Thẻ thu gọn được ở bảng bên trái, và nhóm nút thanh công cụ. */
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

/** Nhãn nút chia sẵn thành hai nửa cân nhau (chỗ ngắt duy nhất ở giữa): màn hình hẹp xuống đúng hai dòng, nút gọn. */
export function nhanHaiDong(s: string): string {
  const t = s.split(" ");
  let kq = s, tot = Infinity;
  for (let i = 1; i < t.length; i++) {
    const a = t.slice(0, i).join("\u00a0"), b = t.slice(i).join("\u00a0"), d = Math.max(a.length, b.length);
    if (d < tot) (tot = d), (kq = `${a} ${b}`);
  }
  return kq;
}

/** Một nhóm nút trên thanh công cụ: dải tên nhóm ở trên, các nút ở dưới. */
export function NhomCongCu({ ten, bieuTuong, so, children }: { ten: string; bieuTuong: string; /** số nút, để chia bề rộng */ so: number; children: ReactNode }) {
  return (
    <div className="nhom" role="group" aria-label={ten} style={{ flexGrow: so }}>
      <div className="nhom-ten"><BieuTuong ten={bieuTuong} co={13} /><span>{ten}</span></div>
      <div className="nhom-nut">{children}</div>
    </div>
  );
}
