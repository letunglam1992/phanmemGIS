/** Hộp "Trọn bộ hồ sơ": chọn ranh, thửa, tài liệu một lần; xuất một tệp ZIP hoặc ghi vào thư mục, kèm danh mục tệp. */
import { useEffect, useMemo, useRef, useState } from "react";
import { zipSync } from "fflate";
import { sangSo } from "../loi/bang-thuoc-tinh";
import { laHeDiaLy, tenHe } from "../loi/he-toa-do";
import type { DuAn } from "../loi/kieu";
import { chuDeCua, lopCuaGoi, type ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { phienHienTai } from "../loi/tai-khoan";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { KHO_GIAY, type KhoGiay } from "../loi/xuat/ban-in";
import { huyViecNen } from "../nen/may-nen";
import { chonThuMucGhi, taiXuong, type ThuMucGhi } from "../tai-xuong";
import { ChonMau } from "./ChonMau";
import { Hop } from "./Hop";
import { doanCot, lapHoSo, TAI_LIEU, TEN_TT, tepAn, thieuDieuKien, type DongDanhMuc, type MaTaiLieu, type MauHoSo, type TepHoSo } from "./ho-so";
import { docCacGoiRung, SU_KIEN_GOI } from "./kho-rung";

const NHOM: [string, MaTaiLieu[]][] = [
  ["Báo cáo, thống kê", ["ht-word", "ht-excel", "th-excel", "th-gpmb", "cl-excel", "cl-pdf"]],
  ["Tọa độ, bản đồ", ["toa-do", "so-do", "ban-do"]],
  ["Bản vẽ, dữ liệu", ["dgn", "dwg", "dxf", "kmz", "gpkg", "shp", "du-an"]],
];
const SAN: MaTaiLieu[] = ["ht-word", "ht-excel", "th-excel", "cl-excel", "toa-do", "so-do", "ban-do", "dgn", "kmz", "du-an"];

export function HopHoSo({ duAn, lopChon, bao, onDong }: { duAn: DuAn; lopChon: string | null; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void }) {
  const co = useMemo(() => duAn.lop.filter((l) => !l.anh && l.he && l.doiTuong.length), [duAn.lop]);
  const cuaToi = (t?: string) => !t?.startsWith("rung-xa:");
  const dsRanh = useMemo(() => co.filter((l) => cuaToi(l.tenTep) && l.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong")), [co]);
  const dsThua = useMemo(() => co.filter((l) => cuaToi(l.tenTep) && l.doiTuong.some((d) => d.loai === "vung")), [co]);
  // chỉ đoán lớp thửa khi lớp có cột số thửa; ranh: lớp đang chọn, không thì lớp ít đối tượng nhất
  const [thuaId, datThuaId] = useState(() => [...dsThua].sort((a, b) => b.doiTuong.length - a.doiTuong.length).find((l) => doanCot(l).thua)?.id ?? "");
  const [ranhId, datRanhId] = useState(() => { const x = dsRanh.filter((l) => l.id !== thuaId); return (x.find((l) => l.id === lopChon) ?? [...x].reverse().sort((a, b) => a.doiTuong.length - b.doiTuong.length)[0] ?? dsRanh[0])?.id ?? ""; });
  const ranh = dsRanh.find((l) => l.id === ranhId), thua = dsThua.find((l) => l.id === thuaId && l.id !== ranhId) ?? null;
  const [ten, datTen] = useState(duAn.ten === "Dự án mới" ? "" : duAn.ten);
  const [boLop, datBoLop] = useState<Record<string, boolean>>({});
  const lop = co.filter((l) => l.id === ranhId || !(boLop[l.id] ?? !l.hien));
  const [m, datM] = useState<MauHoSo>(() => ({ chon: SAN, nguonTat: {}, mauSo: false, kho: "A3", ngang: true, donVi: duAn.thongTin?.donVi || phienHienTai()?.donVi || "", nguoiLap: "", nguoiKiem: "", boManh: 0.5, le: 1 }));
  const [bo, datBo] = useState("0,5");
  const [goi, datGoi] = useState<ChiMucGoiRung[] | null>(null);
  useEffect(() => {
    const doc = () => void docCacGoiRung().then(datGoi).catch(() => datGoi([]));
    doc();
    window.addEventListener(SU_KIEN_GOI, doc); // gói nạp xong khi hộp đang mở
    return () => window.removeEventListener(SU_KIEN_GOI, doc);
  }, []);
  const nguon = (goi ?? []).flatMap((g) => lopCuaGoi(g).filter((l) => !l.hinh).map((l) => ({ khoa: `${chuDeCua(g)}:${l.ma}`, g, ma: l.ma, ten: l.ten, tatSan: !!l.macDinhTat })));
  const nguonTat = Object.fromEntries(nguon.map((n) => [n.khoa, m.nguonTat[n.khoa] ?? n.tatSan]));
  const [dang, datDang] = useState(""), [loi, datLoi] = useState("");
  const [kq, datKq] = useState<{ tep: TepHoSo[]; muc: DongDanhMuc[] } | null>(null);
  const [cho, datCho] = useState<{ tm: ThuMucGhi; trung: string[] } | null>(null);
  const huy = useRef(false);
  const he = duAn.heLamViec && !laHeDiaLy(duAn.heLamViec) ? duAn.heLamViec : ranh?.he && !laHeDiaLy(ranh.he) ? ranh.he : null;
  const boManh = sangSo(bo);
  const doi = (x: Partial<MauHoSo>) => datM({ ...m, ...x });
  const tich = (ma: MaTaiLieu, co: boolean) => doi({ chon: co ? [...m.chon, ma] : m.chon.filter((x) => x !== ma) });
  const thieu = (ma: MaTaiLieu) => (ranh ? (ma.startsWith("ht-") && !goi ? "" : thieuDieuKien(ma, { thua, ranh, lop, nguon, nguonTat })) : "");
  const ly = !ranh ? "Cần một lớp ranh (vùng hoặc đường khép kín) đã khai báo hệ tọa độ." : !he ? "Chọn Hệ làm việc của dự án là hệ phẳng (VN-2000, UTM) trước." : !ten.trim() ? "Nhập tên dự án." : boManh === null || boManh < 0 ? "Ngưỡng mảnh nhỏ phải là số không âm." : !m.chon.some((x) => !thieu(x)) ? "Tích ít nhất một tài liệu làm được." : "";

  const ghiThuMuc = async (tm: ThuMucGhi, ds: TepHoSo[], ghiDe: boolean) => {
    datDang("Đang ghi vào thư mục…");
    for (const t of ds) await tm.ghi(t.u8, t.ten, ghiDe);
    bao("thong-tin", `Đã ghi trọn bộ hồ sơ "${ten.trim()}": ${ds.length} tệp vào ${tm.ten}.`);
    datCho(null);
  };
  const chay = async (kieu: "zip" | "thu-muc") => {
    if (ly || !ranh || boManh === null) return;
    huy.current = false;
    datLoi("");
    datKq(null);
    datCho(null);
    try {
      let tm: ThuMucGhi | null = null;
      if (kieu === "thu-muc") {
        const r = await chonThuMucGhi("Chọn thư mục ghi hồ sơ");
        if (r === "khong-ho-tro") return datLoi("Trình duyệt này không ghi được vào thư mục: dùng nút Xuất ZIP.");
        if (!r) return;
        tm = r;
      }
      datDang("Đang chuẩn bị…");
      const r = await lapHoSo({ ...m, boManh, nguonTat, duAn, ten: ten.trim(), ranh, thua, cot: doanCot(thua), lop, nguon }, datDang, () => huy.current);
      datKq(r);
      if (!r.tep.length) return datLoi("Không xuất được tài liệu nào, xem lý do ở bảng dưới.");
      const hong = r.muc.filter((x) => x.trangThai !== "xong");
      if (hong.length) bao("canh-bao", `Hồ sơ "${ten.trim()}" có ${hong.length} mục không xuất được: ${hong.map((x) => `${TAI_LIEU[x.ma]} (${x.ghiChu})`).join("; ")}`);
      if (tm) {
        const trung = r.tep.filter((t) => tm.daCo.includes(t.ten)).map((t) => t.ten);
        if (trung.length) return datCho({ tm, trung });
        await ghiThuMuc(tm, r.tep, false);
      } else {
        datDang("Đang nén…");
        const thuMuc = tepAn(ten), nen = (t: string) => (/\.(xlsx|docx|kmz|zip|bvtd|pdf)$/.test(t) ? 0 : 6);
        const u8 = zipSync(Object.fromEntries(r.tep.map((t) => [`${thuMuc}/${t.ten}`, [t.u8, { level: nen(t.ten) }]])) as never);
        const noi = await taiXuong(u8, `Ho-so_${thuMuc}.zip`, "application/zip");
        if (noi) bao("thong-tin", `Đã xuất trọn bộ hồ sơ: ${noi} (${r.tep.length} tệp).`);
      }
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang("");
    }
  };
  const dung = () => ((huy.current = true), huyViecNen());
  const chonLop = (nhan: string, v: string, dat: (s: string) => void, ds: typeof co, ma: string, trong = "") => (
    <label>{nhan}<select value={v} onChange={(e) => dat(e.target.value)} data-truong={ma}>{trong && <option value="">{trong}</option>}{ds.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length.toLocaleString("vi-VN")})</option>)}</select></label>
  );
  return (
    <Hop tieuDe="Trọn bộ hồ sơ dự án" rong={980} onDong={() => (dang && dung(), onDong())}
      chan={<>
        {loi || ly ? <span className="loi">{loi || ly}</span> : dang ? <span className="tt" data-hs-tien-do><span className="quay" aria-hidden /> {dang}</span> : <span className="tt">{he && `Tính trên ${tenHe(he)}`}</span>}
        {dang ? <button onClick={dung}>Dừng</button> : <button onClick={onDong}>Đóng</button>}
        <button onClick={() => void chay("thu-muc")} disabled={!!ly || !!dang} data-nut="hs-thu-muc">Ghi vào thư mục…</button>
        <button className="chinh" onClick={() => void chay("zip")} disabled={!!ly || !!dang} data-nut="hs-zip">Xuất ZIP</button>
      </>}>
      <ChonMau<MauHoSo> loai="hoSo" nhan="Mẫu lựa chọn" giaTri={() => ({ ...m, boManh: boManh ?? 0.5 })} onAp={(g) => (datM({ ...m, ...g, chon: (g.chon ?? []).filter((x) => x in TAI_LIEU), kho: g.kho in KHO_GIAY ? g.kho : m.kho }), datBo(String(g.boManh ?? 0.5).replace(".", ",")))} />
      <div className="luoi-3">
        <label>Tên dự án<input value={ten} onChange={(e) => datTen(e.target.value)} placeholder="Dùng làm tên hồ sơ, tiêu đề bản đồ" data-truong="hs-ten" /></label>
        {chonLop("Lớp ranh dự án", ranhId, datRanhId, dsRanh, "hs-ranh")}
        {chonLop("Lớp thửa đất", thua ? thuaId : "", datThuaId, dsThua.filter((l) => l.id !== ranhId), "hs-thua", "Không có")}
      </div>
      <div className="luoi-3" data-hs="tai-lieu">
        {NHOM.map(([n, ds]) => (
          <fieldset key={n}>
            <legend>{n}</legend>
            {ds.map((x) => { const t = thieu(x); return <label key={x} className="chk hs-muc" title={t || undefined}><input type="checkbox" checked={m.chon.includes(x)} onChange={(e) => tich(x, e.target.checked)} data-tl={x} /><span>{TAI_LIEU[x]}{t && m.chon.includes(x) && <small className="canh-bao">{t}</small>}</span></label>; })}
          </fieldset>
        ))}
      </div>
      <div className="luoi-3">
        <fieldset>
          <legend>Lớp trên bản đồ, bản vẽ, chồng lấn</legend>
          <div className="ds-chon">{[...co].reverse().map((l) => <label key={l.id} className="chk"><input type="checkbox" checked={lop.includes(l)} disabled={l.id === ranhId} onChange={(e) => datBoLop({ ...boLop, [l.id]: !e.target.checked })} data-hs-lop={l.ten} /> {l.ten}</label>)}</div>
        </fieldset>
        <fieldset>
          <legend>Bản đồ đối chiếu hiện trạng</legend>
          {goi && !nguon.length && <p className="tt">Máy chưa nạp gói bản đồ của tỉnh. Mở "Bản đồ theo xã" để nạp.</p>}
          <div className="ds-chon">{nguon.map((n) => <label key={n.khoa} className="chk"><input type="checkbox" checked={!nguonTat[n.khoa]} onChange={(e) => doi({ nguonTat: { ...m.nguonTat, [n.khoa]: !e.target.checked } })} data-hs-nguon={n.khoa} /> {n.ten}</label>)}</div>
          {nguon.length > 0 && <label className="chk"><input type="checkbox" checked={m.mauSo} onChange={(e) => doi({ mauSo: e.target.checked })} data-truong="hs-mau-so" /> Word theo mẫu báo cáo của Sở</label>}
        </fieldset>
        <fieldset>
          <legend>Trình bày</legend>
          <div className="luoi-2 nho">
            <label>Khổ bản đồ<select value={m.kho} onChange={(e) => doi({ kho: e.target.value as KhoGiay })}>{Object.keys(KHO_GIAY).map((k) => <option key={k}>{k}</option>)}</select></label>
            <label>Hướng giấy<select value={m.ngang ? "n" : "d"} onChange={(e) => doi({ ngang: e.target.value === "n" })}><option value="n">Ngang</option><option value="d">Dọc</option></select></label>
            <label>Bỏ mảnh thu hồi từ (m²)<input value={bo} onChange={(e) => datBo(e.target.value)} inputMode="decimal" data-truong="hs-bo" /></label>
            <label>Làm tròn thu hồi<select value={m.le} onChange={(e) => doi({ le: Number(e.target.value) })}><option value={0}>1 m²</option><option value={1}>0,1 m²</option><option value={2}>0,01 m²</option></select></label>
          </div>
          <label>Đơn vị<input value={m.donVi} onChange={(e) => doi({ donVi: e.target.value })} /></label>
          <div className="luoi-2 nho"><label>Người lập<input value={m.nguoiLap} onChange={(e) => doi({ nguoiLap: e.target.value })} /></label><label>Người kiểm tra<input value={m.nguoiKiem} onChange={(e) => doi({ nguoiKiem: e.target.value })} /></label></div>
        </fieldset>
      </div>
      {cho && kq && (
        <div className="bang-khoi-phuc" role="alert" data-hs-trung={cho.trung.length}>
          Thư mục {cho.tm.ten} đã có {cho.trung.length} tệp cùng tên: {cho.trung.slice(0, 4).join(", ")}{cho.trung.length > 4 ? "…" : ""}
          <button onClick={() => void ghiThuMuc(cho.tm, kq.tep, true).catch((e) => datLoi(thongDiepLoi(e))).finally(() => datDang(""))} disabled={!!dang}>Thay {cho.trung.length} tệp</button>
          <button onClick={() => datCho(null)}>Không ghi</button>
        </div>
      )}
      {kq && (
        <table className="bang" data-hs-kq={kq.tep.length}>
          <thead><tr><th>Tài liệu</th><th>Tệp</th><th>Kết quả</th><th>Ghi chú</th></tr></thead>
          <tbody>{kq.muc.map((x) => <tr key={x.ma} data-hs-dong={x.ma} data-tt={x.trangThai}><td>{TAI_LIEU[x.ma]}</td><td>{x.tep || "–"}</td><td className={x.trangThai === "loi" ? "loi" : x.trangThai === "bo-qua" ? "canh-bao" : ""}>{TEN_TT[x.trangThai]}</td><td style={{ whiteSpace: "normal" }}>{x.ghiChu}</td></tr>)}</tbody>
        </table>
      )}
    </Hop>
  );
}
