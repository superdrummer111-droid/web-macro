# 웹 단축어 매크로 (WebMacro)

등록한 사이트를 열고, 메뉴·표·입력칸을 **위치가 아닌 이름으로** 찾아 단계별로 실행하는 Chrome 확장 프로그램입니다.
(메뉴 펼치기 경로, 체크 항목, 표 셀 우클릭, 클립보드 복사/붙여넣기, 키 입력, 멈춤 확인, 기록 모드 등)

## 설치 (Windows)
1. 공유받은 `WebMacro_Setup_x.y.z.exe`를 실행합니다(관리자 권한 불필요).
2. 마지막 화면의 안내대로 Chrome `chrome://extensions` → **개발자 모드** 켜기 →
   **압축해제된 확장 프로그램을 로드합니다** → `%LOCALAPPDATA%\WebMacro\extension` 선택.
3. 툴바 퍼즐 아이콘에서 '웹 단축어 매크로'를 고정합니다.

## 자동 업데이트
- 이 저장소 `main`의 `extension/manifest.json` 버전이 올라가면,
  PC의 예약 작업(2시간마다) 또는 실행 패널의 **[지금 업데이트]** 가 새 파일을 받아 설치 폴더에 덮어씁니다.
- Chrome은 1분 안에 새 버전을 스스로 다시 불러옵니다. (그대로면 `chrome://extensions`에서 ↻)
- 시작 메뉴 → 웹 단축어 매크로 → **지금 업데이트** 로 수동 실행도 가능합니다.
- 회사 네트워크에서 `github.com`, `raw.githubusercontent.com`, `codeload.github.com` 접속이 가능해야 합니다.

## 개발
```bash
npm install
npx playwright install chromium
npm test
```
구조·규칙·디버깅 방법은 [AGENTS.md](AGENTS.md)를 보세요. 사용법은 [extension/README.md](extension/README.md).
