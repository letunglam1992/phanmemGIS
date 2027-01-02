/** Đo tốc độ phần mềm trên chính máy này, với dữ liệu đang mở: kéo, phóng bản đồ, đọc gói, tính toán. Chỉ đọc, không đổi dự án. */
import { useEffect, useRef, useState } from "react";
import { docCaiDat } from "../loi/cai-dat";
import { chuKetQuaDo, tongHopKhung, type KetQuaDoToc } from "../loi/do-toc-do";
import { soDinhCua } from "../loi/hinh-gon";
import type { LopDuLieu } from "../loi/kieu";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { goiDoc } from "../nen/may-nen";
import { taiXuong } from "../tai-xuong";
import type { ApiBanDo } from "./BanDo2D";
import { docCacGoiRung } from "./kho-rung";
import { chuDeCua, lopCuaGoi } from "../loi/rung/goi-du-lieu";
import { Hop } from "./Hop";

function tenDoHoa(): string {
  try {
    const g = document.createElement("canvas").getContext("webgl"), x = g?.getExtension("WEBGL_debug_renderer_info");
    const t = g ? String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : "không có";
    g?.getExtension("WEBGL_lose_context")?.loseContext();
    return t;
  } catch {
    return "không rõ";
  }
}
/** Phép thử cố định, giống nhau trên mọi máy: cộng 20 triệu số lẻ. */
function thuTinh(): number {
  const t = performance.now();
  let s = 0;
  for (let i = 1; i < 20_000_000; i++) s += Math.sqrt(i) % 3;
  return s > 0 ? performance.now() - t : 0;
}
/** Đọc xã nhiều đối tượng nhất của gói lớn nhất đang có trong máy. */
async function thuDocGoi(): Promise<KetQuaDoToc["docGoi"]> {
  let lon: { cd: string; ma: string; so: number; lop: ReturnType<typeof lopCuaGoi> } | null = null;
  for (const g of await docCacGoiRung()) for (const x of g.xa) if (!lon || x.soLo > lon.so) lon = { cd: chuDeCua(g), ma: x.ma, so: x.soLo, lop: lopCuaGoi(g) };
  if (!lon) return null;
  const t = performance.now();
  await goiDoc("giaiXa", [lon.cd, lon.ma, lon.lop.map((l) => ({ l, tienTo: "do" }))]);
  return { ms: performance.now() - t, soDoiTuong: lon.so };
}

export function HopDoTocDo({ banDo, la3d, lop, onDong }: { banDo(): ApiBanDo | null; la3d: boolean; lop: LopDuLieu[]; onDong(): void }) {
  const [buoc, datBuoc] = useState("Đang đo phép tính…");
  const [chu, datChu] = useState("");
  const [bao, datBao] = useState("");
  const [yeu, datYeu] = useState(false);
  const con = useRef(true);
  const do_ = async () => {
    datChu(""), datBao(""), datBuoc("Đang đo phép tính…");
    const nghi = () => new Promise((ok) => setTimeout(ok, 60));
    try {
      await nghi();
      const tinh = thuTinh();
      datBuoc("Đang đọc thử gói bản đồ…");
      const docGoi = await thuDocGoi();
      datBuoc("Đang kéo, phóng thử bản đồ (khoảng 8 giây)…");
      await nghi();
      const k = la3d ? null : await banDo()?.doKhung(3500, () => !con.current);
      if (!con.current) return;
      const hien = lop.filter((l) => l.hien), kq: KetQuaDoToc = {
        phienBan: __PHIEN_BAN__, luc: new Date(), nhan: navigator.hardwareConcurrency || null, ram: (navigator as { deviceMemory?: number }).deviceMemory ?? null, doHoa: tenDoHoa(),
        cuaSo: [innerWidth, innerHeight], tyLeManHinh: devicePixelRatio, mayYeu: docCaiDat().mayYeu,
        soLop: lop.length, lopHien: hien.length, doiTuong: hien.reduce((s, l) => s + l.doiTuong.length, 0), dinh: hien.reduce((s, l) => s + l.doiTuong.reduce((a, d) => a + soDinhCua(d), 0), 0),
        boNho: (performance as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null,
        tinh, docGoi, keo: k ? tongHopKhung(k.keo) : null, phong: k ? tongHopKhung(k.phong) : null, veXong: k?.veXong ?? null,
      };
      datChu(chuKetQuaDo(kq));
      datYeu(!kq.mayYeu && [kq.keo, kq.phong].some((x) => x && x.hinhGiay < 30));
    } catch (e) {
      datBao(`Không đo được: ${thongDiepLoi(e)}`);
    } finally {
      if (con.current) datBuoc("");
    }
  };
  useEffect(() => {
    con.current = true;
    void do_();
    return () => void (con.current = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const luu = async () => {
    try {
      const noi = await taiXuong(new TextEncoder().encode("\uFEFF" + chu), "Do-toc-do-GIS-Son-La.txt", "text/plain;charset=utf-8");
      if (noi) datBao(`Đã lưu: ${noi}`);
    } catch (e) {
      datBao(`Không lưu được: ${thongDiepLoi(e)}`);
    }
  };
  return (
    <Hop tieuDe="Đo tốc độ máy này" rong={620} onDong={onDong}
      chan={<>
        {bao && <span className="tt" role="status" data-kq-do-toc>{bao}</span>}
        <span className="gian" />
        <button onClick={() => void do_()} disabled={!!buoc} data-nut="do-lai">Đo lại</button>
        <button onClick={onDong}>Đóng</button>
        <button className="chinh" onClick={() => void luu()} disabled={!chu} data-nut="do-luu">Lưu tệp kết quả</button>
      </>}>
      {buoc ? <p role="status"><span className="quay" aria-hidden /> {buoc}</p> : chu && <pre className="kq-do-toc" data-do-toc>{chu}</pre>}
      {yeu && !buoc && <p className="canh-bao">Bản đồ dưới 30 hình/giây với dữ liệu đang mở. Nên bật "Chế độ đồ họa nhẹ" trong Cài đặt rồi đo lại để so.</p>}
      <small>Nên bật sẵn các xã hay dùng rồi mới đo. Kết quả chỉ có cấu hình máy, số lượng dữ liệu và thời gian, không có tên dự án, tên lớp, tọa độ. Phần mềm không tự gửi đi đâu.</small>
    </Hop>
  );
}
