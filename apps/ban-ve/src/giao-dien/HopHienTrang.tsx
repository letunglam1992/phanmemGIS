/** Hộp "Hiện trạng dự án": chọn ranh, chọn bản đồ đối chiếu → bảng diện tích theo loại, theo xã; xuất Word, Excel; đưa kết quả lên bản đồ. */
import { chuKhacHe } from "../loi/bang-thuoc-tinh";
import { chuDienTich } from "../loi/cai-dat";
import { useEffect, useMemo, useState } from "react";
import { goiNen, huyViecNen } from "../nen/may-nen";
import type { ChonNguon, RanhVao } from "../nen/hien-trang-nen";
import type { KetQuaHienTrang, KetQuaNguon } from "../loi/phan-tich/hien-trang";
import { chuDeCua, lopCuaGoi, type ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { loaiHangLoat, luuY, VI_TRI, xuatHienTrangWord, type ThongTinHT } from "../loi/xuat/bao-cao-hien-trang";
import { chuoiProj, laHeDiaLy, tenHe, type HeToaDo } from "../loi/he-toa-do";
import { khungBao, moiToaDo, taoLop, type DoiTuong, type DuAn, type LopDuLieu } from "../loi/kieu";
import { duongThanhVung } from "../loi/phan-tich/xu-ly";
import { tenCot } from "../loi/ten-cot";
import type { MauBaoCao } from "../loi/xuat/mau-so";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { DUOI_NIEM } from "../loi/niem-phong";
import type { VaoHienTrang } from "../nen/niem-phong-nen";
import { taiXuong } from "../tai-xuong";
import { anhViTri, lopVien, veAnhBanDo } from "./anh-ban-do";
import { HopMauBaoCao } from "./HopMauBaoCao";
import type { DoiTuongChon } from "./BanDo2D";
import { taiRanh } from "./ranh-xa";
import { docCacGoiRung } from "./kho-rung";
import { BienDong } from "./BienDong";
import { Hop } from "./Hop";

export const f = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const tenTep = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80);

/** Lớp mảnh kết quả, tô theo loại. */
export function lopManh(n: KetQuaNguon, ten: string, he: HeToaDo, thuTu: number): LopDuLieu {
  const l = taoLop(ten, "ket-qua", he, n.manh, thuTu);
  l.kieu = { ...l.kieu, netDay: 1, doDucNen: 0.55, hienNhan: false, mau: "#9e9e9e", mauTheo: { truong: "loai", bang: Object.fromEntries(n.nhom.map((x) => [x.nhan, x.mau])) } };
  return l;
}

/** Bản đồ một nguồn trong ranh. */
export async function anhNguon(n: KetQuaNguon, ranh: DoiTuong[], he: HeToaDo) {
  const pv = khungBao(ranh.flatMap((d) => [...moiToaDo(d)]))!;
  return { ma: n.ma, ...(await veAnhBanDo([lopManh(n, n.ten, he, 0), lopVien(ranh, he)], pv, he)) };
}

export function HopHienTrang({ duAn, lopChon, chon, bao, onThemLop, onDong }: {
  duAn: DuAn; lopChon: string | null; chon: DoiTuongChon | null;
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string): void; onDong(): void;
}) {
  const dsRanh = useMemo(() => duAn.lop.filter((l) => !l.anh && l.he && l.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong") && (!l.tenTep?.startsWith("rung-xa:") || l.tenTep.endsWith(":ranh"))), [duAn.lop]);
  const [ranhId, datRanhId] = useState(() => dsRanh.find((l) => l.id === lopChon)?.id ?? dsRanh[0]?.id ?? "");
  const [chiChon, datChiChon] = useState(!!chon && dsRanh.some((l) => l.id === chon.lopId));
  const [ten, datTen] = useState(duAn.ten === "Dự án mới" ? "" : duAn.ten);
  const [goi, datGoi] = useState<ChiMucGoiRung[] | null>(null);
  const [tat, datTat] = useState<Record<string, boolean>>({});
  const [truong, datTruong] = useState<Record<string, string>>({});
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [kq, datKq] = useState<{ kq: KetQuaHienTrang; tt: ThongTinHT; ranh: DoiTuong[] } | null>(null);
  /** gop: cả lớp là một dự án; tung: mỗi đối tượng (hoặc mỗi giá trị của một trường) một dự án; lop: mỗi lớp ranh một dự án */
  const [cach, datCach] = useState<"gop" | "tung" | "lop">("gop");
  const [truongTen, datTruongTen] = useState("");
  const [boLop, datBoLop] = useState<Record<string, boolean>>({});
  const [loat, datLoat] = useState<{ kq: KetQuaHienTrang[]; ranh: DoiTuong[][]; tt: ThongTinHT } | null>(null);
  const [xemNguon, datXemNguon] = useState("");
  useEffect(() => void docCacGoiRung().then(datGoi).catch(() => datGoi([])), []);
  const ranh = dsRanh.find((l) => l.id === ranhId);
  const dungChon = cach === "gop" && chiChon && chon?.lopId === ranhId;
  const he = duAn.heLamViec && !laHeDiaLy(duAn.heLamViec) ? duAn.heLamViec : ranh?.he && !laHeDiaLy(ranh.he) ? ranh.he : null;
  const lopKhac = duAn.lop.filter((l) => l.id !== ranhId && l.he && !l.anh && !l.tenTep?.startsWith("rung-xa:") && l.doiTuong.some((d) => d.loai === "vung"));
  const nguonGoi = (goi ?? []).flatMap((g) => lopCuaGoi(g).filter((l) => !l.hinh).map((l) => ({ khoa: `${chuDeCua(g)}:${l.ma}`, g, l })));
  const bat = (k: string, macDinh: boolean) => !(tat[k] ?? !macDinh);

  const chay = async () => {
    if (!ranh || !he) return;
    const vungCua = (l: LopDuLieu, dt: DoiTuong[]) => duongThanhVung(dt, laHeDiaLy(l.he!) ? 1e-7 : 0.01).doiTuong.filter((d) => d.loai === "vung");
    const ds = vungCua(ranh, dungChon ? ranh.doiTuong.filter((d) => d.id === chon!.dtId) : ranh.doiTuong);
    const vao: RanhVao[] = [];
    if (cach === "gop") vao.push({ ten: ten.trim() || ranh.ten, doiTuong: ds, he: ranh.he! });
    else if (cach === "lop") for (const l of dsRanh) { const v = boLop[l.id] ? [] : vungCua(l, l.doiTuong); if (v.length) vao.push({ ten: l.ten, doiTuong: v, he: l.he! }); }
    else {
      const nhom = new Map<string, DoiTuong[]>();
      ds.forEach((d, i) => {
        const t = String((truongTen ? d.thuocTinh[truongTen] : d.nhan) ?? "").trim(), k = t || `Đối tượng ${i + 1}`;
        // theo nhãn: mỗi đối tượng một dự án, trùng tên thì đánh số; theo trường: cùng giá trị là cùng dự án
        let q = k;
        if (!truongTen) for (let n = 2; nhom.has(q); n++) q = `${k} (${n})`;
        (nhom.get(q) ?? nhom.set(q, []).get(q)!).push(d);
      });
      for (const [k, v] of nhom) vao.push({ ten: k, doiTuong: v, he: ranh.he! });
    }
    if (!vao.length || !vao[0]!.doiTuong.length) return datLoi("Ranh đã chọn không có vùng khép kín nào. Vẽ hoặc đổi đường khép kín thành vùng trước.");
    const nguon: ChonNguon[] = [
      ...nguonGoi.filter((n) => bat(n.khoa, !n.l.macDinhTat)).map((n): ChonNguon => ({ loai: "goi", chuDe: chuDeCua(n.g), ma: n.l.ma })),
      ...lopKhac.filter((l) => bat(`lop:${l.id}`, false)).map((lop): ChonNguon => ({ loai: "lop", lop, truong: truong[lop.id] ?? lop.kieu.mauTheo?.truong ?? "" })),
    ];
    if (!nguon.length) return datLoi("Chọn ít nhất một bản đồ để đối chiếu.");
    datLoi(null);
    datDang(vao.length > 1 ? `Đang đối chiếu ${vao.length} dự án…` : "Đang đọc dữ liệu các xã liên quan và tính diện tích…");
    try {
      const xa = (await taiRanh()).map((x) => ({ ten: x.ten, vung: x.vung }));
      const r = await goiNen("hienTrang", [vao, ranh.he!, he, nguon, xa]);
      datVaoGan({ ranh: vao, heRanh: ranh.he!, he, chon: nguon, ranhXa: xa });
      const { doiHeDoiTuong } = await import("../loi/phan-tich/chuan-bi");
      const veHe = vao.map((v) => (chuoiProj(v.he!) === chuoiProj(he) ? v.doiTuong : doiHeDoiTuong(v.doiTuong, v.he!, he)));
      const tt: ThongTinHT = { he, luc: new Date(), nguonRanh: cach === "lop" ? `${vao.length} lớp ranh của dự án "${duAn.ten}"` : `lớp "${ranh.ten}"${ranh.tenTep ? ` (tệp ${ranh.tenTep})` : ""}${dungChon && cach === "gop" ? ", đối tượng đang chọn" : ""}` };
      if (cach === "gop") datKq({ kq: r[0]!, ranh: veHe[0]!, tt });
      else datLoat({ kq: r, ranh: veHe, tt }), datXemNguon(r.find((k) => !k.loi)?.nguon[0]?.ma ?? "");
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  /** Số liệu vào của lần tính gần nhất, để niêm phong. */
  const [vaoGan, datVaoGan] = useState<VaoHienTrang | null>(null);
  const niem = async (ds: KetQuaHienTrang[], tt: ThongTinHT, dat: (ma: string) => void) => {
    datLoi(null);
    datDang("Đang gói số liệu và tính lại để kiểm tra…");
    try {
      const t = ds.length > 1 ? duAn.ten : ds[0]!.ten, r = await goiNen("niemHienTrang", [vaoGan!, ds, { ten: t, phanMem: `GIS Sơn La ${__PHIEN_BAN__}`, nguonRanh: tt.nguonRanh }]);
      const noi = await taiXuong(r.u8, `Hien-trang_${tenTep(t)}_niem-phong.${DUOI_NIEM}`);
      if (noi) dat(r.ma), bao("thong-tin", `Đã niêm phong số liệu, mã ${r.ma}. Báo cáo xuất từ giờ sẽ in mã này: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const nutNiem = (f: () => void) => <button onClick={f} disabled={!!dang} data-nut="niem-phong" title="Lưu ranh, bản đồ quanh ranh, tham số và kết quả thành một tệp; ai mở tệp cũng tính lại được đúng số này. Nên làm trước khi xuất báo cáo để báo cáo in kèm mã">Niêm phong số liệu</button>;
  const [moMau, datMoMau] = useState(false);
  const xuat = async (loai: "docx" | "xlsx", mau: MauBaoCao | null = null) => {
    if (!kq) return;
    datLoi(null);
    datDang(loai === "docx" ? "Đang vẽ bản đồ và ghi tệp Word…" : "Đang ghi tệp Excel…");
    try {
      let u8: Uint8Array;
      if (loai === "xlsx") u8 = await goiNen("hienTrangExcel", [kq.kq, kq.tt]);
      else {
        const anh = [], vt = await anhViTri(kq.ranh, kq.tt.he);
        if (vt) anh.push({ ma: VI_TRI, ...vt });
        for (const n of kq.kq.nguon) if (n.manh.length) anh.push(await anhNguon(n, kq.ranh, kq.tt.he));
        u8 = xuatHienTrangWord(kq.kq, kq.tt, anh, mau);
      }
      const noi = await taiXuong(u8, `Hien-trang_${tenTep(kq.kq.ten)}.${loai}`, loai === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (noi) bao("thong-tin", `Đã xuất báo cáo hiện trạng: ${noi}`), datMoMau(false);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const themLop = () => {
    if (!kq) return;
    const ds = kq.kq.nguon.filter((n) => n.manh.length).map((n, i) => {
      const l = lopManh(n, `${n.ten} trong ranh ${kq.kq.ten}`, kq.tt.he, duAn.lop.length + i);
      l.canhBao = [`Phần nằm trong ranh "${kq.kq.ten}", cắt từ ${n.moTa}`];
      return l;
    });
    if (!ds.length) return datLoi("Không có mảnh nào để đưa lên bản đồ.");
    onThemLop(ds, `Hiện trạng ${kq.kq.ten}: ${ds.length} lớp`);
    onDong();
  };

  if (!dsRanh.length || !he)
    return (
      <Hop tieuDe="Hiện trạng dự án" onDong={onDong} rong={560} chan={<button onClick={onDong}>Đóng</button>}>
        <p>{dsRanh.length ? <>Tính diện tích cần hệ phẳng (mét): chọn <b>Hệ làm việc của dự án</b> là VN-2000 hoặc UTM rồi mở lại.</> : "Chưa có lớp ranh nào (vùng, hoặc đường khép kín) đã khai báo hệ tọa độ. Mở tệp ranh dự án, nhập tọa độ hoặc vẽ ranh trước."}</p>
      </Hop>
    );
  if (kq && moMau) return <HopMauBaoCao ten={kq.kq.ten} dang={dang} loi={loi} onXuat={(m) => void xuat("docx", m)} onDong={() => dang || (datMoMau(false), datLoi(null))} />;
  if (kq)
    return (
      <Hop tieuDe={`Hiện trạng: ${kq.kq.ten}`} rong={940} onDong={() => (dang && huyViecNen(), onDong())}
        chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={() => datKq(null)} disabled={!!dang}>{loat ? "Về bảng tổng hợp" : "Chọn lại"}</button>{!loat && nutNiem(() => void niem([kq.kq], kq.tt, (maNiem) => datKq({ ...kq, tt: { ...kq.tt, maNiem } })))}<button onClick={themLop} disabled={!!dang} data-nut="ht-them-lop">Đưa kết quả lên bản đồ</button><button onClick={() => void xuat("xlsx")} disabled={!!dang} data-nut="ht-excel">Xuất Excel</button><button className="chinh" onClick={() => datMoMau(true)} disabled={!!dang} data-nut="ht-word">Xuất Word…</button></>}>
        <div data-ket-qua-ht>
          <p>Diện tích theo ranh: <b data-dt-ranh={kq.kq.dienTich}>{chuDienTich(kq.kq.dienTich)}</b>, {kq.kq.soVung} vùng. {kq.kq.xa.length ? `Thuộc: ${kq.kq.xa.map((x) => `${x.ten} ${f(x.dienTich / 1e4, 4)} ha`).join("; ")}.` : "Không giao xã, phường nào trong ranh 75 xã."}</p>
          {kq.kq.nguon.map((n) => (
            <section key={n.ma} data-nguon-ht={n.ma}>
              <h3>{n.ten}</h3>
              {!n.nhom.length ? <p className="tt">Bản đồ này không có dữ liệu trong ranh.</p> : (
                <table className="bang bang-ht">
                  <thead><tr><th>Loại</th><th>Số lô</th><th>Diện tích (m²)</th><th>Diện tích (ha)</th><th>Tỷ lệ</th></tr></thead>
                  <tbody>
                    {n.nhom.map((x) => <tr key={x.khoa}><td><span className="o-mau" style={x.mau === "none" ? { background: "transparent", border: "1px solid #999" } : { background: x.mau }} /> {x.nhan}</td><td>{f(x.soLo, 0)}</td><td>{f(x.dienTich, 1)}</td><td>{f(x.dienTich / 1e4, 4)}</td><td>{f((x.dienTich / kq.kq.dienTich) * 100, 2)}%</td></tr>)}
                    {n.khong > 0.05 && <tr><td>Không có dữ liệu trên bản đồ này</td><td /><td>{f(n.khong, 1)}</td><td>{f(n.khong / 1e4, 4)}</td><td>{f((n.khong / kq.kq.dienTich) * 100, 2)}%</td></tr>}
                  </tbody>
                </table>
              )}
              {n.chong > 0.05 && <p className="tt">Các lô của bản đồ này chồng nhau {f(n.chong, 1)} m² trong ranh, nên cộng các dòng lớn hơn diện tích ranh.</p>}
            </section>
          ))}
          <BienDong kq={kq.kq} tt={kq.tt} khoa={!!dang} datDang={datDang} datLoi={datLoi} bao={bao} onThemLop={(ds, moTa) => (onThemLop(ds, moTa), onDong())} />
          <h3>Lưu ý</h3>
          {luuY(kq.kq, kq.tt).map((s) => <p key={s} className="tt">{s}</p>)}
        </div>
      </Hop>
    );
  if (loat) {
    const ok = loat.kq.filter((k) => !k.loi), loai = loaiHangLoat(ok, xemNguon), cua = (k: KetQuaHienTrang) => k.nguon.find((n) => n.ma === xemNguon);
    const xuatLoat = async () => {
      datLoi(null);
      datDang("Đang ghi tệp Excel…");
      try {
        const noi = await taiXuong(await goiNen("hangLoatExcel", [loat.kq, loat.tt]), `Doi-chieu-${loat.kq.length}-du-an_${tenTep(duAn.ten)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        if (noi) bao("thong-tin", `Đã xuất bảng đối chiếu ${loat.kq.length} dự án: ${noi}`);
      } catch (e) {
        datLoi(thongDiepLoi(e));
      } finally {
        datDang(null);
      }
    };
    return (
      <Hop tieuDe={`Đối chiếu ${loat.kq.length} dự án`} rong={1100} onDong={() => (dang && huyViecNen(), onDong())}
        chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={() => datLoat(null)} disabled={!!dang}>Chọn lại</button>{nutNiem(() => void niem(loat.kq, loat.tt, (maNiem) => datLoat({ ...loat, tt: { ...loat.tt, maNiem } })))}<button className="chinh" onClick={() => void xuatLoat()} disabled={!!dang || !ok.length} data-nut="loat-excel">Xuất Excel tổng hợp</button></>}>
        <div data-ket-qua-loat>
          <label>Xem theo bản đồ<select value={xemNguon} onChange={(e) => datXemNguon(e.target.value)} data-truong="loat-nguon">{(ok[0]?.nguon ?? []).map((n) => <option key={n.ma} value={n.ma}>{n.ten}</option>)}</select></label>
          <div className="cuon-ngang">
            <table className="bang bang-ht">
              <thead><tr><th>Dự án</th><th>Diện tích (ha)</th>{loai.map((l) => <th key={l.khoa}><span className="o-mau" style={{ background: l.mau === "none" ? "transparent" : l.mau }} /> {l.nhan}</th>)}<th>Không có dữ liệu</th><th /></tr></thead>
              <tbody>
                {loat.kq.map((k, i) => <tr key={i} data-du-an={k.ten}><td>{k.ten}<br /><small className="tt">{k.xa.map((x) => x.ten).join("; ")}</small></td>{k.loi ? <td colSpan={loai.length + 3} className="loi">{k.loi}</td> : <>
                  <td>{f(k.dienTich / 1e4, 4)}</td>
                  {loai.map((l) => { const g = cua(k)?.nhom.find((x) => x.khoa === l.khoa); return <td key={l.khoa}>{g ? f(g.dienTich / 1e4, 4) : ""}</td>; })}
                  <td>{(cua(k)?.khong ?? 0) > 0.05 ? f(cua(k)!.khong / 1e4, 4) : ""}</td>
                  <td><button className="nho" disabled={!!dang} onClick={() => datKq({ kq: k, ranh: loat.ranh[i]!, tt: loat.tt })} data-nut="loat-xem">Xem riêng</button></td></>}</tr>)}
                <tr><td><b>Cộng</b></td><td><b>{f(ok.reduce((s, k) => s + k.dienTich, 0) / 1e4, 4)}</b></td>{loai.map((l) => <td key={l.khoa}><b>{f(l.tong / 1e4, 4)}</b></td>)}<td><b>{f(ok.reduce((s, k) => s + (cua(k)?.khong ?? 0), 0) / 1e4, 4)}</b></td><td /></tr>
              </tbody>
            </table>
          </div>
          <p className="tt">Mỗi dự án tính riêng; các dự án chồng nhau thì phần chồng có mặt ở từng dự án. "Xem riêng" mở báo cáo của một dự án để xuất Word, Excel hoặc đưa lên bản đồ.</p>
        </div>
      </Hop>
    );
  }
  return (
    <Hop tieuDe="Hiện trạng dự án" rong={760} onDong={() => (dang && huyViecNen(), onDong())}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={() => (dang ? huyViecNen() : onDong())}>{dang ? "Dừng" : "Đóng"}</button><button className="chinh" onClick={() => void chay()} disabled={!!dang || goi === null} data-nut="ht-chay">Đối chiếu</button></>}>
      <div className="luoi-2">
        <label>Lớp ranh dự án<select value={ranhId} onChange={(e) => datRanhId(e.target.value)} data-truong="ht-ranh">{dsRanh.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length})</option>)}</select></label>
        {cach === "tung" ? <label>Tên từng dự án lấy từ<select value={truongTen} onChange={(e) => datTruongTen(e.target.value)} data-truong="ht-truong-ten"><option value="">nhãn của đối tượng</option>{[...new Set((ranh?.doiTuong ?? []).slice(0, 2000).flatMap((d) => Object.keys(d.thuocTinh)))].map((c) => <option key={c} value={c}>cột {tenCot(c)}</option>)}</select></label>
          : <label>Tên dự án ghi trong báo cáo<input value={cach === "lop" ? "" : ten} disabled={cach === "lop"} onChange={(e) => datTen(e.target.value)} placeholder={cach === "lop" ? "theo tên từng lớp" : ranh?.ten} data-truong="ht-ten" /></label>}
      </div>
      <div className="hang-nut" role="radiogroup" aria-label="Cách tính">
        {([["gop", "Một dự án"], ["tung", "Mỗi đối tượng trong lớp là một dự án"], ...(dsRanh.length > 1 ? [["lop", "Mỗi lớp ranh là một dự án"]] : [])] as ["gop" | "tung" | "lop", string][]).map(([k, t]) => <label key={k} className="chk"><input type="radio" name="ht-cach" checked={cach === k} onChange={() => datCach(k)} data-cach={k} /> {t}</label>)}
      </div>
      {cach === "lop" && <fieldset><legend>Lớp ranh đưa vào</legend>{dsRanh.map((l) => <label key={l.id} className="chk"><input type="checkbox" checked={!boLop[l.id]} onChange={(e) => datBoLop({ ...boLop, [l.id]: !e.target.checked })} /> {l.ten} ({l.doiTuong.length})</label>)}</fieldset>}
      {cach === "tung" && truongTen && <p className="tt">Các đối tượng có cùng giá trị ở cột {tenCot(truongTen)} được gộp thành một dự án.</p>}
      {cach === "gop" && chon?.lopId === ranhId && <label className="chk"><input type="checkbox" checked={chiChon} onChange={(e) => datChiChon(e.target.checked)} data-truong="ht-chi-chon" /> Chỉ lấy đối tượng đang chọn trên bản đồ</label>}
      {cach === "gop" && !dungChon && (ranh?.doiTuong.length ?? 0) > 1 && <p className="tt">Lớp ranh có {ranh!.doiTuong.length} đối tượng: tất cả được gộp thành một khu vực.</p>}
      <fieldset>
        <legend>Bản đồ để đối chiếu</legend>
        {goi === null && <span className="tt">Đang đọc các gói trong máy…</span>}
        {goi?.length === 0 && <p className="tt">Chưa nạp gói bản đồ theo xã nào trong máy. Mở "Bản đồ theo xã" để nạp gói 3 loại rừng, hiện trạng rừng, quy hoạch tỉnh.</p>}
        {nguonGoi.map((n) => <label key={n.khoa} className="chk"><input type="checkbox" checked={bat(n.khoa, !n.l.macDinhTat)} onChange={(e) => datTat({ ...tat, [n.khoa]: !e.target.checked })} data-nguon={n.khoa} /> {n.l.ten} <small className="tt">— gói lập {n.g.ngayTao.slice(0, 10).split("-").reverse().join("/")}</small></label>)}
        {lopKhac.map((l) => {
          const cot = [...new Set(l.doiTuong.slice(0, 2000).flatMap((d) => Object.keys(d.thuocTinh)))];
          return (
            <div key={l.id} className="hang-nut">
              <label className="chk"><input type="checkbox" checked={bat(`lop:${l.id}`, false)} onChange={(e) => datTat({ ...tat, [`lop:${l.id}`]: !e.target.checked })} data-nguon={`lop:${l.ten}`} /> Lớp {l.ten}</label>
              {bat(`lop:${l.id}`, false) && <label className="ngang">phân loại theo <select value={truong[l.id] ?? l.kieu.mauTheo?.truong ?? ""} onChange={(e) => datTruong({ ...truong, [l.id]: e.target.value })} data-truong="ht-truong"><option value="">(không phân loại)</option>{cot.map((c) => <option key={c} value={c}>{tenCot(c)}</option>)}</select></label>}
            </div>
          );
        })}
      </fieldset>
      <p className="tt">Tính trên {tenHe(he)}.{chuKhacHe(ranh ? [ranh] : [], he)} Kết quả chỉ nêu số liệu đo trên bản đồ và nguồn dữ liệu, không kết luận pháp lý.</p>
    </Hop>
  );
}
