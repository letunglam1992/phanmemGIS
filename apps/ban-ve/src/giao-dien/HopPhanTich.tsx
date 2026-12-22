/** Hộp "Kiểm tra lỗi hình học" và "Xử lý lớp" (cắt, giao, trừ, gộp, vùng đệm, đường khép kín → vùng). Tính ở luồng nền; kết quả luôn là lớp mới. */
import { useState } from "react";
import { goiNen, huyViecNen } from "../nen/may-nen";
import { TUY_CHON_KIEM_TRA, type KetQuaKiemTra } from "../loi/phan-tich/kiem-tra-hinh";
import type { PhepXuLy } from "../loi/phan-tich/xu-ly";
import { sangSo } from "../loi/bang-thuoc-tinh";
import { tenHe, type HeToaDo } from "../loi/he-toa-do";
import { taoLop, type DuAn, type LopDuLieu } from "../loi/kieu";
import { Hop } from "./Hop";

export interface PhienKiemTra extends KetQuaKiemTra {
  lopId: string;
  tenLop: string;
  he: HeToaDo;
  saiSo: number;
  /** Đối tượng lúc kiểm tra — khác với lớp hiện tại thì kết quả đã cũ. */
  doiTuong: LopDuLieu["doiTuong"];
}

const lopCoHinh = (d: DuAn) => d.lop.filter((l) => l.doiTuong.length && !l.anh);
const ChonLop = ({ ds, v, onDoi, nhan, ma }: { ds: LopDuLieu[]; v: string; onDoi(s: string): void; nhan: string; ma: string }) => (
  <label>{nhan}<select value={v} onChange={(e) => onDoi(e.target.value)} data-truong={ma}>{ds.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length.toLocaleString("vi-VN")}) — {tenHe(l.he)}</option>)}</select></label>
);

export function HopKiemTra({ duAn, lopChon, onXong, onDong }: { duAn: DuAn; lopChon: string | null; onXong(p: PhienKiemTra): void; onDong(): void }) {
  const ds = lopCoHinh(duAn);
  const [id, datId] = useState(ds.find((l) => l.id === lopChon)?.id ?? ds[0]?.id ?? "");
  const [tc, datTc] = useState({ saiSo: String(TUY_CHON_KIEM_TRA.saiSo).replace(".", ","), vungNho: "1", chongToiThieu: "0,01", kheToiDa: "100" });
  const [loi, datLoi] = useState<string | null>(null);
  const [dang, datDang] = useState(false);
  const o = (k: keyof typeof tc, nhan: string) => <label>{nhan}<input value={tc[k]} onChange={(e) => datTc({ ...tc, [k]: e.target.value })} data-truong={`kt-${k}`} inputMode="decimal" /></label>;
  const chay = async () => {
    const l = ds.find((x) => x.id === id);
    if (!l) return datLoi("Chọn lớp cần kiểm tra.");
    const v = Object.fromEntries(Object.entries(tc).map(([k, s]) => [k, sangSo(s)])) as Record<keyof typeof tc, number | null>;
    if (Object.values(v).some((x) => x === null || x < 0)) return datLoi("Các ngưỡng phải là số không âm.");
    datLoi(null);
    datDang(true);
    try {
      const r = await goiNen("kiemTraLop", [l, duAn.heLamViec, v as Record<keyof typeof tc, number>]);
      onXong({ ...r, lopId: l.id, tenLop: l.ten, saiSo: v.saiSo!, doiTuong: l.doiTuong });
    } catch (e) {
      datLoi((e as Error).message);
      datDang(false);
    }
  };
  return (
    <Hop tieuDe="Kiểm tra lỗi hình học của lớp" rong={680} onDong={() => (dang && huyViecNen(), onDong())}
      chan={<>{loi && <span className="loi">{loi}</span>}<button onClick={() => (dang ? huyViecNen() : onDong())}>{dang ? "Dừng" : "Đóng"}</button><button className="chinh" onClick={() => void chay()} disabled={dang || !ds.length} data-nut="chay-kiem-tra">{dang ? "Đang kiểm tra…" : "Kiểm tra"}</button></>}>
      <ChonLop ds={ds} v={id} onDoi={datId} nhan="Lớp cần kiểm tra" ma="kt-lop" />
      <p className="tt">Tìm: vùng tự cắt, tọa độ hỏng, thiếu đỉnh, đỉnh trùng, gai, đối tượng trùng lặp, đường gần khép kín, hai vùng trong lớp chồng nhau, khe hở nhỏ giữa các vùng. Bấm từng dòng kết quả để tới vị trí lỗi.</p>
      <div className="luoi-2">
        {o("saiSo", "Đỉnh coi là trùng khi cách nhau không quá (m)")}
        {o("chongToiThieu", "Bỏ qua chồng lấn không quá (m²)")}
        {o("vungNho", "Báo vùng nhỏ hơn (m²; 0 = không báo)")}
        {o("kheToiDa", "Báo khe hở không quá (m²; 0 = không tìm)")}
      </div>
      <p className="tt">Các ngưỡng điền sẵn chỉ là giá trị khởi đầu của phần mềm, không phải quy định; chọn theo độ chính xác của bản đồ nguồn.</p>
    </Hop>
  );
}

type PhepUi = PhepXuLy | "khep" | "tach-phan";
const PHEP: Record<PhepUi, { ten: string; moTa: string }> = {
  cat: { ten: "Cắt theo ranh", moTa: "Giữ phần của lớp A nằm trong các vùng của lớp B. Thuộc tính lấy theo lớp A." },
  giao: { ten: "Giao hai lớp", moTa: "Phần chung của từng cặp đối tượng A – B, mang thuộc tính của cả hai lớp. Dùng để lập bảng: thửa nào nằm trên loại rừng, loại quy hoạch nào, bao nhiêu m²." },
  tru: { ten: "Trừ", moTa: "Phần của lớp A nằm ngoài mọi vùng của lớp B." },
  gop: { ten: "Gộp vùng", moTa: "Gộp các vùng của lớp A có cùng giá trị một trường; bỏ ranh chung." },
  dem: { ten: "Vùng đệm", moTa: "Vùng cách đối tượng của lớp A một khoảng cho trước (hành lang đường, suối…). Bán kính do bạn nhập theo căn cứ áp dụng." },
  khep: { ten: "Đường khép kín thành vùng", moTa: "Đường có điểm cuối trùng điểm đầu được đổi thành vùng để tính diện tích; đường hở giữ nguyên." },
  "tach-phan": { ten: "Tách vùng nhiều phần", moTa: "Thửa/lô gồm nhiều mảnh rời đang là một đối tượng được tách thành từng đối tượng, thêm cột \"phan\"; thuộc tính chép cho mọi mảnh." },
};

export function HopXuLy({ duAn, lopChon, onXong, onDong }: { duAn: DuAn; lopChon: string | null; onXong(l: LopDuLieu, moTa: string): void; onDong(): void }) {
  const ds = lopCoHinh(duAn);
  const [phep, datPhep] = useState<PhepUi>("cat");
  const [a, datA] = useState(ds.find((l) => l.id === lopChon)?.id ?? ds[0]?.id ?? "");
  const [b, datB] = useState(ds.find((l) => l.id !== a)?.id ?? "");
  const [truong, datTruong] = useState("");
  const [r, datR] = useState("");
  const [gopDem, datGopDem] = useState(true);
  const [boManh, datBoManh] = useState("0,01");
  const [khep, datKhep] = useState(true);
  const [saiSoKhep, datSaiSoKhep] = useState("0,01");
  const [loi, datLoi] = useState<string | null>(null);
  const [dang, datDang] = useState(false);
  const la = ds.find((l) => l.id === a), lb = ds.find((l) => l.id === b);
  const canB = phep === "cat" || phep === "giao" || phep === "tru";
  const cot = la ? [...new Set(la.doiTuong.slice(0, 5000).flatMap((d) => Object.keys(d.thuocTinh)))] : [];
  const chay = async () => {
    if (!la || (canB && !lb)) return datLoi("Chọn đủ lớp.");
    if (canB && a === b) return datLoi("Chọn hai lớp khác nhau.");
    const [bk, bm, ss] = [sangSo(r), sangSo(boManh), sangSo(saiSoKhep)];
    if (phep === "dem" && !bk) return datLoi("Nhập bán kính vùng đệm khác 0.");
    if (bm === null || bm < 0 || ss === null || ss < 0) return datLoi("Ngưỡng phải là số không âm.");
    datLoi(null);
    datDang(true);
    try {
      const k = await goiNen("xuLyLop", [la, canB ? lb! : null, duAn.heLamViec, { phep, truongGop: truong, banKinh: bk ?? 0, gopDem, boManh: bm, khepDuong: phep === "khep" || (khep && phep !== "tach-phan") ? ss : null }]);
      if (!k.doiTuong.length) {
        datDang(false);
        return datLoi(phep === "tach-phan" ? "Lớp không có vùng nào gồm nhiều phần." : phep === "khep" ? "Lớp không có đường nào khép kín trong sai số đã nhập." : "Kết quả rỗng: các đối tượng không giao nhau, hoặc mọi mảnh đều nhỏ hơn ngưỡng.");
      }
      const ten = { cat: `${la.ten} — cắt theo ${lb?.ten}`, giao: `${la.ten} ∩ ${lb?.ten}`, tru: `${la.ten} — trừ ${lb?.ten}`, gop: `${la.ten} — gộp${truong ? ` theo ${truong}` : ""}`, dem: `${la.ten} — đệm ${r} m`, khep: `${la.ten} — vùng`, "tach-phan": `${la.ten} — tách phần` }[phep];
      const l = taoLop(ten, "ket-qua", k.he, k.doiTuong, duAn.lop.length);
      const f = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
      const tom = `${PHEP[phep].ten}: ${k.doiTuong.length} đối tượng, tổng diện tích ${f(k.dienTichRa)} m² (lớp A: ${f(k.dienTichVao)} m²), tính trên ${tenHe(k.he)}`;
      l.canhBao = [tom, ...k.ghiChu];
      onXong(l, tom);
    } catch (e) {
      datLoi((e as Error).message);
      datDang(false);
    }
  };
  return (
    <Hop tieuDe="Xử lý lớp" rong={760} onDong={() => (dang && huyViecNen(), onDong())}
      chan={<>{loi && <span className="loi">{loi}</span>}<button onClick={() => (dang ? huyViecNen() : onDong())}>{dang ? "Dừng" : "Đóng"}</button><button className="chinh" onClick={() => void chay()} disabled={dang || !ds.length} data-nut="chay-xu-ly">{dang ? "Đang xử lý…" : "Tạo lớp kết quả"}</button></>}>
      <div className="luoi-2">
        <fieldset>
          <legend>Phép xử lý</legend>
          {(Object.keys(PHEP) as PhepUi[]).map((k) => <label key={k} className="chk"><input type="radio" name="phep" checked={phep === k} onChange={() => (datPhep(k), datLoi(null))} data-phep={k} /> {PHEP[k].ten}</label>)}
        </fieldset>
        <div className="cot">
          <p className="tt">{PHEP[phep].moTa}</p>
          <ChonLop ds={ds} v={a} onDoi={(v) => (datA(v), datTruong(""))} nhan={canB ? "Lớp A (lấy hình, thuộc tính)" : "Lớp"} ma="xl-a" />
          {canB && <ChonLop ds={ds} v={b} onDoi={datB} nhan="Lớp B (vùng)" ma="xl-b" />}
          {phep === "gop" && <label>Gộp theo trường<select value={truong} onChange={(e) => datTruong(e.target.value)} data-truong="xl-truong"><option value="">(gộp tất cả thành một)</option>{cot.map((c) => <option key={c}>{c}</option>)}</select></label>}
          {phep === "dem" && (
            <>
              <label>Bán kính (m; số âm = thu vào trong vùng)<input value={r} onChange={(e) => datR(e.target.value)} data-truong="xl-ban-kinh" inputMode="decimal" /></label>
              <label className="chk"><input type="checkbox" checked={gopDem} onChange={(e) => datGopDem(e.target.checked)} /> Gộp các vùng đệm chồng nhau</label>
            </>
          )}
          {phep !== "khep" && phep !== "tach-phan" && <label>Bỏ mảnh vụn không quá (m²)<input value={boManh} onChange={(e) => datBoManh(e.target.value)} inputMode="decimal" data-truong="xl-bo-manh" /></label>}
          {phep !== "khep" && phep !== "dem" && phep !== "tach-phan" && <label className="chk"><input type="checkbox" checked={khep} onChange={(e) => datKhep(e.target.checked)} /> Coi đường khép kín là vùng</label>}
          {(phep === "khep" || (khep && phep !== "dem" && phep !== "tach-phan")) && <label>Khép kín khi điểm đầu, cuối cách nhau không quá (m)<input value={saiSoKhep} onChange={(e) => datSaiSoKhep(e.target.value)} inputMode="decimal" /></label>}
        </div>
      </div>
      <p className="tt">Lớp gốc giữ nguyên. Hai lớp cùng một hệ phẳng thì tính ngay trên hệ đó; khác hệ thì tính trên Hệ làm việc của dự án{duAn.heLamViec ? ` (${tenHe(duAn.heLamViec)})` : " (chưa chọn)"}.</p>
    </Hop>
  );
}
