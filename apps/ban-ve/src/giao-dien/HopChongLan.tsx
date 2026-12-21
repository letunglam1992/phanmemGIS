/** Thiết lập và chạy kiểm tra chồng lấn hình học (JSTS) giữa các lớp. Kết quả hiện ở bảng "Kết quả kiểm tra". */
import { useState } from "react";
import { TEN_KET_QUA, TUY_CHON_MAC_DINH, type KetQuaChongLan, type LoaiKetQua, type ThongKe, type TuyChonPhanTich } from "../loi/phan-tich/chong-lan";
import { LoiChuanBi, chonHePhanTich } from "../loi/phan-tich/chuan-bi";
import { goiNen } from "../nen/may-nen";
import { hamDoi, tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import type { DuAn, LopDuLieu, ToaDo } from "../loi/kieu";
import { Hop } from "./Hop";

export interface PhienPhanTich {
  ketQua: KetQuaChongLan[];
  thongKe: ThongKe;
  he: HeToaDo;
  tuyChon: TuyChonPhanTich;
  moTaPhamVi: string;
  dsLop: { ten: string; tenTep?: string; soDoiTuong: number }[];
  luc: string;
}

interface Props {
  duAn: DuAn;
  phamViLonLat: ToaDo[] | null;
  onKhoanh(): void;
  onXong(p: PhienPhanTich): void;
  onDong(): void;
}

type PhamVi = "tat-ca" | "hai-lop" | "chon-lop";

export function HopChongLan({ duAn, phamViLonLat, onKhoanh, onXong, onDong }: Props) {
  const lopVe = duAn.lop.filter((l) => l.doiTuong.some((d) => d.loai !== "chu"));
  // Lớp ranh xã (Bản đồ theo xã) chứa mọi lô của xã → so với lớp lô sinh hàng nghìn kết quả "nằm trọn": mặc định không chọn.
  const laRanhXa = (l: LopDuLieu) => /^rung-xa:[^:]+:ranh$/.test(l.tenTep ?? "");
  const coRanh = lopVe.some(laRanhXa);
  const lopChinh = lopVe.filter((l) => !laRanhXa(l));
  const [pv, datPv] = useState<PhamVi>(lopVe.length === 2 ? "hai-lop" : coRanh && lopChinh.length >= 2 ? "chon-lop" : "tat-ca");
  const [a, datA] = useState(lopVe[0]?.id ?? "");
  const [b, datB] = useState(lopVe[1]?.id ?? "");
  const [chon, datChon] = useState<Set<string>>(() => new Set(lopVe.filter((l) => l.hien && !laRanhXa(l)).map((l) => l.id)));
  const [duongKin, datDuongKin] = useState(true);
  const [nguong, datNguong] = useState(String(TUY_CHON_MAC_DINH.nguong));
  const [nguongDt, datNguongDt] = useState(String(TUY_CHON_MAC_DINH.nguongDienTich));
  const [cungLop, datCungLop] = useState(false);
  const [dungKhoanh, datDungKhoanh] = useState(!!phamViLonLat);
  const [boQua, datBoQua] = useState<Set<LoaiKetQua>>(new Set());
  const [loi, datLoi] = useState<string | null>(null);
  const [dang, datDang] = useState(false);

  const dsId = pv === "tat-ca" ? lopVe.map((l) => l.id) : pv === "hai-lop" ? [a, b] : [...chon];
  const so = (s: string) => Number(s.replace(",", "."));

  const chay = () => {
    datLoi(null);
    const ds = lopVe.filter((l) => dsId.includes(l.id));
    if (pv === "hai-lop" && a === b) return datLoi("Chọn hai lớp khác nhau.");
    if (ds.length < (cungLop ? 1 : 2)) return datLoi("Cần ít nhất hai lớp (hoặc một lớp khi bật so sánh trong cùng lớp).");
    if (!(so(nguong) >= 0) || !(so(nguongDt) >= 0)) return datLoi("Ngưỡng phải là số không âm.");
    // Kiểm tra hệ ngay (báo lỗi tức thì), phần nặng (đổi hệ + phân tích) chạy ở luồng nền.
    try {
      chonHePhanTich(ds, duAn.heLamViec);
    } catch (e) {
      return datLoi(e instanceof LoiChuanBi ? e.message : String(e));
    }
    const tuyChonNen: Omit<TuyChonPhanTich, "phamVi"> = {
      nguong: so(nguong),
      nguongDienTich: so(nguongDt),
      trongCungLop: cungLop,
      capLop: pv === "hai-lop" ? [[a, b]] : null,
      boQua: [...boQua],
      duongKinLaVung: duongKin,
    };
    datDang(true);
    goiNen("phanTichLop", [ds, duAn.heLamViec, tuyChonNen, dungKhoanh && phamViLonLat ? phamViLonLat : null])
      .then((r) => {
        const { phamVi, ...conLai } = r;
        onXong({
          ...conLai,
          tuyChon: { ...tuyChonNen, phamVi },
          moTaPhamVi: `${pv === "hai-lop" ? "Hai lớp" : pv === "chon-lop" ? "Các lớp đã chọn" : "Tất cả lớp"}${phamVi ? ", trong vùng khoanh trên bản đồ" : ""}${cungLop ? ", gồm cả trong cùng lớp" : ""}`,
          dsLop: ds.map((l) => ({ ten: l.ten, tenTep: l.tenTep, soDoiTuong: l.doiTuong.length })),
          luc: new Date().toISOString(),
        });
      })
      .catch((e: Error) => {
        datLoi(e instanceof LoiChuanBi ? e.message : `Lỗi phân tích: ${e.message}`);
        datDang(false);
      });
  };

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
            <label className="chk"><input type="radio" checked={pv === "tat-ca"} onChange={() => datPv("tat-ca")} /> Tất cả lớp có hình ({lopVe.length})</label>
            <label className="chk"><input type="radio" checked={pv === "hai-lop"} onChange={() => datPv("hai-lop")} /> Hai bản vẽ / hai lớp</label>
            {pv === "hai-lop" && (
              <div className="luoi-2 nho">
                <label>Lớp A<select value={a} title={lopVe.find((l) => l.id === a)?.ten} data-truong="lop-a" onChange={(e) => datA(e.target.value)}>{lopVe.map((l) => <option key={l.id} value={l.id}>{l.ten}</option>)}</select></label>
                <label>Lớp B<select value={b} title={lopVe.find((l) => l.id === b)?.ten} data-truong="lop-b" onChange={(e) => datB(e.target.value)}>{lopVe.map((l) => <option key={l.id} value={l.id}>{l.ten}</option>)}</select></label>
              </div>
            )}
            <label className="chk"><input type="radio" checked={pv === "chon-lop"} onChange={() => datPv("chon-lop")} /> Các lớp được chọn</label>
            {pv === "chon-lop" && (
              <div className="ds-chon">
                {lopVe.map((l) => (
                  <label key={l.id} className="chk">
                    <input type="checkbox" checked={chon.has(l.id)} onChange={(e) => { const s = new Set(chon); e.target.checked ? s.add(l.id) : s.delete(l.id); datChon(s); }} />
                    <span className="o-mau" style={{ background: l.kieu.mau }} /> {l.ten} <small>({tenHe(l.he)})</small>
                  </label>
                ))}
              </div>
            )}
            <label className="chk" title="Ranh vẽ bằng polyline (Google Earth, CAD) có điểm cuối trùng điểm đầu (sai lệch ≤ ngưỡng khoảng cách) được tính như vùng để ra diện tích chồng lấn"><input type="checkbox" checked={duongKin} onChange={(e) => datDuongKin(e.target.checked)} data-truong="duong-kin" /> Coi đường khép kín là vùng (tính diện tích)</label>
            <label className="chk"><input type="checkbox" checked={cungLop} onChange={(e) => datCungLop(e.target.checked)} /> So sánh cả các đối tượng trong cùng một lớp</label>
            <label className="chk">
              <input type="checkbox" checked={dungKhoanh} disabled={!phamViLonLat} onChange={(e) => datDungKhoanh(e.target.checked)} /> Chỉ trong vùng đã khoanh trên bản đồ {phamViLonLat ? `(${phamViLonLat.length} đỉnh)` : "(chưa khoanh)"}
            </label>
            <button className="nho" onClick={onKhoanh}>Khoanh vùng trên bản đồ…</button>
          </fieldset>
        </div>
        <div className="cot">
          <fieldset>
            <legend>Ngưỡng sai số</legend>
            <label>Khoảng cách (m) — gần trùng điểm, gần kề, trùng ranh có sai số<input value={nguong} onChange={(e) => datNguong(e.target.value)} data-truong="nguong" /></label>
            <label>Diện tích giao ≤ (m²) coi là sai số dọc ranh, không tính chồng lấn<input value={nguongDt} onChange={(e) => datNguongDt(e.target.value)} /></label>
            <small>Ngưỡng do người dùng quyết định theo độ chính xác của bản đồ nguồn; giá trị điền sẵn chỉ là giá trị khởi đầu của phần mềm, không phải quy định.</small>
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
          <p className="tt">Hệ phân tích: {duAn.heLamViec ? tenHe(duAn.heLamViec) : "hệ chung của các lớp (khác hệ thì cần chọn Hệ làm việc của dự án)"}. Mọi phép tính diện tích, khoảng cách làm trên hệ phẳng (mét).</p>
        </div>
      </div>
    </Hop>
  );
}
