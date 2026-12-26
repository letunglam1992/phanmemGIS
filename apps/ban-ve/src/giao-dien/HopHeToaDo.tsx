/**
 * Hệ tọa độ của lớp: (1) KHAI BÁO hệ — chỉ gắn nhãn, không đổi số liệu; (2) CHUYỂN hệ — tạo lớp MỚI ở hệ đích,
 * lớp gốc giữ nguyên. Xem trước tọa độ trước/sau và cảnh báo bất thường trước khi xác nhận.
 */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { useMemo, useState } from "react";
import { hamDoi, kiemTraBatThuong, laHeDiaLy, tenHe, type HeToaDo } from "../loi/he-toa-do";
import { doiHeDoiTuong } from "../loi/phan-tich/chuan-bi";
import { moiToaDo, taoId, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { ChonHe } from "./ChonHe";
import { Hop } from "./Hop";

interface Props {
  lop: LopDuLieu;
  onKhaiBao(he: HeToaDo | null): void;
  onChuyen(lopMoi: LopDuLieu): void;
  onDong(): void;
}

const fmt = (v: number, dia: boolean) => v.toLocaleString("vi-VN", { minimumFractionDigits: dia ? 9 : 3, maximumFractionDigits: dia ? 9 : 3 });

export function HopHeToaDo({ lop, onKhaiBao, onChuyen, onDong }: Props) {
  const [cheDo, datCheDo] = useState<"khai-bao" | "chuyen">(lop.he ? "chuyen" : "khai-bao");
  const [heKhai, datHeKhai] = useState<HeToaDo | null>(lop.he);
  const [heDich, datHeDich] = useState<HeToaDo | null>(null);

  const mau = useMemo(() => {
    const ds: ToaDo[] = [];
    for (const d of lop.doiTuong) {
      for (const t of moiToaDo(d)) {
        ds.push(t);
        if (ds.length >= 8) return ds;
      }
    }
    return ds;
  }, [lop]);

  const heNguon = cheDo === "khai-bao" ? heKhai : lop.he;
  const xem = useMemo(() => {
    if (cheDo !== "chuyen" || !lop.he || !heDich) return null;
    try {
      const f = hamDoi(lop.he, heDich);
      return mau.map((t) => ({ t, s: f(t) }));
    } catch (e) {
      return thongDiepLoi(e);
    }
  }, [cheDo, lop.he, heDich, mau]);
  const batThuong = useMemo(() => {
    const ds: string[] = [];
    const h = cheDo === "khai-bao" ? heKhai : heDich;
    const pts = cheDo === "khai-bao" ? mau : Array.isArray(xem) ? xem.map((x) => x.s) : [];
    if (!h) return ds;
    pts.forEach((t, i) => kiemTraBatThuong(t, h).forEach((c) => ds.push(`Điểm mẫu ${i + 1}: ${c}`)));
    return ds;
  }, [cheDo, heKhai, heDich, mau, xem]);

  const diaNguon = heNguon ? laHeDiaLy(heNguon) : false;
  const diaDich = heDich ? laHeDiaLy(heDich) : false;
  const chuyen = () => {
    const moi: LopDuLieu = {
      ...lop,
      id: taoId("lop"),
      ten: `${lop.ten} → ${tenHe(heDich)}`,
      he: heDich,
      doiTuong: doiHeDoiTuong(lop.doiTuong, lop.he!, heDich!).map((d) => ({ ...d, id: taoId() })),
      canhBao: [`Chuyển từ lớp "${lop.ten}" (${tenHe(lop.he)}) sang ${tenHe(heDich)} lúc ${new Date().toLocaleString("vi-VN")}.`, ...lop.canhBao],
      anh: undefined,
    };
    onChuyen(moi);
  };

  return (
    <Hop tieuDe={`Hệ tọa độ — lớp "${lop.ten}"`} rong={820} onDong={onDong}
      chan={<>
        <button onClick={onDong}>Hủy</button>
        {cheDo === "khai-bao" ? (
          <button className="chinh" onClick={() => onKhaiBao(heKhai)} disabled={JSON.stringify(heKhai) === JSON.stringify(lop.he)} data-nut="khai-bao">Khai báo hệ (không đổi tọa độ)</button>
        ) : (
          <button className="chinh" disabled={!heDich || !Array.isArray(xem)} onClick={chuyen} data-nut="chuyen-he">Tạo lớp mới ở hệ đích</button>
        )}
      </>}>
      <div className="tab-nho">
        <button className={cheDo === "khai-bao" ? "chon" : ""} onClick={() => datCheDo("khai-bao")}>Khai báo hệ của dữ liệu</button>
        <button className={cheDo === "chuyen" ? "chon" : ""} onClick={() => datCheDo("chuyen")} disabled={!lop.he} title={lop.he ? "" : "Khai báo hệ gốc trước"}>Chuyển sang hệ khác</button>
      </div>
      {cheDo === "khai-bao" ? (
        <>
          <p className="tt">Khai báo cho biết số liệu của lớp đang ở hệ nào — <b>tọa độ không thay đổi</b>. Hiện tại: <b>{tenHe(lop.he)}</b>.</p>
          <ChonHe giaTri={heKhai} onDoi={datHeKhai} nhan="Hệ của dữ liệu" mau={mau[0] ?? null} />
        </>
      ) : (
        <>
          <p className="tt">Hệ gốc: <b>{tenHe(lop.he)}</b>. Kết quả là lớp mới; lớp gốc giữ nguyên để đối chiếu. Phép đổi dùng proj4js (chuyển qua WGS-84 bằng 7 tham số đã khai báo của từng hệ; sai số tính toán khứ hồi ~1 mm).</p>
          <ChonHe key="dich" giaTri={heDich} onDoi={datHeDich} choPhepTrong={false} nhan="Hệ đích" />
        </>
      )}
      <table className="bang-nho">
        <thead>
          <tr>
            <th>#</th>
            <th>{diaNguon ? "Kinh độ" : "Đông (Y)"}</th>
            <th>{diaNguon ? "Vĩ độ" : "Bắc (X)"}</th>
            {cheDo === "chuyen" && <><th>{diaDich ? "Kinh độ mới" : "Đông (Y) mới"}</th><th>{diaDich ? "Vĩ độ mới" : "Bắc (X) mới"}</th></>}
          </tr>
        </thead>
        <tbody>
          {mau.map((t, i) => {
            const s = Array.isArray(xem) ? xem[i]?.s : undefined;
            return (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{fmt(t[0], diaNguon)}</td>
                <td>{fmt(t[1], diaNguon)}</td>
                {cheDo === "chuyen" && <><td>{s ? fmt(s[0], diaDich) : "—"}</td><td>{s ? fmt(s[1], diaDich) : "—"}</td></>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {typeof xem === "string" && <div className="loi">{xem}</div>}
      {batThuong.length > 0 && <div className="ds-loi">{batThuong.map((b, i) => <div key={i} className="canh-bao">{b}</div>)}</div>}
    </Hop>
  );
}
