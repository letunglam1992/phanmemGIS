//! Nhật ký máy: việc nặng đang làm, tốc độ vẽ, bộ nhớ; ghi xuống đĩa ngay từng dòng để còn lại sau khi máy sập, mất điện.
//! Mỗi cửa sổ giữ một tệp `phien-<mã tiến trình>.txt` khi đang chạy, đóng bình thường thì xóa. Lần mở sau còn thấy tệp đó mà không ai
//! giữ nghĩa là lần trước tắt đột ngột; trong tệp có việc đang làm lúc ấy. Không có tên lớp, tên tệp, tọa độ: giao diện chỉ gửi số đếm.

use serde::Serialize;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};
use tauri::State;

const TEP: &str = "nhat-ky.txt";
const TEP_CU: &str = "nhat-ky-cu.txt";
const TOI_DA: u64 = 1 << 20;
/// Giao diện chỉ gửi câu ngắn; dài hơn là lỗi lập trình, cắt bớt để tệp không phình.
const DONG_DAI: usize = 600;

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LanTruoc {
    /// việc nặng đang làm lúc tắt; trống = không làm gì nặng
    viec: String,
    /// dòng ghi cuối, có giờ
    cuoi: String,
    /// Windows đã khởi động lại từ sau dòng cuối
    may_khoi_dong_lai: bool,
}

#[derive(Default)]
pub struct NhatKy(Mutex<Option<Phien>>);

struct Phien {
    thu_muc: PathBuf,
    tep: File,
    duong: PathBuf,
}

/// Mở tệp phiên để ghi. Trên Windows nơi khác không ghi được khi tệp đang giữ; hệ điều hành tự nhả khi phần mềm sập.
fn mo_giu(p: &Path, tao: bool) -> std::io::Result<File> {
    let mut o = OpenOptions::new();
    o.read(true).write(true).create(tao);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        o.share_mode(1); // FILE_SHARE_READ
    }
    o.open(p)
}

/// Ngoài Windows (chỉ dùng khi phát triển, kiểm thử) không khóa tệp được: xem tiến trình còn chạy không.
fn con_chay(_p: &Path) -> bool {
    #[cfg(not(windows))]
    {
        let ma = _p.file_stem().and_then(|s| s.to_str()).and_then(|s| s.strip_prefix("phien-")).unwrap_or("");
        return Path::new("/proc").join(ma).exists();
    }
    #[cfg(windows)]
    false // còn chạy thì `mo_giu` đã báo lỗi
}

#[cfg(windows)]
fn da_chay() -> Option<Duration> {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetTickCount64() -> u64;
    }
    // SAFETY: hàm không nhận con trỏ, không thất bại.
    Some(Duration::from_millis(unsafe { GetTickCount64() }))
}
#[cfg(not(windows))]
fn da_chay() -> Option<Duration> {
    let s = fs::read_to_string("/proc/uptime").ok()?;
    Some(Duration::from_secs_f64(s.split_whitespace().next()?.parse().ok()?))
}

fn them_dong(d: &Path, dong: &str) -> std::io::Result<()> {
    let p = d.join(TEP);
    if fs::metadata(&p).is_ok_and(|m| m.len() >= TOI_DA) {
        // đổi tên đè lên tệp cũ; cửa sổ khác đang ghi thì để lần sau
        let _ = fs::rename(&p, d.join(TEP_CU));
    }
    let gon: String = dong.chars().map(|c| if c.is_control() { ' ' } else { c }).take(DONG_DAI).collect();
    let mut f = OpenOptions::new().append(true).create(true).open(p)?;
    f.write_all(format!("{gon}\r\n").as_bytes())?;
    f.sync_data()
}

/// Các phiên bỏ dở của lần trước: đọc rồi xóa, mỗi lần tắt đột ngột chỉ báo một lần.
fn don_phien_cu(d: &Path, luc_may_mo: Option<SystemTime>) -> Option<LanTruoc> {
    let mut ds: Vec<(SystemTime, LanTruoc)> = vec![];
    for e in fs::read_dir(d).ok()?.flatten() {
        let p = e.path();
        if !p.file_name().and_then(|s| s.to_str()).is_some_and(|s| s.starts_with("phien-") && s.ends_with(".txt")) || con_chay(&p) {
            continue;
        }
        let Ok(mut f) = mo_giu(&p, false) else { continue };
        let luc = f.metadata().and_then(|m| m.modified()).unwrap_or(SystemTime::UNIX_EPOCH);
        let mut s = vec![];
        let _ = f.read_to_end(&mut s);
        drop(f);
        let _ = fs::remove_file(&p);
        // mất điện giữa lúc ghi có thể để lại byte 0
        let s = String::from_utf8_lossy(&s).replace('\0', "");
        let (viec, cuoi) = s.split_once('\n').unwrap_or((s.as_str(), ""));
        let may_khoi_dong_lai = luc_may_mo.is_some_and(|m| m > luc + Duration::from_secs(2));
        ds.push((luc, LanTruoc { viec: viec.trim().into(), cuoi: cuoi.trim().into(), may_khoi_dong_lai }));
    }
    // nhiều cửa sổ cùng tắt: ưu tiên cửa sổ đang làm việc nặng, rồi tới cái ghi sau cùng
    ds.into_iter().max_by_key(|(l, x)| (!x.viec.is_empty(), *l)).map(|x| x.1)
}

impl Phien {
    fn mo(d: &Path, ma: u32) -> std::io::Result<Self> {
        let duong = d.join(format!("phien-{ma}.txt"));
        Ok(Phien { thu_muc: d.into(), tep: mo_giu(&duong, true)?, duong })
    }
    fn ghi(&mut self, dong: &str, viec: &str) -> std::io::Result<()> {
        them_dong(&self.thu_muc, dong)?;
        let s = format!("{}\n{}", viec.replace(['\r', '\n'], " "), dong.replace(['\r', '\n'], " "));
        self.tep.seek(SeekFrom::Start(0))?;
        self.tep.write_all(s.as_bytes())?;
        self.tep.set_len(s.len() as u64)?;
        self.tep.sync_data()
    }
    fn dong(self) {
        drop(self.tep);
        let _ = fs::remove_file(&self.duong);
    }
}

fn cuoi_nhat_ky(d: &Path, so: usize) -> String {
    let doc = |t: &str| fs::read(d.join(t)).map(|b| String::from_utf8_lossy(&b).replace('\0', "")).unwrap_or_default();
    let s = doc(TEP_CU) + &doc(TEP);
    let ds: Vec<&str> = s.lines().collect();
    ds[ds.len().saturating_sub(so)..].join("\n")
}

fn thu_muc() -> Option<PathBuf> {
    Some(crate::may::thu_muc()?.join("nhat-ky"))
}

/// Bắt đầu ghi; trả lần tắt đột ngột trước đó nếu có. Giao diện tải lại trong cùng cửa sổ thì chỉ ghi tiếp.
#[tauri::command(async)]
pub fn nhat_ky_mo(dong: String, t: State<'_, NhatKy>) -> Option<LanTruoc> {
    let d = thu_muc()?;
    let mut g = t.0.lock().ok()?;
    let mut truoc = None;
    if g.is_none() {
        fs::create_dir_all(&d).ok()?;
        truoc = don_phien_cu(&d, da_chay().and_then(|x| SystemTime::now().checked_sub(x)));
        if let Some(x) = &truoc {
            let _ = them_dong(&d, &format!("!! Lần trước tắt đột ngột. Đang làm: {}. Windows khởi động lại sau đó: {}", if x.viec.is_empty() { "không có việc nặng" } else { &x.viec }, if x.may_khoi_dong_lai { "có" } else { "không" }));
        }
        *g = Phien::mo(&d, std::process::id()).ok();
    }
    if let Some(p) = g.as_mut() {
        let _ = p.ghi(&dong, "");
    }
    truoc
}

#[tauri::command(async)]
pub fn nhat_ky_ghi(dong: String, viec: String, t: State<'_, NhatKy>) {
    if let Ok(mut g) = t.0.lock() {
        if let Some(p) = g.as_mut() {
            let _ = p.ghi(&dong, &viec);
        }
    }
}

#[tauri::command(async)]
pub fn nhat_ky_doc(so: usize) -> String {
    thu_muc().map(|d| cuoi_nhat_ky(&d, so.min(2000))).unwrap_or_default()
}

/// Phần mềm đóng bình thường (kể cả để cài bản cập nhật).
pub fn ket_thuc(t: &NhatKy, ly_do: &str) {
    if let Some(p) = t.0.lock().ok().and_then(|mut g| g.take()) {
        let _ = them_dong(&p.thu_muc, ly_do);
        p.dong();
    }
}
/// Cài bản cập nhật không được, phần mềm vẫn chạy: ghi tiếp.
pub fn ghi_lai(t: &NhatKy) {
    if let (Ok(mut g), Some(d)) = (t.0.lock(), thu_muc()) {
        if g.is_none() {
            *g = Phien::mo(&d, std::process::id()).ok();
        }
    }
}

#[cfg(test)]
mod kiem_thu {
    use super::*;

    fn tam(ten: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("gis-nhat-ky-{ten}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn dong_binh_thuong_thi_lan_sau_khong_bao() {
        let d = tam("dong");
        let mut p = Phien::mo(&d, std::process::id()).unwrap();
        p.ghi("08:00 Mở 3D", "Xem 3D").unwrap();
        p.dong();
        assert_eq!(don_phien_cu(&d, None), None);
        assert_eq!(cuoi_nhat_ky(&d, 10), "08:00 Mở 3D");
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn sap_thi_lan_sau_biet_viec_dang_lam_va_chi_bao_mot_lan() {
        let d = tam("sap");
        let ma = 4_000_000_000; // không có tiến trình nào mang mã này
        let mut p = Phien::mo(&d, ma).unwrap();
        p.ghi("08:00 Bắt đầu một việc có tên rất dài", "Quét mọi bản đồ, xem 3D").unwrap();
        p.ghi("08:05 Ngắn", "Xem 3D").unwrap();
        drop(p); // sập: hệ điều hành nhả tệp, không kịp xóa
        let x = don_phien_cu(&d, Some(SystemTime::now() + Duration::from_secs(60))).unwrap();
        assert_eq!(x, LanTruoc { viec: "Xem 3D".into(), cuoi: "08:05 Ngắn".into(), may_khoi_dong_lai: true });
        assert_eq!(don_phien_cu(&d, None), None);
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn cua_so_khac_dang_chay_thi_khong_dung_toi() {
        let d = tam("song");
        let mut p = Phien::mo(&d, std::process::id()).unwrap();
        p.ghi("08:00 Mở 3D", "Xem 3D").unwrap();
        assert_eq!(don_phien_cu(&d, None), None);
        p.ghi("08:05 Vẫn chạy", "Xem 3D").unwrap();
        assert!(p.duong.exists());
        p.dong();
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn hai_tep_khong_qua_mot_mb() {
        let d = tam("xoay");
        fs::write(d.join(TEP), vec![b'a'; TOI_DA as usize]).unwrap();
        fs::write(d.join(TEP_CU), "rất cũ").unwrap();
        them_dong(&d, "moi\nxuong dong").unwrap();
        assert_eq!(fs::read_to_string(d.join(TEP)).unwrap(), "moi xuong dong\r\n");
        assert_eq!(fs::metadata(d.join(TEP_CU)).unwrap().len(), TOI_DA);
        assert_eq!(fs::read_dir(&d).unwrap().count(), 2);
        fs::remove_dir_all(&d).unwrap();
    }
}
