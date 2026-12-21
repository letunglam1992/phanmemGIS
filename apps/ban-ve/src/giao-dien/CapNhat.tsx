/**
 * Cập nhật phần mềm (chỉ bản cài): khi mở phần mềm tự hỏi `latest.json` trên GitHub Releases; có bản mới thì hiện nút
 * "Cập nhật phần mềm" ở thanh trạng thái. Bấm vào: xem nội dung thay đổi → "Cập nhật ngay" (tải, kiểm chữ ký, cài đè, mở lại).
 * Không gửi dữ liệu dự án; lỗi mạng khi tự kiểm tra thì bỏ qua (không làm phiền).
 */
import { useEffect, useState } from "react";
import { Hop } from "./Hop";
import { laBanCai } from "../tai-xuong";

type KetQua = { san_sang: boolean; hien_tai: string; ban_moi: { phien_ban: string; ngay?: string | null; ghi_chu?: string | null } | null };

async function goi<T>(lenh: string): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(lenh);
}

export function CapNhat() {
  const [kq, datKq] = useState<KetQua | null>(null);
  const [mo, datMo] = useState(false);
  const [dang, datDang] = useState<string | null>(null);
  const [loi, datLoi] = useState<string | null>(null);

  const kiemTra = async (imLang: boolean) => {
    if (!laBanCai()) return;
    if (!imLang) (datDang("Đang kiểm tra bản mới…"), datLoi(null));
    try {
      datKq(await goi<KetQua>("cap_nhat_kiem_tra"));
    } catch (e) {
      if (!imLang) datLoi(String(e));
    } finally {
      if (!imLang) datDang(null);
    }
  };
  useEffect(() => {
    const t = setTimeout(() => void kiemTra(true), 4000);
    // để mở lâu: hỏi lại mỗi 3 giờ
    const lap = setInterval(() => void kiemTra(true), 3 * 3600 * 1000);
    return () => (clearTimeout(t), clearInterval(lap));
  }, []);

  const caiDat = async () => {
    datLoi(null);
    datDang("Đang tải bản mới…");
    const { listen } = await import("@tauri-apps/api/event");
    const bo = await listen<{ da_tai: number; tong?: number | null }>("cap-nhat-tien-do", (e) => {
      const { da_tai, tong } = e.payload;
      datDang(tong ? `Đang tải bản mới… ${Math.round((da_tai / tong) * 100)} % (${(tong / 1e6).toFixed(0)} MB)` : `Đang tải bản mới… ${(da_tai / 1e6).toFixed(1)} MB`);
    });
    try {
      await goi("cap_nhat_cai_dat");
      datDang("Đang cài đặt — phần mềm sẽ tự mở lại…");
    } catch (e) {
      datLoi(String(e));
      datDang(null);
    } finally {
      bo();
    }
  };

  if (!laBanCai()) return null;
  const moi = kq?.ban_moi;
  return (
    <>
      {moi ? (
        <button className="nut-cap-nhat" onClick={() => datMo(true)} title={`Có bản mới ${moi.phien_ban} — bấm để xem và cập nhật`} data-nut="cap-nhat">
          ⬆ Cập nhật phần mềm ({moi.phien_ban})
        </button>
      ) : (
        <button className="phien-ban nut-phien-ban" onClick={() => (datMo(true), void kiemTra(false))} title="Bấm để kiểm tra bản mới" data-nut="kiem-tra-cap-nhat">
          v{__PHIEN_BAN__}
        </button>
      )}
      {mo && (
        <Hop tieuDe="Cập nhật phần mềm" rong={560} onDong={() => !dang?.startsWith("Đang tải") && datMo(false)}
          chan={
            <>
              <button onClick={() => datMo(false)} disabled={!!dang?.startsWith("Đang tải")}>{moi ? "Để sau" : "Đóng"}</button>
              {moi ? (
                <button className="chinh" onClick={() => void caiDat()} disabled={!!dang} data-nut="cai-cap-nhat">Cập nhật ngay</button>
              ) : (
                <button onClick={() => void kiemTra(false)} disabled={!!dang}>Kiểm tra lại</button>
              )}
            </>
          }>
          <p>Bản đang dùng: <b>{kq?.hien_tai ?? __PHIEN_BAN__}</b>{moi ? <> — bản mới: <b>{moi.phien_ban}</b>{moi.ngay ? ` (${moi.ngay})` : ""}</> : null}</p>
          {kq && !kq.san_sang && <p>Bản này chưa gắn khóa cập nhật — cài tay bộ cài mới một lần.</p>}
          {kq?.san_sang && !moi && !dang && !loi && <p>Đang dùng bản mới nhất.</p>}
          {moi?.ghi_chu && (
            <>
              <p><b>Nội dung thay đổi:</b></p>
              <pre className="ghi-chu-cap-nhat">{moi.ghi_chu}</pre>
            </>
          )}
          {moi && (
            <p style={{ fontSize: 12, whiteSpace: "normal" }}>
              Phần mềm sẽ tải bộ cài (kiểm tra chữ ký số), cài đè lên bản đang dùng rồi tự mở lại. Dữ liệu, gói bản đồ theo xã, thiết lập giữ nguyên.
              <b> Nên Lưu dự án trước khi cập nhật</b> (phần chưa lưu vẫn khôi phục được từ bản tự lưu).
            </p>
          )}
          {dang && <p><span className="quay" aria-hidden /> {dang}</p>}
          {loi && <p className="loi">{loi}</p>}
        </Hop>
      )}
    </>
  );
}
