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
type DsDoiTuong = DuAn["lop"][number]["doiTuong"];
/** tachLop: đối tượng mỗi lớp lưu riêng, chia gói `lop:<id>:<n>` (số gói ở `goi`). */
type BanGhiTuLuu = { duAn: DuAn; luc: string; tachLop?: boolean; goi?: Record<string, number> };
const GOI_LUU = 20_000;

export async function docTuLuu(): Promise<{ duAn: DuAn; luc: string } | null> {
  try {
    const db = await moCsdl();
    const kho = db.transaction("tu-luu").objectStore("tu-luu");
    const lay = <T,>(k: string) => new Promise<T | undefined>((ok) => {
      const r = kho.get(k);
      r.onsuccess = () => ok(r.result as T | undefined);
      r.onerror = () => ok(undefined);
    });
    const bg = await lay<BanGhiTuLuu>(KHOA);
    if (!bg) return null;
    if (!bg.tachLop) return bg;
    // Bản tự lưu tách lớp: ghép lại đối tượng của từng lớp.
    const lop = await Promise.all(
      bg.duAn.lop.map(async (l) => {
        const goi = await Promise.all(Array.from({ length: bg.goi?.[l.id] ?? 0 }, (_, n) => lay<DsDoiTuong>(`lop:${l.id}:${n}`)));
        return { ...l, doiTuong: goi.flatMap((g) => g ?? []) };
      }),
    );
    return { duAn: { ...bg.duAn, lop }, luc: bg.luc };
  } catch {
    return null;
  }
}

/** Đối tượng từng lớp đã ghi lần trước (so tham chiếu) + số gói — chỉ ghi lại lớp có dữ liệu đổi. */
const daGhi = new Map<string, { ds: unknown; goi: number }>();
const nghi = () => new Promise<void>((ok) => setTimeout(ok, 0));
let dangGhi = false;
let choGhi: { duAn: DuAn | null } | null = null;
async function ghiTuLuu(duAn: DuAn | null): Promise<void> {
  if (dangGhi) {
    choGhi = { duAn }; // lần ghi trước chưa xong (dự án lớn) — ghi bản mới nhất ngay sau đó
    return;
  }
  dangGhi = true;
  try {
    const db = await moCsdl();
    const giaoDich = (f: (kho: IDBObjectStore) => void) =>
      new Promise<void>((ok) => {
        const tx = db.transaction("tu-luu", "readwrite");
        f(tx.objectStore("tu-luu"));
        tx.oncomplete = tx.onerror = tx.onabort = () => ok();
      });
    if (!duAn) {
      await giaoDich((k) => k.clear());
      daGhi.clear();
      return;
    }
    const conId = new Set(duAn.lop.map((l) => l.id));
    for (const [id, cu] of [...daGhi]) {
      if (conId.has(id)) continue;
      await giaoDich((k) => { for (let n = 0; n < cu.goi; n++) k.delete(`lop:${id}:${n}`); });
      daGhi.delete(id);
    }
    // Mỗi gói một giao dịch, nghỉ giữa các gói: sao chép dữ liệu vào IndexedDB không chặn giao diện lâu.
    for (const l of duAn.lop) {
      const cu = daGhi.get(l.id);
      if (cu?.ds === l.doiTuong) continue;
      const soGoi = Math.ceil(l.doiTuong.length / GOI_LUU);
      for (let n = 0; n < soGoi; n++) {
        await giaoDich((k) => k.put(l.doiTuong.slice(n * GOI_LUU, (n + 1) * GOI_LUU), `lop:${l.id}:${n}`));
        await nghi();
      }
      if (cu) await giaoDich((k) => { for (let n = soGoi; n < cu.goi; n++) k.delete(`lop:${l.id}:${n}`); });
      daGhi.set(l.id, { ds: l.doiTuong, goi: soGoi });
    }
    const goi = Object.fromEntries(duAn.lop.map((l) => [l.id, daGhi.get(l.id)?.goi ?? 0]));
    const ban: BanGhiTuLuu = { duAn: { ...duAn, lop: duAn.lop.map((l) => ({ ...l, doiTuong: [] })) }, luc: new Date().toISOString(), tachLop: true, goi };
    await giaoDich((k) => k.put(ban, KHOA));
  } catch {
    /* trình duyệt chặn IndexedDB: bỏ tự lưu */
  } finally {
    dangGhi = false;
    const tiep = choGhi;
    choGhi = null;
    if (tiep) void ghiTuLuu(tiep.duAn);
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
    // Dự án lớn: đợi lâu hơn sau thay đổi cuối để không ghi liên tục khi đang thao tác.
    const soDt = duAn.lop.reduce((n, l) => n + l.doiTuong.length, 0);
    const t = setTimeout(() => void ghiTuLuu(duAn), soDt > 50_000 ? 8000 : 2000);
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
