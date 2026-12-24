/** Điền khối đầu, căn cứ, nơi nhận, người ký trước khi xuất báo cáo Word theo mẫu của Sở. Ô để trống thì chừa chỗ trong văn bản. */
import { useState } from "react";
import { khoaRieng } from "../loi/tai-khoan";
import { MAU_GOC, type MauBaoCao } from "../loi/xuat/mau-so";
import { Hop } from "./Hop";

const KHOA = "bvtd-mau-bao-cao";
/** Số, ngày, trích yếu, văn bản giao nhiệm vụ thay đổi theo từng báo cáo: không nhớ lại để khỏi lẫn sang báo cáo khác. */
const MOI_LAN = { so: "", ngay: "", trichYeu: "", canCu: "" };
export function docMauBaoCao(): MauBaoCao {
  try {
    return { ...MAU_GOC, ...(JSON.parse(localStorage.getItem(khoaRieng(KHOA)) ?? "{}") as Partial<MauBaoCao>), ...MOI_LAN };
  } catch {
    return MAU_GOC;
  }
}
const CHUC_DANH = ["GIÁM ĐỐC", "KT. GIÁM ĐỐC\nPHÓ GIÁM ĐỐC"];

export function HopMauBaoCao({ ten, dang, loi, onXuat, onDong }: { ten: string; dang: string | null; loi: string | null; onXuat(m: MauBaoCao | null): void; onDong(): void }) {
  const [m, datM] = useState(docMauBaoCao);
  const [kieu, datKieu] = useState<"so" | "gon">("so");
  const o = (k: keyof MauBaoCao, nhan: string, goiY = "", dong = 1) => (
    <label>{nhan}
      {dong > 1 ? <textarea rows={dong} value={m[k]} placeholder={goiY} onChange={(e) => datM({ ...m, [k]: e.target.value })} data-truong={`mau-${k}`} />
        : <input type={k === "ngay" ? "date" : "text"} value={m[k]} placeholder={goiY} onChange={(e) => datM({ ...m, [k]: e.target.value })} data-truong={`mau-${k}`} />}
    </label>
  );
  const xuat = () => {
    if (kieu === "gon") return onXuat(null);
    localStorage.setItem(khoaRieng(KHOA), JSON.stringify({ ...m, ...MOI_LAN }));
    onXuat(m);
  };
  return (
    <Hop tieuDe="Xuất báo cáo Word" rong={760} onDong={onDong}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={onDong} disabled={!!dang}>Quay lại</button><button className="chinh" onClick={xuat} disabled={!!dang} data-nut="mau-xuat">Xuất Word</button></>}>
      <div className="hang-nut" role="radiogroup" aria-label="Mẫu báo cáo">
        <label className="chk"><input type="radio" name="mau-kieu" checked={kieu === "so"} onChange={() => datKieu("so")} data-mau="so" /> Theo mẫu báo cáo của Sở</label>
        <label className="chk"><input type="radio" name="mau-kieu" checked={kieu === "gon"} onChange={() => datKieu("gon")} data-mau="gon" /> Bố cục gọn, không có khối đầu và chữ ký</label>
      </div>
      {kieu === "so" && <>
        <p className="tt">Ô nào chưa có thì để trống, văn bản chừa sẵn chỗ để điền tay. Tên cơ quan, nơi nhận, người ký được nhớ cho lần sau.</p>
        {o("trichYeu", "Trích yếu", `Hiện trạng khu vực ${ten}`)}
        {o("canCu", "Thực hiện văn bản (số, ngày, cơ quan, nội dung)", "Công văn số … ngày … của … về việc …", 2)}
        <div className="luoi-2">
          {o("noiDeNghi", "Đề nghị cơ quan nào xem xét, tổng hợp")}
          <div className="luoi-2">{o("so", "Số văn bản")}{o("ngay", "Ngày ký")}</div>
          {o("noiNhan", "Nơi nhận", "", 4)}
          <div className="cot">
            <label>Chức danh người ký<select value={m.chucDanh} onChange={(e) => datM({ ...m, chucDanh: e.target.value })} data-truong="mau-chucDanh">{[...new Set([...CHUC_DANH, m.chucDanh])].map((c) => <option key={c} value={c}>{c.replace("\n", " / ")}</option>)}</select></label>
            {o("nguoiKy", "Họ tên người ký")}
          </div>
        </div>
        <details>
          <summary>Tên cơ quan, ký hiệu, địa danh</summary>
          <div className="luoi-2">{o("chuQuan", "Cơ quan chủ quản")}{o("kyHieu", "Ký hiệu sau số văn bản")}{o("coQuan", "Tên cơ quan (mỗi dòng một dòng trên văn bản)", "", 2)}{o("diaDanh", "Địa danh")}</div>
        </details>
      </>}
    </Hop>
  );
}
