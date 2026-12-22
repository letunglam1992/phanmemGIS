/** Tìm mỏ khoáng sản trên toàn tỉnh theo tên, mã, loại, xã; phóng tới, đưa lên bản đồ, xuất Excel. */
import { useEffect, useMemo, useState } from "react";
import { goiNen } from "../nen/may-nen";
import { khongDau } from "../loi/nhap/bang";
import { taoLop, type LopDuLieu } from "../loi/kieu";
import { xuatDanhSach } from "../loi/xuat/bao-cao";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import type { MoTim } from "../nen/mo-nen";
import { taiXuong } from "../tai-xuong";
import { Hop } from "./Hop";

const ha = (v: number | null) => (v === null ? "" : v.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 4 }));
const cacXa = (m: MoTim) => m.xa.split(";").map((x) => x.trim()).filter(Boolean);
const HIEN = 300;

export function HopTimMo({ thuTuLop, bao, onThemLop, onPhongToi, onMoBangXa, onDong }: {
  thuTuLop: number; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void;
  onThemLop(ds: LopDuLieu[], moTa: string): void; onPhongToi(lon: number, lat: number, z: number): void; onMoBangXa(): void; onDong(): void;
}) {
  const [d, datD] = useState<{ mo: MoTim[]; nguon: string[] } | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [q, datQ] = useState("");
  const [loai, datLoai] = useState("");
  const [xa, datXa] = useState("");
  useEffect(() => void goiNen("danhSachMo", []).then(datD).catch((e) => datLoi(thongDiepLoi(e))), []);
  const dsLoai = useMemo(() => [...(d?.mo ?? []).reduce((m, x) => m.set(x.loai, (m.get(x.loai) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]), [d]);
  const dsXa = useMemo(() => [...new Set((d?.mo ?? []).flatMap(cacXa))].sort((a, b) => a.localeCompare(b, "vi")), [d]);
  const loc = useMemo(() => {
    const tu = khongDau(q).split(/\s+/).filter(Boolean);
    return (d?.mo ?? []).filter((m) => (!loai || m.loai === loai) && (!xa || cacXa(m).includes(xa)) && tu.every((t) => khongDau(`${m.ma} ${m.ten} ${m.loai} ${m.xa} ${m.xaBieu}`).includes(t)));
  }, [d, q, loai, xa]);
  const dieuKien = [q.trim() && `từ khóa "${q.trim()}"`, loai && `loại ${loai}`, xa && `xã ${xa}`].filter(Boolean).join(", ");
  const tong = loc.reduce((s, m) => s + (m.dtTinh ?? 0), 0);

  const lopMo = (ds: MoTim[], ten: string) => {
    const l = taoLop(ten, "ket-qua", ds[0]!.he, ds.flatMap((m) => m.doiTuong), thuTuLop);
    l.kieu = { ...l.kieu, mau: "#e65100", hienNhan: true };
    l.canhBao = [...(d?.nguon ?? []), `Kết quả tìm mỏ khoáng sản${dieuKien ? `: ${dieuKien}` : ""}.`];
    return l;
  };
  const dua = () => {
    const ten = `Mỏ khoáng sản${dieuKien ? ` (${dieuKien})` : ""}`;
    onThemLop([lopMo(loc, ten)], `Đưa ${loc.length} mỏ lên bản đồ`);
    onDong();
  };
  const xuat = async () => {
    try {
      const u8 = await xuatDanhSach({
        tieuDe: "DANH SÁCH MỎ KHOÁNG SẢN", moTa: [`${loc.length} mỏ${dieuKien ? ` (lọc theo ${dieuKien})` : " toàn tỉnh"}.`, ...(d?.nguon ?? []), "Diện tích tính từ tọa độ là số đo theo các điểm góc trong Biểu; tọa độ tâm chỉ để tìm vị trí."], trang: "Mo khoang san",
        cot: [{ ten: "Mã", rong: 12 }, { ten: "Tên", rong: 48 }, { ten: "Loại khoáng sản", rong: 24 }, { ten: "Xã theo tọa độ", rong: 24 }, { ten: "Xã ghi trong Biểu", rong: 24 }, { ten: "Diện tích theo Biểu (ha)", rong: 14, so: "#,##0.00##", cong: true }, { ten: "Diện tích tính từ tọa độ (ha)", rong: 14, so: "#,##0.0000", cong: true }, { ten: "Hình", rong: 14 }, { ten: "Tình trạng", rong: 20 }, { ten: "Phụ lục", rong: 9 }, { ten: "Mục trong phụ lục", rong: 30 }, { ten: "Cần kiểm tra", rong: 30 }, { ten: "Ghi chú", rong: 30 }, { ten: "Vĩ độ tâm", rong: 12, so: "0.000000" }, { ten: "Kinh độ tâm", rong: 12, so: "0.000000" }],
        dong: loc.map((m) => [m.ma, m.ten, m.loai, m.xa, m.xaBieu, m.dtBieu, m.dtTinh, m.laDiem ? "Điểm, chưa có ranh" : "Có ranh", m.tinhTrang, m.phuLuc, m.muc, m.canKt, m.ghiChu, m.tam[1], m.tam[0]]),
      });
      const noi = await taiXuong(u8, `Danh-sach-mo-khoang-san_${loc.length}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (noi) bao("thong-tin", `Đã xuất danh sách ${loc.length} mỏ: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    }
  };
  const chua = d && !d.mo.length;
  return (
    <Hop tieuDe="Tìm mỏ khoáng sản toàn tỉnh" rong={1100} onDong={onDong}
      chan={<>{loi && <span className="loi">{loi}</span>}<button onClick={onDong}>Đóng</button>{!chua && <><button onClick={dua} disabled={!loc.length} data-nut="mo-dua-len">Đưa {loc.length} mỏ lên bản đồ</button><button className="chinh" onClick={() => void xuat()} disabled={!loc.length} data-nut="mo-excel">Xuất Excel</button></>}</>}>
      {!d && !loi && <p className="tt"><span className="quay" aria-hidden /> Đang đọc gói mỏ khoáng sản…</p>}
      {chua && <div className="trong"><p>Máy chưa nạp gói mỏ khoáng sản.</p><button className="chinh" onClick={() => (onMoBangXa(), onDong())}>Mở bảng nạp gói bản đồ</button></div>}
      {!!d?.mo.length && <>
        <div className="luoi-3">
          <label>Tên, mã, loại hoặc xã<input value={q} onChange={(e) => datQ(e.target.value)} placeholder="Gõ có dấu hoặc không dấu" data-truong="mo-tim" /></label>
          <label>Loại khoáng sản<select value={loai} onChange={(e) => datLoai(e.target.value)} data-truong="mo-loai"><option value="">Tất cả ({d.mo.length})</option>{dsLoai.map(([l, n]) => <option key={l} value={l}>{l} ({n})</option>)}</select></label>
          <label>Xã, phường<select value={xa} onChange={(e) => datXa(e.target.value)} data-truong="mo-xa"><option value="">Tất cả</option>{dsXa.map((x) => <option key={x}>{x}</option>)}</select></label>
        </div>
        <p data-so-mo={loc.length}>Tìm thấy <b>{loc.length}</b> mỏ, tổng diện tích tính từ tọa độ <b>{ha(tong)} ha</b>{loc.some((m) => m.laDiem) ? ` (${loc.filter((m) => m.laDiem).length} mỏ chỉ có điểm, chưa có ranh)` : ""}.</p>
        <div className="cuon-ngang cao-vua">
          <table className="bang">
            <thead><tr><th>Mã</th><th>Tên</th><th>Loại</th><th>Xã theo tọa độ</th><th>Theo Biểu (ha)</th><th>Theo tọa độ (ha)</th><th>Tình trạng</th></tr></thead>
            <tbody>{loc.slice(0, HIEN).map((m) => (
              <tr key={m.khoa} data-mo={m.ma} title="Bấm để đưa mỏ lên bản đồ và phóng tới" onClick={() => (onThemLop([lopMo([m], `${m.ma ? `${m.ma} ` : ""}${m.ten}`.slice(0, 80))], `Đưa mỏ "${m.ten}" lên bản đồ`), m.laDiem && setTimeout(() => onPhongToi(m.tam[0], m.tam[1], 15), 3100), onDong())}>
                <td>{m.ma}</td><td>{m.ten}</td><td>{m.loai}</td><td>{m.xa}</td><td className="so">{ha(m.dtBieu)}</td><td className="so">{m.laDiem ? "điểm" : ha(m.dtTinh)}</td><td>{[m.tinhTrang, m.canKt && `Cần kiểm tra: ${m.canKt}`].filter(Boolean).join("; ")}</td>
              </tr>))}</tbody>
          </table>
        </div>
        {loc.length > HIEN && <p className="tt">Bảng hiện {HIEN} mỏ đầu; Excel xuất đủ {loc.length} mỏ.</p>}
        <p className="tt">Bấm một dòng để đưa mỏ đó lên bản đồ và phóng tới.</p>
      </>}
    </Hop>
  );
}
