//! Tình trạng máy: bộ nhớ còn trống (để tự dừng việc nặng trước khi máy đứng) và lựa chọn ưu tiên card đồ họa tiết kiệm điện.

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Debug, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub struct BoNho {
    tong: u64,
    trong: u64,
    cap_phat: u64,
}

#[cfg(windows)]
fn doc_bo_nho() -> Option<BoNho> {
    /// MEMORYSTATUSEX của Windows (sysinfoapi.h)
    #[repr(C)]
    struct TrangThai {
        dai: u32,
        phan_tram: u32,
        tong_ram: u64,
        trong_ram: u64,
        tong_cap_phat: u64,
        trong_cap_phat: u64,
        tong_ao: u64,
        trong_ao: u64,
        trong_ao_mo_rong: u64,
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GlobalMemoryStatusEx(t: *mut TrangThai) -> i32;
    }
    let mut t = TrangThai { dai: std::mem::size_of::<TrangThai>() as u32, phan_tram: 0, tong_ram: 0, trong_ram: 0, tong_cap_phat: 0, trong_cap_phat: 0, tong_ao: 0, trong_ao: 0, trong_ao_mo_rong: 0 };
    // SAFETY: cấu trúc đúng kích thước khai báo ở `dai`, con trỏ sống hết lời gọi.
    let ok = unsafe { GlobalMemoryStatusEx(&mut t) };
    (ok != 0).then_some(BoNho { tong: t.tong_ram, trong: t.trong_ram, cap_phat: t.trong_cap_phat })
}

#[cfg(not(windows))]
fn doc_bo_nho() -> Option<BoNho> {
    let s = fs::read_to_string("/proc/meminfo").ok()?;
    let so = |ten: &str| s.lines().find(|d| d.starts_with(ten)).and_then(|d| d.split_whitespace().nth(1)).and_then(|v| v.parse::<u64>().ok()).map(|k| k * 1024);
    let trong = so("MemAvailable:")?;
    Some(BoNho { tong: so("MemTotal:")?, trong, cap_phat: trong + so("SwapFree:").unwrap_or(0) })
}

#[tauri::command]
pub fn bo_nho_may() -> Option<BoNho> {
    doc_bo_nho()
}

const TEP_CHON: &str = "do-hoa-nhe";
const TEP_DANG_DUNG: &str = "do-hoa-nhe-dang-dung";
const TEP_KHOA: &str = "do-hoa-nhe.khoa";

pub fn thu_muc() -> Option<PathBuf> {
    Some(PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("vn.sonla.banve-toado"))
}

fn ghi_chon(d: &Path, bat: bool) -> std::io::Result<()> {
    fs::create_dir_all(d)?;
    fs::write(d.join(TEP_CHON), if bat { "1" } else { "0" })
}

fn doc_co(d: &Path, ten: &str) -> bool {
    fs::read_to_string(d.join(ten)).is_ok_and(|s| s.trim() == "1")
}

/// Mở độc quyền tệp khóa: chỉ cửa sổ phần mềm mở đầu tiên lấy được. Hệ điều hành tự nhả khi phần mềm tắt, kể cả khi sập.
#[cfg(windows)]
fn khoa(d: &Path) -> Option<fs::File> {
    use std::os::windows::fs::OpenOptionsExt;
    fs::OpenOptions::new().write(true).create(true).truncate(false).share_mode(0).open(d.join(TEP_KHOA)).ok()
}
#[cfg(not(windows))]
fn khoa(d: &Path) -> Option<fs::File> {
    fs::OpenOptions::new().write(true).create(true).truncate(false).open(d.join(TEP_KHOA)).ok()
}

/// WebView2 chỉ mở được cửa sổ thứ hai khi tham số khởi động giống cửa sổ đang chạy: lựa chọn vừa đổi chờ tới khi mọi cửa sổ đã đóng.
fn chon_luc_mo(d: &Path, giu_khoa: bool) -> bool {
    if !giu_khoa {
        return doc_co(d, TEP_DANG_DUNG);
    }
    let bat = doc_co(d, TEP_CHON);
    // không ghi được thì coi như tắt, để cửa sổ thứ hai (đọc không thấy tệp) vẫn cùng tham số
    fs::write(d.join(TEP_DANG_DUNG), if bat { "1" } else { "0" }).is_ok() && bat
}

/// Gọi trước khi tạo cửa sổ. Trả khóa để giữ tới khi phần mềm tắt.
pub fn ap_do_hoa_nhe() -> Option<fs::File> {
    let d = thu_muc()?;
    if !d.join(TEP_CHON).exists() {
        return None; // chưa bao giờ bật: không đụng gì
    }
    let k = khoa(&d);
    if chon_luc_mo(&d, k.is_some()) {
        // WebView2 nối biến này vào tham số sẵn có của cửa sổ
        std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--force_low_power_gpu");
    }
    k
}

/// Nhớ lựa chọn "Chế độ đồ họa nhẹ" cho lần mở sau.
#[tauri::command]
pub fn dat_do_hoa_nhe(bat: bool) -> Result<(), String> {
    let Some(d) = thu_muc() else { return Ok(()) };
    if !bat && !d.join(TEP_CHON).exists() {
        return Ok(());
    }
    ghi_chon(&d, bat).map_err(|e| format!("Không lưu được lựa chọn card đồ họa: {e}"))
}

#[cfg(test)]
mod kiem_thu {
    use super::*;

    #[test]
    fn doc_duoc_bo_nho_cua_may() {
        let b = doc_bo_nho().expect("hệ điều hành phải trả lời");
        assert!(b.tong > 256 << 20, "{b:?}");
        assert!(b.trong > 0 && b.trong <= b.tong, "{b:?}");
        assert!(b.cap_phat > 0, "{b:?}");
    }

    #[test]
    fn cua_so_thu_hai_dung_dung_lua_chon_cua_cua_so_dang_chay() {
        let d = std::env::temp_dir().join(format!("gis-do-hoa-{}", std::process::id()));
        ghi_chon(&d, true).unwrap();
        assert!(chon_luc_mo(&d, true));
        // đổi lựa chọn khi cửa sổ thứ nhất còn mở
        ghi_chon(&d, false).unwrap();
        assert!(chon_luc_mo(&d, false), "cửa sổ thứ hai phải theo cửa sổ đang chạy");
        assert!(!chon_luc_mo(&d, true), "mở lại từ đầu thì theo lựa chọn mới");
        assert!(!chon_luc_mo(&d, false));
        fs::remove_dir_all(&d).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn khoa_chi_mot_noi_giu() {
        let d = std::env::temp_dir().join(format!("gis-khoa-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        let a = khoa(&d);
        assert!(a.is_some());
        assert!(khoa(&d).is_none());
        drop(a);
        assert!(khoa(&d).is_some());
        let _ = fs::remove_dir_all(&d);
    }
}
