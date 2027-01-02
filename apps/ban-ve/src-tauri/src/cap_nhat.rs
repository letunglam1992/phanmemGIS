//! Cập nhật phần mềm từ GitHub Releases (tauri-plugin-updater). CI đóng gói mỗi lần đẩy lên `main`, ký bằng khóa bí mật
//! (secret TAURI_SIGNING_PRIVATE_KEY, không nằm trong kho) và ghi `latest.json` vào bản phát hành cố định `cap-nhat`.
//! Phần mềm chỉ tải tệp `latest.json` công khai và chỉ cài bản có chữ ký khớp `khoa-cap-nhat.pub` — không gửi dữ liệu dự án.
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Khóa công khai minisign (tệp .pub do `tauri signer generate` tạo). Trống = chưa bật cập nhật.
pub const KHOA_CONG_KHAI: &str = include_str!("../khoa-cap-nhat.pub");

pub fn khoa() -> Option<&'static str> {
    let k = KHOA_CONG_KHAI.trim();
    (!k.is_empty()).then_some(k)
}

#[derive(Default)]
pub struct BanCho(pub Mutex<Option<Update>>);

#[derive(Serialize)]
pub struct ThongTinBan {
    pub phien_ban: String,
    pub ngay: Option<String>,
    pub ghi_chu: Option<String>,
}

#[derive(Serialize)]
pub struct KetQuaKiemTra {
    pub san_sang: bool,
    pub hien_tai: String,
    pub ban_moi: Option<ThongTinBan>,
}

#[tauri::command]
pub async fn cap_nhat_kiem_tra(app: AppHandle, cho: State<'_, BanCho>) -> Result<KetQuaKiemTra, String> {
    let hien_tai = app.package_info().version.to_string();
    let Some(k) = khoa() else {
        return Ok(KetQuaKiemTra { san_sang: false, hien_tai, ban_moi: None });
    };
    let up = app.updater_builder().pubkey(k).build().map_err(|e| e.to_string())?;
    let ban = up.check().await.map_err(|e| format!("Không kiểm tra được bản mới: {e}"))?;
    let ban_moi = ban.as_ref().map(|u| ThongTinBan {
        phien_ban: u.version.clone(),
        ngay: u.date.map(|d| d.date().to_string()),
        ghi_chu: u.body.clone(),
    });
    *cho.0.lock().map_err(|e| e.to_string())? = ban;
    Ok(KetQuaKiemTra { san_sang: true, hien_tai, ban_moi })
}

#[derive(Clone, Serialize)]
struct TienDo {
    da_tai: usize,
    tong: Option<u64>,
}

/// Tải, kiểm chữ ký, chạy bộ cài (NSIS chế độ passive, cài đè, giữ dữ liệu) rồi khởi động lại.
#[tauri::command]
pub async fn cap_nhat_cai_dat(app: AppHandle, cho: State<'_, BanCho>) -> Result<(), String> {
    let ban = cho.0.lock().map_err(|e| e.to_string())?.take().ok_or("Chưa có bản mới — bấm Kiểm tra cập nhật trước")?;
    let mut da_tai = 0usize;
    let (a, b) = (app.clone(), app.clone());
    ban.download_and_install(
        move |n, tong| {
            da_tai += n;
            let _ = a.emit("cap-nhat-tien-do", TienDo { da_tai, tong });
        },
        // tải xong là chạy bộ cài và thoát ngay, không qua sự kiện đóng phần mềm
        || crate::nhat_ky::ket_thuc(&b.state::<crate::nhat_ky::NhatKy>(), "Đóng để cài bản cập nhật"),
    )
    .await
    .map_err(|e| {
        crate::nhat_ky::ghi_lai(&app.state::<crate::nhat_ky::NhatKy>());
        format!("Không cài được bản mới: {e}")
    })?;
    app.restart();
}

#[cfg(test)]
mod kiem_thu {
    /// CLI ký bản cập nhật đọc khóa ở tauri.conf.json (plugins.updater.pubkey) — phải trùng khoa-cap-nhat.pub.
    #[test]
    fn khoa_cau_hinh_trung_tep() {
        let c: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert!(super::khoa().is_some());
        assert_eq!(c["plugins"]["updater"]["pubkey"].as_str(), super::khoa());
        let ep = c["plugins"]["updater"]["endpoints"][0].as_str().unwrap();
        assert!(ep.starts_with("https://github.com/letunglam1992/phanmemGIS/releases/download/cap-nhat/"));
    }
}
