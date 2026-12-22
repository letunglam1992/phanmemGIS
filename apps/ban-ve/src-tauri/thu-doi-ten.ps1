# Thử trên Windows thật: cài bản mang tên cũ, để dữ liệu mẫu, chạy bộ cài mới như nút "Cập nhật phần mềm".
param([string]$BoCaiMoi)
$ErrorActionPreference = "Stop"
$cu = "$env:RUNNER_TEMP\ban-cu.exe"
Invoke-WebRequest "https://github.com/letunglam1992/phanmemGIS/releases/download/ban-ve-v0.2.26/Ban-ve-Toa-do_0.2.26_x64-setup.exe" -OutFile $cu
function Dung($dk, $ten) { if ($dk) { "ĐẠT: $ten" } else { throw "KHÔNG ĐẠT: $ten" } }
Start-Process $cu -ArgumentList "/S" -Wait
$tmCu = "$env:LOCALAPPDATA\Ban ve Toa do"; $tmMoi = "$env:LOCALAPPDATA\GIS Sơn La"
$menu = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs"; $man = [Environment]::GetFolderPath("Desktop")
$go = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall"
Dung (Test-Path "$tmCu\ban-ve-toa-do.exe") "đã cài bản cũ"
Dung (Test-Path "$man\Ban ve Toa do.lnk") "bản cũ có lối tắt ngoài màn hình"
$dl = "$env:LOCALAPPDATA\vn.sonla.banve-toado"; New-Item -ItemType Directory -Force $dl | Out-Null; Set-Content "$dl\mau-thu.txt" "giu"
Start-Process "$tmCu\ban-ve-toa-do.exe"; Start-Sleep 5   # phần mềm cũ còn mở khi cập nhật
$p = Start-Process $BoCaiMoi -ArgumentList "/P", "/UPDATE" -PassThru
if (-not $p.WaitForExit(180000)) { throw "Bộ cài không tự kết thúc" }
Dung ($p.ExitCode -eq 0) "bộ cài mới kết thúc bình thường"
Dung (Test-Path "$tmMoi\ban-ve-toa-do.exe") "đã cài vào thư mục GIS Sơn La"
Dung (-not (Test-Path "$tmCu\ban-ve-toa-do.exe")) "đã gỡ bản cũ"
Dung (-not (Test-Path "$go\Ban ve Toa do")) "không còn mục gỡ cài đặt tên cũ"
Dung ((Get-ItemProperty "$go\GIS Sơn La").DisplayName -eq "GIS Sơn La") "mục gỡ cài đặt mang tên mới"
Dung ((Test-Path "$menu\GIS Sơn La.lnk") -and (Test-Path "$man\GIS Sơn La.lnk")) "có lối tắt mới"
Dung (-not ((Test-Path "$menu\Ban ve Toa do.lnk") -or (Test-Path "$man\Ban ve Toa do.lnk"))) "không còn lối tắt cũ"
Dung ((Get-Content "$dl\mau-thu.txt") -eq "giu") "dữ liệu còn nguyên"
$lop = (Get-Item "HKCU:\Software\Classes\.bvtd").GetValue("")
$lenh = (Get-Item "HKCU:\Software\Classes\$lop\shell\open\command").GetValue("")
Dung ($lenh -like "*GIS Sơn La*") "tệp .bvtd mở bằng bản mới"
$a = Start-Process "$tmMoi\ban-ve-toa-do.exe" -PassThru; Start-Sleep 8
Dung (-not $a.HasExited) "bản mới mở được"
Stop-Process -Id $a.Id -Force; Start-Sleep 2
# cập nhật lần sau: cài đè lên chính nó
$p = Start-Process $BoCaiMoi -ArgumentList "/P", "/UPDATE" -PassThru; if (-not $p.WaitForExit(180000)) { throw "Cài đè không kết thúc" }
Dung ((Test-Path "$tmMoi\ban-ve-toa-do.exe") -and (Test-Path "$man\GIS Sơn La.lnk")) "cài đè lần sau vẫn đủ"
