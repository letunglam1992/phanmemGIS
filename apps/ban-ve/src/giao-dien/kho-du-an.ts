/**
 * Trạng thái các dự án đang mở (mỗi tab một dự án): mọi thay đổi đi qua `capNhat(moTa, f)` → ghi lịch sử hoàn tác + nhật ký.
 * `capNhat`, `hoanTac`, `lamLai` gắn với tab lúc dựng giao diện: việc chạy nền xong sau khi đã sang tab khác vẫn ghi đúng tab của nó.
 * Tự lưu vào IndexedDB (2 giây sau thay đổi cuối), mỗi tab một bản, để khôi phục khi phần mềm/máy gặp sự cố; tệp .bvtd là bản lưu chính thức.
 * Giữ: các tab đang mở, các tab chưa đóng của lần chạy trước, và 2 bản mới nhất trong số còn lại.
 */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { coNoiDung, dongNhatKy, duAnMoi, LichSu, type DongNhatKy } from "../loi/du-an";
import { docCaiDat } from "../loi/cai-dat";
import { khoaRieng } from "../loi/tai-khoan";
import { dongGoi, gonDuAn, moGoi } from "../loi/hinh-gon";
import type { DuAn } from "../loi/kieu";

/** Dự án mới với hệ làm việc mặc định đã đặt ở Cài đặt (chưa đặt thì để trống như trước). */
export const duAnMoiTheoCaiDat = (): DuAn => ({ ...duAnMoi(), heLamViec: docCaiDat().heMacDinh });

export const CSDL = "ban-ve-tu-luu";
/** Bản tự lưu của tab: `tab:<phiên>`. Hai khóa cũ (trước khi có tab) vẫn đọc được. */
const DAU_TAB = "tab:";
const KHOA_CU = ["du-an", "du-an-truoc"];
/** Mã của lần chạy này, tăng dần theo thời gian. */
const LAN = Date.now().toString(36);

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
export type BanGhiTuLuu = { duAn: DuAn; luc: string; tachLop?: boolean; phien?: string; goi?: Record<string, number>; /** lần chạy đã ghi */ lan?: string; /** tab đã đóng */ dong?: boolean };
const GOI_LUU = 4_000;
const khoaGoi = (phien: string | undefined, id: string, n: number) => `lop:${phien ? `${phien}/` : ""}${id}:${n}`;
const goiCua = (b: BanGhiTuLuu) => Object.entries(b.goi ?? {}).flatMap(([id, n]) => Array.from({ length: n }, (_, i) => khoaGoi(b.phien, id, i)));
export interface BanTuLuu {
  duAn: DuAn;
  luc: string;
}
/** Bản tự lưu trong danh sách: `duAn` chưa kèm đối tượng, đọc đủ bằng `docBanTuLuu`. */
export interface MucTuLuu extends BanTuLuu {
  khoa: string;
  /** Tab đã đóng trước khi thoát. */
  dong?: boolean;
  /** Vị trí trên dải tab ở lần chạy đó. */
  thuTu?: number;
}
/** Các tab chưa đóng của lần chạy trước, theo thứ tự trên dải tab (bản cũ không ghi thứ tự: theo lúc mở). */
export const tabLanTruoc = (ds: MucTuLuu[]) => ds.filter((m) => !m.dong).sort((a, b) => (a.thuTu ?? 1e6) - (b.thuTu ?? 1e6) || a.khoa.localeCompare(b.khoa));
const DAU_THU_TU = "thu-tu:";
/** Ghi thứ tự tab của lần chạy này; chỉ giữ thứ tự của ba lần chạy gần nhất. */
async function ghiThuTu(ds: string[]): Promise<void> {
  const db = await moCsdl();
  try {
    const kho = db.transaction("tu-luu", "readwrite").objectStore("tu-luu");
    await xin(kho.put(ds, DAU_THU_TU + LAN));
    const khoa = (await xin(kho.getAllKeys(IDBKeyRange.bound(DAU_THU_TU, `${DAU_THU_TU}\uffff`)))).map(String).sort();
    khoa.slice(0, -3).forEach((k) => kho.delete(k));
  } finally {
    db.close();
  }
}

/** Các bản được giữ lại, mới nhất trước. `lan` là lần chạy đang ghi (null: lúc mới mở phần mềm). */
export function chonGiu<T extends Pick<BanGhiTuLuu, "luc" | "lan" | "dong">>(ds: T[], lan: string | null): T[] {
  const dangMo = ds.filter((b) => lan !== null && b.lan === lan && !b.dong), con = ds.filter((b) => !dangMo.includes(b));
  const lanTruoc = con.filter((b) => !b.dong && b.lan !== lan).reduce((m, b) => ((b.lan ?? "") > m ? (b.lan ?? "") : m), "");
  const truoc = con.filter((b) => !b.dong && b.lan !== lan && (b.lan ?? "") === lanTruoc);
  const khac = con.filter((b) => !truoc.includes(b)).sort((a, b) => b.luc.localeCompare(a.luc)).slice(0, 2);
  return [...dangMo, ...truoc, ...khac].sort((a, b) => b.luc.localeCompare(a.luc));
}

const xin = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, loi) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => loi(r.error))));
async function docBanGhi(db: IDBDatabase): Promise<{ khoa: string; b: BanGhiTuLuu }[]> {
  const kho = db.transaction("tu-luu").objectStore("tu-luu"), vung = IDBKeyRange.bound(DAU_TAB, `${DAU_TAB}\uffff`);
  const [k, v, ...cu] = await Promise.all([xin(kho.getAllKeys(vung)), xin(kho.getAll(vung)), ...KHOA_CU.map((x) => xin(kho.get(x)))]);
  return [...k!.map((khoa, i) => ({ khoa: String(khoa), b: v![i] as BanGhiTuLuu })), ...KHOA_CU.map((khoa, i) => ({ khoa, b: cu[i] as BanGhiTuLuu }))].filter((x) => x.b);
}

/** Các bản tự lưu có dữ liệu, mới nhất trước. Bản thiếu gói dữ liệu (ghi dở) bị bỏ qua thay vì trả về lớp thiếu đối tượng. */
export async function dsTuLuu(): Promise<MucTuLuu[]> {
  try {
    const db = await moCsdl();
    try {
      const ds = await docBanGhi(db), co = new Set((await xin(db.transaction("tu-luu").objectStore("tu-luu").getAllKeys())).map(String));
      const duoc = ds.filter(({ b }) => coNoiDung(b.duAn) && goiCua(b).every((k) => co.has(k))).map(({ khoa, b }) => ({ khoa, duAn: b.duAn, luc: b.luc, lan: b.lan, dong: b.dong }));
      const giu = chonGiu(duoc, null), thuTu = new Map<string, number>();
      for (const lan of new Set(giu.map((x) => x.lan ?? ""))) ((await xin(db.transaction("tu-luu").objectStore("tu-luu").get(DAU_THU_TU + lan))) as string[] | undefined)?.forEach((id, i) => thuTu.set(DAU_TAB + id, i));
      return giu.map(({ khoa, duAn, luc, dong }) => ({ khoa, duAn: moGoi(duAn), luc, dong, thuTu: thuTu.get(khoa) }));
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}
/** Đọc đủ một bản tự lưu; null khi bản đó không còn hoặc thiếu dữ liệu. */
export async function docBanTuLuu(khoa: string): Promise<BanTuLuu | null> {
  try {
    const db = await moCsdl();
    try {
      const kho = () => db.transaction("tu-luu").objectStore("tu-luu");
      const b = (await xin(kho().get(khoa))) as BanGhiTuLuu | undefined;
      if (!b) return null;
      if (!b.tachLop) return { duAn: moGoi(b.duAn), luc: b.luc };
      const lop: DuAn["lop"] = [];
      for (const l of b.duAn.lop) {
        const goi = await Promise.all(Array.from({ length: b.goi?.[l.id] ?? 0 }, (_, n) => xin(kho().get(khoaGoi(b.phien, l.id, n)) as IDBRequest<DsDoiTuong | undefined>)));
        if (goi.some((g) => !g)) return null;
        lop.push({ ...l, doiTuong: goi.flatMap((g) => moGoi(g ?? [])) });
      }
      return { duAn: { ...b.duAn, lop }, luc: b.luc };
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

/** Đặt các bản tự lưu lấy từ tệp sao lưu (mới nhất trước) vào kho tự lưu, thay các bản đang có. `ten`: kho của tài khoản khác. */
export async function datBanTuLuu(ds: BanTuLuu[], ten = khoaRieng(CSDL)): Promise<void> {
  const db = await moCsdl(ten);
  try {
    await new Promise<void>((ok, loi) => {
      const tx = db.transaction("tu-luu", "readwrite"), k = tx.objectStore("tu-luu");
      k.clear();
      ds.forEach((b, i) => k.put({ duAn: dongGoi(b.duAn), luc: b.luc, lan: LAN } satisfies BanGhiTuLuu, `${DAU_TAB}sao-luu-${LAN}-${String(ds.length - i).padStart(3, "0")}`));
      tx.oncomplete = () => ok();
      tx.onerror = tx.onabort = () => loi(tx.error ?? new Error("Không ghi được dự án (có thể hết dung lượng ổ đĩa)."));
    });
  } finally {
    db.close();
  }
}

/** Đối tượng từng lớp đã ghi lần trước của mỗi tab (so tham chiếu) + số gói — chỉ ghi lại lớp có dữ liệu đổi. */
const daGhi = new Map<string, Map<string, { ds: unknown; goi: number }>>();
/** Nhường chỗ cho thao tác của người dùng, tối đa 0,1 giây. */
const nghi = () => new Promise<void>((ok) => (typeof requestIdleCallback === "function" ? requestIdleCallback(() => ok(), { timeout: 100 }) : setTimeout(ok, 0)));
interface ViecGhi { phien: string; duAn: DuAn; dong: boolean; /** bản tự lưu cũ mà tab này được khôi phục từ đó: ghi xong thì bỏ */ thay?: string }
let dangGhi = false;
const choGhi = new Map<string, ViecGhi>();

async function ghiMot(db: IDBDatabase, v: ViecGhi, boBanCu: boolean): Promise<void> {
  const { phien, duAn } = v;
  const giaoDich = <T,>(f: (kho: IDBObjectStore) => IDBRequest<T> | void) =>
    new Promise<T | undefined>((ok, loi) => {
      const tx = db.transaction("tu-luu", "readwrite");
      const r = f(tx.objectStore("tu-luu"));
      tx.oncomplete = () => ok(r ? r.result : undefined);
      tx.onerror = tx.onabort = () => loi(tx.error ?? new Error("Không ghi được bản tự lưu"));
    });
  /** Bỏ các bản không giữ nữa và gói dữ liệu không còn bản nào dùng (lớp đã xóa, bản cũ hơn). */
  const don = async (chiDangMo: boolean) => {
    const tat = await docBanGhi(db), giu = new Set(chiDangMo ? tat.filter((x) => x.b.lan === LAN && !x.b.dong).map((x) => x.b) : chonGiu(tat.map((x) => x.b), LAN));
    const bo = tat.filter((x) => !giu.has(x.b) || (x.khoa === v.thay && !chiDangMo)), boBan = new Set(bo.map((x) => x.b));
    const con = new Set(tat.filter((x) => !boBan.has(x.b)).flatMap((x) => goiCua(x.b)));
    const thua = ((await giaoDich<IDBValidKey[]>((k) => k.getAllKeys())) ?? []).map(String).filter((k) => k.startsWith("lop:") && !con.has(k) && (!chiDangMo || !k.startsWith(`lop:${phien}/`)));
    if (bo.length || thua.length) await giaoDich((k) => [...bo.map((x) => x.khoa), ...thua].forEach((x) => k.delete(x)));
  };
  if (boBanCu) await don(true);
  // Mỗi gói một giao dịch, nghỉ giữa các gói: sao chép dữ liệu vào IndexedDB không chặn giao diện lâu.
  const da = daGhi.get(phien) ?? daGhi.set(phien, new Map()).get(phien)!;
  const goi: Record<string, number> = {};
  for (const l of duAn.lop) {
    goi[l.id] = Math.ceil(l.doiTuong.length / GOI_LUU);
    if (da.get(l.id)?.ds === l.doiTuong) continue;
    for (let n = 0; n < goi[l.id]!; n++) {
      await giaoDich((k) => k.put(dongGoi(l.doiTuong.slice(n * GOI_LUU, (n + 1) * GOI_LUU)), khoaGoi(phien, l.id, n)));
      await nghi();
    }
    da.set(l.id, { ds: l.doiTuong, goi: goi[l.id]! });
  }
  const ban: BanGhiTuLuu = { duAn: { ...duAn, lop: duAn.lop.map((l) => ({ ...l, doiTuong: [] })) }, luc: new Date().toISOString(), tachLop: true, goi, phien, lan: LAN, ...(v.dong ? { dong: true } : {}) };
  await giaoDich((k) => k.put(ban, DAU_TAB + phien));
  await don(false);
  for (const id of [...da.keys()]) if (!(id in goi)) da.delete(id);
  if (v.dong) daGhi.delete(phien);
}

/** Trả về lỗi (chuỗi) khi không tự lưu được; null = đã lưu hoặc đã xếp hàng. */
async function ghiTuLuu(v: ViecGhi): Promise<string | null> {
  if (dangGhi) {
    choGhi.set(v.phien, v); // lần ghi trước chưa xong (dự án lớn) — ghi bản mới nhất của tab ngay sau đó
    return null;
  }
  dangGhi = true;
  let loi: string | null = null;
  try {
    const db = await moCsdl();
    try {
      await ghiMot(db, v, false);
    } catch {
      // Thường là hết hạn mức đĩa: chỉ giữ bản của các tab đang mở để lấy chỗ rồi thử lại một lần.
      daGhi.delete(v.phien);
      await ghiMot(db, v, true);
    } finally {
      db.close();
    }
  } catch (e) {
    loi = thongDiepLoi(e);
  } finally {
    dangGhi = false;
    const [tiep] = choGhi.values();
    if (tiep) {
      choGhi.delete(tiep.phien);
      loi = (await ghiTuLuu(tiep)) ?? loi;
    }
  }
  return loi;
}

/** Phần nhìn thấy của tab, cất khi sang tab khác và trả lại khi quay về. Giao diện tự định nội dung. */
export interface TabDuAn {
  id: string;
  duAn: DuAn;
  lichSu: LichSu<DuAn>;
  /** Dự án đúng như lần lưu/mở tệp gần nhất (so tham chiếu). */
  daLuu: DuAn | null;
  /** Bản đã đưa vào hàng tự lưu gần nhất. */
  daTuLuu: DuAn | null;
  /** Tab trống chưa dùng: mở dự án thì thay luôn tab này. */
  trong: boolean;
  thay?: string;
  /** Tệp .bvtd của dự án: tên đề nghị, và nơi đã lưu/mở (bản cài). */
  tep: { ten: string | null; noi: string | null };
  giaoDien?: unknown;
}
const taoTab = (duAn: DuAn, o: Partial<TabDuAn> = {}): TabDuAn => ({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, duAn, lichSu: new LichSu<DuAn>(), daLuu: duAn, daTuLuu: duAn, trong: false, tep: { ten: null, noi: null }, ...o });
export const tabChuaLuu = (t: TabDuAn) => t.duAn !== t.daLuu && coNoiDung(t.duAn);
/** Mỗi tab giữ dữ liệu và lịch sử hoàn tác trong bộ nhớ. */
export const TOI_DA_TAB = 12;

export function useDuAn() {
  const [ds] = useState(() => [taoTab(duAnMoiTheoCaiDat(), { trong: true })]); // mảng cố định, sửa tại chỗ rồi `ve()`
  const [idMo, datIdMo] = useState(ds[0]!.id);
  /** Tab hiện hành ngay trong lượt xử lý (mở liền nhiều dự án). */
  const mo = useRef(idMo);
  const datMo = useCallback((id: string) => ((mo.current = id), datIdMo(id)), []);
  const [, datLan] = useState(0);
  const ve = useCallback(() => datLan((x) => x + 1), []);
  const [nhatKy, datNhatKy] = useState<DongNhatKy[]>([]);
  const daBaoLoi = useRef(false);
  const [loiTuLuu, datLoiTuLuu] = useState<string | null>(null);
  const tab = ds.find((t) => t.id === idMo) ?? ds[0]!, duAn = tab.duAn;

  const ghiNhatKy = useCallback((muc: DongNhatKy["muc"], noiDung: string) => datNhatKy((n) => [dongNhatKy(muc, noiDung), ...n].slice(0, 1000)), []);
  const tuLuu = useCallback((t: TabDuAn, dong = false) => {
    if (t.daTuLuu === t.duAn && !dong) return;
    t.daTuLuu = t.duAn;
    const thay = t.thay;
    t.thay = undefined;
    void ghiTuLuu({ phien: t.id, duAn: t.duAn, dong, thay }).then((loi) => {
      if (loi && !daBaoLoi.current) ghiNhatKy("loi", `KHÔNG TỰ LƯU ĐƯỢC (${loi}) — hãy lưu dự án ra tệp .bvtd (Ctrl+S) thường xuyên.`);
      daBaoLoi.current = !!loi;
      datLoiTuLuu(loi);
    });
  }, [ghiNhatKy]);

  /** Sửa dự án của một tab bất kỳ. */
  const capNhatTab = useCallback((id: string, moTa: string, f: (da: DuAn) => DuAn, khoaGop?: string) => {
    const t = ds.find((x) => x.id === id);
    if (!t) return;
    const buocMoi = t.lichSu.ghi(t.duAn, moTa, khoaGop);
    t.duAn = gonDuAn({ ...f(t.duAn), suaLuc: new Date().toISOString() });
    t.trong = false;
    ve();
    if (buocMoi) ghiNhatKy("thong-tin", moTa);
  }, [ds, ve, ghiNhatKy]);
  const { capNhat, hoanTac, lamLai } = useMemo(() => {
    const lui = (kieu: "hoanTac" | "lamLai", ten: string) => () => {
      const t = ds.find((x) => x.id === idMo), b = t?.lichSu[kieu](t.duAn);
      if (!t || !b) return;
      t.duAn = b.tt;
      ve();
      ghiNhatKy("thong-tin", `${ten}: ${b.moTa}`);
    };
    return { capNhat: (moTa: string, f: (da: DuAn) => DuAn, khoaGop?: string) => capNhatTab(idMo, moTa, f, khoaGop), hoanTac: lui("hoanTac", "Hoàn tác"), lamLai: lui("lamLai", "Làm lại") };
  }, [ds, idMo, ve, ghiNhatKy, capNhatTab]);

  const chonTab = datMo;
  /** Mở dự án ở tab mới (tab đang mở còn trống thì dùng luôn). `chuaLuu`: nội dung chưa có trong tệp nào (bản tự lưu). */
  const moTab = useCallback((da: DuAn, moTa: string, o: { chuaLuu?: boolean; tep?: TabDuAn["tep"]; thay?: string; trong?: boolean } = {}): string => {
    const moi = taoTab(gonDuAn(da), { trong: !!o.trong, thay: o.thay, ...(o.chuaLuu ? { daLuu: null, daTuLuu: null } : {}), ...(o.tep ? { tep: o.tep } : {}) });
    const i = ds.findIndex((t) => t.id === mo.current);
    if (ds[i]?.trong) ds[i] = moi;
    else ds.splice(i + 1, 0, moi);
    datMo(moi.id);
    ghiNhatKy("thong-tin", moTa);
    return moi.id;
  }, [ds, datMo, ghiNhatKy]);
  /** Đóng tab, giữ bản tự lưu; đóng tab cuối thì còn một tab trống. Trả về id tab sẽ hiện. */
  const dongTab = useCallback((id: string): string => {
    const i = ds.findIndex((t) => t.id === id), t = ds[i];
    if (!t) return mo.current;
    if (coNoiDung(t.duAn)) tuLuu(t, true);
    ds.splice(i, 1);
    if (!ds.length) ds.push(taoTab(duAnMoiTheoCaiDat(), { trong: true }));
    const con = id === mo.current ? ds[Math.min(i, ds.length - 1)]!.id : mo.current;
    datMo(con);
    ve();
    if (!t.trong) ghiNhatKy("thong-tin", `Đóng dự án "${t.duAn.ten}"`);
    return con;
  }, [ds, datMo, ve, tuLuu, ghiNhatKy]);

  /** Chuyển tab tới vị trí khác trên dải tab. */
  const doiCho = useCallback((id: string, den: number) => {
    const i = ds.findIndex((t) => t.id === id);
    if (i < 0 || den < 0 || den >= ds.length || i === den) return;
    ds.splice(den, 0, ...ds.splice(i, 1));
    ve();
  }, [ds, ve]);
  const thuTu = ds.map((t) => t.id).join("|");
  useEffect(() => void ghiThuTu(thuTu.split("|")).catch(() => {}), [thuTu]);

  // Tab ở phía sau (vừa rời đi, hoặc việc nền vừa ghi vào): tự lưu ngay. Tab đang làm: tự lưu sau thay đổi cuối.
  useEffect(() => ds.forEach((t) => t.id !== idMo && tuLuu(t)));
  useEffect(() => {
    if (tab.daTuLuu === duAn) return;
    // Dự án lớn: đợi lâu hơn sau thay đổi cuối để không ghi liên tục khi đang thao tác.
    const soDt = duAn.lop.reduce((n, l) => n + l.doiTuong.length, 0);
    const h = setTimeout(() => tuLuu(tab), soDt > 50_000 ? 8000 : 2000);
    return () => clearTimeout(h);
  }, [tab, duAn, tuLuu]);

  return {
    duAn,
    tab,
    /** Tab hiện hành ngay lúc gọi (có thể mới hơn lần dựng này). */
    idDangMo: () => mo.current,
    dsTab: ds as readonly TabDuAn[],
    capNhat,
    capNhatTab,
    hoanTac,
    lamLai,
    chonTab,
    moTab,
    dongTab,
    doiCho,
    nhatKy,
    ghiNhatKy,
    coHoanTac: tab.lichSu.coHoanTac,
    coLamLai: tab.lichSu.coLamLai,
    buocHoanTac: tab.lichSu.buocHoanTac,
    buocLamLai: tab.lichSu.buocLamLai,
    /** Có thay đổi chưa ghi ra tệp .bvtd (tab đang mở). */
    chuaLuu: tabChuaLuu(tab),
    /** Các tab có thay đổi chưa ghi ra tệp. */
    dsChuaLuu: ds.filter(tabChuaLuu),
    danhDauDaLuu: (t: TabDuAn, da: DuAn, tep: TabDuAn["tep"]) => ((t.daLuu = da), (t.tep = tep), ve()),
    loiTuLuu,
  };
}
export type KhoDuAn = ReturnType<typeof useDuAn>;
