/**
 * Module "Bản đồ rừng MapInfo": mở thư mục dữ liệu MapInfo (TAB/DAT/MAP/ID/IND, WOR), phân tích cấu trúc,
 * xác nhận mã, tách lớp 03 loại rừng và hiện trạng, thống kê, xuất GeoPackage, đưa lên bản đồ chính, kiểm tra hình học
 * và chồng lấn. Bảng thuộc tính đọc ở luồng nền; hình học đọc qua GDAL (luồng riêng) thẳng từ tệp gốc — không sửa tệp.
 */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { useEffect, useMemo, useRef, useState } from "react";
import { Hop } from "./Hop";
import { ChonHe } from "./ChonHe";
import { goiNen } from "../nen/may-nen";
import { taiXuong, taiXuongDan } from "../tai-xuong";
import { layGdalMemfs, type GdalMemfs } from "../loi/nhap/gdal-mapinfo";
import { GoiXa, TachXa, type GoiDaMo } from "./HopRungXa";
import { docCoordSys, goiYMaHoa, type MaHoaMapInfo } from "../loi/nhap/mapinfo";
import { chuoiProj, hamDoi, laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { taoLop, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { docDauTab } from "../loi/rung/dat";
import { NHOM_A, NHOM_B, TEN_VAI_TRO, TEN_VAN_DE, docTapMa, kiemTraCanDoi, moTaTap, type CauHinhRung, type KetQuaRung, type LoaiVanDe, type VaiTro } from "../loi/rung/phan-tich";
import { csvHinhHoc, lopHienThi, NHAN_LOP_XUAT, TEN_LOP_XUAT, xuatGpkgRung, type LopXuatRung } from "../loi/rung/gdal-rung";
import type { KetQuaPhanTichRung, DongTim } from "../loi/rung/nen-rung";
import type { BanDoPdf } from "../loi/rung/bao-cao-rung-pdf";
import type { DoiChieuHinhHoc, ThongTinBaoCaoRung } from "../loi/rung/bao-cao-rung";

type Buoc = "mo" | "phan-tich" | "thuoc-tinh" | "tach-3lr" | "tach-ht" | "gpkg" | "ban-do" | "kiem-tra" | "tach-xa" | "goi-xa";
const BUOC: { ma: Buoc; ten: string }[] = [
  { ma: "mo", ten: "1. Mở thư mục dữ liệu" },
  { ma: "phan-tich", ten: "2. Phân tích tự động" },
  { ma: "thuoc-tinh", ten: "3. Bảng thuộc tính, tìm lô" },
  { ma: "tach-3lr", ten: "4. Tách 03 loại rừng" },
  { ma: "tach-ht", ten: "5. Tách rừng tự nhiên / trồng" },
  { ma: "gpkg", ten: "6. Xuất GeoPackage" },
  { ma: "ban-do", ten: "7. Đưa lên bản đồ chính" },
  { ma: "kiem-tra", ten: "8. Kiểm tra hình học, chồng lấn" },
  { ma: "tach-xa", ten: "9. Tách gói theo xã" },
  { ma: "goi-xa", ten: "10. Mở gói, bật/tắt xã" },
];

interface BangMI {
  ten: string;
  tep: Record<string, File>;
  soBanGhi: number;
  dungLuong: number;
}

const DUOI = ["tab", "map", "dat", "id", "ind"];
const MAU_MAC_DINH: Record<string, string> = { ...Object.fromEntries([...NHOM_A, ...NHOM_B].map((n) => [n.ma, n.mau])), A_cho: "#ff9800", B_cho: "#ffb74d", LOI_HINH_HOC: "#d50000", GOC: "#9e9e9e" };
const TAT_CA_LOP: LopXuatRung[] = ["A1", "A2", "A3", "B1", "B2", "A_cho", "B_cho", "LOI_HINH_HOC", "GOC"];
const so = (x: number, n = 2) => x.toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n });
const nguyen = (x: number) => x.toLocaleString("vi-VN");

export interface PropsHopRung {
  /** Ẩn hộp nhưng giữ trạng thái (đang khoanh vùng, đang kiểm tra chồng lấn…) */
  an?: boolean;
  thuTuLop: number;
  phamViLonLat: ToaDo[] | null;
  onThemLop(ds: LopDuLieu[], ghi: string): void;
  /** Gỡ lớp khỏi dự án (tắt xã của gói) — không xóa tệp. */
  onGoLop(ids: string[], ghi: string): void;
  /** Id các lớp đang có trong dự án. */
  lopHienCo: string[];
  onBao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void;
  onKhoanh(): void;
  onMoChongLan(): void;
  onDong(): void;
}

export function HopRung(p: PropsHopRung) {
  const [buoc, datBuoc] = useState<Buoc>("mo");
  const [dsBang, datDsBang] = useState<BangMI[]>([]);
  const [dsWor, datDsWor] = useState<File[]>([]);
  const [tenBang, datTenBang] = useState<string>("");
  const [ma, datMa] = useState<MaHoaMapInfo>("tcvn3");
  const [lyDoMa, datLyDoMa] = useState("");
  const [tabVB, datTabVB] = useState("");
  const [pt, datPt] = useState<KetQuaPhanTichRung | null>(null);
  const [ch, datCh] = useState<CauHinhRung | null>(null);
  const [xacNhan, datXacNhan] = useState(false);
  const [he, datHe] = useState<HeToaDo | null>(null);
  const [heTep, datHeTep] = useState<{ goc: string; ghiChu: string[] } | null>(null);
  const [khoaHe, datKhoaHe] = useState(0);
  const [kq, datKq] = useState<KetQuaRung | null>(null);
  const [hh, datHh] = useState<DoiChieuHinhHoc | null>(null);
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [mau, datMau] = useState(MAU_MAC_DINH);
  const gdalDs = useRef<{ ten: string; ds: unknown; duongDan: string[] } | null>(null);
  const [tuDong, datTuDong] = useState(false);
  const [goi, datGoi] = useState<GoiDaMo | null>(null);
  const bang = dsBang.find((b) => b.ten === tenBang) ?? null;

  const chay = async <T,>(nhan: string, f: () => Promise<T>): Promise<T | undefined> => {
    datDang(nhan);
    datLoi(null);
    const t0 = performance.now();
    try {
      const r = await f();
      p.onBao("thong-tin", `${nhan.replace(/…$/, "")}: xong sau ${((performance.now() - t0) / 1000).toFixed(1)} s`);
      return r;
    } catch (e) {
      const s = thongDiepLoi(e);
      datLoi(s);
      p.onBao("loi", `${nhan.replace(/…$/, "")}: ${s}`);
      return undefined;
    } finally {
      datDang(null);
    }
  };

  /* ---------- 1. mở thư mục ---------- */
  const nhanTep = async (files: File[]) => {
    const theoTen = new Map<string, BangMI>();
    const wor: File[] = [];
    for (const f of files) {
      const duongDan = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).replace(/\\/g, "/");
      const m = /^(.*)\.([^.]+)$/.exec(duongDan);
      if (!m) continue;
      const duoi = m[2]!.toLowerCase();
      if (duoi === "wor") { wor.push(f); continue; }
      if (!DUOI.includes(duoi)) continue;
      const khoa = m[1]!;
      const b = theoTen.get(khoa.toLowerCase()) ?? { ten: khoa, tep: {}, soBanGhi: -1, dungLuong: 0 };
      b.tep[duoi] = f;
      b.dungLuong += f.size;
      theoTen.set(khoa.toLowerCase(), b);
    }
    const ds = [...theoTen.values()].filter((b) => b.tep.tab && b.tep.dat);
    for (const b of ds) {
      const d = new DataView(await b.tep.dat!.slice(0, 8).arrayBuffer());
      b.soBanGhi = d.byteLength >= 8 ? d.getUint32(4, true) : 0;
    }
    ds.sort((a, b) => b.soBanGhi - a.soBanGhi);
    datDsBang(ds);
    datDsWor(wor);
    datPt(null), datKq(null), datHh(null), datCh(null), datXacNhan(false);
    gdalDs.current = null;
    if (!ds.length) return datLoi("Không thấy bảng MapInfo (.TAB kèm .DAT) trong các tệp đã chọn.");
    await chonBang(ds[0]!);
  };

  const chonBang = async (b: BangMI) => {
    datTenBang(b.ten);
    datPt(null), datKq(null), datHh(null), datXacNhan(false);
    gdalDs.current = null;
    const vb = new TextDecoder("latin1").decode(await b.tep.tab!.arrayBuffer());
    datTabVB(vb);
    const tab = docDauTab(vb);
    const mauByte = new Uint8Array(await b.tep.dat!.slice(0, 400000).arrayBuffer());
    const g = goiYMaHoa(tab.charset, mauByte);
    // Dữ liệu lâm nghiệp cũ thường gõ TCVN3 trên charset WindowsLatin1: gợi ý của bộ nhận dạng, người dùng chọn lại được.
    datMa(g.ma);
    datLyDoMa(g.lyDo);
    if (!tab.native) datLoi(`"${b.ten}.TAB" không phải bảng native (có thể là bảng ảnh/seamless/view) — chưa hỗ trợ trong module này.`);
  };

  const moMau = () =>
    chay("Mở bộ dữ liệu mẫu…", async () => {
      const ten = ["rung_mau.TAB", "rung_mau.MAP", "rung_mau.DAT", "rung_mau.ID", "rung_mau.wor"];
      const files = await Promise.all(ten.map(async (t) => {
        const r = await fetch(new URL(`./mau-rung/${t}`, document.baseURI));
        if (!r.ok) throw new Error(`Không tải được tệp mẫu ${t}`);
        return new File([await r.arrayBuffer()], t);
      }));
      await nhanTep(files);
      datBuoc("phan-tich");
      datTuDong(true);
    });

  const layDs = async (): Promise<{ gdal: GdalMemfs; ds: unknown }> => {
    const gdal = layGdalMemfs();
    if (gdalDs.current?.ten === tenBang) return { gdal, ds: gdalDs.current.ds };
    if (gdalDs.current) {
      await gdal.close(gdalDs.current.ds);
      await gdal.xoa(gdalDs.current.duongDan);
      gdalDs.current = null;
    }
    // .IND (chỉ mục thuộc tính) không cần cho GDAL — bỏ để đỡ bộ nhớ.
    const tep = DUOI.filter((d) => d !== "ind").map((d) => bang!.tep[d]).filter((f): f is File => !!f);
    const duongDan = await gdal.ghi(tep);
    const r = await gdal.open(duongDan.find((d) => /\.tab$/i.test(d)) ?? duongDan[0]);
    if (!r.datasets.length) throw new Error(`GDAL không mở được bảng "${tenBang}": ${r.errors.map((e) => e.message).join("; ") || "thiếu tệp .MAP/.ID?"}`);
    gdalDs.current = { ten: tenBang, ds: r.datasets[0], duongDan };
    return { gdal, ds: r.datasets[0] };
  };

  /* ---------- 2. phân tích tự động ---------- */
  const phanTich = () =>
    chay("Phân tích cấu trúc bảng (luồng nền)…", async () => {
      const wor = await Promise.all(dsWor.map(async (f) => ({ ten: f.name, vanBan: new TextDecoder("latin1").decode(await f.arrayBuffer()) })));
      const r = await goiNen("rungPhanTich", [tabVB, bang!.tep.dat!, ma, tenBang.split("/").pop()!, wor]);
      datPt(r);
      const chon = (vt: VaiTro) => r.nhanDien[vt][0]?.truong ?? null;
      datCh(r.mau ?? {
        truong3LR: chon("quyHoach3LR") ?? r.dau.truong[0]!.ten,
        maA: { A1: {}, A2: {}, A3: {} },
        maNgoaiQH: {},
        truongSoSanh: null,
        truongHT: chon("hienTrang"),
        maB: { B1: {}, B2: {} },
        maChuaCoRung: {},
        truongHTChu: null,
        truongDienTich: chon("dienTich"),
        truongTieuKhu: chon("tieuKhu"),
        truongKhoanh: chon("khoanh"),
        truongLo: chon("lo"),
        truongXa: chon("xa"),
        truongHuyen: chon("huyen"),
        canCu: "",
      });
      datXacNhan(false);
      // Hệ tọa độ: đọc mệnh đề CoordSys GDAL ghi ra cho 1 đối tượng (lấy từ .MAP) — không đoán.
      try {
        const { gdal, ds } = await layDs();
        const out = await gdal.ogr2ogr(ds, ["-f", "MapInfo File", "-dsco", "FORMAT=MIF", "-limit", "1"], "he-toa-do");
        const tep = out.all?.length ? out.all : [out];
        const mif = tep.find((f) => /\.mif$/i.test(f.local));
        const dong = mif ? /^\s*CoordSys[^\n]*/im.exec(new TextDecoder("latin1").decode(await gdal.getFileBytes(mif.local)))?.[0] ?? null : null;
        const cs = dong ? docCoordSys(dong) : null;
        const laMau = !!r.mau && /Earth Projection 8, 104, "m", 104, 0, 0\.9999, 500000, 0/.test(dong ?? "");
        datHeTep(cs ? { goc: cs.goc, ghiChu: cs.ghiChu } : { goc: "Không đọc được CoordSys", ghiChu: [] });
        datHe(cs?.he ?? (laMau ? { loai: "VN2000", kinhTuyenTruc: 104, mui: 3 } : null));
        if (!cs?.he && laMau) datHeTep({ goc: cs!.goc, ghiChu: [...cs!.ghiChu, "Datum khai WGS 84 không kèm tham số — đã điền VN-2000 KTT 104°, múi 3° theo xác nhận của người dùng ngày 20/12/2026 cho bộ dữ liệu này. Kiểm tra lại nếu là bộ dữ liệu khác."] });
        datKhoaHe((k) => k + 1);
      } catch (e) {
        datHeTep({ goc: `Không đọc được hệ tọa độ qua GDAL: ${thongDiepLoi(e)}`, ghiChu: [] });
      }
    });

  /* ---------- 4-5. phân loại ---------- */
  const phanLoai = () =>
    chay("Phân loại toàn bộ bản ghi (luồng nền)…", async () => {
      datKq(await goiNen("rungPhanLoai", [tabVB, bang!.tep.dat!, ma, ch!]));
    });

  /* ---------- 6. GPKG ---------- */
  const [lopXuat, datLopXuat] = useState<LopXuatRung[]>(["A1", "A2", "A3", "B1", "B2", "A_cho", "B_cho"]);
  const [tienDo, datTienDo] = useState("");
  const xuatGpkg = () =>
    chay("Xuất GeoPackage (GDAL)…", async () => {
      const { gdal, ds } = await layDs();
      const tenTep = `${tenBang.split("/").pop()}.TAB`;
      const tep = await taiXuongDan(`${tenBang.split("/").pop()}_tach_lop_${new Date().toISOString().slice(0, 10)}.gpkg`);
      if (!tep) return;
      let daGhi = 0;
      const r = await xuatGpkgRung(gdal, ds, { tenBang: tenBang.split("/").pop()!, tenTep, cauHinh: ch!, lop: lopXuat, projGan: he ? chuoiProj(he) : null, tienDo: (l, i, n) => datTienDo(`Lớp ${i + 1}/${n}: ${NHAN_LOP_XUAT[l]}`) }, async (b) => {
        await tep.ghi(b);
        datTienDo(`Đang lưu tệp: ${nguyen(Math.round((daGhi += b.length) / 1e6))} MB`);
      }).catch(async (e) => { await tep.huy(); datTienDo(""); throw e; });
      await tep.xong();
      datTienDo(`${nguyen(Math.max(1, Math.round(r.co / 1e6)))} MB · `+Object.entries(r.soDoiTuong).map(([k, v]) => `${k}: ${nguyen(v)}`).join(" · "));
    });

  /* ---------- 7. bản đồ ---------- */
  const [lopBanDo, datLopBanDo] = useState<LopXuatRung[]>(["A1", "A2", "A3"]);
  const [donGian, datDonGian] = useState("5");
  const truongMang = useMemo(() => (ch ? [ch.truong3LR, ch.truongSoSanh, ch.truongHT, ch.truongHTChu, ch.truongDienTich, ch.truongTieuKhu, ch.truongKhoanh, ch.truongLo, ch.truongXa, ch.truongHuyen].filter((t): t is string => !!t) : []), [ch]);
  const trichLop = async (ds: LopXuatRung[], tuyChon: { donGianHoa: number; khung?: [number, number, number, number]; dieuKienRieng?: { sql: string; ten: string }; hauTo?: string }) => {
    const { gdal, ds: g } = await layDs();
    const tenTep = `${tenBang.split("/").pop()}.TAB`;
    const moi: LopDuLieu[] = [];
    for (const l of ds) {
      datTienDo(`Đang trích ${NHAN_LOP_XUAT[l]}…`);
      const lg = await lopHienThi(gdal, g, { tenBang: tenBang.split("/").pop()!, tenTep, cauHinh: ch!, lop: l, donGianHoa: tuyChon.donGianHoa, truong: [], khung: tuyChon.khung, dieuKienRieng: tuyChon.dieuKienRieng });
      datTienDo(`Đang ghép thuộc tính ${NHAN_LOP_XUAT[l]} (luồng nền)…`);
      const r = await goiNen("rungDungLop", [lg.mif, lg.mid, lg.tenLop, tabVB, bang!.tep.dat!, ma, truongMang, [ch!.truongTieuKhu, ch!.truongKhoanh, ch!.truongLo].filter((t): t is string => !!t), tenTep], [lg.mif.buffer as ArrayBuffer, ...(lg.mid ? [lg.mid.buffer as ArrayBuffer] : [])]);
      const lop = taoLop(`${tuyChon.dieuKienRieng?.ten ?? TEN_LOP_XUAT[l]}${tuyChon.hauTo ?? ""}`, "mapinfo", he, r.kq.doiTuong, p.thuTuLop + moi.length);
      lop.tenTep = tenTep;
      lop.kieu = { ...lop.kieu, mau: mau[l] ?? lop.kieu.mau, doDucNen: 0.45, hienNhan: false };
      lop.canhBao = [
        ...(tuyChon.donGianHoa > 0 ? [`Hình vẽ đã đơn giản hóa ${tuyChon.donGianHoa} m CHỈ để hiển thị — thống kê, xuất GeoPackage dùng hình gốc trong ${tenTep}. Không dùng lớp này để đo đạc, phân tích chồng lấn.`] : ["Hình học gốc (không đơn giản hóa)."]),
        `Trích từ ${tenTep} theo cấu hình mã: ${ch!.truong3LR}${ch!.truongHT ? `, ${ch!.truongHT}` : ""}. ${ch!.canCu}`,
        ...r.kq.canhBao,
      ];
      moi.push(lop);
    }
    datTienDo("");
    return moi;
  };
  const napLop = async (...v: Parameters<typeof trichLop>) => {
    const moi = await trichLop(...v), tenTep = `${tenBang.split("/").pop()}.TAB`;
    p.onThemLop(moi, `Module rừng: thêm ${moi.length} lớp từ ${tenTep} (${moi.reduce((s, l) => s + l.doiTuong.length, 0).toLocaleString("vi-VN")} đối tượng)`);
  };
  const duaLenBanDo = () =>
    chay("Đưa lớp lên bản đồ chính…", async () => {
      const dg = Number(donGian.replace(",", "."));
      if (!Number.isFinite(dg) || dg < 0) throw new Error("Dung sai đơn giản hóa phải là số ≥ 0 (mét).");
      await napLop(lopBanDo, { donGianHoa: dg, hauTo: dg > 0 ? ` (hiển thị ~${dg} m)` : "" });
    });

  /* ---------- 3. tìm ---------- */
  const [tim, datTim] = useState<Record<string, string>>({});
  const [kqTim, datKqTim] = useState<{ ds: DongTim[]; tong: number } | null>(null);
  const timLo = () =>
    chay("Tìm lô (luồng nền)…", async () => {
      datKqTim(await goiNen("rungTim", [tabVB, bang!.tep.dat!, ma, tim, truongMang, 500]));
    });
  const napLoTim = () =>
    chay("Nạp các lô tìm được lên bản đồ…", async () => {
      const stt = kqTim!.ds.map((d) => d.stt);
      await napLop(["GOC"], { donGianHoa: 0, dieuKienRieng: { sql: `rowid IN (${stt.join(", ")})`, ten: `TIM_${Object.values(tim).filter(Boolean).join("_") || "LO"}` } });
    });

  /* ---------- 8. kiểm tra ---------- */
  const [nguongNho, datNguongNho] = useState("10");
  const [nguongLech, datNguongLech] = useState("5");
  const kiemTraHH = () =>
    chay("Kiểm tra hình học toàn bảng (GDAL/GEOS — bảng lớn mất 1–2 phút)…", async () => {
      const nn = Number(nguongNho.replace(",", ".")), nl = Number(nguongLech.replace(",", "."));
      if (!(nn >= 0) || !(nl >= 0)) throw new Error("Ngưỡng phải là số ≥ 0.");
      const { gdal, ds } = await layDs();
      const csv = await csvHinhHoc(gdal, ds, tenBang.split("/").pop()!);
      datHh(await goiNen("rungDoiChieu", [tabVB, bang!.tep.dat!, ma, ch!, csv, nn, nl]));
    });
  const chongLanVung = () =>
    chay("Nạp hình gốc trong vùng khoanh…", async () => {
      if (!p.phamViLonLat?.length) throw new Error("Chưa khoanh vùng: bấm \"Khoanh vùng trên bản đồ\" rồi quay lại.");
      if (!he) throw new Error("Chưa xác nhận hệ tọa độ của bảng (bước 2).");
      const doi = hamDoi(WGS84, he);
      const xy = p.phamViLonLat.map(doi);
      const khung: [number, number, number, number] = [Math.min(...xy.map((d) => d[0])), Math.min(...xy.map((d) => d[1])), Math.max(...xy.map((d) => d[0])), Math.max(...xy.map((d) => d[1]))];
      await napLop(lopBanDo, { donGianHoa: 0, khung, hauTo: " (hình gốc, vùng khoanh)" });
      p.onMoChongLan();
    });

  const thongTinBaoCao = (): ThongTinBaoCaoRung => {
    const kieu = hh ? Object.entries(hh.kieuHinhHoc).map(([k, v]) => `${k}: ${nguyen(v)}`).join("; ") : "Chưa kiểm tra hình học (bước 8)";
    return { tenTep: `${tenBang}.TAB`, ngay: new Date().toLocaleDateString("vi-VN"), heKhaiTrongTep: heTep?.goc ?? "—", heXacNhan: he ? tenHe(he) : "Chưa xác nhận", soTruong: pt!.dau.truong.length, kieuHinhHoc: kieu, tenTruong: { nguonGoc: pt!.nhanDien.nguonGoc[0]?.truong ?? null } };
  };
  const tenBaoCao = (duoi: string) => `Bao_cao_ban_do_rung_${tenBang.split("/").pop()}_${new Date().toISOString().slice(0, 10)}.${duoi}`;
  const xuatBaoCao = () =>
    chay("Lập báo cáo Excel (luồng nền)…", async () => {
      const bytes = await goiNen("rungBaoCao", [kq!, ch!, thongTinBaoCao(), hh]);
      await taiXuong(bytes, tenBaoCao("xlsx"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    });

  /** PDF: bản đồ 03 loại rừng, bản đồ hiện trạng, rồi các bảng cùng số với bản Excel. */
  const xuatBaoCaoPdf = () =>
    chay("Lập báo cáo PDF kèm bản đồ…", async () => {
      const [{ veAnhBanDo }, { docPhongPdf, phamViLop }] = await Promise.all([import("./anh-ban-do"), import("./HopBanIn")]), banDo: BanDoPdf[] = [];
      if (he && !laHeDiaLy(he)) {
        // nét gọn vừa đủ cho cỡ trang A4: sai lệch dưới nửa điểm ảnh
        const gon = kq!.hopLe.dienTich > 0 ? Math.sqrt(kq!.hopLe.dienTich * 1e4) / 3200 : 5;
        const nhom: { tieuDe: string; ds: { ma: LopXuatRung; ten: string; so: number }[] }[] = [
          { tieuDe: "BẢN ĐỒ QUY HOẠCH 03 LOẠI RỪNG", ds: [...NHOM_A.map((n) => ({ ma: n.ma as LopXuatRung, ten: n.nhan, so: kq!.nhomA[n.ma].so })), { ma: "A_cho", ten: "Chưa xác định, chờ kiểm tra", so: kq!.nhomA.choKiemTra.so }] },
          { tieuDe: "BẢN ĐỒ HIỆN TRẠNG RỪNG", ds: ch!.truongHT ? [...NHOM_B.map((n) => ({ ma: n.ma as LopXuatRung, ten: n.nhan, so: kq!.nhomB[n.ma].so })), { ma: "B_cho", ten: "Chưa xác định, chờ kiểm tra", so: kq!.nhomB.choKiemTra.so }] : [] },
        ];
        for (const n of nhom) {
          const co = n.ds.filter((x) => x.so > 0);
          if (!co.length) continue;
          const lop = await trichLop(co.map((x) => x.ma), { donGianHoa: gon }), pv = phamViLop(lop, he);
          if (!pv) continue;
          datTienDo(`Đang vẽ ${n.tieuDe.toLocaleLowerCase("vi")}…`);
          for (const l of lop) l.kieu = { ...l.kieu, doDucNen: 0.85, netDay: 0.3 };
          banDo.push({ tieuDe: n.tieuDe, ...(await veAnhBanDo(lop, pv, he)), chuGiai: co.map((x) => ({ ten: x.ten, mau: mau[x.ma] ?? "#9e9e9e" })) });
        }
        datTienDo("");
      }
      const bytes = await goiNen("rungBaoCaoPdf", [kq!, ch!, thongTinBaoCao(), hh, banDo, await docPhongPdf()]);
      await taiXuong(bytes, tenBaoCao("pdf"), "application/pdf");
      if (!banDo.length) p.onBao("canh-bao", "Báo cáo PDF chỉ có bảng số liệu, chưa có bản đồ: cần xác nhận hệ tọa độ phẳng ở bước 2.");
    });

  useEffect(() => () => void (gdalDs.current = null), []);
  // Mở bộ mẫu: phân tích ngay khi bảng đã nạp (tabVB đã cập nhật).
  useEffect(() => {
    if (tuDong && tabVB && bang && !dang) {
      datTuDong(false);
      void phanTich();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tuDong, tabVB, bang, dang]);

  const canDoi = kq ? kiemTraCanDoi(kq) : null;
  const canPhanTich = !!bang && !dang;
  const canCauHinh = !!pt && !!ch;
  const sanSang = canCauHinh && xacNhan;
  if (p.an) return null;
  const tat = (b: Buoc) => (b === "mo" || b === "goi-xa" ? false : b === "phan-tich" ? !bang : b === "thuoc-tinh" ? !pt : !sanSang);

  return (
    <Hop tieuDe="Bản đồ rừng MapInfo" onDong={p.onDong} rong={1180}
      chan={<>
        <span className="chu-phu" style={{ marginRight: "auto" }}>{dang ? <><span className="quay" /> {dang} {tienDo}</> : tienDo}</span>
        {kq && <button onClick={xuatBaoCao} disabled={!!dang} data-nut="rung-bao-cao">Xuất báo cáo Excel</button>}
        {kq && <button onClick={xuatBaoCaoPdf} disabled={!!dang} title="Bản đồ 03 loại rừng, bản đồ hiện trạng và các bảng số liệu, khổ A4 ngang" data-nut="rung-bao-cao-pdf">Xuất báo cáo PDF kèm bản đồ</button>}
        <button onClick={p.onDong}>Đóng</button>
      </>}>
      <div className="rung">
        <nav className="rung-buoc" aria-label="Chức năng module rừng">
          {BUOC.map((b) => <button key={b.ma} className={buoc === b.ma ? "chon" : ""} disabled={tat(b.ma)} onClick={() => datBuoc(b.ma)} data-buoc={b.ma}>{b.ten}</button>)}
        </nav>
        <section className="rung-noi-dung">
          {loi && <p className="loi">{loi}</p>}

          {buoc === "mo" && <>
            <p>Chọn <b>cả thư mục</b> bộ bản đồ MapInfo (các tệp .TAB, .DAT, .MAP, .ID, .IND, .WOR). Tệp được đọc tại máy, không tải lên đâu, không bị sửa.</p>
            <div className="hang-nut">
              <label className="nut-tep">Chọn thư mục…<input type="file" multiple {...{ webkitdirectory: "" }} onChange={(e) => e.target.files && nhanTep([...e.target.files])} data-truong="rung-thu-muc" /></label>
              <label className="nut-tep">Chọn tệp lẻ…<input type="file" multiple accept=".tab,.dat,.map,.id,.ind,.wor" onChange={(e) => e.target.files && nhanTep([...e.target.files])} data-truong="rung-tep" /></label>
              <button onClick={moMau} disabled={!!dang} data-nut="rung-mau">Mở bộ dữ liệu mẫu (tự tạo)</button>
            </div>
            {dsBang.length > 0 && <>
              <h3>Bảng tìm thấy ({dsBang.length}){dsWor.length ? ` · ${dsWor.length} tệp WOR` : ""}</h3>
              <div className="rung-cuon">
                <table className="bang">
                  <thead><tr><th>Bảng</th><th>Số bản ghi</th><th>Dung lượng</th><th>Tệp đi kèm</th></tr></thead>
                  <tbody>{dsBang.map((b) => <tr key={b.ten} className={b.ten === tenBang ? "chon" : ""} onClick={() => chonBang(b)}>
                    <td>{b.ten}</td><td>{nguyen(b.soBanGhi)}</td><td>{so(b.dungLuong / 1048576, 1)} MB</td>
                    <td>{DUOI.map((d) => (b.tep[d] ? d.toUpperCase() : null)).filter(Boolean).join(", ")}{!b.tep.map ? " — thiếu .MAP (không có hình học)" : ""}</td>
                  </tr>)}</tbody>
                </table>
              </div>
              {bang && <div className="hang-nut">
                <label>Bảng mã chữ: <select value={ma} onChange={(e) => datMa(e.target.value as MaHoaMapInfo)} data-truong="rung-ma">
                  <option value="tcvn3">TCVN3 (ABC)</option><option value="windows-1258">Windows-1258</option><option value="utf-8">UTF-8</option><option value="windows-1252">Windows-1252 (không dấu)</option>
                </select></label>
                <span className="chu-phu">Gợi ý: {lyDoMa}</span>
                <button className="chinh" onClick={() => (datBuoc("phan-tich"), phanTich())} disabled={!canPhanTich} data-nut="rung-phan-tich">Phân tích bảng {tenBang.split("/").pop()}</button>
              </div>}
            </>}
          </>}

          {buoc === "phan-tich" && <>
            {!pt && <div className="hang-nut"><button className="chinh" onClick={phanTich} disabled={!canPhanTich} data-nut="rung-phan-tich">Phân tích tự động</button></div>}
            {pt && ch && <>
              <h3>Bảng phân tích ban đầu — {tenBang}</h3>
              <table className="bang hai-cot rung-bao-cao" data-bang="rung-cau-truc"><tbody>
                <tr><th>1. Tệp / bảng</th><td>{tenBang}.TAB ({so((bang?.dungLuong ?? 0) / 1048576, 1)} MB){pt.wor.length ? ` · WOR: ${pt.wor.map((w) => w.tenTep).join(", ")}` : ""}</td></tr>
                <tr><th>2. Số bản ghi</th><td>{nguyen(pt.dau.soBanGhi)} trong .DAT; {nguyen(pt.soDaXoa)} đã xóa (chưa Pack); <b>{nguyen(pt.dau.soBanGhi - pt.soDaXoa)}</b> hợp lệ</td></tr>
                <tr><th>3. Kiểu hình học</th><td>{hh ? Object.entries(hh.kieuHinhHoc).map(([k, v]) => `${k}: ${nguyen(v)}`).join("; ") : "Kiểm tra ở bước 8 (đọc toàn bộ hình học qua GDAL)"}</td></tr>
                <tr><th>4. Hệ tọa độ</th><td>
                  <div className="chu-phu">Trong tệp: {heTep?.goc ?? "đang đọc…"}</div>
                  {heTep?.ghiChu.map((g, i) => <div key={i} className="chu-phu">{g}</div>)}
                  <ChonHe key={khoaHe} giaTri={he} onDoi={datHe} nhan="Hệ dùng (xác nhận)" />
                </td></tr>
                <tr><th>5. Số trường</th><td>{pt.dau.truong.length} trường: {pt.dau.truong.map((t) => t.ten).join(", ")}</td></tr>
                {(["quyHoach3LR", "hienTrang", "nguonGoc", "dienTich"] as VaiTro[]).map((vt, i) => <tr key={vt}><th>{6 + i}. {TEN_VAI_TRO[vt]}</th><td>{pt.nhanDien[vt].length ? pt.nhanDien[vt].slice(0, 3).map((u) => `${u.truong} (${u.lyDo || "tên trường"})`).join(" · ") : "Không nhận diện được"}</td></tr>)}
                <tr><th>10. Dữ liệu cần kiểm tra</th><td>{kq ? (Object.keys(kq.demVanDe) as LoaiVanDe[]).filter((k) => kq.demVanDe[k]).map((k) => `${TEN_VAN_DE[k]}: ${nguyen(kq.demVanDe[k])}`).join("; ") || "Không phát hiện" : `${nguyen(pt.soDaXoa)} bản ghi đã xóa; các lỗi mã/diện tích liệt kê sau khi xác nhận cấu hình (bước 4)`}</td></tr>
              </tbody></table>

              <h3>Cấu hình mã — {pt.mau ? "đã có cấu hình người dùng xác nhận cho cấu trúc bảng này" : "CẦN KHAI BÁO VÀ XÁC NHẬN"}</h3>
              <CauHinh pt={pt} ch={ch} onDoi={(c) => (datCh(c), datXacNhan(false), datKq(null), datHh(null))} />
              <div className="hang-nut">
                <label><input type="checkbox" checked={xacNhan} onChange={(e) => datXacNhan(e.target.checked)} data-truong="rung-xac-nhan" /> Tôi xác nhận nghĩa các mã trên đúng với bộ dữ liệu này</label>
                <button className="chinh" disabled={!xacNhan || !ch.truong3LR || !!dang} onClick={() => (phanLoai(), datBuoc("tach-3lr"))} data-nut="rung-phan-loai">Tách lớp và thống kê</button>
              </div>
              {ch.canCu && <p className="chu-phu">Căn cứ: {ch.canCu}</p>}
            </>}
          </>}

          {buoc === "thuoc-tinh" && pt && <>
            <h3>Tìm lô theo tiểu khu, khoảnh, lô, xã</h3>
            <div className="hang-nut">
              {ch && ([["truongTieuKhu", "Tiểu khu"], ["truongKhoanh", "Khoảnh"], ["truongLo", "Lô"], ["truongXa", "Xã"]] as const).map(([k, nhan]) => ch[k] ? <label key={k}>{nhan} <input value={tim[ch[k]!] ?? ""} onChange={(e) => datTim({ ...tim, [ch[k]!]: e.target.value })} size={8} data-truong={`rung-tim-${k}`} /></label> : null)}
              <button onClick={timLo} disabled={!!dang || !ch} data-nut="rung-tim">Tìm</button>
              {kqTim?.ds.length ? <button onClick={napLoTim} disabled={!!dang || !he} title={he ? "" : "Xác nhận hệ tọa độ ở bước 2"}>Nạp {kqTim.ds.length} lô lên bản đồ</button> : null}
            </div>
            {kqTim && <div className="rung-cuon"><p className="chu-phu">{nguyen(kqTim.tong)} bản ghi khớp{kqTim.tong > kqTim.ds.length ? ` (hiện ${kqTim.ds.length})` : ""}</p>
              <table className="bang"><thead><tr><th>STT</th>{truongMang.map((t) => <th key={t}>{t}</th>)}</tr></thead>
                <tbody>{kqTim.ds.map((d) => <tr key={d.stt}><td>{d.stt}</td>{truongMang.map((t) => <td key={t}>{String(d.giaTri[t] ?? "")}</td>)}</tr>)}</tbody></table></div>}
            <h3>Thống kê giá trị các trường</h3>
            <div className="rung-cuon"><table className="bang" data-bang="rung-truong"><thead><tr><th>Trường</th><th>Kiểu</th><th>Số giá trị khác nhau</th><th>Trống</th><th>Giá trị thường gặp (số bản ghi)</th></tr></thead>
              <tbody>{pt.truong.map((t) => <tr key={t.ten}><td>{t.ten}</td><td>{t.kieu}</td><td>{t.vuotGioiHan ? "> 200" : nguyen(t.khacNhau)}</td><td>{nguyen(t.soRong)}</td><td>{t.giaTri.slice(0, 12).map((g) => `${g.v === "" ? "(trống)" : String(g.v)} (${nguyen(g.n)})`).join(", ")}</td></tr>)}</tbody></table></div>
          </>}

          {buoc === "tach-3lr" && <>
            {!kq && <p>{dang ? "Đang phân loại…" : "Chưa phân loại — xác nhận cấu hình ở bước 2."}</p>}
            {kq && <>
              <h3>Quy hoạch 03 loại rừng theo {ch!.truong3LR} (diện tích thuộc tính {ch!.truongDienTich ?? "—"})</h3>
              <BangNhom dong={[...NHOM_A.map((n) => ({ ten: `${n.ma} – ${n.nhan}`, d: kq.nhomA[n.ma], mau: mau[n.ma], ma: moTaTap(ch!.maA[n.ma]) })), { ten: "Ngoài quy hoạch 03 loại rừng", d: kq.nhomA.ngoaiQH, ma: moTaTap(ch!.maNgoaiQH) }, { ten: "Chưa xác định / chờ kiểm tra", d: kq.nhomA.choKiemTra, ma: "mã khác" }]} tong={kq.hopLe} lamNghiep={kq.nhomA.A1.dienTich + kq.nhomA.A2.dienTich + kq.nhomA.A3.dienTich} hh={hh} />
              <p className={canDoi!.a ? "dat" : "loi"}>{canDoi!.a ? "✓ " : "✗ "}{canDoi!.chiTiet[0]}; {canDoi!.chiTiet[2]}.</p>
              {ch!.truongSoSanh && <><h3>Biến động {ch!.truongSoSanh} → {ch!.truong3LR}</h3>
                <div className="rung-cuon"><table className="bang" data-bang="rung-bien-dong"><thead><tr><th>Cũ</th><th>Mới</th><th>Số lô</th><th>Diện tích (ha)</th></tr></thead>
                  <tbody>{Object.entries(kq.bienDong).sort(([a], [b]) => a.localeCompare(b)).map(([k, d]) => { const [c, m] = k.split("→"); return <tr key={k} className={c !== m ? "doi" : ""}><td>{c}</td><td>{m}</td><td>{nguyen(d.so)}</td><td>{so(d.dienTich)}</td></tr>; })}</tbody></table></div></>}
              {Object.keys(kq.theoHuyen).length > 1 && <><h3>Theo huyện (ha)</h3>
                <div className="rung-cuon"><table className="bang"><thead><tr><th>Huyện</th>{NHOM_A.map((n) => <th key={n.ma}>{n.ma}</th>)}<th>Ngoài QH</th><th>Chờ KT</th></tr></thead>
                  <tbody>{Object.entries(kq.theoHuyen).sort(([a], [b]) => a.localeCompare(b)).map(([h, m]) => <tr key={h}><td>{h}</td>{["A1", "A2", "A3", "ngoaiQH", "choKiemTra"].map((k) => <td key={k}>{so(m[k]?.dienTich ?? 0)}</td>)}</tr>)}</tbody></table></div></>}
            </>}
          </>}

          {buoc === "tach-ht" && kq && <>
            <h3>Hiện trạng theo {ch!.truongHT ?? "(chưa khai báo)"}</h3>
            <BangNhom dong={[...NHOM_B.map((n) => ({ ten: `${n.ma} – ${n.nhan}`, d: kq.nhomB[n.ma], mau: mau[n.ma], ma: moTaTap(ch!.maB[n.ma]) })), { ten: "Đất chưa có rừng / đất khác", d: kq.nhomB.chuaCoRung, ma: moTaTap(ch!.maChuaCoRung) }, { ten: "Chưa xác định / chờ kiểm tra", d: kq.nhomB.choKiemTra, ma: "mã khác/trống" }]} tong={kq.hopLe} hh={hh} />
            <p className={canDoi!.b ? "dat" : "loi"}>{canDoi!.b ? "✓ " : "✗ "}{canDoi!.chiTiet[1]}</p>
            <h3>Bảng chéo quy hoạch × hiện trạng (ha)</h3>
            <BangCheo kq={kq} />
          </>}

          {buoc === "gpkg" && <>
            <p>Xuất <b>một tệp GeoPackage</b> nhiều lớp: giữ toàn bộ thuộc tính gốc, không làm tròn tọa độ, không sửa hình học; mỗi đối tượng có <code>ma_doi_tuong</code> duy nhất, <code>nguon_tep</code>, <code>nguon_stt</code> (ROWID MapInfo) và <code>lop_tach</code>.</p>
            <ChonLop ds={TAT_CA_LOP} chon={lopXuat} onDoi={datLopXuat} kq={kq} />
            <p className="chu-phu">Hệ tọa độ ghi vào tệp: {he ? `${tenHe(he)} (chỉ gán hệ, tọa độ giữ nguyên)` : "giữ như khai trong tệp gốc"}. Lớp "Lỗi hình học" và "Lớp gốc tổng hợp" của bảng lớn mất thêm 1–2 phút.</p>
            <div className="hang-nut"><button className="chinh" onClick={xuatGpkg} disabled={!!dang || !lopXuat.length} data-nut="rung-gpkg">Xuất GeoPackage</button></div>
          </>}

          {buoc === "ban-do" && <>
            <ChonLop ds={TAT_CA_LOP} chon={lopBanDo} onDoi={datLopBanDo} kq={kq} mau={mau} onMau={(l, m) => datMau({ ...mau, [l]: m })} />
            <div className="hang-nut">
              <label>Đơn giản hóa để hiển thị (m): <input value={donGian} onChange={(e) => datDonGian(e.target.value)} size={4} data-truong="rung-don-gian" /></label>
              <span className="chu-phu">0 = hình gốc. Bảng hàng trăm nghìn lô nên để 5–10 m để bản đồ không ì; số liệu và tệp xuất luôn dùng hình gốc.</span>
            </div>
            {!he && <p className="loi">Chưa xác nhận hệ tọa độ (bước 2) — lớp sẽ chưa vẽ được lên ảnh vệ tinh.</p>}
            <div className="hang-nut"><button className="chinh" onClick={duaLenBanDo} disabled={!!dang || !lopBanDo.length} data-nut="rung-ban-do">Đưa {lopBanDo.length} lớp lên bản đồ</button></div>
            <p className="chu-phu">Gỡ lớp khỏi bản đồ ở danh sách lớp bên trái — chỉ gỡ khỏi dự án, không xóa tệp nào.</p>
          </>}

          {buoc === "tach-xa" && sanSang && <TachXa tabVB={tabVB} dat={bang!.tep.dat!} ma={ma} ch={ch!} he={he} tenTep={`${tenBang.split("/").pop()}.TAB`} soHopLe={kq?.hopLe.so ?? 0} mau={mau} dang={!!dang} layDs={layDs} chay={chay} datTienDo={datTienDo} />}
          {buoc === "goi-xa" && <GoiXa goi={goi} datGoi={datGoi} lopHienCo={p.lopHienCo} thuTuLop={p.thuTuLop} dang={!!dang} chay={chay} datTienDo={datTienDo} onThemLop={p.onThemLop} onGoLop={p.onGoLop} />}

          {buoc === "kiem-tra" && <>
            <h3>Hình học toàn bảng (GEOS) và đối chiếu diện tích</h3>
            <div className="hang-nut">
              <label>Vùng nhỏ hơn (m²): <input value={nguongNho} onChange={(e) => datNguongNho(e.target.value)} size={5} data-truong="rung-nguong-nho" /></label>
              <label>Lệch diện tích quá (%): <input value={nguongLech} onChange={(e) => datNguongLech(e.target.value)} size={4} data-truong="rung-nguong-lech" /></label>
              <button className="chinh" onClick={kiemTraHH} disabled={!!dang} data-nut="rung-hinh-hoc">Kiểm tra hình học</button>
            </div>
            <p className="chu-phu">Hai ngưỡng là tham số lọc danh sách do người dùng đặt, không phải tiêu chí pháp lý. Phần mềm không sửa hình học gốc.</p>
            {hh && <ul className="rung-tom-tat" data-bang="rung-hinh-hoc">
              <li>{nguyen(hh.soDoiTuong)} đối tượng: {Object.entries(hh.kieuHinhHoc).map(([k, v]) => `${k} ${nguyen(v)}`).join(", ")}</li>
              <li className={hh.loi.length ? "loi" : ""}>{nguyen(hh.loi.length)} vùng không hợp lệ (tự cắt, vành sai, rỗng)</li>
              <li>{nguyen(hh.nho.length)} vùng nhỏ hơn {hh.nguongNhoM2} m² (có thể là mảnh vụn sát ranh)</li>
              <li>{nguyen(hh.lech.length)} lô lệch diện tích thuộc tính/hình học quá {hh.nguongLechPhanTram}%</li>
              <li>Diện tích hình học theo nhóm: {Object.entries(hh.theoNhom).map(([k, v]) => `${k}: ${so(v)} ha`).join("; ")}</li>
            </ul>}
            {hh && hh.loi.length > 0 && <div className="hang-nut"><button onClick={() => chay("Nạp lớp lỗi hình học…", () => napLop(["LOI_HINH_HOC"], { donGianHoa: 0 }))} disabled={!!dang || !he}>Đưa lớp lỗi hình học lên bản đồ</button></div>}
            <h3>Chồng lấn hình học (hình gốc, theo vùng)</h3>
            <p>Bảng toàn tỉnh quá lớn để so từng cặp lô trong một lần; phần mềm nạp <b>hình gốc</b> của các lớp chọn ở bước 7 trong vùng khoanh, rồi mở công cụ "Kiểm tra chồng lấn" (giao, trùng ranh, nằm trong, chứa, phần chênh lệch; xuất lớp kết quả và báo cáo).</p>
            <div className="hang-nut">
              <button onClick={p.onKhoanh} disabled={!!dang}>Khoanh vùng trên bản đồ</button>
              <button className="chinh" onClick={chongLanVung} disabled={!!dang || !p.phamViLonLat?.length || !lopBanDo.length} data-nut="rung-chong-lan">Nạp hình gốc {lopBanDo.join(", ")} trong vùng và kiểm tra</button>
            </div>
            {!p.phamViLonLat?.length && <p className="chu-phu">Chưa có vùng khoanh.</p>}
          </>}
        </section>
      </div>
    </Hop>
  );
}

function BangNhom({ dong, tong, lamNghiep, hh }: { dong: { ten: string; d: { so: number; dienTich: number }; mau?: string; ma: string }[]; tong: { so: number; dienTich: number }; lamNghiep?: number; hh: DoiChieuHinhHoc | null }) {
  return (
    <table className="bang" data-bang="rung-nhom">
      <thead><tr><th>Nhóm</th><th>Mã</th><th>Số lô</th><th>Diện tích (ha)</th>{lamNghiep !== undefined && <th>% đất QH lâm nghiệp</th>}<th>% tổng</th>{hh && <th>DT hình học (ha)</th>}</tr></thead>
      <tbody>
        {dong.map((x) => <tr key={x.ten}><td>{x.mau && <span className="o-mau" style={{ background: x.mau }} />}{x.ten}</td><td>{x.ma}</td><td>{nguyen(x.d.so)}</td><td>{so(x.d.dienTich)}</td>{lamNghiep !== undefined && <td>{x.mau && lamNghiep ? so((x.d.dienTich / lamNghiep) * 100) : ""}</td>}<td>{tong.dienTich ? so((x.d.dienTich / tong.dienTich) * 100) : ""}</td>{hh && <td>{hh.theoNhom[x.ten] !== undefined ? so(hh.theoNhom[x.ten]!) : ""}</td>}</tr>)}
        <tr className="tong"><td>Tổng bản ghi hợp lệ</td><td /><td>{nguyen(tong.so)}</td><td>{so(tong.dienTich)}</td>{lamNghiep !== undefined && <td />}<td>100,00</td>{hh && <td />}</tr>
      </tbody>
    </table>
  );
}

function BangCheo({ kq }: { kq: KetQuaRung }) {
  const a = [["A1", "A1 Đặc dụng"], ["A2", "A2 Phòng hộ"], ["A3", "A3 Sản xuất"], ["ngoaiQH", "Ngoài QH"], ["choKiemTra", "Chờ KT"]];
  const b = [["B1", "B1 Tự nhiên"], ["B2", "B2 Trồng"], ["chuaCoRung", "Chưa có rừng"], ["choKiemTra", "Chờ KT"]];
  return (
    <div className="rung-cuon"><table className="bang" data-bang="rung-cheo"><thead><tr><th>QH \ HT</th>{b.map(([, t]) => <th key={t}>{t}</th>)}</tr></thead>
      <tbody>{a.map(([ka, ta]) => <tr key={ka}><td>{ta}</td>{b.map(([kb]) => { const d = kq.cheoAB[`${ka}|${kb}`]; return <td key={kb}>{d ? `${so(d.dienTich)} (${nguyen(d.so)} lô)` : ""}</td>; })}</tr>)}</tbody></table></div>
  );
}

function ChonLop({ ds, chon, onDoi, kq, mau, onMau }: { ds: LopXuatRung[]; chon: LopXuatRung[]; onDoi(c: LopXuatRung[]): void; kq: KetQuaRung | null; mau?: Record<string, string>; onMau?(l: string, m: string): void }) {
  const dem = (l: LopXuatRung): string => {
    if (!kq) return "";
    const d = l === "A1" || l === "A2" || l === "A3" ? kq.nhomA[l] : l === "B1" || l === "B2" ? kq.nhomB[l] : l === "A_cho" ? kq.nhomA.choKiemTra : l === "B_cho" ? kq.nhomB.choKiemTra : l === "GOC" ? kq.hopLe : null;
    return d ? ` — ${nguyen(d.so)} lô` : "";
  };
  return (
    <div className="luoi-lop-rung">
      {ds.map((l) => <label key={l}><input type="checkbox" checked={chon.includes(l)} onChange={(e) => onDoi(e.target.checked ? [...chon, l] : chon.filter((x) => x !== l))} data-lop={l} />
        {mau && onMau && <input type="color" value={mau[l]} onChange={(e) => onMau(l, e.target.value)} title="Màu lớp" />}
        {NHAN_LOP_XUAT[l]}{dem(l)}</label>)}
    </div>
  );
}

function CauHinh({ pt, ch, onDoi }: { pt: KetQuaPhanTichRung; ch: CauHinhRung; onDoi(c: CauHinhRung): void }) {
  const ten = pt.dau.truong.map((t) => t.ten);
  const chonTruong = (k: keyof CauHinhRung, nhan: string, coTrong = true) => (
    <label key={k}>{nhan}<select value={(ch[k] as string | null) ?? ""} onChange={(e) => onDoi({ ...ch, [k]: e.target.value || null })} data-truong={`rung-${k}`}>
      {coTrong && <option value="">(không dùng)</option>}
      {ten.map((t) => <option key={t} value={t}>{t}</option>)}
    </select></label>
  );
  const giaTri = (truong: string | null) => pt.truong.find((t) => t.ten === truong)?.giaTri.slice(0, 40).map((g) => `${g.v === "" ? "(trống)" : g.v}: ${g.n}`).join(", ") ?? "";
  const oMa = (nhan: string, giaTriHt: string, onSua: (s: string) => void, khoa: string) => (
    <label key={khoa + giaTriHt}>{nhan}<input defaultValue={giaTriHt === "(chưa khai báo)" ? "" : giaTriHt} onBlur={(e) => onSua(e.target.value)} placeholder="vd. 2 hoặc 1-61" size={10} data-truong={`rung-ma-${khoa}`} /></label>
  );
  return (
    <div className="rung-cau-hinh">
      <fieldset><legend>Quy hoạch 03 loại rừng</legend>
        {chonTruong("truong3LR", "Trường phân loại", false)}
        <div className="chu-phu">Giá trị có trong bảng: {giaTri(ch.truong3LR)}</div>
        {NHOM_A.map((n) => oMa(n.nhan, moTaTap(ch.maA[n.ma]), (s) => onDoi({ ...ch, maA: { ...ch.maA, [n.ma]: docTapMa(s) } }), n.ma))}
        {oMa("Ngoài quy hoạch", moTaTap(ch.maNgoaiQH), (s) => onDoi({ ...ch, maNgoaiQH: docTapMa(s) }), "ngoai")}
        {chonTruong("truongSoSanh", "Trường so sánh (biến động)")}
      </fieldset>
      <fieldset><legend>Hiện trạng</legend>
        {chonTruong("truongHT", "Trường mã hiện trạng (số)")}
        <div className="chu-phu">Giá trị có trong bảng: {giaTri(ch.truongHT)}</div>
        {NHOM_B.map((n) => oMa(n.nhan, moTaTap(ch.maB[n.ma]), (s) => onDoi({ ...ch, maB: { ...ch.maB, [n.ma]: docTapMa(s) } }), n.ma))}
        {oMa("Đất chưa có rừng/khác", moTaTap(ch.maChuaCoRung), (s) => onDoi({ ...ch, maChuaCoRung: docTapMa(s) }), "chua")}
        {chonTruong("truongHTChu", "Mã chữ đi kèm (kiểm tra chính tả)")}
      </fieldset>
      <fieldset><legend>Trường khác</legend>
        {chonTruong("truongDienTich", "Diện tích (ha)")}
        {chonTruong("truongTieuKhu", "Tiểu khu")}
        {chonTruong("truongKhoanh", "Khoảnh")}
        {chonTruong("truongLo", "Lô")}
        {chonTruong("truongXa", "Xã")}
        {chonTruong("truongHuyen", "Huyện")}
        <label>Căn cứ xác nhận mã<input value={ch.canCu} onChange={(e) => onDoi({ ...ch, canCu: e.target.value })} placeholder="vd. chú dẫn bản đồ, văn bản phê duyệt…" data-truong="rung-can-cu" /></label>
      </fieldset>
    </div>
  );
}
