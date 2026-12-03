; 창 없이 update.ps1을 실행하는 업데이트 도우미.
;  - 예약 작업: updater.exe            (조용히 실행)
;  - 실행 패널의 [지금 업데이트]: updater.exe /interactive  (결과를 알려줌)
Unicode true
!include "FileFunc.nsh"
!include "common.nsh"
Name "${APPNAME} 업데이트"
OutFile "build\updater.exe"
Icon "app.ico"
RequestExecutionLevel user
SilentInstall silent
VIProductVersion "${APPVERQ}"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "${APPNAME} 업데이트"
VIAddVersionKey "FileVersion" "${APPVER}"
VIAddVersionKey "LegalCopyright" " "

Section
  ; 이전 실행이 받아 둔 새 update.ps1이 있으면 교체
  IfFileExists "$EXEDIR\update.ps1.new" 0 +3
    Delete "$EXEDIR\update.ps1"
    Rename "$EXEDIR\update.ps1.new" "$EXEDIR\update.ps1"

  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/interactive" $1
  StrCpy $2 "0"
  IfErrors +2
    StrCpy $2 "1"

  nsExec::Exec '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "$EXEDIR\update.ps1"'
  Pop $3
  StrCmp $2 "1" 0 done
  StrCmp $3 "10" 0 +3
    MessageBox MB_ICONINFORMATION "업데이트를 받았습니다.$\r$\nChrome이 1분 안에 자동으로 새 버전을 불러옵니다."
    Goto done
  StrCmp $3 "0" 0 +3
    MessageBox MB_ICONINFORMATION "이미 최신 버전입니다."
    Goto done
  MessageBox MB_ICONEXCLAMATION "업데이트에 실패했습니다. 인터넷(GitHub) 연결을 확인하세요.$\r$\n자세한 내용: $EXEDIR\update.log"
  done:
SectionEnd
