/** Diện tích theo loại × xã của các lớp đang tích ở "Bản đồ theo xã", không cần bật từng xã lên bản đồ. */
import { useEffect, useMemo, useRef, useState } from "react";
import { hamDoi, tenHe, WGS84 } from "../loi/he-toa-do";
import { dienTichVanh, type ToaDo } from "../loi/kieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { xuatThongKeXa, type BangThongKe } from "../loi/xuat/thong-ke-xa";
import { canCatRanh, type ThongKeXa } from "../nen/thong-ke-xa";
import { taiXuong } from "../tai-xuong";
import { Hop } from "./Hop";
import { taiRanh } from "./ranh-xa";
import { thongKeToanTinh, type LopToanTinh } from "./toan-tinh-ban-do";

const ha = (v: number) => (v ? (v / 1e4).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
export function lapBang({ g, l }: LopToanTinh, kq: ThongKeXa[], xa: Map<string, { ten: string; vung: ToaDo[][][] }>, phamVi: string[] = [...xa.keys()]): BangThongKe {
  const cat = canCatRanh(g.quyTacGan), f = hamDoi(WGS84, g.he), tong = new Map<string, number>();
  const dtXa = (v: ToaDo[][][]) => v.reduce((s, p) => s + dienTichVanh(p[0]!.map(f)) - p.slice(1).reduce((a, r) => a + dienTichVanh(r.map(f)), 0), 0);
  const dong = kq.map((k) => {
    const theo = Object.fromEntries(Object.entries(k.loai).map(([a, v]) => [a, v[1]]));
    for (const [a, v] of Object.entries(theo)) tong.set(a, (tong.get(a) ?? 0) + v);
    return { ma: k.ma, ten: xa.get(k.ma)!.ten, theo, so: Object.values(k.loai).reduce((s, v) => s + v[0], 0), xa: dtXa(xa.get(k.ma)!.vung), doi: (cat ? k.hop : k.trong) ?? 0 };
  }).filter((d) => d.so).sort((a, b) => a.ten.localeCompare(b.ten, "vi"));
  const loai = [...tong].map(([khoa, t]) => ({ khoa, nhan: l.bang[khoa]?.nhan ?? "Khác", mau: l.bang[khoa]?.mau ?? l.mauKhac ?? "#9e9e9e", tong: t })).sort((a, b) => b.tong - a.tong);
  // xã không có dòng nào trong bảng: nói rõ vì sao, để không hiểu nhầm là sót
  const coDong = new Set(dong.map((d) => d.ma)), theoMa = new Map(kq.map((k) => [k.ma, k])), vang = phamVi.filter((m) => !coDong.has(m));
  const ke = (ds: string[], vi: string) => {
    const t = ds.map((m) => xa.get(m)!.ten).sort((a, b) => a.localeCompare(b, "vi"));
    return t.length ? [`${t.length} xã, phường ${vi}: ${t.slice(0, 20).join(", ")}${t.length > 20 ? ` và ${t.length - 20} xã, phường khác` : ""}.`] : [];
  };
  const loi = kq.reduce((s, k) => s + k.soLoi, 0);
  return {
    ten: l.ten, loai, dong, cotDoi: cat ? "Đã trừ phần chồng" : "Nằm trong ranh xã", nguon: `${g.tenChuDe ?? "Dữ liệu rừng"}, tệp ${g.nguon.tep}, gói lập ngày ${g.ngayTao.slice(0, 10).split("-").reverse().join("/")}`,
    cachTinh: `Diện tích trên mặt phẳng chiếu của hệ ${tenHe(g.he)}, ${cat ? "chỉ tính phần nằm trong ranh từng xã" : "cộng nguyên diện tích từng lô theo tên xã ghi trong dữ liệu"}.`,
    ghiChu: [
      "Số đo trên bản đồ, không phải số liệu kiểm kê hay thống kê được công bố. Các lô vẽ chồng lên nhau thì phần chồng bị cộng nhiều lần ở cột Cộng.",
      cat ? "Cột Đã trừ phần chồng: phần nhiều lô vẽ đè lên nhau chỉ tính một lần, trong ranh xã." : "Cột Nằm trong ranh xã: phần các lô nằm trong ranh xã, phường. Cột Cộng gồm cả phần lô vẽ ra ngoài ranh xã ghi trong dữ liệu.",
      ...ke(vang.filter((m) => !theoMa.has(m)), "không có đối tượng nào trong gói dữ liệu này"),
      ...ke(vang.filter((m) => theoMa.get(m)?.khongVung), "chỉ có điểm hoặc đường trong gói, không có vùng để tính diện tích"),
      ...ke(vang.filter((m) => theoMa.get(m)?.khongVung === false), "không có vùng nào thuộc lớp này"),
      "Diện tích xã tính từ lớp ranh 75 xã, phường đóng sẵn trong phần mềm, cùng hệ tọa độ.",
      ...(loi ? [`${loi} phần của các lô vẽ sai hình (tự cắt) không cắt được theo ranh xã, đã tính nguyên diện tích.`] : []),
    ],
  };
}
export function HopThongKeXa({ lop, bao, onDong }: { lop: LopToanTinh[]; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void }) {
  // chỉ lớp có diện tích
  const coDt = useMemo(() => lop.filter((x) => !x.l.hinh), [lop]);
  const [xa, datXa] = useState<Map<string, { ten: string; vung: ToaDo[][][] }>>(new Map());
  const [maXa, datMaXa] = useState("");
  const [kq, datKq] = useState<BangThongKe[] | null>(null);
  const [xem, datXem] = useState(0);
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const huy = useRef<AbortController | null>(null);
  useEffect(() => {
    void taiRanh().then((ds) => datXa(new Map(ds.map((r) => [String(r.stt), { ten: r.ten, vung: r.vung }])))).catch((e) => datLoi(thongDiepLoi(e)));
    return () => huy.current?.abort();
  }, []);
  const chay = async () => {
    const h = (huy.current = new AbortController());
    datLoi(null);
    datDang("Đang tính…");
    try {
      const r = await thongKeToanTinh(coDt, maXa ? new Set([maXa]) : null, new Map([...xa].map(([k, v]) => [k, v.vung])), (a, b) => datDang(`Đang tính ${a}/${b} phần…`), h.signal);
      if (!h.signal.aborted) datKq(coDt.map((x) => lapBang(x, r.get(x)!, xa, maXa ? [maXa] : undefined))), datXem(0);
    } catch (e) {
      if (!h.signal.aborted) datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const xuat = async () => {
    if (!kq) return;
    try {
      const noi = await taiXuong(await xuatThongKeXa(kq, new Date()), `Dien-tich-theo-xa${maXa ? `_${xa.get(maXa)!.ten}` : ""}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (noi) bao("thong-tin", `Đã xuất bảng diện tích theo xã: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    }
  };
  const b = kq?.[xem];
  return (
    <Hop tieuDe="Diện tích theo xã, phường" rong={1100} onDong={onDong}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}
        <button onClick={() => (dang ? huy.current?.abort() : onDong())}>{dang ? "Dừng" : "Đóng"}</button>
        {kq && <button onClick={() => void xuat()} disabled={!!dang} data-nut="tk-excel">Xuất Excel</button>}
        <button className="chinh" onClick={() => void chay()} disabled={!!dang || !coDt.length || !xa.size} data-nut="tk-tinh">Tính diện tích</button></>}>
      {!coDt.length ? <p className="canh-bao">Các lớp đang tích chỉ có đường hoặc ký hiệu điểm, không có diện tích. Tích thêm lớp rừng, quy hoạch hoặc mỏ rồi mở lại.</p>
        : <p>Tính cho {coDt.length} lớp đang tích: {coDt.map((x) => x.l.tenNgan ?? x.l.ten).join("; ")}.</p>}
      <label>Phạm vi<select value={maXa} onChange={(e) => (datMaXa(e.target.value), datKq(null))} disabled={!!dang} data-truong="tk-xa"><option value="">Cả tỉnh, từng xã một dòng</option>{[...xa].sort((a, c) => a[1].ten.localeCompare(c[1].ten, "vi")).map(([m, v]) => <option key={m} value={m}>{v.ten}</option>)}</select></label>
      {kq && kq.length > 1 && <label>Xem lớp<select value={xem} onChange={(e) => datXem(Number(e.target.value))} data-truong="tk-lop">{kq.map((x, i) => <option key={x.ten} value={i}>{x.ten}</option>)}</select></label>}
      {b && (b.dong.length ? <>
        <div className="cuon-ngang cao-vua">
          <table className="bang" data-thong-ke={b.dong.length}>
            <thead><tr><th>Xã, phường (ha)</th><th>Cộng</th><th>{b.cotDoi}</th><th>Diện tích xã</th>{b.loai.map((l) => <th key={l.khoa}><span className="o-mau" style={l.mau === "none" ? { background: "transparent", border: "1px solid #999" } : { background: l.mau }} /> {l.nhan}</th>)}</tr></thead>
            <tbody>
              {b.dong.map((d) => <tr key={d.ma}><td>{d.ten}</td><td className="so"><b>{ha(Object.values(d.theo).reduce((s, v) => s + v, 0))}</b></td><td className="so" data-doi>{ha(d.doi)}</td><td className="so">{ha(d.xa)}</td>{b.loai.map((l) => <td key={l.khoa} className="so">{ha(d.theo[l.khoa] ?? 0)}</td>)}</tr>)}
              {b.dong.length > 1 && <tr data-cong><td><b>Cộng</b></td><td className="so"><b>{ha(b.loai.reduce((s, l) => s + l.tong, 0))}</b></td><td className="so"><b>{ha(b.dong.reduce((s, d) => s + d.doi, 0))}</b></td><td className="so"><b>{ha(b.dong.reduce((s, d) => s + d.xa, 0))}</b></td>{b.loai.map((l) => <td key={l.khoa} className="so"><b>{ha(l.tong)}</b></td>)}</tr>}
            </tbody>
          </table>
        </div>
        <p className="tt">{b.cachTinh} Nguồn: {b.nguon}.</p>
        {b.ghiChu.map((s) => <p key={s} className="tt">{s}</p>)}
      </> : <p>Lớp này không có vùng nào ở phạm vi đã chọn.</p>)}
    </Hop>
  );
}
