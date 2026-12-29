# Xsky 웹 게임
- 로컬 실행: `npm ci && npm start` → http://localhost:8080
- Render: New → Blueprint → 이 저장소 선택. 도메인을 연결한 뒤에는 환경 변수 `SITE_URL=https://내도메인`을 추가합니다.
- 구글 등록: Search Console의 HTML 태그 값을 환경 변수 `GOOGLE_SITE_VERIFICATION`에 넣습니다.
- `public/index.html`은 소개 페이지, `public/play/`는 Godot 'Web' 내보내기 결과입니다. 게임을 새로 내보내면 `public/play/`를 바꾸고 `gh-pages` 브랜치에도 `public/` 내용을 올립니다.

## 데이터와 글꼴 출처
위성사진 Esri, Maxar, Earthstar Geographics · 지형 Mapzen, AWS Terrain Tiles · 공항 배치 OpenStreetMap 기여자 · 기상 NOAA/NWS · 항공 교통 adsb.lol(ODbL) · 글꼴 Noto Sans KR, Noto Emoji(OFL)
