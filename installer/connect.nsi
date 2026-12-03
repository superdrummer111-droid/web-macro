; 시작 메뉴용 'Chrome에 연결' 도우미 (창 없이 안내만 표시)
Unicode true
!include "common.nsh"
Name "${APPNAME} - Chrome에 연결"
OutFile "build\connect.exe"
Icon "app.ico"
RequestExecutionLevel user
SilentInstall silent
VIProductVersion "${APPVERQ}"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "${APPNAME} - Chrome에 연결"
VIAddVersionKey "FileVersion" "${APPVER}"
VIAddVersionKey "LegalCopyright" " "

Section
  !insertmacro ConnectChrome "$EXEDIR\extension"
SectionEnd
