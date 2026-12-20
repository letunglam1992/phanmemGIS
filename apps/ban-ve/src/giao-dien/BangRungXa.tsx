/**
 * Bảng "Rừng theo xã": nạp gói dữ liệu rừng (.gpmbrung) một lần → lưu trong máy; sau đó tích xã nào thì hiện lớp
 * Quy hoạch 3 loại rừng, Hiện trạng rừng và ranh giới xã đó (ranh 75 xã/phường đóng sẵn trong phần mềm).
 * Lớp của xã được nhận ra qua `tenTep = rung-xa:<mã>:<qh|ht|ranh>` nên vẫn đúng sau khi lưu/mở lại dự án.
 */
import { useEffect, useMemo, useState } from "react";
import { taoLop, type DoiTuong, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { WGS84 } from "../loi/he-toa-do";
import { loSangDoiTuong, NHOM_HIEN_TRANG, NHOM_QUY_HOACH, type ChiMucGoiRung, type XaTrongGoi } from "../loi/rung/goi-du-lieu";
import { docChiMucRung, docXaRung, napGoiRung, xoaDuLieuRung } from "./kho-rung";
import { thongDiepLoi } from "../loi/thong-diep-loi";

interface Props {
  lop: LopDuLieu[];
  thuTuLop: number;
  onThemLop(ds: LopDuLieu[], moTa: string, idPhong?: string): void;
  onGoLop(ids: string[], moTa: string): void;
  onBao(kieu: "loi" | "thong-tin", noiDung: string): void;
  onDong(): void;
}

type LoaiLop = "qh" | "ht" | "ranh";
const TEN_LOAI: Record<LoaiLop, string> = { qh: "Quy hoạch 3 loại rừng", ht: "Hiện trạng rừng", ranh: "Ranh giới xã" };
const TEN_NGAN: Record<LoaiLop, string> = { qh: "QH 3 loại rừng", ht: "Hiện trạng rừng", ranh: "Ranh" };
const tenGon = (ten: string) => ten.replace(/^(Xã|Phường)\s+/i, "");
const KHOA_CHON = "bvtd-rung-xa-lop";
const URL_RANH = "./du-lieu/ranh-75-xa-phuong-son-la.geojson";

type Ranh = { ten: string; stt: number; vung: ToaDo[][][] };
let ranhNho: Promise<Ranh[]> | null = null;
function taiRanh(): Promise<Ranh[]> {
  ranhNho ??= fetch(new URL(URL_RANH, document.baseURI))
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((g: { features: { properties: { ten: string; stt: number }; geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] }) =>
      g.features.map((f) => ({
        ten: f.properties.ten,
        stt: Number(f.properties.stt),
        vung: (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as ToaDo[][][],
      })),
    )
    .catch((e) => {
      ranhNho = null;
      throw e;
    });
  return ranhNho;
}
const chuanTen = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const boLap = (r: ToaDo[]) => (r.length > 1 && r[0]![0] === r[r.length - 1]![0] && r[0]![1] === r[r.length - 1]![1] ? r.slice(0, -1) : r);

export function BangRungXa(p: Props) {
  const [chiMuc, datChiMuc] = useState<ChiMucGoiRung | null | undefined>(undefined);
  const [dang, datDang] = useState<string | null>(null);
  const [loc, datLoc] = useState("");
  const [chon, datChon] = useState<Record<LoaiLop, boolean>>(() => {
    try {
      return { qh: true, ht: true, ranh: true, ...JSON.parse(localStorage.getItem(KHOA_CHON) ?? "{}") };
    } catch {
      return { qh: true, ht: true, ranh: true };
    }
  });
  useEffect(() => localStorage.setItem(KHOA_CHON, JSON.stringify(chon)), [chon]);
  useEffect(() => {
    docChiMucRung()
      .then((c) => datChiMuc(c ?? null))
      .catch(() => datChiMuc(null));
  }, []);

  const lopCuaXa = (ma: string) => p.lop.filter((l) => l.tenTep?.startsWith(`rung-xa:${ma}:`));
  const dangBat = (ma: string) => lopCuaXa(ma).length > 0;

  const nap = async (f: File) => {
    datDang(`Đang nạp ${f.name} (${(f.size / 1e6).toFixed(0)} MB) vào máy…`);
    try {
      const c = await napGoiRung(new Uint8Array(await f.arrayBuffer()));
      datChiMuc(c);
      p.onBao("thong-tin", `Đã nạp dữ liệu rừng: ${c.xa.length} đơn vị, ${c.xa.reduce((s, x) => s + x.soLo, 0).toLocaleString("vi-VN")} lô — lần sau mở phần mềm đã có sẵn.`);
    } catch (e) {
      p.onBao("loi", `Không nạp được gói dữ liệu rừng: ${thongDiepLoi(e)}`);
    } finally {
      datDang(null);
    }
  };

  const bat = async (x: XaTrongGoi) => {
    if (!chiMuc) return;
    if (!chon.qh && !chon.ht && !chon.ranh) return p.onBao("loi", "Chọn ít nhất một lớp (Quy hoạch, Hiện trạng hoặc Ranh xã).");
    datDang(`Đang mở ${x.ten} (${x.soLo.toLocaleString("vi-VN")} lô)…`);
    try {
      const ghi = [
        `Gói dữ liệu rừng tạo ${chiMuc.ngayTao.slice(0, 10)} từ ${chiMuc.nguon.tep}; hệ: ${chiMuc.moTaHe}. Hình học gốc, tọa độ nguyên giá trị.`,
        `Gán lô theo xã: ${chiMuc.quyTacGan}.`,
        `Phân nhóm: ${chiMuc.canCuPhanNhom}`,
        "Gói không chứa thông tin cá nhân (tên chủ rừng, người nhận khoán…).",
      ];
      const moi: LopDuLieu[] = [];
      let dt: DoiTuong[] = [];
      if (chon.qh || chon.ht) dt = loSangDoiTuong(await docXaRung(x.ma), `rx${x.ma}`);
      const lopRung = (loai: "qh" | "ht", truong: string, bang: Record<string, { nhan: string; mau: string }>, hien: boolean) => {
        const l = taoLop(`${TEN_NGAN[loai]} · ${tenGon(x.ten)}`, "mapinfo", chiMuc.he, loai === "qh" ? dt : dt.map((d) => ({ ...d, id: `${d.id}h` })), p.thuTuLop + moi.length);
        l.tenTep = `rung-xa:${x.ma}:${loai}`;
        l.hien = hien;
        l.kieu = {
          ...l.kieu,
          mau: "#9e9e9e",
          doDucNen: 0.5,
          netDay: 1,
          hienNhan: false,
          mauTheo: { truong, bang: Object.fromEntries(Object.entries(bang).map(([k, v]) => [k, v.mau])), nhan: Object.fromEntries(Object.entries(bang).map(([k, v]) => [k, v.nhan])) },
        };
        l.canhBao = [...ghi, `Tô màu theo trường ${truong}: ${Object.values(bang).map((v) => v.nhan).join(", ")}.`];
        moi.push(l);
      };
      if (chon.qh) lopRung("qh", "nhom_3lr", NHOM_QUY_HOACH, true);
      // Hai lớp tô màu chồng nhau khó đọc: khi bật cả hai, lớp hiện trạng thêm vào ở trạng thái ẩn (bật ở bảng lớp).
      if (chon.ht) lopRung("ht", "nhom_hien_trang", NHOM_HIEN_TRANG, !chon.qh);
      if (chon.ranh) {
        try {
          const ds = await taiRanh();
          const r = ds.find((d) => chuanTen(d.ten) === chuanTen(x.ten)) ?? ds.find((d) => String(d.stt) === x.ma);
          if (r) {
            const l = taoLop(`${TEN_NGAN.ranh} · ${x.ten}`, "kml", WGS84, r.vung.filter((v) => v[0]).map((v, i) => ({ id: `rr${x.ma}-${i}`, loai: "vung" as const, toaDo: boLap(v[0]!), ...(v.length > 1 ? { lo: v.slice(1).map(boLap) } : {}), thuocTinh: { ten: r.ten, stt: r.stt } })), p.thuTuLop + moi.length);
            l.tenTep = `rung-xa:${x.ma}:ranh`;
            l.kieu = { ...l.kieu, mau: "#ff6f00", doDucNen: 0, netDay: 2.5, kieuNet: "dut", hienNhan: false };
            l.canhBao = ["Ranh giới 75 xã/phường tỉnh Sơn La (GeoJSON WGS-84, đóng sẵn trong phần mềm)."];
            moi.push(l);
          } else if (x.ma !== "NGOAI_RANH") p.onBao("loi", `Không tìm thấy ranh của ${x.ten} trong ranh 75 xã/phường đóng sẵn.`);
        } catch (e) {
          p.onBao("loi", `Không đọc được ranh 75 xã đóng sẵn: ${thongDiepLoi(e)}`);
        }
      }
      p.onThemLop(moi, `Rừng theo xã: bật ${x.ten} (${x.soLo.toLocaleString("vi-VN")} lô)`, moi.find((l) => l.tenTep?.endsWith(":ranh"))?.id);
    } catch (e) {
      p.onBao("loi", `Không mở được dữ liệu rừng ${x.ten}: ${thongDiepLoi(e)}`);
    } finally {
      datDang(null);
    }
  };
  const tat = (x: XaTrongGoi) => {
    const ids = lopCuaXa(x.ma).map((l) => l.id);
    if (ids.length) p.onGoLop(ids, `Rừng theo xã: tắt ${x.ten}`);
  };

  const ds = useMemo(() => {
    const q = chuanTen(loc);
    return (chiMuc?.xa ?? []).filter((x) => !q || chuanTen(x.ten).includes(q));
  }, [chiMuc, loc]);
  const soBat = (chiMuc?.xa ?? []).filter((x) => dangBat(x.ma)).length;

  const oNap = (nhan: string) => (
    <label className="nut-tep">
      {nhan}
      <input type="file" accept=".gpmbrung" onChange={(e) => (e.target.files?.[0] && void nap(e.target.files[0]), (e.target.value = ""))} data-truong="rung-xa-goi" />
    </label>
  );

  return (
    <section className="rung-xa" data-khung="rung-xa">
      <div className="dau">
        <div className="nhan-muc">Rừng theo xã{chiMuc ? ` (${soBat}/${chiMuc.xa.length} đang bật)` : ""}</div>
        <button className="nho" onClick={p.onDong} aria-label="Đóng bảng rừng theo xã" title="Đóng bảng (lớp đã bật vẫn giữ)">×</button>
      </div>
      {dang && <div className="chu-phu"><span className="quay" aria-hidden /> {dang}</div>}
      {chiMuc === undefined && <div className="chu-phu">Đang đọc dữ liệu trong máy…</div>}
      {chiMuc === null && (
        <div className="trong">
          <p>Chưa có dữ liệu rừng trong máy.</p>
          {oNap("Nạp gói dữ liệu rừng (.gpmbrung)…")}
          <p className="tt">Nạp một lần; lần sau mở phần mềm đã có sẵn danh sách xã.</p>
        </div>
      )}
      {chiMuc && (
        <>
          <div className="lop-chon">
            {(Object.keys(TEN_LOAI) as LoaiLop[]).map((k) => (
              <label key={k} className="chk"><input type="checkbox" checked={chon[k]} onChange={(e) => datChon({ ...chon, [k]: e.target.checked })} data-truong={`rung-xa-${k}`} /> {TEN_LOAI[k]}</label>
            ))}
          </div>
          <input value={loc} onChange={(e) => datLoc(e.target.value)} placeholder="Tìm xã, phường…" aria-label="Tìm xã" data-truong="rung-xa-tim" />
          <ul className="ds-xa">
            {ds.map((x) => {
              const b = dangBat(x.ma);
              return (
                <li key={x.ma}>
                  <label className="chk" title={`${x.soLo.toLocaleString("vi-VN")} lô · ${x.dienTich.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} ha (cộng thuộc tính)`}>
                    <input type="checkbox" checked={b} disabled={!!dang} onChange={() => (b ? tat(x) : void bat(x))} data-xa={x.ma} />
                    <span className="ten">{x.ten}</span>
                    <small>{x.soLo.toLocaleString("vi-VN")} lô</small>
                  </label>
                </li>
              );
            })}
          </ul>
          <details className="chu-giai">
            <summary>Chú giải màu, nguồn dữ liệu</summary>
            <b>Quy hoạch 3 loại rừng</b>
            {Object.values(NHOM_QUY_HOACH).map((v) => <div key={v.nhan}><span className="o-mau" style={v.mau === "none" ? { background: "transparent", border: "1px solid #999" } : { background: v.mau }} /> {v.nhan}</div>)}
            <b>Hiện trạng rừng</b>
            {Object.values(NHOM_HIEN_TRANG).map((v) => <div key={v.nhan}><span className="o-mau" style={v.mau === "none" ? { background: "transparent", border: "1px solid #999" } : { background: v.mau }} /> {v.nhan}</div>)}
            {chiMuc.ghiChu.map((g) => <p key={g} className="tt">{g}</p>)}
            <div className="hang-nut">
              {oNap("Nạp gói mới (thay gói cũ)…")}
              <button className="nho" onClick={() => window.confirm("Xóa dữ liệu rừng đã nạp khỏi máy? (Lớp đã bật trong dự án không bị xóa; muốn dùng lại phải nạp lại gói.)") && void xoaDuLieuRung().then(() => datChiMuc(null))}>Xóa dữ liệu khỏi máy</button>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
