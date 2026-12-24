/** Cột và nhãn của một lớp: thêm/tính cột, đặt nhãn bản đồ, nối dữ liệu Excel, đổi tên, xóa cột. */
import { useMemo, useRef, useState } from "react";
import { COT_TINH, heDo, sangSo, type DongBang } from "../loi/bang-thuoc-tinh";
import { cotLaTrongMau, doiTenCot, ghiCot, hienSo, noiExcel, tieuDeExcel, tinhO, xoaCot, type NguonCot, type PhepTinh } from "../loi/cot-bang";
import type { DuAn, LopDuLieu } from "../loi/kieu";
import type { O } from "../loi/nhap/bang";
import { tenCacCot, tenCot } from "../loi/ten-cot";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { goiNen } from "../nen/may-nen";
import { Hop } from "./Hop";
import { layRanh } from "./vi-tri";

type The = "tinh" | "excel" | "sua";
const TOI_DA_XA = 20_000;
const KIEU: [NguonCot["kieu"], string][] = [
  ["dt-m2", "Diện tích (m²)"], ["dt-ha", "Diện tích (ha)"], ["dai", "Chu vi / chiều dài (m)"], ["xa", "Xã, phường chứa đối tượng"],
  ["stt", "Số thứ tự"], ["phep", "Phép tính giữa hai cột"], ["ghep", "Ghép chữ từ nhiều cột"], ["gia-tri", "Một giá trị cho tất cả"],
];
const PHEP: [PhepTinh, string][] = [["+", "+"], ["-", "−"], ["*", "×"], ["/", "÷"]];

export function HopCot({ duAn, lop, cot, dong, daLoc, coLoc, soHong, suaLop, bao, onDong }: {
  duAn: DuAn; lop: LopDuLieu; cot: string[]; dong: DongBang[]; daLoc: DongBang[]; coLoc: boolean; soHong: number;
  suaLop(id: string, moTa: string, f: (l: LopDuLieu) => LopDuLieu): void; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void;
}) {
  const [the, datThe] = useState<The>("tinh");
  const [dang, datDang] = useState("");
  const [loi, datLoi] = useState("");
  const tieuDe = useMemo(() => tenCacCot(cot), [cot]);
  const luaChon = cot.map((c, i) => <option key={c} value={c}>{tieuDe[i]}</option>);

  /* --- tính cột */
  const [kieu, datKieu] = useState<NguonCot["kieu"]>("dt-m2");
  const [dich, datDich] = useState("");
  const [tenMoi, datTenMoi] = useState("");
  const [le, datLe] = useState("");
  const [gt, datGt] = useState("");
  const [a, datA] = useState("");
  const [b, datB] = useState("");
  const [phep, datPhep] = useState<PhepTinh>("/");
  const [mau, datMau] = useState("");
  const [chiLoc, datChiLoc] = useState(coLoc);
  const oMau = useRef<HTMLInputElement>(null);
  const ds = chiLoc && coLoc ? daLoc : dong;
  const coLe = kieu === "dt-m2" || kieu === "dt-ha" || kieu === "dai" || kieu === "phep";
  const leMd = kieu === "dt-ha" ? 4 : 2, soLe = le === "" ? leMd : Math.min(8, Math.max(0, Math.trunc(Number(le)) || 0));
  const tenDich = dich === "@moi" || !dich ? tenMoi.trim() : dich;
  const canDo = kieu === "dt-m2" || kieu === "dt-ha" || kieu === "dai";
  const laXa = (lop.tenTep ?? "").startsWith("rung-xa:");
  /** Vế của phép tính: nhận tên cột gốc hoặc tên đang hiện trên bảng; còn lại phải là số. */
  const ve = (v: string) => { const t = v.trim(); return cot.includes(t) || t in COT_TINH ? t : (cot[tieuDe.indexOf(t)] ?? Object.entries(COT_TINH).find((x) => x[1] === t)?.[0] ?? t); };
  const veSai = [a, b].map(ve).find((v) => v && !cot.includes(v) && !(v in COT_TINH) && sangSo(v) === null);
  const nguon = (xa: ReadonlyMap<string, string>): NguonCot =>
    kieu === "gia-tri" ? { kieu, gt } : kieu === "stt" ? { kieu, tu: gt === "" ? 1 : Math.trunc(Number(gt)) || 0 } : kieu === "xa" ? { kieu, xa } : kieu === "ghep" ? { kieu, mau }
    : kieu === "phep" ? { kieu, a: ve(a), b: ve(b), phep, le: soLe } : { kieu, le: soLe };
  const vuong =
    !tenDich ? "Đặt tên cột mới."
    : (dich === "@moi" || !dich) && (cot.includes(tenDich) || tenDich.startsWith("@")) ? `Đã có cột "${tenDich}": đặt tên khác, hoặc chọn cột đó ở ô "Ghi vào" để ghi đè.`
    : canDo && !heDo(lop.he, duAn.heLamViec) ? "Chưa đo được: lớp cần có hệ tọa độ và dự án cần Hệ làm việc phẳng (VN-2000/UTM)."
    : kieu === "xa" && !lop.he ? "Lớp chưa khai báo hệ tọa độ nên chưa biết ở xã nào."
    : kieu === "xa" && ds.length > TOI_DA_XA ? `Trên ${TOI_DA_XA.toLocaleString("vi-VN")} đối tượng: lọc bớt hoặc tách lớp rồi tính.`
    : kieu === "phep" && (!a || !b) ? "Chọn cột hoặc nhập số cho cả hai vế."
    : kieu === "phep" && veSai ? `"${veSai}" không phải tên cột, cũng không phải số.`
    : kieu === "ghep" && !mau.trim() ? "Nhập mẫu ghép."
    : kieu === "ghep" && cotLaTrongMau(mau, cot).length ? `Mẫu ghép có tên cột không có trong bảng: ${cotLaTrongMau(mau, cot).join(", ")}.`
    : "";
  const xemThu = vuong || kieu === "xa" ? "" : ds.slice(0, 3).map((r, i) => { const v = tinhO(r, i, nguon(new Map()), new Set(cot)); return v === null ? "(để trống)" : hienSo(v); }).join("  ·  ");

  const tinh = async () => {
    datLoi("");
    try {
      let xa = new Map<string, string>();
      if (kieu === "xa") {
        datDang("Đang đối chiếu ranh 75 xã…");
        xa = new Map(await goiNen("xaTungDoiTuong", [ds.map((r) => r.d), lop.he!, await layRanh()]));
      }
      const n = nguon(xa), r = ghiCot(lop.doiTuong, ds, tenDich, n, cot);
      if (!r.ghi) return datLoi(kieu === "xa" ? "Không đối tượng nào nằm trong 75 xã, phường của tỉnh: kiểm tra lại hệ tọa độ, kinh tuyến trục của lớp." : "Không ô nào tính được: cột nguồn trống hoặc không phải số.");
      const ghiDe = tenDich !== "@nhan" && cot.includes(tenDich) ? ds.filter((x) => (x.d.thuocTinh[tenDich] ?? "") !== "").length : 0;
      if (ghiDe && !window.confirm(`Cột "${tenCot(tenDich)}" đang có ${ghiDe} ô có dữ liệu sẽ bị ghi đè (hoàn tác được bằng Ctrl+Z). Tiếp tục?`)) return;
      const ten = tenDich === "@nhan" ? "nhãn" : `cột "${tenCot(tenDich)}"`;
      suaLop(lop.id, `Tính ${ten} của lớp "${lop.ten}": ${KIEU.find((k) => k[0] === kieu)![1]} (${r.ghi} đối tượng)`, (l) => ({ ...l, doiTuong: ghiCot(l.doiTuong, ds, tenDich, n, cot).ds, kieu: tenDich === "@nhan" ? { ...l.kieu, hienNhan: true } : l.kieu }));
      bao(r.khong || (canDo && soHong) ? "canh-bao" : "thong-tin", `Đã ghi ${ten} cho ${r.ghi} đối tượng${r.khong ? `; ${r.khong} đối tượng không tính được, giữ nguyên` : ""}${canDo && soHong ? `. Có ${soHong} vùng tự cắt, diện tích các vùng này không đúng` : ""}.`);
      onDong();
    } catch (e) {
      datLoi(`Không tính được: ${thongDiepLoi(e)}`);
    } finally {
      datDang("");
    }
  };

  /* --- nối Excel */
  const [tep, datTep] = useState<{ ten: string; trang: { ten: string; bang: O[][] }[] } | null>(null);
  const [trang, datTrang] = useState(0);
  const [dongTd, datDongTd] = useState(0);
  const [khoa, datKhoa] = useState<{ lop: string; ex: string }[]>([{ lop: "", ex: "" }]);
  const [lay, datLay] = useState<number[]>([]);
  const bang = tep?.trang[trang]?.bang ?? [];
  const cotEx = useMemo(() => tieuDeExcel(bang, dongTd), [bang, dongTd]);
  const chonTrang = (t: { bang: O[][] }[], i: number) => {
    datTrang(i);
    // Dòng đầu tiên có từ hai ô chữ trở lên: gợi ý làm dòng tiêu đề, người dùng đổi được.
    const d = (t[i]?.bang ?? []).findIndex((h) => (h ?? []).filter((x) => typeof x === "string" && x.trim()).length >= 2);
    datDongTd(Math.max(0, d));
    datKhoa((k) => k.map((x) => ({ ...x, ex: "" })));
    datLay([]);
  };
  const moExcel = async (f: File | undefined) => {
    if (!f) return;
    datLoi("");
    datDang(`Đang đọc ${f.name}…`);
    try {
      const r = await goiNen("nhapTep", [f.name, new Uint8Array(await f.arrayBuffer())]);
      if (r.dang !== "bang") throw new Error("tệp này không phải bảng Excel, CSV");
      datTep({ ten: f.name, trang: r.trang });
      chonTrang(r.trang, 0);
    } catch (e) {
      datLoi(`Không đọc được tệp: ${thongDiepLoi(e)}`);
    } finally {
      datDang("");
    }
  };
  const khoaDu = khoa.every((k) => k.lop && k.ex !== "");
  const noi = useMemo(
    () => (tep && khoaDu && lay.length ? noiExcel(lop.doiTuong, cot, bang, { dongTieuDe: dongTd, khoa: khoa.map((k) => ({ lop: k.lop, ex: Number(k.ex) })), lay }) : null),
    [tep, khoaDu, khoa, lay, bang, dongTd, lop.doiTuong, cot],
  );
  const doNoi = () => {
    if (!noi?.khop) return;
    suaLop(lop.id, `Nối Excel "${tep!.ten}" vào lớp "${lop.ten}": ${noi.cotMoi.length} cột, ${noi.khop} đối tượng khớp`, (l) => ({ ...l, doiTuong: noi.ds }));
    bao(noi.thieu || noi.trung.length || noi.trongKhoa ? "canh-bao" : "thong-tin", `Đã nối ${noi.cotMoi.length} cột cho ${noi.khop}/${lop.doiTuong.length} đối tượng từ "${tep!.ten}".`);
    onDong();
  };

  /* --- đổi tên, xóa */
  const [cotSua, datCotSua] = useState("");
  const [tenSua, datTenSua] = useState("");

  return (
    <Hop tieuDe={`Cột và nhãn: ${lop.ten}`} rong={720} onDong={onDong}
      chan={<>
        {dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}{loi && <span className="loi" role="alert">{loi}</span>}
        <span className="gian" />
        <button onClick={onDong}>Đóng</button>
        {the === "tinh" && <button className="chinh" disabled={!!vuong || !!dang} title={vuong || undefined} onClick={() => void tinh()} data-nut="cot-tinh">Ghi cho {ds.length.toLocaleString("vi-VN")} đối tượng</button>}
        {the === "excel" && <button className="chinh" disabled={!noi?.khop || !!dang} onClick={doNoi} data-nut="cot-noi">Nối vào lớp</button>}
      </>}>
      <div className="thanh-nho tab-nho" role="tablist">
        {([["tinh", "Thêm, tính cột và nhãn"], ["excel", "Nối dữ liệu Excel"], ["sua", "Đổi tên, xóa cột"]] as [The, string][]).map(([k, t]) => (
          <button key={k} role="tab" aria-selected={the === k} className={`nho${the === k ? " chon" : ""}`} onClick={() => (datThe(k), datLoi(""))} data-the-cot={k}>{t}</button>
        ))}
      </div>
      {laXa && <p className="canh-bao">Lớp này bật từ "Bản đồ theo xã": cột thêm vào sẽ mất khi tắt rồi bật lại xã. Muốn giữ lâu dài, tạo lớp riêng bằng "Cắt, gộp lớp" hoặc "Tách thành lớp mới".</p>}

      {the === "tinh" && <>
        <div className="luoi-2">
          <label>Ghi vào
            <select value={dich || "@moi"} onChange={(e) => datDich(e.target.value)} data-truong="cot-dich">
              <option value="@moi">Cột mới</option><option value="@nhan">Nhãn trên bản đồ</option>{luaChon}
            </select>
          </label>
          {(dich === "@moi" || !dich) && <label>Tên cột mới<input value={tenMoi} onChange={(e) => datTenMoi(e.target.value)} placeholder="Ví dụ: Diện tích thu hồi" data-truong="cot-ten" /></label>}
          <label>Nội dung
            <select value={kieu} onChange={(e) => (datKieu(e.target.value as NguonCot["kieu"]), datGt(""))} data-truong="cot-kieu">{KIEU.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          </label>
          {kieu === "gia-tri" && <label>Giá trị<input value={gt} onChange={(e) => datGt(e.target.value)} data-truong="cot-gt" /></label>}
          {kieu === "stt" && <label>Bắt đầu từ<input value={gt} onChange={(e) => datGt(e.target.value)} placeholder="1" inputMode="numeric" data-truong="cot-gt" /></label>}
          {coLe && <label>Số chữ số thập phân<input value={le} onChange={(e) => datLe(e.target.value)} placeholder={String(leMd)} inputMode="numeric" data-truong="cot-le" /></label>}
        </div>
        {kieu === "phep" && (
          <div className="cot-phep">
            {([[a, datA, "a"], [b, datB, "b"]] as const).map(([v, dat, m], i) => (
              <span key={m} style={{ display: "contents" }}>
                {i === 1 && <select aria-label="Phép tính" value={phep} onChange={(e) => datPhep(e.target.value as PhepTinh)} data-truong="cot-phep">{PHEP.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}
                <label>{i ? "Vế sau" : "Vế trước"}<input list="ds-cot-phep" value={v} onChange={(e) => dat(e.target.value)} placeholder="Tên cột hoặc số" data-truong={`cot-${m}`} /></label>
              </span>
            ))}
            <datalist id="ds-cot-phep"><option value="@dien-tich">Diện tích (m²)</option><option value="@dai">Chu vi / dài (m)</option>{luaChon}</datalist>
          </div>
        )}
        {kieu === "ghep" && (
          <label>Mẫu ghép
            <input ref={oMau} value={mau} onChange={(e) => datMau(e.target.value)} placeholder="Ví dụ: {to}/{thua}" data-truong="cot-mau" />
            <select value="" aria-label="Chèn cột vào mẫu" onChange={(e) => (datMau((m) => `${m}{${e.target.value}}`), oMau.current?.focus())} data-truong="cot-chen"><option value="">Chèn cột…</option>{luaChon}</select>
            <small>Chữ ngoài ngoặc nhọn được giữ nguyên.</small>
          </label>
        )}
        {kieu === "xa" && <small>Đối tượng nằm trên nhiều xã ghi đủ tên, xã chiếm nhiều diện tích đứng trước; phần dưới 0,1% bỏ qua.</small>}
        {canDo && <small>Số ghi vào cột không tự đổi khi sửa hình: sửa ranh xong thì tính lại.</small>}
        {coLoc && <label className="chk"><input type="checkbox" checked={chiLoc} onChange={(e) => datChiLoc(e.target.checked)} data-truong="cot-chi-loc" /> Chỉ ghi cho {daLoc.length.toLocaleString("vi-VN")} đối tượng đang lọc</label>}
        <p className="tt" data-xem-thu>{vuong || (xemThu ? <>Xem thử: <b>{xemThu}</b></> : "")}</p>
      </>}

      {the === "excel" && <>
        <label>Tệp Excel hoặc CSV<input type="file" accept=".xlsx,.xlsm,.xls,.csv,.txt" onChange={(e) => void moExcel(e.target.files?.[0])} data-tep="cot-excel" /></label>
        {!tep && <p className="tt">Dùng khi có bản vẽ thửa và một bảng Excel về chủ sử dụng, loại đất… Phần mềm ghép hai bên theo cột chung như số tờ, số thửa.</p>}
        {tep && <>
          <div className="luoi-2">
            {tep.trang.length > 1 && <label>Trang tính<select value={trang} onChange={(e) => chonTrang(tep.trang, Number(e.target.value))}>{tep.trang.map((t, i) => <option key={i} value={i}>{t.ten}</option>)}</select></label>}
            <label>Dòng tiêu đề<input type="number" min={1} max={Math.max(1, bang.length)} value={dongTd + 1} onChange={(e) => (datDongTd(Math.max(0, (Number(e.target.value) || 1) - 1)), datLay([]))} data-truong="noi-dong" /></label>
          </div>
          {khoa.map((k, i) => (
            <div className="luoi-2" key={i}>
              <label>{i ? "và cột của lớp" : "Ghép theo cột của lớp"}<select value={k.lop} onChange={(e) => datKhoa(khoa.map((x, j) => (j === i ? { ...x, lop: e.target.value } : x)))} data-truong={`noi-lop-${i}`}><option value="">Chọn cột</option><option value="@nhan">Nhãn</option>{luaChon}</select></label>
              <label>bằng cột Excel<select value={k.ex} onChange={(e) => datKhoa(khoa.map((x, j) => (j === i ? { ...x, ex: e.target.value } : x)))} data-truong={`noi-ex-${i}`}><option value="">Chọn cột</option>{cotEx.map((c, j) => <option key={j} value={j}>{c}</option>)}</select></label>
            </div>
          ))}
          <div>{khoa.length < 3
            ? <button className="nho" onClick={() => datKhoa([...khoa, { lop: "", ex: "" }])} data-nut="noi-them-khoa">Thêm cột ghép (ví dụ cả tờ và thửa)</button> : null}{" "}
            {khoa.length > 1 && <button className="nho" onClick={() => datKhoa(khoa.slice(0, -1))}>Bớt một cột ghép</button>}</div>
          <fieldset>
            <legend>Cột Excel cần lấy</legend>
            <div className="ds-cot-lay">{cotEx.map((c, j) => <label key={j} className="chk"><input type="checkbox" checked={lay.includes(j)} onChange={(e) => datLay(e.target.checked ? [...lay, j].sort((x, y) => x - y) : lay.filter((x) => x !== j))} data-lay={j} /> {c}</label>)}</div>
          </fieldset>
          {noi && (
            <div data-kq-noi>
              <p><b>Khớp {noi.khop.toLocaleString("vi-VN")}/{lop.doiTuong.length.toLocaleString("vi-VN")} đối tượng.</b>{noi.thieu ? ` ${noi.thieu} đối tượng không có trong Excel.` : ""}{noi.trongKhoa ? ` ${noi.trongKhoa} đối tượng trống cột ghép.` : ""}{noi.du.length ? ` ${noi.du.length} dòng Excel không có trên bản vẽ.` : ""}</p>
              {noi.trung.length > 0 && <p className="canh-bao">{noi.trung.length} giá trị có nhiều dòng trong Excel nên không ghép: {noi.trung.slice(0, 8).join("; ")}{noi.trung.length > 8 ? "…" : ""}. Sửa Excel hoặc thêm cột ghép.</p>}
              {noi.du.length > 0 && <small>Có trong Excel, không có trên bản vẽ: {noi.du.slice(0, 12).join("; ")}{noi.du.length > 12 ? "…" : ""}</small>}
            </div>
          )}
        </>}
      </>}

      {the === "sua" && <>
        <div className="luoi-2">
          <label>Cột<select value={cotSua} onChange={(e) => (datCotSua(e.target.value), datTenSua(e.target.value))} data-truong="cot-sua"><option value="">Chọn cột</option>{luaChon}</select></label>
          <label>Tên mới<input value={tenSua} disabled={!cotSua} onChange={(e) => datTenSua(e.target.value)} data-truong="cot-ten-sua" /></label>
        </div>
        <div>
          <button className="nho" disabled={!cotSua || !tenSua.trim() || tenSua.trim().startsWith("@") || cot.includes(tenSua.trim())} title={cotSua && tenSua.trim() !== cotSua && cot.includes(tenSua.trim()) ? "Đã có cột tên này" : undefined} data-nut="cot-doi-ten"
            onClick={() => (suaLop(lop.id, `Đổi tên cột "${cotSua}" thành "${tenSua.trim()}"`, (l) => doiTenCot(l, cotSua, tenSua.trim())), onDong())}>Đổi tên</button>{" "}
          <button className="nho nguy-hiem" disabled={!cotSua} data-nut="cot-xoa"
            onClick={() => window.confirm(`Xóa cột "${tenCot(cotSua)}" khỏi lớp "${lop.ten}"? Tệp gốc không đổi; hoàn tác được bằng Ctrl+Z.`) && (suaLop(lop.id, `Xóa cột "${cotSua}" của lớp "${lop.ten}"`, (l) => xoaCot(l, cotSua)), onDong())}>Xóa cột</button>
        </div>
      </>}
    </Hop>
  );
}
