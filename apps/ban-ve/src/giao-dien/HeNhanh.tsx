/** Chọn nhanh hệ tọa độ: dãy nút dùng trong mọi hộp khai hệ, menu của ô "Hệ làm việc", dòng nhắc trên bản đồ. */
import { useEffect, useMemo, useState } from "react";
import { laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { cungHe, dsHeNhanh, HE_SON_LA, thuHe } from "../loi/he-nhanh";
import type { ToaDo } from "../loi/kieu";
import { MenuChuot, MucMenu } from "./MenuChuot";
import { taiRanh, type Ranh } from "./ranh-xa";

const ten = (h: HeToaDo) => `${tenHe(h)}${cungHe(h, HE_SON_LA) ? " (Sơn La)" : ""}`;
const TITLE_SL = "Kinh tuyến trục 104° của Sơn La: Thông tư 973/2001/TT-TCĐC; múi 3° của bản đồ địa chính";

/** Ghi "rơi vào xã nào" cho từng hệ, theo một điểm của số liệu. */
export function useThuHe(mau: ToaDo[]): (h: HeToaDo) => { chu: string; hop: boolean } | null {
  const [ranh, datRanh] = useState<Ranh[] | null>(null);
  const co = mau.length > 0;
  useEffect(() => { if (co) taiRanh().then(datRanh, () => {}); }, [co]);
  return (h) => {
    if (!co || !ranh) return null;
    const k = mau.map((d) => thuHe(h, d, ranh)), xa = new Set(k.map((x) => (x.hop ? x.xa : null)));
    if (k.some((x) => !x.hop)) return { chu: "không khớp số liệu", hop: false };
    if (xa.has(null)) return { chu: "ngoài ranh 75 xã Sơn La", hop: false };
    return { chu: xa.size === 1 ? `rơi vào ${[...xa][0]}` : `rơi vào ${xa.size} xã của Sơn La`, hop: true };
  };
}

export function DayHeNhanh({ giaTri, dau, mau, onChon }: { giaTri: HeToaDo | null; dau?: (HeToaDo | null)[]; mau?: ToaDo | null; onChon(h: HeToaDo): void }) {
  const dia = !!mau && Math.abs(mau[0]) <= 180 && Math.abs(mau[1]) <= 90;
  // danh sách giữ nguyên thứ tự khi bấm, chỉ lập lại khi số liệu đổi
  const ds = useMemo(() => dsHeNhanh([dia ? WGS84 : null, ...(dau ?? [])], undefined, 4), [dia]); // eslint-disable-line react-hooks/exhaustive-deps
  const thu = useThuHe(mau ? [mau] : []);
  return (
    <div className="he-nhanh" data-khung="he-nhanh">
      <small>Chọn nhanh</small>
      {ds.map((h) => {
        const v = thu(h);
        return (
          <button key={tenHe(h)} type="button" className={cungHe(h, giaTri) ? "chon" : ""} aria-pressed={cungHe(h, giaTri)} onClick={() => onChon(h)} title={cungHe(h, HE_SON_LA) ? TITLE_SL : undefined} data-he-nhanh>
            <b>{ten(h)}</b>{v && <small className={v.hop ? "" : "canh-bao"}>{v.chu}</small>}
          </button>
        );
      })}
      {mau && <small className="ghi">Đối chiếu bằng một điểm của số liệu. Sai xã thường do sai kinh tuyến trục.</small>}
    </div>
  );
}

const NhoLai = ({ nho, onNho, macDinh }: { nho: boolean; onNho(b: boolean): void; macDinh: HeToaDo | null }) => (
  <label className="chk" title={macDinh ? `Dự án mới đang dùng ${tenHe(macDinh)}` : "Dự án mới sẽ có sẵn hệ này, đổi được trong Cài đặt"}>
    <input type="checkbox" checked={nho} onChange={(e) => onNho(e.target.checked)} data-truong="he-nho" /> {macDinh ? "Đổi luôn hệ cho các dự án sau" : "Dùng cho cả các dự án sau"}
  </label>
);

interface Chung { he: HeToaDo | null; macDinh: HeToaDo | null; /** hệ của các lớp trong dự án */ heLop: (HeToaDo | null)[]; onChon(h: HeToaDo, nho: boolean): void; onKhac(): void; onDong(): void }
/** Bấm ô "Hệ làm việc": một lần bấm là xong. */
export function MenuHe({ x, y, he, macDinh, heLop, onChon, onKhac, onDong }: Chung & { x: number; y: number }) {
  const [nho, datNho] = useState(!macDinh);
  return (
    <MenuChuot x={x} y={y} ma="he-lam-viec" ten="Hệ làm việc của dự án: đo, vẽ, hiện X Y, so các lớp" onDong={onDong}>
      {dsHeNhanh([he, macDinh, ...heLop].filter((h) => h && !laHeDiaLy(h))).map((h, i) => (
        <MucMenu key={tenHe(h)} ma={`he-${i}`} chu={ten(h)} phim={cungHe(h, he) ? "đang dùng" : undefined} onBam={() => onChon(h, nho)} />
      ))}
      <hr />
      <MucMenu ma="he-khac" chu="Hệ khác, tham số riêng…" onBam={onKhac} />
      <hr />
      <NhoLai nho={nho} onNho={datNho} macDinh={macDinh} />
    </MenuChuot>
  );
}

/** Dòng nhắc trên bản đồ khi dự án đang có việc mà chưa có hệ làm việc. */
export function NhacHe({ dangVe, macDinh, heLop, onChon, onKhac, onDong }: Omit<Chung, "he"> & { dangVe: boolean }) {
  const [nho, datNho] = useState(!macDinh);
  return (
    <div className="nhac-dong" data-khung="nhac-he-lam-viec">
      <span>{dangVe ? "Chưa có hệ làm việc, hình vẽ sẽ lưu ở kinh, vĩ độ. Chọn:" : "Dự án chưa có hệ làm việc. Chọn:"}</span>
      {dsHeNhanh([macDinh, ...heLop].filter((h) => h && !laHeDiaLy(h)), undefined, 2).map((h) => <button key={tenHe(h)} className="nho dam" onClick={() => onChon(h, nho)} data-nut="nhac-chon-he">{ten(h)}</button>)}
      <button className="nho" onClick={onKhac} data-nut="nhac-he-khac">Hệ khác…</button>
      <NhoLai nho={nho} onNho={datNho} macDinh={macDinh} />
      <button className="nho" onClick={onDong} title="Để sau" aria-label="Để sau" data-nut="nhac-he-dong">×</button>
    </div>
  );
}

/** Các lớp chưa khai hệ: khai cả loạt bằng một lần bấm, có ghi vị trí để đối chiếu trước. */
export function NhacLop({ so, mau, dau, onKhai, onTung }: { so: number; /** mỗi lớp khai nhanh được một điểm; hệ phải khớp với mọi lớp */ mau: ToaDo[]; dau: (HeToaDo | null)[]; onKhai(h: HeToaDo): void; onTung(): void }) {
  const thu = useThuHe(mau), dia = mau.length > 0 && mau.every((d) => Math.abs(d[0]) <= 180 && Math.abs(d[1]) <= 90);
  // chỉ đưa lên hệ mà điểm mẫu rơi đúng vào Sơn La; không có thì mở hộp khai từng lớp
  const ds = mau.length ? dsHeNhanh([dia ? WGS84 : null, ...dau]).flatMap((h) => { const v = thu(h); return v?.hop ? [{ h, chu: v.chu }] : []; }).slice(0, 2) : [];
  return (
    <div className="nhac-dong" data-khung="nhac-lop-chua-he">
      <span>{so} lớp chưa khai báo hệ tọa độ nên chưa hiện trên ảnh vệ tinh.</span>
      {ds.map(({ h, chu }) => <button key={tenHe(h)} className="nho dam" onClick={() => onKhai(h)} title="Chỉ ghi nhận hệ của số liệu, không đổi tọa độ. Hoàn tác được." data-nut="khai-nhanh">{mau.length > 1 ? `Khai cả ${mau.length} lớp: ` : "Khai: "}{ten(h)}, {chu}</button>)}
      <button className="nho" onClick={onTung} data-nut="khai-tung-lop">{ds.length ? "Hệ khác…" : "Khai báo ngay"}</button>
    </div>
  );
}
