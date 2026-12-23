/** Gói bản đồ trong máy so với trang tải: ngày lập từng gói, gói nào có bản mới, tải và thay ngay. */
import { useEffect, useState } from "react";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { laBanCai } from "../tai-xuong";
import { Hop } from "./Hop";
import { dungTaiGoi, kiemTraGoiMang, taiVaNapGoi, TEN_TINH_TRANG, type DongGoi, type GoiMang } from "./goi-tren-mang";

export const ngayVn = (s?: string) => (s ? new Date(s).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
export function HopGoiMang({ bao, onDong, onDaKiemTra }: { bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void; onDaKiemTra(ds: DongGoi[]): void }) {
  const [ds, datDs] = useState<DongGoi[] | null>(null);
  const [dang, datDang] = useState<string | null>(null);
  const [dangTai, datDangTai] = useState(false);
  const [loi, datLoi] = useState<string | null>(null);
  const kiemTra = async () => {
    datLoi(null);
    datDang("Đang xem trang tải gói…");
    try {
      const r = await kiemTraGoiMang();
      datDs(r);
      onDaKiemTra(r);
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
      <small>Gói mới thay gói cũ cùng loại; tải dở hoặc tệp hỏng thì gói cũ còn nguyên. Các lớp đang bật trong dự án không tự đổi: sau khi thay gói, bảng "Bản đồ theo xã" có nút cập nhật các lớp đó.</small>
    </Hop>
  );
}
