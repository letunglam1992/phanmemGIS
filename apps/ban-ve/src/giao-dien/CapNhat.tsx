/**
 * Cập nhật phần mềm (chỉ bản cài): khi mở phần mềm tự hỏi `latest.json` trên GitHub Releases; có bản mới thì hiện nút
 * "Cập nhật phần mềm" ở thanh trạng thái. Xem nội dung thay đổi và "Cập nhật ngay" (tải, kiểm chữ ký, cài đè, mở lại)
 * ở hộp Giới thiệu. Không gửi dữ liệu dự án; lỗi mạng khi tự kiểm tra thì bỏ qua (không làm phiền).
 */
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { useEffect, useState } from "react";
import { laBanCai } from "../tai-xuong";

type KetQua = { san_sang: boolean; hien_tai: string; ban_moi: { phien_ban: string; ngay?: string | null; ghi_chu?: string | null } | null };

async function goi<T>(lenh: string): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(lenh);
}

export function useCapNhat() {
  const [kq, datKq] = useState<KetQua | null>(null);
  const [dang, datDang] = useState<string | null>(null);
  const [dangTai, datDangTai] = useState(false);
  const [loi, datLoi] = useState<string | null>(null);

  const kiemTra = async (imLang: boolean) => {
    if (!laBanCai() || dangTai) return;
    if (!imLang) (datDang("Đang kiểm tra bản mới…"), datLoi(null));
    try {
      datKq(await goi<KetQua>("cap_nhat_kiem_tra"));
    } catch (e) {
      if (!imLang) datLoi(thongDiepLoi(e));
    } finally {
      if (!imLang) datDang(null);
    }
  };
  useEffect(() => {
    if (!laBanCai()) return;
    const t = setTimeout(() => void kiemTra(true), 4000);
    // để mở lâu: hỏi lại mỗi 3 giờ
    const lap = setInterval(() => void kiemTra(true), 3 * 3600 * 1000);
    return () => (clearTimeout(t), clearInterval(lap));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const caiDat = async () => {
    datLoi(null);
    datDangTai(true);
    datDang("Đang tải bản mới…");
    let bo: (() => void) | undefined;
    try {
      const { listen } = await import("@tauri-apps/api/event");
      bo = await listen<{ da_tai: number; tong?: number | null }>("cap-nhat-tien-do", (e) => {
        const { da_tai, tong } = e.payload;
        datDang(tong ? `Đang tải bản mới… ${Math.round((da_tai / tong) * 100)} % (${(tong / 1e6).toFixed(0)} MB)` : `Đang tải bản mới… ${(da_tai / 1e6).toFixed(1)} MB`);
      });
      await goi("cap_nhat_cai_dat");
      datDang("Đang cài đặt — phần mềm sẽ tự mở lại…");
    } catch (e) {
      datLoi(thongDiepLoi(e));
      datDang(null);
      datDangTai(false);
    } finally {
      bo?.();
    }
  };
  return { kq, dang, dangTai, loi, kiemTra, caiDat };
}
export type TrangThaiCapNhat = ReturnType<typeof useCapNhat>;

/** Nút ở thanh trạng thái: số phiên bản, hoặc báo có bản mới; bấm mở hộp Giới thiệu (mục Phiên bản, cập nhật). */
export function CapNhat({ cn, onMo }: { cn: TrangThaiCapNhat; onMo(): void }) {
  const moi = cn.kq?.ban_moi;
  if (moi)
    return (
      <button className="nut-cap-nhat" onClick={onMo} title={`Có bản mới ${moi.phien_ban} — bấm để xem và cập nhật`} data-nut="cap-nhat">
        ⬆ Cập nhật phần mềm ({moi.phien_ban})
      </button>
    );
  return (
    <button className="phien-ban nut-phien-ban" onClick={() => (onMo(), void cn.kiemTra(false))} title="Giới thiệu, phiên bản, kiểm tra bản mới" data-nut="kiem-tra-cap-nhat">
      v{__PHIEN_BAN__}{laBanCai() ? "" : " (trình duyệt)"}
    </button>
  );
}

/** Mục "Phiên bản, cập nhật phần mềm" trong hộp Giới thiệu. */
export function MucCapNhat({ cn }: { cn: TrangThaiCapNhat }) {
  const { kq, dang, loi } = cn, moi = kq?.ban_moi;
  return (
    <section className="muc-cap-nhat" data-khung="cap-nhat">
      <div className="hang">
        <h3>Phiên bản, cập nhật phần mềm</h3>
        <span className="gian" />
        {laBanCai() && (moi
          ? <button className="chinh" onClick={() => void cn.caiDat()} disabled={!!dang} data-nut="cai-cap-nhat">Cập nhật ngay</button>
          : <button onClick={() => void cn.kiemTra(false)} disabled={!!dang} data-nut="kiem-tra-lai">Kiểm tra bản mới</button>)}
      </div>
      <p>Bản đang dùng: <b>{kq?.hien_tai ?? __PHIEN_BAN__}</b>{moi ? <> · bản mới: <b>{moi.phien_ban}</b>{moi.ngay ? ` (${moi.ngay})` : ""}</> : null}</p>
      {!laBanCai() && <p className="tt">Đang chạy bằng trình duyệt: không tự cập nhật. Bản cài trên Windows kiểm tra và cập nhật tại đây.</p>}
      {kq && !kq.san_sang && <p>Bản này chưa gắn khóa cập nhật — cài tay bộ cài mới một lần.</p>}
      {kq?.san_sang && !moi && !dang && !loi && <p>Đang dùng bản mới nhất.</p>}
      {moi?.ghi_chu && <pre className="ghi-chu-cap-nhat">{moi.ghi_chu}</pre>}
      {moi && (
        <p className="tt">
          Phần mềm tải bộ cài (kiểm tra chữ ký số), cài đè lên bản đang dùng rồi tự mở lại. Dữ liệu, gói bản đồ theo xã, cài đặt giữ nguyên.
          <b> Nên Lưu dự án trước khi cập nhật</b> (phần chưa lưu vẫn khôi phục được từ bản tự lưu).
        </p>
      )}
      {dang && <p><span className="quay" aria-hidden /> {dang}</p>}
      {loi && <p className="loi">{loi}</p>}
    </section>
  );
}
