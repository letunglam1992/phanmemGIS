/** Đối chiếu vùng biến động với gói bản đồ đã nạp và lớp trong dự án, xếp chỗ cần kiểm tra trước. */
import { useEffect, useMemo, useState } from "react";
import { ghiXep, gomBanDo, khoaBanDo, xepUuTien, type LopSo } from "../loi/bien-dong/doi-chieu";
import { heDo } from "../loi/danh-muc";
import { tenHe } from "../loi/he-toa-do";
import { dienTichDoiTuong, type DuAn, type LopDuLieu } from "../loi/kieu";
import { cacLoai, cotLoai } from "../loi/phan-tich/loai-tinh";
import { tenCot } from "../loi/ten-cot";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { xuatDanhSach } from "../loi/xuat/bao-cao";
import { goiNen, huyViecNen } from "../nen/may-nen";
import type { KetQuaQuet } from "../nen/quet-nen";
import { taiXuong } from "../tai-xuong";
import { Hop } from "./Hop";

const ha = (v: number, n = 2) => (v / 1e4).toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n });
const ngay = (s: string) => s.slice(0, 10).split("-").reverse().join("/");
/** Lớp do chức năng Vùng biến động tạo ra. */
export const laLopBienDong = (l: LopDuLieu) => !!l.he && l.doiTuong.some((d) => d.loai === "vung" && d.thuocTinh.ndvi_truoc !== undefined);
const LUU = "ban-ve.bien-dong.loai-chu-y", docNho = (): string[] => { try { const j: unknown = JSON.parse(localStorage.getItem(LUU) ?? "[]"); return Array.isArray(j) ? j.filter((x): x is string => typeof x === "string") : []; } catch { return []; } };
const LUU_Y = "Ảnh 10 m có thể lệch vài mét nên phần chạm rất nhỏ ở sát ranh chưa chắc đúng. Nằm trong một loại bản đồ không có nghĩa là vi phạm; cần kiểm tra thực địa và hồ sơ.";

export function HopDoiChieuVung({ duAn, lopId: lopDau, bao, capNhat, onXem, onDong }: {
  duAn: DuAn; lopId?: string | undefined; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; capNhat(moTa: string, f: (d: DuAn) => DuAn): void; /** phóng tới vùng xếp đầu */ onXem(lopId: string, dtId: string): void; onDong(): void;
}) {
  const dsBd = duAn.lop.filter(laLopBienDong), [lopId, datLopId] = useState(() => dsBd.find((l) => l.id === lopDau)?.id ?? dsBd[dsBd.length - 1]?.id ?? ""), lop = dsBd.find((l) => l.id === lopId);
  // lớp lấy từ gói đã có ở phần quét gói, không so lần hai
  const dsLop = useMemo(() => duAn.lop.filter((l) => l.he && !l.anh && !l.tenTep?.startsWith("rung-xa:") && !laLopBienDong(l) && l.doiTuong.some((d) => d.loai === "vung")), [duAn.lop]);
  const [so, datSo] = useState<Record<string, string>>({});
  const [kq, datKq] = useState<KetQuaQuet[] | null>(null), [tich, datTich] = useState<Set<string>>(new Set()), [dang, datDang] = useState<string | null>(null), [loi, datLoi] = useState<string | null>(null);
  useEffect(() => () => huyViecNen(), []);
  const he = lop?.he ? heDo(lop.he, duAn.heLamViec) : null;
  const vung = lop?.doiTuong.filter((d) => d.loai === "vung") ?? [];
  const lam = async (viec: string, f: () => Promise<void>) => { datLoi(null), datDang(viec); try { await f(); } catch (e) { datLoi(thongDiepLoi(e)); } finally { datDang(null); } };
  const chay = () => lam(`Đang đối chiếu ${vung.length.toLocaleString("vi-VN")} vùng…`, async () => {
    const { doiHeDoiTuong } = await import("../loi/phan-tich/chuan-bi");
    const ds: LopSo[] = dsLop.filter((l) => so[l.id] !== undefined).map((l) => { const c = so[l.id] || null; return { id: l.id, ten: l.ten, he: l.he!, truong: c, loai: c ? Object.fromEntries(cacLoai(l, c).map((x) => [x.gt, { nhan: x.nhan, mau: x.mau && x.mau !== "none" ? x.mau : l.kieu.mau }])) : { "": { nhan: l.ten, mau: l.kieu.mau } }, doiTuong: l.doiTuong.filter((d) => d.loai === "vung") }; });
    const r = await goiNen("doiChieuVung", [doiHeDoiTuong(vung, lop!.he!, he!), he!, ds]), nho = new Set(docNho());
    datKq(r), datTich(new Set(gomBanDo(r).flatMap((b) => b.loai.map((x) => x.khoa)).filter((k) => nho.has(k))));
  });
  const doiTich = (k: string, v: boolean) => {
    const s = new Set(tich);
    v ? s.add(k) : s.delete(k);
    datTich(s);
    const coMat = new Set(gomBanDo(kq!).flatMap((b) => b.loai.map((x) => x.khoa)));
    try { localStorage.setItem(LUU, JSON.stringify([...docNho().filter((x) => !coMat.has(x)), ...s].slice(-300))); } catch { /* không lưu được thì lần sau tích lại */ }
  };
  const theoId = useMemo(() => new Map(vung.map((d) => [d.id, d])), [lop]);
  const loaiDoi = (id: string) => String(theoId.get(id)?.thuocTinh.loai ?? ""), dsDoi = [...new Set(vung.map((d) => loaiDoi(d.id)))].filter(Boolean);
  const [boDoi, datBoDoi] = useState<Set<string>>(new Set()), kqXet = useMemo(() => (kq ?? []).filter((k) => !boDoi.has(loaiDoi(k.id))), [kq, boDoi]), banDo = useMemo(() => gomBanDo(kqXet), [kqXet]);
  // vùng ngoài loại thay đổi đang xét vẫn có mặt, không có thứ tự, để lần ghi sau xóa được số cũ
  const xep = useMemo(() => [...xepUuTien(kqXet, tich), ...(kq ?? []).filter((k) => boDoi.has(loaiDoi(k.id))).map((k) => ({ id: k.id, thuTu: null, chuY: 0, cham: "" }))], [kq, kqXet, tich]), can = xep.filter((x) => x.thuTu !== null);
  const chung = <>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}</>;

  if (!lop || !kq) return (
    <Hop tieuDe="Đối chiếu vùng biến động" rong={640} onDong={onDong}
      chan={<>{chung}<button onClick={onDong}>Đóng</button><button className="chinh" onClick={() => void chay()} disabled={!!dang || !lop} data-nut="dcv-chay">Đối chiếu</button></>}>
      <p className="tt">Xem vùng biến động nằm trong loại đất, loại rừng, quy hoạch nào, rồi xếp chỗ cần kiểm tra trước.</p>
      <label>Lớp vùng biến động<select value={lopId} onChange={(e) => datLopId(e.target.value)} data-truong="dcv-lop">{dsBd.map((l) => <option key={l.id} value={l.id}>{l.ten}</option>)}</select></label>
      <fieldset><legend>So với</legend>
        <p className="tt">Mọi gói bản đồ đã nạp trong máy, không cần bật lên. Muốn so thêm với lớp trong dự án thì tích ở dưới.</p>
        {dsLop.length > 0 && <div className="ds-chon ngan" data-khung="dcv-lop">{dsLop.map((l) => <div key={l.id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <label className="chk" style={{ flex: 1, minWidth: 0 }}><input type="checkbox" checked={so[l.id] !== undefined} onChange={(e) => { const m = { ...so }; if (e.target.checked) m[l.id] = l.kieu.mauTheo?.truong ?? ""; else delete m[l.id]; datSo(m); }} /> {l.ten}</label>
          {so[l.id] !== undefined && <select aria-label={`Phân loại lớp ${l.ten}`} style={{ width: 220 }} value={so[l.id]} onChange={(e) => datSo({ ...so, [l.id]: e.target.value })}><option value="">Cả lớp là một loại</option>{cotLoai(l).map((c) => <option key={c} value={c}>Theo cột {tenCot(c)}</option>)}</select>}
        </div>)}</div>}
      </fieldset>
      <p className="tt">{LUU_Y}</p>
    </Hop>
  );

  const dtVung = new Map(kq.map((k) => [k.id, k.dienTich])), khongGoi = !kq[0]?.lop.some((l) => l.goi !== "Lớp trong dự án");
  const ghi = () => {
    capNhat(`Xếp thứ tự kiểm tra ${can.length} vùng biến động`, (d) => ({ ...d, lop: d.lop.map((l) => (l.id === lop.id ? { ...l, doiTuong: ghiXep(l.doiTuong, xep), kieu: { ...l.kieu, hienNhan: true } } : l)) }));
    bao("thong-tin", `Đã đánh số ${can.length} vùng cần kiểm tra trên bản đồ, 1 là vùng nên xem trước. Phóng to bản đồ thì thấy số.`);
    onDong();
    setTimeout(() => onXem(lop.id, can[0]!.id), 120);
  };
  const excel = () => lam("Đang ghi tệp Excel…", async () => {
    const stt = new Map(banDo.map((b) => [b.khoa, b]));
    const u8 = await xuatDanhSach({
      tieuDe: `ĐỐI CHIẾU VÙNG BIẾN ĐỘNG VỚI BẢN ĐỒ: ${lop.ten}`, trang: "Đối chiếu",
      moTa: [`Diện tích tính trên ${tenHe(he!)}. Loại được chú ý: ${banDo.flatMap((b) => b.loai.filter((x) => tich.has(x.khoa)).map((x) => `${x.nhan} (${b.ten})`)).join("; ") || "chưa chọn"}. Loại thay đổi: ${dsDoi.filter((x) => !boDoi.has(x)).join(", ")}.`, `Thứ tự xếp theo phần diện tích nằm trong loại được chú ý, lớn trước. Hai bản đồ cùng phủ một chỗ thì lấy bản đồ có phần lớn hơn, không cộng hai lần.`, LUU_Y],
      cot: [{ ten: "Thứ tự", rong: 9 }, { ten: "Thay đổi", rong: 18 }, { ten: "Diện tích vùng (ha)", rong: 14, so: "#,##0.0000" }, { ten: "Trong loại chú ý (ha)", rong: 14, so: "#,##0.0000" }, { ten: "Xã, phường", rong: 22 }, { ten: "Bản đồ", rong: 40 }, { ten: "Ngày lập gói", rong: 13 }, { ten: "Loại", rong: 36 }, { ten: "Phần nằm trong loại (ha)", rong: 16, so: "#,##0.0000" }],
      dong: xep.filter((x) => !boDoi.has(loaiDoi(x.id))).flatMap((x): (string | number | null)[][] => {
        const d = theoId.get(x.id)!, dau = [x.thuTu, String(d.thuocTinh.loai ?? ""), +(dtVung.get(x.id)! / 1e4).toFixed(6), x.chuY ? +(x.chuY / 1e4).toFixed(6) : null, String(d.thuocTinh.xa ?? "")];
        const m = kq.find((k) => k.id === x.id)!.lop.flatMap((l) => l.muc.filter((q) => q.dienTich > 0.05).map((q) => [...dau, l.ten, stt.get(khoaBanDo(l))?.ngayTao ? ngay(l.ngayTao) : null, q.nhan, +(q.dienTich / 1e4).toFixed(6)]));
        return m.length ? m : [[...dau, "Không chạm bản đồ nào", null, null, null]];
      }),
    });
    const noi = await taiXuong(u8, `Doi-chieu-bien-dong_${lop.ten.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 70)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    if (noi) bao("thong-tin", `Đã xuất bảng đối chiếu: ${noi}`);
  });
  const coLoai = banDo.filter((b) => b.loai.length);
  return (
    <Hop tieuDe={`Đối chiếu vùng biến động: ${lop.ten}`} rong={900} onDong={onDong}
      chan={<>{chung}<button onClick={() => datKq(null)} disabled={!!dang}>Chọn bản đồ khác</button><button onClick={() => void excel()} disabled={!!dang} data-nut="dcv-excel">Xuất Excel</button><button className="chinh" onClick={ghi} disabled={!!dang || !can.length} title={can.length ? "" : "Tích ít nhất một loại cần chú ý"} data-nut="dcv-ghi">Đánh số trên bản đồ</button></>}>
      <div data-dcv={can.length}>
        {khongGoi && <p className="canh-bao">Máy chưa nạp gói bản đồ nào nên mới so với lớp trong dự án.</p>}
        {dsDoi.length > 1 && <fieldset><legend>Loại thay đổi cần xem</legend><div style={{ display: "flex", flexWrap: "wrap", gap: "4px 18px" }} data-khung="dcv-doi">{dsDoi.map((x) => <label key={x} className="chk"><input type="checkbox" checked={!boDoi.has(x)} onChange={(e) => { const s = new Set(boDoi); if (e.target.checked) s.delete(x); else s.add(x); datBoDoi(s); }} /> {x} <span className="tt">{kq.filter((k) => loaiDoi(k.id) === x).length} vùng</span></label>)}</div></fieldset>}
        {coLoai.length ? <fieldset><legend>Tích loại cần chú ý</legend>
          <div className="ds-chon" data-khung="dcv-loai">{coLoai.map((b) => <details key={b.khoa} open={b.loai.length <= 12 || undefined}><summary><b>{b.ten}</b> <span className="tt">{b.goi !== b.ten && b.goi}{b.ngayTao && `, lập ngày ${ngay(b.ngayTao)}`}, {b.loai.length} loại{((n) => (n ? `, đã tích ${n}` : ""))(b.loai.filter((x) => tich.has(x.khoa)).length)}</span></summary>
            {b.loai.map((x) => <label key={x.khoa} className="chk"><input type="checkbox" checked={tich.has(x.khoa)} onChange={(e) => doiTich(x.khoa, e.target.checked)} /> <span className="o-mau" style={{ background: x.mau === "none" ? "#9e9e9e" : x.mau }} /> {x.nhan} <span className="tt">{x.soVung} vùng, {ha(x.dienTich)} ha</span></label>)}</details>)}</div>
        </fieldset> : <p><b>Không vùng biến động nào chạm các bản đồ đã so.</b></p>}
        {tich.size > 0 && <p><b>{can.length}</b> trong {kqXet.length} vùng nằm trong loại đã tích, cộng <b>{ha(can.reduce((s, x) => s + x.chuY, 0))}</b> ha.</p>}
        {can.length > 0 && <table className="bang bang-ht"><thead><tr><th style={{ textAlign: "left" }}>Thứ tự</th><th style={{ textAlign: "left" }}>Thay đổi</th><th className="phai">Cả vùng (ha)</th><th className="phai">Trong loại chú ý (ha)</th><th style={{ textAlign: "left" }}>Nằm trong</th><th style={{ textAlign: "left" }}>Xã, phường</th></tr></thead>
          <tbody>{can.slice(0, 200).map((x) => { const d = theoId.get(x.id)!; return <tr key={x.id}><td>{x.thuTu}</td><td style={{ textAlign: "left" }}>{String(d.thuocTinh.loai ?? "")}</td><td className="phai">{ha(dtVung.get(x.id) ?? dienTichDoiTuong(d))}</td><td className="phai">{ha(x.chuY)}</td><td style={{ textAlign: "left" }}>{x.cham}</td><td style={{ textAlign: "left" }}>{String(d.thuocTinh.xa ?? "")}</td></tr>; })}</tbody></table>}
        {[...new Set(kqXet.flatMap((k) => k.luuY ?? []))].map((y) => <p key={y} className="canh-bao">{y}</p>)}
        {can.length > 200 && <p className="tt">Hiện 200 trong {can.length} vùng; bản Excel có đủ.</p>}
        <p className="tt">Tính trên {tenHe(he!)}. {LUU_Y}</p>
      </div>
    </Hop>
  );
}
