; 웹 단축어 매크로 Windows 설치 프로그램 (사용자별 설치, 관리자 권한 불필요)
Unicode true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!include "common.nsh"

Name "${APPNAME} ${APPVER}"
OutFile "build\WebMacro_Setup_${APPVER}.exe"
InstallDir "$LOCALAPPDATA\WebMacro"
InstallDirRegKey HKCU "${REGKEY}" "InstallLocation"
RequestExecutionLevel user
BrandingText "${APPNAME} ${APPVER}"
VIProductVersion "${APPVERQ}"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "${APPNAME} 설치"
VIAddVersionKey "FileVersion" "${APPVER}"
VIAddVersionKey "ProductVersion" "${APPVER}"
VIAddVersionKey "LegalCopyright" " "

!define MUI_ICON "app.ico"
!define MUI_UNICON "app.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "${APPNAME} 설치"
!define MUI_WELCOMEPAGE_TEXT "등록한 사이트를 열고, 메뉴·표·입력칸을 위치가 아닌 이름으로 찾아 단계별로 실행하는 Chrome 매크로입니다.$\r$\n$\r$\n설치가 끝나면 Chrome 확장 프로그램 화면이 열리고, 한 번만 연결하는 방법을 안내합니다.$\r$\n$\r$\n설치 전에 Chrome을 업데이트해 두세요."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "지금 Chrome에 연결하기 (안내 표시)"
!define MUI_FINISHPAGE_RUN_FUNCTION RunConnect
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\extension\README.md"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "사용 설명서 열기"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"

Function RunConnect
  !insertmacro ConnectChrome "$INSTDIR\extension"
FunctionEnd

Section "설치"
  SetOutPath "$INSTDIR"
  ; 이전 버전 파일 정리 (설정·작업은 Chrome에 저장되므로 유지됨)
  RMDir /r "$INSTDIR\extension"
  File /r "..\extension"
  File "..\tools\update.ps1"
  File "build\updater.exe"
  File "build\connect.exe"
  File "app.ico"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME} - Chrome에 연결.lnk" "$INSTDIR\connect.exe" "" "$INSTDIR\app.ico"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\사용 설명서.lnk" "$INSTDIR\extension\README.md"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\설치 폴더 열기.lnk" "$INSTDIR\extension"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME} 제거.lnk" "$INSTDIR\uninstall.exe"

  ; 자동 업데이트: 실행 패널의 [지금 업데이트] 링크(webmacro-update://) + 2시간마다 조용히 확인
  WriteRegStr HKCU "Software\Classes\webmacro-update" "" "URL:WebMacro Update"
  WriteRegStr HKCU "Software\Classes\webmacro-update" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\webmacro-update\shell\open\command" "" '"$INSTDIR\updater.exe" /interactive "%1"'
  nsExec::Exec 'schtasks /Create /F /TN "WebMacroUpdate" /SC HOURLY /MO 2 /TR "\"$INSTDIR\updater.exe\""'
  Pop $0
  CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME} 지금 업데이트.lnk" "$INSTDIR\updater.exe" "/interactive" "$INSTDIR\app.ico"

  WriteRegStr HKCU "${REGKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "${APPVER}"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\app.ico"
  WriteRegStr HKCU "${REGKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${REGKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${REGKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  RMDir /r "$INSTDIR\extension"
  nsExec::Exec 'schtasks /Delete /F /TN "WebMacroUpdate"'
  Pop $0
  DeleteRegKey HKCU "Software\Classes\webmacro-update"
  Delete "$INSTDIR\updater.exe"
  Delete "$INSTDIR\update.ps1"
  Delete "$INSTDIR\update.ps1.new"
  Delete "$INSTDIR\update.log"
  Delete "$INSTDIR\last-update.txt"
  Delete "$INSTDIR\connect.exe"
  Delete "$INSTDIR\app.ico"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  DeleteRegKey HKCU "${REGKEY}"
  MessageBox MB_ICONINFORMATION "파일을 제거했습니다.$\r$\nChrome의 chrome://extensions 화면에서 '${APPNAME}' 카드의 [삭제]도 눌러 주세요."
SectionEnd
