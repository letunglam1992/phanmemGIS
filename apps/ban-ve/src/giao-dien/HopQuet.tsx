/** Quét một ranh với mọi gói bản đồ đã nạp, không cần bật bản đồ nào: chạm bản đồ nào, loại nào, bao nhiêu. */
import { chuDienTich } from "../loi/cai-dat";
import { useMemo, useState } from "react";
import { goiNen, huyViecNen } from "../nen/may-nen";
import type { KetQuaQuet, LopQuet, MucQuet } from "../nen/quet-nen";
import { heDo } from "../loi/danh-muc";
import { tenHe, type HeToaDo } from "../loi/he-toa-do";
import { taoLop, type DuAn, type LopDuLieu } from "../loi/kieu";
import { xuatDanhSach } from "../loi/xuat/bao-cao";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { taiXuong } from "../tai-xuong";
import type { DoiTuongChon } from "./BanDo2D";
import { Hop } from "./Hop";

const f = (v: number, n = 1) => v.toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n });
const chuSo = (m: MucQuet) => [m.dienTich > 0 && `${f(m.dienTich, 2)} m²`, m.dai > 0 && `${f(m.dai)} m đường`, m.soDiem > 0 && `${m.soDiem} điểm`].filter(Boolean).join(", ");
const ngay = (s: string) => s.slice(0, 10).split("-").reverse().join("/");

export function HopQuet({ duAn, lopChon, chon, bao, onThemLop, onHienTrang, onNapGoi, onDong }: {
  duAn: DuAn; lopChon: string | null; chon: DoiTuongChon | null;
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string, idPhong?: string): void;
  /** mở Hiện trạng dự án với đúng ranh này */
  onHienTrang(lopId: string): void; onNapGoi(): void; onDong(): void;
}) {
  const dsLop = useMemo(() => duAn.lop.filter((l) => l.he && !l.anh && (!l.tenTep?.startsWith("rung-xa:") || l.tenTep.endsWith(":ranh")) && l.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong")), [duAn.lop]);
  const coChon = !!chon && dsLop.some((l) => l.id === chon.lopId);
  const [lopId, datLopId] = useState(() => (coChon ? chon!.lopId : dsLop.find((l) => l.id === lopChon)?.id ?? dsLop[0]?.id ?? ""));
  const [chiChon, datChiChon] = useState(coChon);
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [kq, datKq] = useState<{ k: KetQuaQuet; he: HeToaDo; lopId: string; nguon: string } | null>(null);
  const lop = dsLop.find((l) => l.id === lopId), mot = chiChon && chon?.lopId === lopId ? lop?.doiTuong.find((d) => d.id === chon.dtId) : undefined;

  const quet = async () => {
    if (!lop?.he) return datLoi("Chọn ranh cần quét.");
    const he = heDo(lop.he, duAn.heLamViec), ten = mot ? mot.nhan?.split("\n")[0] || lop.ten : lop.ten;
    datLoi(null), datDang("Đang quét mọi bản đồ đã nạp…");
    try {
      const [k] = await goiNen("quetGoi", [[{ id: "r", ten, doiTuong: mot ? [mot] : lop.doiTuong.filter((d) => d.loai === "vung" || d.loai === "duong"), he: lop.he }], he, { canManh: true }]);
      if (k!.loi) throw new Error(k!.loi);
      datKq({ k: k!, he, lopId: lop.id, nguon: `lớp "${lop.ten}"${mot ? ", đối tượng đang chọn" : ""}` });
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const dong = () => (dang && huyViecNen(), onDong());
  const chung = <>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}</>;

  if (kq) {
    const { k, he } = kq, cham = k.lop.filter((l) => l.muc.length), khong = k.lop.filter((l) => !l.muc.length);
    const moTa = (l: LopQuet) => (l.ten.includes(l.goi) || l.goi === l.ten ? l.ten : `${l.goi}: ${l.ten}`);
    const len = () => {
      const l = taoLop(`Phần chạm bản đồ · ${k.ten}`, "ket-qua", he, k.manh!, duAn.lop.length);
      l.kieu = { ...l.kieu, netDay: 1, doDucNen: 0.5, hienNhan: false, mau: "#9e9e9e", mauTheo: { truong: "loai", bang: Object.fromEntries(k.manh!.map((d) => [String(d.thuocTinh.loai), d.thuocTinh.mau === "none" ? "#9e9e9e" : String(d.thuocTinh.mau)])) } };
      l.canhBao = [`Quét ranh "${k.ten}" với ${k.lop.length} bản đồ đã nạp.`];
      onThemLop([l], `Đưa phần chạm bản đồ của "${k.ten}" lên bản vẽ`, l.id), onDong();
    };
    const excel = async () => {
      datDang("Đang ghi tệp Excel…");
      try {
        const u8 = await xuatDanhSach({
          tieuDe: `QUÉT RANH VỚI CÁC BẢN ĐỒ ĐÃ NẠP: ${k.ten.toLocaleUpperCase("vi")}`, trang: "Quét bản đồ",
          moTa: [`Nguồn ranh: ${kq.nguon}. Diện tích ranh ${f(k.dienTich, 2)} m², tính trên ${tenHe(he)}.`, "Chỗ trùng nhau trong cùng một loại chỉ tính một lần. Số liệu đo trên bản đồ, không phải kết luận pháp lý."],
          cot: [{ ten: "Bản đồ", rong: 50 }, { ten: "Ngày lập gói", rong: 14 }, { ten: "Loại", rong: 44 }, { ten: "Diện tích (m²)", rong: 18 }, { ten: "Tỷ lệ so với ranh (%)", rong: 14 }, { ten: "Chiều dài đường (m)", rong: 16 }, { ten: "Số điểm", rong: 10 }, { ten: "Mỏ, khu cụ thể", rong: 44 }],
          dong: [...cham.flatMap((l) => l.muc.map((m) => [moTa(l), ngay(l.ngayTao), m.nhan, m.dienTich ? +m.dienTich.toFixed(2) : null, m.dienTich ? +((m.dienTich / k.dienTich) * 100).toFixed(2) : null, m.dai ? +m.dai.toFixed(2) : null, m.soDiem || null, m.ten.join("; ")])), ...khong.map((l) => [moTa(l), ngay(l.ngayTao), "Không chạm", null, null, null, null, ""])],
        });
        const noi = await taiXuong(u8, `Quet-ban-do_${k.ten.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        if (noi) bao("thong-tin", `Đã xuất kết quả quét: ${noi}`);
      } catch (e) {
        datLoi(thongDiepLoi(e));
      } finally {
        datDang(null);
      }
    };
    return (
      <Hop tieuDe={`Quét mọi bản đồ: ${k.ten}`} rong={940} onDong={dong}
        chan={<>{chung}<button onClick={() => (datKq(null), datLoi(null))} disabled={!!dang}>Quét ranh khác</button><button onClick={() => onHienTrang(kq.lopId)} disabled={!!dang} title="Lập báo cáo Word, Excel chi tiết theo lô, theo xã" data-nut="quet-hien-trang">Lập báo cáo hiện trạng…</button><button onClick={() => void excel()} disabled={!!dang || !k.lop.length} data-nut="quet-excel">Xuất Excel</button><button className="chinh" onClick={len} disabled={!!dang || !k.manh?.length} data-nut="quet-len">Đưa phần chạm lên bản đồ</button></>}>
        <div data-kq-quet={cham.length}>
          <p>Ranh rộng <b>{chuDienTich(k.dienTich)}</b>. {!k.lop.length ? <b>Máy chưa nạp gói bản đồ nào.</b> : cham.length ? <>Chạm <b>{cham.length}</b> trong {k.lop.length} bản đồ đã nạp.</> : <b>Không chạm bản đồ nào trong {k.lop.length} bản đồ đã nạp.</b>}</p>
          {!k.lop.length && <p><button onClick={onNapGoi}>Nạp gói bản đồ…</button></p>}
          {cham.length > 0 && (
            <table className="bang bang-ht bang-phieu">
              <thead><tr><th>Bản đồ</th><th style={{ textAlign: "left" }}>Loại</th><th className="phai">Phần trong ranh</th><th className="phai">Tỷ lệ</th></tr></thead>
              <tbody>{cham.flatMap((l) => [
                ...l.muc.map((m, i) => <tr key={`${l.chuDe}:${l.ma}:${m.khoa}`} data-quet={`${l.chuDe}:${l.ma}`}><td>{!i && <b title={`Gói lập ${ngay(l.ngayTao)}`}>{moTa(l)}</b>}</td><td><span className="o-mau" style={m.mau === "none" ? { background: "transparent", border: "1px solid #999" } : { background: m.mau }} /> {m.nhan}{m.ten.length > 0 && <small className="tt"> {m.ten.join("; ")}{m.so > m.ten.length ? "…" : ""}</small>}</td><td className="phai">{chuSo(m)}</td><td className="phai">{m.dienTich ? `${f((m.dienTich / k.dienTich) * 100, 2)}%` : ""}</td></tr>),
                ...(l.khong !== null && l.khong > 0.5 ? [<tr key={`${l.chuDe}:${l.ma}:-`}><td /><td className="tt">Bản đồ này không có dữ liệu</td><td className="phai tt">{f(l.khong, 2)} m²</td><td className="phai tt">{f((l.khong / k.dienTich) * 100, 2)}%</td></tr>] : []),
              ])}</tbody>
            </table>
          )}
          {khong.length > 0 && <details open={!cham.length}><summary>{khong.length} bản đồ không chạm ranh</summary><p className="tt" data-khong-cham>{khong.map(moTa).join("; ")}.</p></details>}
          <p className="tt">Tính trên {tenHe(he)}. Chỗ trùng nhau trong cùng một loại chỉ tính một lần. Số liệu đo trên bản đồ, không phải kết luận pháp lý.</p>
        </div>
      </Hop>
    );
  }
  return (
    <Hop tieuDe="Quét mọi bản đồ" rong={600} onDong={dong} chan={<>{chung}<button onClick={() => (dang ? huyViecNen() : onDong())}>{dang ? "Dừng" : "Đóng"}</button><button className="chinh" onClick={() => void quet()} disabled={!!dang || !lop} data-nut="quet-chay">Quét</button></>}>
      <p className="tt">Đối chiếu ranh với tất cả gói bản đồ đã nạp trong máy, không cần bật bản đồ nào lên.</p>
      {dsLop.length ? <>
        <label>Ranh cần quét<select value={lopId} onChange={(e) => datLopId(e.target.value)} data-truong="quet-lop">{dsLop.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length})</option>)}</select></label>
        {coChon && chon!.lopId === lopId && <label className="chk"><input type="checkbox" checked={chiChon} onChange={(e) => datChiChon(e.target.checked)} data-truong="quet-chi-chon" /> Chỉ đối tượng đang chọn trên bản đồ</label>}
      </> : <p>Chưa có lớp nào làm ranh. Mở hoặc vẽ ranh dự án trước, lớp phải có hệ tọa độ.</p>}
    </Hop>
  );
}
