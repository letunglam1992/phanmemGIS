/** Thống kê thu hồi (thửa × ranh dự án) và so hai phiên bản ranh: bảng kết quả, Excel, lớp kết quả trên bản đồ. */
import { useMemo, useState } from "react";
import { sangSo } from "../loi/bang-thuoc-tinh";
import { goiYCot } from "../loi/chon-cot";
import { chuDienTich } from "../loi/cai-dat";
import { tenHe, type HeToaDo } from "../loi/he-toa-do";
import { taoLop, type DoiTuong, type DuAn, type LopDuLieu } from "../loi/kieu";
import { gomThuHoi, type CotThua, type KetQuaSoRanh, type KetQuaThuHoi } from "../loi/phan-tich/thu-hoi";
import { tenCacCot } from "../loi/ten-cot";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { goiNen, huyViecNen } from "../nen/may-nen";
import { taiXuong } from "../tai-xuong";
import type { DoiTuongChon } from "./BanDo2D";
import { Hop } from "./Hop";

type Bao = (muc: "thong-tin" | "canh-bao" | "loi", s: string) => void;
interface Props { duAn: DuAn; che: "thu-hoi" | "so-ranh"; lopChon: string | null; chon: DoiTuongChon | null; bao: Bao; onThemLop(ds: LopDuLieu[], moTa: string): void; onDong(): void }
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const COT: [keyof CotThua, string][] = [["to", "Tờ bản đồ"], ["thua", "Số thửa"], ["chu", "Chủ sử dụng"], ["loai", "Loại đất"], ["dtHoSo", "Diện tích theo hồ sơ (m²)"]];
const TOI_DA_DONG = 300;
type Kq = { che: "thu-hoi"; he: HeToaDo; k: KetQuaThuHoi } | { che: "so-ranh"; he: HeToaDo; k: KetQuaSoRanh };

export function HopThuHoi({ duAn, che, lopChon, chon, bao, onThemLop, onDong }: Props) {
  const thu = che === "thu-hoi";
  const ds = useMemo(() => duAn.lop.filter((l) => !l.anh && l.he && l.doiTuong.some((d) => d.loai === "vung")), [duAn.lop]);
  // ranh thường ít vùng, lớp thửa nhiều vùng; cùng số vùng thì lấy lớp nằm trên trong bảng lớp
  const it = [...ds].reverse().sort((a, b) => a.doiTuong.length - b.doiTuong.length);
  const [thua, datThua] = useState(() => (thu ? (it[it.length - 1]?.id ?? "") : ""));
  const [ranh, datRanh] = useState(() => (ds.find((l) => l.id === lopChon && l.id !== it[it.length - 1]?.id) ?? it.find((l) => l.id !== thua) ?? it[0])?.id ?? "");
  const [cu, datCu] = useState(() => it.find((l) => l.id !== ranh)?.id ?? "");
  const [chiChon, datChiChon] = useState(false);
  const lt = ds.find((l) => l.id === thua), lr = ds.find((l) => l.id === ranh), lc = ds.find((l) => l.id === cu);
  const cotCua = (l?: LopDuLieu) => (l ? [...new Set(l.doiTuong.slice(0, 5000).flatMap((d) => Object.keys(d.thuocTinh)))] : []);
  const cot = useMemo(() => cotCua(lt), [lt]);
  const doan = (c: string[]): CotThua => ({ to: goiYCot(c, "to"), thua: goiYCot(c, "thua"), chu: goiYCot(c, "chu"), loai: goiYCot(c, "loai"), dtHoSo: goiYCot(c, "dtHoSo") });
  const [vai, datVai] = useState<CotThua>(() => doan(cot));
  const [bo, datBo] = useState("0,5");
  const [le, datLe] = useState("1");
  const [dang, datDang] = useState("");
  const [loi, datLoi] = useState("");
  const [kq, datKq] = useState<Kq | null>(null);
  const [the, datThe] = useState<"thua" | "chu" | "loai">("thua");
  const [daThem, datDaThem] = useState(false);
  const xoaKq = () => (datKq(null), datLoi(""), datDaThem(false));
  const coChon = !!lr && chon?.lopId === lr.id && lr.doiTuong.some((d) => d.id === chon.dtId && d.loai === "vung");
  const ranhDung = (l: LopDuLieu) => (thu && chiChon && coChon ? { ...l, ten: `${l.ten}: ${l.doiTuong.find((d) => d.id === chon!.dtId)!.nhan ?? "vùng đang chọn"}`, doiTuong: l.doiTuong.filter((d) => d.id === chon!.dtId) } : l);
  const boManh = sangSo(bo), soLe = Number(le);
  const so = (v: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: soLe, maximumFractionDigits: soLe });

  const chay = async () => {
    xoaKq();
    if (!lr || (thu ? !lt : !lc)) return datLoi("Chọn đủ lớp.");
    if (thu ? thua === ranh : cu === ranh) return datLoi("Chọn hai lớp khác nhau.");
    if (boManh === null || boManh < 0) return datLoi("Ngưỡng mảnh nhỏ phải là số không âm.");
    datDang("Đang tính…");
    try {
      const tc = { cot: vai, boManh, le: soLe };
      if (thu) {
        const { he, ...k } = await goiNen("thuHoi", [lt!, ranhDung(lr), duAn.heLamViec, tc]);
        if (!k.dong.length) return datLoi("Không có thửa nào nằm trong ranh. Kiểm tra lại hệ tọa độ, kinh tuyến trục của hai lớp.");
        datKq({ che: "thu-hoi", he, k });
      } else {
        const { he, ...k } = await goiNen("soRanh", [lc!, lr, lt ?? null, duAn.heLamViec, tc]);
        datKq({ che: "so-ranh", he, k });
      }
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang("");
    }
  };
  const tt = () => ({ duAn: duAn.ten, lopThua: lt?.ten ?? "", lopRanh: ranhDung(lr!).ten, he: kq!.he, boManh: boManh!, le: soLe, ngay: new Date().toLocaleDateString("vi-VN") });
  const luu = async (f: () => Promise<Uint8Array>, ten: string, moTa: string) => {
    datLoi("");
    datDang("Đang ghi Excel…");
    try {
      const noi = await taiXuong(await f(), `${ten}_${duAn.ten}`.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 100) + ".xlsx", XLSX);
      if (noi) bao("thong-tin", `${moTa}: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang("");
    }
  };
  const xuat = () => kq && luu(() => (kq.che === "thu-hoi" ? goiNen("thuHoiExcel", [kq.k, tt()]) : goiNen("soRanhExcel", [kq.k, { ...tt(), lopCu: lc!.ten }])), kq.che === "thu-hoi" ? "Thong-ke-thu-hoi" : "So-sanh-ranh", "Đã xuất Excel");
  const xuatGpmb = () => kq?.che === "thu-hoi" && luu(async () => {
    const r = await goiNen("nhapGpmb", [kq.k.dong]), t = r.thieu, thieu = [t.chu && `${t.chu} thửa chưa có chủ`, t.to && `${t.to} chưa có số tờ`, t.thua && `${t.thua} chưa có số thửa`, t.loai && `${t.loai} chưa có loại đất`].filter(Boolean).join(", ");
    if (thieu) bao("canh-bao", `Tệp nhập GPMB còn thiếu: ${thieu}. Điền các ô bắt buộc (*) rồi mới nhập vào phần mềm GPMB.`);
    return r.u8;
  }, "Nhap-GPMB", "Đã xuất tệp nhập hồ sơ cho phần mềm GPMB");
  const themLop = () => {
    if (!kq) return;
    const l = (ten: string, dt: DoiTuong[], mau: string): LopDuLieu[] => {
      if (!dt.length) return [];
      const x = taoLop(ten.slice(0, 120), "ket-qua", kq.he, dt, duAn.lop.length);
      return [{ ...x, kieu: { ...x.kieu, mau, doDucNen: 0.35 }, canhBao: [`${thu ? "Thống kê thu hồi" : "So ranh cũ, mới"}, tính trên ${tenHe(kq.he)}.`] }];
    };
    const ra = kq.che === "thu-hoi" ? [...l(`Phần còn lại · ${lt!.ten}`, kq.k.lopCon, "#1e88e5"), ...l(`Phần thu hồi · ${ranhDung(lr!).ten}`, kq.k.lopThu, "#e53935")]
      : [...l(`Giữ nguyên · ${lr!.ten}`, kq.k.lop.giu, "#757575"), ...l(`Đưa ra ngoài · ${lr!.ten}`, kq.k.lop.bot, "#1e88e5"), ...l(`Thêm vào · ${lr!.ten}`, kq.k.lop.them, "#e53935")];
    if (!ra.length) return datLoi("Không có phần nào để đưa lên bản đồ.");
    onThemLop(ra, `${thu ? "Thống kê thu hồi" : "So ranh cũ, mới"}: thêm ${ra.length} lớp kết quả`);
    datDaThem(true);
    bao("thong-tin", `Đã thêm ${ra.length} lớp: ${ra.map((x) => x.ten).join("; ")}.`);
  };
  const chonLop = (nhan: string, v: string, dat: (s: string) => void, ma: string, trong = false) => (
    <label>{nhan}<select value={v} onChange={(e) => (dat(e.target.value), xoaKq())} data-truong={ma}>{trong && <option value="">Không dùng</option>}{ds.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length.toLocaleString("vi-VN")}) — {tenHe(l.he)}</option>)}</select></label>
  );
  const td = thu ? "Thống kê thu hồi" : "So ranh cũ, mới";
  if (ds.length < 2) return <Hop tieuDe={td} rong={540} onDong={onDong} chan={<button onClick={onDong}>Đóng</button>}><p>{thu ? "Cần hai lớp vùng đã khai báo hệ tọa độ: lớp thửa đất và ranh dự án." : "Cần hai lớp vùng đã khai báo hệ tọa độ: ranh cũ và ranh mới."} Ranh là đường khép kín thì đổi bằng <b>Xử lý lớp</b> &gt; Đường khép kín thành vùng.</p></Hop>;
  const tieuDe = tenCacCot(cot);
  const tong = (f: (r: KetQuaThuHoi["dong"][number]) => number) => (kq?.che === "thu-hoi" ? kq.k.dong.reduce((s, r) => s + f(r), 0) : 0);
  return (
    <Hop tieuDe={td} rong={1040} onDong={() => (dang && huyViecNen(), onDong())}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={() => (dang ? huyViecNen() : onDong())}>{dang ? "Dừng" : "Đóng"}</button>
        {kq && <><button onClick={themLop} disabled={!!dang || daThem} data-nut="th-them-lop">{daThem ? "Đã đưa lên bản đồ" : "Đưa lên bản đồ"}</button>{thu && <button onClick={() => void xuatGpmb()} disabled={!!dang} title="Tệp Excel đúng mẫu nhập hồ sơ (trang Ho, Thua) của phần mềm GPMB Sơn La" data-nut="th-gpmb">Tệp cho phần mềm GPMB</button>}</>}
        <button className={kq ? "" : "chinh"} onClick={() => void chay()} disabled={!!dang} data-nut="th-tinh">{kq ? "Tính lại" : "Tính"}</button>
        {kq && <button className="chinh" onClick={() => void xuat()} disabled={!!dang} data-nut="th-excel">Xuất Excel</button>}</>}>
      <div className="luoi-2">
        <div className="cot">
          {thu ? chonLop("Lớp thửa đất", thua, (v) => (datThua(v), datVai(doan(cotCua(ds.find((l) => l.id === v))))), "th-thua") : chonLop("Ranh cũ", cu, datCu, "th-cu")}
          {chonLop(thu ? "Ranh dự án" : "Ranh mới", ranh, datRanh, "th-ranh")}
          {thu && coChon && <label className="chk"><input type="checkbox" checked={chiChon} onChange={(e) => (datChiChon(e.target.checked), xoaKq())} data-truong="th-chi-chon" /> Chỉ tính với vùng đang chọn trên bản đồ</label>}
          {!thu && chonLop("Lớp thửa đất (để biết thửa nào bị ảnh hưởng)", thua, (v) => (datThua(v), datVai(doan(cotCua(ds.find((l) => l.id === v))))), "th-thua", true)}
          <div className="luoi-2">
            <label>Bỏ qua mảnh không quá (m²)<input value={bo} onChange={(e) => (datBo(e.target.value), xoaKq())} inputMode="decimal" data-truong="th-bo" /></label>
            <label>Làm tròn diện tích<select value={le} onChange={(e) => (datLe(e.target.value), xoaKq())} data-truong="th-le"><option value="0">1 m²</option><option value="1">0,1 m²</option><option value="2">0,01 m²</option></select></label>
          </div>
        </div>
        {lt && (
          <fieldset>
            <legend>Cột của lớp thửa đất</legend>
            <div className="luoi-2 nho">{COT.filter(([k]) => thu || k !== "dtHoSo").map(([k, t]) => <label key={k}>{t}<select value={vai[k]} onChange={(e) => (datVai({ ...vai, [k]: e.target.value }), xoaKq())} data-truong={`th-cot-${k}`}><option value="">Không có</option>{k !== "dtHoSo" && <option value="@nhan">Nhãn trên bản đồ</option>}{cot.map((c, i) => <option key={c} value={c}>{tieuDe[i]}</option>)}</select></label>)}</div>
          </fieldset>
        )}
      </div>
      {!kq && <p className="tt">{thu ? "Phần mềm cắt từng thửa theo ranh dự án, tính diện tích thu hồi và còn lại, cộng theo chủ và loại đất." : "Phần mềm tìm phần đất thêm vào, đưa ra ngoài giữa hai ranh và các thửa có diện tích thay đổi."} Diện tích đo trên bản vẽ, không quy đổi theo hồ sơ. Ngưỡng bỏ qua mảnh nhỏ là giá trị khởi đầu, đổi theo độ chính xác của bản đồ.</p>}
      {kq?.che === "thu-hoi" && (
        <div data-kq-thu-hoi={kq.k.dong.length}>
          <p><b>{kq.k.dong.length} thửa</b> bị ảnh hưởng ({kq.k.dong.filter((r) => r.trang === "toan-bo").length} thu hồi toàn bộ). Thu hồi <b>{chuDienTich(tong((r) => r.thu))}</b>, còn lại {chuDienTich(tong((r) => r.con))}. Ranh dự án {chuDienTich(kq.k.dtRanh)}{kq.k.ngoaiThua > (boManh ?? 0) && <>, trong đó <b>{chuDienTich(kq.k.ngoaiThua)}</b> chưa có thửa nào trên bản vẽ</>}.</p>
          {kq.k.chongThua > (boManh ?? 0) && <p className="canh-bao">Các thửa chồng lên nhau {chuDienTich(kq.k.chongThua)} trong ranh: phần này đang bị tính hai lần. Chạy Kiểm tra lỗi cho lớp thửa trước khi dùng số liệu.</p>}
          {kq.k.ghiChu.map((s) => <p key={s} className="canh-bao">{s}</p>)}
          <div className="tab-nho" role="tablist">{([["thua", "Theo thửa"], ["chu", "Theo chủ sử dụng"], ["loai", "Theo loại đất"]] as const).map(([k, t]) => <button key={k} role="tab" aria-selected={the === k} className={the === k ? "chon" : ""} onClick={() => datThe(k)} data-the-th={k}>{t}</button>)}</div>
          <div className="xem-truoc" style={{ maxHeight: "34vh" }}>
            {the === "thua" ? (
              <table><thead><tr><th>Tờ</th><th>Thửa</th><th>Chủ sử dụng</th><th>Loại đất</th><th>Diện tích đo (m²)</th><th>Thu hồi (m²)</th><th>Còn lại (m²)</th><th>Ghi chú</th></tr></thead>
                <tbody>{kq.k.dong.slice(0, TOI_DA_DONG).map((r) => <tr key={r.id}><td>{r.to}</td><td>{r.thua || r.nhan}</td><td>{r.chu}</td><td>{r.loai}</td><td className="so">{so(r.dtDo)}</td><td className="so">{so(r.thu)}</td><td className="so">{so(r.con)}</td><td>{r.trang === "toan-bo" ? "Thu hồi toàn bộ" : r.manhCon > 1 ? `Còn ${r.manhCon} mảnh` : ""}</td></tr>)}</tbody></table>
            ) : (
              <table><thead><tr><th>{the === "chu" ? "Chủ sử dụng" : "Loại đất"}</th><th>Số thửa</th><th>Thu hồi (m²)</th><th>Còn lại (m²)</th></tr></thead>
                <tbody>{gomThuHoi(kq.k.dong, the, soLe).map((n) => <tr key={n.ten}><td>{n.ten || "(chưa ghi)"}</td><td className="so">{n.soThua}</td><td className="so">{so(n.thu)}</td><td className="so">{so(n.con)}</td></tr>)}</tbody></table>
            )}
          </div>
          {the === "thua" && kq.k.dong.length > TOI_DA_DONG && <small>Hiện {TOI_DA_DONG} thửa đầu; tệp Excel có đủ.</small>}
        </div>
      )}
      {kq?.che === "so-ranh" && (
        <div data-kq-so-ranh={kq.k.thua?.length ?? ""}>
          <p>Ranh cũ {chuDienTich(kq.k.dtCu)}, ranh mới {chuDienTich(kq.k.dtMoi)}. Thêm vào <b>{chuDienTich(kq.k.them)}</b>, đưa ra ngoài <b>{chuDienTich(kq.k.bot)}</b>, giữ nguyên {chuDienTich(kq.k.giu)}.</p>
          {kq.k.ghiChu.map((s) => <p key={s} className="canh-bao">{s}</p>)}
          {kq.k.thua && <p>{kq.k.thua.length ? `${kq.k.thua.length} thửa có diện tích trong ranh thay đổi:` : "Không thửa nào thay đổi diện tích trong ranh."}</p>}
          {!!kq.k.thua?.length && (
            <div className="xem-truoc" style={{ maxHeight: "34vh" }}><table><thead><tr><th>Tờ</th><th>Thửa</th><th>Chủ sử dụng</th><th>Loại đất</th><th>Trong ranh cũ (m²)</th><th>Trong ranh mới (m²)</th><th>Tăng, giảm (m²)</th></tr></thead>
              <tbody>{kq.k.thua.slice(0, TOI_DA_DONG).map((r) => <tr key={r.id}><td>{r.to}</td><td>{r.thua || r.nhan}</td><td>{r.chu}</td><td>{r.loai}</td><td className="so">{so(r.cu)}</td><td className="so">{so(r.moi)}</td><td className="so">{r.lech > 0 ? "+" : ""}{so(r.lech)}</td></tr>)}</tbody></table></div>
          )}
        </div>
      )}
    </Hop>
  );
}
