/** Bắt đầu làm việc: tạo dự án mới (tên, địa điểm, đơn vị, hệ tọa độ), mở dự án đã có hoặc khôi phục bản tự lưu. */
import { useEffect, useState } from "react";
import { Hop } from "./Hop";
import { ChonHe } from "./ChonHe";
import { taiRanh, type Ranh } from "./ranh-xa";
import { tabLanTruoc, type MucTuLuu } from "./kho-du-an";
import type { HeToaDo } from "../loi/he-toa-do";
import type { DuAnGanDay } from "../loi/mau-luu";
import type { TaiKhoan } from "../loi/tai-khoan";

export interface DuAnTao {
  ten: string;
  he: HeToaDo | null;
  donVi: string;
  xa: Ranh | null;
  luuMacDinh: boolean;
}
export function HopBatDau({ onHuongDan, tk, heMacDinh, tuLuu, ganDay, onMoGanDay, onBoGanDay, onTao, onMo, onKhoiPhuc, onDong }: {
  onHuongDan(): void; tk: TaiKhoan; heMacDinh: HeToaDo | null; tuLuu: MucTuLuu[]; ganDay: DuAnGanDay[]; /** trả lỗi, "" khi hủy, null khi đã mở */ onMoGanDay(noi: string): Promise<string | null>; onBoGanDay(noi: string): DuAnGanDay[]; onTao(d: DuAnTao): void; onMo(): void; onKhoiPhuc(ds: MucTuLuu[]): void; onDong(): void;
}) {
  const [ten, datTen] = useState("");
  const [donVi, datDonVi] = useState(tk.donVi);
  const [he, datHe] = useState(heMacDinh);
  const [macDinh, datMacDinh] = useState(!heMacDinh);
  const [xa, datXa] = useState("");
  const [ds, datDs] = useState<Ranh[]>([]);
  useEffect(() => void taiRanh().then((r) => datDs([...r].sort((a, b) => a.ten.localeCompare(b.ten, "vi"))), () => {}), []);
  const [gan, datGan] = useState(ganDay);
  const [loiGan, datLoiGan] = useState("");
  const doiHe = JSON.stringify(he) !== JSON.stringify(heMacDinh);
  return (
    <Hop tieuDe="Tạo dự án mới" rong={720} onDong={onDong}
      chan={<>
        <button onClick={onMo} data-nut="bd-mo">Mở dự án đã có…</button>
        <button onClick={onHuongDan} data-nut="bd-huong-dan">Hướng dẫn từng bước</button>
        <span className="gian" />
        <button onClick={onDong} data-nut="bd-bo-qua">Bỏ qua</button>
        <button className="chinh" disabled={!ten.trim()} onClick={() => onTao({ ten: ten.trim(), he, donVi: donVi.trim(), xa: ds.find((x) => String(x.stt) === xa) ?? null, luuMacDinh: macDinh && doiHe && !!he })} data-nut="bd-tao">Tạo dự án</button>
      </>}>
      {tuLuu.length > 0 && (
        <div className="bd-tu-luu">
          <b>Làm tiếp dự án tự lưu gần nhất</b>
          {tuLuu.slice(0, 4).map((t) => <button key={t.khoa} onClick={() => onKhoiPhuc([t])} data-nut="bd-khoi-phuc"><b>{t.duAn.ten}</b> · {t.duAn.lop.length} lớp · {new Date(t.luc).toLocaleString("vi-VN")}</button>)}
          {tabLanTruoc(tuLuu).length > 1 && <button onClick={() => onKhoiPhuc(tabLanTruoc(tuLuu))} data-nut="bd-khoi-phuc-het">Mở lại cả <b>{tabLanTruoc(tuLuu).length} tab</b> của lần trước</button>}
        </div>
      )}
      {gan.length > 0 && (
        <div className="bd-gan-day">
          <b>Dự án mở gần đây</b>
          {gan.map((d) => <div key={d.noi}><button onClick={() => void onMoGanDay(d.noi).then((l) => l !== null && datLoiGan(l))} title={d.noi} data-nut="bd-gan-day"><b>{d.ten}</b> · {new Date(d.luc).toLocaleString("vi-VN")}<small>{d.noi}</small></button><button className="nho" onClick={() => datGan(onBoGanDay(d.noi))} title="Bỏ khỏi danh sách (không xóa tệp)" aria-label={`Bỏ ${d.ten} khỏi danh sách`}>×</button></div>)}
          {loiGan && <small className="loi">{loiGan}</small>}
        </div>
      )}
      <label>Tên dự án<input value={ten} onChange={(e) => datTen(e.target.value)} placeholder="Ví dụ: Khu tái định cư bản…" data-truong="bd-ten" /></label>
      <div className="luoi-2">
        <label>Xã, phường thực hiện (không bắt buộc)
          <select value={xa} onChange={(e) => datXa(e.target.value)} data-truong="bd-xa">
            <option value="">Chưa chọn</option>
            {ds.map((x) => <option key={x.stt} value={x.stt}>{x.ten}</option>)}
          </select>
        </label>
        <label>Đơn vị (không bắt buộc)<input value={donVi} onChange={(e) => datDonVi(e.target.value)} data-truong="bd-don-vi" /></label>
      </div>
      <small>Chọn xã thì bản đồ phóng tới xã đó. Tên dự án và đơn vị được điền sẵn vào khung tên khi in bản đồ.</small>
      <fieldset>
        <legend>Hệ tọa độ</legend>
        <ChonHe giaTri={he} onDoi={datHe} nhan="Hệ làm việc của dự án" />
        <small>Có thể để "chưa khai báo": phần mềm nhắc lại khi cần, hoặc lấy theo hệ đã khai của bản vẽ mở vào. Không tự đoán kinh tuyến trục.</small>
        {he && doiHe && <label className="chk"><input type="checkbox" checked={macDinh} onChange={(e) => datMacDinh(e.target.checked)} data-truong="bd-mac-dinh" /> Dùng hệ này cho các dự án sau</label>}
      </fieldset>
    </Hop>
  );
}
