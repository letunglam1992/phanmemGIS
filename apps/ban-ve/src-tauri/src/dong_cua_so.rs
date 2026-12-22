//! Hỏi lưu khi đóng cửa sổ: giao diện báo có thay đổi chưa lưu (`dat_chua_luu`); bấm X thì Rust giữ cửa sổ lại và gửi sự
//! kiện `hoi-dong` để giao diện hiện hộp Lưu / Không lưu / Hủy, xong gọi `dong_phan_mem`.
//! Giao diện treo (không báo đã nhận trong `CHO`) → lần bấm X sau vẫn đóng được, không khóa người dùng lại.
//! Bộ cập nhật tự khởi động lại không qua sự kiện đóng cửa sổ nên không bị chặn.

use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State, Window, WindowEvent};

const CHO: Duration = Duration::from_secs(3);

#[derive(Default)]
pub struct TrangThaiDong(Mutex<Trong>);

#[derive(Default)]
struct Trong {
    chua_luu: bool,
    /// lần hỏi gần nhất mà giao diện chưa báo đã nhận
    cho_nhan: Option<Instant>,
}

impl Trong {
    /// true = giữ cửa sổ và hỏi; false = cho đóng.
    fn bam_dong(&mut self, luc: Instant) -> bool {
        if !self.chua_luu {
            return false;
        }
        match self.cho_nhan {
            Some(t) if luc.duration_since(t) >= CHO => false,
            Some(_) => true,
            None => {
                self.cho_nhan = Some(luc);
                true
            }
        }
    }
}

pub fn su_kien(w: &Window, e: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = e {
        let giu = w.state::<TrangThaiDong>().0.lock().map(|mut t| t.bam_dong(Instant::now())).unwrap_or(false);
        if giu {
            api.prevent_close();
            let _ = w.emit("hoi-dong", ());
        }
    }
}

#[tauri::command]
pub fn dat_chua_luu(chua_luu: bool, t: State<'_, TrangThaiDong>) {
    if let Ok(mut t) = t.0.lock() {
        t.chua_luu = chua_luu;
    }
}

/// Giao diện đã hiện hộp hỏi.
#[tauri::command]
pub fn da_nhan_hoi_dong(t: State<'_, TrangThaiDong>) {
    if let Ok(mut t) = t.0.lock() {
        t.cho_nhan = None;
    }
}

#[tauri::command]
pub fn dong_phan_mem(app: AppHandle) {
    app.exit(0);
}

#[cfg(test)]
mod kiem_thu {
    use super::*;

    #[test]
    fn khong_co_thay_doi_thi_dong_ngay() {
        assert!(!Trong::default().bam_dong(Instant::now()));
    }

    #[test]
    fn co_thay_doi_thi_hoi_va_khong_khoa_khi_giao_dien_treo() {
        let t0 = Instant::now();
        let mut t = Trong { chua_luu: true, cho_nhan: None };
        assert!(t.bam_dong(t0));
        assert!(t.bam_dong(t0 + Duration::from_millis(300)), "bấm đúp X không được đóng mất dữ liệu");
        assert!(!t.bam_dong(t0 + CHO), "giao diện không trả lời: lần sau phải đóng được");
        t.cho_nhan = None; // giao diện đã nhận
        assert!(t.bam_dong(t0 + CHO * 10), "đã nhận thì lần sau vẫn hỏi");
    }
}
