/** Dự án trong danh mục bị đổi số liệu sau khi thay gói bản đồ: cũ, mới, tăng giảm theo từng loại. */
import { useState } from "react";
import type { DoiLoai } from "../loi/tac-dong";
import { xuatDanhSach } from "../loi/xuat/bao-cao";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { taiXuong } from "../tai-xuong";
import { boTacDong, docTacDong } from "./tac-dong";
import { Hop } from "./Hop";

const ngay = (s: string) => s.slice(0, 10).split("-").reverse().join("/");
const f = (d: DoiLoai, v: number, dau = false) => `${dau && v > 0 ? "+" : ""}${v.toLocaleString("vi-VN", d.donVi === "điểm" ? {} : { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;

export function HopTacDong({ bao, onDong }: { bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void }) {
  const [ds] = useState(docTacDong), [loi, datLoi] = useState<string | null>(null);
  const excel = async () => {
    try {
      const u8 = await xuatDanhSach({
        tieuDe: "DỰ ÁN BỊ ĐỔI SỐ LIỆU KHI THAY BẢN ĐỒ", trang: "Tác động",
        moTa: [...ds.filter((t) => !t.loi).map((t) => `${t.tenGoi}: gói cũ lập ${ngay(t.ngayCu)}, gói mới lập ${ngay(t.ngayMoi)}; xét ${t.soXet} dự án trong danh mục.`), "Chênh không quá 0,5 m² hoặc 0,5 m coi như không đổi. Số liệu đo trên bản đồ, không phải kết luận pháp lý."],
        cot: [{ ten: "Dự án", rong: 40 }, { ten: "Bản đồ", rong: 44 }, { ten: "Loại", rong: 40 }, { ten: "Đơn vị", rong: 10 }, { ten: "Gói cũ", rong: 16 }, { ten: "Gói mới", rong: 16 }, { ten: "Tăng, giảm", rong: 16 }],
        dong: ds.flatMap((t) => t.duAn.flatMap((a) => a.doi.map((d) => [a.ten, d.lop, d.nhan, d.donVi, +d.cu.toFixed(2), +d.moi.toFixed(2), +(d.moi - d.cu).toFixed(2)]))),
      });
      const noi = await taiXuong(u8, "Du-an-doi-so-lieu-khi-thay-ban-do.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (noi) bao("thong-tin", `Đã xuất danh sách dự án bị ảnh hưởng: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    }
  };
  return (
    <Hop tieuDe="Dự án bị ảnh hưởng khi thay bản đồ" rong={920} onDong={onDong}
      chan={<>{loi && <span className="loi">{loi}</span>}<button onClick={() => (boTacDong(), onDong())} data-nut="td-bo">Đã xem, bỏ thông báo</button><button onClick={() => void excel()} disabled={!ds.some((t) => t.duAn.length)} data-nut="td-excel">Xuất Excel</button><button className="chinh" onClick={onDong}>Đóng</button></>}>
      {ds.map((t) => (
        <section key={t.chuDe} data-tac-dong={t.chuDe}>
          <h3>{t.tenGoi}</h3>
          {t.loi ? <p className="loi">Chưa so được: {t.loi}</p> : <><p className="tt">Gói cũ lập {ngay(t.ngayCu)}, gói mới lập {ngay(t.ngayMoi)}. {t.duAn.length} trong {t.soXet} dự án của danh mục đổi số liệu.{t.hong.length ? ` Không tính được: ${t.hong.join("; ")}.` : ""}</p>
          <table className="bang bang-ht bang-phieu">
            <thead><tr><th>Dự án</th><th style={{ textAlign: "left" }}>Loại</th><th className="phai">Gói cũ</th><th className="phai">Gói mới</th><th className="phai">Tăng, giảm</th></tr></thead>
            <tbody>{t.duAn.flatMap((a) => a.doi.map((d, i) => <tr key={`${a.id}|${i}`} data-du-an={a.ten}><td>{!i && <b>{a.ten}</b>}</td><td>{d.nhan}{t.duAn.some((x) => x.doi.some((y) => y.lop !== d.lop)) && <small className="tt"> {d.lop}</small>}</td><td className="phai">{f(d, d.cu)}</td><td className="phai">{f(d, d.moi)}</td><td className="phai"><b>{f(d, d.moi - d.cu, true)}</b> {d.donVi}</td></tr>))}</tbody>
          </table></>}
        </section>
      ))}
      <p className="tt">Chênh không quá 0,5 m² hoặc 0,5 m coi như không đổi. Chỉ xét ranh trong Danh mục dự án. Báo cáo đã xuất trước đây không tự sửa.</p>
    </Hop>
  );
}
