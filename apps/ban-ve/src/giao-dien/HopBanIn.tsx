/** Hộp "In bản đồ": chọn khổ giấy, tỷ lệ, vị trí; xem trước phần bản đồ; xuất PDF đúng tỷ lệ có lưới, chú giải, khung tên. */
import { useEffect, useMemo, useRef, useState } from "react";
import { khoaRieng, phienHienTai } from "../loi/tai-khoan";
import { goiNen, huyViecNen } from "../nen/may-nen";
import { hamDoi, laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { khungBao, type DuAn, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { boCuc, KHO_GIAY, phamViKhung, soTyLe, TY_LE_CHUAN, tyLeVua, veCanvas, type AnhNenIn, type KhoGiay, type KhungTen, type TuyChonIn } from "../loi/xuat/ban-in";
import { sangSo } from "../loi/bang-thuoc-tinh";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { taiXuong } from "../tai-xuong";
import { canvasSangTep, dungAnhNen } from "./anh-nen-in";
import { NGUON_NEN, type NenBanDo } from "./BanDo2D";
import { ChonMau } from "./ChonMau";
import { Hop } from "./Hop";
import { khungCua } from "../loi/hinh-gon";
import { doDucLop, veToanTinhIn, type LopToanTinh } from "./toan-tinh-ban-do";

type MauIn = { kho: KhoGiay; ngang: boolean; luoi: string; nhan: boolean; chuGiai: boolean; coNen: boolean; dpi: number; khungTen: Pick<KhungTen, "donVi" | "nguoiLap" | "nguoiKiem" | "ghiChu"> };
export const docPhongPdf = async () => {
  const lay = async (f: string) => new Uint8Array(await (await fetch(new URL(`./phong/${f}`, document.baseURI))).arrayBuffer());
  return { thuong: await lay("LiberationSerif-Regular.ttf"), dam: await lay("LiberationSerif-Bold.ttf") };
};
const KHOA = "bvtd-ban-in";
type Nho = { kho: KhoGiay; ngang: boolean; donVi: string; nguoiLap: string; nguoiKiem: string };

export function phamViLop(ds: LopDuLieu[], he: HeToaDo): [number, number, number, number] | null {
  function* moi(): Generator<ToaDo> {
    for (const l of ds) {
      if (!l.he) continue;
      const f = hamDoi(l.he, he);
      for (const d of l.doiTuong) {
        // đổi hệ khung của từng đối tượng (4 góc, 4 điểm giữa cạnh), không đổi từng đỉnh: đủ để chọn tỷ lệ, tâm trang in
        const [a, b, c, e] = khungCua(d), x = (a + c) / 2, y = (b + e) / 2;
        for (const t of [[a, b], [x, b], [c, b], [c, y], [c, e], [x, e], [a, e], [a, y]] as ToaDo[]) yield f(t);
      }
    }
  }
  return khungBao(moi());
}

export function HopBanIn({ duAn, toanTinh, nen, anhLichSu, khungNhin, bao, onDong }: {
  /** các lớp của bản đồ 75 xã đang hiện; null: không hiện */ toanTinh: LopToanTinh[] | null;
  duAn: DuAn; nen: NenBanDo; anhLichSu: { url: string; ngay: string } | null;
  /** [minLon, minLat, maxLon, maxLat] đang xem */ khungNhin: [number, number, number, number];
  bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onDong(): void;
}) {
  const he = duAn.heLamViec && !laHeDiaLy(duAn.heLamViec) ? duAn.heLamViec : (duAn.lop.find((l) => l.he && !laHeDiaLy(l.he) && l.doiTuong.length)?.he ?? /* chưa có dữ liệu riêng: hệ của chính bản đồ 75 xã đang hiện */ toanTinh?.[0]?.g.he ?? null);
  const nho = useMemo<Partial<Nho>>(() => {
    try {
      return JSON.parse(localStorage.getItem(khoaRieng(KHOA)) ?? "{}") as Partial<Nho>;
    } catch {
      return {};
    }
  }, []);
  const [kho, datKho] = useState<KhoGiay>(nho.kho && nho.kho in KHO_GIAY ? nho.kho : "A3");
  const [ngang, datNgang] = useState(nho.ngang ?? true);
  const lopVe = useMemo(() => duAn.lop.filter((l) => l.hien && l.doiTuong.length && !l.anh), [duAn.lop]);
  const pvXem = useMemo<[number, number, number, number]>(() => {
    if (!he) return [0, 0, 1, 1];
    const f = hamDoi(WGS84, he), [a, b, c, d] = khungNhin;
    return khungBao([[a, b], [c, b], [c, d], [a, d]].map((t) => f(t as ToaDo)))!;
  }, [he, khungNhin]);
  const pvTat = useMemo(() => (he ? phamViLop(lopVe, he) : null), [he, lopVe]);
  const giua = (p: [number, number, number, number]): ToaDo => [(p[0] + p[2]) / 2, (p[1] + p[3]) / 2];
  const [tam, datTam] = useState<ToaDo>(() => giua(pvTat ?? pvXem));
  const [tyLe, datTyLe] = useState(() => String(tyLeVua(pvTat ?? pvXem, kho, ngang)));
  const [tieuDe, datTieuDe] = useState(duAn.ten === "Dự án mới" ? "" : duAn.ten.toUpperCase());
  const [luoi, datLuoi] = useState("");
  const [nhan, datNhan] = useState(true);
  const [chuGiai, datChuGiai] = useState(true);
  const [coNen, datCoNen] = useState(false);
  const [coTinh, datCoTinh] = useState(true);
  const lopTinh = coTinh ? toanTinh : null;
  const [dpi, datDpi] = useState(150);
  const [kt, datKt] = useState<KhungTen>({ donVi: duAn.thongTin?.donVi || nho.donVi || phienHienTai()?.donVi || "", duAn: duAn.ten === "Dự án mới" ? "" : duAn.ten, nguoiLap: nho.nguoiLap || phienHienTai()?.hoTen || "", nguoiKiem: nho.nguoiKiem ?? "", ngay: new Date().toLocaleDateString("vi-VN"), ghiChu: "" });
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [tomTat, datTomTat] = useState<string[]>([]);
  const cv = useRef<HTMLCanvasElement>(null);
  const keo = useRef<{ x: number; y: number; tam: ToaDo } | null>(null);
  const lan = useRef(0);

  const tl = sangSo(tyLe.replace(/^1\s*:\s*/, "").replace(/\.(?=\d{3}(\D|$))/g, ""));
  const l = luoi.trim() ? sangSo(luoi) : null;
  const hopLe = !!he && !!tl && tl > 0 && (l === null ? !luoi.trim() : l >= 0);
  const tc: TuyChonIn | null = hopLe ? { kho, ngang, tyLe: tl!, tam, he: he!, tieuDe: tieuDe.trim(), luoi: l, nhan, chuGiai, khungTen: kt } : null;
  const bc = boCuc({ kho, ngang });
  const pv = tc ? phamViKhung(tc) : null;
  const nenDung = nen !== "khong" ? { ...NGUON_NEN[nen], ...(nen === "ve-tinh" && anhLichSu ? { url: anhLichSu.url, ghiNguon: `${NGUON_NEN[nen].ghiNguon} — Wayback ${anhLichSu.ngay.split("-").reverse().join("/")}` } : {}) } : null;
  const coLopAnh = duAn.lop.some((x) => x.anh && x.he && x.hien);

  useEffect(() => {
    if (!tc || dang) return;
    const p = ++lan.current;
    const t = setTimeout(() => {
      goiNen("chuanBiIn", [lopVe, tc, 0.2])
        .then((cb) => {
          const c = cv.current;
          if (!c || p !== lan.current) return;
          const px = c.clientWidth * (window.devicePixelRatio || 1);
          c.width = px;
          c.height = (px * bc.khung.h) / bc.khung.w;
          const g = c.getContext("2d")!;
          g.fillStyle = "#fff";
          g.fillRect(0, 0, c.width, c.height);
          veCanvas(g, cb, tc, px);
          datTomTat(cb.canhBao);
          datLoi(null);
        })
        .catch((e) => p === lan.current && datLoi(thongDiepLoi(e)));
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lopVe, kho, ngang, tl, tam, nhan, dang]);

  const datVua = (p: [number, number, number, number], k = kho, n = ngang) => (datTam(giua(p)), datTyLe(String(tyLeVua(p, k, n))));
  const xuat = async () => {
    if (!tc || !pv) return;
    localStorage.setItem(khoaRieng(KHOA), JSON.stringify({ kho, ngang, donVi: kt.donVi, nguoiLap: kt.nguoiLap, nguoiKiem: kt.nguoiKiem } satisfies Nho));
    datLoi(null);
    datDang("Đang dựng bản in…");
    try {
      let anh = null;
      const canhBao: string[] = [];
      let chuGiaiTinh: AnhNenIn["chuGiai"];
      if ((coNen && nenDung) || coLopAnh || lopTinh) {
        // giới hạn 60 triệu điểm ảnh để không vượt bộ nhớ của trình duyệt
        const px = Math.min((bc.khung.w / 25.4) * dpi, Math.sqrt((60e6 * bc.khung.w) / bc.khung.h));
        const k = await dungAnhNen({ nen: coNen ? nenDung : null, lopAnh: duAn.lop.filter((x) => x.anh), he: he!, khung: pv, px, tienDo: datDang, ...(lopTinh ? { veThem: async (k, res, dat) => {
          const co = await veToanTinhIn(lopTinh, k, res, dat, datDang);
          // lớp trên cùng đứng đầu chú giải như trên bản đồ
          chuGiaiTinh = co.reverse().filter((x) => x.loai.length).map(({ l, loai }) => ({ nhom: l.tenNgan ?? l.ten, muc: loai.map((m) => ({ ten: l.bang[m]?.nhan ?? "Khác", loai: l.hinh ?? ("vung" as const), mau: l.bang[m]?.mau ?? l.mauKhac ?? "#9e9e9e", doDuc: doDucLop(l) })).sort((a, b) => a.ten.localeCompare(b.ten, "vi")) }));
        } } : {}) });
        if (k.oLoi === k.soO && k.soO && !coLopAnh && !lopTinh) throw new Error("Không tải được ảnh nền (mất mạng hoặc dịch vụ ảnh chặn). Bỏ chọn ảnh nền rồi xuất lại.");
        if (k.oLoi) canhBao.push(`${k.oLoi}/${k.soO} ô ảnh nền không tải được — chỗ đó để trắng.`);
        anh = { u8: await canvasSangTep(k.canvas, "image/jpeg"), loai: "jpg" as const, ghiNguon: coNen && nenDung ? `${nenDung.ghiNguon}${k.doPhanGiai ? ` · ảnh ${k.doPhanGiai.toFixed(1)} m/điểm` : ""}` : "", ...(chuGiaiTinh ? { chuGiai: chuGiaiTinh } : {}) };
      }
      datDang("Đang ghi PDF…");
      const r = await goiNen("banIn", [lopVe, tc, await docPhongPdf(), anh]);
      const noi = await taiXuong(r.pdf, `${(tieuDe || duAn.ten).replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80)}_${kho}_1-${tl}.pdf`, "application/pdf");
      if (noi) {
        [...canhBao, ...r.canhBao].forEach((s) => bao("canh-bao", s));
        bao("thong-tin", `Đã xuất bản in ${kho} ${soTyLe(tl!)}: ${noi}. Khi in chọn "Kích thước thực" (100 %) để giữ đúng tỷ lệ.`);
        onDong();
      }
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };

  if (!he)
    return (
      <Hop tieuDe="In bản đồ" onDong={onDong} rong={520} chan={<button onClick={onDong}>Đóng</button>}>
        <p>Trang in đúng tỷ lệ cần một hệ phẳng (mét). Chọn <b>Hệ làm việc của dự án</b> là VN-2000 hoặc UTM ở thanh phía trên rồi mở lại.</p>
      </Hop>
    );
  const o = (k: keyof KhungTen, t: string) => <label>{t}<input value={kt[k]} onChange={(e) => datKt({ ...kt, [k]: e.target.value })} data-truong={`in-${k}`} /></label>;
  const f0 = (v: number) => Math.round(v).toLocaleString("vi-VN");
  return (
    <Hop tieuDe="In bản đồ" rong={1080} onDong={() => (dang && huyViecNen(), onDong())}
      chan={<>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}<button onClick={onDong} disabled={!!dang}>Đóng</button><button className="chinh" onClick={() => void xuat()} disabled={!tc || !!dang} data-nut="xuat-ban-in">Xuất PDF</button></>}>
      <div className="ban-in">
        <div className="cot">
          <label>Tên bản đồ<input value={tieuDe} onChange={(e) => datTieuDe(e.target.value)} data-truong="in-tieu-de" /></label>
          <ChonMau<MauIn> loai="banIn" nhan="Mẫu khung in" giaTri={() => ({ kho, ngang, luoi, nhan, chuGiai, coNen, dpi, khungTen: { donVi: kt.donVi, nguoiLap: kt.nguoiLap, nguoiKiem: kt.nguoiKiem, ghiChu: kt.ghiChu } })}
            onAp={(g) => { if (g.kho in KHO_GIAY) datKho(g.kho); datNgang(!!g.ngang); datLuoi(g.luoi ?? ""); datNhan(!!g.nhan); datChuGiai(!!g.chuGiai); datCoNen(!!g.coNen); datDpi(g.dpi || 150); datKt((k) => ({ ...k, ...g.khungTen })); }} />
          <div className="luoi-2">
            <label>Khổ giấy<select value={kho} onChange={(e) => datKho(e.target.value as KhoGiay)} data-truong="in-kho">{Object.keys(KHO_GIAY).map((k) => <option key={k}>{k}</option>)}</select></label>
            <label>Hướng giấy<select value={ngang ? "n" : "d"} onChange={(e) => datNgang(e.target.value === "n")} data-truong="in-huong"><option value="n">Ngang</option><option value="d">Dọc</option></select></label>
            <label>Tỷ lệ 1:<input value={tyLe} onChange={(e) => datTyLe(e.target.value)} list="ds-ty-le" inputMode="numeric" data-truong="in-ty-le" /><datalist id="ds-ty-le">{TY_LE_CHUAN.map((t) => <option key={t} value={t} />)}</datalist></label>
            <label>Lưới tọa độ (m)<input value={luoi} onChange={(e) => datLuoi(e.target.value)} placeholder="tự chọn; 0 = không vẽ" inputMode="decimal" data-truong="in-luoi" /></label>
          </div>
          <div className="hang-nut">
            <button className="nho" onClick={() => pvTat && datVua(pvTat)} disabled={!pvTat} data-nut="in-vua-het">Vừa toàn bộ lớp đang hiện</button>
            <button className="nho" onClick={() => datVua(pvXem)} data-nut="in-theo-man-hinh">Theo khung đang xem</button>
          </div>
          <label className="chk"><input type="checkbox" checked={nhan} onChange={(e) => datNhan(e.target.checked)} /> In nhãn đối tượng</label>
          <label className="chk"><input type="checkbox" checked={chuGiai} onChange={(e) => datChuGiai(e.target.checked)} /> In chú giải</label>
          <label className="chk"><input type="checkbox" checked={coNen && !!nenDung} disabled={!nenDung} onChange={(e) => datCoNen(e.target.checked)} data-truong="in-nen" /> In ảnh nền {nenDung ? `(${nenDung.ten})` : "(đang tắt nền trên bản đồ)"}</label>
          {toanTinh && <label className="chk"><input type="checkbox" checked={coTinh} onChange={(e) => datCoTinh(e.target.checked)} data-truong="in-toan-tinh" /> In bản đồ 75 xã ({toanTinh.length} lớp đang tích)</label>}
          {(coNen || coLopAnh || lopTinh) && <label>Độ nét ảnh nền<select value={dpi} onChange={(e) => datDpi(Number(e.target.value))}><option value={100}>100 điểm/inch</option><option value={150}>150 điểm/inch</option><option value={250}>250 điểm/inch (chậm hơn)</option></select></label>}
          <fieldset>
            <legend>Khung tên (ô để trống không in)</legend>
            {o("donVi", "Đơn vị")}
            {o("duAn", "Dự án")}
            <div className="luoi-2">{o("nguoiLap", "Người lập")}{o("nguoiKiem", "Người kiểm tra")}</div>
            {o("ngay", "Ngày")}
            {o("ghiChu", "Ghi chú")}
          </fieldset>
        </div>
        <div className="cot">
          <canvas ref={cv} className="xem-truoc" style={{ aspectRatio: `${bc.khung.w} / ${bc.khung.h}` }} aria-label="Xem trước phần bản đồ; kéo để dời vị trí" data-xem-truoc
            onPointerDown={(e) => ((e.target as HTMLElement).setPointerCapture(e.pointerId), (keo.current = { x: e.clientX, y: e.clientY, tam }))}
            onPointerUp={(e) => {
              const k = keo.current;
              keo.current = null;
              if (!k || !pv) return;
              const m = (pv[2] - pv[0]) / cv.current!.clientWidth, dx = e.clientX - k.x, dy = e.clientY - k.y;
              if (Math.hypot(dx, dy) > 3) datTam([k.tam[0] - dx * m, k.tam[1] + dy * m]);
            }} />
          <p className="tt">Kéo trên hình để dời vị trí. {pv && <>Khung bản đồ {f0(bc.khung.w)} × {f0(bc.khung.h)} mm = {f0(pv[2] - pv[0])} × {f0(pv[3] - pv[1])} m thực địa, {tenHe(he)}.</>} Tỷ lệ tính trên mặt phẳng chiếu của hệ này.{(coNen || lopTinh) && ` ${[coNen && "Ảnh nền", lopTinh && "Bản đồ 75 xã"].filter(Boolean).join(", ")} không hiện ở hình xem trước.`}{lopTinh && " Bản đồ 75 xã in dạng ảnh; ranh 75 xã không in kèm."}</p>
          {tomTat.map((s) => <p key={s} className="tt">{s}</p>)}
        </div>
      </div>
    </Hop>
  );
}
