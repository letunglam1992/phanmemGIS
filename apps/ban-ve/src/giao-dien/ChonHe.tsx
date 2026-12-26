/**
 * Ô chọn hệ tọa độ dùng chung. Nguyên tắc: KHÔNG có giá trị mặc định cho VN-2000 — kinh tuyến trục phải do người dùng
 * nhập (hoặc bấm chọn giá trị tham khảo có ghi căn cứ); chưa nhập thì trả về null ("chưa khai báo").
 */
import { useEffect, useState } from "react";
import { KTT_THAM_KHAO, THAM_SO_QD05_2007, docKinhTuyen, kiemTraChuoiProj, type HeToaDo, type ThamSoHelmert } from "../loi/he-toa-do";

import type { ToaDo } from "../loi/kieu";
import { DayHeNhanh } from "./HeNhanh";

type Loai = "" | HeToaDo["loai"];

interface Props {
  giaTri: HeToaDo | null;
  onDoi(h: HeToaDo | null): void;
  /** Cho phép chọn "chưa khai báo". */
  choPhepTrong?: boolean;
  nhan?: string;
  /** một điểm của số liệu [Đông, Bắc]: ghi kèm mỗi hệ là điểm đó rơi vào xã nào */
  mau?: ToaDo | null;
}

const TS_KHOA: (keyof ThamSoHelmert)[] = ["dx", "dy", "dz", "rx", "ry", "rz", "ppm"];
const TS_TEN: Record<keyof ThamSoHelmert, string> = { dx: "ΔX (m)", dy: "ΔY (m)", dz: "ΔZ (m)", rx: "ωX (″)", ry: "ωY (″)", rz: "ωZ (″)", ppm: "k (ppm)" };

export function ChonHe({ giaTri, onDoi, choPhepTrong = true, nhan = "Hệ tọa độ", mau }: Props) {
  const [loai, datLoai] = useState<Loai>(giaTri?.loai ?? "");
  const [ktt, datKtt] = useState(giaTri?.loai === "VN2000" ? String(giaTri.kinhTuyenTruc) : "");
  const [mui, datMui] = useState<3 | 6>(giaTri?.loai === "VN2000" ? giaTri.mui : 3);
  const [muiUtm, datMuiUtm] = useState<48 | 49>(giaTri?.loai === "UTM" ? giaTri.mui : 48);
  const [tenProj, datTenProj] = useState(giaTri?.loai === "PROJ" ? giaTri.ten : "");
  const [chuoi, datChuoi] = useState(giaTri?.loai === "PROJ" ? giaTri.chuoi : "");
  const tsGoc = giaTri && (giaTri.loai === "VN2000" || giaTri.loai === "VN2000_DIA_LY") ? giaTri.thamSo : undefined;
  const [tuKhaiTs, datTuKhaiTs] = useState(!!tsGoc);
  const [ts, datTs] = useState<Record<keyof ThamSoHelmert, string>>(() => {
    const g = tsGoc ?? THAM_SO_QD05_2007;
    return Object.fromEntries(TS_KHOA.map((k) => [k, String(g[k])])) as Record<keyof ThamSoHelmert, string>;
  });

  const kttSo = docKinhTuyen(ktt);
  const loiProj = loai === "PROJ" ? kiemTraChuoiProj(chuoi) : null;
  const tsSo = (): ThamSoHelmert | undefined | null => {
    if (!tuKhaiTs) return undefined;
    const o = {} as ThamSoHelmert;
    for (const k of TS_KHOA) {
      const v = Number(ts[k].replace(",", "."));
      if (!Number.isFinite(v)) return null;
      o[k] = v;
    }
    return o;
  };

  useEffect(() => {
    let h: HeToaDo | null = null;
    const t = tsSo();
    if (loai === "VN2000" && kttSo !== null && t !== null) h = { loai, kinhTuyenTruc: kttSo, mui, ...(t ? { thamSo: t } : {}) };
    else if (loai === "VN2000_DIA_LY" && t !== null) h = { loai, ...(t ? { thamSo: t } : {}) };
    else if (loai === "WGS84") h = { loai };
    else if (loai === "UTM") h = { loai, mui: muiUtm };
    else if (loai === "PROJ" && chuoi.trim() && !loiProj) h = { loai, ten: tenProj.trim() || "Hệ tự khai báo", chuoi: chuoi.trim() };
    if (JSON.stringify(h) !== JSON.stringify(giaTri)) onDoi(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loai, ktt, mui, muiUtm, tenProj, chuoi, tuKhaiTs, ts]);

  const laVn = loai === "VN2000" || loai === "VN2000_DIA_LY";
  const apDung = (h: HeToaDo) => {
    datLoai(h.loai);
    if (h.loai === "VN2000") (datKtt(String(h.kinhTuyenTruc)), datMui(h.mui));
    if (h.loai === "UTM") datMuiUtm(h.mui);
    if (h.loai === "PROJ") (datTenProj(h.ten), datChuoi(h.chuoi));
    const t = h.loai === "VN2000" || h.loai === "VN2000_DIA_LY" ? h.thamSo : undefined;
    datTuKhaiTs(!!t);
    if (t) datTs(Object.fromEntries(TS_KHOA.map((k) => [k, String(t[k])])) as Record<keyof ThamSoHelmert, string>);
  };
  return (
    <div className="chon-he">
      <DayHeNhanh giaTri={giaTri} dau={[giaTri]} mau={mau} onChon={apDung} />
      <label>
        {nhan}
        <select value={loai} onChange={(e) => datLoai(e.target.value as Loai)} data-truong="loai-he">
          {choPhepTrong && <option value="">— Chưa khai báo —</option>}
          {!choPhepTrong && loai === "" && <option value="">— Chọn hệ tọa độ —</option>}
          <option value="VN2000">VN-2000 phẳng (X, Y — mét)</option>
          <option value="VN2000_DIA_LY">VN-2000 địa lý (kinh độ, vĩ độ)</option>
          <option value="WGS84">WGS-84 (kinh độ, vĩ độ — GPS, Google Earth)</option>
          <option value="UTM">UTM WGS-84 (mét)</option>
          <option value="PROJ">Hệ khác — khai báo chuỗi PROJ</option>
        </select>
      </label>
      {loai === "VN2000" && (
        <div className="hang">
          <label>
            Kinh tuyến trục
            <input value={ktt} onChange={(e) => datKtt(e.target.value)} placeholder="vd. 104 hoặc 104°30′" data-truong="ktt" className={kttSo === null ? "sai" : ""} />
          </label>
          <label>
            Múi chiếu
            <select value={mui} onChange={(e) => datMui(Number(e.target.value) as 3 | 6)}>
              <option value={3}>3° (k₀ = 0,9999 — bản đồ địa chính)</option>
              <option value={6}>6° (k₀ = 0,9996 — bản đồ địa hình)</option>
            </select>
          </label>
          <div className="goi-y">
            {kttSo === null && <span className="canh-bao">Bắt buộc nhập kinh tuyến trục — phần mềm không tự giả định.</span>}
            {KTT_THAM_KHAO.map((t) => (
              <button key={t.tinh} type="button" className="nho" onClick={() => datKtt(String(t.ktt))} title={`Căn cứ: ${t.canCu}`}>
                {t.tinh}: {t.ktt}° ({t.canCu})
              </button>
            ))}
          </div>
        </div>
      )}
      {loai === "UTM" && (
        <label>
          Múi UTM
          <select value={muiUtm} onChange={(e) => datMuiUtm(Number(e.target.value) as 48 | 49)}>
            <option value={48}>48N (102°E – 108°E)</option>
            <option value={49}>49N (108°E – 114°E)</option>
          </select>
        </label>
      )}
      {loai === "PROJ" && (
        <div className="cot">
          <label>
            Tên hệ
            <input value={tenProj} onChange={(e) => datTenProj(e.target.value)} placeholder="vd. HN-72 tự khai báo" />
          </label>
          <label>
            Chuỗi PROJ
            <textarea rows={2} value={chuoi} onChange={(e) => datChuoi(e.target.value)} placeholder="+proj=tmerc +lat_0=0 +lon_0=… +k=… +x_0=… +y_0=… +ellps=… +towgs84=… +units=m" />
          </label>
          {loiProj && <span className="loi">{loiProj}</span>}
        </div>
      )}
      {laVn && (
        <div className="tham-so">
          <label className="chk">
            <input type="checkbox" checked={tuKhaiTs} onChange={(e) => datTuKhaiTs(e.target.checked)} /> Tự khai báo 7 tham số chuyển sang WGS-84
          </label>
          {!tuKhaiTs ? (
            <small>
              Dùng 7 tham số chính thức theo Quyết định 05/2007/QĐ-BTNMT (ΔX −191,90441; ΔY −39,30318; ΔZ −111,45032 m; ωX 0,00928836″; ωY −0,01975479″; ωZ 0,00427372″; k 0,252906278 ppm). Chỉ ảnh hưởng khi đổi sang WGS-84/UTM, hiển thị
              trên ảnh vệ tinh, xuất KML.
            </small>
          ) : (
            <div className="luoi-ts">
              {TS_KHOA.map((k) => (
                <label key={k}>
                  {TS_TEN[k]}
                  <input value={ts[k]} onChange={(e) => datTs({ ...ts, [k]: e.target.value })} />
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
