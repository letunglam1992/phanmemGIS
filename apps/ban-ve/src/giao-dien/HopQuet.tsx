/** Quét một ranh với mọi gói bản đồ đã nạp, không cần bật bản đồ nào: chạm bản đồ nào, loại nào, bao nhiêu. */
import { chuDienTich } from "../loi/cai-dat";
import { useEffect, useMemo, useRef, useState } from "react";
import { goiNen, huyViecNen, ngheTienDo } from "../nen/may-nen";
import type { KetQuaQuet, LopQuet, MucQuet } from "../nen/quet-nen";
import { heDo } from "../loi/danh-muc";
import { tenHe, type HeToaDo } from "../loi/he-toa-do";
import { taoLop, type DuAn, type LopDuLieu } from "../loi/kieu";
import { xuatDanhSach } from "../loi/xuat/bao-cao";
import type { DoiTuong } from "../loi/kieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { taiXuong } from "../tai-xuong";
import type { DoiTuongChon } from "./BanDo2D";
import { Hop } from "./Hop";

const f = (v: number, n = 1) => v.toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n });
const chuSo = (m: MucQuet) => [m.dienTich > 0 && `${f(m.dienTich, 2)} m²`, m.dai > 0 && `${f(m.dai)} m đường`, m.soDiem > 0 && `${m.soDiem} điểm`].filter(Boolean).join(", ");
const ngay = (s: string) => s.slice(0, 10).split("-").reverse().join("/");

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document", XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const tenTep = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "_").trim().slice(0, 80) || "khu";
const moTa = (l: LopQuet) => (l.ten.includes(l.goi) || l.goi === l.ten ? l.ten : `${l.goi}: ${l.ten}`);
const LUU_Y = "Chỗ trùng nhau trong cùng một loại chỉ tính một lần. Số liệu đo trên bản đồ, không phải kết luận pháp lý.";
/** Mỗi câu một lần, dù nhiều khu cùng chạm hình hỏng đó. */
const gomLuuY = (ds: KetQuaQuet[]) => [...new Set(ds.flatMap((k) => k.luuY ?? []))];
const LuuYHong = ({ ds }: { ds: string[] }) => <>{ds.map((y) => <p key={y} className="canh-bao" data-luu-y-hong>{y}</p>)}</>;
export interface KhuQuet { k: KetQuaQuet; ranh: DoiTuong[]; heRanh: HeToaDo; lopId: string }

/** Bảng tổng hợp nhiều khu: mỗi khu chạm bản đồ nào, loại nào; phiếu Word riêng từng khu. */
function KetQuaNhieu({ khu, he, nguon, chung, dang, datDang, datLoi, bao, thuTu, onXem, onLai, onThemLop, onDong }: {
  khu: KhuQuet[]; he: HeToaDo; nguon: string; chung: React.ReactNode; dang: string | null; datDang(s: string | null): void; datLoi(s: string | null): void; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; thuTu: number;
  onXem(x: KhuQuet): void; onLai(): void; onThemLop(ds: LopDuLieu[], moTa: string, idPhong?: string): void; onDong(): void;
}) {
  const luuY = gomLuuY(khu.map((x) => x.k));
  const [chiCham, datChiCham] = useState(false), dung = useRef(false);
  useEffect(() => () => void (dung.current = true), []);
  const tot = khu.filter((x) => !x.k.loi), cham = (x: KhuQuet) => x.k.lop.filter((l) => l.muc.length), soGoi = tot[0]?.k.lop.length ?? 0, coCham = tot.filter((x) => cham(x).length);
  const lam = async (viec: string, f: () => Promise<string | null | undefined>) => {
    datLoi(null), datDang(viec);
    try {
      const noi = await f();
      if (noi) bao("thong-tin", `Đã xuất: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const excel = () => lam("Đang ghi tệp Excel…", async () => taiXuong(await xuatDanhSach({
    tieuDe: `QUÉT ${tot.length} KHU ĐẤT VỚI CÁC BẢN ĐỒ ĐÃ NẠP`, trang: "Tổng hợp",
    moTa: [`Nguồn ranh: ${nguon}. Diện tích tính trên ${tenHe(he)}.`, LUU_Y, ...luuY],
    cot: [{ ten: "Khu đất", rong: 30 }, { ten: "Diện tích khu (m²)", rong: 18, so: "#,##0.00" }, { ten: "Bản đồ", rong: 46 }, { ten: "Ngày lập gói", rong: 14 }, { ten: "Loại", rong: 40 }, { ten: "Diện tích chạm (m²)", rong: 18, so: "#,##0.00" }, { ten: "Tỷ lệ so với khu (%)", rong: 14, so: "0.00" }, { ten: "Chiều dài đường (m)", rong: 14, so: "#,##0.00" }, { ten: "Số điểm", rong: 10 }, { ten: "Tên khu, mỏ", rong: 40 }],
    dong: khu.flatMap(({ k }): (string | number | null)[][] => k.loi ? [[k.ten, null, k.loi, null, null, null, null, null, null, null]] : !k.lop.some((l) => l.muc.length) ? [[k.ten, +k.dienTich.toFixed(2), "Không chạm bản đồ nào", null, null, null, null, null, null, null]]
      : k.lop.flatMap((l) => l.muc.map((m) => [k.ten, +k.dienTich.toFixed(2), moTa(l), ngay(l.ngayTao), m.nhan, m.dienTich ? +m.dienTich.toFixed(2) : null, m.dienTich ? +((m.dienTich / k.dienTich) * 100).toFixed(2) : null, m.dai ? +m.dai.toFixed(2) : null, m.soDiem || null, m.ten.join("; ")]))),
  }), `Quet-${tot.length}-khu-dat.xlsx`, XLSX));
  const phieu = () => lam("Đang lập phiếu từng khu…", async () => {
    const [{ xuatPhieuQuet }, { zipSync }, { doiHeDoiTuong }, { anhViTri }] = await Promise.all([import("../loi/xuat/phieu-quet"), import("fflate"), import("../loi/phan-tich/chuan-bi"), import("./anh-ban-do")]);
    const tep: Record<string, Uint8Array> = {}, luc = new Date(), rong = String(tot.length).length;
    for (const [i, x] of tot.entries()) {
      if (dung.current) return null;
      datDang(`Đang lập phiếu ${i + 1}/${tot.length}: ${x.k.ten}…`);
      tep[`${String(i + 1).padStart(rong, "0")}_${tenTep(x.k.ten)}.docx`] = xuatPhieuQuet(x.k, { nguon, he, luc }, await anhViTri(doiHeDoiTuong(x.ranh, x.heRanh, he), he));
    }
    const ten = Object.keys(tep);
    return ten.length === 1 ? taiXuong(tep[ten[0]!]!, `Phieu-quet_${ten[0]!}`, DOCX) : taiXuong(zipSync(tep, { level: 0 }), `Phieu-quet_${ten.length}-khu-dat.zip`, "application/zip");
  });
  const len = () => {
    const ds = tot.flatMap((x) => x.k.manh!.map((d) => ({ ...d, thuocTinh: { khu_dat: x.k.ten, ...d.thuocTinh } as DoiTuong["thuocTinh"] }))), l = taoLop(`Phần chạm bản đồ · ${tot.length} khu đất`, "ket-qua", he, ds, thuTu);
    l.kieu = { ...l.kieu, netDay: 1, doDucNen: 0.5, hienNhan: false, mau: "#9e9e9e", mauTheo: { truong: "loai", bang: Object.fromEntries(ds.map((d) => [String(d.thuocTinh.loai), d.thuocTinh.mau === "none" ? "#9e9e9e" : String(d.thuocTinh.mau)])) } };
    onThemLop([l], `Đưa phần chạm bản đồ của ${tot.length} khu đất lên bản vẽ`, l.id), onDong();
  };
  return (
    <Hop tieuDe={`Quét mọi bản đồ: ${khu.length} khu đất`} rong={980} onDong={onDong}
      chan={<>{chung}<button onClick={onLai} disabled={!!dang}>Quét lại</button><button onClick={len} disabled={!!dang || !tot.some((x) => x.k.manh?.length)}>Đưa phần chạm lên bản đồ</button><button onClick={() => void excel()} disabled={!!dang} data-nut="quet-nhieu-excel">Xuất bảng Excel</button><button className="chinh" onClick={() => void phieu()} disabled={!!dang || !tot.length || !soGoi} data-nut="quet-nhieu-phieu">Xuất phiếu từng khu (Word)</button></>}>
      <div data-kq-quet-nhieu={khu.length}>
        <p>{soGoi ? <><b>{coCham.length}</b> trong {tot.length} khu chạm ít nhất một bản đồ; đã xét {soGoi} bản đồ trong máy.</> : <b>Máy chưa nạp gói bản đồ nào.</b>}{khu.length > tot.length && <span className="canh-bao"> {khu.length - tot.length} khu không quét được.</span>}</p>
        {coCham.length > 0 && coCham.length < khu.length && <label className="chk"><input type="checkbox" checked={chiCham} onChange={(e) => datChiCham(e.target.checked)} /> Chỉ hiện khu có chạm bản đồ</label>}
        <LuuYHong ds={luuY} />
        <table className="bang bang-ht bang-phieu">
          <thead><tr><th style={{ textAlign: "left" }}>Khu đất</th><th className="phai">Diện tích</th><th style={{ textAlign: "left" }}>Chạm bản đồ, loại</th><th /></tr></thead>
          <tbody>{(chiCham ? coCham : khu).slice(0, 500).map((x) => (
            <tr key={x.k.id} data-khu={x.k.ten}><td><b>{x.k.ten}</b></td><td className="phai">{x.k.loi ? "" : chuDienTich(x.k.dienTich)}</td>
              <td>{x.k.loi ? <span className="loi">{x.k.loi}</span> : cham(x).length ? cham(x).map((l) => <div key={`${l.chuDe}:${l.ma}`}>{moTa(l)}: {l.muc.slice(0, 3).map((m) => `${m.nhan} ${chuSo(m)}`).join("; ")}{l.muc.length > 3 && `; và ${l.muc.length - 3} loại khác`}</div>) : <span className="tt">Không chạm bản đồ nào</span>}</td>
              <td className="phai">{!x.k.loi && <button className="nho" onClick={() => onXem(x)} disabled={!!dang} data-nut="quet-xem-khu">Xem</button>}</td></tr>
          ))}</tbody>
        </table>
        {khu.length > 500 && <p className="tt">Hiện 500 trong {khu.length} khu; bản Excel có đủ.</p>}
        <p className="tt">Tính trên {tenHe(he)}. {LUU_Y}</p>
      </div>
    </Hop>
  );
}

export function HopQuet({ duAn, lopChon, chon, bao, onThemLop, onHienTrang, onNapGoi, onDong }: {
  duAn: DuAn; lopChon: string | null; chon: DoiTuongChon | null;
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string, idPhong?: string): void;
  /** mở Hiện trạng dự án với đúng ranh này */
  onHienTrang(lopId: string): void; onNapGoi(): void; onDong(): void;
}) {
  const dsLop = useMemo(() => duAn.lop.filter((l) => l.he && !l.anh && (!l.tenTep?.startsWith("rung-xa:") || l.tenTep.endsWith(":ranh")) && l.doiTuong.some((d) => d.loai === "vung" || d.loai === "duong")), [duAn.lop]);
  const coChon = !!chon && dsLop.some((l) => l.id === chon.lopId);
  const [lopId, datLopId] = useState(() => (coChon ? chon!.lopId : dsLop.find((l) => l.id === lopChon)?.id ?? dsLop[0]?.id ?? ""));
  const [chiChon, datChiChon] = useState(coChon);
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [kq, datKq] = useState<{ k: KetQuaQuet; he: HeToaDo; lopId: string; nguon: string } | null>(null);
  // nhiều khu một lượt: mỗi vùng của lớp, hoặc mỗi lớp được chọn, là một khu
  const [cach, datCach] = useState<"mot" | "tung-vung" | "tung-lop">("mot");
  const [lopKhu, datLopKhu] = useState<Set<string>>(new Set());
  const [nhieu, datNhieu] = useState<{ khu: KhuQuet[]; he: HeToaDo; nguon: string } | null>(null);
  const lop = dsLop.find((l) => l.id === lopId), mot = chiChon && chon?.lopId === lopId ? lop?.doiTuong.find((d) => d.id === chon.dtId) : undefined;

  // luồng nền báo đang quét bản đồ nào, xã nào
  useEffect(() => ngheTienDo((s) => datDang((d) => (d ? s : d))), []);

  const vungCua = (l: LopDuLieu) => l.doiTuong.filter((d) => d.loai === "vung");
  const quetNhieu = async () => {
    const ds = cach === "tung-vung" ? (lop ? [lop] : []) : dsLop.filter((l) => lopKhu.has(l.id)), dau = ds[0];
    if (!dau?.he) return datLoi(cach === "tung-vung" ? "Chọn lớp chứa các khu đất." : "Tích ít nhất một lớp.");
    const he = heDo(dau.he, duAn.heLamViec), dem = new Map<string, number>();
    const khu = cach === "tung-vung"
      ? vungCua(dau).map((d, i) => ({ id: d.id, ten: (d.nhan || String(d.thuocTinh.ten ?? d.thuocTinh.TEN ?? "")).split("\n")[0]!.trim() || `Khu ${i + 1}`, doiTuong: [d], he: dau.he!, lopId: dau.id }))
      : ds.map((l) => ({ id: l.id, ten: l.ten, doiTuong: l.doiTuong.filter((d) => d.loai === "vung" || d.loai === "duong"), he: l.he!, lopId: l.id }));
    // hai khu trùng tên thì thêm số thứ tự để phân biệt ở bảng và tên tệp phiếu
    for (const k of khu) { const n = (dem.get(k.ten) ?? 0) + 1; dem.set(k.ten, n); if (n > 1) k.ten = `${k.ten} (${n})`; }
    if (!khu.length) return datLoi("Lớp này không có vùng khép kín nào.");
    datLoi(null), datDang(`Đang quét ${khu.length} khu đất với mọi bản đồ đã nạp…`);
    try {
      const r = await goiNen("quetGoi", [khu.map(({ id, ten, doiTuong, he }) => ({ id, ten, doiTuong, he })), he, { canManh: true }]);
      datNhieu({ khu: r.map((k, i) => ({ k, ranh: khu[i]!.doiTuong, heRanh: khu[i]!.he, lopId: khu[i]!.lopId })), he, nguon: cach === "tung-vung" ? `lớp "${dau.ten}", mỗi vùng một khu` : `${ds.length} lớp, mỗi lớp một khu` });
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const quet = async () => {
    if (cach !== "mot") return quetNhieu();
    if (!lop?.he) return datLoi("Chọn ranh cần quét.");
    const he = heDo(lop.he, duAn.heLamViec), ten = mot ? mot.nhan?.split("\n")[0] || lop.ten : lop.ten;
    datLoi(null), datDang("Đang quét mọi bản đồ đã nạp…");
    try {
      const [k] = await goiNen("quetGoi", [[{ id: "r", ten, doiTuong: mot ? [mot] : lop.doiTuong.filter((d) => d.loai === "vung" || d.loai === "duong"), he: lop.he }], he, { canManh: true }]);
      if (k!.loi) throw new Error(k!.loi);
      datKq({ k: k!, he, lopId: lop.id, nguon: `lớp "${lop.ten}"${mot ? ", đối tượng đang chọn" : ""}` });
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const dong = () => (dang && huyViecNen(), onDong());
  const chung = <>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}</>;

  if (kq) {
    const { k, he } = kq, cham = k.lop.filter((l) => l.muc.length), khong = k.lop.filter((l) => !l.muc.length);
    const len = () => {
      const l = taoLop(`Phần chạm bản đồ · ${k.ten}`, "ket-qua", he, k.manh!, duAn.lop.length);
      l.kieu = { ...l.kieu, netDay: 1, doDucNen: 0.5, hienNhan: false, mau: "#9e9e9e", mauTheo: { truong: "loai", bang: Object.fromEntries(k.manh!.map((d) => [String(d.thuocTinh.loai), d.thuocTinh.mau === "none" ? "#9e9e9e" : String(d.thuocTinh.mau)])) } };
      l.canhBao = [`Quét ranh "${k.ten}" với ${k.lop.length} bản đồ đã nạp.`, ...(k.luuY ?? [])];
      onThemLop([l], `Đưa phần chạm bản đồ của "${k.ten}" lên bản vẽ`, l.id), onDong();
    };
    const excel = async () => {
      datDang("Đang ghi tệp Excel…");
      try {
        const u8 = await xuatDanhSach({
          tieuDe: `QUÉT RANH VỚI CÁC BẢN ĐỒ ĐÃ NẠP: ${k.ten.toLocaleUpperCase("vi")}`, trang: "Quét bản đồ",
          moTa: [`Nguồn ranh: ${kq.nguon}. Diện tích ranh ${f(k.dienTich, 2)} m², tính trên ${tenHe(he)}.`, "Chỗ trùng nhau trong cùng một loại chỉ tính một lần. Số liệu đo trên bản đồ, không phải kết luận pháp lý.", ...(k.luuY ?? [])],
          cot: [{ ten: "Bản đồ", rong: 50 }, { ten: "Ngày lập gói", rong: 14 }, { ten: "Loại", rong: 44 }, { ten: "Diện tích (m²)", rong: 18 }, { ten: "Tỷ lệ so với ranh (%)", rong: 14 }, { ten: "Chiều dài đường (m)", rong: 16 }, { ten: "Số điểm", rong: 10 }, { ten: "Mỏ, khu cụ thể", rong: 44 }],
          dong: [...cham.flatMap((l) => l.muc.map((m) => [moTa(l), ngay(l.ngayTao), m.nhan, m.dienTich ? +m.dienTich.toFixed(2) : null, m.dienTich ? +((m.dienTich / k.dienTich) * 100).toFixed(2) : null, m.dai ? +m.dai.toFixed(2) : null, m.soDiem || null, m.ten.join("; ")])), ...khong.map((l) => [moTa(l), ngay(l.ngayTao), "Không chạm", null, null, null, null, ""])],
        });
        const noi = await taiXuong(u8, `Quet-ban-do_${k.ten.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        if (noi) bao("thong-tin", `Đã xuất kết quả quét: ${noi}`);
      } catch (e) {
        datLoi(thongDiepLoi(e));
      } finally {
        datDang(null);
      }
    };
    return (
      <Hop tieuDe={`Quét mọi bản đồ: ${k.ten}`} rong={940} onDong={dong}
        chan={<>{chung}<button onClick={() => (datKq(null), datLoi(null))} disabled={!!dang} data-nut="quet-lai">{nhieu ? "Về bảng các khu" : "Quét ranh khác"}</button><button onClick={() => onHienTrang(kq.lopId)} disabled={!!dang} title="Lập báo cáo Word, Excel chi tiết theo lô, theo xã" data-nut="quet-hien-trang">Lập báo cáo hiện trạng…</button><button onClick={() => void excel()} disabled={!!dang || !k.lop.length} data-nut="quet-excel">Xuất Excel</button><button className="chinh" onClick={len} disabled={!!dang || !k.manh?.length} data-nut="quet-len">Đưa phần chạm lên bản đồ</button></>}>
        <div data-kq-quet={cham.length}>
          <p>Ranh rộng <b>{chuDienTich(k.dienTich)}</b>. {!k.lop.length ? <b>Máy chưa nạp gói bản đồ nào.</b> : cham.length ? <>Chạm <b>{cham.length}</b> trong {k.lop.length} bản đồ đã nạp.</> : <b>Không chạm bản đồ nào trong {k.lop.length} bản đồ đã nạp.</b>}</p>
          <LuuYHong ds={k.luuY ?? []} />
          {!k.lop.length && <p><button onClick={onNapGoi}>Nạp gói bản đồ…</button></p>}
          {cham.length > 0 && (
            <table className="bang bang-ht bang-phieu">
              <thead><tr><th>Bản đồ</th><th style={{ textAlign: "left" }}>Loại</th><th className="phai">Phần trong ranh</th><th className="phai">Tỷ lệ</th></tr></thead>
              <tbody>{cham.flatMap((l) => [
                ...l.muc.map((m, i) => <tr key={`${l.chuDe}:${l.ma}:${m.khoa}`} data-quet={`${l.chuDe}:${l.ma}`}><td>{!i && <b title={`Gói lập ${ngay(l.ngayTao)}`}>{moTa(l)}</b>}</td><td><span className="o-mau" style={m.mau === "none" ? { background: "transparent", border: "1px solid #999" } : { background: m.mau }} /> {m.nhan}{m.ten.length > 0 && <small className="tt"> {m.ten.join("; ")}{m.so > m.ten.length ? "…" : ""}</small>}</td><td className="phai">{chuSo(m)}</td><td className="phai">{m.dienTich ? `${f((m.dienTich / k.dienTich) * 100, 2)}%` : ""}</td></tr>),
                ...(l.khong !== null && l.khong > 0.5 ? [<tr key={`${l.chuDe}:${l.ma}:-`}><td /><td className="tt">Bản đồ này không có dữ liệu</td><td className="phai tt">{f(l.khong, 2)} m²</td><td className="phai tt">{f((l.khong / k.dienTich) * 100, 2)}%</td></tr>] : []),
              ])}</tbody>
            </table>
          )}
          {khong.length > 0 && <details open={!cham.length}><summary>{khong.length} bản đồ không chạm ranh</summary><p className="tt" data-khong-cham>{khong.map(moTa).join("; ")}.</p></details>}
          <p className="tt">Tính trên {tenHe(he)}. Chỗ trùng nhau trong cùng một loại chỉ tính một lần. Số liệu đo trên bản đồ, không phải kết luận pháp lý.</p>
        </div>
      </Hop>
    );
  }
  if (nhieu) return <KetQuaNhieu {...nhieu} chung={chung} dang={dang} datDang={datDang} datLoi={datLoi} bao={bao} thuTu={duAn.lop.length}
    onXem={(x) => datKq({ k: x.k, he: nhieu.he, lopId: x.lopId, nguon: nhieu.nguon })} onLai={() => (datNhieu(null), datLoi(null))} onThemLop={onThemLop} onDong={dong} />;
  return (
    <Hop tieuDe="Quét mọi bản đồ" rong={600} onDong={dong} chan={<>{chung}<button onClick={() => (dang ? huyViecNen() : onDong())}>{dang ? "Dừng" : "Đóng"}</button><button className="chinh" onClick={() => void quet()} disabled={!!dang || (cach === "tung-lop" ? !lopKhu.size : !lop)} data-nut="quet-chay">Quét</button></>}>
      <p className="tt">Đối chiếu ranh với tất cả gói bản đồ đã nạp trong máy, không cần bật bản đồ nào lên. Ranh rộng cả xã có thể mất vài phút và dùng nhiều bộ nhớ; bấm Dừng lúc nào cũng được.</p>
      {dsLop.length ? <>
        <div className="hang-nut" role="radiogroup" aria-label="Quét mấy khu đất">
          {([["mot", "Một khu đất"], ["tung-vung", "Nhiều khu: mỗi vùng trong lớp"], ["tung-lop", "Nhiều khu: mỗi lớp"]] as const).map(([m, t]) => <label key={m} className="chk"><input type="radio" name="quet-cach" checked={cach === m} onChange={() => datCach(m)} data-quet-cach={m} /> {t}</label>)}
        </div>
        {cach === "tung-lop" ? <div className="ds-chon" data-khung="quet-lop-khu">{dsLop.map((l) => <label key={l.id} className="chk"><input type="checkbox" checked={lopKhu.has(l.id)} onChange={(e) => { const s = new Set(lopKhu); e.target.checked ? s.add(l.id) : s.delete(l.id); datLopKhu(s); }} /> {l.ten} ({l.doiTuong.length})</label>)}</div> : <label>{cach === "mot" ? "Ranh cần quét" : "Lớp chứa các khu đất"}<select value={lopId} onChange={(e) => datLopId(e.target.value)} data-truong="quet-lop">{dsLop.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length})</option>)}</select></label>}
        {cach === "tung-vung" && lop && <p className="tt">{vungCua(lop).length.toLocaleString("vi-VN")} vùng sẽ được quét, tên khu lấy theo nhãn hoặc trường tên của vùng.</p>}
        {cach === "mot" && coChon && chon!.lopId === lopId && <label className="chk"><input type="checkbox" checked={chiChon} onChange={(e) => datChiChon(e.target.checked)} data-truong="quet-chi-chon" /> Chỉ đối tượng đang chọn trên bản đồ</label>}
      </> : <p>Chưa có lớp nào làm ranh. Mở hoặc vẽ ranh dự án trước, lớp phải có hệ tọa độ.</p>}
    </Hop>
  );
}
