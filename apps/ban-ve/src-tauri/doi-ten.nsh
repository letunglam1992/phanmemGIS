; Phần mềm đổi tên từ "Ban ve Toa do" sang "GIS Sơn La" (12/2026). NSIS nhận biết bản đã cài theo tên,
; nên phải tự gỡ bản mang tên cũ; nếu không, máy có hai phần mềm và lối tắt cũ vẫn mở bản cũ.
; Dữ liệu (gói bản đồ, cài đặt, bản tự lưu) nằm theo identifier, không đổi; gỡ im lặng (/S) không xóa dữ liệu.
!define TEN_CU "Ban ve Toa do"
Var ThuMucCu
Var CoLoiTatCu

!macro NSIS_HOOK_PREINSTALL
  StrCpy $CoLoiTatCu 0
  ReadRegStr $ThuMucCu HKCU "Software\${MANUFACTURER}\${TEN_CU}" ""
  ${If} $ThuMucCu == ""
    StrCpy $ThuMucCu "$LOCALAPPDATA\${TEN_CU}"
  ${EndIf}
  ${If} ${FileExists} "$ThuMucCu\uninstall.exe"
  ${AndIf} $ThuMucCu != $INSTDIR
    ${If} ${FileExists} "$DESKTOP\${TEN_CU}.lnk"
      StrCpy $CoLoiTatCu 1
    ${EndIf}
    DetailPrint "Gỡ bản mang tên cũ, giữ nguyên dữ liệu…"
    ; _?= để chờ gỡ xong mới cài tiếp; phải là tham số cuối, không đặt trong ngoặc kép
    ExecWait '"$ThuMucCu\uninstall.exe" /S _?=$ThuMucCu'
    ${IfNot} ${FileExists} "$ThuMucCu\ban-ve-toa-do.exe"
      Delete "$ThuMucCu\uninstall.exe"
      RMDir "$ThuMucCu"
      DeleteRegKey HKCU "Software\${MANUFACTURER}\${TEN_CU}"
    ${EndIf}
  ${Else}
    StrCpy $ThuMucCu ""
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Chạy từ nút "Cập nhật phần mềm" thì bộ cài không tự tạo lối tắt: tạo thay cho lối tắt cũ vừa gỡ
  ${If} $ThuMucCu != ""
    CreateShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    ${If} $CoLoiTatCu = 1
      CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    ${EndIf}
  ${EndIf}
!macroend
