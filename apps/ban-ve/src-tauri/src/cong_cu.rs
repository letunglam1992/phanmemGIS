//! Hàm thuần (chỉ dùng thư viện chuẩn) — kiểm thử được không cần Tauri: `rustc --edition 2021 --test src/cong_cu.rs`.

use std::path::{Path, PathBuf};

/// Làm sạch tên tệp: bỏ phần đường dẫn và ký tự Windows cấm, giữ chữ có dấu.
pub fn ten_tep_an_toan(ten: &str) -> String {
    let goc = ten.rsplit(['/', '\\']).next().unwrap_or("");
    let s: String = goc.chars().map(|c| if c.is_control() || "<>:\"|?*".contains(c) { '_' } else { c }).collect();
    let s = s.trim().trim_matches('.').to_string();
    if s.is_empty() { "tep".into() } else { s }
}

/// Giải mã percent-encoding (encodeURIComponent) của tiêu đề IPC.
pub fn giai_ma(s: &str) -> Result<String, String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let h = b.get(i + 1..i + 3).and_then(|h| std::str::from_utf8(h).ok()).ok_or("Mã hóa tên tệp không hợp lệ")?;
            out.push(u8::from_str_radix(h, 16).map_err(|_| "Mã hóa tên tệp không hợp lệ".to_string())?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|e| e.to_string())
}

/// Phần mở rộng (chữ thường) của tên tệp.
pub fn duoi(ten: &str) -> String {
    ten.rsplit_once('.').map(|(_, d)| d.to_ascii_lowercase()).unwrap_or_default()
}

/// Loại tệp được phép mở bằng phần mềm mặc định (không mở tệp chạy được như .exe, .bat, .lnk).
pub const DUOI_MO_DUOC: &[&str] = &["kmz", "kml", "dgn", "dxf", "dwg", "pdf", "xlsx", "docx", "png", "csv", "txt"];

pub fn duoc_mo(ten: &str) -> bool {
    DUOI_MO_DUOC.contains(&duoi(ten).as_str())
}

/// Phiên bản DWG/DXF mà ODA File Converter nhận (tham số thứ 3 của dòng lệnh).
pub const PHIEN_BAN_ODA: &[&str] = &["ACAD9", "ACAD10", "ACAD12", "ACAD13", "ACAD14", "ACAD2000", "ACAD2004", "ACAD2007", "ACAD2010", "ACAD2013", "ACAD2018"];

/// Tham số dòng lệnh ODA File Converter: <thư mục vào> <thư mục ra> <phiên bản> <DWG|DXF> <đệ quy 0/1> <kiểm lỗi 0/1> <bộ lọc>.
pub fn tham_so_oda(vao: &Path, ra: &Path, chieu: &str, phien_ban: &str) -> Result<Vec<String>, String> {
    if !PHIEN_BAN_ODA.contains(&phien_ban) {
        return Err(format!("Phiên bản không hợp lệ: {phien_ban}"));
    }
    let (loai_ra, loc) = match chieu {
        "dwg-sang-dxf" => ("DXF", "*.DWG"),
        "dxf-sang-dwg" => ("DWG", "*.DXF"),
        _ => return Err(format!("Chiều chuyển không hợp lệ: {chieu}")),
    };
    Ok(vec![vao.display().to_string(), ra.display().to_string(), phien_ban.into(), loai_ra.into(), "0".into(), "1".into(), loc.into()])
}

/// Tìm ODAFileConverter.exe: biến môi trường ODA_FILE_CONVERTER (đường dẫn tệp), rồi các thư mục cài đặt mặc định
/// "…\ODA\ODAFileConverter*\ODAFileConverter.exe" trong Program Files — chọn bản có tên thư mục lớn nhất (mới nhất).
pub fn tim_oda(bien_moi_truong: Option<String>, goc_cai_dat: &[PathBuf]) -> Option<PathBuf> {
    if let Some(p) = bien_moi_truong.map(PathBuf::from).filter(|p| p.is_file()) {
        return Some(p);
    }
    let mut ung_vien: Vec<PathBuf> = Vec::new();
    for goc in goc_cai_dat {
        let oda = goc.join("ODA");
        let Ok(ds) = std::fs::read_dir(&oda) else { continue };
        for t in ds.flatten() {
            let ten = t.file_name().to_string_lossy().to_string();
            let exe = t.path().join("ODAFileConverter.exe");
            if ten.starts_with("ODAFileConverter") && exe.is_file() {
                ung_vien.push(exe);
            }
        }
    }
    ung_vien.sort();
    ung_vien.pop()
}

pub const HUONG_DAN_ODA: &str = "Chưa tìm thấy ODA File Converter. DWG là định dạng đóng của Autodesk; phần mềm dùng ODA File Converter (miễn phí, của Open Design Alliance) để chuyển DWG ↔ DXF ngay trên máy. Cài từ trang opendesign.com (mục ODA File Converter) vào thư mục mặc định, hoặc đặt biến môi trường ODA_FILE_CONVERTER trỏ tới ODAFileConverter.exe, rồi thử lại. Có thể thay bằng cách lưu bản vẽ thành DXF trong AutoCAD.";

/// Gói bản đồ trong thư mục tự nạp: chỉ tệp `.gpmbrung` nằm ngay trong thư mục (không vào thư mục con).
#[derive(Debug, Clone, PartialEq)]
pub struct TepGoi {
    pub ten: String,
    pub co: u64,
    /// thời điểm sửa cuối (mili giây từ 1970)
    pub sua: u64,
}

pub fn la_tep_goi(ten: &str) -> bool {
    duoi(ten) == "gpmbrung" && ten_tep_an_toan(ten) == ten
}

pub fn liet_ke_goi_trong(thu_muc: &Path) -> Result<Vec<TepGoi>, String> {
    if !thu_muc.is_absolute() {
        return Err(format!("Đường dẫn thư mục phải đầy đủ, ví dụ J:\\My Drive\\…: {}", thu_muc.display()));
    }
    let mut ds: Vec<TepGoi> = std::fs::read_dir(thu_muc)
        .map_err(|e| format!("Không mở được thư mục {}: {e}", thu_muc.display()))?
        .filter_map(|t| t.ok())
        .filter_map(|t| {
            let ten = t.file_name().to_string_lossy().to_string();
            let m = std::fs::metadata(t.path()).ok()?;
            if !m.is_file() || !la_tep_goi(&ten) {
                return None;
            }
            let sua = m.modified().ok().and_then(|x| x.duration_since(std::time::UNIX_EPOCH).ok()).map(|x| x.as_millis() as u64).unwrap_or(0);
            Some(TepGoi { ten, co: m.len(), sua })
        })
        .collect();
    ds.sort_by(|a, b| a.ten.cmp(&b.ten));
    Ok(ds)
}

/// Mỗi lần đọc tối đa 64 MB.
pub const DOAN_TOI_DA: u64 = 64 * 1024 * 1024;

/// Đọc tệp dự án: chỉ nhận đường dẫn đầy đủ, đuôi .bvtd.
pub fn doc_du_an_tai(p: &Path) -> Result<Vec<u8>, String> {
    let dung_loai = p.extension().is_some_and(|d| d.eq_ignore_ascii_case("bvtd"));
    if !p.is_absolute() || !dung_loai {
        return Err(format!("Không phải tệp dự án .bvtd: {}", p.display()));
    }
    std::fs::read(p).map_err(|e| format!("Không mở được {}: {e}", p.display()))
}

pub fn doc_doan_goi_trong(thu_muc: &Path, ten: &str, tu: u64, dai: u64) -> Result<Vec<u8>, String> {
    use std::io::{Read, Seek, SeekFrom};
    if !thu_muc.is_absolute() || !(la_tep_goi(ten) || (duoi(ten) == "gisnen" && ten_tep_an_toan(ten) == ten)) {
        return Err(format!("Không đọc tệp này: {ten}"));
    }
    if dai > DOAN_TOI_DA {
        return Err("Đoạn đọc quá lớn".into());
    }
    let p = thu_muc.join(ten);
    let loi = |e: std::io::Error| format!("Không đọc được {}: {e}", p.display());
    let mut f = std::fs::File::open(&p).map_err(loi)?;
    f.seek(SeekFrom::Start(tu)).map_err(loi)?;
    let mut b = Vec::with_capacity(dai as usize);
    f.take(dai).read_to_end(&mut b).map_err(loi)?;
    Ok(b)
}

#[cfg(test)]
mod kiem_thu {
    use super::*;

    #[test]
    fn ten_an_toan() {
        assert_eq!(ten_tep_an_toan("C:\\a\\b\\Bản vẽ: 1?.dgn"), "Bản vẽ_ 1_.dgn");
        assert_eq!(ten_tep_an_toan("../.."), "tep");
    }

    #[test]
    fn giai_ma_ten() {
        assert_eq!(giai_ma("B%E1%BA%A3n%20v%E1%BA%BD.dgn").unwrap(), "Bản vẽ.dgn");
        assert!(giai_ma("%Z").is_err());
        assert!(giai_ma("abc%").is_err());
    }

    #[test]
    fn chi_mo_loai_cho_phep() {
        assert!(duoc_mo("du-an.KMZ"));
        assert!(!duoc_mo("x.exe"));
        assert!(!duoc_mo("x.kmz.bat"));
    }

    #[test]
    fn tham_so() {
        let t = tham_so_oda(Path::new("/vao"), Path::new("/ra"), "dxf-sang-dwg", "ACAD2018").unwrap();
        assert_eq!(t[2..], ["ACAD2018", "DWG", "0", "1", "*.DXF"]);
        assert!(tham_so_oda(Path::new("/vao"), Path::new("/ra"), "dxf-sang-dwg", "ACAD2018 & del").is_err());
        assert!(tham_so_oda(Path::new("/vao"), Path::new("/ra"), "khac", "ACAD2018").is_err());
    }

    #[test]
    fn tim_ban_moi_nhat() {
        let goc = std::env::temp_dir().join(format!("oda-thu-{}", std::process::id()));
        for v in ["ODAFileConverter 25.4.0", "ODAFileConverter 26.1.0", "Khac"] {
            let d = goc.join("ODA").join(v);
            std::fs::create_dir_all(&d).unwrap();
            std::fs::write(d.join("ODAFileConverter.exe"), b"").unwrap();
        }
        let p = tim_oda(None, &[goc.clone()]).unwrap();
        assert!(p.to_string_lossy().contains("26.1.0"));
        assert!(tim_oda(None, &[goc.join("khong-co")]).is_none());
        std::fs::remove_dir_all(goc).unwrap();
    }

    #[test]
    fn doc_du_an_chi_nhan_bvtd() {
        let d = std::env::temp_dir().join(format!("du-an-thu-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("Khu tái định cư.BVTD"), b"BVTD1").unwrap();
        std::fs::write(d.join("khac.txt"), b"x").unwrap();
        assert_eq!(doc_du_an_tai(&d.join("Khu tái định cư.BVTD")).unwrap(), b"BVTD1");
        assert!(doc_du_an_tai(&d.join("khac.txt")).is_err());
        assert!(doc_du_an_tai(&d.join("khong-co.bvtd")).is_err());
        assert!(doc_du_an_tai(Path::new("tuong-doi.bvtd")).is_err());
        std::fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn thu_muc_goi() {
        let d = std::env::temp_dir().join(format!("goi-thu-{}", std::process::id()));
        std::fs::create_dir_all(d.join("con.gpmbrung")).unwrap();
        std::fs::write(d.join("mỏ đá.gpmbrung"), b"0123456789").unwrap();
        std::fs::write(d.join("bi-mat.txt"), b"x").unwrap();
        let ds = liet_ke_goi_trong(&d).unwrap();
        assert_eq!(ds.iter().map(|t| (t.ten.as_str(), t.co)).collect::<Vec<_>>(), vec![("mỏ đá.gpmbrung", 10)]);
        assert!(ds[0].sua > 0);
        assert_eq!(doc_doan_goi_trong(&d, "mỏ đá.gpmbrung", 3, 4).unwrap(), b"3456");
        assert_eq!(doc_doan_goi_trong(&d, "mỏ đá.gpmbrung", 8, 40).unwrap(), b"89");
        assert!(doc_doan_goi_trong(&d, "bi-mat.txt", 0, 1).is_err());
        assert!(doc_doan_goi_trong(&d, "../x.gpmbrung", 0, 1).is_err());
        std::fs::write(d.join("nen.gisnen"), b"abc").unwrap();
        assert_eq!(doc_doan_goi_trong(&d, "nen.gisnen", 1, 9).unwrap(), b"bc");
        assert!(doc_doan_goi_trong(&d, "../nen.gisnen", 0, 1).is_err());
        assert_eq!(liet_ke_goi_trong(&d).unwrap().len(), 1);
        assert!(doc_doan_goi_trong(&d, "mỏ đá.gpmbrung", 0, DOAN_TOI_DA + 1).is_err());
        assert!(liet_ke_goi_trong(Path::new("tuong-doi")).is_err());
        assert!(liet_ke_goi_trong(&d.join("khong-co")).is_err());
        std::fs::remove_dir_all(&d).unwrap();
    }
}
