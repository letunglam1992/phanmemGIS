/**
 * Trạng thái dự án của giao diện: mọi thay đổi đi qua `capNhat(moTa, f)` → ghi lịch sử hoàn tác + nhật ký.
 * Tự lưu vào IndexedDB (2 giây sau thay đổi cuối) để khôi phục khi phần mềm/máy gặp sự cố; tệp .bvtd là bản lưu chính thức.
 * Giữ 2 bản: dự án đang làm và dự án liền trước (mở dự án khác không làm mất bản tự lưu của dự án cũ).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { coNoiDung, dongNhatKy, duAnMoi, LichSu, type DongNhatKy } from "../loi/du-an";
import { docCaiDat } from "../loi/cai-dat";
import { khoaRieng } from "../loi/tai-khoan";
import type { DuAn } from "../loi/kieu";

/** Dự án mới với hệ làm việc mặc định đã đặt ở Cài đặt (chưa đặt thì để trống như trước). */
export const duAnMoiTheoCaiDat = (): DuAn => ({ ...duAnMoi(), heLamViec: docCaiDat().heMacDinh });

export const CSDL = "ban-ve-tu-luu";
const KHOA = "du-an";
const KHOA_TRUOC = "du-an-truoc";

function moCsdl(ten = khoaRieng(CSDL)): Promise<IDBDatabase> {
  return new Promise((ok, loi) => {
    const r = indexedDB.open(ten, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("tu-luu");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => loi(r.error);
  });
}
type DsDoiTuong = DuAn["lop"][number]["doiTuong"];
/** tachLop: đối tượng mỗi lớp lưu riêng, chia gói `lop:<phien>/<id>:<n>` (số gói ở `goi`); bản cũ không có `phien`: `lop:<id>:<n>`. */
type BanGhiTuLuu = { duAn: DuAn; luc: string; tachLop?: boolean; phien?: string; goi?: Record<string, number> };
const GOI_LUU = 20_000;
const khoaGoi = (phien: string | undefined, id: string, n: number) => `lop:${phien ? `${phien}/` : ""}${id}:${n}`;
export interface BanTuLuu {
  duAn: DuAn;
  luc: string;
}

/** Các bản tự lưu có dữ liệu, mới nhất trước. Bản thiếu gói dữ liệu (ghi dở) bị bỏ qua thay vì trả về lớp thiếu đối tượng. */
export async function docTuLuu(): Promise<BanTuLuu[]> {
  try {
    const db = await moCsdl();
    const kq: BanTuLuu[] = [];
    for (const khoa of [KHOA, KHOA_TRUOC]) {
      const kho = db.transaction("tu-luu").objectStore("tu-luu");
      const lay = <T,>(k: string) => new Promise<T | undefined>((ok) => {
        const r = kho.get(k);
        r.onsuccess = () => ok(r.result as T | undefined);
        r.onerror = () => ok(undefined);
      });
      const bg = await lay<BanGhiTuLuu>(khoa);
      if (!bg || !coNoiDung(bg.duAn)) continue;
      if (!bg.tachLop) {
        kq.push({ duAn: bg.duAn, luc: bg.luc });
        continue;
      }
      let thieu = false;
      const lop = await Promise.all(
        bg.duAn.lop.map(async (l) => {
          const goi = await Promise.all(Array.from({ length: bg.goi?.[l.id] ?? 0 }, (_, n) => lay<DsDoiTuong>(khoaGoi(bg.phien, l.id, n))));
          if (goi.some((g) => !g)) thieu = true;
          return { ...l, doiTuong: goi.flatMap((g) => g ?? []) };
        }),
      );
      if (!thieu) kq.push({ duAn: { ...bg.duAn, lop }, luc: bg.luc });
    }
    return kq;
  } catch {
    return [];
  }
}

/** Đặt các bản tự lưu lấy từ tệp sao lưu (mới nhất trước) vào kho tự lưu, thay bản đang có. `ten`: kho của tài khoản khác. */
export async function datBanTuLuu(ds: BanTuLuu[], ten = khoaRieng(CSDL)): Promise<void> {
  const db = await moCsdl(ten);
  try {
    await new Promise<void>((ok, loi) => {
      const tx = db.transaction("tu-luu", "readwrite"), k = tx.objectStore("tu-luu");
      [KHOA, KHOA_TRUOC].forEach((khoa, i) => (ds[i] ? k.put({ duAn: ds[i]!.duAn, luc: ds[i]!.luc }, khoa) : k.delete(khoa)));
      tx.oncomplete = () => ok();
      tx.onerror = tx.onabort = () => loi(tx.error ?? new Error("Không ghi được dự án (có thể hết dung lượng ổ đĩa)."));
    });
  } finally {
    db.close();
  }
}

/** Đối tượng từng lớp đã ghi lần trước (so tham chiếu) + số gói — chỉ ghi lại lớp có dữ liệu đổi. */
const daGhi = new Map<string, { ds: unknown; goi: number }>();
const nghi = () => new Promise<void>((ok) => setTimeout(ok, 0));
/** Mỗi lần mở/tạo dự án là một phiên: gói dữ liệu của dự án mới không ghi đè gói của bản tự lưu trước (mở lại cùng tệp trùng id lớp). */
let phien = "";
const phienMoi = () => {
  phien = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  daGhi.clear();
};
phienMoi();
let dangGhi = false;
let choGhi: { duAn: DuAn; phien: string } | null = null;

async function ghiMot(db: IDBDatabase, duAn: DuAn, boBanTruoc: boolean): Promise<void> {
  const ph = phien;
  const giaoDich = <T,>(f: (kho: IDBObjectStore) => IDBRequest<T> | void) =>
    new Promise<T | undefined>((ok, loi) => {
      const tx = db.transaction("tu-luu", "readwrite");
      const r = f(tx.objectStore("tu-luu"));
      tx.oncomplete = () => ok(r ? r.result : undefined);
      tx.onerror = tx.onabort = () => loi(tx.error ?? new Error("Không ghi được bản tự lưu"));
    });
  const cu = await giaoDich<BanGhiTuLuu>((k) => k.get(KHOA));
  let truoc = await giaoDich<BanGhiTuLuu>((k) => k.get(KHOA_TRUOC));
  if (boBanTruoc) {
    truoc = undefined;
    await giaoDich((k) => k.delete(KHOA_TRUOC));
  } else if (cu && cu.phien !== ph && coNoiDung(cu.duAn)) {
    truoc = cu;
    await giaoDich((k) => k.put(cu, KHOA_TRUOC));
  }
  // Mỗi gói một giao dịch, nghỉ giữa các gói: sao chép dữ liệu vào IndexedDB không chặn giao diện lâu.
  const goi: Record<string, number> = {};
  for (const l of duAn.lop) {
    const c = daGhi.get(l.id);
    goi[l.id] = Math.ceil(l.doiTuong.length / GOI_LUU);
    if (c?.ds === l.doiTuong) continue;
    for (let n = 0; n < goi[l.id]!; n++) {
      await giaoDich((k) => k.put(l.doiTuong.slice(n * GOI_LUU, (n + 1) * GOI_LUU), khoaGoi(ph, l.id, n)));
      await nghi();
      if (phien !== ph) return; // đã mở dự án khác giữa chừng: bản đang ghi thuộc phiên cũ, dừng
    }
    daGhi.set(l.id, { ds: l.doiTuong, goi: goi[l.id]! });
  }
  const ban: BanGhiTuLuu = { duAn: { ...duAn, lop: duAn.lop.map((l) => ({ ...l, doiTuong: [] })) }, luc: new Date().toISOString(), tachLop: true, goi, phien: ph };
  await giaoDich((k) => k.put(ban, KHOA));
  // Dọn gói không còn bản nào dùng (lớp đã xóa, bản cũ hơn).
  const con = new Set([ban, truoc].flatMap((b) => (b?.goi ? Object.entries(b.goi).flatMap(([id, n]) => Array.from({ length: n }, (_, i) => khoaGoi(b.phien, id, i))) : [])));
  const thua = ((await giaoDich<IDBValidKey[]>((k) => k.getAllKeys())) ?? []).filter((k) => String(k).startsWith("lop:") && !con.has(String(k)));
  if (thua.length) await giaoDich((k) => thua.forEach((x) => k.delete(x)));
  for (const id of [...daGhi.keys()]) if (!(id in goi)) daGhi.delete(id);
}

/** Trả về lỗi (chuỗi) khi không tự lưu được; null = đã lưu hoặc đã xếp hàng. */
async function ghiTuLuu(duAn: DuAn): Promise<string | null> {
  if (dangGhi) {
    choGhi = { duAn, phien }; // lần ghi trước chưa xong (dự án lớn) — ghi bản mới nhất ngay sau đó
    return null;
  }
  dangGhi = true;
  let loi: string | null = null;
  try {
    const db = await moCsdl();
    try {
      await ghiMot(db, duAn, false);
    } catch {
      // Thường là hết hạn mức đĩa: bỏ bản liền trước để lấy chỗ rồi thử lại một lần.
      daGhi.clear();
      await ghiMot(db, duAn, true);
    } finally {
      db.close();
    }
  } catch (e) {
    loi = (e as Error)?.message || String(e);
  } finally {
    dangGhi = false;
    const tiep = choGhi;
    choGhi = null;
    if (tiep && tiep.phien === phien) loi = (await ghiTuLuu(tiep.duAn)) ?? loi;
  }
  return loi;
}

export function useDuAn() {
  const [duAn, datDuAn] = useState<DuAn>(duAnMoiTheoCaiDat);
  const [nhatKy, datNhatKy] = useState<DongNhatKy[]>([]);
  const lichSu = useRef(new LichSu<DuAn>());
  const [, lamMoi] = useState(0);
  const hienTai = useRef(duAn);
  hienTai.current = duAn;
  const daSua = useRef(false);
  /** Dự án đúng như lần lưu/mở tệp gần nhất (so tham chiếu). */
  const [banDaLuu, datBanDaLuu] = useState<DuAn>(duAn);
  const daBaoLoi = useRef(false);
  const [loiTuLuu, datLoiTuLuu] = useState<string | null>(null);

  const ghiNhatKy = useCallback((muc: DongNhatKy["muc"], noiDung: string) => datNhatKy((n) => [dongNhatKy(muc, noiDung), ...n].slice(0, 1000)), []);

  const capNhat = useCallback(
    (moTa: string, f: (da: DuAn) => DuAn, khoaGop?: string) => {
      const cu = hienTai.current;
      const moi = { ...f(cu), suaLuc: new Date().toISOString() };
      const buocMoi = lichSu.current.ghi(cu, moTa, khoaGop);
      hienTai.current = moi;
      daSua.current = true;
      datDuAn(moi);
      if (buocMoi) ghiNhatKy("thong-tin", moTa);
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
  /** Thay cả dự án (mở tệp, tạo mới, khôi phục) — xóa lịch sử. `chuaLuu`: nội dung chưa có trong tệp nào (bản tự lưu). */
  const thayDuAn = useCallback(
    (da: DuAn, moTa: string, chuaLuu = false) => {
      lichSu.current = new LichSu<DuAn>();
      hienTai.current = da;
      daSua.current = false;
      phienMoi();
      datDuAn(da);
      datBanDaLuu(chuaLuu ? duAnMoi() : da);
      ghiNhatKy("thong-tin", moTa);
      lamMoi((x) => x + 1);
    },
    [ghiNhatKy],
  );

  useEffect(() => {
    if (!daSua.current) return;
    // Dự án lớn: đợi lâu hơn sau thay đổi cuối để không ghi liên tục khi đang thao tác.
    const soDt = duAn.lop.reduce((n, l) => n + l.doiTuong.length, 0);
    const t = setTimeout(() => void ghiTuLuu(duAn).then((loi) => {
      if (loi && !daBaoLoi.current) ghiNhatKy("loi", `KHÔNG TỰ LƯU ĐƯỢC (${loi}) — hãy lưu dự án ra tệp .bvtd (Ctrl+S) thường xuyên.`);
      daBaoLoi.current = !!loi;
      if (loi) datLoiTuLuu(loi);
      else datLoiTuLuu(null);
    }), soDt > 50_000 ? 8000 : 2000);
    return () => clearTimeout(t);
  }, [duAn, ghiNhatKy]);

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
    /** Có thay đổi chưa ghi ra tệp .bvtd. */
    chuaLuu: duAn !== banDaLuu && coNoiDung(duAn),
    danhDauDaLuu: (da: DuAn) => datBanDaLuu(da),
    loiTuLuu,
  };
}
export type KhoDuAn = ReturnType<typeof useDuAn>;
