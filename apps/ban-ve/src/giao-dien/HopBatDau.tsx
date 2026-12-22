/** Bắt đầu làm việc: tạo dự án mới (tên, địa điểm, đơn vị, hệ tọa độ), mở dự án đã có hoặc khôi phục bản tự lưu. */
import { useEffect, useState } from "react";
import { Hop } from "./Hop";
import { ChonHe } from "./ChonHe";
import { taiRanh, type Ranh } from "./ranh-xa";
import type { BanTuLuu } from "./kho-du-an";
import type { HeToaDo } from "../loi/he-toa-do";
import type { TaiKhoan } from "../loi/tai-khoan";

export interface DuAnTao {
  ten: string;
  he: HeToaDo | null;
  donVi: string;
  xa: Ranh | null;
  luuMacDinh: boolean;
}
export function HopBatDau({ tk, heMacDinh, tuLuu, onTao, onMo, onKhoiPhuc, onDong }: {
  tk: TaiKhoan; heMacDinh: HeToaDo | null; tuLuu: BanTuLuu[]; onTao(d: DuAnTao): void; onMo(): void; onKhoiPhuc(t: BanTuLuu): void; onDong(): void;
}) {
  const [ten, datTen] = useState("");
  const [donVi, datDonVi] = useState(tk.donVi);
  const [he, datHe] = useState(heMacDinh);
  const [macDinh, datMacDinh] = useState(false);
  const [xa, datXa] = useState("");
  const [ds, datDs] = useState<Ranh[]>([]);
  useEffect(() => void taiRanh().then((r) => datDs([...r].sort((a, b) => a.ten.localeCompare(b.ten, "vi"))), () => {}), []);
  const doiHe = JSON.stringify(he) !== JSON.stringify(heMacDinh);
  return (
    <Hop tieuDe="Tạo dự án mới" rong={720} onDong={onDong}
      chan={<>
        <button onClick={onMo} data-nut="bd-mo">Mở dự án đã có…</button>
        <span className="gian" />
        <button onClick={onDong} data-nut="bd-bo-qua">Bỏ qua</button>
        <button className="chinh" disabled={!ten.trim()} onClick={() => onTao({ ten: ten.trim(), he, donVi: donVi.trim(), xa: ds.find((x) => String(x.stt) === xa) ?? null, luuMacDinh: macDinh && doiHe && !!he })} data-nut="bd-tao">Tạo dự án</button>
      </>}>
      {tuLuu.length > 0 && (
        <div className="bd-tu-luu">
          <b>Làm tiếp dự án tự lưu gần nhất</b>
          {tuLuu.map((t) => <button key={t.luc} onClick={() => onKhoiPhuc(t)} data-nut="bd-khoi-phuc"><b>{t.duAn.ten}</b> · {t.duAn.lop.length} lớp · {new Date(t.luc).toLocaleString("vi-VN")}</button>)}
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
        <small>Có thể để "chưa khai báo" và chọn sau. Phần mềm không tự đoán kinh tuyến trục.</small>
        {he && doiHe && <label className="chk"><input type="checkbox" checked={macDinh} onChange={(e) => datMacDinh(e.target.checked)} data-truong="bd-mac-dinh" /> Dùng hệ này cho các dự án sau</label>}
      </fieldset>
    </Hop>
  );
}
