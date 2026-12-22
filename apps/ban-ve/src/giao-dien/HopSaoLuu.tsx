/** Hộp sao lưu và khôi phục (chuyển máy). Khôi phục mở được cả ở màn hình đăng nhập. */
import { useEffect, useState } from "react";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { chuDeCua, type ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { nguonTuBlob } from "../loi/zip-doan";
import { Hop } from "./Hop";
import { docCacGoiRung } from "./kho-rung";
import { khoiPhucSaoLuu, moSaoLuu, saoLuu, type ChonKhoiPhuc, type TepSaoLuu } from "./sao-luu";

const ngay = (s: string) => new Date(s).toLocaleString("vi-VN");
const mb = (n: number) => `${(n / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: n < 1e7 ? 1 : 0 })} MB`;
const tenGoi = (g: ChiMucGoiRung) => g.tenChuDe ?? "Bản đồ rừng (3 loại rừng, hiện trạng)";

export function HopSaoLuu({ daVao, chuaLuu, onDong, onXong }: { daVao: boolean; /** dự án đang mở có thay đổi chưa lưu ra tệp */ chuaLuu?: boolean; onDong(): void; /** khôi phục xong; `ten`: tên đăng nhập */ onXong(ten: string): void }) {
  const [goi, datGoi] = useState<ChiMucGoiRung[]>([]);
  const [bo, datBo] = useState<Record<string, boolean>>({});
  const [khoaAi, datKhoaAi] = useState(false);
  const [dang, datDang] = useState<string | null>(null);
  const [bao, datBao] = useState<{ loi: boolean; s: string } | null>(null);
  const [tep, datTep] = useState<TepSaoLuu | null>(null);
  const [chon, datChon] = useState<ChonKhoiPhuc>({ caiDat: true, duAn: true, danhMuc: true, goi: [] });
  const [xong, datXong] = useState<{ ten: string; ds: string[] } | null>(null);
  useEffect(() => void docCacGoiRung().then(datGoi).catch(() => {}), []);
  const lam = async (f: () => Promise<void>) => {
    datBao(null);
    datDang("Đang chuẩn bị…");
    try {
      await f();
    } catch (e) {
      datBao({ loi: true, s: thongDiepLoi(e) });
    } finally {
      datDang(null);
    }
  };
  const ghi = () => lam(async () => {
    const noi = await saoLuu({ goi: goi.map(chuDeCua).filter((c) => !bo[c]), khoaAi }, datDang);
    if (noi) datBao({ loi: false, s: `Đã sao lưu: ${noi}` });
  });
  const moTep = (f: File) => lam(async () => {
    const t = await moSaoLuu(nguonTuBlob(f));
    const cu = new Map(goi.map((g) => [chuDeCua(g), g.ngayTao]));
    // gói trong máy mới hơn hoặc bằng thì không tích sẵn
    datChon({ caiDat: true, duAn: t.cm.duAn.length > 0, danhMuc: t.cm.soDanhMuc > 0, goi: t.cm.goi.filter((g) => !(cu.get(g.chuDe)! >= g.ngayTao)).map((g) => g.chuDe) });
    datTep(t);
  });
  const khoiPhuc = () => lam(async () => {
    if (daVao && (chon.duAn || chon.caiDat) && !window.confirm(`Khôi phục sẽ thay ${[chon.caiDat && "cài đặt", chon.duAn && "các dự án tự lưu"].filter(Boolean).join(" và ")} của tài khoản đang dùng bằng bản trong tệp.${chuaLuu ? " Dự án đang mở có thay đổi CHƯA LƯU ra tệp và sẽ mất." : ""} Tiếp tục?`)) return;
    const r = await khoiPhucSaoLuu(tep!, chon, datDang);
    datXong({ ten: r.tk.ten, ds: r.xong });
  });
  const dong = () => dang || onDong();
  const chanBao = <>{bao && <span className={bao.loi ? "loi" : "tt"} role="status" data-bao-sl>{bao.s}</span>}{dang && <span className="tt"><span className="quay" aria-hidden /> {dang}</span>}</>;

  if (xong)
    return (
      <Hop tieuDe="Đã khôi phục" rong={560} onDong={() => onXong(xong.ten)} chan={<button className="chinh" onClick={() => onXong(xong.ten)} data-nut="kp-xong">{daVao ? "Mở lại phần mềm" : "Về màn hình đăng nhập"}</button>}>
        <p>Đã đưa vào máy: {xong.ds.join(", ") || "không có gì"}.</p>
        {!daVao && <p>Đăng nhập bằng tên <b>{xong.ten}</b> và mật khẩu đang dùng ở máy cũ.</p>}
      </Hop>
    );
  if (tep) {
    const { cm } = tep, o = (k: "caiDat" | "duAn" | "danhMuc", nhan: string, co: boolean) => <label className="chk"><input type="checkbox" checked={chon[k] && co} disabled={!co || !!dang} onChange={(e) => datChon({ ...chon, [k]: e.target.checked })} data-truong={`kp-${k}`} /> {nhan}</label>;
    return (
      <Hop tieuDe="Khôi phục từ tệp sao lưu" rong={620} onDong={dong} chan={<>{chanBao}<button onClick={() => (datTep(null), datBao(null))} disabled={!!dang}>Chọn tệp khác</button><button className="chinh" onClick={() => void khoiPhuc()} disabled={!!dang} data-nut="kp-chay">Khôi phục</button></>}>
        <p>Tài khoản <b>{cm.taiKhoan.hoTen}</b> ({cm.taiKhoan.ten}), sao lưu lúc {ngay(cm.luc)}, phiên bản {cm.phanMem}.</p>
        <p className="tt">{daVao ? "Dữ liệu được đưa vào tài khoản đang dùng. Tên đăng nhập và mật khẩu không đổi." : "Máy này sẽ có tài khoản như trên, dùng đúng mật khẩu ở máy cũ."}</p>
        <fieldset>
          <legend>Đưa vào máy này</legend>
          {o("caiDat", `Cài đặt${cm.coKhoaAi ? ", kể cả khóa AI" : ""}`, true)}
          {o("duAn", cm.duAn.length ? `Dự án tự lưu: ${cm.duAn.map((d) => `"${d.ten}" (${d.soLop} lớp)`).join(", ")}` : "Dự án tự lưu: không có", !!cm.duAn.length)}
          {o("danhMuc", `Danh mục dự án: ${cm.soDanhMuc}${daVao && cm.soDanhMuc ? ", gộp với danh mục đang có" : ""}`, !!cm.soDanhMuc)}
          {cm.goi.map((g) => { const cu = goi.find((x) => chuDeCua(x) === g.chuDe); return <label key={g.chuDe} className="chk"><input type="checkbox" checked={chon.goi.includes(g.chuDe)} disabled={!!dang} onChange={(e) => datChon({ ...chon, goi: e.target.checked ? [...chon.goi, g.chuDe] : chon.goi.filter((x) => x !== g.chuDe) })} data-goi-kp={g.chuDe} /> Gói {g.ten} ({mb(g.co)}, lập {ngay(g.ngayTao).split(" ").pop()}){cu && <small className="tt"> — máy đã có gói lập {ngay(cu.ngayTao).split(" ").pop()}</small>}</label>; })}
        </fieldset>
      </Hop>
    );
  }
  const oTep = (
    <label className="nut-tep">Chọn tệp sao lưu…<input type="file" accept=".gisluu" disabled={!!dang} onChange={(e) => (e.target.files?.[0] && void moTep(e.target.files[0]), (e.target.value = ""))} data-truong="kp-tep" /></label>
  );
  return (
    <Hop tieuDe={daVao ? "Sao lưu, chuyển máy" : "Khôi phục từ tệp sao lưu"} rong={620} onDong={dong} chan={<>{chanBao}<button onClick={dong} disabled={!!dang}>Đóng</button>{daVao && <button className="chinh" onClick={() => void ghi()} disabled={!!dang} data-nut="sl-chay">Sao lưu ra tệp</button>}</>}>
      {daVao && <fieldset>
        <legend>Sao lưu</legend>
        <p className="tt">Một tệp gồm tài khoản đang dùng, cài đặt, danh mục dự án và hai dự án làm gần nhất. Dự án đã lưu thành tệp .bvtd thì chép riêng các tệp đó.</p>
        {goi.map((g) => <label key={chuDeCua(g)} className="chk"><input type="checkbox" checked={!bo[chuDeCua(g)]} disabled={!!dang} onChange={(e) => datBo({ ...bo, [chuDeCua(g)]: !e.target.checked })} data-goi-sl={chuDeCua(g)} /> Kèm gói {tenGoi(g)}</label>)}
        {goi.length > 0 && <small>Kèm đủ gói rừng thì tệp nặng vài trăm MB. Đã có sẵn tệp .gpmbrung thì có thể bỏ tích.</small>}
        <label className="chk"><input type="checkbox" checked={khoaAi} disabled={!!dang} onChange={(e) => datKhoaAi(e.target.checked)} data-truong="sl-khoa-ai" /> Kèm khóa AI (Gemini, Cloudflare) đã nhập</label>
        {khoaAi && <small className="canh-bao">Người có tệp này sẽ dùng được khóa AI của bạn. Cất tệp như cất mật khẩu.</small>}
      </fieldset>}
      <fieldset>
        <legend>Khôi phục</legend>
        <p className="tt">{daVao ? "Lấy lại dữ liệu từ tệp .gisluu vào tài khoản đang dùng." : "Dùng khi chuyển sang máy mới: chọn tệp .gisluu đã sao lưu ở máy cũ."}</p>
        <div>{oTep}</div>
      </fieldset>
    </Hop>
  );
}
