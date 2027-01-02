/** Thiết lập và chạy kiểm tra chồng lấn hình học (JSTS) giữa các lớp. Kết quả hiện ở bảng "Kết quả kiểm tra". */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { chuKhacHe } from "../loi/bang-thuoc-tinh";
import { Fragment, useState } from "react";
import { TEN_KET_QUA, TUY_CHON_MAC_DINH, type KetQuaChongLan, type LoaiKetQua, type ThongKe, type TuyChonPhanTich } from "../loi/phan-tich/chong-lan";
import { LoiChuanBi, chonHePhanTich } from "../loi/phan-tich/chuan-bi";
import { goiNen } from "../nen/may-nen";
import { chuoiProj, laHeDiaLy, tenHe, type HeToaDo } from "../loi/he-toa-do";
import { cacLoai, capCanSo, cotLoai, giuMacDinh, locCua, taoLoc } from "../loi/phan-tich/loai-tinh";
import { tenCot } from "../loi/ten-cot";
import type { DuAn, LocLoai, LopDuLieu, ToaDo } from "../loi/kieu";
import { TEP_PHAN_CHONG } from "../loi/phan-tich/lop-phan-chong";
import type { VaoChongLan } from "../nen/niem-phong-nen";
import { Hop } from "./Hop";

export interface PhienPhanTich {
  ketQua: KetQuaChongLan[];
  thongKe: ThongKe;
  he: HeToaDo;
  tuyChon: TuyChonPhanTich;
  moTaPhamVi: string;
  dsLop: { ten: string; tenTep?: string; soDoiTuong: number; saiSo?: SaiSoLop; loaiTinh?: LocLoai | null }[];
  /** Dữ liệu đã dùng, để biết kết quả còn đúng với bản vẽ hiện tại hay không. */
  nguon: { tab: string; lop: LopDuLieu }[];
  luc: string;
  /** Số liệu vào của lần tính này, để niêm phong. */
  vao: VaoChongLan;
  maNiem?: string;
}

type SaiSoLop = NonNullable<LopDuLieu["saiSo"]>;
interface Props {
  duAn: DuAn;
  tab: string;
  /** Các tab khác đang mở. */
  tabKhac: { id: string; duAn: DuAn }[];
  /** "hai-lop": mở từ nút So sánh. */
  kieu?: PhamVi;
  /** lớp thứ nhất chọn sẵn */
  lopA?: string | undefined;
  onChonHe(): void;
  phamViLonLat: ToaDo[] | null;
  onKhoanh(): void;
  onXong(p: PhienPhanTich): void;
  onDong(): void;
}

type PhamVi = "tat-ca" | "hai-lop" | "chon-lop";
interface LopSo { id: string; tab: string; tenTab: string; lop: LopDuLieu }
/** Kết quả còn khớp dữ liệu hiện tại: lớp chưa bị sửa hình, đổi hệ, xóa; tab nguồn còn mở. */
export const phienConDung = (p: PhienPhanTich, dsTab: readonly { id: string; duAn: DuAn }[]) =>
  p.nguon.every(({ tab, lop }) => dsTab.find((t) => t.id === tab)?.duAn.lop.some((l) => l.id === lop.id && l.doiTuong === lop.doiTuong && JSON.stringify(l.he) === JSON.stringify(lop.he)));
/** Lớp tham chiếu hoặc kết quả: có trong danh sách nhưng không tự chọn. */
const laPhu = (l: LopDuLieu) => /^rung-xa:[^:]+:ranh$/.test(l.tenTep ?? "") || l.tenTep === TEP_PHAN_CHONG;

export function HopChongLan({ duAn, tab, tabKhac, kieu, lopA, phamViLonLat, onChonHe, onKhoanh, onXong, onDong }: Props) {
  const coHinh = (l: LopDuLieu) => l.doiTuong.some((d) => d.loai !== "chu");
  // Lớp của tab khác: mã kèm mã tab, vì hai tab mở từ cùng một tệp có lớp trùng mã.
  const [dsSo] = useState((): LopSo[] => [
    ...duAn.lop.filter(coHinh).map((lop) => ({ id: lop.id, tab, tenTab: "", lop })),
    ...tabKhac.flatMap((t) => t.duAn.lop.filter(coHinh).map((lop) => ({ id: `${t.id}/${lop.id}`, tab: t.id, tenTab: t.duAn.ten || "(chưa đặt tên)", lop }))),
  ]);
  const lopVe = dsSo.filter((x) => x.tab === tab), lopKhac = dsSo.filter((x) => x.tab !== tab);
  // Lớp ranh xã (Bản đồ theo xã) chứa mọi lô của xã → so với lớp lô sinh hàng nghìn kết quả "nằm trọn": mặc định không chọn.
  const lopChinh = lopVe.filter((x) => !laPhu(x.lop)), khacChinh = lopKhac.filter((x) => !laPhu(x.lop));
  const deNghi = lopChinh.length >= 2 ? lopChinh : [...lopChinh, ...khacChinh];
  const [pv, datPv] = useState<PhamVi>(kieu ?? (lopChinh.length > 2 ? (lopChinh.length < lopVe.length ? "chon-lop" : "tat-ca") : "hai-lop"));
  const [a, datA] = useState((dsSo.find((x) => x.id === lopA) ?? deNghi[0] ?? dsSo[0])?.id ?? "");
  const [b, datB] = useState((lopA ? (deNghi.find((x) => x.id !== lopA) ?? dsSo.find((x) => x.id !== lopA)) : (deNghi[1] ?? dsSo[1]))?.id ?? "");
  const [chon, datChon] = useState<Set<string>>(() => new Set(lopChinh.filter((x) => x.lop.hien).map((x) => x.id)));
  const [duongKin, datDuongKin] = useState(true);
  const [nguong, datNguong] = useState(String(TUY_CHON_MAC_DINH.nguong));
  const [nguongDt, datNguongDt] = useState(String(TUY_CHON_MAC_DINH.nguongDienTich));
  const [cungLop, datCungLop] = useState(false);
  const [dungKhoanh, datDungKhoanh] = useState(!!phamViLonLat);
  const [boQua, datBoQua] = useState<Set<LoaiKetQua>>(new Set());
  const [loi, datLoi] = useState<string | null>(null);
  const [dang, datDang] = useState(false);
  const [saiSo, datSaiSo] = useState<Record<string, { m: string; canCu: string }>>(() => Object.fromEntries(dsSo.map((x) => [x.id, { m: x.lop.saiSo ? String(x.lop.saiSo.m).replace(".", ",") : "", canCu: x.lop.saiSo?.canCu ?? "" }])));

  // Loại được tính: lựa chọn đã lưu ở lớp, không có thì theo loại bản đồ (rừng: chỉ rừng tự nhiên, rừng trồng). Tính khi cần vì lớp có thể rất lớn.
  const [loaiDat, datLoai] = useState<Record<string, LocLoai | null>>({});
  const [macDinh] = useState(() => new Map<string, LocLoai | null>());
  const loaiCua = (x: LopSo): LocLoai | null => {
    if (x.id in loaiDat) return loaiDat[x.id]!;
    if (!macDinh.has(x.id)) macDinh.set(x.id, locCua(x.lop));
    return macDinh.get(x.id)!;
  };

  // Hai lớp: giữ đúng thứ tự A, B đã chọn; lớp A trong kết quả là lớp A ở đây.
  const ds = pv === "tat-ca" ? lopVe : pv === "hai-lop" ? [a, b].flatMap((id) => dsSo.find((x) => x.id === id) ?? []) : dsSo.filter((x) => chon.has(x.id));
  const so = (s: string) => Number(s.replace(",", "."));

  // Hệ phẳng để tính: hệ làm việc của dự án, hoặc hệ phẳng của chính các lớp đang so. Khác nhau thì người dùng chọn.
  const dsHe: { he: HeToaDo; ten: string }[] = [];
  const themHe = (he: HeToaDo | null, ten: string) => { if (he && !laHeDiaLy(he) && !dsHe.some((x) => chuoiProj(x.he) === chuoiProj(he))) dsHe.push({ he, ten: `${tenHe(he)} (${ten})` }); };
  themHe(duAn.heLamViec, "Hệ làm việc");
  for (const x of ds) themHe(x.lop.he, `hệ của lớp ${x.lop.ten}`);
  const [heChon, datHeChon] = useState("");
  const cungHe = new Set(ds.map((x) => (x.lop.he ? chuoiProj(x.lop.he) : ""))).size === 1;
  const he = dsHe.find((x) => chuoiProj(x.he) === heChon)?.he ?? (duAn.heLamViec && !laHeDiaLy(duAn.heLamViec) ? duAn.heLamViec : cungHe ? (dsHe[0]?.he ?? null) : null);

  const chay = () => {
    datLoi(null);
    if (pv === "hai-lop" && a === b) return datLoi("Chọn hai lớp khác nhau.");
    if (ds.length < (cungLop ? 1 : 2)) return datLoi("Cần ít nhất hai lớp (hoặc một lớp khi bật so sánh trong cùng lớp).");
    if (!(so(nguong) >= 0) || !(so(nguongDt) >= 0)) return datLoi("Ngưỡng phải là số không âm.");
    const dsLop = ds.map((x) => ({ ...x.lop, id: x.id, ten: x.tenTab ? `${x.lop.ten} [${x.tenTab}]` : x.lop.ten }));
    const thieu = dsLop.filter((l) => !l.he);
    if (!thieu.length && !he) return datLoi(dsHe.length ? 'Các lớp khác hệ tọa độ: chọn hệ ở ô "Tính trên hệ".' : 'Các lớp đang ở kinh, vĩ độ: bấm "Chọn hệ làm việc…" để có hệ phẳng tính diện tích.');
    // Kiểm tra hệ ngay (báo lỗi tức thì), phần nặng (đổi hệ + phân tích) chạy ở luồng nền.
    try {
      chonHePhanTich(dsLop, he);
    } catch (e) {
      return datLoi(thongDiepLoi(e));
    }
    // Sai số: để trống hết là không xét; đã khai một lớp thì phải khai đủ, phần mềm không tự lấy số thay.
    const coKhai = ds.some((x) => saiSo[x.id]!.m.trim());
    if (coKhai) for (const x of ds) {
      const v = saiSo[x.id]!;
      if (!v.m.trim()) return datLoi(`Chưa nhập sai số của lớp "${x.lop.ten}" (nhập 0 nếu coi ranh của lớp này là chuẩn).`);
      if (!(so(v.m) >= 0)) return datLoi(`Sai số của lớp "${x.lop.ten}" phải là số không âm, tính bằng mét.`);
      if (so(v.m) > 0 && !v.canCu.trim()) return datLoi(`Ghi căn cứ của sai số lớp "${x.lop.ten}".`);
    }
    const trong = ds.find((x) => loaiCua(x)?.giu.length === 0);
    if (trong) return datLoi(`Lớp "${trong.lop.ten}" chưa có loại nào được tính. Tích ít nhất một loại, hoặc chọn "Mọi đối tượng".`);
    const loaiTinh = Object.fromEntries(ds.flatMap((x) => { const f = loaiCua(x); return f ? [[x.id, f]] : []; }));
    const ssCua = (id: string): SaiSoLop | undefined => (coKhai ? { m: so(saiSo[id]!.m), canCu: saiSo[id]!.canCu.trim() } : undefined);
    const tuyChonNen: Omit<TuyChonPhanTich, "phamVi"> = {
      nguong: so(nguong),
      nguongDienTich: so(nguongDt),
      trongCungLop: cungLop,
      capLop: pv === "hai-lop" ? [[a, b]] : capCanSo(dsLop, cungLop),
      boQua: [...boQua],
      duongKinLaVung: duongKin,
      saiSo: coKhai ? Object.fromEntries(ds.map((x) => [x.id, so(saiSo[x.id]!.m)])) : null,
      ...(Object.keys(loaiTinh).length ? { loaiTinh } : {}),
    };
    datDang(true);
    goiNen("phanTichLop", [dsLop, he, tuyChonNen, dungKhoanh && phamViLonLat ? phamViLonLat : null])
      .then((r) => {
        const { phamVi, ...conLai } = r;
        onXong({
          ...conLai,
          tuyChon: { ...tuyChonNen, phamVi },
          moTaPhamVi: `${pv === "hai-lop" ? `So "${dsLop[0]!.ten}" (A) với "${dsLop[1]!.ten}" (B)` : pv === "chon-lop" ? "Các lớp đã chọn" : "Tất cả lớp"}${phamVi ? ", trong vùng khoanh trên bản đồ" : ""}${tuyChonNen.capLop && pv !== "hai-lop" ? ", không so các bản đồ tỉnh với nhau" : ""}${cungLop ? ", gồm cả trong cùng lớp" : ""}`,
          dsLop: dsLop.map((l) => ({ ten: l.ten, tenTep: l.tenTep, soDoiTuong: l.doiTuong.length, saiSo: ssCua(l.id), loaiTinh: loaiTinh[l.id] ?? null })),
          nguon: ds.map((x) => ({ tab: x.tab, lop: x.lop })),
          luc: new Date().toISOString(),
          vao: { dsLop: dsLop.map((l) => ({ ...l, saiSo: ssCua(l.id) })), heDuAn: he, tuyChon: tuyChonNen, phamViLonLat: dungKhoanh ? phamViLonLat : null },
        });
      })
      .catch((e: Error) => {
        datLoi(e instanceof LoiChuanBi ? e.message : `Lỗi phân tích: ${e.message}`);
        datDang(false);
      });
  };

  const nhom = [{ id: tab, ten: "Tab đang mở", ds: lopVe }, ...tabKhac.map((t) => ({ id: t.id, ten: `Tab "${t.duAn.ten}"`, ds: lopKhac.filter((x) => x.tab === t.id) }))].filter((g) => g.ds.length);
  return (
    <Hop tieuDe="Kiểm tra chồng lấn, trùng ranh, giao cắt" rong={820} onDong={onDong}
      chan={<>
        {loi && <span className="loi">{loi}</span>}
        <button onClick={onDong}>Hủy</button>
        <button className="chinh" onClick={chay} disabled={dang} data-nut="chay-chong-lan">{dang ? "Đang phân tích…" : "Chạy kiểm tra"}</button>
      </>}>
      <div className="luoi-2">
        <div className="cot">
          <fieldset>
            <legend>Phạm vi so sánh</legend>
            <label className="chk"><input type="radio" checked={pv === "tat-ca"} onChange={() => datPv("tat-ca")} /> Tất cả lớp có hình{tabKhac.length ? " của tab này" : ""} ({lopVe.length})</label>
            <label className="chk"><input type="radio" checked={pv === "hai-lop"} onChange={() => datPv("hai-lop")} /> Hai bản vẽ / hai lớp</label>
            {pv === "hai-lop" && (
              <div className="luoi-2 nho">
                {([["A", a, datA, "lop-a"], ["B", b, datB, "lop-b"]] as const).map(([n, v, dat, ma]) => (
                  <label key={n}>Lớp {n}
                    <select value={v} title={dsSo.find((x) => x.id === v)?.lop.ten} data-truong={ma} onChange={(e) => dat(e.target.value)}>
                      {nhom.map((g) => (tabKhac.length ? <optgroup key={g.id} label={g.ten}>{g.ds.map((x) => <option key={x.id} value={x.id}>{x.lop.ten}</option>)}</optgroup> : g.ds.map((x) => <option key={x.id} value={x.id}>{x.lop.ten}</option>)))}
                    </select>
                  </label>
                ))}
              </div>
            )}
            <label className="chk"><input type="radio" checked={pv === "chon-lop"} onChange={() => datPv("chon-lop")} /> Các lớp được chọn</label>
            {pv === "chon-lop" && (
              <div className="ds-chon">
                {nhom.map((g) => <Fragment key={g.id}>
                  {tabKhac.length > 0 && <b className="ten-nhom">{g.ten}</b>}
                  {g.ds.map(({ id, lop: l }) => (
                    <label key={id} className="chk">
                      <input type="checkbox" checked={chon.has(id)} onChange={(e) => { const s = new Set(chon); e.target.checked ? s.add(id) : s.delete(id); datChon(s); }} />
                      <span className="o-mau" style={{ background: l.kieu.mau }} /> {l.ten} <small>({tenHe(l.he)})</small>
                    </label>
                  ))}
                </Fragment>)}
              </div>
            )}
            <label className="chk" title="Ranh vẽ bằng polyline (Google Earth, CAD) có điểm cuối trùng điểm đầu (sai lệch ≤ ngưỡng khoảng cách) được tính như vùng để ra diện tích chồng lấn"><input type="checkbox" checked={duongKin} onChange={(e) => datDuongKin(e.target.checked)} data-truong="duong-kin" /> Coi đường khép kín là vùng (tính diện tích)</label>
            <label className="chk"><input type="checkbox" checked={cungLop} onChange={(e) => datCungLop(e.target.checked)} /> So sánh cả các đối tượng trong cùng một lớp</label>
            <label className="chk">
              <input type="checkbox" checked={dungKhoanh} disabled={!phamViLonLat} onChange={(e) => datDungKhoanh(e.target.checked)} /> Chỉ trong vùng đã khoanh trên bản đồ {phamViLonLat ? `(${phamViLonLat.length} đỉnh)` : "(chưa khoanh)"}
            </label>
            <button className="nho" onClick={onKhoanh}>Khoanh vùng trên bản đồ…</button>
          </fieldset>
          <fieldset>
            <legend>Hệ tọa độ để tính diện tích</legend>
            {dsHe.length ? (
              <label>Tính trên hệ
                <select value={he ? chuoiProj(he) : ""} onChange={(e) => datHeChon(e.target.value)} data-truong="he-tinh">
                  {!he && <option value="">Chọn hệ…</option>}
                  {dsHe.map((x) => <option key={chuoiProj(x.he)} value={chuoiProj(x.he)}>{x.ten}</option>)}
                </select>
              </label>
            ) : <><small>Các lớp đang so ở kinh, vĩ độ hoặc chưa khai báo hệ, chưa có hệ phẳng để tính mét vuông.</small><button className="nho" onClick={onChonHe}>Chọn hệ làm việc…</button></>}
            <small>Lớp khác hệ được đổi về hệ này trên bản sao, dữ liệu gốc giữ nguyên. Diện tích đo trên mặt phẳng chiếu của hệ này.{chuKhacHe(ds.map((x) => x.lop), he)}</small>
          </fieldset>
        </div>
        <div className="cot">
          <fieldset>
            <legend>Loại được tính là chồng lấn</legend>
            <small>Bản đồ hiện trạng, quy hoạch 3 loại rừng phủ kín địa bàn, gồm cả lô chưa có rừng, ngoài quy hoạch chỉ vẽ viền. Loại không tích thì không tính, chỉ nêu diện tích để biết.</small>
            <div className="ds-chon ds-loai">
              {ds.map((x) => {
                const f = loaiCua(x), dat = (v: LocLoai | null) => datLoai((c) => ({ ...c, [x.id]: v })), loai = f ? cacLoai(x.lop, f.truong) : [];
                return <div key={x.id} className="khoi-loai" data-loai-lop={x.lop.ten}>
                  <label><b title={x.lop.ten}>{x.lop.ten}{x.tenTab ? ` [${x.tenTab}]` : ""}</b>
                    <select value={f?.truong ?? ""} aria-label={`Cột phân loại của lớp ${x.lop.ten}`} onChange={(e) => dat(e.target.value ? taoLoc(x.lop, e.target.value, giuMacDinh(x.lop, e.target.value)) : null)}>
                      <option value="">Mọi đối tượng</option>
                      {[...new Set([...(f ? [f.truong] : []), ...cotLoai(x.lop)])].map((c) => <option key={c} value={c}>Theo {c === "lop" ? "lớp vẽ (Level, Layer)" : c === "mau" ? "màu trong bản vẽ" : tenCot(c)}</option>)}
                    </select>
                  </label>
                  {f && <>
                    {loai.length > 12 && <span><button className="nho" onClick={() => dat(taoLoc(x.lop, f.truong, loai.map((l) => l.gt)))}>Chọn hết</button> <button className="nho" onClick={() => dat(taoLoc(x.lop, f.truong, []))}>Bỏ hết</button></span>}
                    {loai.slice(0, 200).map((l) => <label key={l.gt} className="chk">
                      <input type="checkbox" checked={f.giu.includes(l.gt)} onChange={(e) => dat({ ...f, giu: e.target.checked ? [...f.giu, l.gt] : f.giu.filter((g) => g !== l.gt) })} />
                      {l.mau && <span className="o-mau" style={l.mau === "none" ? { background: "transparent", border: "1px solid #999" } : { background: l.mau }} />} {l.nhan} <small>({l.so.toLocaleString("vi-VN")})</small>
                    </label>)}
                    {loai.length > 200 && <small>Cột này có {loai.length.toLocaleString("vi-VN")} giá trị, chỉ liệt kê 200. Nên chọn cột khác.</small>}
                  </>}
                </div>;
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend>Ngưỡng sai số</legend>
            <label>Khoảng cách (m) — gần trùng điểm, gần kề, trùng ranh có sai số<input value={nguong} onChange={(e) => datNguong(e.target.value)} data-truong="nguong" /></label>
            <label>Diện tích giao ≤ (m²) coi là sai số dọc ranh, không tính chồng lấn<input value={nguongDt} onChange={(e) => datNguongDt(e.target.value)} /></label>
            <small>Ngưỡng do người dùng quyết định theo độ chính xác của bản đồ nguồn; giá trị điền sẵn chỉ là giá trị khởi đầu của phần mềm, không phải quy định.</small>
          </fieldset>
          <fieldset>
            <legend>Sai số của từng bản đồ (không bắt buộc)</legend>
            <small>Khai để phần mềm phân biệt chỗ chắc chắn chồng với chỗ có thể chỉ do lệch nét. Mét ngoài thực địa = sai số trên bản đồ (mm) × mẫu số tỷ lệ ÷ 1.000. Phần mềm không tự đặt số nào.</small>
            <div className="ds-chon ds-sai-so">
              {ds.map((x) => {
                const dat = (k: "m" | "canCu", v: string) => datSaiSo((c) => ({ ...c, [x.id]: { ...c[x.id]!, [k]: v } }));
                return <div key={x.id} className="hang-sai-so" data-sai-so={x.lop.ten}>
                  <span title={x.lop.ten}>{x.lop.ten}{x.tenTab ? ` [${x.tenTab}]` : ""}</span>
                  <label>± m <input inputMode="decimal" value={saiSo[x.id]!.m} onChange={(e) => dat("m", e.target.value)} aria-label={`Sai số lớp ${x.lop.ten} (m)`} /></label>
                  <input placeholder="Căn cứ (văn bản, thuyết minh bản đồ…)" value={saiSo[x.id]!.canCu} onChange={(e) => dat("canCu", e.target.value)} aria-label={`Căn cứ sai số lớp ${x.lop.ten}`} />
                </div>;
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend>Bỏ qua loại kết quả</legend>
            <div className="ds-chon">
              {(Object.keys(TEN_KET_QUA) as LoaiKetQua[]).map((k) => (
                <label key={k} className="chk">
                  <input type="checkbox" checked={boQua.has(k)} onChange={(e) => { const s = new Set(boQua); e.target.checked ? s.add(k) : s.delete(k); datBoQua(s); }} /> {TEN_KET_QUA[k]}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>
    </Hop>
  );
}
