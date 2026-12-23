/** Đối chiếu bảng chỉ tiêu sử dụng đất trong hồ sơ (dán từ Excel, Word) với diện tích đo trên bản vẽ. */
import { useMemo, useState } from "react";
import { sangSo } from "../loi/bang-thuoc-tinh";
import { goiYCot } from "../loi/chon-cot";
import { tenHe, type HeToaDo } from "../loi/he-toa-do";
import type { DuAn, LopDuLieu } from "../loi/kieu";
import { doiChieu, dongTuBang, goiYCotTheoBang, goiYGhep, soVn, tachBangDan, type BangDan, type DongHoSo, type KetQuaBanVe, type VaiCotCt } from "../loi/phan-tich/chi-tieu";
import { tenCacCot } from "../loi/ten-cot";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { goiNen, huyViecNen } from "../nen/may-nen";
import { taiXuong } from "../tai-xuong";
import { Hop } from "./Hop";

type Bao = (muc: "thong-tin" | "canh-bao" | "loi", s: string) => void;
const VAI: [VaiCotCt, string][] = [["", "Bỏ qua"], ["ten", "Loại đất"], ["ma", "Ký hiệu"], ["dienTich", "Diện tích"], ["tyLe", "Tỷ lệ %"]];
/** Giữ bảng đã nhập khi đóng rồi mở lại hộp trong cùng phiên, theo từng dự án. */
let nhoLai: { duAn: string; dong: DongHoSo[]; tong: string; nguon: string } | null = null;
const cotLoai = (l?: LopDuLieu) => {
  const c = l ? [...new Set(l.doiTuong.slice(0, 5000).flatMap((d) => Object.keys(d.thuocTinh)))].filter((x) => !["tep", "ban_ghi", "nguon"].includes(x)) : [];
  const nhan = !!l?.doiTuong.some((d) => d.nhan);
  return { c, doan: goiYCot(c, "loai") || c.find((x) => /^(kh|ky_?hieu|ma)$/i.test(x)) || (nhan ? "@nhan" : (c.find((x) => /level|^lop$|layer/i.test(x)) ?? c[0] ?? "")) };
};

export function HopChiTieu({ duAn, lopChon, bao, onDong }: { duAn: DuAn; lopChon: string | null; bao: Bao; onDong(): void }) {
  const ds = useMemo(() => duAn.lop.filter((l) => !l.anh && l.he && l.doiTuong.some((d) => d.loai !== "diem")), [duAn.lop]);
  const [ve, datVe] = useState(() => (ds.find((l) => l.id === lopChon) ?? [...ds].sort((a, b) => b.doiTuong.length - a.doiTuong.length)[0])?.id ?? "");
  const lv = ds.find((l) => l.id === ve);
  const [truong, datTruong] = useState(() => cotLoai(lv).doan);
  const [ranh, datRanh] = useState("");
  const [le, datLe] = useState(1);
  const cu = nhoLai?.duAn === duAn.ten ? nhoLai : null;
  const [hs, datHs] = useState<DongHoSo[]>(cu?.dong ?? []);
  const [tong, datTong] = useState(cu?.tong ?? "");
  const [nguon, datNguon] = useState(cu?.nguon ?? "");
  const [dan, datDan] = useState<BangDan | null>(null);
  const [donVi, datDonVi] = useState<"m2" | "ha">("m2");
  const [bv, datBv] = useState<(KetQuaBanVe & { he: HeToaDo }) | null>(null);
  const [ghepTay, datGhepTay] = useState<Record<string, string>>({});
  const [nguong, datNguong] = useState("");
  const [dang, datDang] = useState("");
  const [loi, datLoi] = useState("");
  nhoLai = { duAn: duAn.ten, dong: hs, tong, nguon };
  const ghep = useMemo(() => (bv ? { ...goiYGhep(bv.loai.map((l) => l.loai), hs), ...ghepTay } : {}), [bv, hs, ghepTay]);
  const ng = nguong.trim() ? sangSo(nguong) : null, tongSo = tong.trim() ? soVn(tong) : null;
  const kq = useMemo(() => (bv && hs.some((d) => d.tinh) ? doiChieu(hs, tongSo, bv, ghep, ng, le) : null), [bv, hs, ghep, ng, le, tongSo]);
  const so = (v: number, n = le) => v.toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n });
  const { c: cot } = useMemo(() => cotLoai(lv), [lv]);
  const tieuDe = tenCacCot(cot);
  const nhanDan = (chu: string) => {
    datLoi("");
    const b = tachBangDan(chu);
    if (!b.dong.length || b.cot.length < 2) return datLoi("Chưa nhận ra bảng. Bôi đen cả bảng trong Excel hoặc Word, chép rồi dán vào ô này.");
    if (/\bha\b/i.test(b.dauCot.join(" ")) || /\(ha\)/i.test(chu)) datDonVi("ha");
    datDan(b);
  };
  const dungBang = () => {
    const r = dongTuBang(dan!, donVi);
    if (!r.dong.some((d) => d.tinh)) return datLoi("Không có dòng nào có diện tích. Kiểm tra lại cột Diện tích.");
    datHs(r.dong);
    const hopNhat = lv && goiYCotTheoBang(lv.doiTuong, [truong, "@nhan", ...cot], r.dong);
    if (hopNhat && hopNhat !== truong) datTruong(hopNhat), datBv(null);
    datTong(r.tong === null ? "" : r.tong.toLocaleString("vi-VN", { maximumFractionDigits: 4 }));
    datGhepTay({});
    datDan(null);
    const nhom = r.dong.filter((d) => !d.tinh && d.dienTich !== null).length;
    if (nhom) bao("thong-tin", `Đã bỏ tích ${nhom} dòng nhóm để không cộng hai lần (cộng các dòng còn lại khớp dòng tổng).`);
  };
  const sua = (id: string, x: Partial<DongHoSo>) => datHs((d) => d.map((r) => (r.id === id ? { ...r, ...x } : r)));
  const tinh = async () => {
    datLoi("");
    if (!lv || !truong) return datLoi("Chọn lớp bản vẽ và cột loại đất.");
    datDang("Đang đo diện tích trên bản vẽ…");
    try {
      datBv(await goiNen("chiTieu", [lv, truong, ds.find((l) => l.id === ranh) ?? null, duAn.heLamViec, le]));
      datGhepTay({});
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang("");
    }
  };
  const xuat = async (loai: "xlsx" | "docx") => {
    datLoi("");
    datDang("Đang ghi tệp…");
    try {
      const tt = { duAn: duAn.ten, lopVe: lv!.ten, lopRanh: ds.find((l) => l.id === ranh)?.ten ?? null, he: bv!.he, le, nguong: ng, nguonHoSo: nguon.trim(), ngay: new Date(), ghep };
      const u8 = await goiNen(loai === "xlsx" ? "chiTieuExcel" : "chiTieuWord", [kq!, bv!, tt]);
      const noi = await taiXuong(u8, `Chi-tieu-su-dung-dat_${duAn.ten}`.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 100) + `.${loai}`, `application/vnd.openxmlformats-officedocument.${loai === "xlsx" ? "spreadsheetml.sheet" : "wordprocessingml.document"}`);
      if (noi) bao("thong-tin", `Đã xuất bảng chỉ tiêu sử dụng đất: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang("");
    }
  };
  const td = "Đối chiếu chỉ tiêu sử dụng đất";
  if (!ds.length) return <Hop tieuDe={td} rong={540} onDong={onDong} chan={<button onClick={onDong}>Đóng</button>}><p>Cần một lớp bản vẽ quy hoạch sử dụng đất đã khai báo hệ tọa độ, trong đó mỗi lô ghi loại đất ở một cột hoặc ở nhãn.</p></Hop>;
  const xoaBv = () => (datBv(null), datLoi(""));
  return (
    <Hop tieuDe={td} rong={1080} onDong={() => (dang && huyViecNen(), onDong())}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={() => (dang ? huyViecNen() : onDong())}>{dang ? "Dừng" : "Đóng"}</button>
        <button className={kq ? "" : "chinh"} onClick={() => void tinh()} disabled={!!dang} data-nut="ct-tinh">{bv ? "Đo lại bản vẽ" : "Đo bản vẽ"}</button>
        {kq && <><button onClick={() => void xuat("docx")} disabled={!!dang} data-nut="ct-word">Xuất Word</button><button className="chinh" onClick={() => void xuat("xlsx")} disabled={!!dang} data-nut="ct-excel">Xuất Excel</button></>}</>}>
      <div className="luoi-2">
        <fieldset>
          <legend>1. Bảng cơ cấu trong hồ sơ</legend>
          {dan ? (
            <div data-xem-dan>
              <p className="tt">Kiểm tra vai trò từng cột rồi bấm Dùng bảng này. Dấu chấm được hiểu là phân nhóm nghìn, dấu phẩy là phần lẻ.</p>
              <div className="xem-truoc" style={{ maxHeight: "26vh" }}><table>
                <thead><tr>{dan.cot.map((v, i) => <th key={i}><select value={v} aria-label={`Cột ${i + 1}`} onChange={(e) => datDan({ ...dan, cot: dan.cot.map((x, j) => (j === i ? (e.target.value as VaiCotCt) : x === e.target.value ? "" : x)) })} data-cot-dan={i}>{VAI.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></th>)}</tr></thead>
                <tbody>{dan.dong.slice(0, 40).map((d, i) => <tr key={i}>{d.map((x, j) => <td key={j} className={dan.cot[j] === "dienTich" || dan.cot[j] === "tyLe" ? "so" : undefined}>{x}</td>)}</tr>)}</tbody></table></div>
              <div className="hang-nut"><label>Đơn vị diện tích <select value={donVi} onChange={(e) => datDonVi(e.target.value as "m2" | "ha")} data-truong="ct-don-vi"><option value="m2">m²</option><option value="ha">ha</option></select></label>
                <button onClick={() => datDan(null)}>Bỏ</button><button className="chinh" disabled={!dan.cot.includes("dienTich") || !dan.cot.includes("ten")} onClick={dungBang} data-nut="ct-dung-bang">Dùng bảng này</button></div>
            </div>
          ) : (
            <>
              <label>Dán bảng từ Excel hoặc Word<textarea rows={2} value="" onChange={() => {}} onPaste={(e) => (e.preventDefault(), nhanDan(e.clipboardData.getData("text/plain")))} placeholder="Bấm vào đây rồi Ctrl+V" data-truong="ct-dan" /></label>
              {hs.length > 0 && <div className="xem-truoc" style={{ maxHeight: "26vh" }}><table data-ho-so={hs.length}>
                <thead><tr><th title="Bỏ tích dòng nhóm để không cộng hai lần">Cộng</th><th>Loại đất</th><th>Ký hiệu</th><th>Diện tích (m²)</th><th /></tr></thead>
                <tbody>{hs.map((d) => <tr key={d.id}><td><input type="checkbox" checked={d.tinh} onChange={(e) => sua(d.id, { tinh: e.target.checked })} aria-label={`Cộng dòng ${d.ten}`} /></td><td><input value={d.ten} onChange={(e) => sua(d.id, { ten: e.target.value })} aria-label="Loại đất" /></td><td><input value={d.ma} onChange={(e) => sua(d.id, { ma: e.target.value })} style={{ width: 70 }} aria-label="Ký hiệu" /></td>
                  <td><input key={d.dienTich ?? "x"} defaultValue={d.dienTich?.toLocaleString("vi-VN", { maximumFractionDigits: 4 }) ?? ""} onBlur={(e) => sua(d.id, { dienTich: soVn(e.target.value) })} style={{ width: 110, textAlign: "right" }} inputMode="decimal" aria-label="Diện tích" /></td><td><button className="nho" onClick={() => datHs((x) => x.filter((r) => r.id !== d.id))} aria-label="Xóa dòng">×</button></td></tr>)}</tbody></table></div>}
              <div className="hang-nut"><button className="nho" onClick={() => datHs((d) => [...d, { id: `tay${Date.now()}`, ma: "", ten: "", dienTich: null, tyLe: null, tinh: true }])} data-nut="ct-them-dong">Thêm dòng</button>
                <label>Tổng ghi trong hồ sơ (m²) <input value={tong} onChange={(e) => datTong(e.target.value)} style={{ width: 120 }} inputMode="decimal" data-truong="ct-tong" /></label></div>
              <label>Nguồn số liệu<input value={nguon} onChange={(e) => datNguon(e.target.value)} placeholder="Ví dụ: Thuyết minh dự án, bảng 3.2, trang 45" data-truong="ct-nguon" /></label>
            </>
          )}
        </fieldset>
        <fieldset>
          <legend>2. Bản vẽ</legend>
          <label>Lớp bản vẽ sử dụng đất<select value={ve} onChange={(e) => (datVe(e.target.value), datTruong(cotLoai(ds.find((l) => l.id === e.target.value)).doan), xoaBv())} data-truong="ct-lop">{ds.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length.toLocaleString("vi-VN")}), {tenHe(l.he)}</option>)}</select></label>
          <label>Loại đất ghi ở<select value={truong} onChange={(e) => (datTruong(e.target.value), xoaBv())} data-truong="ct-truong"><option value="@nhan">Nhãn trên bản đồ</option>{cot.map((c, i) => <option key={c} value={c}>{tieuDe[i]}</option>)}</select></label>
          <label>Chỉ tính trong ranh dự án<select value={ranh} onChange={(e) => (datRanh(e.target.value), xoaBv())} data-truong="ct-ranh"><option value="">Không cắt, lấy cả lớp</option>{ds.filter((l) => l.id !== ve).map((l) => <option key={l.id} value={l.id}>{l.ten}</option>)}</select></label>
          <div className="luoi-2"><label>Làm tròn diện tích<select value={le} onChange={(e) => (datLe(Number(e.target.value)), xoaBv())}><option value={0}>1 m²</option><option value={1}>0,1 m²</option><option value={2}>0,01 m²</option></select></label>
            <label>Đánh dấu khi lệch quá (%)<input value={nguong} onChange={(e) => datNguong(e.target.value)} placeholder="Để trống: không đánh dấu" inputMode="decimal" data-truong="ct-nguong" /></label></div>
        </fieldset>
      </div>
      {bv && (
        <fieldset data-ban-ve={bv.loai.length}>
          <legend>3. Ghép loại đất trên bản vẽ với dòng của hồ sơ</legend>
          <div className="xem-truoc" style={{ maxHeight: "24vh" }}><table>
            <thead><tr><th>Trên bản vẽ</th><th>Số vùng</th><th>Diện tích (m²)</th><th>Dòng trong hồ sơ</th></tr></thead>
            <tbody>{bv.loai.map((l) => <tr key={l.loai} className={kq && !ghep[l.loai] ? "canh-bao" : undefined}><td>{l.loai || "(chưa ghi)"}</td><td className="so">{l.soVung}</td><td className="so">{so(l.dienTich)}</td>
              <td><select value={ghep[l.loai] ?? ""} onChange={(e) => datGhepTay({ ...ghepTay, [l.loai]: e.target.value })} aria-label={`Ghép ${l.loai}`} data-ghep={l.loai}><option value="">Không có trong hồ sơ</option>{hs.filter((d) => d.tinh).map((d) => <option key={d.id} value={d.id}>{[d.ma, d.ten].filter(Boolean).join(" · ")}</option>)}</select></td></tr>)}</tbody></table></div>
          {!hs.length && <p className="tt">Dán bảng của hồ sơ ở mục 1 để so.</p>}
        </fieldset>
      )}
      {kq && (
        <fieldset data-kq-chi-tieu={kq.dong.length}>
          <legend>4. Kết quả</legend>
          {kq.ghiChu.map((g) => <p key={g} className="canh-bao">{g}</p>)}
          <div className="xem-truoc" style={{ maxHeight: "36vh" }}><table>
            <thead><tr><th>Loại đất</th><th>Ký hiệu</th><th>Hồ sơ (m²)</th><th>Tỷ lệ (%)</th><th>Bản vẽ (m²)</th><th>Tỷ lệ (%)</th><th>Chênh lệch (m²)</th><th>Chênh lệch (%)</th><th>Ghi chú</th></tr></thead>
            <tbody>{kq.dong.map((d) => <tr key={d.id} className={d.xem ? "canh-bao" : undefined} data-xem={d.xem || undefined}><td>{d.ten}</td><td>{d.ma}</td><td className="so">{d.hoSo === null ? "" : so(d.hoSo)}</td><td className="so">{d.tyLeHoSo === null ? "" : so(d.tyLeHoSo, 2)}</td><td className="so">{so(d.banVe)}</td><td className="so">{so(d.tyLeBanVe, 2)}</td><td className="so">{d.lech === null ? "" : `${d.lech > 0 ? "+" : ""}${so(d.lech)}`}</td><td className="so">{d.lechPt === null ? "" : `${d.lechPt > 0 ? "+" : ""}${so(d.lechPt, 2)}`}</td><td>{d.ghiChu}</td></tr>)}
              <tr style={{ fontWeight: 600 }}><td>Tổng cộng</td><td /><td className="so">{so(kq.tongHoSo)}</td><td /><td className="so">{so(kq.tongBanVe)}</td><td /><td className="so">{kq.tongBanVe > kq.tongHoSo ? "+" : ""}{so(kq.tongBanVe - kq.tongHoSo)}</td><td /><td>{kq.chuaGhep.length ? "Gồm cả loại chưa ghép" : ""}</td></tr></tbody></table></div>
          <small>Bảng chỉ đối chiếu số liệu, không kết luận sự phù hợp với quy chuẩn, quy hoạch.</small>
        </fieldset>
      )}
    </Hop>
  );
}
