/** Lập tệp báo lỗi: người dùng xem, sửa nội dung, tự dán ảnh màn hình, lưu ra một tệp ZIP rồi tự gửi. */
import { useEffect, useRef, useState } from "react";
import { docLoi, dongGoiBaoLoi, noiDungBaoLoi, xoaLoi, type LoiChuongTrinh } from "../loi/bao-loi";
import type { DongNhatKy } from "../loi/du-an";
import { docNhatKyMay } from "../nen/nhat-ky-may";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { taiXuong } from "../tai-xuong";
import { Hop } from "./Hop";

/** Khoảng nửa giờ khi 3D chạy liên tục; đủ thấy cả lần sập trước lẫn lần đang mở. */
const DONG_KEM = 400;
interface AnhDinh { id: number; duoi: string; u8: Uint8Array; url: string }
export function HopBaoLoi({ nhatKy, trangThai, onDong }: { nhatKy: DongNhatKy[]; /** số lớp, chế độ xem… không kèm tên */ trangThai: string[]; onDong(): void }) {
  const [moTa, datMoTa] = useState("");
  const lap = (loi: LoiChuongTrinh[], may = "") => noiDungBaoLoi({ phienBan: __PHIEN_BAN__, ngayDung: __NGAY_DUNG__, heThong: navigator.userAgent, manHinh: `${screen.width} × ${screen.height}, cửa sổ ${innerWidth} × ${innerHeight}, tỷ lệ ${devicePixelRatio}`, trangThai }, nhatKy, loi, new Date(), may);
  const [nd, datNd] = useState(() => lap(docLoi())), may = useRef("");
  useEffect(() => void docNhatKyMay(DONG_KEM).then((m) => { if (m) (may.current = m), datNd((cu) => (cu === dau.current ? lap(docLoi(), m) : `${cu}\r\n\r\nNHẬT KÝ MÁY (các dòng cuối)\r\n${m.split("\n").join("\r\n")}`)); }), []);
  const dau = useRef(nd);
  const [anh, datAnh] = useState<AnhDinh[]>([]);
  const [kq, datKq] = useState<{ loi: boolean; s: string } | null>(null);
  const them = async (ds: File[]) => {
    const moi: AnhDinh[] = [];
    for (const f of ds.filter((x) => /^image\/(png|jpeg)$/.test(x.type))) moi.push({ id: Date.now() + Math.random(), duoi: f.type === "image/png" ? "png" : "jpg", u8: new Uint8Array(await f.arrayBuffer()), url: URL.createObjectURL(f) });
    if (moi.length) datAnh((a) => [...a, ...moi].slice(0, 10));
  };
  useEffect(() => {
    const dan = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])];
      if (f.length) e.preventDefault(), void them(f);
    };
    window.addEventListener("paste", dan);
    return () => window.removeEventListener("paste", dan);
  }, []);
  const luu = async () => {
    datKq(null);
    try {
      const d = new Date(), hai = (n: number) => String(n).padStart(2, "0");
      const noi = await taiXuong(dongGoiBaoLoi(moTa, nd, anh), `Bao-loi-GIS-Son-La_${d.getFullYear()}-${hai(d.getMonth() + 1)}-${hai(d.getDate())}.zip`, "application/zip");
      if (noi) datKq({ loi: false, s: `Đã lưu: ${noi}. Gửi tệp này cho người phụ trách phần mềm.` });
    } catch (e) {
      datKq({ loi: true, s: thongDiepLoi(e) });
    }
  };
  return (
    <Hop tieuDe="Báo lỗi phần mềm" rong={760} onDong={onDong}
      chan={<>{kq && <span className={kq.loi ? "loi" : "tt"} role="status" data-kq-bao-loi>{kq.s}</span>}<button onClick={onDong}>Đóng</button><button className="chinh" onClick={() => void luu()} data-nut="bl-luu">Lưu tệp báo lỗi</button></>}>
      <label>Đang làm gì thì gặp lỗi, thấy gì trên màn hình
        <textarea rows={3} value={moTa} onChange={(e) => datMoTa(e.target.value)} placeholder="Ví dụ: mở tệp DWG, chọn kinh tuyến 104, bấm Mở thì phần mềm đứng" data-truong="bl-mo-ta" /></label>
      <fieldset>
        <legend>Ảnh màn hình (không bắt buộc)</legend>
        <p className="tt">Chụp bằng Windows + Shift + S rồi bấm Ctrl+V ở đây. Ảnh có thể lộ tên chủ đất, ranh dự án: chỉ chụp phần có lỗi.</p>
        <div className="hang-nut"><label className="nut-tep">Chọn ảnh…<input type="file" accept="image/png,image/jpeg" multiple onChange={(e) => (void them([...(e.target.files ?? [])]), (e.target.value = ""))} data-tep="bl-anh" /></label>
          {anh.map((a) => <span key={a.id} className="anh-nho"><img src={a.url} alt="Ảnh kèm theo" style={{ height: 56, borderRadius: 4 }} /><button className="nho" onClick={() => datAnh((ds) => ds.filter((x) => x.id !== a.id))} aria-label="Bỏ ảnh này">×</button></span>)}</div>
      </fieldset>
      <label>Nội dung kỹ thuật kèm theo (xem lại, xóa bớt được)
        <textarea rows={11} value={nd} onChange={(e) => datNd(e.target.value)} spellCheck={false} style={{ fontFamily: "Consolas, monospace", fontSize: 12 }} data-truong="bl-noi-dung" /></label>
      <small>Tệp không kèm dự án, bản vẽ. Tên lớp, tên tệp, đường dẫn, tọa độ trong nhật ký đã được che. Phần mềm không tự gửi đi đâu; tệp chỉ lưu trên máy này. {docLoi().length > 0 && <button className="nho" onClick={() => (xoaLoi(), datNd(lap([], may.current)))}>Xóa lỗi cũ đã ghi</button>}</small>
    </Hop>
  );
}
