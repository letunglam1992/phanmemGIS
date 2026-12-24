/**
 * Bảng "Bản đồ theo xã": nạp các gói dữ liệu (.gpmbrung) một lần → lưu trong máy; sau đó tích xã nào thì hiện các lớp
 * của mọi gói đã nạp (QH 3 loại rừng, Hiện trạng rừng, Hiện trạng rừng 2025, Quy hoạch tỉnh…) và ranh giới xã đó
 * (ranh 75 xã/phường đóng sẵn trong phần mềm). Mã xã thống nhất giữa các gói = số thứ tự trong ranh 75 xã.
 * Lớp của xã được nhận ra qua `tenTep = rung-xa:<mã>:…` (gói cũ: `rung-xa:<mã>:qh|ht`, gói mới: `rung-xa:<mã>:<chủ đề>:<lớp>`,
 * ranh: `rung-xa:<mã>:ranh`) nên vẫn đúng sau khi lưu/mở lại dự án.
 */
import { useEffect, useMemo, useState } from "react";
import { taoLop, type DoiTuong, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { WGS84 } from "../loi/he-toa-do";
import { chuDeCua, CHU_DE_MAC_DINH, lopCuaGoi, type ChiMucGoiRung, type MoTaLopGoi } from "../loi/rung/goi-du-lieu";
import { docCacGoiRung, napGoiRung, SU_KIEN_GOI, xoaGoiRung } from "./kho-rung";
import { taiRanh } from "./ranh-xa";
import { hoiBoNho } from "./bo-nho";
import { goiGhi } from "../nen/may-nen";
import type { ChonToanTinh, TienDoToanTinh } from "./toan-tinh-ban-do";
import { TheGap } from "./TheGap";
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
  onBao(kieu: "loi" | "thong-tin", noiDung: string): void;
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
interface XaHop {
  ma: string;
  ten: string;
  /** số lô/đối tượng theo chủ đề */
  so: Record<string, number>;
}
const tenGon = (ten: string) => ten.replace(/^(Xã|Phường)\s+/i, "");
const KHOA_CHON = "bvtd-rung-xa-lop";
const chuanTen = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const boLap = (r: ToaDo[]) => (r.length > 1 && r[0]![0] === r[r.length - 1]![0] && r[0]![1] === r[r.length - 1]![1] ? r.slice(0, -1) : r);

const BIEU_TUONG_GOI: Record<string, string> = { [CHU_DE_MAC_DINH]: "rungDac", "htr-2025": "cayDac", "qh-tinh": "banDo", "mo-khoang-san": "moDa" };
/** Số xã hiện ngay; phần còn lại nằm sau "Xem thêm" (xã đang bật, xã có dữ liệu luôn hiện). */
const SO_XA_GON = 6;

export function BangRungXa(p: Props) {
  const [goi, datGoi] = useState<ChiMucGoiRung[] | undefined>(undefined);
  const [dang, datDang] = useState<string | null>(null);
  const [loc, datLoc] = useState("");
  const [xemHet, datXemHet] = useState(false);
  const [chon, datChon] = useState<Record<string, boolean>>(() => {
    try {
      const c = JSON.parse(localStorage.getItem(KHOA_CHON) ?? "{}") as Record<string, boolean>;
      // bản trước lưu {qh, ht, ranh}
      for (const k of ["qh", "ht"]) if (k in c && !(`${CHU_DE_MAC_DINH}:${k}` in c)) c[`${CHU_DE_MAC_DINH}:${k}`] = c[k]!;
      return c;
    } catch {
      return {};
    }
  });
  const dangChon = (k: string, macDinh = true) => chon[k] ?? macDinh;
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
  const dangBat = (ma: string) => lopCuaXa(ma).length > 0;

  const nap = async (fs: File[]) => {
    for (const f of fs) {
      datDang(`Đang nạp ${f.name} (${(f.size / 1e6).toFixed(0)} MB) vào máy…`);
      try {
        const c = await napGoiRung(new Uint8Array(await f.arrayBuffer()));
        p.onBao("thong-tin", `Đã nạp "${c.tenChuDe ?? "Dữ liệu rừng"}": ${c.xa.length} đơn vị, ${c.xa.reduce((s, x) => s + x.soLo, 0).toLocaleString("vi-VN")} đối tượng — lần sau mở phần mềm đã có sẵn.`);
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
      for (const [cd, ls] of theoGoi) (await goiGhi("giaiXa", [cd, x.ma, ls.map((l) => ({ l, tienTo: `rx${x.ma}${cd}${l.ma}` }))])).forEach((d, i) => dtCua.set(ls[i]!, d));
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
    (goi ?? []).flatMap((g) => lopCuaGoi(g).filter((l) => (c[khoaLop(g, l)] ?? !l.macDinhTat) && g.xa.some((v) => v.ma === x.ma)).map((l) => ({ g, l })));

  const bat = async (x: XaHop) => {
    if (!goi?.length) return;
    const lopChon = lopDangChon(x, chon);
    if (!lopChon.length && !dangChon("ranh")) return p.onBao("loi", "Chọn ít nhất một lớp để hiện.");
    if (!hoiBoNho(p.lop, `Bật thêm ${x.ten}`)) return;
    datDang(`Đang mở ${x.ten}…`);
    try {
      const moi = await dungLop(x, lopChon, dangChon("ranh"), p.thuTuLop);
      p.onThemLop(moi, `Bản đồ theo xã: bật ${x.ten} (${moi.length} lớp)`, moi.find((l) => l.tenTep?.endsWith(":ranh"))?.id);
    } catch (e) {
      p.onBao("loi", `Không mở được dữ liệu ${x.ten}: ${thongDiepLoi(e)}`);
    } finally {
      datDang(null);
    }
  };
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
        const lopChon = lopDangChon(x, chon);
        const moi = await dungLop(x, lopChon, dangChon("ranh") || !lopChon.length, p.thuTuLop);
        p.onChenDuoi(moi, `Bản đồ theo xã: bật ${y.ten} (${moi.length} lớp)`, y.duoiLop);
        p.onBao("thong-tin", lopChon.length ? `Đã bật ${moi.length} lớp bản đồ của ${y.ten}, đặt dưới lớp của bạn.` : `Mới bật được ranh ${y.ten}: ${goi.length ? "các gói trong máy không có xã này hoặc chưa tích lớp nào" : "máy chưa nạp gói bản đồ nào"}.`);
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
    lop: (goi ?? []).flatMap((g) => lopCuaGoi(g).filter((l) => c[khoaLop(g, l)] ?? !l.macDinhTat).map((l) => ({ g, l }))),
    ranh: c.ranh ?? true,
  });
  useEffect(() => {
    if (p.toanTinh && goi) p.onToanTinh(chonToanTinh(chon));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goi, chon]);

  const tat = (x: XaHop) => {
    const ids = lopCuaXa(x.ma).map((l) => l.id);
    if (ids.length) p.onGoLop(ids, `Bản đồ theo xã: tắt ${x.ten}`);
  };

  /** Tích/bỏ tích một loại lớp: các xã đang bật tự thêm/gỡ lớp đó ngay. */
  const doiChon = async (khoa: string, co: boolean, ten: string, gl?: { g: ChiMucGoiRung; l: MoTaLopGoi }) => {
    datChon({ ...chon, [khoa]: co });
    const xaBat = dsXa.filter((x) => dangBat(x.ma));
    if (!xaBat.length) return;
    const tenTepCua = (x: XaHop) => (gl ? tenTepLop(gl.g, gl.l, x.ma) : `rung-xa:${x.ma}:ranh`);
    if (!co) {
      const ids = p.lop.filter((l) => xaBat.some((x) => l.tenTep === tenTepCua(x))).map((l) => l.id);
      if (ids.length) p.onGoLop(ids, `Bản đồ theo xã: bỏ lớp ${ten} (${xaBat.length} xã)`);
      return;
    }
    if (!hoiBoNho(p.lop, `Thêm lớp ${ten} cho ${xaBat.length} xã`)) return datChon(chon);
    datDang(`Đang thêm lớp ${ten}…`);
    try {
      const moi: LopDuLieu[] = [];
      for (const x of xaBat) {
        if (p.lop.some((l) => l.tenTep === tenTepCua(x))) continue;
        if (gl && !gl.g.xa.some((v) => v.ma === x.ma)) continue;
        moi.push(...(await dungLop(x, gl ? [gl] : [], !gl, p.thuTuLop + moi.length)));
      }
      if (moi.length) p.onChenLop(moi, `Bản đồ theo xã: thêm lớp ${ten} (${moi.length} lớp)`);
    } catch (e) {
      p.onBao("loi", `Không thêm được lớp ${ten}: ${thongDiepLoi(e)}`);
    } finally {
      datDang(null);
    }
  };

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
  const dsHien = xemHet || loc.trim() ? ds : ds.filter((x, i) => i < SO_XA_GON || dangBat(x.ma) || p.xaCoDuLieu?.has(x.ma));
  const soBat = dsXa.filter((x) => dangBat(x.ma)).length;

  const oNap = (nhan: string) => (
    <label className="nut-tep">
      {nhan}
      <input type="file" accept=".gpmbrung" multiple onChange={(e) => (e.target.files?.length && void nap([...e.target.files]), (e.target.value = ""))} data-truong="rung-xa-goi" />
    </label>
  );
  const oMau = (m: string) => <span className="o-mau" style={m === "none" ? { background: "transparent", border: "1px solid #999" } : { background: m }} />;

  const goiRung = goi?.find((g) => chuDeCua(g) === CHU_DE_MAC_DINH);
  const oRanh = <label className="chk"><input type="checkbox" checked={dangChon("ranh")} disabled={!!dang} onChange={(e) => void doiChon("ranh", e.target.checked, "Ranh giới xã")} data-truong="rung-xa-ranh" /> Ranh giới xã</label>;

  return (
    <div className="rung-xa" data-khung="rung-xa">
      <TheGap ma="xa" bieuTuong="viTri" ten="Bản đồ theo xã" phu={dsXa.length ? `${soBat}/${dsXa.length} đang bật` : undefined}>
        {dang && <div className="chu-phu"><span className="quay" aria-hidden /> {dang}</div>}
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
            <div className="hang-nap">{oNap("+ Nạp thêm gói bản đồ…")}<button onClick={p.onGoiMang} title="Kiểm tra gói bản đồ mới trên trang tải" aria-label="Kiểm tra gói bản đồ mới" data-nut="goi-mang"><BieuTuong ten="taiVe" co={17} /></button><button onClick={p.onThuMuc} title="Tự nạp từ thư mục: đặt thư mục (vd. Google Drive trên máy) để phần mềm tự nạp gói mới" aria-label="Tự nạp từ thư mục" data-nut="thu-muc-goi"><BieuTuong ten="moTep" co={17} /></button></div>
            {p.goiCoMoi.length > 0 && <div className="nhac-goi" role="status" data-goi-moi={p.goiCoMoi.length}>Có bản mới của {p.goiCoMoi.length} gói bản đồ. <button className="nho" onClick={p.onGoiMang}>Xem và cập nhật</button></div>}
            {lopLech.length > 0 && <div className="nhac-goi" role="status" data-lop-lech={lopLech.length}>{lopLech.length} lớp đang bật không khớp gói trong máy (lấy từ bản khác). <button className="nho" onClick={() => void capNhatLop()} disabled={!!dang} data-nut="cap-nhat-lop-goi">Cập nhật các lớp này</button></div>}
            {!goiRung && oRanh}
          <details className="chu-giai">
            <summary>Chú giải màu, nguồn dữ liệu, xóa gói</summary>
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
                <button className="nho" onClick={() => window.confirm(`Xóa gói "${g.tenChuDe ?? "Dữ liệu rừng"}" khỏi máy? (Lớp đã bật trong dự án không bị xóa; muốn dùng lại phải nạp lại gói.)`) && void xoaGoiRung(chuDeCua(g)).then(docLai)} data-nut="xoa-goi">Xóa gói này khỏi máy</button>
              </div>
            ))}
          </details>
          </>
        )}
      </TheGap>
      {goi?.map((g) => {
        const cacLop = lopCuaGoi(g), rung = g === goiRung;
        const soTich = cacLop.filter((l) => dangChon(khoaLop(g, l), !l.macDinhTat)).length + (rung && dangChon("ranh") ? 1 : 0);
        return (
          <TheGap key={chuDeCua(g)} ma={`goi-${chuDeCua(g)}`} bieuTuong={BIEU_TUONG_GOI[chuDeCua(g)] ?? "banDo"} ten={tenChuDeNgan(g)} nhan={`${soTich}/${cacLop.length + (rung ? 1 : 0)} lớp`} tieuDe={`${tenChuDeNgan(g)} · ${g.nguon.tep} · ${g.moTaHe}`}>
            <div className="cac-o">
              {cacLop.map((l) => (
                <label key={khoaLop(g, l)} className="chk" title={l.ten}><input type="checkbox" checked={dangChon(khoaLop(g, l), !l.macDinhTat)} disabled={!!dang} onChange={(e) => void doiChon(khoaLop(g, l), e.target.checked, tenLopNgan(g, l), { g, l })} data-truong={`rung-xa-${rung ? l.ma : khoaLop(g, l)}`} /> {tenLopNgan(g, l)}</label>
              ))}
              {rung && oRanh}
            </div>
          </TheGap>
        );
      })}
      {!!goi?.length && (
        <TheGap ma="ds-xa" bieuTuong="luoiO" ten="Danh sách xã, phường" nhan={`${dsXa.length}`}>
          <input value={loc} onChange={(e) => datLoc(e.target.value)} placeholder="Tìm xã, phường…" aria-label="Tìm xã" data-truong="rung-xa-tim" />
          <label className="chk toan-tinh" title="Hiện cùng lúc bản đồ của mọi xã, theo các lớp đang tích ở trên">
            <input type="checkbox" checked={!!p.toanTinh} onChange={(e) => p.onToanTinh(e.target.checked ? chonToanTinh(chon) : null)} data-truong="toan-tinh" /> <b>Hiện toàn bộ 75 xã, phường</b>
          </label>
          {p.toanTinh && (
            <div className="tt" data-tien-do-toan-tinh>
              {p.tienDo?.loi ? <span className="loi">{p.tienDo.loi}</span>
                : p.tienDo && p.tienDo.xong < p.tienDo.tong ? <><span className="quay" aria-hidden /> Đang vẽ {Math.floor((p.tienDo.xong / p.tienDo.tong) * 100)}% (chỉ lâu ở lần đầu)…</>
                : p.la3d ? "Chỉ hiện ở bản đồ 2D."
                : "Bấm vào bản đồ để xem thông tin, diện tích từng lô. Trang in bản đồ in được các lớp này. Muốn sửa, xuất tệp: tích riêng xã đó."}
            </div>
          )}
          <button className="xem-them" onClick={() => p.onThongKe(chonToanTinh(chon).lop)} disabled={!!dang} data-nut="thong-ke-xa">Diện tích theo xã, xuất Excel…</button>
          <ul className="ds-xa">
            {dsHien.map((x) => {
              const b = dangBat(x.ma);
              const tong = Object.values(x.so).reduce((a, v) => a + v, 0);
              return (
                <li key={x.ma} className={b ? "dang-bat" : undefined}>
                  <label className="chk" title={Object.entries(x.so).map(([k, v]) => `${k}: ${v.toLocaleString("vi-VN")}`).join("\n")}>
                    <input type="checkbox" checked={b} disabled={!!dang} onChange={() => (b ? tat(x) : void bat(x))} data-xa={x.ma} />
                    <span className="ten">{x.ten}</span>
                    {p.xaCoDuLieu?.has(x.ma) && <span className="nhan-o-day" title={`Dữ liệu của bạn nằm ở xã này: ${p.xaCoDuLieu.get(x.ma)!.join(", ")}`}>{b ? <BieuTuong ten="viTri" co={14} /> : "có dữ liệu"}</span>}
                    {b && <span className="nhan-bat">Đang bật</span>}
                    <span className="vien-so">{tong.toLocaleString("vi-VN")}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          {!xemHet && !loc.trim() && ds.length > dsHien.length && <button className="xem-them" onClick={() => datXemHet(true)} data-nut="xem-them-xa"><BieuTuong ten="xuong" co={15} /> Xem thêm (còn {ds.length - dsHien.length} xã, phường)</button>}
          {xemHet && !loc.trim() && <button className="xem-them" onClick={() => datXemHet(false)} data-nut="xem-them-xa"><BieuTuong ten="len" co={15} /> Thu gọn</button>}
        </TheGap>
      )}
    </div>
  );
}
