/** Xuất bản đồ của một khu để xem trên điện thoại, không cần mạng. */
import { useState } from "react";
import { HE_DO_TINH } from "../loi/danh-muc";
import { hamDoi, laHeDiaLy, tenHe, WGS84 } from "../loi/he-toa-do";
import { doiToaDo, khungBao, moiToaDo, taoId, taoLop, type DuAn, type LopDuLieu } from "../loi/kieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import type { AnhKhu } from "../loi/xuat/dien-thoai";
import { goiNen } from "../nen/may-nen";
import { taiXuong } from "../tai-xuong";
import { ChonNguonAnh, ghiNguon, nguonMacDinh, type MaNguon, type TinhTrangAnh } from "./anh-ve-tinh";
import { canvasSangTep, dungAnhNen } from "./anh-nen-in";
import { NGUON_NEN, type DoiTuongChon } from "./BanDo2D";
import { useKhu } from "./ChonKhu";
import { Hop } from "./Hop";

/** Cạnh ảnh nền tối đa: điện thoại giải ảnh lớn hơn dễ hết bộ nhớ. */
const CANH_ANH = 4000, CANH_MANH = 2000;
type Khung = [number, number, number, number];

async function catManh(c: HTMLCanvasElement, k: Khung): Promise<AnhKhu[]> {
  const ra: AnhKhu[] = [], tx = (k[2] - k[0]) / c.width, ty = (k[3] - k[1]) / c.height;
  for (let y = 0; y < c.height; y += CANH_MANH) for (let x = 0; x < c.width; x += CANH_MANH) {
    const w = Math.min(CANH_MANH, c.width - x), h = Math.min(CANH_MANH, c.height - y), m = document.createElement("canvas");
    (m.width = w), (m.height = h);
    m.getContext("2d")!.drawImage(c, x, y, w, h, 0, 0, w, h);
    ra.push({ khung: [k[0] + x * tx, k[3] - (y + h) * ty, k[0] + (x + w) * tx, k[3] - y * ty], jpg: await canvasSangTep(m, "image/jpeg") });
  }
  return ra;
}

export function HopDienThoai({ duAn, lopChon, chon, khungNhin, tt, bao, onDong }: {
  duAn: DuAn; lopChon: string | null; chon: DoiTuongChon | null; khungNhin: Khung; tt: TinhTrangAnh; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void;
}) {
  const khu = useKhu(duAn, lopChon, chon, khungNhin, false), dsLop = duAn.lop.filter((l) => l.he && !l.anh && l.doiTuong.length), dsAnh = duAn.lop.filter((l) => l.he && l.anh);
  const [tich, datTich] = useState(() => new Set([...dsLop, ...dsAnh].filter((l) => l.hien).map((l) => l.id)));
  const [dang_, datDangTep] = useState<"html" | "kmz">("html"), [ten, datTen] = useState(duAn.ten || "Bản đồ khu"), [nen, datNen] = useState(true), [nguon, datNguon] = useState<MaNguon>(() => nguonMacDinh(tt)), [thuocTinh, datThuocTinh] = useState(true);
  const [dang, datDang] = useState<string | null>(null), [loi, datLoi] = useState<string | null>(null);
  const he = duAn.heLamViec && !laHeDiaLy(duAn.heLamViec) ? duAn.heLamViec : HE_DO_TINH;
  const xuat = async () => {
    const k = khu.lay();
    if (typeof k === "string") return datLoi(k);
    datLoi(null), datDang("Đang gom dữ liệu…");
    try {
      const f = hamDoi(WGS84, he), ranh = k.doiTuong.map((d) => doiToaDo(d, f)), b = khungBao(ranh.flatMap((d) => [...moiToaDo(d)]))!;
      const le = Math.max(20, (b[2] - b[0]) * 0.03, (b[3] - b[1]) * 0.03), khung: Khung = [b[0] - le, b[1] - le, b[2] + le, b[3] + le], canh = Math.max(khung[2] - khung[0], khung[3] - khung[1]);
      if (canh > 60_000) throw new Error("Khu rộng quá 60 km. Chọn khu nhỏ hơn, ví dụ một xã.");
      const lop: LopDuLieu[] = dsLop.filter((l) => tich.has(l.id)).map((l) => ({ ...l, hien: true })), anhLop = dsAnh.filter((l) => tich.has(l.id)).map((l) => ({ ...l, hien: true }));
      if (k.cach !== "khung" && !(k.lopId && tich.has(k.lopId))) {
        const r = taoLop("Ranh khu", "ket-qua", he, ranh.map((d) => ({ ...d, thuocTinh: {} })));
        r.kieu = { ...r.kieu, mau: "#d50000", doDucNen: 0, netDay: 3, hienNhan: false };
        lop.push(r);
      }
      if (!lop.length && !nen && !anhLop.length) throw new Error("Chưa chọn lớp hay ảnh nào để đưa vào tệp.");
      const ghiChu = [`Xuất từ GIS Sơn La ngày ${new Date().toLocaleDateString("vi-VN")}. Khu: ${k.ten}.`, "Để xem tại thực địa, không thay tài liệu đo đạc."];
      let anh: AnhKhu[] = [], thieu = "";
      if (nen || anhLop.length) {
        const n = NGUON_NEN[nguon === "ngoai-tuyen" ? "ngoai-tuyen" : "ve-tinh"], url = nguon === "lich-su" && tt.moc ? tt.moc.url : n.url, toiDaPx = CANH_ANH * ((khung[2] - khung[0]) / canh);
        // ảnh 10 m không cần nhiều điểm hơn chi tiết thật của nó
        const px = Math.round(!anhLop.length && nguon === "ngoai-tuyen" ? Math.min(toiDaPx, Math.max(600, (khung[2] - khung[0]) / 5)) : toiDaPx);
        const kmz = dang_ === "kmz", heAnh = kmz ? WGS84 : he;
        // KMZ cần ảnh theo kinh, vĩ độ; khung nới theo bốn góc nên phủ kín khu
        const g = hamDoi(he, WGS84), kAnh: Khung = kmz ? khungBao([[khung[0], khung[1]], [khung[2], khung[1]], [khung[2], khung[3]], [khung[0], khung[3]]].map((p) => g(p as [number, number])))! : khung;
        const r = await dungAnhNen({ nen: nen ? { url, toiDa: n.toiDa } : null, lopAnh: anhLop, he: heAnh, khung: kAnh, px, tienDo: datDang });
        if (r.soO && r.oLoi === r.soO && !anhLop.length) throw new Error("Không tải được ảnh nền. Kiểm tra mạng, hoặc bỏ tích ảnh nền rồi xuất lại.");
        if (r.oLoi) thieu = ` Thiếu ${r.oLoi}/${r.soO} ô ảnh nền.`;
        datDang("Đang nén ảnh…");
        anh = await catManh(r.canvas, kAnh);
        if (nen) ghiChu.push(`Ảnh nền: ${await ghiNguon(nguon, tt, khung, he)}.`);
      }
      datDang("Đang ghi tệp…");
      const r = await goiNen("dienThoai", [dang_, { ten: ten.trim() || "Bản đồ khu", ma: taoId("bd"), he, ranh: k.cach === "khung" ? null : ranh, khung, lop, thuocTinh, anh, ghiChu }]);
      const noi = await taiXuong(r.tep, `${(ten.trim() || "ban-do-khu").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80)}_dien-thoai.${dang_}`, dang_ === "html" ? "text/html" : "application/vnd.google-earth.kmz");
      if (!noi) return;
      const mb = r.tep.length / 1048576;
      bao(thieu || mb > 60 || r.soDinh > 1.5e6 ? "canh-bao" : "thong-tin", `Đã xuất bản đồ điện thoại: ${noi} (${mb.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB, ${r.soDoiTuong.toLocaleString("vi-VN")} đối tượng).${thieu}${mb > 60 || r.soDinh > 1.5e6 ? " Tệp nặng, máy yếu có thể mở chậm; bớt lớp hoặc chọn khu nhỏ hơn." : ""}`);
      onDong();
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const oLop = (l: LopDuLieu) => <label key={l.id} className="chk"><input type="checkbox" checked={tich.has(l.id)} onChange={(e) => { const s = new Set(tich); e.target.checked ? s.add(l.id) : s.delete(l.id); datTich(s); }} /> {l.ten} <span className="tt">{l.anh ? "ảnh đã nắn" : `${l.doiTuong.length.toLocaleString("vi-VN")} đối tượng`}</span></label>;
  return (
    <Hop tieuDe="Bản đồ cho điện thoại" rong={640} onDong={onDong}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={onDong}>Đóng</button><button className="chinh" onClick={() => void xuat()} disabled={!!dang} data-nut="dt-xuat">Xuất tệp</button></>}>
      <p className="tt">Gom lớp và ảnh của một khu vào một tệp để mang đi thực địa, xem được khi không có mạng.</p>
      <label>Tên bản đồ<input value={ten} onChange={(e) => datTen(e.target.value)} data-truong="dt-ten" /></label>
      {khu.o}
      <fieldset role="radiogroup" aria-label="Loại tệp"><legend>Loại tệp</legend>
        <label className="chk"><input type="radio" name="dt-dang" checked={dang_ === "html"} onChange={() => datDangTep("html")} /> HTML: mở bằng Chrome trên Android, chạm để xem thuộc tính, đo, xem X, Y, <b>ghi chú thực địa</b> rồi nạp về máy</label>
        <label className="chk"><input type="radio" name="dt-dang" checked={dang_ === "kmz"} onChange={() => datDangTep("kmz")} data-truong="dt-kmz" /> KMZ: cho Google Earth và ứng dụng bản đồ đọc KMZ; dùng cho iPhone hoặc khi cần định vị; không có phần ghi chú</label>
      </fieldset>
      <fieldset><legend>Lớp đưa vào</legend>
        {dsLop.length + dsAnh.length ? <div className="ds-chon ngan" data-khung="dt-lop">{[...dsLop, ...dsAnh].map(oLop)}</div> : <p className="tt">Dự án chưa có lớp nào có hệ tọa độ.</p>}
        <label className="chk"><input type="checkbox" checked={thuocTinh} onChange={(e) => datThuocTinh(e.target.checked)} data-truong="dt-thuoc-tinh" /> Kèm bảng thuộc tính (tên chủ, số thửa và mọi cột khác)</label>
      </fieldset>
      <fieldset><legend>Ảnh nền</legend>
        <label className="chk"><input type="checkbox" checked={nen} onChange={(e) => datNen(e.target.checked)} data-truong="dt-nen" /> Kèm ảnh vệ tinh</label>
        {nen && <ChonNguonAnh tt={tt} giaTri={nguon} onDoi={datNguon} />}
      </fieldset>
      <p className="canh-bao">Tệp không có mật khẩu: ai có tệp đều xem được. Bỏ lớp, cột không cần trước khi gửi ra khỏi máy cơ quan, xóa khỏi điện thoại khi xong việc.</p>
      <p className="tt">Tọa độ trong tệp: {tenHe(he)}. Đối tượng chạm khu được giữ nguyên hình, không cắt.</p>
    </Hop>
  );
}
