/** Ảnh hiện trường: nạp nhiều ảnh có GPS thành lớp điểm, ghi chú từng ảnh, xuất phụ lục ảnh Word. */
import { useMemo, useRef, useState } from "react";
import { boAnh, khoiPhuLucAnh, laLopAnhChup, themAnh, TRUONG_ANH, type AnhIn, type AnhVao } from "../loi/anh-hien-truong";
import { laHeDiaLy, tenHe, WGS84 } from "../loi/he-toa-do";
import type { DuAn, LopDuLieu } from "../loi/kieu";
import { docGpsExif } from "../loi/nhap/anh";
import { phienHienTai } from "../loi/tai-khoan";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { ghiDocx } from "../loi/xuat/docx";
import { goiNen } from "../nen/may-nen";
import { taiXuong } from "../tai-xuong";
import { Hop } from "./Hop";
import { layRanh } from "./vi-tri";

const CANH = 1200, TOI_DA = 300;
/** Thu nhỏ ảnh (cạnh dài 1200 điểm), xoay đúng chiều theo EXIF. */
async function thuNho(f: Blob): Promise<string> {
  const bm = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, CANH / Math.max(bm.width, bm.height)), c = document.createElement("canvas");
  c.width = Math.round(bm.width * k);
  c.height = Math.round(bm.height * k);
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(bm, 0, 0, c.width, c.height);
  bm.close();
  return c.toDataURL("image/jpeg", 0.8);
}

export function HopAnhHienTruong({ duAn, capNhat, onPhongToi, bao, onDong }: {
  duAn: DuAn; capNhat(moTa: string, f: (d: DuAn) => DuAn): void; onPhongToi(lopId: string, dtId?: string): void; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void;
}) {
  const dsLop = duAn.lop.filter(laLopAnhChup);
  const [lopId, datLopId] = useState(dsLop[dsLop.length - 1]?.id ?? "");
  const lop = dsLop.find((l) => l.id === lopId) ?? null;
  const [dang, datDang] = useState("");
  const [loi, datLoi] = useState("");
  const [bo, datBo] = useState<{ ten: string; ly: string }[]>([]);
  const [tieuDe, datTieuDe] = useState("PHỤ LỤC ẢNH HIỆN TRƯỜNG");
  const [donVi, datDonVi] = useState(duAn.thongTin?.donVi || phienHienTai()?.donVi || "");
  const vao = useRef<HTMLInputElement>(null);
  const he = useMemo(() => (duAn.heLamViec && !laHeDiaLy(duAn.heLamViec) ? duAn.heLamViec : WGS84), [duAn.heLamViec]);
  const thay = (l: LopDuLieu, moTa: string) => capNhat(moTa, (d) => ({ ...d, lop: d.lop.some((x) => x.id === l.id) ? d.lop.map((x) => (x.id === l.id ? l : x)) : [...d.lop, l] }));

  const nap = async (files: File[]) => {
    if (!files.length) return;
    datLoi("");
    const ds: AnhVao[] = [], hong: { ten: string; ly: string }[] = [];
    const con = TOI_DA - (lop?.doiTuong.length ?? 0);
    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i]!;
        datDang(`Đang đọc ảnh ${i + 1}/${files.length}…`);
        if (ds.length >= con) { hong.push({ ten: f.name, ly: `mỗi lớp tối đa ${TOI_DA} ảnh` }); continue; }
        const gps = await docGpsExif(new Uint8Array(await f.arrayBuffer()));
        if (!gps || (gps.lon === 0 && gps.lat === 0) || Math.abs(gps.lat) > 90 || Math.abs(gps.lon) > 180) { hong.push({ ten: f.name, ly: "không có vị trí GPS" }); continue; }
        try {
          ds.push({ ten: f.name, ...gps, url: await thuNho(f) });
        } catch {
          hong.push({ ten: f.name, ly: /\.hei[cf]$/i.test(f.name) ? "ảnh HEIC của iPhone, máy này không mở được; đổi sang JPEG" : "không mở được ảnh" });
        }
      }
      datBo(hong);
      if (!ds.length) return datLoi("Không ảnh nào dùng được.");
      const l = themAnh(lop, ds, duAn.lop.length);
      thay(l, `Thêm ${ds.length} ảnh hiện trường`);
      datLopId(l.id);
      setTimeout(() => onPhongToi(l.id), 100);
      bao(hong.length ? "canh-bao" : "thong-tin", `Đã đưa ${ds.length} ảnh lên bản đồ${hong.length ? `, bỏ qua ${hong.length} ảnh` : ""}.`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang("");
    }
  };
  const xuat = async () => {
    if (!lop?.he) return;
    datLoi("");
    datDang("Đang lập phụ lục…");
    try {
      const xa = new Map(await goiNen("xaTungDoiTuong", [lop.doiTuong, lop.he, await layRanh()]));
      const ds: AnhIn[] = [];
      for (const d of lop.doiTuong) {
        const url = lop.anhChup?.[String(d.thuocTinh[TRUONG_ANH])];
        if (!url) continue;
        const img = new Image();
        img.src = url;
        await img.decode();
        ds.push({ d, jpg: Uint8Array.from(atob(url.split(",")[1]!), (c) => c.charCodeAt(0)), rong: img.naturalWidth, cao: img.naturalHeight, xa: xa.get(d.id) ?? "" });
      }
      if (!ds.length) return datLoi("Lớp không còn ảnh nào.");
      const u8 = ghiDocx(khoiPhuLucAnh(ds, lop.he, he, { tieuDe, donVi, duAn: duAn.ten === "Dự án mới" ? "" : duAn.ten }), { tieuDe, taoLuc: new Date() });
      const noi = await taiXuong(u8, `Phu-luc-anh_${duAn.ten.replace(/[\\/:*?"<>|]+/g, "_")}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      if (noi) bao("thong-tin", `Đã xuất phụ lục ${ds.length} ảnh: ${noi}`);
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang("");
    }
  };
  const ghiChu = (id: string, v: string) => lop && thay({ ...lop, doiTuong: lop.doiTuong.map((d) => (d.id === id ? { ...d, thuocTinh: { ...d.thuocTinh, ghi_chu: v } } : d)) }, "Ghi chú ảnh hiện trường");
  return (
    <Hop tieuDe="Ảnh hiện trường" rong={860} onDong={onDong}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={onDong}>Đóng</button>{lop && <button onClick={() => void xuat()} disabled={!!dang || !lop.doiTuong.length} data-nut="aht-word">Xuất phụ lục Word</button>}<button className="chinh" onClick={() => vao.current?.click()} disabled={!!dang} data-nut="aht-nap">Thêm ảnh…</button></>}>
      <input ref={vao} type="file" multiple hidden accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.heic,.heif" onChange={(e) => (void nap([...(e.target.files ?? [])]), (e.target.value = ""))} data-truong="aht-tep" />
      {!lop && <p>Chọn các ảnh chụp bằng điện thoại, máy ảnh có bật định vị. Phần mềm đọc vị trí trong ảnh, đặt từng ảnh lên bản đồ; bấm vào điểm để xem ảnh.</p>}
      <p className="tt">Dùng ảnh gốc trong máy: ảnh gửi qua Zalo, Messenger thường mất vị trí. Ảnh chỉ xử lý trên máy này; bản thu nhỏ được lưu cùng dự án, tệp gốc không đổi.</p>
      {dsLop.length > 1 && <label>Lớp ảnh<select value={lop?.id ?? ""} onChange={(e) => datLopId(e.target.value)} data-truong="aht-lop">{dsLop.map((l) => <option key={l.id} value={l.id}>{l.ten} ({l.doiTuong.length})</option>)}<option value="">Tạo lớp ảnh mới</option></select></label>}
      {bo.length > 0 && <details open><summary className="canh-bao">{bo.length} ảnh không đưa được lên bản đồ</summary><ul className="ghi-chu">{bo.slice(0, 50).map((b, i) => <li key={i}>{b.ten}: {b.ly}</li>)}</ul></details>}
      {lop && (
        <>
          <div className="aht-ds">
            {lop.doiTuong.map((d) => (
              <div key={d.id} className="aht" data-anh={d.nhan}>
                <button className="aht-anh" onClick={() => (onPhongToi(lop.id, d.id), onDong())} title="Xem vị trí trên bản đồ"><img src={lop.anhChup?.[String(d.thuocTinh[TRUONG_ANH])]} alt={d.nhan ?? ""} loading="lazy" /></button>
                <div className="cot">
                  <div><b>{d.nhan}</b> <small>{[d.thuocTinh.thoi_gian, d.thuocTinh[TRUONG_ANH]].filter(Boolean).join(" · ")}</small></div>
                  <input defaultValue={String(d.thuocTinh.ghi_chu ?? "")} placeholder="Ghi chú: nội dung ảnh" aria-label={`Ghi chú ${d.nhan}`} onBlur={(e) => e.target.value !== String(d.thuocTinh.ghi_chu ?? "") && ghiChu(d.id, e.target.value)} data-truong="aht-ghi-chu" />
                </div>
                <button className="nho" onClick={() => thay(boAnh(lop, d.id), `Bỏ ${d.nhan} khỏi dự án`)} title="Bỏ ảnh khỏi dự án (tệp gốc không bị xóa, Ctrl+Z để lấy lại)">Bỏ</button>
              </div>
            ))}
          </div>
          <fieldset><legend>Phụ lục Word: mỗi trang hai ảnh, tọa độ {he.loai === "WGS84" ? "kinh, vĩ độ" : tenHe(he)}</legend><div className="luoi-2"><label>Tên phụ lục<input value={tieuDe} onChange={(e) => datTieuDe(e.target.value)} /></label><label>Đơn vị<input value={donVi} onChange={(e) => datDonVi(e.target.value)} /></label></div></fieldset>
        </>
      )}
    </Hop>
  );
}
