/** Menu chuột phải trên bản đồ (2D và 3D): đối tượng dưới con trỏ, tọa độ điểm bấm, công cụ và khung nhìn. */
import { dienTichDoiTuong, type DoiTuong, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { hamDoi, laHeDiaLy, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { chuDienTich } from "../loi/cai-dat";
import type { CheDo, DoiTuongChon } from "./BanDo2D";
import { MenuChuot, MucMenu } from "./MenuChuot";

/** Chỗ vừa bấm chuột phải. */
export interface BamPhai {
  x: number;
  y: number;
  lonLat: [number, number] | null;
  /** các đối tượng tại đó, trên cùng trước; ranh xã luôn ở cuối */
  tai: DoiTuongChon[];
  /** đang vẽ, đo dở */
  dangVe: boolean;
}

/** Tọa độ để chép: "X (Bắc)<Tab>Y (Đông)" theo hệ phẳng, dán thẳng vào Excel; hệ địa lý hoặc chưa chọn hệ thì không có. */
export function chuXY(lonLat: ToaDo, he: HeToaDo | null): string | null {
  if (!he || laHeDiaLy(he)) return null;
  const [e, n] = hamDoi(WGS84, he)(lonLat);
  return Number.isFinite(e) && Number.isFinite(n) ? `${n.toFixed(3)}\t${e.toFixed(3)}` : null;
}
export const chuViKinh = ([lon, lat]: readonly number[]) => `${lat!.toFixed(7)}, ${lon!.toFixed(7)}`;

const tenDt = (d: DoiTuong, l: LopDuLieu) => `${d.nhan?.split("\n")[0] || { vung: "Vùng", duong: "Đường", diem: "Điểm", chu: "Chữ" }[d.loai] || "Đối tượng"} · ${l.ten}`;

export function MenuBanDo(p: {
  bam: BamPhai;
  lop: LopDuLieu[];
  he: HeToaDo | null;
  cheDo: CheDo;
  la3d: boolean;
  thanhTren: boolean;
  bangTrai: boolean;
  chiBanDo: boolean;
  /** đang hiện kết quả kiểm tra chồng lấn */
  coKetQua: boolean;
  onThoatKetQua(): void;
  /** lý do không sửa được lớp, null = sửa được */
  khongSua(l: LopDuLieu): string | null;
  onDong(): void;
  onChon(c: DoiTuongChon): void;
  onPhongDt(c: DoiTuongChon): void;
  onPhieu(c: DoiTuongChon | null): void;
  onQuet(c: DoiTuongChon): void;
  onTach(c: DoiTuongChon): void;
  onXoaDt(c: DoiTuongChon): void;
  onAnLop(l: LopDuLieu): void;
  onChiHien(l: LopDuLieu): void;
  onKieuLop(l: LopDuLieu): void;
  onChep(chu: string, ten: string): void;
  onDanhDau(): void;
  onPhongGan(): void;
  onCheDo(c: CheDo): void;
  onBoDiem(): void;
  onPhongToan(): void;
  onChonXa(): void;
  onThanhTren(): void;
  onBangTrai(): void;
  onChiBanDo(): void;
}) {
  const { bam, he } = p;
  const dt = bam.tai.flatMap((c) => {
    const l = p.lop.find((x) => x.id === c.lopId), d = l?.doiTuong.find((x) => x.id === c.dtId);
    return l && d ? [{ c, l, d }] : [];
  });
  const dau = dt[0], xy = bam.lonLat && chuXY(bam.lonLat, he), khongSua = dau && p.khongSua(dau.l);
  const S = dau?.d.loai === "vung" && dau.l.he && !laHeDiaLy(dau.l.he) ? dienTichDoiTuong(dau.d) : 0;
  return (
    <MenuChuot x={bam.x} y={bam.y} ma="ban-do" onDong={p.onDong} {...(dau ? { ten: `${tenDt(dau.d, dau.l)}${S ? ` · ${chuDienTich(S)}` : ""}` } : {})}>
      {p.cheDo !== "chon" && (
        <>
          {bam.dangVe && <MucMenu ma="mb-bo-diem" chu="Bỏ điểm vừa bấm" phim="Ctrl+Z" onBam={p.onBoDiem} />}
          <MucMenu ma="mb-thoat" chu="Thoát công cụ đang dùng" phim="Esc" onBam={() => p.onCheDo("chon")} />
          <hr />
        </>
      )}
      {p.coKetQua && <><MucMenu ma="mb-thoat-chong-lan" chu="Thoát kiểm tra chồng lấn (bỏ vùng đỏ)" onBam={p.onThoatKetQua} /><hr /></>}
      {dau && (
        <>
          <MucMenu ma="mb-thuoc-tinh" chu="Xem thuộc tính" onBam={() => p.onChon(dau.c)} />
          <MucMenu ma="mb-phong-dt" chu="Phóng tới đối tượng" onBam={() => p.onPhongDt(dau.c)} />
          {!dau.l.tenTep?.startsWith("rung-xa:") && dau.d.loai !== "chu" && <MucMenu ma="mb-phieu-dt" chu="Kiểm tra rừng, quy hoạch, mỏ tại đây…" onBam={() => p.onPhieu(dau.c)} />}
          {(!dau.l.tenTep?.startsWith("rung-xa:") || dau.l.tenTep.endsWith(":ranh")) && dau.l.he && dau.d.loai === "vung" && <MucMenu ma="mb-quet" chu="Quét ranh này với mọi bản đồ…" onBam={() => p.onQuet(dau.c)} />}
          {!khongSua && !p.la3d && dau.d.loai === "vung" && <MucMenu ma="mb-tach" chu="Tách thửa…" onBam={() => p.onTach(dau.c)} />}
          {!khongSua && <MucMenu ma="mb-xoa-dt" chu="Xóa đối tượng" nguyHiem onBam={() => p.onXoaDt(dau.c)} />}
          {dt.length > 1 && <div className="tieu-de">Đối tượng khác tại đây</div>}
          {dt.slice(1, 5).map(({ c, l, d }) => <MucMenu key={`${c.lopId}/${c.dtId}`} ma="mb-dt-khac" chu={tenDt(d, l)} onBam={() => p.onChon(c)} />)}
          <hr />
          <MucMenu ma="mb-an-lop" chu={`Ẩn lớp "${dau.l.ten}"`} onBam={() => p.onAnLop(dau.l)} />
          <MucMenu ma="mb-chi-hien" chu="Chỉ hiện lớp này" tat={p.lop.length < 2} onBam={() => p.onChiHien(dau.l)} />
          <MucMenu ma="mb-kieu-lop" chu="Màu, kiểu hiển thị của lớp…" onBam={() => p.onKieuLop(dau.l)} />
          <hr />
        </>
      )}
      {bam.lonLat && (
        <>
          <MucMenu ma="mb-chep-xy" chu={xy ? `Chép X, Y: ${xy.replace("\t", "; ")}` : "Chép X, Y (cần chọn Hệ làm việc phẳng)"} tat={!xy} onBam={() => xy && p.onChep(xy, "X, Y")} />
          <MucMenu ma="mb-chep-kv" chu={`Chép vĩ độ, kinh độ: ${chuViKinh(bam.lonLat)}`} onBam={() => p.onChep(chuViKinh(bam.lonLat!), "vĩ độ, kinh độ")} />
          {(!dau || dau.l.tenTep?.startsWith("rung-xa:")) && <MucMenu ma="mb-phieu" chu="Kiểm tra rừng, quy hoạch, mỏ tại điểm này…" onBam={() => p.onPhieu(null)} />}
          <MucMenu ma="mb-danh-dau" chu="Đánh dấu điểm tại đây" onBam={p.onDanhDau} />
          {!p.la3d && <MucMenu ma="mb-phong-gan" chu="Phóng gần vào đây" onBam={p.onPhongGan} />}
          <hr />
        </>
      )}
      {!p.la3d && p.cheDo === "chon" && (
        <>
          <MucMenu ma="mb-do-dai" chu="Đo khoảng cách" onBam={() => p.onCheDo("do-dai")} />
          <MucMenu ma="mb-do-dt" chu="Đo diện tích" onBam={() => p.onCheDo("do-dien-tich")} />
          <MucMenu ma="mb-ve-vung" chu="Vẽ vùng" onBam={() => p.onCheDo("ve-vung")} />
          <hr />
        </>
      )}
      <MucMenu ma="mb-chon-xa" chu="Bản đồ theo xã…" onBam={p.onChonXa} />
      <MucMenu ma="mb-phong-toan" chu="Phóng tới toàn bộ dữ liệu" tat={!p.lop.length} onBam={p.onPhongToan} />
      {!p.chiBanDo && <MucMenu ma="mb-thanh-tren" chu={p.thanhTren ? "Thu gọn thanh trên" : "Hiện thanh trên"} onBam={p.onThanhTren} />}
      {!p.chiBanDo && <MucMenu ma="mb-bang-trai" chu={p.bangTrai ? "Thu gọn bảng trái" : "Hiện bảng trái"} onBam={p.onBangTrai} />}
      <MucMenu ma="mb-chi-ban-do" chu={p.chiBanDo ? "Hiện lại các thanh" : "Chỉ xem bản đồ"} phim="F11" onBam={p.onChiBanDo} />
    </MenuChuot>
  );
}
