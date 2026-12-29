# Xsky 웹 게임
- 로컬 실행: `npm ci && npm start` → http://localhost:8080
- Render: New → Blueprint → 이 저장소 선택. 도메인을 연결한 뒤에는 환경 변수 `SITE_URL=https://내도메인`을 추가합니다.
- 구글 등록: Search Console의 HTML 태그 값을 환경 변수 `GOOGLE_SITE_VERIFICATION`에 넣습니다.
- `public/index.html`은 소개 페이지, `public/play/`는 Godot 'Web' 내보내기 결과입니다. 게임을 새로 내보내면 `public/play/`를 바꾸고 `gh-pages` 브랜치에도 `public/` 내용을 올립니다.

## 계정 (Firebase)
1. https://console.firebase.google.com 에서 프로젝트를 만들고 웹 앱(`</>`)을 추가합니다.
2. Authentication → 로그인 방법에서 **이메일/비밀번호**와 **Google**을 켭니다. 설정 → 승인된 도메인에 `iclu0619.github.io`(와 내 도메인)를 추가합니다.
3. Firestore Database를 프로덕션 모드로 만들고, 규칙에 `accounts/firestore.rules` 내용을 붙여 넣고 게시합니다.
4. 웹 앱 설정값을 `public/firebase-config.js`의 `null` 자리에 넣습니다. 이 값은 공개되어도 됩니다. 서비스 계정 키(JSON)는 절대 넣지 마세요.

`accounts/`를 고치거나 게임을 새로 내보낸 뒤에는 `cd accounts && npm ci && npm run build`를 실행합니다.

## 데이터와 글꼴 출처
위성사진 Esri, Maxar, Earthstar Geographics · 지형 Mapzen, AWS Terrain Tiles · 공항 배치 OpenStreetMap 기여자 · 기상 NOAA/NWS · 항공 교통 adsb.lol(ODbL) · 글꼴 Noto Sans KR, Noto Emoji(OFL)
