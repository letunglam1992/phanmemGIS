/** Cài đặt mặc định của phần mềm (lưu trên máy). */
import { useState } from "react";
import { Hop } from "./Hop";
import { ChonHe } from "./ChonHe";
import { CAI_DAT_GOC, chuDienTich, type CaiDat } from "../loi/cai-dat";

export function HopCaiDat({ cd, chuaCoHe, onLuu, onDoToc, onDong }: { cd: CaiDat; chuaCoHe: boolean; onLuu(c: CaiDat, apDuAn: boolean): void; onDoToc(): void; onDong(): void }) {
  const [c, datC] = useState(cd);
  const [lan, datLan] = useState(0);
  const [ap, datAp] = useState(true);
  const doi = (x: Partial<CaiDat>) => datC((y) => ({ ...y, ...x }));
  const chk = (k: "hienNhan" | "nhanXa" | "tuBatXa" | "hienTaiXuong" | "mayYeu", nhan: string) => (
    <label className="chk"><input type="checkbox" checked={c[k]} onChange={(e) => doi({ [k]: e.target.checked })} data-truong={`cd-${k}`} /> {nhan}</label>
  );
  return (
    <Hop tieuDe="Cài đặt mặc định" rong={680} onDong={onDong}
      chan={<>
        <button onClick={() => (datC(CAI_DAT_GOC), datLan(lan + 1))} data-nut="cd-goc">Về cài đặt gốc</button>
        <span className="gian" />
        <button onClick={onDong}>Hủy</button>
        <button className="chinh" onClick={() => onLuu(c, ap && chuaCoHe && !!c.heMacDinh)} data-nut="cd-luu">Lưu cài đặt</button>
      </>}>
      <fieldset>
        <legend>Hệ tọa độ</legend>
        <ChonHe key={lan} giaTri={c.heMacDinh} onDoi={(h) => doi({ heMacDinh: h })} nhan="Hệ tọa độ mặc định" />
        <small>Điền sẵn khi tạo dự án, nhập tọa độ, mở bản vẽ; vẫn đổi được từng lần. Không đổi hệ của lớp, dự án đã có. Bản vẽ ở kinh tuyến trục khác phải chọn lại đúng hệ khi mở.</small>
        {chuaCoHe && c.heMacDinh && <label className="chk"><input type="checkbox" checked={ap} onChange={(e) => datAp(e.target.checked)} /> Dùng luôn cho dự án đang mở (dự án này chưa chọn Hệ làm việc)</label>}
      </fieldset>
      <fieldset>
        <legend>Diện tích</legend>
        <div className="luoi-3">
          <label>Đơn vị hiện
            <select value={c.donViDt} onChange={(e) => doi({ donViDt: e.target.value as CaiDat["donViDt"] })} data-truong="cd-don-vi">
              <option value="ca-hai">m² và ha</option>
              <option value="m2">m²</option>
              <option value="ha">ha</option>
            </select>
          </label>
          <label>Số lẻ của m²
            <select value={c.soLeM2} onChange={(e) => doi({ soLeM2: Number(e.target.value) })} disabled={c.donViDt === "ha"}>{[0, 1, 2, 3].map((n) => <option key={n}>{n}</option>)}</select>
          </label>
          <label>Số lẻ của ha
            <select value={c.soLeHa} onChange={(e) => doi({ soLeHa: Number(e.target.value) })} disabled={c.donViDt === "m2"}>{[2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select>
          </label>
        </div>
        <small>Ví dụ: {chuDienTich(336406.2, c)}. Áp dụng cho số đo trên màn hình; báo cáo Word, Excel giữ đủ đơn vị ghi ở từng cột.</small>
      </fieldset>
      <fieldset>
        <legend>Bản đồ, lớp mới</legend>
        <div className="luoi-3">
          <label>Bản đồ nền khi mở
            <select value={c.nen} onChange={(e) => doi({ nen: e.target.value as CaiDat["nen"] })} data-truong="cd-nen">
              <option value="ve-tinh">Ảnh vệ tinh</option>
              <option value="dia-hinh">Địa hình</option>
              <option value="ban-do">Bản đồ đường</option>
              <option value="ngoai-tuyen">Ảnh vệ tinh ngoại tuyến</option>
              <option value="khong">Không nền</option>
            </select>
          </label>
          <label>Độ dày nét
            <select value={c.netDay} onChange={(e) => doi({ netDay: Number(e.target.value) })}>{[1, 1.5, 2, 2.5, 3, 4, 5].map((n) => <option key={n} value={n}>{n.toLocaleString("vi-VN")}</option>)}</select>
          </label>
          <label>Độ đục nền vùng
            <select value={c.doDucNen} onChange={(e) => doi({ doDucNen: Number(e.target.value) })}>{[0, 0.1, 0.25, 0.4, 0.5, 0.75].map((n) => <option key={n} value={n}>{Math.round(n * 100)}%</option>)}</select>
          </label>
        </div>
        <label>Mở thêm tệp bản vẽ, bản đồ
          <select value={c.moTepVao} onChange={(e) => doi({ moTepVao: e.target.value as CaiDat["moTepVao"] })} data-truong="cd-mo-tep">
            <option value="hoi">Hỏi mỗi lần</option>
            <option value="tab-nay">Luôn thêm vào tab đang mở</option>
            <option value="tab-moi">Luôn mở mỗi tệp một tab</option>
          </select>
        </label>
        {chk("hienNhan", "Hiện nhãn đối tượng của lớp mới")}
        {chk("nhanXa", "Báo dữ liệu nằm ở xã nào khi nhập")}
        {chk("tuBatXa", "Mở bảng chọn \"Bản đồ theo xã\" khi khởi động")}
        {chk("hienTaiXuong", "Hiện danh sách tải xuống sau khi xuất tệp")}
      </fieldset>
      <fieldset>
        <legend>Tốc độ, đồ họa</legend>
        {chk("mayYeu", "Chế độ đồ họa nhẹ: cho máy yếu, hoặc máy hay đen màn hình, quạt kêu to")}
        <small>Bản đồ vẽ ở độ nét thường, bỏ hiệu ứng; địa cầu 3D bớt chi tiết, viền hơi răng cưa; máy có hai card thì ưu tiên card tiết kiệm điện. Số liệu đo, tính không đổi. Đóng hẳn rồi mở lại phần mềm để áp dụng đủ.</small>
        <div className="hang-nut"><button onClick={onDoToc} data-nut="do-toc-do">Đo tốc độ máy này…</button></div>
      </fieldset>
    </Hop>
  );
}
