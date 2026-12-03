; 공용: 클립보드 복사 + Chrome 확장 화면 열기 + 연결 안내
!define APPNAME "웹 단축어 매크로"
!ifndef APPVER
  !define APPVER "0.0.0"
!endif
!define APPVERQ "${APPVER}.0"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\WebMacro"

Function CopyToClipboard ; 스택: 문자열
  Exch $0
  Push $1
  Push $2
  Push $3
  System::Call 'user32::OpenClipboard(p 0) i'
  System::Call 'user32::EmptyClipboard() i'
  StrLen $1 $0
  IntOp $1 $1 + 1
  IntOp $1 $1 * 2
  System::Call 'kernel32::GlobalAlloc(i 2, p r1) p .r2'
  System::Call 'kernel32::GlobalLock(p r2) p .r3'
  System::Call 'kernel32::lstrcpyW(p r3, w r0) p'
  System::Call 'kernel32::GlobalUnlock(p r2) i'
  System::Call 'user32::SetClipboardData(i 13, p r2) p'
  System::Call 'user32::CloseClipboard() i'
  Pop $3
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

; $R9 = 확장 폴더 경로
!macro ConnectChrome EXTDIR
  Push "${EXTDIR}"
  Call CopyToClipboard
  ; Chrome 경로 찾기
  ReadRegStr $R8 HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" ""
  StrCmp $R8 "" 0 +2
  ReadRegStr $R8 HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" ""
  StrCmp $R8 "" 0 +2
  ReadRegStr $R8 HKLM "Software\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" ""
  StrCmp $R8 "" 0 wm_found
    MessageBox MB_ICONEXCLAMATION "Google Chrome을 찾지 못했습니다.$\r$\nChrome을 설치한 뒤 시작 메뉴의 '${APPNAME} - Chrome에 연결'을 실행하세요."
    Goto wm_done
  wm_found:
  Exec '"$R8" "chrome://extensions/"'
  MessageBox MB_ICONINFORMATION "Chrome 확장 프로그램 화면을 열었습니다. 한 번만 아래처럼 연결하세요.$\r$\n$\r$\n  1) 오른쪽 위 [개발자 모드]를 켭니다.$\r$\n  2) [압축해제된 확장 프로그램을 로드합니다]를 누릅니다.$\r$\n  3) 폴더 선택 창 위쪽 주소칸을 클릭하고 Ctrl+V → Enter → [폴더 선택]$\r$\n     (폴더 경로가 이미 복사되어 있습니다)$\r$\n$\r$\n  폴더: ${EXTDIR}$\r$\n$\r$\n이미 연결해 두었다면(업데이트) 확장 카드의 새로고침(↻) 버튼만 누르면 됩니다.$\r$\n연결 후 툴바의 퍼즐 아이콘에서 '${APPNAME}'을 고정(핀)하세요."
  wm_done:
!macroend
