//! Tải gói bản đồ (.gpmbrung) từ trang phát hành công khai của phần mềm. Chỉ một địa chỉ cố định, chỉ tệp gói hoặc danh mục gói.
//! Tải vào thư mục tạm riêng, kiểm mã SHA-256 ghi trong danh mục rồi mới cho đọc. Không gửi dữ liệu dự án.
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

pub const GOC: &str = "https://github.com/letunglam1992/phanmemGIS/releases/download/v1.0.0/";
const DANH_MUC: &str = "danh-muc-goi.json";
/// Gói lớn nhất hiện nay khoảng 305 MB; chặn tệp bất thường.
const TOI_DA: u64 = 2_000_000_000;

#[derive(Default)]
pub struct HuyTai(AtomicBool);

pub fn ten_goi_hop_le(ten: &str) -> bool {
    (ten.ends_with(".gpmbrung") || ten.ends_with(".gisnen")) && !ten.starts_with('.') && ten.len() < 120 && ten.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
}
fn may_khach() -> Result<reqwest::Client, String> {
    reqwest::Client::builder().user_agent("gis-son-la").connect_timeout(Duration::from_secs(20)).read_timeout(Duration::from_secs(60)).build().map_err(|e| e.to_string())
}
fn thu_muc(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_cache_dir().map_err(|e| e.to_string())?.join("goi-tai-ve"))
}

/// Danh mục gói trên trang phát hành (JSON). Chưa có danh mục thì trả chuỗi rỗng.
#[tauri::command]
pub async fn goi_mang_danh_muc() -> Result<String, String> {
    let r = may_khach()?.get(format!("{GOC}{DANH_MUC}")).send().await.map_err(|e| format!("Không kết nối được trang tải gói: {}", e.without_url()))?;
    if r.status().as_u16() == 404 {
        return Ok(String::new());
    }
    if !r.status().is_success() {
        return Err(format!("Trang tải gói báo lỗi (HTTP {})", r.status().as_u16()));
    }
    r.text().await.map_err(|e| e.without_url().to_string())
}

#[derive(Clone, serde::Serialize)]
struct TienDo {
    da_tai: u64,
    tong: u64,
}

/// Tải một gói về thư mục tạm, đúng cỡ và đúng SHA-256 mới giữ. Trả đường dẫn thư mục để `doc_doan_goi` đọc.
#[tauri::command]
pub async fn goi_mang_tai(app: AppHandle, huy: State<'_, HuyTai>, ten: String, co: u64, sha256: String) -> Result<String, String> {
    if !ten_goi_hop_le(&ten) || co == 0 || co > TOI_DA || sha256.len() != 64 {
        return Err("Danh mục gói không hợp lệ".into());
    }
    huy.0.store(false, Ordering::SeqCst);
    let d = thu_muc(&app)?;
    // thư mục tạm chỉ chứa tệp do phần mềm tải: bỏ phần dở của lần trước
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(&d).map_err(|e| format!("Không tạo được thư mục tạm: {e}"))?;
    let kq = tai(&app, &huy, &d.join(&ten), &ten, co, &sha256).await;
    if kq.is_err() {
        let _ = fs::remove_dir_all(&d);
    }
    kq.map(|_| d.display().to_string())
}
async fn tai(app: &AppHandle, huy: &HuyTai, dich: &PathBuf, ten: &str, co: u64, sha256: &str) -> Result<(), String> {
    let mut r = may_khach()?.get(format!("{GOC}{ten}")).send().await.map_err(|e| format!("Không kết nối được trang tải gói: {}", e.without_url()))?;
    if !r.status().is_success() {
        return Err(format!("Không tải được gói (HTTP {})", r.status().as_u16()));
    }
    let mut f = fs::File::create(dich).map_err(|e| format!("Không ghi được tệp tạm: {e}"))?;
    let (mut bam, mut da, mut bao) = (Sha256::new(), 0u64, 0u64);
    while let Some(c) = r.chunk().await.map_err(|e| format!("Mất kết nối khi đang tải: {}", e.without_url()))? {
        if huy.0.load(Ordering::SeqCst) {
            return Err("Đã dừng tải".into());
        }
        da += c.len() as u64;
        if da > co {
            return Err("Gói trên mạng khác cỡ ghi trong danh mục (có thể vừa được thay). Bấm Kiểm tra lại rồi tải".into());
        }
        bam.update(&c);
        f.write_all(&c).map_err(|e| format!("Không ghi được tệp tạm (có thể hết chỗ trên ổ đĩa): {e}"))?;
        if da - bao > 1_000_000 {
            bao = da;
            let _ = app.emit("goi-mang-tien-do", TienDo { da_tai: da, tong: co });
        }
    }
    f.sync_all().map_err(|e| e.to_string())?;
    let ma: String = bam.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if da != co || !ma.eq_ignore_ascii_case(sha256) {
        return Err("Gói tải về không khớp mã kiểm tra trong danh mục. Bấm Kiểm tra lại rồi tải".into());
    }
    Ok(())
}
#[tauri::command]
pub fn goi_mang_dung(huy: State<'_, HuyTai>) {
    huy.0.store(true, Ordering::SeqCst);
}
/// Xóa thư mục tạm sau khi đã nạp xong.
#[tauri::command]
pub fn goi_mang_don(app: AppHandle) -> Result<(), String> {
    let d = thu_muc(&app)?;
    if d.exists() { fs::remove_dir_all(&d).map_err(|e| e.to_string()) } else { Ok(()) }
}

#[cfg(test)]
mod kiem_thu {
    #[test]
    fn ten_goi() {
        assert!(super::ten_goi_hop_le("quy-hoach-kdl-moc-chau.gpmbrung") && super::ten_goi_hop_le("nen-ngoai-tuyen-son-la.gisnen"));
        for x in ["../a.gpmbrung", "a/b.gpmbrung", "a\\b.gpmbrung", ".gpmbrung", "a.exe", ".gisnen", "../n.gisnen", "a b.gpmbrung", "a.gpmbrung?x", "a%2f.gpmbrung"] {
            assert!(!super::ten_goi_hop_le(x), "{x}");
        }
    }
}
