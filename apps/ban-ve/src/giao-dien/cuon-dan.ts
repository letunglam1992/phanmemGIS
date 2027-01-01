/** Bảng dài: dựng trước vài chục dòng, cuộn gần tới đâu dựng thêm tới đó. Đổi `khoa` (trang, lớp, điều kiện lọc) thì bắt đầu lại. Mở bảng: khung và tiêu đề hiện trước, các dòng đầu dựng ngay ở nhịp sau. */
import { useEffect, useRef, useState } from "react";

const DAU = 16, THEM = 40;
export function useCuonDan(tong: number, khoa: string): { soDong: number; moc: (e: HTMLElement | null) => void } {
  const [st, dat] = useState({ khoa, so: 0 });
  const so = st.khoa === khoa ? st.so : DAU;
  const nhin = useRef<IntersectionObserver | null>(null), nay = useRef({ khoa, so });
  nay.current = { khoa, so };
  const moc = useRef((e: HTMLElement | null) => {
    nhin.current?.disconnect();
    nhin.current = null;
    if (!e) return;
    nhin.current = new IntersectionObserver((r) => r.some((x) => x.isIntersecting) && dat({ khoa: nay.current.khoa, so: nay.current.so ? nay.current.so + THEM : DAU }), { root: e.closest(".noi-dung-tab"), rootMargin: "600px 0px" });
    nhin.current.observe(e);
  }).current;
  useEffect(() => () => nhin.current?.disconnect(), []);
  return { soDong: Math.min(tong, so), moc };
}
