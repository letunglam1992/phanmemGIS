/** Bảng dưới bản đồ: tọa độ (sửa được) của lớp đang chọn, thuộc tính đối tượng, kết quả kiểm tra chồng lấn, nhật ký. */
import { tenCot } from "../loi/ten-cot";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { Fragment, useEffect, useMemo, useState } from "react";
import type { DoiTuongChon } from "./BanDo2D";
import type { ThaoTacBang } from "./sua-dinh-ban-do";
import type { PhienPhanTich } from "./HopChongLan";
import { docSo } from "../loi/nhap/bang";
import { laHeDiaLy, tenHe } from "../loi/he-toa-do";
import { MUC_DO, TEN_KET_QUA, type KetQuaChongLan, type LoaiKetQua } from "../loi/phan-tich/chong-lan";
import { xuatBangToaDo, xuatBaoCaoExcel, xuatBaoCaoPdf } from "../loi/xuat/bao-cao";
import { cacPhanVung, doiVanh, taoId, vanhCua, type DoiTuong, type DuAn, type LopDuLieu } from "../loi/kieu";
import { TabBang } from "./TabBang";
import { TabLoiHinh } from "./TabLoiHinh";
import type { PhienKiemTra } from "./HopPhanTich";
import { doDoiTuong, heDo } from "../loi/bang-thuoc-tinh";
import type { DongNhatKy } from "../loi/du-an";
import { chuDienTich } from "../loi/cai-dat";
import { taiXuong } from "../tai-xuong";

export type Tab = "toa-do" | "du-lieu" | "thuoc-tinh" | "ket-qua" | "loi-hinh" | "nhat-ky";

interface Props {
  duAn: DuAn;
  lop: LopDuLieu | null;
  chon: DoiTuongChon | null;
  phien: PhienPhanTich | null;
  kqChon: string | null;
  kiemTra: PhienKiemTra | null;
  onChonLoi(i: number): void;
  loiChon: number | null;
  onThemLop(ds: LopDuLieu[], moTa: string): void;
  tab: Tab;
  onTab(t: Tab): void;
  an: boolean;
  onAn(): void;
  nhatKy: DongNhatKy[];
  onBaoLoi(): void;
  /** Thêm, xóa đỉnh từ bảng tọa độ; false = bị từ chối (đã báo lý do). */
  onSuaDinh(t: ThaoTacBang): boolean;
  giuRanh: boolean;
  onGiuRanh(b: boolean): void;
  suaLop(id: string, moTa: string, f: (l: LopDuLieu) => LopDuLieu): void;
  onChonDoiTuong(c: DoiTuongChon): void;
  onChonKetQua(k: KetQuaChongLan): void;
  onXoaKetQua(): void;
  chupBanDo(): Promise<Uint8Array>;
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void;
}

const TRANG = 300;
const so = (v: number | undefined, d = 2) => (v === undefined ? "" : v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }));
const TEN_LOAI = { diem: "Điểm", duong: "Đường", vung: "Vùng", chu: "Chữ" } as const;
const tenTep = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "_");

export function BangDuoi(p: Props) {
  const tabs: [Tab, string][] = [
    ["toa-do", `Bảng tọa độ${p.lop ? ` — ${p.lop.ten}` : ""}`],
    ["du-lieu", "Bảng dữ liệu"],
    ["thuoc-tinh", "Đối tượng đang chọn"],
    ["ket-qua", `Chồng lấn${p.phien ? ` (${p.phien.ketQua.length})` : ""}`],
    ["loi-hinh", `Lỗi hình học${p.kiemTra ? ` (${p.kiemTra.loi.length})` : ""}`],
    ["nhat-ky", `Nhật ký (${p.nhatKy.length})`],
  ];
  return (
    <section className={`bang-duoi${p.an ? " an" : ""}`}>
      <div className="the-tab" role="tablist">
        {tabs.map(([k, t]) => (
          <button key={k} role="tab" aria-selected={p.tab === k} className={p.tab === k ? "chon" : ""} onClick={() => p.onTab(k)} data-tab={k}>{t}</button>
        ))}
        <span className="gian" />
        <button className="nho" onClick={p.onAn} title={p.an ? "Mở bảng" : "Thu gọn bảng"}>{p.an ? "▲" : "▼"}</button>
      </div>
      {!p.an && (
        <div className="noi-dung-tab">
          {p.tab === "toa-do" && <TabToaDo {...p} />}
          {p.tab === "du-lieu" && <TabBang {...p} />}
          {p.tab === "loi-hinh" && <TabLoiHinh {...p} />}
          {p.tab === "thuoc-tinh" && <TabThuocTinh {...p} />}
          {p.tab === "ket-qua" && <TabKetQua {...p} />}
          {p.tab === "nhat-ky" && (
            <><button className="nho" onClick={p.onBaoLoi} data-nut="nk-bao-loi">Báo lỗi phần mềm…</button>
            <table className="bang">
              <thead><tr><th>Thời gian</th><th>Mức</th><th>Nội dung</th></tr></thead>
              <tbody>{p.nhatKy.map((n, i) => <tr key={i} className={n.muc}><td>{new Date(n.thoiGian).toLocaleTimeString("vi-VN")}</td><td>{{ "thong-tin": "Thông tin", "canh-bao": "Cảnh báo", loi: "Lỗi" }[n.muc]}</td><td>{n.noiDung}</td></tr>)}</tbody>
            </table>
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** Ghi chú vành theo thứ tự `vanhCua`: "" (vành ngoài duy nhất), " (phần 2)", " (lỗ 1)", " (phần 2, lỗ 1)". */
const tenVanh = (d: DoiTuong): string[] => {
  const phan = cacPhanVung(d), nhieu = phan.length > 1;
  return phan.flatMap((p, i) => [nhieu ? ` (phần ${i + 1})` : "", ...(p.lo ?? []).map((_, j) => (nhieu ? ` (phần ${i + 1}, lỗ ${j + 1})` : ` (lỗ ${j + 1})`))]);
};

function TabToaDo({ lop, chon, suaLop, onSuaDinh, giuRanh, onGiuRanh, onChonDoiTuong, bao }: Props) {
  const [trangChon, datTrang] = useState(0);
  const [moi, datMoi] = useState({ ten: "", x: "", y: "" });
  /** Đang chèn đỉnh sau đỉnh nào (khóa dòng) và hai số đang gõ. */
  const [chen, datChen] = useState<{ khoa: string; x: string; y: string } | null>(null);
  useEffect(() => datChen(null), [lop?.id]);
  const dong = useMemo(() => {
    const ds: { d: DoiTuong; iDt: number; vanh: number; ten: string; dinh: number; x: number; y: number }[] = [];
    lop?.doiTuong.forEach((d, iDt) => {
      const ten = tenVanh(d);
      vanhCua(d).forEach((v, k) => v.forEach(([x, y], dinh) => ds.push({ d, iDt, vanh: k, ten: ten[k]!, dinh, x, y })));
    });
    return ds;
  }, [lop]);
  if (!lop) return <div className="trong tt">Chọn một lớp ở bảng bên trái để xem tọa độ.</div>;
  if (lop.anh) return <div className="trong tt">Lớp ảnh — tham số nắn: {lop.anh.affine.map((v) => v.toPrecision(10)).join("; ")}. {lop.canhBao[0]}</div>;
  const dia = lop.he ? laHeDiaLy(lop.he) : false;
  const tp = dia ? 9 : 3;
  const soTrang = Math.max(1, Math.ceil(dong.length / TRANG));
  const trang = Math.min(trangChon, soTrang - 1); // đổi sang lớp ít đỉnh hơn: không đứng ở trang không còn
  /** Chỉ ghi khi người dùng thật sự gõ khác: ô hiện số đã làm tròn, rời ô mà ghi lại sẽ làm tròn mất tọa độ gốc. */
  const roi = (o: HTMLInputElement, iDt: number, vanh: number, dinh: number, truc: 0 | 1, cu: number) => {
    if (o.value.trim() === o.defaultValue) return;
    if (docSo(o.value) === null) {
      bao("canh-bao", `"${o.value}" không phải số — giữ nguyên ${cu}.`);
      o.value = o.defaultValue;
      return;
    }
    sua(iDt, vanh, dinh, truc, o.value, cu);
  };
  const sua = (iDt: number, vanh: number, dinh: number, truc: 0 | 1, s: string, cu: number) => {
    const v = docSo(s);
    if (v === null) return bao("canh-bao", `"${s}" không phải số — giữ nguyên ${cu}.`);
    if (v === cu) return;
    suaLop(lop.id, `Sửa tọa độ ${truc === 1 ? (dia ? "vĩ độ" : "X") : dia ? "kinh độ" : "Y"} đối tượng ${iDt + 1}, đỉnh ${dinh + 1}: ${cu} → ${v}`, (l) => ({
      ...l,
      doiTuong: l.doiTuong.map((d, i) => {
        if (i !== iDt) return d;
        const doi = (ds: [number, number][]) => ds.map((t, j): [number, number] => (j === dinh ? (truc === 0 ? [v, t[1]] : [t[0], v]) : t));
        return doiVanh(d, (r, k) => (k === vanh ? doi(r) : r));
      }),
    }));
  };
  const chenDinh = (r: { d: DoiTuong; vanh: number; dinh: number }) => {
    const [x, y] = [docSo(chen!.x), docSo(chen!.y)];
    if (x === null || y === null) return bao("canh-bao", `Nhập đủ hai số ${dia ? "vĩ độ và kinh độ" : "X (Bắc) và Y (Đông)"} của đỉnh mới.`);
    if (onSuaDinh({ kieu: "them-sau", vanh: r.vanh, dinh: r.dinh, moi: [y, x], lopId: lop.id, dtIds: [r.d.id] })) datChen(null);
  };
  const coDinh = lop.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong");
  const themDiem = () => {
    const [x, y] = [docSo(moi.x), docSo(moi.y)];
    if (x === null || y === null) return bao("canh-bao", "Nhập đủ hai số X (Bắc) và Y (Đông).");
    suaLop(lop.id, `Thêm điểm ${moi.ten || ""} (${x}; ${y})`, (l) => ({ ...l, doiTuong: [...l.doiTuong, { id: taoId(), loai: "diem", toaDo: [dia ? [y, x] : [y, x]], nhan: moi.ten || undefined, thuocTinh: { ten: moi.ten, nguon: "nhập tay" } }] }));
    datMoi({ ten: "", x: "", y: "" });
  };
  const xoaDt = (d: DoiTuong) => suaLop(lop.id, `Xóa đối tượng "${d.nhan ?? d.id}" khỏi lớp "${lop.ten}"`, (l) => ({ ...l, doiTuong: l.doiTuong.filter((x) => x.id !== d.id) }));
  const xuat = async () => {
    try {
      const noi = await taiXuong(await xuatBangToaDo([lop], tp), `${tenTep(lop.ten)}_toa-do.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (noi) bao("thong-tin", `Đã xuất bảng tọa độ: ${noi}`);
    } catch (e) {
      bao("loi", `Xuất Excel không thành công: ${thongDiepLoi(e)}`);
    }
  };
  return (
    <>
      <div className="thanh-nho">
        <span className="tt">{lop.doiTuong.length} đối tượng · {dong.length} đỉnh · {tenHe(lop.he)} · {dia ? "kinh/vĩ độ" : "X = Bắc, Y = Đông (m)"}</span>
        <span className="gian" />
        {soTrang > 1 && (
          <>
            <button className="nho" disabled={trang === 0} onClick={() => datTrang(trang - 1)}>‹</button>
            <span>Trang {trang + 1}/{soTrang}</span>
            <button className="nho" disabled={trang >= soTrang - 1} onClick={() => datTrang(trang + 1)}>›</button>
          </>
        )}
        {coDinh && <label className="chk" title="Bật: thêm, xóa đỉnh ở cả thửa bên có chung ranh, để hai thửa vẫn khít. Tắt: chỉ đổi thửa của dòng đó."><input type="checkbox" checked={giuRanh} onChange={(e) => onGiuRanh(e.target.checked)} data-chk="giu-ranh-bang" /> Thêm, xóa đỉnh giữ ranh chung</label>}
        <button className="nho" onClick={() => void xuat()} data-nut="xuat-bang">Xuất Excel</button>
      </div>
      <table className="bang">
        <thead><tr><th>#</th><th>Đối tượng</th><th>Loại</th><th>Đỉnh</th><th>{dia ? "Vĩ độ" : "X (Bắc)"}</th><th>{dia ? "Kinh độ" : "Y (Đông)"}</th><th /></tr></thead>
        <tbody>
          {dong.slice(trang * TRANG, (trang + 1) * TRANG).map((r, i) => {
            const laChon = chon?.dtId === r.d.id, suaDuoc = r.d.loai === "vung" || r.d.loai === "duong", khoa = `${r.d.id}-${r.vanh}-${r.dinh}`;
            return (
              <Fragment key={`${khoa}-${r.x}-${r.y}`}>
              <tr className={laChon ? "chon" : ""} onClick={() => onChonDoiTuong({ lopId: lop.id, dtId: r.d.id })}>
                <td>{trang * TRANG + i + 1}</td>
                <td>{r.d.nhan ?? r.d.thuocTinh.ten ?? r.iDt + 1}</td>
                <td>{TEN_LOAI[r.d.loai]}{r.ten}</td>
                <td>{r.dinh + 1}</td>
                <td><input defaultValue={r.y.toFixed(tp)} title={String(r.y)} onBlur={(e) => roi(e.target, r.iDt, r.vanh, r.dinh, 1, r.y)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} /></td>
                <td><input defaultValue={r.x.toFixed(tp)} title={String(r.x)} onBlur={(e) => roi(e.target, r.iDt, r.vanh, r.dinh, 0, r.x)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} /></td>
                <td className="nut-dinh">
                  {suaDuoc && <button className="nho" onClick={(e) => (e.stopPropagation(), datChen(chen?.khoa === khoa ? null : { khoa, x: "", y: "" }))} title={`Thêm đỉnh sau đỉnh ${r.dinh + 1}`} data-nut="them-dinh">+ Đỉnh</button>}
                  {suaDuoc && <button className="nho" onClick={(e) => (e.stopPropagation(), onSuaDinh({ kieu: "xoa", goc: [r.x, r.y], lopId: lop.id, dtIds: [r.d.id] }))} title={`Xóa đỉnh ${r.dinh + 1}`} data-nut="xoa-dinh">− Đỉnh</button>}
                  {r.dinh === 0 && r.vanh === 0 && <button className="nho" onClick={(e) => (e.stopPropagation(), xoaDt(r.d))} title="Xóa cả đối tượng" aria-label="Xóa đối tượng">×</button>}
                </td>
              </tr>
              {chen?.khoa === khoa && (
                <tr className="chen-dinh" onKeyDown={(e) => { if (e.key === "Enter") (e.preventDefault(), chenDinh(r)); else if (e.key === "Escape") (e.stopPropagation(), datChen(null)); }}>
                  <td /><td colSpan={3}>Đỉnh mới, sau đỉnh {r.dinh + 1}</td>
                  <td><input autoFocus value={chen.x} onChange={(e) => datChen({ ...chen, x: e.target.value })} aria-label={dia ? "Vĩ độ đỉnh mới" : "X (Bắc) đỉnh mới"} data-o="chen-x" /></td>
                  <td><input value={chen.y} onChange={(e) => datChen({ ...chen, y: e.target.value })} aria-label={dia ? "Kinh độ đỉnh mới" : "Y (Đông) đỉnh mới"} data-o="chen-y" /></td>
                  <td className="nut-dinh"><button className="nho chinh" onClick={() => chenDinh(r)} data-nut="chen-dinh">Thêm đỉnh</button><button className="nho" onClick={() => datChen(null)}>Bỏ</button></td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <form className="thanh-nho them-diem" onSubmit={(e) => (e.preventDefault(), themDiem())}>
        <span>Thêm điểm:</span>
        <input placeholder="Tên" value={moi.ten} onChange={(e) => datMoi({ ...moi, ten: e.target.value })} />
        <input placeholder={dia ? "Vĩ độ" : "X (Bắc)"} value={moi.x} onChange={(e) => datMoi({ ...moi, x: e.target.value })} />
        <input placeholder={dia ? "Kinh độ" : "Y (Đông)"} value={moi.y} onChange={(e) => datMoi({ ...moi, y: e.target.value })} />
        <button className="nho" type="submit">Thêm</button>
      </form>
    </>
  );
}

function TabThuocTinh({ duAn, chon }: Props) {
  const lop = duAn.lop.find((l) => l.id === chon?.lopId);
  const d = lop?.doiTuong.find((x) => x.id === chon?.dtId);
  if (!lop || !d) return <div className="trong tt">Bấm vào một đối tượng trên bản đồ hoặc trong bảng tọa độ để xem thuộc tính.</div>;
  // Lớp ở hệ địa lý (độ): đo trên hệ làm việc phẳng của dự án nếu có.
  const he = heDo(lop.he, duAn.heLamViec);
  const { dienTich: dt, dai: cd } = doDoiTuong(d, lop.he, he);
  const anh = lop.anhChup?.[String(d.thuocTinh.anh)];
  return (
    <div className={anh ? "tt-co-anh" : undefined}>
    {anh && <a href={anh} download={String(d.thuocTinh.anh)} onClick={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).classList.toggle("lon"); }} title="Bấm để phóng to, bấm lần nữa để thu nhỏ" className="anh-chup" data-anh-chup><img src={anh} alt={d.nhan ?? "Ảnh hiện trường"} /></a>}
    <table className="bang hai-cot">
      <tbody>
        <tr><th>Lớp</th><td>{lop.ten}{lop.tenTep ? ` (${lop.tenTep})` : ""}</td></tr>
        <tr><th>Loại</th><td>{TEN_LOAI[d.loai]} · {vanhCua(d).reduce((s, v) => s + v.length, 0)} đỉnh{d.phanThem?.length ? ` · ${d.phanThem.length + 1} phần` : ""}{cacPhanVung(d).some((x) => x.lo?.length) ? ` · ${cacPhanVung(d).reduce((s, x) => s + (x.lo?.length ?? 0), 0)} lỗ` : ""}</td></tr>
        {d.nhan && <tr><th>Nhãn</th><td>{d.nhan}</td></tr>}
        {dt !== null && <tr><th>Diện tích (phẳng)</th><td>{chuDienTich(dt)}{he !== lop.he ? ` — trên ${tenHe(he)}` : ""}</td></tr>}
        {cd !== null && <tr><th>{d.loai === "vung" ? "Chu vi" : "Chiều dài"} (phẳng)</th><td>{so(cd, 3)} m</td></tr>}
        {!he && (d.loai === "vung" || d.loai === "duong") && <tr><th>Diện tích, chiều dài</th><td>Chưa tính được: {lop.he ? "chọn Hệ làm việc phẳng (VN-2000/UTM) cho dự án" : "khai báo hệ tọa độ cho lớp"}.</td></tr>}
        {Object.entries(d.thuocTinh).map(([k, v]) => { const m = lop.kieu.mauTheo; return <tr key={k}><th title={tenCot(k) !== k ? `Tên trường gốc: ${k}` : undefined}>{tenCot(k)}</th><td>{(m?.truong === k && m.nhan?.[String(v)]) || String(v)}</td></tr>; })}
      </tbody>
    </table>
    </div>
  );
}

function TabKetQua({ duAn, phien, kqChon, onChonKetQua, onXoaKetQua, chupBanDo, bao }: Props) {
  const [loc, datLoc] = useState<LoaiKetQua | "">("");
  const [dang, datDang] = useState(false);
  if (!phien) return <div className="trong tt">Chưa chạy kiểm tra. Bấm "Chồng lấn" hoặc "So sánh" trên thanh công cụ.</div>;
  const ds = loc ? phien.ketQua.filter((k) => k.loai === loc) : phien.ketQua;
  const tk = phien.thongKe;
  const tt = { tenDuAn: duAn.ten, he: phien.he, nguong: phien.tuyChon.nguong, nguongDienTich: phien.tuyChon.nguongDienTich, phamVi: phien.moTaPhamVi, dsLop: phien.dsLop, ngay: new Date(phien.luc).toLocaleString("vi-VN") };
  const xuat = async (loai: "xlsx" | "pdf") => {
    datDang(true);
    try {
      let u8: Uint8Array;
      if (loai === "xlsx") u8 = await xuatBaoCaoExcel(phien.ketQua, tk, tt);
      else {
        const lay = async (f: string) => new Uint8Array(await (await fetch(new URL(`./phong/${f}`, document.baseURI))).arrayBuffer());
        const anh = await chupBanDo().catch(() => undefined);
        u8 = await xuatBaoCaoPdf(phien.ketQua, tk, tt, { thuong: await lay("LiberationSerif-Regular.ttf"), dam: await lay("LiberationSerif-Bold.ttf") }, anh);
      }
      const noi = await taiXuong(u8, `${tenTep(duAn.ten)}_kiem-tra-chong-lan.${loai}`, loai === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (noi) bao("thong-tin", `Đã xuất báo cáo ${loai.toUpperCase()}: ${noi}`);
    } catch (e) {
      bao("loi", `Xuất báo cáo không thành công: ${thongDiepLoi(e)}`);
    } finally {
      datDang(false);
    }
  };
  return (
    <>
      <div className="thanh-nho">
        <span className="tt">
          {phien.ketQua.length} kết quả (đã xét {tk.soCap} cặp gần nhau) · {tk.soDoiTuongLienQuan} đối tượng liên quan · diện tích bị chồng lấn <b>{tk.dienTichKhongTrung === null ? "chưa tính" : chuDienTich(tk.dienTichKhongTrung)}</b> (mỗi chỗ tính một lần; cộng theo từng cặp: {chuDienTich(tk.tongDienTichChongLan)}) · tổng chiều dài trùng {so(tk.tongChieuDaiTrung)} m · {tk.thoiGianMs} ms · hệ {tenHe(phien.he)} · ngưỡng {phien.tuyChon.nguong} m
        </span>
        <span className="gian" />
        <select value={loc} onChange={(e) => datLoc(e.target.value as LoaiKetQua | "")} aria-label="Lọc loại">
          <option value="">Mọi loại ({phien.ketQua.length})</option>
          {(Object.keys(tk.theoLoai) as LoaiKetQua[]).map((k) => <option key={k} value={k}>{TEN_KET_QUA[k]} ({tk.theoLoai[k]})</option>)}
        </select>
        <button className="nho" disabled={dang} onClick={() => void xuat("xlsx")} data-nut="bao-cao-excel">Xuất Excel</button>
        <button className="nho" disabled={dang} onClick={() => void xuat("pdf")} data-nut="bao-cao-pdf">Xuất PDF</button>
        <button className="nho" onClick={onXoaKetQua}>Xóa kết quả</button>
      </div>
      {tk.canhBao.length > 0 && <div className="ds-loi">{tk.canhBao.map((c, i) => <div key={i} className="canh-bao">{c}</div>)}</div>}
      {!phien.ketQua.length ? (
        <div className="trong tt">Không phát hiện chồng lấn, trùng ranh, giao cắt hay điểm trùng trong phạm vi và ngưỡng đã chọn.</div>
      ) : (
        <table className="bang">
          <thead><tr><th>#</th><th>Mức</th><th>Loại</th><th>Đối tượng A</th><th>Đối tượng B</th><th>Diện tích (m²)</th><th>Tỷ lệ A/B</th><th>Chiều dài (m)</th><th>K/c (m)</th><th>Mô tả</th></tr></thead>
          <tbody>
            {ds.slice(0, 2000).map((k, i) => (
              <tr key={k.id} className={`${MUC_DO[k.loai]}${k.id === kqChon ? " chon" : ""}`} onClick={() => onChonKetQua(k)}>
                <td>{i + 1}</td>
                <td><span className={`muc ${MUC_DO[k.loai]}`}>{{ cao: "Cần xử lý", "trung-binh": "Xem xét", thap: "Thông tin" }[MUC_DO[k.loai]]}</span></td>
                <td>{TEN_KET_QUA[k.loai]}</td>
                <td title={k.a.tenTep}>{k.a.tenLop} · {k.a.nhan}</td>
                <td title={k.b.tenTep}>{k.b.tenLop} · {k.b.nhan}</td>
                <td>{so(k.dienTich)}</td>
                <td>{k.tyLeA !== undefined ? `${so(k.tyLeA * 100, 1)}% / ${so((k.tyLeB ?? 0) * 100, 1)}%` : ""}</td>
                <td>{so(k.chieuDai, 3)}</td>
                <td>{so(k.khoangCach, 3)}</td>
                <td>{k.moTa}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {ds.length > 2000 && <div className="tt">Hiển thị 2.000/{ds.length} dòng — báo cáo Excel có đủ.</div>}
    </>
  );
}
