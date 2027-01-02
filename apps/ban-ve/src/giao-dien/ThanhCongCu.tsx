/**
 * Thanh công cụ một hàng: bấm tên nhóm thì xổ bảng nút của nhóm; đang mở một nhóm thì rê sang tên nhóm khác là đổi.
 * Bấm một nút, bấm ra ngoài hoặc Esc thì đóng. Các nút luôn có trong trang (chỉ ẩn), để bài hướng dẫn tìm được nút nằm ở nhóm nào.
 */
import { createContext, useContext, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { BieuTuong } from "./BieuTuong";

const NguCanh = createContext<{ mo: string | null; datMo(ten: string | null): void }>({ mo: null, datMo: () => {} });

export function ThanhCongCu({ children }: { children: ReactNode }) {
  const [mo, datMo] = useState<string | null>(null), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mo) return;
    const ngoai = (e: Event) => { const t = e.target as Element; if (!t.closest?.(".hd-the") && !t.closest?.(".nhom")) datMo(null); };
    const dong = () => datMo(null);
    window.addEventListener("pointerdown", ngoai, true);
    window.addEventListener("blur", dong);
    return () => { window.removeEventListener("pointerdown", ngoai, true); window.removeEventListener("blur", dong); };
  }, [mo]);
  const phim = (e: KeyboardEvent) => {
    const nhom = (e.target as Element).closest(".nhom"), ten = nhom?.querySelector<HTMLButtonElement>(".nhom-ten");
    if (!nhom || !ten) return;
    if (e.key === "Escape") return mo ? (e.preventDefault(), e.stopPropagation(), datMo(null), ten.focus()) : undefined;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const ds = [...ref.current!.querySelectorAll<HTMLButtonElement>(".nhom-ten")], k = ds[(ds.indexOf(ten) + (e.key === "ArrowRight" ? 1 : ds.length - 1)) % ds.length]!;
      k.focus();
      if (mo) datMo(k.dataset.nhom!);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (mo !== ten.dataset.nhom) return datMo(ten.dataset.nhom!);
      const ds = [...nhom.querySelectorAll<HTMLButtonElement>(".nhom-xo button:not(:disabled)")], i = ds.indexOf(document.activeElement as HTMLButtonElement);
      ds[e.key === "ArrowDown" ? (i + 1) % ds.length : i <= 0 ? ds.length - 1 : i - 1]?.focus();
    }
  };
  return (
    <NguCanh.Provider value={{ mo, datMo }}>
      <div className="thanh-cong-cu" role="toolbar" aria-label="Công cụ" ref={ref} onKeyDown={phim}>{children}</div>
    </NguCanh.Provider>
  );
}

export function NhomCongCu({ ten, bieuTuong, children }: { ten: string; bieuTuong: string; children: ReactNode }) {
  const { mo, datMo } = useContext(NguCanh), dangMo = mo === ten;
  return (
    <div className="nhom">
      <button className="nhom-ten" data-nhom={ten} aria-haspopup="true" aria-expanded={dangMo} onClick={() => datMo(dangMo ? null : ten)}
        onPointerEnter={(e) => e.pointerType === "mouse" && mo && !dangMo && datMo(ten)}>
        <BieuTuong ten={bieuTuong} co={20} /><span>{ten}</span><BieuTuong ten="xuong" co={13} />
      </button>
      <div className="nhom-xo" role="group" aria-label={ten} hidden={!dangMo} onClick={(e) => (e.target as Element).closest("button:not(:disabled)") && datMo(null)}>{children}</div>
    </div>
  );
}
