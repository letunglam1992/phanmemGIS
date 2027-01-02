/** Khoanh vùng biến động giữa hai mốc ảnh Sentinel-2, tính ha. Chỉ gợi ý chỗ cần kiểm tra. */
import { useEffect, useRef, useState } from "react";
import { MAU_LOAI, TEN_LOAI, type LoaiDoi } from "../loi/bien-dong/khoanh";
import { GHI_NGUON_SENTINEL, lechMua, xepTheoMua } from "../loi/bien-dong/sentinel";
import { HE_DO_TINH } from "../loi/danh-muc";
import { laHeDiaLy, tenHe } from "../loi/he-toa-do";
import { taoLop, type DuAn, type LopDuLieu } from "../loi/kieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { xuatDanhSach } from "../loi/xuat/bao-cao";
import type { KetQuaVung } from "../nen/bien-dong-nen";
import { goiNen, huyViecNen } from "../nen/may-nen";
import { taiXuong } from "../tai-xuong";
import type { DoiTuongChon } from "./BanDo2D";
import { useKhu, vungKhu } from "./ChonKhu";
import { Hop } from "./Hop";
import { laLopBienDong } from "./HopDoiChieuVung";
import { layRanh } from "./vi-tri";

const so = (v: number, n = 2) => v.toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n });
const ngayVn = (s: string) => s.split("-").reverse().join("/");
const LOAI = Object.keys(TEN_LOAI) as LoaiDoi[];
/** Kho ảnh L2A có đủ từ năm này ở Sơn La. */
const NAM_DAU = 2018;
const LUU_Y = "Kết quả chỉ gợi ý chỗ cần kiểm tra. Mùa vụ, cháy, nước lên xuống, mây mỏng cũng làm ảnh đổi; không dùng thay đo đạc hay kiểm tra thực địa.";

interface Kq { ten: string; lopId?: string; ngay: [string[], string[]]; nam: [number, number]; thang: string; v: KetQuaVung; nguong: number; toiThieu: number }

export function HopBienDong({ duAn, lopChon, chon, khungNhin, bao, onThemLop, onDoiChieu, onDong }: {
  duAn: DuAn; lopChon: string | null; chon: DoiTuongChon | null; khungNhin: [number, number, number, number];
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string, idPhong?: string): void; /** mở hộp đối chiếu với bản đồ khác cho lớp này */ onDoiChieu(lopId?: string): void; onDong(): void;
}) {
  const khu = useKhu(duAn, lopChon, chon, khungNhin), nay = new Date(), namNay = nay.getFullYear();
  // mặc định hai tháng đầu mùa khô (ít mây) của năm gần nhất đã qua các tháng đó, so với năm liền trước
  const namCuoi = nay.getMonth() === 11 ? namNay : namNay - 1;
  const [nam, datNam] = useState<[number, number]>([namCuoi - 1, namCuoi]), [tu, datTu] = useState(11), [den, datDen] = useState(12);
  const [nguong, datNguong] = useState(0.25), [toiThieu, datToiThieu] = useState("0,5"), [kemAnh, datKemAnh] = useState(true);
  const [dang, datDang] = useState<string | null>(null), [loi, datLoi] = useState<string | null>(null), [kq, datKq] = useState<Kq | null>(null);
  const con = useRef(true);
  useEffect(() => ((con.current = true), () => { con.current = false; void goiNen("bienDongDong", []).catch(() => undefined); }), []);
  const he = duAn.heLamViec && !laHeDiaLy(duAn.heLamViec) ? duAn.heLamViec : HE_DO_TINH;
  const haNho = Number(toiThieu.replace(",", ".")), haSai = !(haNho >= 0.05);
  const namDs = Array.from({ length: namNay - NAM_DAU + 1 }, (_, i) => namNay - i);

  const khoanh = async () => goiNen("bienDongKhoanh", [nguong, haNho * 1e4, he, await layRanh()]);
  const tim = async () => {
    const k = khu.lay();
    if (typeof k === "string") return datLoi(k);
    datLoi(null), datDang("Đang tìm ảnh ít mây…");
    try {
      const thang = Array.from({ length: den - tu + 1 }, (_, i) => tu + i), ngay: [string[], string[]] = [[], []];
      const ds = await goiNen("bienDongMo", [vungKhu(k), [{ nam: nam[0], thang }, { nam: nam[1], thang }]]);
      for (const m of [0, 1] as const) {
        if (!ds[m].length) throw new Error(`Kho ảnh chưa có ảnh nào chụp khu này tháng ${tu} đến ${den} năm ${nam[m]}.`);
        const thuTu = m ? xepTheoMua(ds[1], ngay[0]) : ds[0];
        for (const [i, n] of thuTu.entries()) {
          if (!con.current) return;
          datDang(`Năm ${nam[m]}: đang đọc ảnh ngày ${ngayVn(n.ngay)} (đã có ${ngay[m].length} ngày dùng được, xem ${i + 1}/${thuTu.length})…`);
          const r = await goiNen("bienDongNgay", [m, n.canh]);
          if (r.dung) ngay[m].push(n.ngay);
          if (r.du) break;
        }
      }
      datDang("Đang khoanh vùng…");
      datKq({ ten: k.ten, ...(k.lopId ? { lopId: k.lopId } : {}), ngay: [ngay[0].sort(), ngay[1].sort()], nam, thang: tu === den ? `tháng ${tu}` : `tháng ${tu} đến ${den}`, v: await khoanh(), nguong, toiThieu: haNho });
    } catch (e) {
      if (con.current) datLoi(e instanceof TypeError ? "Không tới được kho ảnh Sentinel-2 (sentinel-cogs.s3.us-west-2.amazonaws.com). Kiểm tra mạng Internet hoặc tường lửa." : thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const lam = async (viec: string, f: () => Promise<void>) => {
    datLoi(null), datDang(viec);
    try { await f(); } catch (e) { datLoi(thongDiepLoi(e)); } finally { datDang(null); }
  };
  const dong = () => (dang && huyViecNen(), onDong());
  const mucChinh = (
    <div className="luoi-2">
      <label>Mức chênh chỉ số thực vật: {so(nguong)}<input type="range" min={0.1} max={0.6} step={0.05} value={nguong} onChange={(e) => datNguong(Number(e.target.value))} data-truong="bd-nguong" /></label>
      <label>Bỏ vùng nhỏ hơn (ha)<input inputMode="decimal" value={toiThieu} onChange={(e) => datToiThieu(e.target.value)} aria-invalid={haSai} data-truong="bd-toi-thieu" />{haSai && <span className="loi">Nhập số từ 0,05 trở lên.</span>}</label>
    </div>
  );
  const chung = <>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}</>;

  if (kq) {
    const { v } = kq, lech = lechMua(kq.ngay[0], kq.ngay[1]), doi = nguong !== kq.nguong || haNho !== kq.toiThieu, moTaKy = `${kq.thang} năm ${kq.nam[0]} và ${kq.nam[1]}`;
    const tong = LOAI.map((l) => ({ l, ds: v.vung.filter((x) => x.loai === l) })).filter((x) => x.ds.length);
    const ngayChu = (m: 0 | 1) => kq.ngay[m].map(ngayVn).join(", ");
    const len = (doiChieu = false) => lam("Đang đưa lên bản đồ…", async () => {
      const l = taoLop(`Vùng biến động ${kq.nam[0]}–${kq.nam[1]} · ${kq.ten}`, "ket-qua", v.he, v.doiTuong, duAn.lop.length);
      l.kieu = { ...l.kieu, netDay: 2, doDucNen: 0.15, hienNhan: false, mau: "#9e9e9e", mauTheo: { truong: "loai", bang: Object.fromEntries(LOAI.map((t) => [TEN_LOAI[t], MAU_LOAI[t]])) } };
      l.canhBao = [`Ảnh Sentinel-2 năm ${kq.nam[0]}: ${ngayChu(0)}. Năm ${kq.nam[1]}: ${ngayChu(1)}.`, LUU_Y];
      const ds = [l];
      if (kemAnh) {
        const a = await goiNen("bienDongAnh", []);
        for (const m of [0, 1] as const) {
          const x = taoLop(`Ảnh Sentinel-2 ${kq.thang} năm ${kq.nam[m]} · ${kq.ten}`, "geotiff", a.he, [], duAn.lop.length);
          x.anh = a.anh[m];
          x.canhBao = [`Ghép từ các ngày ${ngayChu(m)}. Màu giả: chỗ có cây màu xanh lá, đất trống màu tím hồng. ${GHI_NGUON_SENTINEL} (${kq.nam[m]}).`];
          ds.splice(m, 0, x);
        }
      }
      onThemLop(ds, `Đưa vùng biến động ${kq.nam[0]}–${kq.nam[1]} của "${kq.ten}" lên bản đồ`, l.id), doiChieu ? onDoiChieu(l.id) : onDong();
    });
    const excel = () => lam("Đang ghi tệp Excel…", async () => {
      const u8 = await xuatDanhSach({
        tieuDe: `VÙNG BIẾN ĐỘNG TRÊN ẢNH VỆ TINH: ${kq.ten.toLocaleUpperCase("vi")}`, trang: "Vùng biến động",
        moTa: [`So ảnh Sentinel-2 ${moTaKy}. Mức chênh chỉ số thực vật từ ${so(kq.nguong)}, vùng từ ${kq.toiThieu.toLocaleString("vi-VN")} ha. Diện tích tính trên ${tenHe(v.he)}, ranh theo điểm ảnh 10 m.`,
          `Ngày ảnh năm ${kq.nam[0]}: ${ngayChu(0)}. Năm ${kq.nam[1]}: ${ngayChu(1)}. Phần khu có ảnh ở cả hai mốc: ${so(v.phuKin * 100, 1)}%.`, `${LUU_Y} ${GHI_NGUON_SENTINEL} (${kq.nam[0]}, ${kq.nam[1]}).`],
        cot: [{ ten: "Thay đổi", rong: 20 }, { ten: "Diện tích (ha)", rong: 15, so: "#,##0.0000", cong: true }, { ten: "Chỉ số thực vật trước", rong: 14, so: "0.000" }, { ten: "Chỉ số thực vật sau", rong: 14, so: "0.000" }, { ten: "Xã, phường", rong: 26 }, { ten: "X giữa vùng (m)", rong: 16, so: "0.0" }, { ten: "Y giữa vùng (m)", rong: 16, so: "0.0" }],
        dong: v.vung.map((x) => [TEN_LOAI[x.loai], +(x.dienTich / 1e4).toFixed(6), +x.truoc.toFixed(4), +x.sau.toFixed(4), x.xa, +x.tam[1].toFixed(1), +x.tam[0].toFixed(1)]),
      });
      const noi = await taiXuong(u8, `Vung-bien-dong_${kq.nam[0]}-${kq.nam[1]}_${kq.ten.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 70)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (noi) bao("thong-tin", `Đã xuất danh sách vùng biến động: ${noi}`);
    });
    return (
      <Hop tieuDe={`Vùng biến động: ${kq.ten}`} rong={860} onDong={dong}
        chan={<>{chung}<button onClick={() => (datKq(null), datLoi(null))} disabled={!!dang}>Chọn khu, năm khác</button><button onClick={() => void excel()} disabled={!!dang || doi || !v.vung.length} data-nut="bd-excel">Xuất Excel</button><button onClick={() => void len(true)} disabled={!!dang || doi || !v.vung.length} title="Đưa lên bản đồ rồi xem vùng nào nằm trong rừng, quy hoạch, dự án" data-nut="bd-doi-chieu">Đối chiếu với bản đồ khác</button><button className="chinh" onClick={() => void len()} disabled={!!dang || doi || (!v.vung.length && !kemAnh)} data-nut="bd-len">Đưa lên bản đồ</button></>}>
        <div data-bd={v.vung.length}>
          <p>So ảnh {moTaKy}, khu rộng khoảng {so(v.dienTichKhu / 1e4)} ha. {v.vung.length ? <><b>{v.vung.length.toLocaleString("vi-VN")}</b> vùng thay đổi, cộng <b>{so(v.vung.reduce((s, x) => s + x.dienTich, 0) / 1e4)}</b> ha.</> : <b>Không thấy vùng nào thay đổi tới mức đã đặt.</b>}</p>
          {tong.length > 0 && <table className="bang bang-ht bang-phieu"><thead><tr><th style={{ textAlign: "left" }}>Thay đổi</th><th className="phai">Số vùng</th><th className="phai">Diện tích (ha)</th></tr></thead>
            <tbody>{tong.map(({ l, ds }) => <tr key={l} data-bd-loai={l}><td><span className="o-mau" style={{ background: MAU_LOAI[l] }} /> {TEN_LOAI[l]}</td><td className="phai">{ds.length.toLocaleString("vi-VN")}</td><td className="phai">{so(ds.reduce((s, x) => s + x.dienTich, 0) / 1e4)}</td></tr>)}</tbody></table>}
          <fieldset><legend>Lọc lại, không tải thêm ảnh</legend>{mucChinh}
            <button style={{ alignSelf: "flex-start" }} onClick={() => void lam("Đang khoanh lại…", async () => { const r = await khoanh(); datKq({ ...kq, v: r, nguong, toiThieu: haNho }); })} disabled={!!dang || haSai || !doi} data-nut="bd-lai">Khoanh lại</button></fieldset>
          {v.vung.length > 0 && <details><summary>Từng vùng, lớn trước</summary><table className="bang bang-ht bang-phieu"><thead><tr><th style={{ textAlign: "left" }}>Thay đổi</th><th className="phai">Diện tích (ha)</th><th className="phai">Chỉ số trước → sau</th><th style={{ textAlign: "left" }}>Xã, phường</th></tr></thead>
            <tbody>{v.vung.slice(0, 200).map((x) => <tr key={x.id}><td><span className="o-mau" style={{ background: MAU_LOAI[x.loai] }} /> {TEN_LOAI[x.loai]}</td><td className="phai">{so(x.dienTich / 1e4)}</td><td className="phai">{so(x.truoc)} → {so(x.sau)}</td><td>{x.xa}</td></tr>)}</tbody></table>{v.vung.length > 200 && <p className="tt">Hiện 200 trong {v.vung.length.toLocaleString("vi-VN")} vùng; bản Excel có đủ.</p>}</details>}
          <label className="chk"><input type="checkbox" checked={kemAnh} onChange={(e) => datKemAnh(e.target.checked)} data-truong="bd-kem-anh" /> Đưa kèm ảnh hai mốc lên bản đồ để xem lại bằng mắt</label>
          {v.phuKin < 0.98 && <p className="canh-bao">{so((1 - v.phuKin) * 100, 1)}% khu không có ảnh quang mây ở một trong hai mốc nên chưa so được.</p>}
          {lech >= 10 && <p className="canh-bao">Ngày ảnh hai năm lệch nhau trung bình {so(lech, 0)} ngày trong năm, cây trồng theo vụ dễ bị nhầm là biến động. Chọn ít tháng hơn hoặc năm khác để hai mốc gần nhau.</p>}
          {v.motNgay > 0.1 && <p className="canh-bao">{so(v.motNgay * 100, 0)}% khu chỉ có một ngày ảnh dùng được, dễ nhầm do mây mỏng. Chọn thêm tháng để chắc hơn.</p>}
          <p className="tt">Ngày ảnh năm {kq.nam[0]}: {ngayChu(0)}. Năm {kq.nam[1]}: {ngayChu(1)}. {LUU_Y}</p>
        </div>
      </Hop>
    );
  }
  const chonThang = (nhan: string, gt: number, dat: (n: number) => void, ma: string) => <label>{nhan}<select value={gt} onChange={(e) => dat(Number(e.target.value))} data-truong={ma}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>Tháng {i + 1}</option>)}</select></label>;
  const chonNam = (nhan: string, i: 0 | 1, ma: string) => <label>{nhan}<select value={nam[i]} onChange={(e) => datNam(i ? [nam[0], Number(e.target.value)] : [Number(e.target.value), nam[1]])} data-truong={ma}>{namDs.map((n) => <option key={n}>{n}</option>)}</select></label>;
  const saiKy = tu > den ? "Tháng đầu phải trước tháng cuối." : nam[0] >= nam[1] ? "Năm trước phải nhỏ hơn năm sau." : null;
  return (
    <Hop tieuDe="Vùng biến động trên ảnh vệ tinh" rong={620} onDong={dong}
      chan={<>{saiKy ? <span className="canh-bao">{saiKy}</span> : chung}<button onClick={() => (dang ? huyViecNen() : onDong())}>{dang ? "Dừng" : "Đóng"}</button><button className="chinh" onClick={() => void tim()} disabled={!!dang || !!saiKy || haSai} data-nut="bd-tim">Tìm vùng biến động</button></>}>
      <p className="tt">So ảnh Sentinel-2 (10 m một điểm ảnh) của hai năm, khoanh chỗ mất hoặc thêm thực vật, mặt nước, và tính ha.</p>
      {duAn.lop.some(laLopBienDong) && <p>Dự án đã có lớp vùng biến động. <button className="nho" onClick={() => onDoiChieu()} disabled={!!dang} data-nut="bd-doi-chieu-cu">Đối chiếu với bản đồ khác…</button></p>}
      {khu.o}
      <fieldset><legend>Hai mốc ảnh</legend>
        <div className="luoi-2">{chonNam("Năm trước", 0, "bd-nam-0")}{chonNam("Năm sau", 1, "bd-nam-1")}{chonThang("Từ", tu, datTu, "bd-tu")}{chonThang("Đến hết", den, datDen, "bd-den")}</div>
        <p className="tt">Hai năm dùng cùng các tháng để bớt nhầm do mùa vụ. Tháng 11 đến tháng 3 ít mây nhất.</p>
      </fieldset>
      <fieldset><legend>Khoanh vùng nào</legend>{mucChinh}</fieldset>
      <p className="tt">Cần mạng Internet. Phần mềm chỉ gửi vị trí ô ảnh cần tải tới kho ảnh mở của AWS, không gửi ranh hay thông tin dự án. Khu nhỏ tải khoảng 30 đến 50 MB, xã rộng có thể tới 400 MB.</p>
    </Hop>
  );
}
