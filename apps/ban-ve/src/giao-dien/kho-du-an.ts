/**
 * Trạng thái dự án của giao diện: mọi thay đổi đi qua `capNhat(moTa, f)` → ghi lịch sử hoàn tác + nhật ký.
 * Tự lưu vào IndexedDB (2 giây sau thay đổi cuối) để khôi phục khi phần mềm/máy gặp sự cố; tệp .bvtd là bản lưu chính thức.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { dongNhatKy, duAnMoi, LichSu, type DongNhatKy } from "../loi/du-an";
import type { DuAn } from "../loi/kieu";

const CSDL = "ban-ve-tu-luu";
const KHOA = "du-an";

function moCsdl(): Promise<IDBDatabase> {
  return new Promise((ok, loi) => {
    const r = indexedDB.open(CSDL, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("tu-luu");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => loi(r.error);
  });
}
export async function docTuLuu(): Promise<{ duAn: DuAn; luc: string } | null> {
  try {
    const db = await moCsdl();
    return await new Promise((ok) => {
      const r = db.transaction("tu-luu").objectStore("tu-luu").get(KHOA);
      r.onsuccess = () => ok((r.result as { duAn: DuAn; luc: string } | undefined) ?? null);
      r.onerror = () => ok(null);
    });
  } catch {
    return null;
  }
}
async function ghiTuLuu(duAn: DuAn | null) {
  try {
    const db = await moCsdl();
    const tx = db.transaction("tu-luu", "readwrite");
    if (duAn) tx.objectStore("tu-luu").put({ duAn, luc: new Date().toISOString() }, KHOA);
    else tx.objectStore("tu-luu").delete(KHOA);
  } catch {
    /* trình duyệt chặn IndexedDB: bỏ tự lưu */
  }
}

export function useDuAn() {
  const [duAn, datDuAn] = useState<DuAn>(() => duAnMoi());
  const [nhatKy, datNhatKy] = useState<DongNhatKy[]>([]);
  const lichSu = useRef(new LichSu<DuAn>());
  const [, lamMoi] = useState(0);
  const hienTai = useRef(duAn);
  hienTai.current = duAn;
  const daSua = useRef(false);

  const ghiNhatKy = useCallback((muc: DongNhatKy["muc"], noiDung: string) => datNhatKy((n) => [dongNhatKy(muc, noiDung), ...n].slice(0, 1000)), []);

  const capNhat = useCallback(
    (moTa: string, f: (da: DuAn) => DuAn) => {
      const cu = hienTai.current;
      const moi = { ...f(cu), suaLuc: new Date().toISOString() };
      lichSu.current.ghi(cu, moTa);
      hienTai.current = moi;
      daSua.current = true;
      datDuAn(moi);
      ghiNhatKy("thong-tin", moTa);
    },
    [ghiNhatKy],
  );
  const hoanTac = useCallback(() => {
    const b = lichSu.current.hoanTac(hienTai.current);
    if (!b) return;
    hienTai.current = b.tt;
    datDuAn(b.tt);
    ghiNhatKy("thong-tin", `Hoàn tác: ${b.moTa}`);
  }, [ghiNhatKy]);
  const lamLai = useCallback(() => {
    const b = lichSu.current.lamLai(hienTai.current);
    if (!b) return;
    hienTai.current = b.tt;
    datDuAn(b.tt);
    ghiNhatKy("thong-tin", `Làm lại: ${b.moTa}`);
  }, [ghiNhatKy]);
  /** Thay cả dự án (mở tệp, tạo mới) — xóa lịch sử. */
  const thayDuAn = useCallback(
    (da: DuAn, moTa: string) => {
      lichSu.current = new LichSu<DuAn>();
      hienTai.current = da;
      daSua.current = false;
      datDuAn(da);
      ghiNhatKy("thong-tin", moTa);
      lamMoi((x) => x + 1);
    },
    [ghiNhatKy],
  );

  useEffect(() => {
    if (!daSua.current) return;
    const t = setTimeout(() => void ghiTuLuu(duAn), 2000);
    return () => clearTimeout(t);
  }, [duAn]);

  return {
    duAn,
    capNhat,
    hoanTac,
    lamLai,
    thayDuAn,
    nhatKy,
    ghiNhatKy,
    coHoanTac: lichSu.current.coHoanTac,
    coLamLai: lichSu.current.coLamLai,
    buocHoanTac: lichSu.current.buocHoanTac,
    buocLamLai: lichSu.current.buocLamLai,
    xoaTuLuu: () => ghiTuLuu(null),
  };
}
export type KhoDuAn = ReturnType<typeof useDuAn>;
