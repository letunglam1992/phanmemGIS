//! Vỏ Windows (Tauri 2) của "GIS Sơn La": toàn bộ xử lý dữ liệu chạy ở giao diện (TypeScript/WebAssembly);
//! phần Rust chỉ làm việc cần quyền hệ điều hành: hộp thoại Lưu thành, mở tệp bằng phần mềm mặc định
//! (KMZ → Google Earth Pro), gọi ODA File Converter để chuyển DWG ↔ DXF.

mod cap_nhat;
mod cong_cu;
mod dong_cua_so;
mod goi_mang;
mod may;
mod nhat_ky;

use cong_cu::{doc_doan_goi_trong, duoc_mo, liet_ke_goi_trong, giai_ma, tham_so_oda, ten_tep_an_toan, tim_oda, HUONG_DAN_ODA};
use std::fs;
use std::path::PathBuf;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::Manager;

fn tieu_de(req: &Request<'_>, ten: &str) -> Result<String, String> {
    let v = req.headers().get(ten).ok_or(format!("Thiếu {ten}"))?;
    giai_ma(v.to_str().map_err(|e| e.to_string())?)
}

fn than(req: &Request<'_>) -> Result<Vec<u8>, String> {
    match req.body() {
        InvokeBody::Raw(b) => Ok(b.clone()),
        _ => Err("Dữ liệu tệp không đúng dạng".into()),
    }
}

/// Ghi qua tệp tạm rồi đổi tên: ghi lỗi giữa chừng thì tệp đích giữ nguyên, tệp tạm được dọn.
fn ghi_qua_tam(dich: &std::path::Path, du_lieu: &[u8]) -> Result<(), String> {
    let tam = dich.with_extension("bvtd-tam");
    fs::write(&tam, du_lieu).and_then(|_| fs::rename(&tam, dich)).map_err(|e| {
        let _ = fs::remove_file(&tam);
        format!("Không ghi được {}: {e}", dich.display())
    })
}

/// Thư mục tạm riêng của phần mềm (mỗi lần gọi một thư mục con mới).
fn thu_muc_tam(ten: &str) -> Result<PathBuf, String> {
    let d = std::env::temp_dir().join("ban-ve-toa-do").join(format!("{ten}-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|t| t.as_nanos()).unwrap_or(0)));
    fs::create_dir_all(&d).map_err(|e| format!("Không tạo được thư mục tạm {}: {e}", d.display()))?;
    Ok(d)
}

/// Hộp thoại "Lưu thành" của Windows; người dùng chọn thư mục, tên. Trả đường dẫn đã lưu, None khi bấm Hủy.
#[tauri::command]
async fn luu_tep_chon_noi(app: tauri::AppHandle, da_luu: tauri::State<'_, TepDaLuu>, request: Request<'_>) -> Result<Option<String>, String> {
    let du_lieu = than(&request)?;
    let ten = ten_tep_an_toan(&tieu_de(&request, "ten-tep")?);
    let loai = tieu_de(&request, "loai-tep").unwrap_or_else(|_| "Tệp".into());
    let duoi = ten.rsplit_once('.').map(|(_, d)| d.to_string()).filter(|d| !d.is_empty() && d.len() <= 8);
    let dau = app.path().document_dir().ok();
    let cua_so = app.get_webview_window("main");
    let chon = tauri::async_runtime::spawn_blocking(move || {
        let mut hop = rfd::FileDialog::new().set_title("Chọn nơi lưu tệp").set_file_name(ten);
        if let Some(w) = cua_so.as_ref() {
            hop = hop.set_parent(w);
        }
        if let Some(d) = dau {
            hop = hop.set_directory(d);
        }
        if let Some(d) = duoi.as_deref() {
            hop = hop.add_filter(loai, &[d]);
        }
        hop.save_file()
    })
    .await
    .map_err(|e| e.to_string())?;
    let Some(dich) = chon else { return Ok(None) };
    ghi_qua_tam(&dich, &du_lieu)?;
    da_luu.0.lock().map_err(|e| e.to_string())?.insert(dich.clone());
    Ok(Some(dich.display().to_string()))
}

/// Tệp người dùng đã chọn qua hộp thoại "Lưu thành", hoặc dự án .bvtd đã mở, trong phiên này — chỉ những tệp này được "Lưu" ghi lại không hỏi.
#[derive(Default)]
struct TepDaLuu(std::sync::Mutex<std::collections::HashSet<PathBuf>>);

/// Gọi Cloudflare Workers AI (REST `accounts/{id}/ai/run/{model}`) thay cho webview — API Cloudflare không mở CORS.
/// Chỉ tới api.cloudflare.com; mã tài khoản 32 ký tự hex, tên model dạng `@cf/...`. Khóa không ghi ra nhật ký.
#[tauri::command]
async fn goi_cloudflare_ai(tai_khoan: String, khoa: String, model: String, than_json: String) -> Result<String, String> {
    if tai_khoan.len() != 32 || !tai_khoan.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Account ID Cloudflare phải gồm 32 ký tự 0–9, a–f.".into());
    }
    if !model.starts_with("@cf/") || !model.chars().all(|c| c.is_ascii_alphanumeric() || "@/._-".contains(c)) {
        return Err(format!("Tên model không hợp lệ: {model}"));
    }
    let url = format!("https://api.cloudflare.com/client/v4/accounts/{tai_khoan}/ai/run/{model}");
    let kq = reqwest::Client::new()
        .post(url)
        .bearer_auth(khoa.trim())
        .header("content-type", "application/json")
        .body(than_json)
        .timeout(std::time::Duration::from_secs(120))
        .send()
        .await
        .map_err(|e| format!("Không kết nối được Cloudflare: {}", e.without_url()))?;
    let ma = kq.status();
    let chu = kq.text().await.map_err(|e| e.to_string())?;
    if !ma.is_success() {
        return Err(format!("Cloudflare Workers AI báo lỗi (HTTP {}): {}", ma.as_u16(), chu.chars().take(400).collect::<String>()));
    }
    Ok(chu)
}

/// Thư mục người dùng đã chọn để ghi nhiều tệp (gói bản đồ rừng theo xã). Chỉ ghi vào đúng thư mục này.
#[derive(Default)]
struct ThuMucGhi(std::sync::Mutex<Option<PathBuf>>);

/// Hộp thoại chọn thư mục; trả đường dẫn và danh sách tệp đã có trong đó (để giao diện hỏi trước khi ghi đè).
#[tauri::command]
async fn chon_thu_muc_ghi(app: tauri::AppHandle, tieu_de_hop: String) -> Result<Option<(String, Vec<String>)>, String> {
    let dau = app.path().document_dir().ok();
    let cua_so = app.get_webview_window("main");
    let chon = tauri::async_runtime::spawn_blocking(move || {
        let mut hop = rfd::FileDialog::new().set_title(tieu_de_hop);
        if let Some(w) = cua_so.as_ref() {
            hop = hop.set_parent(w);
        }
        if let Some(d) = dau {
            hop = hop.set_directory(d);
        }
        hop.pick_folder()
    })
    .await
    .map_err(|e| e.to_string())?;
    let Some(d) = chon else { return Ok(None) };
    let co: Vec<String> = fs::read_dir(&d).map_err(|e| format!("Không đọc được {}: {e}", d.display()))?.filter_map(|e| e.ok()).map(|e| e.file_name().to_string_lossy().to_string()).collect();
    *app.state::<ThuMucGhi>().0.lock().map_err(|e| e.to_string())? = Some(d.clone());
    Ok(Some((d.display().to_string(), co)))
}

/// Ghi một tệp vào thư mục đã chọn bằng `chon_thu_muc_ghi`. Tên tệp được làm sạch (không có đường dẫn con).
/// Tệp đã có chỉ bị ghi đè khi giao diện gửi `ghi-de: 1` (người dùng đã xác nhận).
#[tauri::command]
async fn ghi_vao_thu_muc(app: tauri::AppHandle, request: Request<'_>) -> Result<String, String> {
    let du_lieu = than(&request)?;
    let ten = ten_tep_an_toan(&tieu_de(&request, "ten-tep")?);
    let ghi_de = tieu_de(&request, "ghi-de").map(|v| v == "1").unwrap_or(false);
    let thu_muc = app.state::<ThuMucGhi>().0.lock().map_err(|e| e.to_string())?.clone().ok_or("Chưa chọn thư mục ghi")?;
    let dich = thu_muc.join(&ten);
    if dich.exists() && !ghi_de {
        return Err(format!("Đã có tệp {} — không ghi đè khi chưa xác nhận", dich.display()));
    }
    ghi_qua_tam(&dich, &du_lieu)?;
    Ok(dich.display().to_string())
}

/// Chọn thư mục để phần mềm tự tìm gói bản đồ (.gpmbrung), vd. thư mục Google Drive trên máy. Chỉ trả đường dẫn, không đọc gì.
#[tauri::command]
async fn chon_thu_muc_goi(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let cua_so = app.get_webview_window("main");
    tauri::async_runtime::spawn_blocking(move || {
        let mut hop = rfd::FileDialog::new().set_title("Chọn thư mục chứa gói bản đồ");
        if let Some(w) = cua_so.as_ref() {
            hop = hop.set_parent(w);
        }
        hop.pick_folder().map(|d| d.display().to_string())
    })
    .await
    .map_err(|e| e.to_string())
}

/// Hộp thoại chọn tệp dự án .bvtd; chỉ trả đường dẫn (để ghi vào danh sách mở gần đây).
#[tauri::command]
async fn chon_tep_du_an(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let cua_so = app.get_webview_window("main");
    tauri::async_runtime::spawn_blocking(move || {
        let mut hop = rfd::FileDialog::new().set_title("Mở dự án").add_filter("Dự án GIS Sơn La", &["bvtd"]);
        if let Some(w) = cua_so.as_ref() {
            hop = hop.set_parent(w);
        }
        hop.pick_file().map(|d| d.display().to_string())
    })
    .await
    .map_err(|e| e.to_string())
}

/// Đọc tệp dự án theo đường dẫn; từ chối mọi loại tệp khác .bvtd. Tệp đọc được thì "Lưu" ghi lại chính nó, không hỏi nơi lưu.
#[tauri::command]
async fn doc_tep_du_an(da_luu: tauri::State<'_, TepDaLuu>, duong_dan: String) -> Result<Response, String> {
    let p = PathBuf::from(duong_dan);
    let q = p.clone();
    let b = tauri::async_runtime::spawn_blocking(move || cong_cu::doc_du_an_tai(&q)).await.map_err(|e| e.to_string())??;
    da_luu.0.lock().map_err(|e| e.to_string())?.insert(p);
    Ok(Response::new(b))
}

/// Các gói .gpmbrung trong thư mục: (tên, cỡ, thời điểm sửa). Ổ Drive có thể chậm nên chạy ở luồng riêng.
#[tauri::command]
async fn liet_ke_goi(thu_muc: String) -> Result<Vec<(String, u64, u64)>, String> {
    tauri::async_runtime::spawn_blocking(move || Ok(liet_ke_goi_trong(&PathBuf::from(thu_muc))?.into_iter().map(|t| (t.ten, t.co, t.sua)).collect())).await.map_err(|e| e.to_string())?
}

/// Đọc một đoạn của gói .gpmbrung (không đọc loại tệp khác, không ra ngoài thư mục).
#[tauri::command]
async fn doc_doan_goi(thu_muc: String, ten: String, tu: u64, dai: u64) -> Result<Response, String> {
    let b = tauri::async_runtime::spawn_blocking(move || doc_doan_goi_trong(&PathBuf::from(thu_muc), &ten, tu, dai)).await.map_err(|e| e.to_string())??;
    Ok(Response::new(b))
}

/// Các tệp đang ghi dần (dự án lớn, sao lưu): nơi đích → tệp tạm đang mở. Đích chỉ bị thay khi đã ghi đủ.
#[derive(Default)]
struct TepGhiDan(std::sync::Mutex<std::collections::HashMap<PathBuf, (fs::File, PathBuf)>>);

impl TepGhiDan {
    fn mo(&self, dich: PathBuf) -> Result<String, String> {
        let mut g = self.0.lock().map_err(|e| e.to_string())?;
        if g.contains_key(&dich) {
            return Err(format!("{} đang được ghi, chờ xong rồi lưu lại.", dich.display()));
        }
        // tên tạm giữ cả đuôi thật: a.bvtd và a.gpkg cùng lúc không đụng nhau
        let mut ten = dich.file_name().ok_or("Tên tệp không hợp lệ")?.to_os_string();
        ten.push("-tam");
        let tam = dich.with_file_name(ten);
        let f = fs::File::create(&tam).map_err(|e| format!("Không ghi được {}: {e}", tam.display()))?;
        let ra = dich.display().to_string();
        g.insert(dich, (f, tam));
        Ok(ra)
    }
    fn ghi(&self, dich: &std::path::Path, b: &[u8]) -> Result<(), String> {
        use std::io::Write;
        let mut g = self.0.lock().map_err(|e| e.to_string())?;
        let (f, tam) = g.get_mut(dich).ok_or("Chưa chọn nơi lưu tệp")?;
        f.write_all(b).map_err(|e| format!("Không ghi được {}: {e}", tam.display()))
    }
    /// `giu`: ghi xong, đổi tên tệp tạm thành tệp đích; không thì bỏ tệp tạm (tệp đích cũ còn nguyên).
    fn dong(&self, dich: &std::path::Path, giu: bool) -> Result<(), String> {
        let Some((f, tam)) = self.0.lock().map_err(|e| e.to_string())?.remove(dich) else {
            return if giu { Err("Tệp chưa được mở để ghi".into()) } else { Ok(()) };
        };
        let dong = f.sync_all();
        drop(f);
        if !giu {
            let _ = fs::remove_file(&tam);
            return Ok(());
        }
        dong.and_then(|_| fs::rename(&tam, dich)).map_err(|e| {
            let _ = fs::remove_file(&tam);
            format!("Không ghi được {}: {e}", dich.display())
        })
    }
}

/// "Lưu": mở để ghi lại đúng tệp đã mở hoặc đã chọn trong phiên. Từ chối đường dẫn chưa qua hộp thoại.
#[tauri::command]
async fn mo_tep_ghi_lai(da_luu: tauri::State<'_, TepDaLuu>, tep: tauri::State<'_, TepGhiDan>, duong_dan: String) -> Result<String, String> {
    let dich = PathBuf::from(duong_dan);
    if !da_luu.0.lock().map_err(|e| e.to_string())?.contains(&dich) {
        return Err("Tệp này chưa được mở hoặc chọn qua hộp thoại Lưu thành trong phiên làm việc — dùng Lưu thành.".into());
    }
    tep.mo(dich)
}

/// Hộp thoại "Lưu thành" cho tệp lớn; mở tệp tạm cạnh nơi đích để ghi dần bằng `ghi_tiep`.
#[tauri::command]
async fn mo_tep_ghi_dan(app: tauri::AppHandle, ten: String, loai: String) -> Result<Option<String>, String> {
    let ten = ten_tep_an_toan(&ten);
    let duoi = cong_cu::duoi(&ten);
    let dau = app.path().document_dir().ok();
    let cua_so = app.get_webview_window("main");
    let chon = tauri::async_runtime::spawn_blocking(move || {
        let mut hop = rfd::FileDialog::new().set_title("Chọn nơi lưu tệp").set_file_name(ten).add_filter(loai, &[duoi]);
        if let Some(w) = cua_so.as_ref() {
            hop = hop.set_parent(w);
        }
        if let Some(d) = dau {
            hop = hop.set_directory(d);
        }
        hop.save_file()
    })
    .await
    .map_err(|e| e.to_string())?;
    let Some(dich) = chon else { return Ok(None) };
    app.state::<TepGhiDan>().mo(dich).map(Some)
}

/// Ghi thêm một đoạn vào tệp đang mở (tiêu đề `duong-dan`, mã hóa URL).
#[tauri::command]
async fn ghi_tiep(tep: tauri::State<'_, TepGhiDan>, request: Request<'_>) -> Result<(), String> {
    let b = than(&request)?;
    tep.ghi(&PathBuf::from(tieu_de(&request, "duong-dan")?), &b)
}

/// Đóng tệp đang ghi; ghi xong (`giu`) thì tệp đó được "Lưu" ghi lại trong phiên này.
#[tauri::command]
async fn dong_tep_ghi_dan(da_luu: tauri::State<'_, TepDaLuu>, tep: tauri::State<'_, TepGhiDan>, duong_dan: String, giu: bool) -> Result<(), String> {
    let dich = PathBuf::from(duong_dan);
    tep.dong(&dich, giu)?;
    if giu {
        da_luu.0.lock().map_err(|e| e.to_string())?.insert(dich);
    }
    Ok(())
}

/// Ghi tệp vào thư mục tạm rồi mở bằng phần mềm Windows gắn với loại tệp (vd. .kmz → Google Earth Pro).
#[tauri::command]
async fn mo_bang_ung_dung_mac_dinh(request: Request<'_>) -> Result<String, String> {
    let du_lieu = than(&request)?;
    let ten = ten_tep_an_toan(&tieu_de(&request, "ten-tep")?);
    if !duoc_mo(&ten) {
        return Err(format!("Không mở loại tệp này bằng phần mềm khác: {ten}"));
    }
    let p = thu_muc_tam("mo")?.join(&ten);
    fs::write(&p, &du_lieu).map_err(|e| format!("Không ghi được {}: {e}", p.display()))?;
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("explorer").raw_arg(format!("\"{}\"", p.display())).spawn().map_err(|e| format!("Không mở được tệp: {e}"))?;
    }
    #[cfg(not(target_os = "windows"))]
    std::process::Command::new("xdg-open").arg(&p).spawn().map_err(|e| format!("Không mở được tệp: {e}"))?;
    Ok(p.display().to_string())
}

/// Danh sách "Tải xuống gần đây": mở tệp đã xuất bằng phần mềm mặc định, hoặc mở thư mục chứa và chọn sẵn tệp.
/// Chỉ mở tệp còn tồn tại, đúng loại cho phép (không mở tệp chạy được); mở thư mục thì tệp loại nào cũng được.
#[tauri::command]
async fn mo_tep_da_luu(duong_dan: String, thu_muc: bool) -> Result<(), String> {
    let p = PathBuf::from(&duong_dan);
    if !p.is_absolute() || duong_dan.contains('"') {
        return Err(format!("Đường dẫn không hợp lệ: {duong_dan}"));
    }
    if !p.exists() {
        return Err(format!("Không còn tệp ở {duong_dan} (đã xóa, đổi tên hoặc chuyển chỗ)."));
    }
    let la_thu_muc = p.is_dir();
    if !thu_muc && !la_thu_muc && !duoc_mo(&duong_dan) {
        return Err(format!("Không mở loại tệp này bằng phần mềm khác: {duong_dan}"));
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let ts = if thu_muc && !la_thu_muc { format!("/select,\"{duong_dan}\"") } else { format!("\"{duong_dan}\"") };
        std::process::Command::new("explorer").raw_arg(ts).spawn().map_err(|e| format!("Không mở được: {e}"))?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let dich = if thu_muc && !la_thu_muc { p.parent().map(PathBuf::from).unwrap_or(p) } else { p };
        std::process::Command::new("xdg-open").arg(dich).spawn().map_err(|e| format!("Không mở được: {e}"))?;
    }
    Ok(())
}

/// DWG ↔ DXF bằng ODA File Converter đã cài trên máy (không gửi tệp ra ngoài). Trả nội dung tệp kết quả.
#[tauri::command]
async fn chuyen_dwg(request: Request<'_>) -> Result<Response, String> {
    let du_lieu = than(&request)?;
    let ten = ten_tep_an_toan(&tieu_de(&request, "ten-tep")?);
    let chieu = tieu_de(&request, "chieu")?;
    let phien_ban = tieu_de(&request, "phien-ban").unwrap_or_else(|_| "ACAD2018".into());
    let goc: Vec<PathBuf> = ["ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"].iter().filter_map(|k| std::env::var(k).ok()).map(PathBuf::from).collect();
    let exe = tim_oda(std::env::var("ODA_FILE_CONVERTER").ok(), &goc).ok_or(HUONG_DAN_ODA)?;
    let tam = thu_muc_tam("oda")?;
    let (vao, ra) = (tam.join("vao"), tam.join("ra"));
    fs::create_dir_all(&vao).and_then(|_| fs::create_dir_all(&ra)).map_err(|e| e.to_string())?;
    let goc_ten = ten.rsplit_once('.').map(|(g, _)| g.to_string()).unwrap_or(ten.clone());
    let (duoi_vao, duoi_ra) = if chieu == "dwg-sang-dxf" { ("dwg", "dxf") } else { ("dxf", "dwg") };
    fs::write(vao.join(format!("{goc_ten}.{duoi_vao}")), &du_lieu).map_err(|e| e.to_string())?;
    let ts = tham_so_oda(&vao, &ra, &chieu, &phien_ban)?;
    let kq = tauri::async_runtime::spawn_blocking(move || {
        let mut lenh = std::process::Command::new(&exe);
        lenh.args(&ts);
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            lenh.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        lenh.output()
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| format!("Không chạy được ODA File Converter: {e}"))?;
    let dich = fs::read_dir(&ra).map_err(|e| e.to_string())?.flatten().map(|t| t.path()).find(|p| p.extension().map(|d| d.to_string_lossy().eq_ignore_ascii_case(duoi_ra)).unwrap_or(false));
    let ket_qua = match dich {
        Some(p) => fs::read(&p).map_err(|e| e.to_string()),
        None => Err(format!(
            "ODA File Converter không tạo được tệp {}: {}",
            duoi_ra.to_uppercase(),
            String::from_utf8_lossy(&kq.stdout).lines().chain(String::from_utf8_lossy(&kq.stderr).lines()).filter(|l| !l.trim().is_empty()).take(5).collect::<Vec<_>>().join(" · ")
        )),
    };
    let _ = fs::remove_dir_all(&tam);
    Ok(Response::new(ket_qua?))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _khoa_do_hoa = may::ap_do_hoa_nhe();
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().pubkey(cap_nhat::KHOA_CONG_KHAI.trim()).build())
        .manage(goi_mang::HuyTai::default())
        .manage(cap_nhat::BanCho::default())
        .manage(nhat_ky::NhatKy::default())
        .manage(ThuMucGhi::default())
        .manage(TepDaLuu::default())
        .manage(TepGhiDan::default())
        .manage(dong_cua_so::TrangThaiDong::default())
        .on_window_event(dong_cua_so::su_kien)
        .invoke_handler(tauri::generate_handler![luu_tep_chon_noi, mo_tep_ghi_lai, goi_cloudflare_ai, mo_bang_ung_dung_mac_dinh, mo_tep_da_luu, chuyen_dwg, chon_thu_muc_ghi, ghi_vao_thu_muc, chon_thu_muc_goi, chon_tep_du_an, doc_tep_du_an, liet_ke_goi, doc_doan_goi, mo_tep_ghi_dan, ghi_tiep, dong_tep_ghi_dan, cap_nhat::cap_nhat_kiem_tra, cap_nhat::cap_nhat_cai_dat, goi_mang::goi_mang_danh_muc, goi_mang::goi_mang_tai, goi_mang::goi_mang_dung, goi_mang::goi_mang_don, dong_cua_so::dat_chua_luu, dong_cua_so::da_nhan_hoi_dong, dong_cua_so::dong_phan_mem, may::bo_nho_may, may::dat_do_hoa_nhe, nhat_ky::nhat_ky_mo, nhat_ky::nhat_ky_ghi, nhat_ky::nhat_ky_doc])
        .build(tauri::generate_context!())
        .expect("Không khởi động được ứng dụng")
        .run(|app, e| {
            if let tauri::RunEvent::Exit = e {
                nhat_ky::ket_thuc(&app.state::<nhat_ky::NhatKy>(), "Đóng phần mềm");
            }
        });
}

#[cfg(test)]
mod kiem_thu {
    use super::*;

    #[test]
    fn ghi_dan_giu_tep_cu_toi_khi_xong() {
        let d = thu_muc_tam("thu-dan").unwrap();
        let (a, b) = (d.join("a.bvtd"), d.join("b.bvtd"));
        fs::write(&a, b"cu").unwrap();
        let t = TepGhiDan::default();
        t.mo(a.clone()).unwrap();
        t.mo(b.clone()).unwrap();
        assert!(t.mo(a.clone()).is_err()); // đang ghi dở, không mở chồng
        t.ghi(&a, b"mo").unwrap();
        t.ghi(&b, b"khac").unwrap();
        t.ghi(&a, b"i").unwrap();
        assert_eq!(fs::read(&a).unwrap(), b"cu");
        t.dong(&a, true).unwrap();
        t.dong(&b, false).unwrap();
        assert_eq!(fs::read(&a).unwrap(), b"moi");
        assert_eq!(fs::read_dir(&d).unwrap().count(), 1); // hủy: không để lại tệp nào
        assert!(t.ghi(&a, b"x").is_err() && t.dong(&a, true).is_err());
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn ghi_qua_tam_loi_thi_don_tep_tam() {
        let d = thu_muc_tam("thu").unwrap();
        let dich = d.join("a.bvtd");
        ghi_qua_tam(&dich, b"mot").unwrap();
        ghi_qua_tam(&dich, b"hai").unwrap();
        assert_eq!(fs::read(&dich).unwrap(), b"hai");
        // đích là một thư mục có tệp: đổi tên không được, tệp tạm phải được xóa
        let dich2 = d.join("b.bvtd");
        fs::create_dir_all(dich2.join("con")).unwrap();
        assert!(ghi_qua_tam(&dich2, b"ba").is_err());
        assert!(!d.join("b.bvtd-tam").exists() && dich2.join("con").exists());
        let _ = fs::remove_dir_all(&d);
    }
}
