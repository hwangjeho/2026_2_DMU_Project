# 🧊 냉장고 퍼먹기 — 자취생 전용 요리 추천

냉장고에 있는 재료를 고르면 한식·양식·중식·일식 레시피를 추천해 주는 웹입니다.
인분에 맞춘 계량과 대략적인 칼로리도 함께 보여줍니다.
빌드 도구 없이 순수 HTML/CSS/JS로 동작하고, 즐겨찾기는 Supabase에 저장합니다.

## 기능

- **재료 고르기 (드롭다운)**
  - "재료 고르기" 버튼 → 카테고리(육류·해산물·계란/유제품·채소·밥/면/빵·가공식품/반찬·양념/소스) → 체크박스로 재료 선택
  - 재료 검색, 카테고리별 전체 선택, 고른 재료 태그(✕로 빼기)
  - 기본 양념(소금·설탕·간장·식용유·후추)은 목록에 없고 항상 있다고 봄. 레시피에는 "기본"으로 표시
    (`data.js`의 `ALWAYS`에서 관리. 고추장·케첩·전분가루 같은 나머지 양념·소스는 직접 선택)
- **추천 요리** — 한식 15 · 양식 6 · 중식 6 · 일식 6, 총 33가지
  - 지금 바로 만들 수 있는 요리 / 필수 재료가 1~2개만 부족한 요리
  - 한식 · 양식 · 중식 · 일식 탭으로 거르기
- **레시피**
  - 계량은 종이컵 · 밥숟가락 · 티스푼 · 꼬집 · 개 · 줌 단위만 사용 (ml, g 없음)
  - 1~10인분 선택 → 재료 양과 조리 순서 속 계량이 함께 바뀜
  - 1인분 / 전체 칼로리, 한 끼 권장량(700kcal) 대비 게이지
  - 요리마다 셰프의 팁
- **즐겨찾기** (Supabase)
  - 이메일 회원가입 / 로그인
  - 레시피를 인분, 그때 고른 재료와 함께 저장
  - 즐겨찾기 탭에서 다시 보기, "이 재료로 다시 찾기", 삭제

## 로컬에서 실행하기

```bash
npm install      # 처음 한 번만
npm run dev      # → http://localhost:3000
```

Node.js 없이 `web/index.html`을 더블클릭해서 열어도 동작합니다.

`web/js/config.js`가 비어 있으면 **데모 모드**로 동작합니다. 로그인 없이 즐겨찾기가 이 브라우저(localStorage)에만 저장됩니다.

## Supabase 연결 (즐겨찾기)

1. [supabase.com](https://supabase.com)에서 새 프로젝트를 만듭니다.
2. **SQL Editor → New query**에 [`supabase/schema.sql`](supabase/schema.sql) 내용을 전부 붙여넣고 **Run**.
   `favorites` 테이블과 "본인 것만 보기/추가/수정/삭제" 보안 정책(RLS)이 만들어집니다.
3. 대시보드의 **Connect** 버튼(또는 Project Settings → API Keys)에서 **Project URL**과 **Publishable key**(예전 이름: anon public key)를 복사해 [`web/js/config.js`](web/js/config.js)에 넣습니다.
   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_KEY: 'sb_publishable_...',
   ```
   > secret key / service_role key는 절대 넣지 마세요. 브라우저에 공개되는 코드입니다.
4. **이메일 인증 설정** (Authentication → Sign In / Providers → Email → *Confirm email*)
   - 개발 중에는 **끄는 것**을 추천합니다. 가입하자마자 로그인됩니다.
   - 켜 두면 가입 후 메일의 인증 링크를 눌러야 로그인할 수 있습니다. 이때는 Authentication → URL Configuration의 **Site URL / Redirect URLs**에 `http://localhost:3000`과 Vercel 배포 주소를 추가하세요.

## 배포 (Vercel)

GitHub `main` 브랜치에 push하면 연결된 Vercel 프로젝트가 자동으로 배포합니다.
[`vercel.json`](vercel.json)이 배포 폴더를 `web/`으로 지정합니다. `supabase/`, `package.json` 등은 사이트에 공개되지 않습니다.

## 폴더 구조

```
package.json           npm run dev (로컬 서버)
vercel.json            Vercel 배포 설정
supabase/schema.sql    즐겨찾기 테이블 + RLS 정책 (SQL Editor에서 실행)
web/                   ← 실제 웹사이트 (이 폴더만 배포됨)
├─ index.html          화면 뼈대 (재료 드롭다운, 추천 결과, 즐겨찾기, 레시피/로그인 팝업)
├─ css/style.css       색상 토큰(라이트/다크), 레이아웃, 모바일 규칙(파일 아래쪽)
└─ js/
   ├─ config.js        Supabase URL / 키
   ├─ data.js          재료 · 카테고리 · 레시피(계량 · 칼로리 · 셰프 팁)  ← 데이터는 여기만
   ├─ store.js         로그인 · 즐겨찾기 (Supabase / 데모 모드)
   └─ main.js          재료 선택 → 요리 추천 → 레시피 화면 → 즐겨찾기
```

## 레시피 추가하기

[`web/js/data.js`](web/js/data.js)의 `RECIPES`에 항목을 넣으면 화면에 바로 반영됩니다.

```js
{
  id: 'corn-cheese', name: '콘치즈', emoji: '🌽', cuisine: 'western', time: 10, level: 1,
  items: [
    // [재료 id, 1인분 양, 단위, 1인분 kcal, 선택 재료 여부, 메모]
    ['corn', 0.5, '종이컵', 80],
    ['mayo', 1, '밥숟가락', 80],
    ['mozz', 1, '줌', 90],
    ['sugar', 0.5, '밥숟가락', 20, OPT],
  ],
  steps: [
    // {재료 id} 자리에 인분에 맞춘 양이 들어감
    '콘({corn})의 물기를 빼고 마요네즈({mayo}), 설탕({sugar})과 섞는다.',
    '피자치즈({mozz})를 올려 전자레인지에 2분 돌린다.',
  ],
  tip: '팬에 버터를 두르고 구우면 가장자리가 바삭해져요.',
},
```

- 재료 id는 `INGREDIENTS`에 있어야 합니다. 새 재료(`corn` 등)는 `INGREDIENTS`에 먼저 추가하세요.
- 양이 0이면 인분과 관계없이 단위 글자를 그대로 보여줍니다. (`['pepper', 0, '약간', 0, OPT]`)
- 칼로리는 일반적인 식품 영양 정보를 바탕으로 한 대략적인 추정치입니다.

## 다음 단계 아이디어

- 레시피 데이터를 Supabase로 옮기고 사용자가 직접 레시피 등록
- 하루 식단 기록 (먹은 요리 칼로리 합계)
- 유통기한 임박 재료를 우선 소진하는 추천
- 1인분 예상 비용 표시
