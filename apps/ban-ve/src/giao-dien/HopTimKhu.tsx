/** Tìm khu đất trong một xã theo tiêu chí người dùng đặt: diện tích, bề rộng, độ dốc, nằm trong / tránh / gần các bản đồ. */
import { useEffect, useMemo, useRef, useState } from "react";
import { goiNen, huyViecNen } from "../nen/may-nen";
import type { DieuKienKhu, KetQuaTimKhu, LoaiCo, NguonKhu, TieuChiKhu } from "../nen/tim-khu-nen";
import type { DoCaoLuoi } from "../loi/phan-tich/tim-khu";
import { soVn as so } from "../loi/phan-tich/chi-tieu";
import { hamDoi, laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { khungBao, taoLop, type DuAn, type LopDuLieu } from "../loi/kieu";
import { chuDeCua, lopCuaGoi, type ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { xuatDanhSach } from "../loi/xuat/bao-cao";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { taiXuong } from "../tai-xuong";
import { ChonHe } from "./ChonHe";
import { ChonMau } from "./ChonMau";
import { doCaoTai, NGUON_DO_CAO } from "./do-cao";
import { docCacGoiRung } from "./kho-rung";
import { taiRanh, type Ranh } from "./ranh-xa";
import { Hop } from "./Hop";

const f = (v: number, n = 0) => v.toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n });
const TOI_DA_KHU = 200;
interface Hang { id: number; nguon: string; kieu: DieuKienKhu["kieu"]; truong: string; cach: string; khoa: Set<string>; co: LoaiCo[] | null; loi?: string; /** loại ghi trong mẫu đã lưu; xã đang chọn có thể thiếu vài loại */ muon?: string[] }
/** Bộ tiêu chí lưu lại dùng lần sau: không gồm xã và hệ tọa độ. */
interface MauTimKhu { dt: string; rong: string; doc: string; hang: { nguon: string; tenNguon: string; kieu: Hang["kieu"]; truong: string; cach: string; khoa: string[] }[] }
const boKhoa = (h: Hang): string[] => [...h.khoa, ...(h.muon ?? []).filter((k) => !h.khoa.has(k) && !h.co?.some((c) => c.khoa === k))];

export function HopTimKhu({ duAn, bao, onThemLop, onHienTrang, onDong }: { duAn: DuAn; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string, idPhong?: string): void; /** đưa khu lên bản vẽ rồi mở Hiện trạng dự án với ranh đó */ onHienTrang(l: LopDuLieu, dtId: string | null, moTa: string): void; onDong(): void }) {
  const [he, datHe] = useState<HeToaDo | null>(duAn.heLamViec && !laHeDiaLy(duAn.heLamViec) ? duAn.heLamViec : null);
  const [ranh, datRanh] = useState<Ranh[]>([]);
  const [goi, datGoi] = useState<ChiMucGoiRung[] | null>(null);
  const [xa, datXa] = useState("");
  const [dt, datDt] = useState("");
  const [rong, datRong] = useState("");
  const [doc, datDoc] = useState("");
  const [hang, datHang] = useState<Hang[]>([]);
  const [kq, datKq] = useState<{ r: KetQuaTimKhu; he: HeToaDo; xa: string; tc: TieuChiKhu } | null>(null);
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  useEffect(() => { void docCacGoiRung().then(datGoi).catch(() => datGoi([])); void taiRanh().then((r) => datRanh([...r].sort((a, b) => a.ten.localeCompare(b.ten, "vi")))).catch((e) => datLoi(thongDiepLoi(e))); }, []);

  useEffect(() => datLoi(null), [xa, dt, rong, doc, he, hang]);

  const nguon = useMemo(() => {
    const m = new Map<string, { ten: string; nhom: string; n: (truong: string) => NguonKhu; hinh?: string; cot?: string[]; truongMau?: string }>();
    for (const g of goi ?? []) for (const l of lopCuaGoi(g)) if (l.hinh !== "diem") m.set(`${chuDeCua(g)}:${l.ma}`, { ten: l.ten, nhom: g.tenChuDe ?? "Gói bản đồ", hinh: l.hinh, n: () => ({ loai: "goi", chuDe: chuDeCua(g), ma: l.ma }) });
    for (const lop of duAn.lop) if (lop.he && !lop.anh && !lop.tenTep?.startsWith("rung-xa:") && lop.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong"))
      m.set(`lop:${lop.id}`, { ten: lop.ten, nhom: "Lớp đang mở", n: (truong) => ({ loai: "lop", lop, truong }), hinh: lop.doiTuong.some((d) => d.loai === "vung") ? undefined : "duong", cot: [...new Set(lop.doiTuong.slice(0, 500).flatMap((d) => Object.keys(d.thuocTinh)))], truongMau: lop.kieu.mauTheo?.truong });
    return m;
  }, [goi, duAn.lop]);
  const vungXa = ranh.find((x) => x.ten === xa);

  const sua = (id: number, x: Partial<Hang>) => datHang((h) => h.map((k) => (k.id === id ? { ...k, ...x } : k)));
  // đổi xã, hệ, bản đồ hay cột phân loại của dòng nào thì chỉ đọc lại các loại của dòng đó
  const khoaHang = (h: Hang) => [h.nguon, h.truong, xa, JSON.stringify(he)].join("|"), daDoc = useRef(new Map<number, string>());
  const khoaDoc = hang.map((h) => `${h.id}|${khoaHang(h)}`).join("\n") + (vungXa ? "+" : "");
  useEffect(() => {
    for (const h of hang) {
      const n = nguon.get(h.nguon), k = khoaHang(h);
      if (!n || !vungXa || !he || daDoc.current.get(h.id) === k) continue;
      daDoc.current.set(h.id, k);
      sua(h.id, { co: null, loi: undefined });
      const conDung = () => daDoc.current.get(h.id) === k;
      void goiNen("loaiQuanhXa", [n.n(h.truong), { ten: vungXa.ten, vung: vungXa.vung }, he]).then(
        (co) => conDung() && datHang((ds) => ds.map((q) => (q.id === h.id ? { ...q, co, khoa: co.length === 1 && !q.muon ? new Set([co[0]!.khoa]) : new Set(boKhoa(q).filter((x) => co.some((c) => c.khoa === x))) } : q))),
        (e) => conDung() && sua(h.id, { co: [], loi: thongDiepLoi(e) }),
      );
    }
  }, [khoaDoc]);

  const tim = async () => {
    datLoi(null);
    const a = so(dt), r = so(rong), d = so(doc);
    if (!he) return datLoi("Chọn hệ tọa độ để tính diện tích.");
    if (!vungXa) return datLoi("Chọn xã, phường cần tìm.");
    if (!(a! > 0)) return datLoi("Nhập diện tích tối thiểu, là số dương tính bằng m².");
    if (rong.trim() && !(r! > 0)) return datLoi("Bề rộng tối thiểu phải là số dương, tính bằng mét.");
    if (doc.trim() && !(d! > 0 && d! < 90)) return datLoi("Độ dốc tối đa phải từ trên 0 đến dưới 90 độ.");
    const dieuKien: DieuKienKhu[] = [];
    for (const [i, h] of hang.entries()) {
      const n = nguon.get(h.nguon), c = so(h.cach);
      if (!n) return datLoi(`Điều kiện ${i + 1}: chọn bản đồ, hoặc xóa dòng này.`);
      if (h.co === null) return datLoi(`Điều kiện ${i + 1}: đang đọc bản đồ, đợi một chút rồi bấm lại.`);
      if (h.kieu === "gan" && !(c! > 0 && c! <= 5000)) return datLoi(`Điều kiện ${i + 1}: nhập khoảng cách từ trên 0 đến 5.000 m.`);
      // mẫu đã lưu: loại cần tránh không có ở xã này thì không có gì phải tránh
      if (!h.khoa.size && h.co.length && !(h.kieu === "tranh" && h.muon?.length)) return datLoi(h.muon?.length ? `Điều kiện ${i + 1}: ${xa} không có loại đã ghi trong mẫu, tích loại khác hoặc xóa dòng này.` : `Điều kiện ${i + 1}: tích ít nhất một loại.`);
      dieuKien.push({ nguon: n.n(h.truong), kieu: h.kieu, khoa: [...h.khoa], ...(h.kieu === "gan" ? { cach: c! } : {}) });
    }
    const tc: TieuChiKhu = { dtToiThieu: a!, rongToiThieu: r ?? 0, docToiDa: d, dieuKien, toiDa: TOI_DA_KHU };
    try {
      let cao: DoCaoLuoi | null = null;
      if (d !== null) {
        datDang("Đang đọc độ cao của xã…");
        const vao = hamDoi(WGS84, he), ra = hamDoi(he, WGS84), k = khungBao(vungXa.vung.flatMap((v) => v[0]!.map(vao)))!, o = 30, x0 = k[0] - 60, y0 = k[1] - 60, nx = Math.ceil((k[2] - k[0] + 120) / o) + 1, ny = Math.ceil((k[3] - k[1] + 120) / o) + 1, diem: [number, number][] = [];
        for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const q = ra([x0 + x * o, y0 + y * o]); diem.push([q[0], q[1]]); }
        cao = { x0, y0, o, nx, ny, z: await doCaoTai(diem) };
      }
      datDang("Đang tìm trong xã…");
      datKq({ r: await goiNen("timKhu", [{ ten: vungXa.ten, vung: vungXa.vung }, he, tc, cao]), he, xa, tc });
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const layMau = (): MauTimKhu => ({ dt, rong, doc, hang: hang.filter((h) => h.nguon).map((h) => ({ nguon: h.nguon, tenNguon: nguon.get(h.nguon)?.ten ?? "", kieu: h.kieu, truong: h.truong, cach: h.cach, khoa: boKhoa(h) })) });
  const apMau = (m: MauTimKhu) => {
    const thieu: string[] = [], dau = Math.max(0, ...hang.map((h) => h.id)) + 1;
    datDt(m.dt), datRong(m.rong), datDoc(m.doc);
    datHang(m.hang.map((h, i) => {
      // lớp mở từ tệp có mã khác ở mỗi lần mở: tìm lại theo tên
      const k = nguon.has(h.nguon) ? h.nguon : h.nguon.startsWith("lop:") ? [...nguon].find(([x, n]) => x.startsWith("lop:") && n.ten === h.tenNguon)?.[0] : undefined;
      if (!k) thieu.push(h.tenNguon);
      return { id: dau + i, nguon: k ?? "", kieu: h.kieu, truong: h.truong, cach: h.cach, khoa: new Set<string>(), co: null, muon: h.khoa };
    }));
    if (thieu.length) setTimeout(() => datLoi(`Máy chưa có bản đồ ghi trong mẫu: ${thieu.join("; ")}. Nạp gói hoặc mở lớp đó, hay chọn bản đồ khác.`));
  };
  const dangDoc = !!vungXa && !!he && hang.some((h) => h.nguon && h.co === null);
  const dong = () => (dang && huyViecNen(), onDong());
  const chung = <>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}</>;

  if (kq) {
    const { r } = kq, coDoc = kq.tc.docToiDa !== null, luuY = `Khu gợi ý tính trên lưới ô ${f(r.oLuoi, 1)} m nên ranh và diện tích là gần đúng, chỉ để chọn vị trí. ${coDoc ? `${NGUON_DO_CAO}, chỉ để tham khảo. ` : ""}Trước khi dùng, đối chiếu lại bằng Hiện trạng dự án và khảo sát thực địa.`;
    const sangHt = (i: number | null) => {
      const ds = r.khu.map((k, n) => ({ ...k.dt, nhan: `Khu ${n + 1}`, thuocTinh: { "Tên khu": `Khu ${n + 1}`, "Diện tích gần đúng (m²)": Math.round(k.dienTich) } })).filter((_, n) => i === null || n === i);
      const l = taoLop(`${i === null ? "Khu gợi ý" : `Khu gợi ý ${i + 1}`} ${kq.xa} (ranh gần đúng)`, "ve", kq.he, ds, duAn.lop.length);
      l.canhBao = [luuY];
      onHienTrang(l, ds.length === 1 ? ds[0]!.id : null, `Đưa ${ds.length} khu gợi ý ở ${kq.xa} lên bản đồ để lập hiện trạng`);
    };
    const len = () => {
      const l = taoLop(`Khu gợi ý ${kq.xa}`, "ve", kq.he, r.khu.map((k, i) => ({ ...k.dt, thuocTinh: { "Tên khu": `Khu ${i + 1}`, "Diện tích gần đúng (m²)": Math.round(k.dienTich), "Chỗ rộng nhất (m)": Math.round(k.banKinh * 2), ...(k.docTb !== null ? { "Độ dốc trung bình (độ)": +k.docTb.toFixed(1) } : {}) } })), duAn.lop.length);
      l.canhBao = [luuY];
      onThemLop([l], `Đưa ${r.khu.length} khu gợi ý ở ${kq.xa} lên bản đồ`, l.id), onDong();
    };
    const excel = async () => {
      try {
        const g = hamDoi(kq.he, WGS84), u8 = await xuatDanhSach({
          tieuDe: `KHU ĐẤT GỢI Ý TẠI ${kq.xa.toLocaleUpperCase("vi")}`, trang: "Khu gợi ý",
          moTa: [`Hệ tọa độ: ${tenHe(kq.he)}.`, ...r.conLai.map((c, i) => `${i ? "Còn lại sau điều kiện " : ""}${c.ten}: ${f(c.dt / 1e4, 2)} ha.`), ...r.ghiChu, luuY],
          cot: [{ ten: "Khu", rong: 10 }, { ten: "Diện tích gần đúng (m²)", rong: 20 }, { ten: "Đường kính chỗ rộng nhất (m)", rong: 22 }, ...(coDoc ? [{ ten: "Độ dốc trung bình (độ)", rong: 18 }, { ten: "Độ dốc lớn nhất (độ)", rong: 18 }] : []), { ten: "X (Bắc) tâm chỗ rộng nhất", rong: 22 }, { ten: "Y (Đông)", rong: 18 }, { ten: "Vĩ độ", rong: 14 }, { ten: "Kinh độ", rong: 14 }],
          dong: r.khu.map((k, i) => { const w = g(k.tam); return [`Khu ${i + 1}`, Math.round(k.dienTich), Math.round(k.banKinh * 2), ...(coDoc ? [+k.docTb!.toFixed(1), +k.docMax!.toFixed(1)] : []), +k.tam[1].toFixed(1), +k.tam[0].toFixed(1), +w[1].toFixed(6), +w[0].toFixed(6)]; }),
        });
        const noi = await taiXuong(u8, `Khu-goi-y_${kq.xa.replace(/[\\/:*?"<>|\s]+/g, "-")}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        if (noi) bao("thong-tin", `Đã xuất danh sách khu gợi ý: ${noi}`);
      } catch (e) {
        datLoi(thongDiepLoi(e));
      }
    };
    return (
      <Hop tieuDe={`Khu đất gợi ý tại ${kq.xa}`} rong={860} onDong={dong} chan={<>{chung}<button onClick={() => datKq(null)}>Đổi tiêu chí</button><button onClick={() => void excel()} disabled={!r.khu.length} data-nut="tk-excel">Xuất Excel</button><button className="chinh" onClick={len} disabled={!r.khu.length} data-nut="tk-len">Đưa lên bản đồ</button></>}>
        <div data-kq-khu={r.tongSo}>
          <p>{r.tongSo ? <><b>{f(r.tongSo)} khu</b> đáp ứng tiêu chí, tổng khoảng {f(r.tongDt / 1e4, 2)} ha{r.tongSo > r.khu.length ? `; hiện ${r.khu.length} khu lớn nhất` : ""}.</> : <b>Không có khu nào đáp ứng đủ các tiêu chí. Bảng dưới cho biết điều kiện nào loại nhiều nhất.</b>}</p>
          <table className="bang"><thead><tr><th>Lần lượt xét</th><th className="phai">Còn lại (ha)</th></tr></thead><tbody>{r.conLai.map((c, i) => <tr key={i}><td>{c.ten}</td><td className="phai">{f(c.dt / 1e4, 2)}</td></tr>)}</tbody></table>
          {r.khu.length > 0 && <table className="bang"><thead><tr><th>Khu</th><th className="phai">Diện tích gần đúng (m²)</th><th className="phai">Đường kính chỗ rộng nhất (m)</th>{coDoc && <><th className="phai">Dốc trung bình</th><th className="phai">Dốc lớn nhất</th></>}<th /></tr></thead>
            <tbody>{r.khu.map((k, i) => <tr key={i}><td>Khu {i + 1}</td><td className="phai">{f(k.dienTich)}</td><td className="phai">{f(k.banKinh * 2)}</td>{coDoc && <><td className="phai">{f(k.docTb!, 1)}°</td><td className="phai">{f(k.docMax!, 1)}°</td></>}<td className="phai"><button className="nho" onClick={() => sangHt(i)} title="Đưa khu này lên bản đồ và mở Hiện trạng dự án" data-nut="tk-hien-trang">Lập hiện trạng…</button></td></tr>)}</tbody></table>}
          {r.ghiChu.map((g, i) => <p key={i} className="tt">{g}</p>)}
          <p className="tt">{luuY}</p>
        </div>
      </Hop>
    );
  }
  return (
    <Hop tieuDe="Tìm khu đất" rong={860} onDong={dong} chan={<>{chung}<button onClick={dong}>Đóng</button><button className="chinh" onClick={() => void tim()} disabled={!!dang || dangDoc} data-nut="tk-tim">Tìm khu đất</button></>}>
      <p className="tt">Phần mềm tìm những chỗ trong xã thỏa mọi tiêu chí anh/chị đặt. Không có tiêu chí nào được đặt sẵn.</p>
      {goi && <ChonMau<MauTimKhu> loai="timKhu" nhan="Bộ tiêu chí đã lưu" giaTri={layMau} onAp={apMau} />}
      <div className="luoi-2">
        <fieldset><legend>Nơi tìm và kích thước</legend>
          <label>Xã, phường<select value={xa} onChange={(e) => datXa(e.target.value)} data-truong="tk-xa"><option value="">Chọn xã, phường</option>{ranh.map((x) => <option key={x.stt} value={x.ten}>{x.ten}</option>)}</select></label>
          <label>Diện tích tối thiểu (m²)<input inputMode="decimal" value={dt} onChange={(e) => datDt(e.target.value)} data-truong="tk-dt" />{so(dt)! > 0 && <small className="tt">= {so(dt)!.toLocaleString("vi-VN")} m² ({f(so(dt)! / 1e4, 2)} ha)</small>}</label>
          <label>Bề rộng tối thiểu (m)<input inputMode="decimal" value={rong} onChange={(e) => datRong(e.target.value)} placeholder="Để trống: không xét" data-truong="tk-rong" /></label>
          <label>Độ dốc tối đa (độ)<input inputMode="decimal" value={doc} onChange={(e) => datDoc(e.target.value)} placeholder="Để trống: không xét" data-truong="tk-doc" /></label>
        </fieldset>
        <fieldset><legend>Hệ tọa độ để tính</legend><ChonHe giaTri={he} onDoi={(h) => datHe(h && !laHeDiaLy(h) ? h : null)} nhan="Hệ tọa độ" /><small className="tt">Cần hệ tính bằng mét (VN-2000, UTM).</small></fieldset>
      </div>
      <fieldset><legend>Điều kiện theo bản đồ</legend>
        {goi && !nguon.size && <p className="tt">Chưa có gói bản đồ hay lớp nào để đặt điều kiện. Nạp gói ở nhóm Bản đồ theo xã, hoặc mở bản đồ trước.</p>}
        {hang.map((h, i) => {
          const n = nguon.get(h.nguon);
          return (
            <div key={h.id} className="dk-khu" data-dk={i + 1}>
              <div className="hang-nut">
                <select value={h.kieu} aria-label={`Điều kiện ${i + 1}: cách xét`} onChange={(e) => sua(h.id, { kieu: e.target.value as Hang["kieu"] })}><option value="trong" disabled={n?.hinh === "duong"}>Phải nằm trong</option><option value="tranh">Phải tránh</option><option value="gan">Phải ở gần</option></select>
                <select value={h.nguon} aria-label={`Điều kiện ${i + 1}: bản đồ`} onChange={(e) => { const m = nguon.get(e.target.value); sua(h.id, { nguon: e.target.value, truong: m?.truongMau ?? "", khoa: new Set(), muon: undefined, co: null, ...(m?.hinh === "duong" && h.kieu === "trong" ? { kieu: "gan" as const } : {}) }); }}>
                  <option value="">Chọn bản đồ</option>{[...new Set([...nguon.values()].map((x) => x.nhom))].map((g) => <optgroup key={g} label={g}>{[...nguon].filter(([, x]) => x.nhom === g).map(([k, x]) => <option key={k} value={k}>{x.ten}</option>)}</optgroup>)}
                </select>
                {n?.cot && <select value={h.truong} aria-label={`Điều kiện ${i + 1}: cột phân loại`} onChange={(e) => sua(h.id, { truong: e.target.value, khoa: new Set(), muon: undefined })}><option value="">Cả lớp, không chia loại</option>{n.cot.map((c) => <option key={c} value={c}>Theo cột {c}</option>)}</select>}
                {h.kieu === "gan" && <label className="chk">cách tối đa <input inputMode="decimal" value={h.cach} onChange={(e) => sua(h.id, { cach: e.target.value })} aria-label={`Điều kiện ${i + 1}: khoảng cách (m)`} style={{ width: 80 }} /> m</label>}
                <button onClick={() => datHang(hang.filter((k) => k.id !== h.id))} aria-label={`Xóa điều kiện ${i + 1}`}>Xóa</button>
              </div>
              {n && (!vungXa || !he ? <p className="tt">Chọn xã và hệ tọa độ để xem bản đồ này có những loại nào.</p> : h.loi ? <p className="loi">{h.loi}</p> : !h.co ? <p className="tt">Đang đọc…</p> : !h.co.length ? <p className="tt">Bản đồ này không có dữ liệu trong {xa}.</p>
                : <div className="ds-chon ngan">{h.co.map((c) => <label key={c.khoa} className="chk"><input type="checkbox" checked={h.khoa.has(c.khoa)} onChange={(e) => { const k = new Set(h.khoa); if (e.target.checked) k.add(c.khoa); else k.delete(c.khoa); sua(h.id, { khoa: k, muon: h.muon?.filter((x) => x !== c.khoa) }); }} /> <i className="o-mau" style={{ background: c.mau }} /> {c.nhan} <small className="tt">({f(c.so)})</small></label>)}</div>)}
            </div>
          );
        })}
        <button onClick={() => datHang([...hang, { id: Math.max(0, ...hang.map((h) => h.id)) + 1, nguon: "", kieu: "trong", truong: "", cach: "", khoa: new Set(), co: null }])} data-nut="tk-them">Thêm điều kiện</button>
      </fieldset>
    </Hop>
  );
}
