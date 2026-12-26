/**
 * Nhập bảng tọa độ (Excel, CSV, TXT, OCR từ ảnh, dán trực tiếp): chọn trang, dòng tiêu đề, cột X/Y/tên/STT/nhóm,
 * quy ước trục, kiểu đối tượng, hệ tọa độ; xem trước và danh sách dòng lỗi trước khi tạo lớp. Không tự sửa số liệu.
 */
import { useMemo, useState } from "react";
import { docDiemTuBang, goiYCot, taoDoiTuong, type AnhXaCot, type KieuTao, type O, type ThuTuTruc } from "../loi/nhap/bang";
import { kiemTraBatThuong, laHeDiaLy, type HeToaDo } from "../loi/he-toa-do";
import { taoLop, type LopDuLieu, type NguonLop } from "../loi/kieu";
import { ChonHe } from "./ChonHe";
import { Hop } from "./Hop";

interface Props {
  tenTep: string;
  nguon: NguonLop;
  trang: { ten: string; bang: O[][] }[];
  ghiChu: string;
  thuTuLop: number;
  heGoiY: HeToaDo | null;
  onXong(lop: LopDuLieu): void;
  onDong(): void;
}

const TEN_THU_TU: Record<ThuTuTruc, string> = {
  X_BAC: "X = Bắc, Y = Đông (quy ước trắc địa VN-2000)",
  X_DONG: "X = Đông, Y = Bắc (quy ước CAD)",
  KINH_VI: "X = kinh độ, Y = vĩ độ",
  VI_KINH: "X = vĩ độ, Y = kinh độ",
};
const TEN_KIEU: Record<KieuTao, string> = {
  diem: "Điểm riêng lẻ",
  duong: "Đường nối theo thứ tự dòng",
  vung: "Vùng khép kín (thửa, ranh)",
  "diem-va-duong": "Điểm + đường nối",
  "diem-va-vung": "Điểm + vùng khép kín",
};
const tenCot = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

export function HopNhapBang(p: Props) {
  const [iTrang, datITrang] = useState(() => Math.max(0, p.trang.findIndex((t) => t.bang.length > 1)));
  const bang = p.trang[iTrang]?.bang ?? [];
  const goiY = useMemo(() => goiYCot(bang), [bang]);
  const [ax, datAx] = useState<AnhXaCot>(goiY);
  const [daGoiYCho, datDaGoiYCho] = useState(iTrang);
  if (daGoiYCho !== iTrang) {
    datDaGoiYCho(iTrang);
    datAx(goiY);
  }
  const [kieu, datKieu] = useState<KieuTao>("diem-va-vung");
  const [he, datHe] = useState<HeToaDo | null>(p.heGoiY);
  const [ten, datTen] = useState(p.tenTep.replace(/\.[^.]+$/, ""));

  const soCot = Math.max(0, ...bang.slice(0, 200).map((d) => d.length));
  const kq = useMemo(() => docDiemTuBang(bang, ax), [bang, ax]);
  const tao = useMemo(() => taoDoiTuong(kq.diem, kieu), [kq, kieu]);
  const laDiaLyTruc = ax.thuTu === "KINH_VI" || ax.thuTu === "VI_KINH";
  const loiHe =
    he && laHeDiaLy(he) !== laDiaLyTruc
      ? laDiaLyTruc
        ? "Quy ước trục là kinh/vĩ độ nhưng hệ đã chọn là hệ phẳng (mét)."
        : "Hệ đã chọn là kinh/vĩ độ nhưng quy ước trục là X/Y phẳng."
      : null;
  const batThuong = useMemo(() => {
    if (!he || loiHe) return [];
    const ds: string[] = [];
    for (const d of kq.diem.slice(0, 2000)) {
      const c = kiemTraBatThuong(d.toaDo, he);
      if (c.length) ds.push(`Dòng ${d.dong} (${d.ten || d.stt}): ${c.join("; ")}`);
      if (ds.length > 30) break;
    }
    return ds;
  }, [kq, he, loiHe]);

  const chonCot = (k: "cotX" | "cotY" | "cotTen" | "cotStt" | "cotNhom", batBuoc: boolean) => (
    <select value={ax[k] ?? ""} onChange={(e) => datAx({ ...ax, [k]: e.target.value === "" ? null : Number(e.target.value) })} data-truong={k}>
      {!batBuoc && <option value="">— không —</option>}
      {Array.from({ length: soCot }, (_, i) => (
        <option key={i} value={i}>
          {tenCot(i)}
          {ax.dongTieuDe !== null && bang[ax.dongTieuDe]?.[i] != null ? ` — ${String(bang[ax.dongTieuDe]![i]).slice(0, 24)}` : ""}
        </option>
      ))}
    </select>
  );

  const loiNghiemTrong = kq.loi.filter((l) => !l.vanTaoDiem);
  const nhap = () => {
    const lop = taoLop(ten.trim() || p.tenTep, p.nguon, he, tao.doiTuong, p.thuTuLop);
    lop.tenTep = p.tenTep;
    lop.canhBao = [
      `${p.ghiChu}; trang "${p.trang[iTrang]?.ten}"; ${kq.diem.length}/${kq.soDongDuLieu} dòng thành điểm; ${TEN_THU_TU[ax.thuTu]}.`,
      ...kq.loi.map((l) => `Dòng ${l.dong}: ${l.moTa}${l.vanTaoDiem ? "" : " — đã bỏ qua"}`),
      ...tao.canhBao,
      ...(he ? [] : ["Chưa khai báo hệ tọa độ: lớp chưa hiển thị trên ảnh nền, chưa phân tích chéo với lớp khác."]),
    ];
    p.onXong(lop);
  };

  return (
    <Hop tieuDe={`Nhập bảng tọa độ — ${p.tenTep}`} rong={1100} onDong={p.onDong}
      chan={<>
        <span className="tt">{kq.diem.length} điểm hợp lệ · {loiNghiemTrong.length} dòng bị bỏ qua · {kq.loi.length - loiNghiemTrong.length} cảnh báo · {tao.doiTuong.length} đối tượng</span>
        <button onClick={p.onDong}>Hủy</button>
        <button className="chinh" disabled={!kq.diem.length || !!loiHe} onClick={nhap} data-nut="tao-lop">Tạo lớp từ bảng</button>
      </>}>
      {p.ghiChu.includes("\n") && (
        <div className="ghi-chu-nguon" data-ghi-chu="nguon">{p.ghiChu.split("\n").map((d, i) => <p key={i} className={i ? "canh-bao" : "chu-phu"}>{d}</p>)}</div>
      )}
      <div className="luoi-2">
        <div className="cot">
          {p.trang.length > 1 && (
            <label>
              Trang tính
              <select value={iTrang} onChange={(e) => datITrang(Number(e.target.value))}>
                {p.trang.map((t, i) => <option key={i} value={i}>{t.ten} ({t.bang.length} dòng)</option>)}
              </select>
            </label>
          )}
          <label>
            Tên lớp
            <input value={ten} onChange={(e) => datTen(e.target.value)} />
          </label>
          <label>
            Dòng tiêu đề
            <select value={ax.dongTieuDe ?? ""} onChange={(e) => datAx({ ...ax, dongTieuDe: e.target.value === "" ? null : Number(e.target.value) })}>
              <option value="">— không có —</option>
              {bang.slice(0, 30).map((_, i) => <option key={i} value={i}>Dòng {i + 1}</option>)}
            </select>
          </label>
          <div className="luoi-2 nho">
            <label>Cột X {chonCot("cotX", true)}</label>
            <label>Cột Y {chonCot("cotY", true)}</label>
            <label>Cột tên điểm {chonCot("cotTen", false)}</label>
            <label>Cột STT {chonCot("cotStt", false)}</label>
            <label>Cột nhóm (thửa/vùng) {chonCot("cotNhom", false)}</label>
          </div>
          <label>
            Quy ước trục
            <select value={ax.thuTu} onChange={(e) => datAx({ ...ax, thuTu: e.target.value as ThuTuTruc })} data-truong="thu-tu">
              {(Object.keys(TEN_THU_TU) as ThuTuTruc[]).map((k) => <option key={k} value={k}>{TEN_THU_TU[k]}</option>)}
            </select>
          </label>
          <label>
            Tạo đối tượng
            <select value={kieu} onChange={(e) => datKieu(e.target.value as KieuTao)}>
              {(Object.keys(TEN_KIEU) as KieuTao[]).map((k) => <option key={k} value={k}>{TEN_KIEU[k]}</option>)}
            </select>
          </label>
          <ChonHe giaTri={he} onDoi={datHe} nhan="Hệ tọa độ của bảng" mau={kq.diem[kq.diem.length >> 1]?.toaDo ?? null} />
          {loiHe && <div className="loi">{loiHe}</div>}
          {goiY.lyDo.length > 0 && (
            <details>
              <summary>Căn cứ gợi ý cột ({goiY.lyDo.length})</summary>
              <ul>{goiY.lyDo.map((l, i) => <li key={i}>{l}</li>)}</ul>
            </details>
          )}
        </div>
        <div className="cot">
          <div className="xem-truoc">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  {Array.from({ length: soCot }, (_, i) => (
                    <th key={i} className={i === ax.cotX ? "cot-x" : i === ax.cotY ? "cot-y" : i === ax.cotTen ? "cot-ten" : ""}>
                      {tenCot(i)}
                      {i === ax.cotX ? " · X" : i === ax.cotY ? " · Y" : i === ax.cotTen ? " · Tên" : i === ax.cotStt ? " · STT" : i === ax.cotNhom ? " · Nhóm" : ""}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bang.slice(0, 80).map((d, r) => {
                  const loi = kq.loi.find((l) => l.dong === r + 1);
                  return (
                    <tr key={r} className={r === ax.dongTieuDe ? "tieu-de" : loi ? (loi.vanTaoDiem ? "canh-bao" : "loi") : ""} title={loi?.moTa}>
                      <td>{r + 1}</td>
                      {Array.from({ length: soCot }, (_, i) => <td key={i}>{d[i] == null ? "" : String(d[i])}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {bang.length > 80 && <div className="tt">… còn {bang.length - 80} dòng (vẫn được nhập đủ)</div>}
          </div>
          {(kq.loi.length > 0 || batThuong.length > 0) && (
            <div className="ds-loi">
              {kq.loi.slice(0, 200).map((l, i) => (
                <div key={i} className={l.vanTaoDiem ? "canh-bao" : "loi"}>Dòng {l.dong}: {l.moTa}{l.vanTaoDiem ? "" : " — bỏ qua"}</div>
              ))}
              {batThuong.map((b, i) => <div key={`b${i}`} className="canh-bao">{b}</div>)}
            </div>
          )}
        </div>
      </div>
    </Hop>
  );
}
