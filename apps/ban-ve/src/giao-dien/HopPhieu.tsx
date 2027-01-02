/** Phiếu kiểm tra nhanh: dán tọa độ, lấy đối tượng đang chọn hoặc cả lớp → xã, rừng, quy hoạch, mỏ, dự án; khoảng cách đến cái gần nhất. */
import { chuDienTich } from "../loi/cai-dat";
import { useMemo, useState } from "react";
import { goiNen, huyViecNen } from "../nen/may-nen";
import { docDiemTuBang, goiYCot, tachVanBan, taoDoiTuong, type ThuTuTruc } from "../loi/nhap/bang";
import { kiemTraBatThuong, laHeDiaLy, tenHe, type HeToaDo } from "../loi/he-toa-do";
import { taoLop, type DoiTuong, type DuAn, type LopDuLieu } from "../loi/kieu";
import { heDo } from "../loi/danh-muc";
import { khoaRieng } from "../loi/tai-khoan";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { chuKc, chuXet, dongVuot, tenMuc, TOI_DA_MUC, viTriSoVoi, xuatPhieuWord, type KhoangXet } from "../loi/xuat/phieu";
import type { KetQuaPhieu } from "../nen/phieu-nen";
import { taiXuong } from "../tai-xuong";
import { anhViTri } from "./anh-ban-do";
import type { DoiTuongChon } from "./BanDo2D";
import { ChonHe } from "./ChonHe";
import { Hop } from "./Hop";
import { docDanhMuc } from "./kho-danh-muc";
import { taiRanh } from "./ranh-xa";

const KHOA = "bvtd-phieu";
interface Nho { banKinh: number; xetM: string; canCu: string }
const docNho = (): Nho => {
  try {
    return { banKinh: 5, xetM: "", canCu: "", ...(JSON.parse(localStorage.getItem(khoaRieng(KHOA)) ?? "{}") as Partial<Nho>) };
  } catch {
    return { banKinh: 5, xetM: "", canCu: "" };
  }
};
const f = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const THU_TU: [ThuTuTruc, string][] = [["X_BAC", "X = Bắc, Y = Đông (VN-2000)"], ["X_DONG", "X = Đông, Y = Bắc"], ["VI_KINH", "vĩ độ, kinh độ"], ["KINH_VI", "kinh độ, vĩ độ"]];

export function HopPhieu({ duAn, heGoiY, lopChon, chon, dan, bao, onThemLop, onDong }: {
  duAn: DuAn; heGoiY: HeToaDo | null; lopChon: string | null; chon: DoiTuongChon | null;
  /** "vĩ độ, kinh độ" điền sẵn vào ô dán tọa độ */
  dan?: string | undefined;
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string): void; onDong(): void;
}) {
  const dsLop = useMemo(() => duAn.lop.filter((l) => l.he && !l.anh && (!l.tenTep?.startsWith("rung-xa:") || l.tenTep.endsWith(":ranh")) && l.doiTuong.some((d) => d.loai !== "chu")), [duAn.lop]);
  const coChon = !!chon && dsLop.some((l) => l.id === chon.lopId);
  const [cach, datCach] = useState<"dan" | "lop">(dsLop.length && !dan ? "lop" : "dan");
  const [lopId, datLopId] = useState(() => (coChon ? chon!.lopId : dsLop.find((l) => l.id === lopChon)?.id ?? dsLop[0]?.id ?? ""));
  const [chiChon, datChiChon] = useState(coChon);
  const [vb, datVb] = useState(dan ?? "");
  const [thuTu, datThuTu] = useState<ThuTuTruc | null>(dan ? "VI_KINH" : null);
  const [he, datHe] = useState<HeToaDo | null>(dan ? { loai: "WGS84" } : heGoiY);
  const [khep, datKhep] = useState(true);
  const [ten, datTen] = useState("");
  const [nho, datNho] = useState(docNho);
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [kq, datKq] = useState<{ p: KetQuaPhieu; ranh: DoiTuong[]; heRanh: HeToaDo; nguon: string; luc: Date; xet: KhoangXet | null; dan: boolean } | null>(null);

  const bang = useMemo(() => (vb.trim() ? tachVanBan(vb).bang : []), [vb]);
  const goiY = useMemo(() => (bang.length ? goiYCot(bang) : null), [bang]);
  const tt = thuTu ?? goiY?.thuTu ?? "X_BAC", dia = tt === "KINH_VI" || tt === "VI_KINH";
  const doc = useMemo(() => (goiY ? docDiemTuBang(bang, { ...goiY, thuTu: tt }) : null), [bang, goiY, tt]);
  const heDan: HeToaDo | null = dia && !he ? { loai: "WGS84" } : he;
  const loiHe = doc && heDan && laHeDiaLy(heDan) !== dia ? (dia ? "Số liệu là kinh, vĩ độ nhưng hệ đã chọn là hệ phẳng (mét)." : "Số liệu là X, Y phẳng nhưng hệ đã chọn là kinh, vĩ độ.") : null;
  const batThuong = doc?.diem.length && heDan && !loiHe ? [...new Set(doc.diem.slice(0, 200).flatMap((d) => kiemTraBatThuong(d.toaDo, heDan)))] : [];
  const lop = dsLop.find((l) => l.id === lopId), motDt = chiChon && chon?.lopId === lopId ? lop?.doiTuong.find((d) => d.id === chon.dtId) : undefined;

  const xetM = Number(nho.xetM.replace(",", "."));
  const loiXet = nho.xetM.trim() && !(xetM > 0) ? "Khoảng cách cần xét phải là số mét lớn hơn 0." : nho.xetM.trim() && xetM > nho.banKinh * 1000 ? "Khoảng cách cần xét lớn hơn bán kính tìm: tăng bán kính tìm." : null;
  const chay = async () => {
    let ranh: DoiTuong[], heRanh: HeToaDo, nguon: string, t = ten.trim();
    if (cach === "dan") {
      if (!doc?.diem.length) return datLoi("Chưa đọc được tọa độ nào. Mỗi dòng một điểm, hai số cách nhau bằng dấu cách, tab hoặc chấm phẩy.");
      if (!heDan) return datLoi("Chọn hệ tọa độ của số liệu vừa dán.");
      if (loiHe) return datLoi(loiHe);
      ranh = taoDoiTuong(doc.diem, doc.diem.length >= 3 && khep ? "vung" : "diem").doiTuong;
      heRanh = heDan;
      nguon = `${doc.diem.length} điểm tọa độ dán vào, ${tenHe(heDan)}${doc.diem.length >= 3 && khep ? ", nối thành vùng khép kín" : ""}`;
      t ||= doc.diem.length === 1 ? "Điểm kiểm tra" : "Khu vực kiểm tra";
    } else {
      if (!lop?.he) return datLoi("Chọn lớp cần kiểm tra.");
      ranh = (motDt ? [motDt] : lop.doiTuong).filter((d) => d.loai !== "chu");
      heRanh = lop.he;
      nguon = `lớp "${lop.ten}"${motDt ? ", đối tượng đang chọn" : `, ${ranh.length} đối tượng`}, ${tenHe(lop.he)}`;
      t ||= motDt?.nhan || lop.ten;
    }
    if (loiXet) return datLoi(loiXet);
    datLoi(null);
    datDang("Đang đọc bản đồ các xã quanh vị trí…");
    try {
      localStorage.setItem(khoaRieng(KHOA), JSON.stringify(nho));
      const [xa, dm] = await Promise.all([taiRanh(), docDanhMuc()]);
      // chính dự án đang kiểm tra (lớp lấy từ danh mục) không tính là "dự án gần nhất"
      const boId = cach === "lop" && lop?.tenTep?.startsWith("danh-muc:") ? new Set(ranh.map((d) => String(d.thuocTinh.ma_danh_muc ?? ""))) : new Set<string>();
      const p = await goiNen("phieu", [{ ten: t, doiTuong: ranh, heVao: heRanh, he: heDo(heRanh, duAn.heLamViec), banKinh: nho.banKinh * 1000 }, xa.map((x) => ({ ten: x.ten, vung: x.vung })), dm.filter((d) => !boId.has(d.id))]);
      datKq({ p, ranh, heRanh, nguon, luc: new Date(), xet: nho.xetM.trim() ? { m: xetM, canCu: nho.canCu } : null, dan: cach === "dan" });
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const xuat = async () => {
    if (!kq) return;
    datDang("Đang vẽ bản đồ và ghi tệp Word…");
    try {
      const { doiHeDoiTuong } = await import("../loi/phan-tich/chuan-bi");
      const u8 = xuatPhieuWord(kq.p, { nguon: kq.nguon, luc: kq.luc, xet: kq.xet }, await anhViTri(doiHeDoiTuong(kq.ranh, kq.heRanh, kq.p.he), kq.p.he));
      const noi = await taiXuong(u8, `Phieu-vi-tri_${kq.p.ten.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80)}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      if (noi) bao("thong-tin", `Đã xuất phiếu kiểm tra: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const themLop = () => {
    if (!kq) return;
    const l = taoLop(kq.p.ten, "nhap-tay", kq.heRanh, kq.ranh, duAn.lop.length);
    l.canhBao = [`Từ phiếu kiểm tra nhanh: ${kq.nguon}.`];
    onThemLop([l], `Thêm lớp "${l.ten}" từ phiếu kiểm tra nhanh`);
    onDong();
  };
  const dong = () => (dang && huyViecNen(), onDong());

  if (kq) {
    const { p } = kq, v = p.dienTich > 0, vuot = dongVuot(p, kq.xet);
    const dongBang = (khoa: string, dau: string | null, ten: string, mau: string | null, vt: { kc: number; dienTich: number; laDiem?: boolean }, xet: boolean) => (
      <tr key={khoa} className={xet ? "canh-bao" : undefined}><td>{dau && <b>{dau}</b>}</td><td>{mau && <span className="o-mau" style={mau === "none" ? { background: "transparent", border: "1px solid #999" } : { background: mau }} />} {ten}</td><td>{vt.kc === 0 ? <b>{viTriSoVoi(vt, v)}</b> : viTriSoVoi(vt, v)}</td></tr>
    );
    return (
      <Hop tieuDe={`Phiếu kiểm tra: ${p.ten}`} rong={900} onDong={dong}
        chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={() => (datKq(null), datLoi(null))} disabled={!!dang}>Kiểm tra vị trí khác</button>{kq.dan && <button onClick={themLop} disabled={!!dang} data-nut="phieu-them-lop">Đưa vị trí lên bản đồ</button>}<button className="chinh" onClick={() => void xuat()} disabled={!!dang} data-nut="phieu-word">Xuất Word</button></>}>
        <div data-phieu>
          <p>{v ? <>Diện tích theo ranh: <b>{chuDienTich(p.dienTich)}</b>. </> : <>{p.diem.length} điểm. </>}{p.xa.length ? <>Thuộc <b>{p.xa.map((x) => (v && p.xa.length > 1 ? `${x.ten} ${f(x.dienTich / 1e4, 4)} ha` : x.ten)).join("; ")}</b>.</> : <b>Nằm ngoài ranh 75 xã, phường của tỉnh: kiểm tra lại hệ tọa độ.</b>}</p>
          {kq.xet && <p className={vuot.length ? "canh-bao" : "tt"} data-xet={vuot.length}><b>{chuXet(kq.xet)}.</b> {vuot.length ? `${vuot.length} khu mỏ, dự án trong khoảng này (tô màu ở bảng dưới).` : "Không có khu mỏ, dự án nào trong khoảng này."}</p>}
          <table className="bang bang-ht bang-phieu">
            <thead><tr><th>Bản đồ</th><th style={{ textAlign: "left" }}>Loại, đối tượng gần nhất</th><th>Vị trí</th></tr></thead>
            <tbody>
              {p.nguon.flatMap((n) => {
                const ds = n.muc.slice(0, TOI_DA_MUC);
                if (!ds.length) return [<tr key={n.ma} data-nguon-phieu={n.ma}><td><b>{n.ten}</b></td><td className="tt">{n.cach === "trong" ? "Không có dữ liệu tại vị trí này" : `Không có trong ${chuKc(p.banKinh)}`}</td><td /></tr>];
                return [...ds.map((m, i) => dongBang(`${n.ma}-${i}`, i ? null : n.ten, tenMuc(n, m), m.mau, m, !!kq.xet && n.cach === "khu" && m.kc <= kq.xet.m)),
                  ...(n.muc.length > ds.length ? [<tr key={`${n.ma}-con`}><td /><td className="tt">… còn {n.muc.length - ds.length} mục xa hơn</td><td /></tr>] : []),
                  ...(v && n.khong > 0.05 && n.khong < p.dienTich - 0.05 ? [<tr key={`${n.ma}-khong`}><td /><td className="tt">Không có dữ liệu trên bản đồ này</td><td>{f(n.khong / 1e4, 4)} ha</td></tr>] : [])];
              })}
              {!p.nguon.length && <tr><td colSpan={3} className="tt">Máy chưa nạp gói bản đồ nào. Mở "Bản đồ theo xã" để nạp gói rừng, quy hoạch, mỏ khoáng sản.</td></tr>}
              {p.duAn.length ? p.duAn.slice(0, TOI_DA_MUC).map((d, i) => dongBang(`da-${d.id}`, i ? null : "Danh mục dự án", [d.ten, d.chuDauTu, d.tinhTrang].filter(Boolean).join("; "), null, { kc: d.kc, dienTich: d.chong }, !!kq.xet && d.kc <= kq.xet.m))
                : <tr><td><b>Danh mục dự án</b></td><td className="tt">{p.soDanhMuc ? `Không có dự án nào trong ${chuKc(p.banKinh)}` : "Danh mục đang trống"}</td><td /></tr>}
            </tbody>
          </table>
          {p.ghiChu.map((s) => <p key={s} className="tt">{s}</p>)}
          <p className="tt">Mỏ và dự án kê từng khu, gần trước. Các bản đồ khác chỉ nêu đối tượng gần nhất của mỗi loại, trong bán kính {chuKc(p.banKinh)}. Phiếu nêu số liệu đo trên bản đồ, không kết luận pháp lý.</p>
        </div>
      </Hop>
    );
  }
  return (
    <Hop tieuDe="Kiểm tra nhanh vị trí" rong={720} onDong={dong}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={() => (dang ? huyViecNen() : onDong())}>{dang ? "Dừng" : "Đóng"}</button><button className="chinh" onClick={() => void chay()} disabled={!!dang} data-nut="phieu-chay">Kiểm tra</button></>}>
      <div className="hang-nut" role="radiogroup" aria-label="Lấy vị trí từ">
        <label className="chk"><input type="radio" name="ph-cach" checked={cach === "dan"} onChange={() => datCach("dan")} data-cach="dan" /> Dán tọa độ</label>
        <label className="chk"><input type="radio" name="ph-cach" checked={cach === "lop"} disabled={!dsLop.length} onChange={() => datCach("lop")} data-cach="lop" /> Lấy từ lớp trên bản đồ</label>
      </div>
      {cach === "dan" ? <>
        <label>Tọa độ, mỗi dòng một điểm<textarea rows={6} value={vb} onChange={(e) => (datVb(e.target.value), datThuTu(null))} placeholder={"2358123.45  495678.90\n2358100.12  495800.33"} spellCheck={false} data-truong="ph-toa-do" /></label>
        <div className="luoi-2">
          <label>Hai số là<select value={tt} onChange={(e) => datThuTu(e.target.value as ThuTuTruc)} data-truong="ph-thu-tu">{THU_TU.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <div><ChonHe giaTri={heDan} onDoi={datHe} nhan="Hệ tọa độ của số liệu" /></div>
        </div>
        {doc && <p className="tt">Đọc được {doc.diem.length} điểm{doc.loi.some((l) => !l.vanTaoDiem) ? `, bỏ qua ${doc.loi.filter((l) => !l.vanTaoDiem).length} dòng` : ""}.</p>}
        {loiHe ? <p className="loi">{loiHe}</p> : batThuong.slice(0, 3).map((s) => <p key={s} className="canh-bao">{s}</p>)}
        {(doc?.diem.length ?? 0) >= 3 && <label className="chk"><input type="checkbox" checked={khep} onChange={(e) => datKhep(e.target.checked)} data-truong="ph-khep" /> Nối các điểm thành vùng khép kín</label>}
      </> : <>
        <label>Lớp<select value={lopId} onChange={(e) => datLopId(e.target.value)} data-truong="ph-lop">{dsLop.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length})</option>)}</select></label>
        {coChon && chon!.lopId === lopId && <label className="chk"><input type="checkbox" checked={chiChon} onChange={(e) => datChiChon(e.target.checked)} /> Chỉ đối tượng đang chọn trên bản đồ</label>}
      </>}
      <label>Tên ghi trên phiếu (không bắt buộc)<input value={ten} onChange={(e) => datTen(e.target.value)} data-truong="ph-ten" /></label>
      <fieldset>
        <legend>Khoảng cách</legend>
        <div className="luoi-2">
          <label>Tìm đối tượng gần nhất trong bán kính<select value={nho.banKinh} onChange={(e) => datNho({ ...nho, banKinh: Number(e.target.value) })} data-truong="ph-ban-kinh">{[1, 2, 5, 10, 20].map((k) => <option key={k} value={k}>{k} km</option>)}</select></label>
          <label>Khoảng cách cần xét, m (không bắt buộc)<input inputMode="decimal" value={nho.xetM} onChange={(e) => datNho({ ...nho, xetM: e.target.value })} data-truong="ph-xet" /></label>
        </div>
        {nho.xetM.trim() && <label>Căn cứ của khoảng cách này<input value={nho.canCu} onChange={(e) => datNho({ ...nho, canCu: e.target.value })} placeholder="Số văn bản, điều, khoản" data-truong="ph-can-cu" /></label>}
        {loiXet && <p className="loi">{loiXet}</p>}
        <small>Khoảng cách cần xét dùng để đánh dấu khu mỏ, dự án ở gần. Phần mềm không tự đặt mức này.</small>
      </fieldset>
    </Hop>
  );
}
