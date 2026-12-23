/** Gói bản đồ trong máy so với trang tải: ngày lập từng gói, gói nào có bản mới, tải và thay ngay. */
import { useEffect, useState } from "react";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { laBanCai } from "../tai-xuong";
import { Hop } from "./Hop";
import { nguonTuBlob } from "../loi/zip-doan";
import { khoangChup } from "../loi/nen/goi-nen";
import { docTtNen, napGoiNen, xoaNen, type TtNen } from "./kho-nen";
import { dungTaiGoi, kiemTraGoiMang, taiVaNapGoi, taiVaNapNen, TEN_TINH_TRANG, type DongGoi, type GoiMang, type GoiNenMang } from "./goi-tren-mang";

export const ngayVn = (s?: string) => (s ? new Date(s).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
export function HopGoiMang({ bao, onDong, onDaKiemTra }: { bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void; onDaKiemTra(ds: DongGoi[]): void }) {
  const [ds, datDs] = useState<DongGoi[] | null>(null);
  const [dang, datDang] = useState<string | null>(null);
  const [dangTai, datDangTai] = useState(false);
  const [loi, datLoi] = useState<string | null>(null);
  const [nenMay, datNenMay] = useState<TtNen | null>(null);
  const [nenMang, datNenMang] = useState<GoiNenMang | null>(null);
  useEffect(() => void docTtNen().then(datNenMay), []);
  const lamNen = async (f: () => Promise<unknown>, xong: string) => {
    datLoi(null);
    datDangTai(true);
    try {
      await f();
      bao("thong-tin", xong);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datNenMay(await docTtNen());
      datDang(null);
      datDangTai(false);
    }
  };
  const mb = (n: number) => `${(n / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 0 })} MB`;
  const nenMoi = !!nenMang && (!nenMay || Date.parse(nenMang.ngayTao) > Date.parse(nenMay.ngayTao));
  const kiemTra = async () => {
    datLoi(null);
    datDang("Đang xem trang tải gói…");
    try {
      const r = await kiemTraGoiMang();
      datDs(r.ds);
      datNenMang(r.nen);
      onDaKiemTra(r.ds);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  useEffect(() => void (laBanCai() && kiemTra()), []); // eslint-disable-line react-hooks/exhaustive-deps
  const tai = async (cac: GoiMang[]) => {
    datLoi(null);
    datDangTai(true);
    try {
      for (const m of cac) {
        await taiVaNapGoi(m, datDang);
        bao("thong-tin", `Đã tải và nạp gói "${m.ten}", lập ngày ${ngayVn(m.ngayTao)}.`);
      }
      await kiemTra();
    } catch (e) {
      datLoi(thongDiepLoi(e));
      datDang(null);
    } finally {
      datDangTai(false);
    }
  };
  const moi = (ds ?? []).filter((d) => d.tt === "moi-hon").map((d) => d.mang!);
  return (
    <Hop tieuDe="Kiểm tra gói bản đồ mới" rong={820} onDong={() => dangTai ? undefined : onDong()}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}
        {dangTai ? <button onClick={() => void dungTaiGoi()} data-nut="gm-dung">Dừng tải</button> : <><button onClick={onDong}>Đóng</button><button onClick={() => void kiemTra()} disabled={!!dang || !laBanCai()} data-nut="gm-kiem-tra">Kiểm tra lại</button></>}
        {moi.length > 0 && <button className="chinh" onClick={() => void tai(moi)} disabled={!!dang} data-nut="gm-tai-het">Cập nhật {moi.length} gói</button>}</>}>
      {!laBanCai() && <p className="canh-bao">Chỉ bản cài trên Windows tải được gói từ trang phát hành.</p>}
      {ds && (ds.length ? (
        <table className="bang bang-ht bang-phieu" data-goi-mang={ds.length}>
          <thead><tr><th style={{ textAlign: "left" }}>Gói bản đồ</th><th>Trong máy, lập ngày</th><th>Trên trang tải</th><th>Tình trạng</th><th /></tr></thead>
          <tbody>{ds.map((d) => (
            <tr key={d.chuDe} data-chu-de={d.chuDe} data-tt={d.tt} className={d.tt === "moi-hon" ? "canh-bao" : undefined}>
              <td>{d.ten}</td><td>{ngayVn(d.trongMay)}</td><td>{d.mang ? `${ngayVn(d.mang.ngayTao)} (${(d.mang.co / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB)` : ""}</td><td>{TEN_TINH_TRANG[d.tt]}</td>
              <td>{d.mang && (d.tt === "moi-hon" || d.tt === "chua-co") && <button className="nho" onClick={() => void tai([d.mang!])} disabled={!!dang} data-nut="gm-tai">{d.tt === "moi-hon" ? "Cập nhật" : "Tải về"}</button>}</td>
            </tr>))}</tbody>
        </table>
      ) : <p>Trang tải chưa có gói nào và máy chưa nạp gói nào.</p>)}
      <fieldset data-nen={nenMay ? "co" : "chua"}>
        <legend>Ảnh nền, độ cao dùng khi không có mạng</legend>
        <p>{nenMay ? <>Trong máy: ảnh vệ tinh Sentinel-2 toàn tỉnh, {khoangChup(nenMay)}, mỗi điểm ảnh 10 m; độ cao lưới khoảng 30 m ({mb(nenMay.co)}). Chọn ở ô bản đồ nền: "Ảnh vệ tinh ngoại tuyến".</> : "Chưa có trong máy. Tải một lần khi có mạng, sau đó xem ảnh vệ tinh và địa hình 3D toàn tỉnh không cần mạng."}</p>
        <div className="hang-nut">
          {nenMang && nenMoi && <button onClick={() => void lamNen(() => taiVaNapNen(nenMang, datDang), "Đã tải và nạp ảnh nền, độ cao ngoại tuyến toàn tỉnh.")} disabled={!!dang} data-nut="nen-tai">{nenMay ? "Tải bản mới" : "Tải về"} ({mb(nenMang.co)}, lập ngày {ngayVn(nenMang.ngayTao)})</button>}
          <label className={`nut-tep${dang || dangTai ? " tat" : ""}`}>Nạp từ tệp .gisnen…<input type="file" accept=".gisnen" disabled={!!dang || dangTai} data-tep="nen" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void lamNen(() => napGoiNen(nguonTuBlob(f), (i, n) => datDang(`Đang nạp ảnh nền: ${Math.round((i / n) * 100)}%…`)), `Đã nạp ảnh nền ngoại tuyến từ ${f.name}.`); }} /></label>
          {nenMay && <button onClick={() => window.confirm("Xóa ảnh nền, độ cao ngoại tuyến khỏi máy này? Muốn dùng lại phải tải lại.") && void lamNen(xoaNen, "Đã xóa ảnh nền ngoại tuyến khỏi máy.")} disabled={!!dang} data-nut="nen-xoa">Xóa khỏi máy</button>}
        </div>
        <small>Ảnh 10 m đủ nhận ra đường, sông, khu dân cư, không thấy rõ từng nhà. Cần rõ hơn khi mất mạng: mở ảnh chụp, ảnh bay chụp của khu vực đó bằng nút Mở.</small>
      </fieldset>
      <small>Gói mới thay gói cũ cùng loại; tải dở hoặc tệp hỏng thì gói cũ còn nguyên. Các lớp đang bật trong dự án không tự đổi: sau khi thay gói, bảng "Bản đồ theo xã" có nút cập nhật các lớp đó.</small>
    </Hop>
  );
}
