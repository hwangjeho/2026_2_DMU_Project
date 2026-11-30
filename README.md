<div align="center">

# 냉장고 퍼먹기

**냉장고에 남은 재료로 차리는 오늘의 한 끼**

재료만 고르면 지금 바로 만들 수 있는 자취 요리를 찾아 주는 웹 서비스

[**사이트 바로가기 → www.refrirecipe.kr**](https://www.refrirecipe.kr)

![HTML](https://img.shields.io/badge/HTML%2FCSS%2FJS-빌드_도구_없음-3b4a3f)
![Supabase](https://img.shields.io/badge/Supabase-Auth%20·%20DB%20·%20Storage-3ECF8E?logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-Serverless%20·%20Cron-000000?logo=vercel&logoColor=white)
![AI](https://img.shields.io/badge/AI_셰프-Gemini%20/%20OpenAI-4285F4)
![PWA](https://img.shields.io/badge/PWA-오프라인_지원-5A0FC8)

<img src="docs/images/home.jpg" alt="냉장고 퍼먹기 첫 화면: 왼쪽에 소개 문구, 오른쪽에 재료를 담은 냉장고" width="860" />

</div>

<br />

## 왜 만들었나요

> "냉장고에 이것밖에 없는데 뭘 해 먹지?"

자취생은 재료를 사 두고도 무엇을 만들지 몰라 버리거나, 결국 배달을 시키곤 합니다.
**냉장고 퍼먹기**는 냉장고에 있는 재료를 체크하기만 하면 **지금 바로 만들 수 있는 요리**와 **재료 1~2개만 더 있으면 되는 요리**를 보여 줍니다.
계량은 저울 대신 **종이컵과 밥숟가락**으로, 양은 모두 **1인분 기준**으로 적어 처음 요리하는 사람도 따라 할 수 있게 했습니다.

| | |
|---|---|
| 🥘 **레시피** | 직접 정리한 92가지 (한식 39 · 양식 19 · 중식 16 · 일식 18) |
| 🥬 **재료** | 11개 카테고리, 210가지 |
| 🤖 **AI 셰프** | 목록에 없는 조합도 AI가 1인분 레시피를 새로 만들어 줌 |
| 📱 **어디서나** | 모바일 우선 반응형, 홈 화면에 설치(PWA), 오프라인 지원 |

<br />

## 주요 기능

### 1. 재료 고르기 → 만들 수 있는 요리 추천

<table>
<tr>
<td width="50%"><img src="docs/images/picker.jpg" alt="카테고리별 재료 선택 패널" /></td>
<td width="50%"><img src="docs/images/results.jpg" alt="바로 만들 수 있는 요리와 재료 1~2개가 부족한 요리 목록" /></td>
</tr>
<tr>
<td>카테고리별로 고르거나 이름으로 검색 (띄어쓰기 무시).<br />소금 · 설탕 · 간장 · 식용유 · 후추는 항상 있다고 봐요.</td>
<td><b>바로 만들 수 있는 요리</b>와 <b>1~2개만 더 있으면 되는 요리</b>를 나눠 보여 주고,<br /><code>10분 컷</code> <code>쉬움</code> <code>설거지 적게</code> <code>불 없이</code> <code>500kcal 이하</code>로 거를 수 있어요.</td>
</tr>
</table>

### 2. 따라 하기 쉬운 레시피

<table>
<tr>
<td width="62%"><img src="docs/images/recipe.jpg" alt="레시피 팝업: 사진, 인분 조절, 칼로리, 요리 모드 버튼" /></td>
<td width="38%"><img src="docs/images/mobile-recipe.jpg" alt="모바일 레시피 페이지" /></td>
</tr>
</table>

- **1~10인분 조절**: 재료 양과 조리 순서 속 계량이 함께 바뀌어요. g · ml과 밥숟가락 · 종이컵을 함께 표시합니다.
- **칼로리 · 재료비**: 1인분 칼로리와 한 끼 권장량 대비 비율, 그날 시세(KAMIS)로 계산한 재료비를 보여 줘요.
- **요리 모드**: 한 단계씩 큰 글씨로 보여 주고, "3분 끓인다" 같은 문장은 **타이머 버튼**이 돼요. 요리하는 동안 화면이 꺼지지 않아요.
- **레시피마다 별도 페이지** (`/recipe/kimchi-fried-rice`): 검색엔진용 구조화 데이터(JSON-LD)와 공유 미리보기(Open Graph)가 들어가요.

### 3. AI 셰프

목록에 없는 재료 조합이어도 이름을 적으면 AI가 **집에 있는 기본 양념만으로 만드는 1인분 레시피**를 새로 만들어 줘요.
API 키는 서버(Vercel 함수)에만 두고, 응답은 JSON 형식으로 강제하고, 같은 요청은 캐시해서 토큰을 아껴요.
비회원 하루 5회, 회원 100회, 사이트 전체 900회로 사용량을 제한합니다.

### 4. 오늘 뭐 먹지? · 결과 공유

<table>
<tr>
<td width="34%"><img src="docs/images/share-story.jpg" alt="인스타그램 스토리용 결과 공유 이미지" /></td>
<td>

- **오늘 뭐 먹지?**: 만들 수 있는 요리 중 하나를 뽑아 줘요. 설문 없이 **즐겨찾기 · 최근 본 레시피 · 요리 기록**으로 취향을 짐작해, 자주 보는 종류와 재료가 비슷한 요리가 더 잘 나와요. 같은 메뉴를 반복해서 먹는 사람인지, 금방 질리는 사람인지도 반영해요.
- **결과 이미지 공유**: 고른 재료와 추천 요리 TOP 3를 **인스타그램 스토리용(9:16)** 이나 **게시물용(4:5)** 이미지로 만들어요. 에브리타임에 붙여 넣을 글과 링크도 한 번에 복사할 수 있어요.

</td>
</tr>
</table>

### 5. 내 부엌 · 커뮤니티

- **요리 도장판**: 요리를 완성하면 달력에 도장을 찍고, 이번 달 집밥 횟수와 아낀 배달비를 보여 줘요.
- **장보기 목록**: 레시피에서 부족한 재료를 담고, 산 재료는 체크하면 바로 냉장고에 들어가요.
- **오늘의 세 끼** (회원): AI가 냉장고 재료로 탄단지 균형에 맞춰 아침 · 점심 · 저녁을 골라 줘요.
- **모두의 레시피**: 사용자가 직접 올리는 레시피. 사진, 추천, 별점 후기, 신고 기능과 주간 챌린지 · 이달의 자취 셰프가 있어요.
- **즐겨찾기 · 내 냉장고 동기화**: 로그인하면 다른 기기에서도 같은 냉장고와 즐겨찾기를 볼 수 있어요.

### 6. 운영 도구

- **관리자 페이지** (`/admin`): 회원 · 레시피 · 후기 · AI 사용량 대시보드, 회원 정지, 레시피 숨기기, 신고 처리를 할 수 있어요.
- **레시피 추가 우선순위**: AI 셰프에 자주 넣은 재료와 **검색 결과가 0건이었던 재료 조합**을 익명으로 모아, 어떤 레시피부터 추가할지 데이터로 정해요.
- **방문 흐름 분석**: 재료 선택 → 결과 확인 → 레시피 열람 → 요리 모드 → 공유 단계별 이벤트로 어디서 이탈하는지 확인해요 (방문 통계에 동의한 경우만).

<br />

## 기술 스택

| 구분 | 사용 기술 |
|---|---|
| **프론트엔드** | HTML · CSS · JavaScript (프레임워크, 번들러 없음) |
| **정적 페이지 생성** | Node.js 빌드 스크립트: 레시피 · 재료 · 가이드 페이지, sitemap, RSS |
| **백엔드** | Vercel Serverless Functions (AI 셰프, 아이디 로그인, 회원 탈퇴, 관리자, 시세 수집) |
| **데이터베이스 · 인증** | Supabase (PostgreSQL + RLS 보안 정책, Auth, Storage) |
| **AI** | Google Gemini 또는 OpenAI (환경변수로 선택) |
| **외부 데이터** | KAMIS 농산물 소매가격 Open API (Vercel Cron으로 매일 수집) |
| **분석 · 광고** | Vercel Web Analytics, Google Tag Manager / GA4, Google AdSense |
| **디자인** | Wanted Sans, Noto Serif KR, Phosphor Icons, 테마 8가지 (4가지 색 × 라이트/다크) |

<br />

## 구조

```mermaid
flowchart LR
  U[사용자 브라우저] -->|정적 페이지 · JS| V[Vercel<br/>web/]
  U -->|로그인 · 즐겨찾기 · 레시피 · 후기| S[(Supabase<br/>PostgreSQL + RLS)]
  U -->|/api/chef| F[Vercel 함수]
  F -->|재료 이름만| AI[Gemini / OpenAI]
  F -->|사용량 · 검색 기록| S
  C[Vercel Cron<br/>매일 17시] -->|/api/prices| F
  F -->|소매가격| K[KAMIS]
```

- **빌드 도구 없이** 브라우저가 바로 읽는 HTML/CSS/JS로 만들었어요. 레시피 데이터는 [`web/js/data.js`](web/js/data.js) 한 곳에만 있고, 앱 화면과 빌드 스크립트가 같은 계산 코드([`recipe-core.js`](web/js/recipe-core.js))를 함께 써요.
- **검색 노출**을 위해 [`scripts/build.mjs`](scripts/build.mjs)가 배포할 때 레시피 92개, 재료 45개, 가이드 7편의 개별 페이지와 sitemap · RSS를 미리 만들어요.
- **비밀값은 서버에만** 둬요. 브라우저에는 공개용 Supabase 키만 있고, 데이터 접근은 테이블마다 RLS 정책으로 막아요.

<details>
<summary><b>DB 구조 (Supabase 테이블 13개)</b></summary>

<br />

모든 회원 데이터는 Supabase Auth의 `auth.users`에 연결되고, 회원이 탈퇴하면 `on delete cascade`로 함께 지워져요.
기본 레시피 92개는 DB가 아니라 [`data.js`](web/js/data.js)에 있어서, 레시피를 가리키는 칸(`recipe_id`)은 기본 레시피면 `kimchi-fried-rice`, 모두의 레시피면 `u:<uuid>` 형식의 글자로 저장해요.

```mermaid
erDiagram
  auth_users ||--o| profiles : "회원 정보"
  auth_users ||--o{ favorites : "즐겨찾기"
  auth_users ||--o| fridge_items : "내 냉장고"
  auth_users ||--o{ cook_logs : "요리 기록"
  auth_users ||--o{ user_recipes : "작성"
  auth_users ||--o{ recipe_likes : "추천"
  auth_users ||--o{ recipe_reviews : "후기"
  auth_users ||--o{ reports : "신고"
  auth_users ||--o| admins : "관리자 지정"
  auth_users ||--o{ admin_logs : "관리 작업"
  user_recipes ||--o{ recipe_likes : "recipe_id = u:id"
  user_recipes ||--o{ recipe_reviews : "recipe_id = u:id"

  auth_users {
    uuid id PK
    text email
  }
  profiles {
    uuid id PK,FK
    text username UK "아이디, 변경 불가"
    text nickname UK
    text full_name "본인만 조회"
    timestamptz agreed_at "필수 동의 시각"
  }
  favorites {
    bigint id PK
    uuid user_id FK
    text recipe_id
    text recipe_name
    int servings
    text_list ingredients "저장할 때 고른 재료"
  }
  fridge_items {
    uuid user_id PK,FK
    text_list items "재료 id 목록"
    timestamptz updated_at
  }
  cook_logs {
    uuid user_id PK,FK
    text id PK
    text recipe_id
    text name
    int servings
    timestamptz cooked_at
  }
  user_recipes {
    uuid id PK
    uuid user_id FK
    text author_name "트리거가 닉네임으로 덮어씀"
    text name
    text cuisine
    int minutes
    int level
    jsonb items "재료, 양, 단위"
    text_list steps
    text photo_path
    boolean hidden "관리자 숨김"
  }
  recipe_likes {
    uuid user_id PK,FK
    text recipe_id PK
  }
  recipe_reviews {
    uuid id PK
    uuid user_id FK
    text recipe_id
    text body
    smallint rating "1~5"
    text photo_path
  }
  reports {
    bigint id PK
    uuid reporter FK
    text target_type "recipe 또는 review"
    text target_id
    text reason
    text status "open, resolved, dismissed"
  }
  admins {
    uuid user_id PK,FK
  }
  admin_logs {
    bigint id PK
    uuid admin_id FK
    text action
    text target
  }
  ai_usage {
    date day PK
    text key PK "site, user:id, ip:해시"
    int count
  }
  ingredient_prices {
    text ing_id PK
    numeric won_per_100 "100g당 가격"
    date price_date
  }
  ingredient_searches {
    bigint id PK
    text kind "ai 또는 empty"
    text_list ingredients "재료 이름만"
    timestamptz created_at
  }
```

| 테이블 | 내용 | 누가 볼 수 있나 (RLS) |
|---|---|---|
| `profiles` | 아이디, 닉네임, 이름, 동의 시각 | 본인만 |
| `favorites` · `fridge_items` · `cook_logs` | 즐겨찾기, 내 냉장고, 요리 기록 | 본인만 |
| `user_recipes` | 모두의 레시피 | 누구나 보기 (숨긴 글은 작성자만), 쓰기 · 고치기 · 지우기는 본인만 |
| `recipe_likes` · `recipe_reviews` | 추천, 별점 후기 | 누구나 보기, 쓰기 · 지우기는 본인만 |
| `reports` | 신고 | 로그인한 회원이 쓰기만, 처리는 관리자 API |
| `admins` · `admin_logs` | 관리자 목록, 관리 기록 | 서버(관리자 API)만 |
| `ai_usage` | AI 하루 사용량 (IP는 해시, 7일 뒤 삭제) | 서버만 |
| `ingredient_prices` | 재료 시세 (KAMIS) | 누구나 보기, 쓰기는 서버만 |
| `ingredient_searches` | AI 셰프 재료, 결과 0건 조합 (180일 뒤 삭제) | 0건 조합 쓰기만 허용, 읽기는 서버만 |

뷰 `recipe_like_counts`(추천 수), `recipe_rating_summary`(평균 별점), `monthly_chefs`(이달의 자취 셰프)와 사진 저장소 `review-photos`(본인 폴더에만 올리기)도 함께 만들어져요.

</details>

<br />

## 시작하기

```bash
git clone https://github.com/hwangjeho/2026_2_DMU_Project.git
cd 2026_2_DMU_Project
npm install
npm run dev        # 페이지를 만들고 http://localhost:3000 에서 실행 (AI 셰프 등 /api 포함)
```

- 아무 설정 없이도 **데모 모드**로 돌아가요. 재료 고르기, 추천, 레시피, 요리 모드를 쓸 수 있고, 즐겨찾기는 이 브라우저에만 저장돼요.
- AI 셰프, 로그인, 재료 시세를 쓰려면 `.env.example`을 `.env`로 복사하고 아래 값을 채워 주세요.

| 환경변수 | 용도 | 필요한 기능 |
|---|---|---|
| `GEMINI_API_KEY` 또는 `OPENAI_API_KEY` | AI 호출 (OpenAI 키가 있으면 OpenAI 사용) | AI 셰프, 오늘의 세 끼 |
| `SUPABASE_URL` · `SUPABASE_PUBLISHABLE_KEY` · `SUPABASE_SECRET_KEY` | 서버에서 쓰는 Supabase 접속 정보 | 아이디 로그인, AI 사용량 제한, 회원 탈퇴, 관리자 |
| `KAMIS_CERT_KEY` · `KAMIS_CERT_ID` · `CRON_SECRET` | 재료 시세 수집 | 재료비 |
| `AI_GUEST_DAILY` · `AI_MEMBER_DAILY` · `AI_SITE_DAILY` | AI 하루 사용 횟수 (기본 5 / 100 / 900) | 선택 |

> `.env`는 git에 올라가지 않아요. `.env.example`에는 실제 값을 넣지 마세요.

<details>
<summary><b>Supabase 연결하기</b></summary>

1. [supabase.com](https://supabase.com)에서 프로젝트를 만듭니다.
2. **SQL Editor**에 [`supabase/schema.sql`](supabase/schema.sql)을 전부 붙여 넣고 실행합니다. 테이블, RLS 정책, 사진 저장소가 한 번에 만들어져요. 여러 번 실행해도 안전하고, 기능이 추가되면 다시 실행하면 됩니다.
3. **Project Settings → API Keys**의 Project URL과 Publishable key를 [`web/js/config.js`](web/js/config.js)에 넣습니다. secret key는 절대 넣지 마세요. 이 파일은 브라우저에 공개돼요.
4. 서버 기능을 쓰려면 `.env`와 Vercel 환경변수에 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`를 넣습니다.
5. **Authentication → Providers → Email**에서 비밀번호 최소 8자, 대소문자 · 숫자 · 기호 필수로 설정하면 서버에서도 비밀번호 규칙이 강제돼요.
6. 이메일 인증을 켜 두면 **URL Configuration**의 Site URL과 Redirect URLs에 `http://localhost:3000`과 배포 주소를 추가하세요.

</details>

<details>
<summary><b>AI 셰프 동작 방식</b></summary>

- 브라우저는 [`/api/chef`](api/chef.js)만 부르고, 이 함수가 Gemini(기본 `gemini-3.1-flash-lite`) 또는 OpenAI(기본 `gpt-4o-mini`)를 호출합니다.
- **토큰 절약**: 항상 1인분으로 받고 인분 계산은 화면에서 해요. 출력은 최대 1,200토큰, JSON 스키마로 강제하고, 같은 재료 조합은 서버에서 캐시해요.
- **매번 다른 요리**: 요청마다 요리 방향(볶음 · 국물 · 덮밥 등 15가지)을 바꾸고, 최근 추천한 요리 이름은 피하게 해요.
- **재료 검사**: 냉장고 재료와 기본 양념 외의 재료가 나오면 서버가 "있으면 더 좋은 재료"로 바꿔요.
- **사용량 제한**: Supabase `ai_usage` 표에 서버만 기록해요. IP는 해시로만 저장하고 7일 뒤 지워요. 표가 없으면 IP당 1분 10회 제한만 걸려요.
- **오늘의 세 끼**는 AI가 기존 레시피 중에서 번호만 고르고(약 1천 토큰), 영양 수치는 재료 열량으로 직접 계산해요.

</details>

<details>
<summary><b>재료 시세 (KAMIS)</b></summary>

1. [kamis.or.kr](https://www.kamis.or.kr)에서 Open API 인증키를 발급받습니다 (무료).
2. `KAMIS_CERT_KEY`, `KAMIS_CERT_ID`(KAMIS 아이디), `CRON_SECRET`(아무 긴 문자열)을 환경변수에 넣습니다.
3. 배포하면 Vercel Cron이 매일 17시(KST)에 [`/api/prices`](api/prices.js)를 불러 채소 · 고기 · 수산물 등 약 50가지 시세를 갱신해요. 나머지 재료는 [`prices.js`](web/js/prices.js)의 기준 가격을 써요.

```bash
curl -H "Authorization: Bearer <CRON_SECRET>" https://내도메인/api/prices   # 바로 갱신
```

</details>

<details>
<summary><b>관리자 지정하기</b></summary>

`schema.sql`을 실행한 뒤 SQL Editor에서 내 계정을 관리자로 지정하고 `/admin`으로 들어갑니다.

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'me@example.com'
on conflict do nothing;
```

관리자 여부는 요청마다 서버([`api/admin.js`](api/admin.js))가 확인하고, 모든 관리 작업은 `admin_logs`에 남아요.

</details>

<details>
<summary><b>배포와 검색 등록</b></summary>

- GitHub `main`에 push하면 Vercel이 `npm run build`를 실행하고 `web/` 폴더를 배포해요 ([`vercel.json`](vercel.json)). `.html` 없는 주소(cleanUrls)를 쓰고, 없는 주소에는 `404.html`이 나와요.
- 빌드 결과물(`web/recipe/`, `web/ingredient/`, `web/guide/`, `sitemap.xml` 등)은 git에 올리지 않고 배포할 때마다 새로 만들어요. 내용이 바뀐 페이지만 수정일이 갱신되도록 [`page-dates.json`](scripts/content/page-dates.json)을 함께 커밋해 주세요.
- 사이트 주소는 Vercel에서는 `https://www.refrirecipe.kr`, 로컬에서는 `http://localhost:3000`을 쓰고, `SITE_URL` 환경변수로 바꿀 수 있어요.
- **네이버 서치어드바이저**와 **Google Search Console**에 `/sitemap.xml`을 제출하고, 네이버에는 `/rss.xml`도 제출하세요.
- 방문 통계는 Vercel 프로젝트의 **Analytics**를 켜야 모여요. Google 애널리틱스 이벤트(`ingredient_first_pick`, `results_view`, `recipe_open`, `share_open` 등)는 Google 태그 관리자에서 트리거를 만들어 GA4로 보내 주세요.

</details>

<br />

## 레시피 추가하기

[`web/js/data.js`](web/js/data.js)의 `RECIPES`에 항목을 넣고 `npm run build`를 실행하면 앱과 레시피 페이지에 모두 반영돼요.

```js
{
  id: 'corn-cheese', name: '콘치즈', emoji: '🌽', cuisine: 'western', time: 10, level: 1, tools: ['micro'],
  items: [
    // [재료 id, 1인분 양, 단위, 1인분 kcal, 선택 재료 여부]
    ['corn', 0.5, '종이컵', 80],
    ['mayo', 1, '밥숟가락', 80],
    ['mozz', 1, '줌', 90],
    ['sugar', 0.5, '밥숟가락', 20, OPT],
  ],
  steps: [
    // {재료 id} 자리에 인분에 맞춘 양이 들어가고, "2분" 같은 시간은 요리 모드에서 타이머가 돼요
    '콘({corn})의 물기를 빼고 마요네즈({mayo}), 설탕({sugar})과 섞는다.',
    '피자치즈({mozz})를 올려 전자레인지에 2분 돌린다.',
  ],
  tip: '팬에 버터를 두르고 구우면 가장자리가 바삭해져요.',
},
```

- `id`는 페이지 주소(`/recipe/corn-cheese`)가 되니 영문 소문자와 `-`만 써 주세요.
- 재료 id는 `INGREDIENTS`에 있어야 해요. `tools`는 `pan` · `pot` · `micro` · `none` 중에서 골라요.
- 사진은 `web/img/recipes/`에 넣고 `photo: '파일이름.jpg'`를 적으면 카드, 팝업, 검색 미리보기에 쓰여요.
- 어떤 레시피를 먼저 추가할지는 관리자 대시보드의 **결과 0건 재료 조합**을 참고하세요.

<br />

## 폴더 구조

```
api/                    Vercel 서버리스 함수
├─ chef.js              AI 셰프 · 오늘의 세 끼 (프롬프트, 캐시, 사용량 제한, 검색 기록)
├─ login.js             아이디 로그인 (아이디 → 이메일 변환은 서버에서만)
├─ delete-account.js    회원 탈퇴 (사진 정리 + 계정 삭제)
├─ admin.js             관리자 대시보드 · 회원 · 레시피 · 후기 · 신고
└─ prices.js            재료 시세 수집 (KAMIS → Supabase, 매일)
scripts/
├─ build.mjs            레시피 · 재료 · 가이드 · 정책 · 404 페이지, sitemap, RSS 생성
├─ dev.mjs              로컬 개발 서버 (web/ + /api)
└─ content/             가이드, 재료 설명, 페이지 날짜
supabase/schema.sql     테이블 · RLS 정책 · 저장소 · 함수 (SQL Editor에서 실행)
docs/                   리뷰 기록, 설계 메모, README 이미지
web/                    실제 배포되는 사이트
├─ index.html           앱 화면 (요리 찾기 · AI 셰프 · 즐겨찾기 · 내 부엌 · 모두의 레시피)
├─ admin.html           관리자 페이지
├─ css/                 style.css(토큰 · 레이아웃) · editorial.css · pop-accent.css · admin.css
├─ js/
│  ├─ data.js           재료 · 카테고리 · 레시피 데이터  ← 레시피는 여기만 고치면 됨
│  ├─ recipe-core.js    계량 · 칼로리 · 영양 계산, 최근 본 레시피 (앱과 빌드가 같이 씀)
│  ├─ main.js           재료 선택 → 추천 → 필터 → 레시피 → 요리 모드 → 즐겨찾기
│  ├─ kitchen.js        내 부엌 · 오늘 뭐 먹지? · 결과 이미지 공유 · 재료 묶음
│  ├─ community.js      모두의 레시피 · 추천 · 후기 · 신고 · 챌린지
│  ├─ ai-chef.js        AI 셰프 입력과 결과
│  ├─ store.js          Supabase 연동 (데모 모드 포함)
│  ├─ auth.js           회원가입 · 로그인 · 내 정보
│  ├─ consent.js        쿠키 안내와 방문 통계 동의
│  └─ theme.js          테마 바꾸기
├─ img/recipes/         레시피 사진
├─ sw.js · manifest     PWA (홈 화면 추가, 오프라인)
└─ (빌드 시 생성) recipe/ · ingredient/ · guide/ · recipes.html · 404.html · sitemap.xml · rss.xml
```

<br />

## 보안과 개인정보

- **비밀값 분리**: AI · Supabase secret · KAMIS 키는 `.env`(git 제외)와 Vercel 환경변수에만 있어요.
- **RLS**: 모든 테이블에 행 단위 보안 정책을 걸어, 본인 데이터만 고치거나 지울 수 있어요. 작성자 이름은 DB 트리거가 프로필 닉네임으로 덮어써서 사칭을 막아요.
- **최소 수집**: AI에는 재료 이름만 보내고, 검색 기록은 누가 했는지 없이 재료 이름만 저장해 180일 뒤 지워요. 방문 통계는 동의한 경우에만 불러와요.
- **보안 헤더**: 다른 사이트에 몰래 띄우기, MIME 추측을 막고 HSTS를 적용했어요 ([`vercel.json`](vercel.json)).
- **요청 제한**: AI 셰프와 아이디 로그인에 IP 기준 요청 제한이 있어요.

<br />

## 개발 기록

- **리뷰와 개선**: [`docs/review/`](docs/review/)에 기능 검증(QA), 디자인 리뷰, 코드 리뷰, Lighthouse 성능 측정을 1차(초기 분석)와 2차(수정 후)로 나눠 기록했어요.
- **멘토 피드백 반영**: 서비스 이름 통일, 404 페이지, 재료 패널 스크롤, 쿠키 배너 크기를 고쳤어요. 취향 반영 추천, 검색 기록 수집, 공유 이미지 형식, 단계별 이탈 분석도 추가했어요.

### 앞으로 할 일

- [ ] 결과 0건 재료 조합 데이터를 바탕으로 레시피 추가
- [ ] 단계별 이탈 데이터를 보고 이탈이 많은 화면부터 개선
- [ ] 에브리타임 · 인스타그램 공유 형식별 유입 효과 비교
- [ ] 요청 제한을 서버 메모리에서 DB로 옮기기, 외부 스크립트 무결성(SRI) 적용

<br />

<div align="center">

만든 사람: **황제호** · [GitHub](https://github.com/hwangjeho) · 문의 jeho0809@naver.com

</div>
