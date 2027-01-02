/**
 * "Bản đồ theo xã": nạp các gói dữ liệu (.gpmbrung) một lần → lưu trong máy. Hộp chọn: tích loại bản đồ cần xem, tích xã; bảng bên
 * trái chỉ liệt kê những bản đồ đã chọn. Mặc định không loại nào được chọn, chỉ có ranh xã. Nguồn: mọi gói đã nạp (QH 3 loại rừng, Hiện trạng rừng, Hiện trạng rừng 2025, Quy hoạch tỉnh…) và ranh giới xã đó
 * (ranh 75 xã/phường đóng sẵn trong phần mềm). Mã xã thống nhất giữa các gói = số thứ tự trong ranh 75 xã.
 * Lớp của xã được nhận ra qua `tenTep = rung-xa:<mã>:…` (gói cũ: `rung-xa:<mã>:qh|ht`, gói mới: `rung-xa:<mã>:<chủ đề>:<lớp>`,
 * ranh: `rung-xa:<mã>:ranh`) nên vẫn đúng sau khi lưu/mở lại dự án.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { taoLop, type DoiTuong, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { WGS84 } from "../loi/he-toa-do";
import { chuDeCua, CHU_DE_MAC_DINH, lopCuaGoi, moGoi, type ChiMucGoiRung, type MoTaLopGoi } from "../loi/rung/goi-du-lieu";
import { docCacGoiRung, ghiGoiDaMo, SU_KIEN_GOI, xoaGoiRung } from "./kho-rung";
import { canXem, chuTacDong, docTacDong, napKemTacDong, SU_KIEN_TAC_DONG } from "./tac-dong";
import { taiRanh } from "./ranh-xa";
import { hoiBoNho } from "./bo-nho";
import { goiDoc } from "../nen/may-nen";
import type { ChonToanTinh, TienDoToanTinh } from "./toan-tinh-ban-do";
import { createPortal } from "react-dom";
import { TheGap } from "./TheGap";
import { HopNhomGoi } from "./HopNhomGoi";
import { chiaNhom, docNhom, KHOA_NHOM_GOI, tenTrongNhom } from "../loi/rung/nhom-goi";
import { HopXoaGoi } from "./HopXoaGoi";
import { ghiDaXoaGoi } from "./tu-nap-goi";
import { Hop } from "./Hop";
import { BieuTuong } from "./BieuTuong";
import { thongDiepLoi } from "../loi/thong-diep-loi";

interface Props {
  lop: LopDuLieu[];
  thuTuLop: number;
  onThemLop(ds: LopDuLieu[], moTa: string, idPhong?: string): void;
  /** Chèn lớp vào ngay trên các lớp cùng xã (giữ nhóm), không phóng bản đồ. */
  onChenLop(ds: LopDuLieu[], moTa: string): void;
  onGoLop(ids: string[], moTa: string): void;
  /** Thay nội dung các lớp (giữ mã, tên, thứ tự, ẩn hiện, kiểu vẽ). */
  onThayLop(ds: Map<string, LopDuLieu>, moTa: string): void;
  /** mở bảng dự án bị đổi số liệu khi thay gói */
  onTacDong(): void;
  onBao(kieu: "loi" | "canh-bao" | "thong-tin", noiDung: string): void;
  /** mở hộp đặt thư mục tự nạp gói */
  onThuMuc(): void;
  /** mở hộp kiểm tra gói mới trên trang tải */
  onGoiMang(): void;
  /** mở bảng diện tích theo loại × xã của các lớp đang tích */
  onThongKe(lop: ChonToanTinh["lop"]): void;
  /** chủ đề các gói đã biết là có bản mới */
  goiCoMoi: string[];
  /** Xã có dữ liệu của người dùng (mã → tên các lớp): đưa lên đầu danh sách. */
  xaCoDuLieu?: Map<string, string[]>;
  /** Yêu cầu bật một xã từ nơi khác (nút ở danh sách lớp): lớp của xã chèn DƯỚI lớp `duoiLop`, không dời khung nhìn. */
  yeuCau?: { ma: string; ten: string; duoiLop: string; lan: number } | null;
  onChenDuoi(ds: LopDuLieu[], moTa: string, duoiLop: string): void;
  onXongYeuCau(): void;
  /** Bản đồ của cả 75 xã (chỉ để xem). */
  toanTinh: ChonToanTinh | null;
  tienDo: TienDoToanTinh | null;
  la3d: boolean;
  onToanTinh(c: ChonToanTinh | null): void;
  /** hộp chọn bản đồ, xã đang mở */
  moHop: boolean;
  onMoHop(mo: boolean): void;
}

/** Khóa chọn lớp: "<chủ đề>:<mã lớp>" hoặc "ranh". */
const khoaLop = (g: ChiMucGoiRung, l: MoTaLopGoi) => `${chuDeCua(g)}:${l.ma}`;
/** tenTep của lớp; gói cũ giữ dạng rung-xa:<mã>:qh|ht như trước để dự án đã lưu vẫn nhận ra. */
const tenTepLop = (g: ChiMucGoiRung, l: MoTaLopGoi, ma: string) => (chuDeCua(g) === CHU_DE_MAC_DINH ? `rung-xa:${ma}:${l.ma}` : `rung-xa:${ma}:${chuDeCua(g)}:${l.ma}`);
/** Tên ngắn hiện trên bảng chọn: nhóm theo chủ đề, bỏ phần lặp tên chủ đề. */
const tenChuDeNgan = (g: ChiMucGoiRung) => (chuDeCua(g) === CHU_DE_MAC_DINH ? "Bản đồ rừng (3 loại rừng)" : g.tenChuDe ?? chuDeCua(g));
const tenLopNgan = (g: ChiMucGoiRung, l: MoTaLopGoi) => {
  if (chuDeCua(g) === CHU_DE_MAC_DINH) return l.ma === "qh" ? "Quy hoạch" : l.ma === "ht" ? "Hiện trạng" : l.ten;
  let t = l.ten.replace(/^QH tỉnh\s*[–-]\s*/i, "").replace(/\s*\(.*\)\s*$/, "");
  if (g.tenChuDe && t.startsWith(`${g.tenChuDe} – `)) t = t.slice(g.tenChuDe.length + 3);
  return t === g.tenChuDe ? (/^hiện trạng/i.test(t) ? "Hiện trạng" : "Toàn bộ bản đồ") : t.charAt(0).toUpperCase() + t.slice(1);
};
/** Lớp có lấy từ bản gói khác không. Dự án lưu bằng bản trước 1.0.11 chỉ ghi ngày lập gói ở dòng ghi chú. */
export function lopKhacGoi(l: Pick<LopDuLieu, "ngayGoi" | "canhBao">, ngayTao: string): boolean {
  if (l.ngayGoi) return l.ngayGoi !== ngayTao;
  const ngay = /gói tạo (\d{4}-\d\d-\d\d)/.exec(l.canhBao.join(" "))?.[1];
  return !!ngay && ngay !== ngayTao.slice(0, 10);
}
/** Hai lớp thường có của một gói quy hoạch: thành hai cột trong nhóm. */
const COT_NHOM = ["Toàn bộ bản đồ", "Chỉ phần quy hoạch"];
const tenCot = (t: string) => (t === "Toàn bộ bản đồ" ? "Toàn bộ" : t === "Chỉ phần quy hoạch" ? "Phần quy hoạch" : t);
interface XaHop {
  ma: string;
  ten: string;
  /** số lô/đối tượng theo chủ đề */
  so: Record<string, number>;
}
const tenGon = (ten: string) => ten.replace(/^(Xã|Phường)\s+/i, "");
/** Khóa mới từ bản 1.1.6: trước đó mọi lớp mặc định được chọn, nên không dùng lại lựa chọn cũ. */
const KHOA_CHON = "bvtd-rung-xa-lop-2";
const chuanTen = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const boLap = (r: ToaDo[]) => (r.length > 1 && r[0]![0] === r[r.length - 1]![0] && r[0]![1] === r[r.length - 1]![1] ? r.slice(0, -1) : r);

const BIEU_TUONG_GOI: Record<string, string> = { [CHU_DE_MAC_DINH]: "rungDac", "htr-2025": "cayDac", "qh-tinh": "banDo", "mo-khoang-san": "moDa" };
export function BangRungXa(p: Props) {
  const [goi, datGoi] = useState<ChiMucGoiRung[] | undefined>(undefined);
  const [dang, datDang] = useState<string | null>(null);
  /** xã đã tích, đang chờ hoặc đang đọc dữ liệu */
  const [dangMo, datDangMo] = useState<ReadonlySet<string>>(new Set());
  const hangMo = useRef<XaHop[]>([]), boMo = useRef(new Set<string>()), dangChayMo = useRef(false);
  const nay = useRef<{ p: Props; dangDung: Record<string, boolean>; lopDangChon(x: XaHop, c: Record<string, boolean>): { g: ChiMucGoiRung; l: MoTaLopGoi }[] }>(null!);
  const [loc, datLoc] = useState("");
  const [tacDong, datTacDong] = useState(docTacDong);
  useEffect(() => { const f = () => datTacDong(docTacDong()); window.addEventListener(SU_KIEN_TAC_DONG, f); return () => window.removeEventListener(SU_KIEN_TAC_DONG, f); }, []);
  /** hiện cả bản đồ không có dữ liệu ở các xã đang bật */
  const [hienHet, datHienHet] = useState(false);
  const [nhom, datNhom] = useState(() => docNhom(localStorage.getItem(KHOA_NHOM_GOI))), [xepNhom, datXepNhom] = useState(false);
  /** nhóm đang mở, nhớ cho lần sau */
  const [, veLai] = useState(0), moNhom = (id: string, macDinh = false) => (localStorage.getItem(`bvtd-the-${id}`) ?? (macDinh ? "1" : "0")) === "1", datMoNhom = (id: string, mo: boolean) => (localStorage.setItem(`bvtd-the-${id}`, mo ? "1" : "0"), veLai((x) => x + 1));
  /** đang mở hộp xóa gói; `cd`: gói tích sẵn */
  const [xoa, datXoa] = useState<{ cd?: string } | null>(null);
  const [chon, datChon] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(KHOA_CHON) ?? "{}") as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  /** Loại bản đồ đang dùng: đã tích, hoặc đang có trên bản vẽ (dự án mở từ tệp). Ranh xã mặc định có. */
  const dangDung = useMemo(() => {
    const co = new Set(p.lop.flatMap((l) => /^rung-xa:[^:]+:(.+)$/.exec(l.tenTep ?? "")?.[1] ?? []));
    const m: Record<string, boolean> = { ranh: (chon.ranh ?? true) || co.has("ranh") };
    for (const g of goi ?? []) for (const l of lopCuaGoi(g)) m[khoaLop(g, l)] = !!chon[khoaLop(g, l)] || co.has(tenTepLop(g, l, "").slice("rung-xa::".length));
    return m;
  }, [goi, chon, p.lop]);
  const dangChon = (k: string) => !!dangDung[k];
  useEffect(() => localStorage.setItem(KHOA_CHON, JSON.stringify(chon)), [chon]);
  const docLai = () =>
    docCacGoiRung()
      .then(datGoi)
      .catch(() => datGoi([]));
  useEffect(() => {
    void docLai();
    const f = () => void docLai();
    window.addEventListener(SU_KIEN_GOI, f);
    return () => window.removeEventListener(SU_KIEN_GOI, f);
  }, []);

  const lopCuaXa = (ma: string) => p.lop.filter((l) => l.tenTep?.startsWith(`rung-xa:${ma}:`));
  const maBat = useMemo(() => new Set(p.lop.flatMap((l) => /^rung-xa:([^:]*):/.exec(l.tenTep ?? "")?.[1] ?? [])), [p.lop]);
  const dangBat = (ma: string) => maBat.has(ma);

  const nap = async (fs: File[]) => {
    for (const f of fs) {
      datDang(`Đang nạp ${f.name} (${(f.size / 1e6).toFixed(0)} MB) vào máy…`);
      try {
        const g = moGoi(new Uint8Array(await f.arrayBuffer())), c = g.chiMuc, r = await napKemTacDong(c, () => ghiGoiDaMo(g), datDang);
        p.onBao("thong-tin", `Đã nạp "${c.tenChuDe ?? "Dữ liệu rừng"}": ${c.xa.length} đơn vị, ${c.xa.reduce((s, x) => s + x.soLo, 0).toLocaleString("vi-VN")} đối tượng — lần sau mở phần mềm đã có sẵn.`);
        if (r.tacDong) p.onBao(canXem(r.tacDong) ? "canh-bao" : "thong-tin", chuTacDong(r.tacDong));
      } catch (e) {
        p.onBao("loi", `Không nạp được ${f.name}: ${thongDiepLoi(e)}`);
      }
    }
    datDang(null);
    await docLai();
  };

  /** Dựng các lớp `ds` (và ranh nếu `coRanh`) của một xã; thứ tự lớp bắt đầu từ `thuTu`. */
  const dungLop = async (x: XaHop, ds: { g: ChiMucGoiRung; l: MoTaLopGoi }[], coRanh: boolean, thuTu: number) => {
      const moi: LopDuLieu[] = [];
      const theoGoi = new Map<string, MoTaLopGoi[]>(), dtCua = new Map<MoTaLopGoi, DoiTuong[]>();
      for (const { g, l } of ds) (theoGoi.get(chuDeCua(g)) ?? theoGoi.set(chuDeCua(g), []).get(chuDeCua(g))!).push(l);
      for (const [cd, ls] of theoGoi) (await goiDoc("giaiXa", [cd, x.ma, ls.map((l) => ({ l, tienTo: `rx${x.ma}${cd}${l.ma}` }))])).forEach((d, i) => dtCua.set(ls[i]!, d));
      for (const { g, l } of ds) {
        const dt = dtCua.get(l)!;
        if (!dt.length) continue;
        const lop = taoLop(`${l.tenNgan} · ${tenGon(x.ten)}`, "mapinfo", g.he, dt, thuTu + moi.length);
        lop.tenTep = tenTepLop(g, l, x.ma);
        lop.ngayGoi = g.ngayTao;
        lop.kieu = {
          ...lop.kieu,
          mau: "#9e9e9e",
          doDucNen: l.doDucNen ?? 0.5,
          netDay: l.hinh === "duong" ? 2.5 : 1,
          hienNhan: !!l.hienNhan,
          mauTheo: {
            truong: l.truongMau,
            bang: Object.fromEntries(Object.entries(l.bang).map(([k, v]) => [k, v.mau])),
            nhan: Object.fromEntries(Object.entries(l.bang).map(([k, v]) => [k, v.nhan])),
            ...(l.mauKhac ? { khac: l.mauKhac } : {}),
          },
        };
        lop.canhBao = [
          `${g.tenChuDe ?? "Dữ liệu rừng"} — gói tạo ${g.ngayTao.slice(0, 10)} từ ${g.nguon.tep}; hệ: ${g.moTaHe}.`,
          g.saiSoLuoi ? `Tọa độ lưu theo lưới ${1000 / (g.luoi ?? 100)} mm (sai số lớn nhất ${(g.saiSoLuoi * 1000).toFixed(2)} mm so với tệp gốc); hình không đơn giản hóa.` : "Hình học gốc, tọa độ nguyên giá trị.",
          `Gán theo xã: ${g.quyTacGan}.`,
          `Phân nhóm: ${g.canCuPhanNhom}`,
          `Tô màu theo trường ${l.truongMau}.`,
          "Gói không chứa thông tin cá nhân (tên chủ rừng, người nhận khoán…).",
        ];
        moi.push(lop);
      }
      if (coRanh) {
        try {
          const ds = await taiRanh();
          const r = ds.find((d) => chuanTen(d.ten) === chuanTen(x.ten)) ?? ds.find((d) => String(d.stt) === x.ma);
          if (r) {
            const l = taoLop(`Ranh · ${x.ten}`, "kml", WGS84, r.vung.filter((v) => v[0]).map((v, i) => ({ id: `rr${x.ma}-${i}`, loai: "vung" as const, toaDo: boLap(v[0]!), ...(v.length > 1 ? { lo: v.slice(1).map(boLap) } : {}), thuocTinh: { ten: r.ten, stt: r.stt } })), thuTu + moi.length);
            l.tenTep = `rung-xa:${x.ma}:ranh`;
            l.kieu = { ...l.kieu, mau: "#ff6f00", doDucNen: 0, netDay: 2.5, kieuNet: "dut", hienNhan: false };
            l.canhBao = ["Ranh giới 75 xã/phường tỉnh Sơn La (GeoJSON WGS-84, đóng sẵn trong phần mềm)."];
            moi.push(l);
          } else if (x.ma !== "NGOAI_RANH") p.onBao("loi", `Không tìm thấy ranh của ${x.ten} trong ranh 75 xã/phường đóng sẵn.`);
        } catch (e) {
          p.onBao("loi", `Không đọc được ranh 75 xã đóng sẵn: ${thongDiepLoi(e)}`);
        }
      }
      return moi;
  };
  const lopDangChon = (x: XaHop, c: Record<string, boolean>) =>
    (goi ?? []).flatMap((g) => lopCuaGoi(g).filter((l) => c[khoaLop(g, l)] && g.xa.some((v) => v.ma === x.ma)).map((l) => ({ g, l })));

  const bat = async (x: XaHop) => {
    if (!goi?.length) return;
    const lopChon = lopDangChon(x, dangDung);
    if (!lopChon.length && !dangChon("ranh")) return p.onBao("loi", "Chọn ít nhất một bản đồ ở bước 1 rồi tích xã.");
    if (!hoiBoNho(p.lop, `Bật thêm ${x.ten}`)) return;
    hangMo.current.push(x);
    datDangMo((s) => new Set(s).add(x.ma));
    if (!dangChayMo.current) await chayHangMo();
  };
  /** Mở các xã đang chờ. Xã tích thêm trong lúc mở thì gom vào lượt sau: đọc cùng lúc, thêm vào bản vẽ một lần (hoàn tác một lần). */
  const chayHangMo = async () => {
    dangChayMo.current = true;
    try {
      while (hangMo.current.length) {
        const dot = hangMo.current.splice(0), q = nay.current;
        datDang(dot.length === 1 ? `Đang mở ${dot[0]!.ten}…` : `Đang mở ${dot.length} xã…`);
        const kq = await Promise.allSettled(dot.map((x) => dungLop(x, q.lopDangChon(x, q.dangDung), !!q.dangDung.ranh, q.p.thuTuLop)));
        const xong: XaHop[] = [], moi: LopDuLieu[] = [];
        kq.forEach((r, i) => {
          const x = dot[i]!, bo = boMo.current.delete(x.ma);
          if (r.status === "rejected") q.p.onBao("loi", `Không mở được dữ liệu ${x.ten}: ${thongDiepLoi(r.reason)}`);
          else if (!bo) (xong.push(x), moi.push(...r.value));
        });
        const ten = xong.length <= 3 ? xong.map((x) => x.ten).join(", ") : `${xong.length} xã (${xong.slice(0, 2).map((x) => x.ten).join(", ")}…)`;
        if (moi.length) nay.current.p.onThemLop(moi, `Bản đồ theo xã: bật ${ten} (${moi.length} lớp)`, moi.filter((l) => l.tenTep?.endsWith(":ranh")).at(-1)?.id);
        datDangMo((s) => new Set([...s].filter((ma) => !dot.some((x) => x.ma === ma))));
      }
    } finally {
      dangChayMo.current = false;
      datDang(null);
    }
  };
  /** Bỏ tích xã còn đang chờ mở. */
  const thoiMo = (x: XaHop) => {
    const i = hangMo.current.findIndex((v) => v.ma === x.ma);
    if (i >= 0) hangMo.current.splice(i, 1);
    else boMo.current.add(x.ma);
    datDangMo((s) => new Set([...s].filter((ma) => ma !== x.ma)));
  };
  nay.current = { p, dangDung, lopDangChon };
  // Bật xã theo yêu cầu từ danh sách lớp
  useEffect(() => {
    const y = p.yeuCau;
    if (!y || goi === undefined || dang) return;
    p.onXongYeuCau();
    if (dangBat(y.ma)) return p.onBao("thong-tin", `Bản đồ ${y.ten} đang bật sẵn.`);
    const x = dsXa.find((v) => v.ma === y.ma) ?? { ma: y.ma, ten: y.ten, so: {} };
    if (!hoiBoNho(p.lop, `Bật thêm ${y.ten}`)) return;
    void (async () => {
      datDang(`Đang mở ${y.ten}…`);
      try {
        const lopChon = lopDangChon(x, dangDung);
        const moi = await dungLop(x, lopChon, dangChon("ranh") || !lopChon.length, p.thuTuLop);
        p.onChenDuoi(moi, `Bản đồ theo xã: bật ${y.ten} (${moi.length} lớp)`, y.duoiLop);
        p.onBao("thong-tin", lopChon.length ? `Đã bật ${moi.length} lớp bản đồ của ${y.ten}, đặt dưới lớp của bạn.` : `Mới bật ranh ${y.ten}: ${goi.length ? "chọn bản đồ cần xem trong bảng vừa mở" : "máy chưa nạp gói bản đồ nào"}.`);
        if (!lopChon.length) p.onMoHop(true);
      } catch (e) {
        p.onBao("loi", `Không mở được dữ liệu ${y.ten}: ${thongDiepLoi(e)}`);
      } finally {
        datDang(null);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.yeuCau, goi, dang]);

  // Toàn bộ 75 xã: theo đúng các lớp đang tích; nạp/xóa gói thì vẽ lại.
  const chonToanTinh = (c: Record<string, boolean>): ChonToanTinh => ({
    lop: (goi ?? []).flatMap((g) => lopCuaGoi(g).filter((l) => c[khoaLop(g, l)]).map((l) => ({ g, l }))),
    ranh: !!c.ranh,
  });
  const khoaDung = Object.keys(dangDung).filter((k) => dangDung[k]).join("|");
  useEffect(() => {
    if (p.toanTinh && goi) p.onToanTinh(chonToanTinh(dangDung));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goi, khoaDung]);

  const lopCuaGoiTrenBanVe = (g: ChiMucGoiRung) => {
    const duoi = new Set(lopCuaGoi(g).map((l) => tenTepLop(g, l, "").slice("rung-xa::".length)));
    return p.lop.filter((l) => duoi.has(/^rung-xa:[^:]+:(.+)$/.exec(l.tenTep ?? "")?.[1] ?? ""));
  };
  const xoaGoi = async (ds: ChiMucGoiRung[], goLop: boolean) => {
    const daXoa: ChiMucGoiRung[] = [];
    for (const g of ds)
      try {
        await xoaGoiRung(chuDeCua(g));
        ghiDaXoaGoi(chuDeCua(g), g.ngayTao);
        daXoa.push(g);
      } catch (e) {
        p.onBao("loi", `Không xóa được gói "${tenChuDeNgan(g)}": ${thongDiepLoi(e)}`);
      }
    const ids = goLop ? daXoa.flatMap((g) => lopCuaGoiTrenBanVe(g).map((l) => l.id)) : [];
    if (ids.length) p.onGoLop(ids, `Bản đồ theo xã: gỡ ${ids.length} lớp của gói vừa xóa`);
    // nạp lại gói sau này thì không tự bật
    datChon((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !daXoa.some((g) => k.startsWith(`${chuDeCua(g)}:`)))));
    if (daXoa.length) p.onBao("thong-tin", `Đã xóa khỏi máy: ${daXoa.map(tenChuDeNgan).join(", ")}.`);
    await docLai();
    window.dispatchEvent(new Event(SU_KIEN_GOI));
    datXoa(null);
  };

  const tat = (x: XaHop) => {
    const ids = lopCuaXa(x.ma).map((l) => l.id);
    if (ids.length) p.onGoLop(ids, `Bản đồ theo xã: tắt ${x.ten}`);
  };

  /** Tích/bỏ tích một hoặc nhiều loại lớp: các xã đang bật tự thêm/gỡ lớp đó ngay. Không có `gl`: ranh xã. */
  const doiChonNhieu = async (muc: { khoa: string; gl?: { g: ChiMucGoiRung; l: MoTaLopGoi } }[], co: boolean, ten: string) => {
    datChon({ ...chon, ...Object.fromEntries(muc.map((m) => [m.khoa, co])) });
    const xaBat = dsXa.filter((x) => dangBat(x.ma));
    if (!xaBat.length) return;
    const tenTepCua = (x: XaHop, m: (typeof muc)[number]) => (m.gl ? tenTepLop(m.gl.g, m.gl.l, x.ma) : `rung-xa:${x.ma}:ranh`), dangCo = new Map(p.lop.map((l) => [l.tenTep, l.id]));
    if (!co) {
      const bo = new Set(xaBat.flatMap((x) => muc.map((m) => tenTepCua(x, m)))), ids = p.lop.filter((l) => l.tenTep && bo.has(l.tenTep)).map((l) => l.id);
      if (ids.length) p.onGoLop(ids, `Bản đồ theo xã: bỏ lớp ${ten} (${xaBat.length} xã)`);
      return;
    }
    const can = xaBat.map((x) => ({ x, m: muc.filter((m) => !dangCo.has(tenTepCua(x, m)) && (!m.gl || m.gl.g.xa.some((v) => v.ma === x.ma))) })).filter((v) => v.m.length);
    if (!hoiBoNho(p.lop, `Thêm lớp ${ten} cho ${xaBat.length} xã`)) return datChon(chon);
    datDang(`Đang thêm lớp ${ten}…`);
    try {
      let tt = p.thuTuLop;
      const moi = (await Promise.all(can.map(({ x, m }) => { const a = tt; tt += m.length; return dungLop(x, m.flatMap((v) => v.gl ?? []), m.some((v) => !v.gl), a); }))).flat();
      if (moi.length) p.onChenLop(moi, `Bản đồ theo xã: thêm lớp ${ten} (${moi.length} lớp)`);
    } catch (e) {
      p.onBao("loi", `Không thêm được lớp ${ten}: ${thongDiepLoi(e)}`);
    } finally {
      datDang(null);
    }
  };
  const doiChon = (khoa: string, co: boolean, ten: string, gl?: { g: ChiMucGoiRung; l: MoTaLopGoi }) => doiChonNhieu([{ khoa, ...(gl ? { gl } : {}) }], co, ten);

  // Lớp đang bật lấy từ bản gói khác với gói trong máy (vừa thay gói, hoặc dự án làm ở máy khác)
  const lopLech = useMemo(() => (goi ?? []).flatMap((g) => lopCuaGoi(g).flatMap((l) => p.lop.filter((x) => {
    const m = /^rung-xa:([^:]+):/.exec(x.tenTep ?? "");
    return m && x.tenTep === tenTepLop(g, l, m[1]!) && lopKhacGoi(x, g.ngayTao);
  }).map((x) => ({ x, g, l, ma: /^rung-xa:([^:]+):/.exec(x.tenTep!)![1]! })))), [goi, p.lop]);
  const capNhatLop = async () => {
    if (!window.confirm(`Lấy lại ${lopLech.length} lớp theo gói đang có trong máy? Tên, màu, thứ tự lớp giữ nguyên. Đối tượng đã tự thêm, sửa, xóa trên các lớp này sẽ mất (bấm Hoàn tác để lấy lại).`)) return;
    datDang(`Đang cập nhật ${lopLech.length} lớp…`);
    try {
      const thay = new Map<string, LopDuLieu>();
      let khongCon = 0;
      for (const { x, g, l, ma } of lopLech) {
        const xa = dsXa.find((v) => v.ma === ma), moi = xa && g.xa.some((v) => v.ma === ma) ? (await dungLop(xa, [{ g, l }], false, 0))[0] : undefined;
        if (moi) thay.set(x.id, moi);
        else khongCon++;
      }
      if (thay.size) p.onThayLop(thay, `Bản đồ theo xã: cập nhật ${thay.size} lớp theo gói trong máy`);
      p.onBao(khongCon ? "loi" : "thong-tin", `Đã cập nhật ${thay.size} lớp theo gói trong máy.${khongCon ? ` ${khongCon} lớp giữ nguyên vì gói trong máy không còn dữ liệu của xã đó.` : ""}`);
    } catch (e) {
      p.onBao("loi", `Không cập nhật được lớp: ${thongDiepLoi(e)}`);
    } finally {
      datDang(null);
    }
  };

  const dsXa = useMemo(() => {
    const m = new Map<string, XaHop>();
    for (const g of goi ?? [])
      for (const x of g.xa) {
        const h = m.get(x.ma) ?? m.set(x.ma, { ma: x.ma, ten: x.ten, so: {} }).get(x.ma)!;
        h.so[g.tenChuDe ?? "Rừng (QH, HT)"] = x.soLo;
      }
    const sx = (a: XaHop) => (a.ma === "NGOAI_RANH" ? 1e9 : Number(a.ma) || 1e8);
    return [...m.values()].sort((a, b) => sx(a) - sx(b));
  }, [goi]);
  const ds = useMemo(() => {
    const q = chuanTen(loc);
    const co = (x: XaHop) => (p.xaCoDuLieu?.has(x.ma) ? 0 : 1);
    return dsXa.filter((x) => !q || chuanTen(x.ten).includes(q)).sort((a, b) => co(a) - co(b));
  }, [dsXa, loc, p.xaCoDuLieu]);
  const soBat = dsXa.filter((x) => dangBat(x.ma)).length;

  const oNap = (nhan: string) => (
    <label className="nut-tep">
      {nhan}
      <input type="file" accept=".gpmbrung" multiple onChange={(e) => (e.target.files?.length && void nap([...e.target.files]), (e.target.value = ""))} data-truong="rung-xa-goi" />
    </label>
  );
  const oMau = (m: string) => <span className="o-mau" style={m === "none" ? { background: "transparent", border: "1px solid #999" } : { background: m }} />;

  const goiRung = goi?.find((g) => chuDeCua(g) === CHU_DE_MAC_DINH);
  /** ranh hành chính: khung riêng, không thuộc gói nào (đóng sẵn trong phần mềm) */
  const oRanh = (
    <fieldset className="goi-chon" data-the="ranh-xa" title="Ranh giới 75 xã, phường tỉnh Sơn La, có sẵn trong phần mềm">
      <legend><BieuTuong ten="viTri" co={16} /> Ranh giới xã, phường</legend>
      <div className="than cac-o"><label className="chk"><input type="checkbox" checked={dangChon("ranh")} disabled={!!dang} onChange={(e) => void doiChon("ranh", e.target.checked, "Ranh giới xã")} data-truong="rung-xa-ranh" /> Đường ranh, tên xã</label></div>
    </fieldset>
  );
  const coRanhHien = dangChon("ranh") && (soBat > 0 || !!p.toanTinh);
  const dsDung = (goi ?? []).flatMap((g) => lopCuaGoi(g).filter((l) => dangChon(khoaLop(g, l))).map((l) => ({ g, l, k: khoaLop(g, l), ten: `${tenChuDeNgan(g).replace(/ \(.*/, "")} · ${tenLopNgan(g, l)}` })));
  const tienDoTT = p.toanTinh && (
    <div className="tt" data-tien-do-toan-tinh>
      {p.tienDo?.loi ? <span className="loi">{p.tienDo.loi}</span>
        : p.tienDo && p.tienDo.xong < p.tienDo.tong ? <><span className="quay" aria-hidden /> Đang vẽ {Math.floor((p.tienDo.xong / p.tienDo.tong) * 100)}% (chỉ lâu ở lần đầu)…</>
        : p.la3d ? "Chỉ hiện ở bản đồ 2D."
        : "Bấm vào bản đồ để xem thông tin, diện tích từng lô. Trang in bản đồ in được các lớp này. Muốn sửa, xuất tệp: tích riêng xã đó."}
    </div>
  );
  const coMoi = p.goiCoMoi.filter((cd) => goi?.some((g) => chuDeCua(g) === cd));
  const soDuAnDoi = new Set(tacDong.flatMap((t) => t.duAn.map((d) => d.id))).size;
  const nhacGoi = (
    <>
      {tacDong.length > 0 && <div className="nhac-goi" role="status" data-tac-dong-so={soDuAnDoi}>{soDuAnDoi ? `${soDuAnDoi} dự án trong danh mục đổi số liệu do vừa thay bản đồ.` : "Vừa thay bản đồ nhưng chưa so được số liệu dự án trong danh mục."} <button className="nho" onClick={p.onTacDong} data-nut="xem-tac-dong">Xem</button></div>}
      {coMoi.length > 0 && <div className="nhac-goi" role="status" data-goi-moi={coMoi.length}>Có bản mới của {coMoi.length} gói bản đồ. <button className="nho" onClick={p.onGoiMang}>Xem và cập nhật</button></div>}
      {lopLech.length > 0 && <div className="nhac-goi" role="status" data-lop-lech={lopLech.length}>{lopLech.length} lớp đang bật không khớp gói trong máy (lấy từ bản khác). <button className="nho" onClick={() => void capNhatLop()} disabled={!!dang} data-nut="cap-nhat-lop-goi">Cập nhật các lớp này</button></div>}
    </>
  );
  const nhacChon = !goi?.length ? "" : dsDung.length && !soBat && !p.toanTinh ? "Đã chọn bản đồ. Tích xã ở bước 2 để hiện lên." : !dsDung.length && (soBat || p.toanTinh) ? "Mới hiện ranh giới. Tích bản đồ cần xem ở bước 1." : `${dsDung.length} bản đồ, ${p.toanTinh ? "toàn bộ 75 xã, phường" : `${soBat} xã đang bật`}`;

  const oLop = (g: ChiMucGoiRung, gon = false) => lopCuaGoi(g).map((l) => (
    <label key={khoaLop(g, l)} className="chk" title={l.ten}><input type="checkbox" checked={dangChon(khoaLop(g, l))} disabled={!!dang} onChange={(e) => void doiChon(khoaLop(g, l), e.target.checked, tenLopNgan(g, l), { g, l })} data-truong={`rung-xa-${g === goiRung ? l.ma : khoaLop(g, l)}`} /> {gon ? tenCot(tenLopNgan(g, l)) : tenLopNgan(g, l)}</label>
  ));
  const nutXoa = (g: ChiMucGoiRung) => <button className="nut-xoa-goi" onClick={() => datXoa({ cd: chuDeCua(g) })} disabled={!!dang} title="Xóa gói này khỏi máy" aria-label={`Xóa gói ${tenChuDeNgan(g)}`} data-nut="xoa-goi"><BieuTuong ten="xoa" co={16} /></button>;
  // Chỉ bày bản đồ có dữ liệu ở các xã đang bật; bản đồ đã chọn luôn để lại để còn bỏ tích được
  const xaBat = p.toanTinh ? [] : dsXa.filter((x) => dangBat(x.ma));
  const coChon = (g: ChiMucGoiRung) => lopCuaGoi(g).some((l) => dangChon(khoaLop(g, l)));
  const coDuLieuOXa = (g: ChiMucGoiRung) => !xaBat.length || g.xa.some((v) => v.soLo > 0 && xaBat.some((x) => x.ma === v.ma));
  const tenCua = (g: ChiMucGoiRung) => ({ cd: chuDeCua(g), ten: tenChuDeNgan(g), g }), chia = chiaNhom((goi ?? []).map(tenCua), nhom);
  // Gói trong nhóm bỏ tích được ở dòng Cả nhóm, nên đã chọn mà không có dữ liệu ở xã đang bật thì vẫn ẩn cho gọn
  const goiAn = [...chia.le.filter((x) => !coDuLieuOXa(x.g) && !coChon(x.g)), ...chia.nhom.flatMap((x) => x.goi.filter((y) => !coDuLieuOXa(y.g)))].map((x) => x.g);
  const hien = (g: ChiMucGoiRung) => hienHet || !goiAn.includes(g);
  const goiLe = chia.le.map((x) => x.g).filter(hien).sort((a, b) => Number(b === goiRung) - Number(a === goiRung));
  /** mọi gói, theo thứ tự đang bày: gói lẻ trước, rồi từng nhóm */
  const xepTheoNhom = () => { const c = chiaNhom((goi ?? []).map(tenCua), nhom); return [...c.le.map((x) => x.g).sort((a, b) => Number(b === goiRung) - Number(a === goiRung)), ...c.nhom.flatMap((x) => x.goi.map((y) => y.g))]; };
  const lopCuaNhom = (het: (typeof chia.nhom)[number]["goi"]) => het.flatMap(({ g }) => lopCuaGoi(g).map((l) => ({ g, l, khoa: khoaLop(g, l), ten: tenLopNgan(g, l) })));
  /** bảng trái: nhiều bản đồ cùng nhóm đang chọn thì một dòng */
  const dungNhom = chia.nhom.flatMap(({ n, goi: het }) => { const ds = lopCuaNhom(het).filter((x) => dangChon(x.khoa)); return [...new Set(ds.map((x) => x.ten))].map((t) => ({ n, t, ds: ds.filter((x) => x.ten === t) })).filter((x) => x.ds.length > 1); });
  const khungNhom = ({ n, goi: het }: (typeof chia.nhom)[number]) => {
    const cac = het.filter((x) => hien(x.g)), soChon = het.filter((x) => coChon(x.g)).length;
    if (!cac.length && !soChon) return null;
    // Đang lọc theo xã thì thường chỉ còn vài dòng: mở sẵn, nhớ riêng với lúc bày đủ
    const loc = cac.length < het.length, khoaMo = loc ? `${n.id}-loc` : n.id, mo = moNhom(khoaMo, loc && cac.length <= 5), lop = lopCuaNhom(het);
    // gói chỉ có cột chuẩn thì một dòng; gói nhiều lớp thì các lớp xuống dòng dưới
    const rong = lopCuaNhom(cac).some((x) => !COT_NHOM.includes(x.ten));
    const cot = COT_NHOM.map((t) => ({ t, ds: lop.filter((x) => x.ten === t) })).filter((c) => c.ds.length > 1);
    return (
      <fieldset key={n.id} className={`goi-chon phan-khu${rong ? " rong" : ""}`} data-the={n.id} data-nhom-goi={n.ten}>
        <button className="dau-nhom" onClick={() => datMoNhom(khoaMo, !mo)} aria-expanded={mo} data-nut={`mo-${n.id}`}>
          <BieuTuong ten="banDo" co={16} /><b>{n.ten}</b><span className="tt">{loc ? `${cac.length}/${het.length}` : het.length} bản đồ{soChon ? `, đang chọn ${soChon}` : ""}</span><BieuTuong ten={mo ? "len" : "xuong"} co={16} />
        </button>
        {mo && cot.length > 0 && <div className="ca-nhom"><span className="ten">Cả nhóm</span><span className="cac-lop">{COT_NHOM.map((t) => {
            const c = cot.find((x) => x.t === t), so = c?.ds.filter((x) => dangChon(x.khoa)).length ?? 0;
            return c ? <label key={t} className="chk" title={`${t}: cả ${c.ds.length} bản đồ${loc ? ", kể cả bản đồ đang ẩn; bật xã khác là có ngay" : ""}`}><input type="checkbox" checked={so === c.ds.length} ref={(e) => { if (e) e.indeterminate = so > 0 && so < c.ds.length; }} disabled={!!dang} onChange={(e) => void doiChonNhieu(c.ds.map((x) => ({ khoa: x.khoa, gl: { g: x.g, l: x.l } })), e.target.checked, `${n.ten}, ${c.ds.length} bản đồ`)} data-truong={`ca-nhom-${n.id}-${COT_NHOM.indexOf(t)}`} /> {tenCot(t)}</label> : <span key={t} />;
          })}</span><span className="cho-xoa" /></div>}
        <ul hidden={!mo}>
          {cac.map(({ g, cd, ten }) => (
            <li key={cd} data-the={`goi-${cd}`} title={`${ten}\n${g.nguon.tep} · ${g.moTaHe}`}>
              <span className="ten">{tenTrongNhom(ten, n)}</span><span className="cac-lop">{oLop(g, true)}</span>{nutXoa(g)}
            </li>
          ))}
        </ul>
      </fieldset>
    );
  };

  const hop = (
    <Hop tieuDe="Bản đồ theo xã" rong={940} onDong={() => p.onMoHop(false)}
      chan={<><span className="tt nhac-chon" role="status">{dang ? <><span className="quay" aria-hidden /> {dang}</> : nhacChon}</span><button className="chinh" onClick={() => p.onMoHop(false)} data-nut="xong-chon-xa">Xong</button></>}>
      <div className="rung-xa bang-xa" data-khung="rung-xa">
        {goi === undefined && <div className="chu-phu">Đang đọc dữ liệu trong máy…</div>}
        {goi?.length === 0 && (
          <div className="trong">
            <p>Chưa có gói dữ liệu nào trong máy.</p>
            <div className="hang-nut">{oNap("Nạp gói dữ liệu (.gpmbrung)…")}<button className="nho" onClick={p.onGoiMang} data-nut="goi-mang">Tải từ trang phát hành…</button><button className="nho" onClick={p.onThuMuc} data-nut="thu-muc-goi">Tự nạp từ thư mục…</button></div>
            <p className="tt">Chọn được nhiều gói một lần (rừng, hiện trạng rừng 2025, quy hoạch tỉnh, mỏ khoáng sản…). Nạp một lần; lần sau mở phần mềm đã có sẵn.</p>
          </div>
        )}
        {!!goi?.length && (
          <>
            {nhacGoi}
            <div className="hai-buoc">
              <section>
                <h3 className="co-nut">1. Chọn bản đồ cần xem {goi.length > 1 && <button className="nho" onClick={() => datXepNhom(true)} disabled={!!dang} title="Tạo nhóm, đưa gói vào nhóm, đổi tên, xóa nhóm" data-nut="xep-nhom">Sắp xếp nhóm…</button>}</h3>
                {goiAn.length > 0 && <p className="tt loc-goi" role="status" data-goi-an={hienHet ? 0 : goiAn.length}>{hienHet ? `${goiAn.length} bản đồ không có dữ liệu ở` : `Đang ẩn ${goiAn.length} bản đồ không có dữ liệu ở`} {xaBat.length > 2 ? `${xaBat.length} xã đang bật` : xaBat.map((x) => x.ten).join(", ")}. <button className="nho" onClick={() => datHienHet(!hienHet)} data-nut="hien-het-goi">{hienHet ? "Ẩn bớt" : "Hiện hết"}</button></p>}
                {oRanh}
                {goiLe.map((g) => (
                  <fieldset key={chuDeCua(g)} className="goi-chon" data-the={`goi-${chuDeCua(g)}`} title={`${g.nguon.tep} · ${g.moTaHe}`}>
                    <legend><BieuTuong ten={BIEU_TUONG_GOI[chuDeCua(g)] ?? "banDo"} co={16} /> {tenChuDeNgan(g)}</legend>
                    <div className="than cac-o">{oLop(g)}</div>
                    {nutXoa(g)}
                  </fieldset>
                ))}
                {chia.nhom.map(khungNhom)}
                <div className="hang-nap">{oNap("+ Nạp thêm gói bản đồ…")}<button onClick={p.onGoiMang} title="Kiểm tra gói bản đồ mới trên trang tải" aria-label="Kiểm tra gói bản đồ mới" data-nut="goi-mang"><BieuTuong ten="taiVe" co={17} /></button><button onClick={p.onThuMuc} title="Tự nạp từ thư mục: đặt thư mục (vd. Google Drive trên máy) để phần mềm tự nạp gói mới" aria-label="Tự nạp từ thư mục" data-nut="thu-muc-goi"><BieuTuong ten="moTep" co={17} /></button><button onClick={() => datXoa({})} disabled={!!dang} title="Xóa gói bản đồ đã nạp khỏi máy" aria-label="Xóa gói bản đồ" data-nut="xoa-nhieu-goi"><BieuTuong ten="xoa" co={17} /></button></div>
              </section>
              <section>
                <h3>2. Chọn xã, phường <small className="tt">{soBat}/{dsXa.length} đang bật</small></h3>
                <input value={loc} onChange={(e) => datLoc(e.target.value)} placeholder="Tìm xã, phường…" aria-label="Tìm xã" data-truong="rung-xa-tim" />
                <label className="chk toan-tinh" title="Hiện cùng lúc bản đồ của mọi xã, theo các bản đồ đã chọn ở bước 1">
                  <input type="checkbox" checked={!!p.toanTinh} onChange={(e) => p.onToanTinh(e.target.checked ? chonToanTinh(dangDung) : null)} data-truong="toan-tinh" /> <b>Hiện toàn bộ 75 xã, phường</b>
                </label>
                {tienDoTT}
                <ul className="ds-xa">
                  {ds.map((x) => {
                    const cho = dangMo.has(x.ma), b = dangBat(x.ma);
                    const tong = Object.values(x.so).reduce((a, v) => a + v, 0);
                    return (
                      <li key={x.ma} className={b ? "dang-bat" : undefined}>
                        <label className="chk" title={Object.entries(x.so).map(([k, v]) => `${k}: ${v.toLocaleString("vi-VN")}`).join("\n")}>
                          <input type="checkbox" checked={b || cho} disabled={!!dang && !dangChayMo.current} onChange={() => (b ? tat(x) : cho ? thoiMo(x) : void bat(x))} data-xa={x.ma} />
                          <span className="ten">{x.ten}</span>
                          {p.xaCoDuLieu?.has(x.ma) && <span className="nhan-o-day" title={`Dữ liệu của bạn nằm ở xã này: ${p.xaCoDuLieu.get(x.ma)!.join(", ")}`}>{b ? <BieuTuong ten="viTri" co={14} /> : "có dữ liệu"}</span>}
                          {b ? <span className="nhan-bat">Đang bật</span> : cho && <span className="nhan-bat cho">Đang mở…</span>}
                          <span className="vien-so">{tong.toLocaleString("vi-VN")}</span>
                        </label>
                      </li>
                    );
                  })}
                  {!ds.length && <li className="tt">Không có xã nào có tên chứa "{loc.trim()}".</li>}
                </ul>
                <button className="xem-them" onClick={() => p.onThongKe(chonToanTinh(dangDung).lop)} disabled={!!dang || !dsDung.length} title={dsDung.length ? undefined : "Chọn bản đồ ở bước 1 trước"} data-nut="thong-ke-xa">Diện tích theo xã, xuất Excel…</button>
              </section>
            </div>
            <details className="chu-giai">
              <summary>Chú giải màu, nguồn dữ liệu</summary>
              {goi.map((g) => (
                <div key={chuDeCua(g)} className="goi" data-goi={chuDeCua(g)}>
                  <b>{g.tenChuDe ?? "Dữ liệu rừng (QH 3 loại rừng, hiện trạng)"}</b>
                  <p className="tt">Nguồn: {g.nguon.tep} ({g.nguon.soBanGhi.toLocaleString("vi-VN")} bản ghi) · {g.moTaHe} · tạo {g.ngayTao.slice(0, 10)}</p>
                  {lopCuaGoi(g).map((l) => (
                    <div key={l.ma}>
                      <i>{l.ten}</i>
                      {Object.entries(l.bang).slice(0, 40).map(([k, v]) => <div key={k}>{oMau(v.mau)} {v.nhan}</div>)}
                      {Object.keys(l.bang).length > 40 && <div className="tt">… và {Object.keys(l.bang).length - 40} màu khác</div>}
                    </div>
                  ))}
                  {g.ghiChu.map((t) => <p key={t} className="tt">{t}</p>)}
                </div>
              ))}
            </details>
          </>
        )}
      </div>
    </Hop>
  );

  return (
    <div className="rung-xa" data-khung="rung-xa-gon">
      <TheGap ma="xa" bieuTuong="viTri" ten="Bản đồ theo xã" phu={dsXa.length ? `${soBat}/${dsXa.length} đang bật` : undefined}>
        <button className="chon-xa" onClick={() => p.onMoHop(true)} data-nut="mo-chon-xa"><BieuTuong ten="lop" co={16} /> {goi?.length === 0 ? "Nạp gói bản đồ của tỉnh…" : "Chọn bản đồ, xã cần xem…"}</button>
        {dang && <div className="chu-phu" role="status"><span className="quay" aria-hidden /> {dang}</div>}
        {!!goi?.length && nhacGoi}
        {(dsDung.length > 0 || coRanhHien) && (
          <ul className="ds-dung" aria-label="Bản đồ đã chọn">
            {coRanhHien && (
              <li data-dang-dung="ranh" title="Ranh giới 75 xã, phường, có sẵn trong phần mềm">
                <BieuTuong ten="viTri" co={15} /><span>Ranh giới xã, phường</span>
                <button onClick={() => void doiChon("ranh", false, "Ranh giới xã")} disabled={!!dang} title="Bỏ bản đồ này" aria-label="Bỏ Ranh giới xã, phường"><BieuTuong ten="tat" co={13} /></button>
              </li>
            )}
            {dungNhom.map(({ n, t, ds }) => (
              <li key={`${n.id}-${t}`} data-dang-dung-nhom={n.id} title={ds.map((x) => tenChuDeNgan(x.g)).join("\n")}>
                <BieuTuong ten="banDo" co={15} /><span>{n.ten} · {tenCot(t)} ({ds.length})</span>
                <button onClick={() => void doiChonNhieu(ds.map((x) => ({ khoa: x.khoa, gl: { g: x.g, l: x.l } })), false, `${n.ten}, ${ds.length} bản đồ`)} disabled={!!dang} title="Bỏ các bản đồ này" aria-label={`Bỏ ${n.ten}, ${tenCot(t)}`}><BieuTuong ten="tat" co={13} /></button>
              </li>
            ))}
            {dsDung.filter((x) => !dungNhom.some((y) => y.ds.some((z) => z.khoa === x.k))).map(({ g, l, k, ten }) => (
              <li key={k} data-dang-dung={k} title={l.ten}>
                <BieuTuong ten={BIEU_TUONG_GOI[chuDeCua(g)] ?? "banDo"} co={15} /><span>{ten}</span>
                <button onClick={() => void doiChon(k, false, tenLopNgan(g, l), { g, l })} disabled={!!dang} title="Bỏ bản đồ này" aria-label={`Bỏ ${ten}`}><BieuTuong ten="tat" co={13} /></button>
              </li>
            ))}
          </ul>
        )}
        {dsDung.length > 0 && !soBat && !p.toanTinh && <div className="tt">Chưa bật xã nào.</div>}
        {p.toanTinh && <div className="toan-tinh-gon"><b>Đang hiện toàn bộ 75 xã, phường</b> <button className="nho" onClick={() => p.onToanTinh(null)} data-nut="tat-toan-tinh">Tắt</button>{!p.moHop && tienDoTT}</div>}
      </TheGap>
      {p.moHop && createPortal(xoa && goi ? <HopXoaGoi goi={xepTheoNhom()} tenGoi={tenChuDeNgan} chonSan={xoa.cd} soLop={(g) => lopCuaGoiTrenBanVe(g).length} onXoa={xoaGoi} onDong={() => datXoa(null)} /> : xepNhom && goi ? <HopNhomGoi goi={xepTheoNhom().map(tenCua)} nhom={nhom} onLuu={(d) => (localStorage.setItem(KHOA_NHOM_GOI, JSON.stringify(d)), datNhom(d), datXepNhom(false))} onDong={() => datXepNhom(false)} /> : hop, document.body)}
    </div>
  );
}
