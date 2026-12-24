/** Kết quả kiểm tra lỗi hình học: danh sách lỗi, tới vị trí, tạo lớp đã sửa, xuất Excel. */
import { useState } from "react";
import { SUA_DUOC, TEN_LOI, type LoaiLoi } from "../loi/phan-tich/kiem-tra-hinh";
import { goiNen } from "../nen/may-nen";
import { taoLop, type DuAn, type LopDuLieu } from "../loi/kieu";
import { tenHe } from "../loi/he-toa-do";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { xuatLoiHinh } from "../loi/xuat/bao-cao";
import { taiXuong } from "../tai-xuong";
import type { PhienKiemTra } from "./HopPhanTich";

interface Props {
  duAn: DuAn;
  kiemTra: PhienKiemTra | null;
  loiChon: number | null;
  onChonLoi(i: number): void;
  onThemLop(ds: LopDuLieu[], moTa: string): void;
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void;
}

export function TabLoiHinh({ duAn, kiemTra: k, loiChon, onChonLoi, onThemLop, bao }: Props) {
  const [loc, datLoc] = useState<LoaiLoi | "">("");
  const [dang, datDang] = useState(false);
  if (!k) return <div className="trong tt">Chưa kiểm tra. Bấm "Kiểm tra lỗi hình" trên thanh công cụ.</div>;
  const lop = duAn.lop.find((l) => l.id === k.lopId);
  const cu = lop?.doiTuong !== k.doiTuong;
  const ds = k.loi.map((l, i) => ({ l, i })).filter((x) => !loc || x.l.loai === loc);
  const suaDuoc = k.loi.filter((l) => SUA_DUOC.includes(l.loai)).length;
  const sua = async () => {
    if (!lop) return;
    datDang(true);
    try {
      const r = await goiNen("suaLopHinh", [lop.doiTuong, lop.he, k.saiSo]);
      const m = taoLop(`${lop.ten} — đã sửa`, "ket-qua", lop.he, r.doiTuong, duAn.lop.length);
      m.kieu = { ...lop.kieu, mau: m.kieu.mau };
      m.canhBao = [`Bản sao đã sửa của lớp "${lop.ten}" (lớp gốc giữ nguyên): ${r.ghiChu.join("; ") || "không có gì phải sửa"}. Chồng lấn, khe hở, đường hở không tự sửa.`];
      onThemLop([m], `Tạo lớp đã sửa từ "${lop.ten}": ${r.ghiChu.join("; ")}`);
      bao("thong-tin", `Đã tạo lớp "${m.ten}": ${r.ghiChu.join("; ")}. Kiểm tra lại lớp mới trước khi dùng.`);
    } catch (e) {
      bao("loi", `Sửa không thành công: ${thongDiepLoi(e)}`);
    } finally {
      datDang(false);
    }
  };
  const xuat = async () => {
    try {
      const noi = await taiXuong(await xuatLoiHinh(k.tenLop, tenHe(k.he), k), `${k.tenLop.replace(/[\\/:*?"<>|]+/g, "_")}_loi-hinh-hoc.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (noi) bao("thong-tin", `Đã xuất danh sách lỗi: ${noi}`);
    } catch (e) {
      bao("loi", `Xuất Excel không thành công: ${thongDiepLoi(e)}`);
    }
  };
  return (
    <>
      <div className="thanh-nho">
        <span className="tt">Lớp "{k.tenLop}": {k.loi.length} lỗi trên {k.soDoiTuong.toLocaleString("vi-VN")} đối tượng · {k.thoiGianMs} ms · {tenHe(k.he)}</span>
        <span className="gian" />
        <select value={loc} onChange={(e) => datLoc(e.target.value as LoaiLoi | "")} aria-label="Lọc loại lỗi">
          <option value="">Mọi loại ({k.loi.length})</option>
          {(Object.keys(k.theoLoai) as LoaiLoi[]).map((x) => <option key={x} value={x}>{TEN_LOI[x]} ({k.theoLoai[x]})</option>)}
        </select>
        <button className="nho" disabled={!suaDuoc || dang || cu} onClick={() => void sua()} title="Tạo lớp mới đã sửa vùng tự cắt, gai, đỉnh trùng, đối tượng trùng lặp; lớp gốc giữ nguyên" data-nut="tao-lop-sua">{dang ? "Đang sửa…" : `Tạo lớp đã sửa (${suaDuoc} lỗi)`}</button>
        <button className="nho" disabled={!k.loi.length} onClick={() => void xuat()} data-nut="xuat-loi-hinh">Xuất Excel</button>
      </div>
      {cu && <div className="ds-loi"><div className="canh-bao">{lop ? "Lớp đã thay đổi sau lần kiểm tra này — chạy lại \"Kiểm tra lỗi\"." : "Lớp đã bị xóa khỏi dự án."}</div></div>}
      {k.ghiChu.length > 0 && <div className="ds-loi">{k.ghiChu.slice(0, 20).map((c, i) => <div key={i} className="canh-bao">{c}</div>)}</div>}
      {!k.loi.length ? <div className="trong tt">Không phát hiện lỗi với các ngưỡng đã chọn.</div> : (
        <table className="bang" data-bang="loi-hinh">
          <thead><tr><th>#</th><th>Loại lỗi</th><th>Đối tượng</th><th>Mô tả</th><th>X (Bắc)</th><th>Y (Đông)</th></tr></thead>
          <tbody>
            {ds.slice(0, 2000).map(({ l, i }) => (
              <tr key={i} className={i === loiChon ? "chon" : ""} onClick={() => onChonLoi(i)}>
                <td>{i + 1}</td><td>{TEN_LOI[l.loai]}</td><td>{l.nhan}</td><td>{l.moTa}</td><td>{l.taiDiem ? l.taiDiem[1].toFixed(3) : ""}</td><td>{l.taiDiem ? l.taiDiem[0].toFixed(3) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {ds.length > 2000 && <div className="tt">Hiển thị 2.000/{ds.length} dòng — bản Excel có đủ.</div>}
    </>
  );
}
