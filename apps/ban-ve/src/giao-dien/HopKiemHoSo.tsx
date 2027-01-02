/** Kiểm hồ sơ ranh đất khi mới nhận: kéo cả thư mục vào, chọn phần nào là ranh, ra danh sách nghi vấn và dự thảo công văn. */
import { chuDienTich } from "../loi/cai-dat";
import { useRef, useState } from "react";
import { goiNen, huyViecNen } from "../nen/may-nen";
import { layGdalTrinhDuyet } from "../loi/nhap/gdal-mapinfo";
import { nhapNhomTep, type TepVao } from "../loi/nhap/nhom";
import { heCuaMif } from "../loi/nhap/lop-tu-tep";
import { tachTheoLop } from "../loi/nhap/cad";
import { soVn as so } from "../loi/phan-tich/chi-tieu";
import { khongDau, type O } from "../loi/nhap/bang";
import { docDocx } from "../loi/ho-so/doc-docx";
import { docPdf } from "../loi/ho-so/doc-pdf";
import { kinhTuyenTrongChu, mucTuBang, TEN_NGHI, type KetQuaHoSo, type MucHinh, type VanBanDoc } from "../loi/ho-so/kiem-dau-vao";
import { congVan } from "../loi/ho-so/cong-van";
import { tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { taoId, taoLop, type DoiTuong, type LopDuLieu } from "../loi/kieu";
import { xuatDanhSach } from "../loi/xuat/bao-cao";
import type { MauBaoCao } from "../loi/xuat/mau-so";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { taiXuong } from "../tai-xuong";
import { ChonHe } from "./ChonHe";
import { docMauBaoCao } from "./HopMauBaoCao";
import { taiRanh } from "./ranh-xa";
import { Hop } from "./Hop";

const f = (v: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const duoi = (t: string) => (/\.([a-z0-9]+)$/i.exec(t)?.[1] ?? "").toLowerCase();
const NANG = 300 * 2 ** 20;
type Tep = { ten: string; tep: File };
interface DaDoc { muc: MucHinh[]; vanBan: VanBanDoc[]; hong: { ten: string; loi: string }[]; soTep: number }

/** Mọi tệp trong thư mục kéo vào (kể cả thư mục con). */
async function duyet(e: FileSystemEntry): Promise<Tep[]> {
  if (e.isFile) return [{ ten: e.fullPath.replace(/^\//, ""), tep: await new Promise<File>((ok, loi) => (e as FileSystemFileEntry).file(ok, loi)) }];
  const d = (e as FileSystemDirectoryEntry).createReader(), ra: FileSystemEntry[] = [];
  for (;;) {
    const l = await new Promise<FileSystemEntry[]>((ok, loi) => d.readEntries(ok, loi));
    if (!l.length) break;
    ra.push(...l);
  }
  return (await Promise.all(ra.map(duyet))).flat();
}
const hangChu = (b: O[][]) => b.map((h) => h.filter((o) => o !== null && String(o).trim()).join(" ")).filter(Boolean);

/** [2,3,4,7] → "2-4, 7" */
const chuTrang = (a: number[]) => a.reduce<number[][]>((k, t) => { const c = k[k.length - 1]; if (c && c[1]! + 1 === t) c[1] = t; else k.push([t, t]); return k; }, []).map(([p, q]) => (p === q ? p : `${p}-${q}`)).join(", ");

async function docHoSo(ds: Tep[], bao: (s: string) => void): Promise<DaDoc> {
  const kq: DaDoc = { muc: [], vanBan: [], hong: [], soTep: ds.length }, vao: TepVao[] = [];
  const bang = (tep: string, ten: string, b: O[][]) => { const m = mucTuBang(tep, ten, b); if (m) kq.muc.push(m); };
  for (const { ten, tep } of ds) {
    const d = duoi(ten);
    if (/(^|\/)(~\$|\.|Thumbs\.db$|desktop\.ini$)/i.test(ten)) { kq.soTep--; continue; }
    if (!tep.size) { kq.hong.push({ ten, loi: "Tệp rỗng (0 byte)" }); continue; }
    if (tep.size > NANG) { kq.hong.push({ ten, loi: `Tệp quá lớn để kiểm ở đây (${Math.round(tep.size / 2 ** 20)} MB), mở riêng bằng nút Mở` }); continue; }
    if (d === "doc") { kq.hong.push({ ten, loi: "Tệp Word cũ (.doc), mở bằng Word rồi lưu lại dạng .docx để kiểm" }); continue; }
    const u8 = new Uint8Array(await tep.arrayBuffer());
    if (d === "pdf") {
      try {
        const x = await docPdf(u8, (t, n) => bao(`Đang đọc ${ten}: trang ${t}/${n}…`));
        x.bang.forEach((b) => bang(ten, `trang ${b.trang}${b.nhanDang ? " (chữ máy nhận dạng từ bản chụp, cần đối chiếu từng số)" : ""}`, b.bang));
        if (x.doan.length) kq.vanBan.push({ tep: ten, doan: x.doan });
        if (x.trangAnh.length) kq.hong.push({ ten, loi: `${x.trangAnh.length === x.soTrang ? "PDF là bản chụp, không có chữ để đọc" : `Trang ${chuTrang(x.trangAnh)} là ảnh chụp, không có chữ để đọc`}; nếu có bảng tọa độ thì chụp trang đó và dùng Tọa độ từ ảnh` });
        else if (!x.doan.length) kq.hong.push({ ten, loi: "PDF không có chữ nào đọc được" });
        if (x.boQua) kq.hong.push({ ten, loi: `PDF dài ${x.soTrang} trang, mới đọc ${x.soTrang - x.boQua} trang đầu` });
      } catch (e) {
        kq.hong.push({ ten, loi: thongDiepLoi(e) });
      }
      continue;
    }
    if (d === "docx" || d === "docm") {
      try {
        const x = docDocx(u8);
        x.bang.forEach((b, i) => bang(ten, x.bang.length > 1 ? `Bảng ${i + 1}` : "", b));
        kq.vanBan.push({ tep: ten, doan: [...x.doan, ...x.bang.flatMap(hangChu)] });
      } catch (e) {
        kq.hong.push({ ten, loi: thongDiepLoi(e) });
      }
      continue;
    }
    vao.push({ ten, u8, nguon: tep });
  }
  const r = vao.length ? await nhapNhomTep(vao, layGdalTrinhDuyet, (ten, u8) => goiNen("nhapTep", [ten, u8])) : { ketQua: [], loi: [] };
  kq.hong.push(...r.loi);
  const hinh = (tep: string, ten: string, loai: MucHinh["loai"], he: HeToaDo | null, dt: DoiTuong[]) => { const v = dt.filter((x) => x.loai !== "chu"); if (v.length) kq.muc.push({ id: taoId(), tep, ten, loai, he, ds: v, nghi: [] }); };
  for (const k of r.ketQua) {
    const truoc = kq.muc.length;
    if (k.dang === "bang") {
      k.trang.forEach((t) => bang(k.tenTep, k.trang.length > 1 ? t.ten : "", t.bang));
      kq.vanBan.push({ tep: k.tenTep, doan: k.trang.flatMap((t) => hangChu(t.bang)) });
      continue; // bảng tính không có tọa độ là chuyện thường (dự toán, danh sách): không báo
    }
    if (k.dang === "cad") {
      for (const [l, dt] of tachTheoLop(k.kq.doiTuong)) hinh(k.tenTep, l ? `lớp ${l}` : "", "ban-ve", null, dt);
      const chu = k.kq.doiTuong.filter((d) => d.loai === "chu" && d.nhan).map((d) => d.nhan!);
      if (chu.length) kq.vanBan.push({ tep: k.tenTep, doan: chu });
    } else if (k.dang === "kml") hinh(k.tenTep, "", "gis", WGS84, k.kq.doiTuong);
    else if (k.dang === "mif") for (const l of k.lop) { const d = await goiNen("docLopMif", [l.mif, l.mid, k.lop.length > 1 ? l.tenLop : k.tenTep, undefined]); hinh(k.tenTep, k.lop.length > 1 ? l.tenLop : "", "gis", heCuaMif({ l, r: d }), d.doiTuong); }
    else { kq.hong.push({ ten: k.tenTep, loi: "Tệp ảnh, không kiểm được tọa độ; dùng Tọa độ từ ảnh nếu ảnh chụp bảng tọa độ" }); continue; }
    if (kq.muc.length === truoc) kq.hong.push({ ten: k.tenTep, loi: "Không có đường, vùng hay điểm nào trong tệp" });
  }
  return kq;
}
/** Đoán phần nào là ranh để tích sẵn: bảng tọa độ, KML, Shapefile; bản vẽ thì lớp có chữ "ranh", không có thì lớp ít vùng khép kín. */
function tichSan(muc: MucHinh[]): Set<string> {
  const s = new Set(muc.filter((m) => m.loai !== "ban-ve").map((m) => m.id));
  for (const tep of new Set(muc.filter((m) => m.loai === "ban-ve").map((m) => m.tep))) {
    const c = muc.filter((m) => m.tep === tep), ranh = c.filter((m) => /ranh|boundary/.test(khongDau(m.ten))), dong = c.filter((m) => m.ds.length <= 50 && m.ds.some((d) => d.loai === "vung" || (d.loai === "duong" && d.toaDo.length > 3)));
    for (const m of c.length === 1 ? c : ranh.length ? ranh : dong) s.add(m.id);
  }
  return s;
}

export function HopKiemHoSo({ heDuAn, thuTuLop, bao, onThemLop, onDong }: { heDuAn: HeToaDo | null; thuTuLop: number; bao(muc: "thong-tin" | "canh-bao" | "loi", s: string): void; onThemLop(ds: LopDuLieu[], moTa: string, idPhong?: string): void; onDong(): void }) {
  const [doc, datDoc] = useState<DaDoc | null>(null);
  const [tich, datTich] = useState<Set<string>>(new Set());
  const [he, datHe] = useState<HeToaDo | null>(heDuAn);
  const [xa, datXa] = useState("");
  const [dt, datDt] = useState("");
  const [lech, datLech] = useState("1");
  const [dsXa, datDsXa] = useState<string[]>([]);
  const [kq, datKq] = useState<KetQuaHoSo | null>(null);
  const [dua, datDua] = useState<Set<number>>(new Set());
  const [cv, datCv] = useState<{ mau: MauBaoCao; kinhGui: string; tenHoSo: string; vanBanNop: string } | null>(null);
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const oTep = useRef<HTMLInputElement>(null), oThuMuc = useRef<HTMLInputElement>(null);

  const ktt = [...new Set((doc?.vanBan ?? []).flatMap((v) => v.doan.flatMap(kinhTuyenTrongChu)))];
  const chay = async (chu: string, viec: () => Promise<void>) => {
    datLoi(null), datDang(chu);
    try {
      await viec();
    } catch (e) {
      datLoi(thongDiepLoi(e));
    } finally {
      datDang(null);
    }
  };
  const nap = (goc: Tep[]) => void (goc.length && chay(`Đang đọc ${goc.length} tệp…`, async () => {
    // cả hồ sơ nằm trong một thư mục: tên thư mục đó không cần lặp lại ở mọi tệp
    const chung = goc[0]!.ten.split("/")[0]!, bo = goc.every((x) => x.ten.startsWith(`${chung}/`)), ds = bo ? goc.map((x) => ({ ...x, ten: x.ten.slice(chung.length + 1) })) : goc;
    datDsXa((await taiRanh()).map((x) => x.ten).sort((a, b) => a.localeCompare(b, "vi")));
    const d = await docHoSo(ds, datDang);
    datDoc(d), datTich(tichSan(d.muc)), datKq(null);
  }));
  const tuO = (l: FileList | null) => nap([...(l ?? [])].map((t) => ({ ten: t.webkitRelativePath || t.name, tep: t })));
  const kiem = () => void chay("Đang kiểm tra hồ sơ…", async () => {
    const g = so(dt), l = so(lech);
    if (dt.trim() && !(g! > 0)) throw new Error("Diện tích ghi trong hồ sơ phải là số dương, tính bằng m².");
    if (l === null || l < 0) throw new Error("Mức chênh diện tích phải là số không âm.");
    const ranh = (await taiRanh()).map((x) => ({ ma: String(x.stt), ten: x.ten, vung: x.vung }));
    const r = await goiNen("kiemHoSo", [doc!.muc.filter((m) => tich.has(m.id)), doc!.vanBan, doc!.hong, { he, xa: xa || null, dtGhi: g, lechDt: l }, ranh]);
    datKq(r), datDua(new Set(r.nghi.flatMap((n, i) => (n.muc === "lam-ro" ? [i] : []))));
  });
  const xuatExcel = () => void chay("Đang ghi tệp Excel…", async () => {
    const u8 = await xuatDanhSach({
      tieuDe: "KẾT QUẢ KIỂM TRA HỒ SƠ RANH ĐẤT", trang: "Nghi vấn",
      moTa: [`${doc!.soTep} tệp. Hệ khai: ${he ? tenHe(he) : "chưa khai"}. Địa bàn khai: ${xa || "chưa khai xã, đối chiếu toàn tỉnh"}. Chênh diện tích cho phép ${lech} m².`, "Các mục dưới đây là nghi vấn do phần mềm phát hiện trên bản sao, cán bộ kiểm tra lại trước khi kết luận. Số liệu hồ sơ không bị sửa."],
      cot: [{ ten: "Mức", rong: 12 }, { ten: "Loại nghi vấn", rong: 28 }, { ten: "Tệp", rong: 34 }, { ten: "Nội dung", rong: 80 }, { ten: "Đề nghị", rong: 60 }],
      dong: kq!.nghi.map((n) => [n.muc === "lam-ro" ? "Cần làm rõ" : "Lưu ý", TEN_NGHI[n.ma], n.tep, n.noiDung, n.yeuCau]),
    });
    const noi = await taiXuong(u8, "Kiem-tra-ho-so.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    if (noi) bao("thong-tin", `Đã xuất danh sách nghi vấn: ${noi}`);
  });
  const xuatCv = () => void chay("Đang soạn công văn…", async () => {
    const noi = await taiXuong(congVan(kq!.nghi.filter((_, i) => dua.has(i)), { ...cv!, kyHieu: "SNNMT-KHTC" }, new Date()), "Du-thao-cong-van-bo-sung-ho-so.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    if (noi) bao("thong-tin", `Đã soạn dự thảo công văn, các chỗ "………" cần điền trước khi trình: ${noi}`), datCv(null);
  });
  const len = () => {
    const ds = kq!.lop.map((l, i) => { const x = taoLop(l.ten, "ve", l.he, l.ds, thuTuLop + i); x.canhBao = ["Đọc từ hồ sơ khi kiểm đầu vào.", ...(l.he ? [] : ["Chưa khai báo hệ tọa độ: lớp chưa hiển thị trên ảnh vệ tinh."])]; return x; });
    onThemLop(ds, `Đưa ${ds.length} ranh trong hồ sơ lên bản đồ`, ds.find((l) => l.he)?.id), onDong();
  };
  const bat = <T,>(s: Set<T>, k: T, b: boolean) => { const n = new Set(s); if (b) n.add(k); else n.delete(k); return n; };
  const chanChung = <>{loi && <span className="loi">{loi}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}</>;
  const dong = () => (dang && huyViecNen(), onDong());

  if (cv) {
    const o = (k: "kinhGui" | "tenHoSo" | "vanBanNop", nhan: string, goiY: string) => <label>{nhan}<input value={cv[k]} placeholder={goiY} onChange={(e) => datCv({ ...cv, [k]: e.target.value })} data-truong={`cv-${k}`} /></label>;
    return (
      <Hop tieuDe="Soạn công văn yêu cầu bổ sung" rong={680} onDong={() => datCv(null)} chan={<>{chanChung}<button onClick={() => datCv(null)} disabled={!!dang}>Quay lại</button><button className="chinh" onClick={xuatCv} disabled={!!dang} data-nut="cv-xuat">Tạo tệp Word</button></>}>
        <p className="tt">Công văn gồm {dua.size} nội dung đã tích. Ô để trống thì trong văn bản có dấu "………" để điền sau. Phần mềm không tự ghi số, ngày, thời hạn, căn cứ pháp lý.</p>
        {o("kinhGui", "Kính gửi", "Tên chủ đầu tư, đơn vị nộp hồ sơ")}
        {o("tenHoSo", "Tên dự án, khu đất", "Dự án …")}
        {o("vanBanNop", "Văn bản nộp hồ sơ", "Văn bản số … ngày … của …")}
      </Hop>
    );
  }
  if (kq) return (
    <Hop tieuDe="Kết quả kiểm hồ sơ" rong={1060} onDong={dong}
      chan={<>{chanChung}<button onClick={() => datKq(null)} disabled={!!dang}>Kiểm lại</button><button onClick={len} disabled={!!dang || !kq.lop.length} data-nut="hs-len">Đưa ranh lên bản đồ</button><button onClick={xuatExcel} disabled={!!dang || !kq.nghi.length} data-nut="hs-excel">Xuất Excel</button><button className="chinh" onClick={() => datCv({ mau: docMauBaoCao(), kinhGui: "", tenHoSo: "", vanBanNop: "" })} disabled={!!dang || !dua.size} data-nut="hs-cong-van">Soạn công văn ({dua.size})…</button></>}>
      <div data-kq-ho-so={kq.nghi.length}>
        <p>{kq.nghi.length ? <><b>{kq.nghi.filter((n) => n.muc === "lam-ro").length}</b> nội dung cần làm rõ, {kq.nghi.filter((n) => n.muc !== "lam-ro").length} lưu ý.</> : <b>Không thấy nghi vấn nào trong các mục phần mềm kiểm được.</b>} <span className="tt">Đây là nghi vấn để kiểm tra lại, số liệu hồ sơ giữ nguyên.</span></p>
        <table className="bang"><thead><tr><th>Ranh đã kiểm</th><th>Hệ dùng để kiểm</th><th className="phai">Số vùng</th><th className="phai">Diện tích tính (m²)</th><th>Nằm ở</th></tr></thead>
          <tbody>{kq.muc.map((m) => <tr key={m.id}><td>{m.tep}{m.ten ? ` · ${m.ten}` : ""}</td><td>{m.he}</td><td className="phai">{m.soVung || ""}</td><td className="phai">{m.dienTich === null ? "" : chuDienTich(m.dienTich)}</td><td>{m.viTri}</td></tr>)}</tbody></table>
        {kq.dtTrongVanBan.length > 0 && <p className="tt">Diện tích đọc được trong văn bản: {[...new Set(kq.dtTrongVanBan.map((x) => x.chu))].slice(0, 15).join("; ")}.</p>}
        {kq.nghi.length > 0 && <table className="bang bang-nghi"><thead><tr><th>Đưa vào công văn</th><th>Loại</th><th>Tệp</th><th>Nội dung</th></tr></thead>
          <tbody>{kq.nghi.map((n, i) => <tr key={i} data-nghi={n.ma}><td><input type="checkbox" checked={dua.has(i)} aria-label={`Đưa vào công văn: ${TEN_NGHI[n.ma]}, ${n.tep}`} onChange={(e) => datDua(bat(dua, i, e.target.checked))} /></td><td><span className={`muc ${n.muc === "lam-ro" ? "cao" : "thap"}`}>{TEN_NGHI[n.ma]}</span></td><td>{n.tep}</td><td>{n.noiDung}</td></tr>)}</tbody></table>}
      </div>
    </Hop>
  );
  return (
    <Hop tieuDe="Kiểm hồ sơ đầu vào" rong={900} onDong={dong}
      chan={<>{chanChung}<button onClick={dong}>Đóng</button>{doc && <button className="chinh" onClick={kiem} disabled={!!dang || (!tich.size && !doc.hong.length)} data-nut="hs-kiem">Kiểm tra</button>}</>}>
      <input ref={oTep} type="file" multiple hidden data-tep="ho-so" onChange={(e) => { tuO(e.target.files); e.target.value = ""; }} />
      <input ref={oThuMuc} type="file" multiple hidden data-tep="ho-so-thu-muc" {...{ webkitdirectory: "" }} onChange={(e) => { tuO(e.target.files); e.target.value = ""; }} />
      <div className="tha-ho-so" onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
        e.preventDefault(), e.stopPropagation();
        const m = [...e.dataTransfer.items].flatMap((x) => x.webkitGetAsEntry?.() ?? []), t = [...e.dataTransfer.files];
        if (m.length) void Promise.all(m.map(duyet)).then((x) => nap(x.flat())).catch((x) => datLoi(thongDiepLoi(x)));
        else nap(t.map((x) => ({ ten: x.name, tep: x })));
      }}>
        <b>{doc ? `Đã đọc ${doc.soTep} tệp` : "Kéo cả thư mục hồ sơ vào đây"}</b>
        <span className="tt">Bảng tọa độ Excel, Word, PDF có chữ, CSV; bản vẽ DGN, DWG, DXF; KML; Shapefile, MapInfo. Tệp chỉ được đọc trên máy này, không gửi đi đâu.</span>
        <span className="hang-nut"><button onClick={() => oThuMuc.current?.click()} disabled={!!dang}>Chọn thư mục…</button><button onClick={() => oTep.current?.click()} disabled={!!dang}>Chọn tệp…</button></span>
      </div>
      {doc && <>
        <fieldset>
          <legend>Phần nào là ranh khu đất</legend>
          {!doc.muc.length && <p className="tt">Không thấy bảng tọa độ hay hình ranh nào trong các tệp.</p>}
          <div className="ds-chon">{doc.muc.map((m) => <label key={m.id} className="chk" data-muc-hs={`${m.tep}|${m.ten}`}><input type="checkbox" checked={tich.has(m.id)} onChange={(e) => datTich(bat(tich, m.id, e.target.checked))} /> {m.tep}{m.ten ? ` · ${m.ten}` : ""} <small className="tt">({m.ds.length} đối tượng{m.he ? `, ${tenHe(m.he)}` : ""})</small></label>)}</div>
          {doc.hong.length > 0 && <details open><summary>{doc.hong.length} tệp chưa đọc được hết</summary>{doc.hong.map((h) => <p key={h.ten} className="tt">{h.ten}: {h.loi}</p>)}</details>}
        </fieldset>
        <div className="luoi-2">
          <fieldset><legend>Hệ tọa độ ghi trong hồ sơ</legend><ChonHe giaTri={he} onDoi={datHe} nhan="Hệ tọa độ" /><small className="tt">Dùng cho bảng và bản vẽ không tự ghi hệ. Hồ sơ không ghi thì để chưa khai báo.</small>{ktt.length > 0 && <p className="tt" data-ktt-doc>Văn bản trong hồ sơ ghi kinh tuyến trục: <b>{ktt.map((k) => `${Math.floor(k)}°${String(Math.round((k % 1) * 60)).padStart(2, "0")}'`).join(", ")}</b>.</p>}</fieldset>
          <fieldset><legend>Thông tin khai trong hồ sơ</legend>
            <label>Xã, phường<select value={xa} onChange={(e) => datXa(e.target.value)} data-truong="hs-xa"><option value="">Chưa rõ, đối chiếu toàn tỉnh</option>{dsXa.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label>Diện tích ghi trong hồ sơ (m²)<input inputMode="decimal" value={dt} onChange={(e) => datDt(e.target.value)} placeholder="Để trống: lấy các số đọc được trong thuyết minh" data-truong="hs-dt" />{so(dt)! > 0 && <small className="tt">= {so(dt)!.toLocaleString("vi-VN")} m² ({f(so(dt)! / 1e4)} ha)</small>}</label>
            <label>Bỏ qua chênh lệch diện tích đến (m²)<input inputMode="decimal" value={lech} onChange={(e) => datLech(e.target.value)} data-truong="hs-lech" /></label>
            <small className="tt">Mức chênh do anh/chị quyết định; số điền sẵn chỉ là giá trị khởi đầu, không phải quy định.</small>
          </fieldset>
        </div>
      </>}
    </Hop>
  );
}
