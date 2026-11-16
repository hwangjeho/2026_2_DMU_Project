# ④ 웹 품질 보고서 (Lighthouse: 성능 · 접근성 · SEO · 웹 표준)

- 검토일: 2026-11-16
- 대상: `main` @ `ce6bbc3`, 로컬 실행본 `http://localhost:3000`
- 도구: Lighthouse 12.8.2 (`npx lighthouse@12.8.2`), Chromium 158
- 페이지: 홈, FAQ, 전체 레시피, 레시피 상세 × 모바일·데스크톱 = 8회 측정
- 참고: web-quality-audit 스킬은 이 PC에 설치되어 있지 않아 Lighthouse CLI로 직접 측정했습니다.

## 요약

**SEO 100, 데스크톱 접근성 100으로 우수합니다. 모바일 성능 56~66은 개선이 필요합니다.** 모바일 첫 화면이 5~9초 걸리고, 주원인은 화면 그리기를 막는 외부 CSS와 스크립트입니다.

## 점수

| 페이지 | 모바일 P / A / BP / SEO | 데스크톱 P / A / BP / SEO | 모바일 LCP | 모바일 FCP | CLS |
|---|---|---|---|---|---|
| 홈 | 56 / 90 / 79 / 100 | 80 / 100 / 78 / 100 | 9.9초 | 8.9초 | 0.002 |
| FAQ | 63 / 96 / 79 / 100 | 91 / 100 / 78 / 100 | 6.2초 | 5.7초 | 0.011 |
| 전체 레시피 | 66 / 96 / 79 / 100 | 94 / 100 / 78 / 100 | 5.5초 | 5.2초 | 0.011 |
| 레시피 상세 | 63 / 96 / 79 / 100 | 93 / 100 / 78 / 100 | 6.2초 | 5.8초 | 0 |

P 성능, A 접근성, BP 권장사항. 데스크톱 LCP는 1.2~2.1초, TBT는 모든 측정에서 0~20ms입니다.

## 영역별 해석

### 성능

- **렌더링을 막는 자원:** 홈 기준 7.8초를 줄일 수 있다는 추정입니다.
  - `<head>`의 외부 CSS 6개: Wanted Sans, Phosphor 아이콘 2종, Noto Serif KR, Do Hyeon, 그리고 자체 CSS 3개
  - `</body>` 앞 스크립트 11개(`defer` 없음). 그중 `data.js`가 115KB입니다.
- **무게:** 홈은 요청 73건, 1.5MB입니다. 가장 큰 것은 AdSense 스크립트 166KB, Phosphor 아이콘 CSS 144KB, `data.js` 115KB, `style.css` 80KB.
- **사용하지 않는 코드:** JS 276KB, CSS 100KB를 줄일 수 있다는 추정입니다(홈).
- **장점:** CLS 0.03 이하로 화면이 덜컹거리지 않고, TBT 0~20ms로 조작 반응이 빠릅니다.

### 접근성

- 데스크톱 100, 모바일 90~96.
- 모바일 감점은 이름 없는 메뉴 버튼 4개(`button-name`)와 링크 1개(`link-name`)입니다. 화면이 좁아지면 메뉴 글자가 숨고 아이콘만 남는데, 대체 이름이 없습니다(② 보고서 D1).

### 권장사항 (Best Practices)

- 78~79. 서드파티 쿠키(AdSense)와 브라우저 Issues 패널 경고 때문입니다. 광고를 쓰는 한 일부는 피할 수 없습니다.

### SEO

- 모든 페이지 100.
- 레시피별 정적 페이지, 구조화 데이터(JSON-LD), `sitemap.xml`, `robots.txt`, 페이지별 제목·설명 메타가 확인됩니다.

### 웹 표준

- 모든 페이지에 `lang="ko"`와 viewport 메타가 있고, 확대를 막지 않습니다(`user-scalable=no` 없음).
- 보안 헤더(`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS)가 `vercel.json`에 설정되어 있습니다. CSP에 `script-src`가 없는 점은 ③ 보고서 F2 참고.

## 개선 우선순위

1. **아이콘 CSS 가볍게:** Phosphor CSS 2개(합계 약 150KB+)를 필요한 아이콘만 담은 SVG 스프라이트로 바꾸거나, `media="print" onload="this.media='all'"` 방식으로 비동기 로드합니다.
2. **폰트 연결 미리 열기:** `fonts.googleapis.com`, `fonts.gstatic.com`, `cdn.jsdelivr.net`에 `<link rel="preconnect">`를 추가합니다.
3. **스크립트 `defer`:** 11개 스크립트에 `defer`를 붙이고, `data.js`는 첫 화면에 필요한 부분만 먼저 불러옵니다.
4. **모바일 메뉴 이름:** 아이콘 버튼에 `aria-label` (접근성 점수 회복).

## 측정의 한계

- **로컬 서버라 배포본보다 불리합니다.** 로컬 개발 서버는 압축하지 않고 `cache-control: no-cache`를 보냅니다. 그래서 "텍스트 압축 사용"(홈 최대 339KB)은 Vercel 배포본에서는 대부분 해당하지 않습니다.
- Lighthouse 모바일은 느린 4G와 저사양 CPU를 흉내 내므로 실제 체감과 다를 수 있습니다.
- **정확한 값은 배포 주소(`https://www.refrirecipe.kr`)로 다시 재야 합니다.**

## 증거 위치

- `.gstack/lighthouse/*.json` (8개 원본 보고서. Lighthouse 뷰어에 열 수 있음)
