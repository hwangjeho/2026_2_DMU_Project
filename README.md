# 🧊 냉장고 퍼먹기 — 자취생 전용 요리 추천

냉장고에 있는 재료를 고르면 한식·양식·중식·일식 레시피를 추천해 주는 웹입니다.
인분에 맞춘 계량과 대략적인 칼로리도 함께 보여줍니다.
순수 HTML/CSS/JS로 동작하고, 즐겨찾기는 Supabase에 저장합니다.

## 기능

- **재료 고르기 (드롭다운)**
  - "재료 고르기" 버튼 → 카테고리(육류·해산물·계란/유제품·콩/두부류·채소·과일/견과·손질/냉동 재료·밥/면/빵·가공식품/반찬·조미료/향신료·양념/소스, 재료 210가지) → 체크박스로 재료 선택
  - 재료 검색(띄어쓰기 무시: "다진마늘"로 "다진 마늘" 찾기), 카테고리별 전체 선택, 고른 재료 태그(✕로 빼기)
  - 기본 양념(소금·설탕·간장·식용유·후추)은 목록에 없고 항상 있다고 봄. 레시피에는 "기본"으로 표시
    (`data.js`의 `ALWAYS`에서 관리. 고추장·케첩·전분가루 같은 나머지 양념·소스는 직접 선택)
- **추천 요리** — 한식 36 · 양식 16 · 중식 13 · 일식 15, 총 80가지
  - 지금 바로 만들 수 있는 요리 / 필수 재료가 1~2개만 부족한 요리
  - **자취방 맞춤 필터**: ⏱ 10분 컷 · 👌 쉬움 · 🧽 설거지 적게(조리도구 1개) · 🔌 불 없이(전자레인지만) · 🥗 500kcal 이하
  - 한식 · 양식 · 중식 · 일식 탭, 카드마다 쓰는 조리도구 표시
- **레시피**
  - 재료 양은 **g · ml을 먼저**, 그 아래에 쉬운 계량(밥숟가락 · 종이컵 · 개 · 줌 …)을 함께 표시 (예: 15ml / 밥숟가락 1, 200g / 양파 1개)
  - 밥숟가락 ≈ 15ml, 티스푼 ≈ 5ml, 종이컵 ≈ 180ml, 꼬집 ≈ 0.5g. 장 · 가루는 g으로, 개 · 줌 · 장은 재료별 대략적인 무게로 환산 (`recipe-core.js`의 `DENSITY` · `PIECE_G`)
  - 1~10인분 선택 → 재료 양과 조리 순서 속 계량이 함께 바뀜
  - 1인분 / 전체 칼로리, 한 끼 권장량(700kcal) 대비 게이지, 요리마다 셰프의 팁
  - 🔗 공유: 휴대폰은 공유 창(카톡 등), PC는 링크 복사
- **👨‍🍳 요리 모드**
  - 한 단계씩 큰 글씨로 보기 (◀ ▶ 버튼, 키보드 ← →)
  - 조리 순서 속 "3분", "1분 30초" 같은 시간이 **타이머 버튼**이 됨 → 끝나면 알람 소리 + 진동
  - 요리하는 동안 **화면이 꺼지지 않음** (Wake Lock 지원 브라우저, https 또는 localhost에서만)
- **레시피별 페이지** (`/recipe/kimchi-fried-rice` 등, 구글 검색 노출용)
  - 페이지마다 제목·설명, 카톡/SNS 미리보기(Open Graph), 구글 레시피 구조화 데이터(JSON-LD)
  - 인분 바꾸기, 공유, "요리 모드로 따라하기", 비슷한 재료로 만드는 요리 추천
  - 전체 레시피 목록(`/recipes`), `sitemap.xml`, `robots.txt`
- **즐겨찾기** (Supabase)
  - 이메일 회원가입 / 로그인
  - 레시피를 인분, 그때 고른 재료와 함께 저장
  - 즐겨찾기 탭에서 다시 보기, "이 재료로 다시 찾기", 삭제
- **모두의 레시피** (사용자가 직접 만드는 레시피, Supabase `user_recipes` 테이블)
  - 기본 레시피(`data.js`)와 따로 저장하고 따로 보여줌. 냉장고 추천 결과에는 섞이지 않음
  - **누구나 볼 수 있음** (비로그인 포함). 올리기 · 고치기 · 지우기는 로그인한 본인만 (RLS)
  - 작성 폼: 요리 이름, 닉네임(이메일은 공개 안 함), 종류, 시간, 몇 인분 기준, 1인분 칼로리(선택), 난이도, 조리도구, 재료(쉬운 계량 단위만), 만드는 법, 팁
  - 재료 이름을 목록에서 고르면 내 냉장고와 비교해 있음 / 없음 표시. 인분을 바꾸면 양이 자동 계산
  - 기본 레시피처럼 인분 조절, 요리 모드(타이머), **즐겨찾기**(`recipe_id = u:<id>`), **공유**(`/?u=<id>` 링크)
  - 이름 검색, 요리 종류 탭, "내가 만든" 보기, 더 보기(24개씩), **최신순 / 인기순**
  - 목록 위: **이번 주 챌린지**(주마다 바뀌는 재료 주제, 참여 레시피 모아 보기 · 재료를 채운 채 글쓰기), **이번 주 인기 레시피 TOP 3**, **이달의 자취 셰프**
- **추천 · 따라 만들기 후기** (기본 레시피와 모두의 레시피 모두, Supabase `recipe_likes` · `recipe_reviews` 테이블 + `review-photos` 저장소)
  - 레시피 팝업의 👍 추천 버튼, 카드에 추천 수 표시
  - 후기: 한 줄 소감 + 사진(긴 변 1280px JPEG로 줄여서 올림). 요리 모드에서 "완성"을 누르면 후기 칸으로 이동
  - 테이블이 아직 없으면 이 기능만 숨겨지고 나머지는 그대로 동작
- **🍳 내 부엌** (이 브라우저에 저장)
  - **요리 도장판**: 요리 모드 "완성" 또는 레시피의 "다 만들었어요"를 누르면 달력에 도장. 이번 달 집밥 횟수, 아낀 배달비(1인분 1만 원 기준), 연속 요리 일수. 로그인하면 기록이 계정에도 저장돼 다른 기기 · 브라우저에서도 그대로 보임
  - **장보기 목록**: 레시피에서 "부족한 재료 장보기에 담기", 직접 추가, 산 재료에 체크 → "산 재료 냉장고에 넣기"로 내 냉장고에 바로 담김
  - **오늘의 세 끼** (회원): 냉장고 재료로 아침 · 점심 · 저녁을 AI가 영양 균형(탄수화물 55~65% · 단백질 15~20% · 지방 15~30%)에 맞춰 고름 → 살 재료를 장보기에 한 번에 담기. AI는 기존 레시피 중에서 번호만 고르고(한 번에 약 1천 토큰), 영양 수치는 재료 열량으로 직접 계산. AI를 못 쓰면 같은 기준으로 자동 선택. AI 하루 사용 횟수에 1번으로 셈
- **요리 찾기 편의 기능**
  - **오늘 뭐 먹지?**: 지금 재료로 만들 수 있는 요리 중 하나를 슬롯머신처럼 뽑기 (재료가 없으면 전체에서)
  - **결과 이미지로 공유**: 고른 재료와 추천 요리 TOP 3를 1080×1350 이미지로 만들어 인스타 · 카톡에 공유하거나 저장
  - **재료 묶음으로 시작**: 자취 기본템 · 편의점 털이 · 채소 정리 · 고기 있는 날을 한 번에 담기
- **재료별 페이지** (`/ingredient/egg` 등): "계란 요리"처럼 재료로 검색해 들어오는 입구. "○○ 넣고 냉장고 털기" 버튼은 `/?add=egg`로 그 재료를 담은 채 앱을 엶
- **레시피 사진** (선택): `web/img/recipes/`에 사진을 넣고 `data.js`에 `photo: '파일이름.jpg'`를 적으면 카드 · 팝업 · 레시피 페이지 · 검색 미리보기에 쓰임
- **방문 통계**: Vercel Web Analytics (배포된 사이트에서만 불러옴)

## 디자인

[`.agents/skills/design-taste-frontend/SKILL.md`](.agents/skills/design-taste-frontend/SKILL.md) 지침을 따릅니다.

- **방향**: 자취생을 위한 랜딩형 홈 + 레시피 도구. 깔끔하고 실용적인 주방 느낌
- **다이얼**: DESIGN_VARIANCE 5 (히어로만 비대칭) / MOTION_INTENSITY 4 (상태 변화를 알리는 CSS 전환만) / VISUAL_DENSITY 5
- **색**: 강조색은 초록 하나(`--accent`). 경고색은 "부족한 재료" 표시에만 사용. 순수 검정/흰색 대신 살짝 녹색 기운의 중성색
- **모서리**: 버튼·칩·탭·태그는 알약형, 입력창·목록 항목·아이콘 타일은 12px, 카드·패널·팝업은 16px
- **글꼴**: [Wanted Sans](https://github.com/wanteddev/wanted-sans) (가변, 글자 범위별 분할 로딩)
- **아이콘**: [Phosphor Icons](https://phosphoricons.com) (`@phosphor-icons/web`). 화면에 이모지는 쓰지 않음
- **테마 9가지**: 시스템 설정(기기 따라가기) + 기본(초록), 토마토(빨강), 블루베리(파랑), 흑임자(먹색, 다크는 호박색)를 각각 라이트/다크로
  - 상단 바 오른쪽 팔레트 버튼으로 바꾸고, 고른 테마는 브라우저에 저장됨 ([`web/js/theme.js`](web/js/theme.js))
  - 색 값은 `web/css/style.css` 위쪽 `:root[data-theme="…"]` 블록에 있음. 모든 테마에서 글자 대비 4.5:1 이상
  - 새 테마를 추가하려면 style.css에 블록 하나, theme.js의 `THEMES`에 한 줄(`group`, `mode` 포함)을 넣으면 메뉴에 자동으로 묶여 나옴
- **움직임**: 결과 카드 등장, 팝업 열림, 버튼 누름 피드백만. `prefers-reduced-motion`이면 모두 꺼짐
- 글꼴과 아이콘은 jsDelivr CDN에서 불러옵니다. (빌드 도구 없이 동작하도록 하기 위함)

## 로컬에서 실행하기

```bash
npm install      # 처음 한 번만
npm run dev      # 레시피 페이지를 만들고 → http://localhost:3000 (AI 셰프 /api/chef 포함, .env 읽음)
```

- `npm run build`만 따로 실행하면 레시피 페이지만 다시 만듭니다. (`web/js/data.js`를 고친 뒤 실행)
- 만들어지는 파일(`web/recipe/`, `web/ingredient/`, `web/recipes.html`, `web/sitemap.xml`, `web/rss.xml`, `web/robots.txt`)은 git에 올리지 않습니다. Vercel이 배포할 때마다 새로 만듭니다.
- `web/index.html`을 더블클릭해서 열어도 재료 선택·추천·요리 모드는 동작합니다. 공유 링크, 레시피 페이지, 화면 꺼짐 방지는 `npm run dev`나 배포된 사이트에서만 동작합니다.

`web/js/config.js`가 비어 있으면 **데모 모드**로 동작합니다. 로그인 없이 즐겨찾기가 이 브라우저(localStorage)에만 저장됩니다.

## Supabase 연결 (즐겨찾기 · 모두의 레시피)

1. [supabase.com](https://supabase.com)에서 새 프로젝트를 만듭니다.
2. **SQL Editor → New query**에 [`supabase/schema.sql`](supabase/schema.sql) 내용을 전부 붙여넣고 **Run**.
   `favorites` 테이블(본인 것만 보기/추가/수정/삭제), `user_recipes` · `recipe_likes` · `recipe_reviews` 테이블(누구나 보기, 본인만 추가/삭제), 후기 사진용 공개 저장소 `review-photos`(본인 폴더에만 올리기)가 보안 정책(RLS)과 함께 만들어집니다.
   이미 예전 schema.sql을 실행했다면 **다시 한 번 전체를 실행**하면 됩니다. (여러 번 실행해도 안전)
3. 대시보드의 **Connect** 버튼(또는 Project Settings → API Keys)에서 **Project URL**과 **Publishable key**(예전 이름: anon public key)를 복사해 [`web/js/config.js`](web/js/config.js)에 넣습니다.
   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_KEY: 'sb_publishable_...',
   ```
   > secret key / service_role key는 절대 넣지 마세요. 브라우저에 공개되는 코드입니다.
4. **이메일 인증 설정** (Authentication → Sign In / Providers → Email → *Confirm email*)
   - 개발 중에는 **끄는 것**을 추천합니다. 가입하자마자 로그인됩니다.
   - 켜 두면 가입 후 메일의 인증 링크를 눌러야 로그인할 수 있습니다. 이때는 Authentication → URL Configuration의 **Site URL / Redirect URLs**에 `http://localhost:3000`과 Vercel 배포 주소를 추가하세요.

## AI 셰프 (Gemini)

"요리 찾기" 화면의 **AI 셰프** 칸에서 재료를 고르면(자주 쓰는 재료 · 종류별 탭 · 검색, 목록에 없는 재료는 이름을 적고 Enter) Gemini가 레시피를 새로 만들어 줍니다.
받은 레시피도 인분 조절, 요리 모드(타이머), "모두의 레시피로 올리기"(작성 폼이 미리 채워짐)를 쓸 수 있습니다.

- **API 키는 서버에만** 둡니다. 브라우저는 `/api/chef`([`api/chef.js`](api/chef.js), Vercel 서버리스 함수)만 부르고, 이 함수가 Gemini를 호출합니다.
- **토큰 절약 (무료 플랜 기준)**
  - 기본 모델 `gemini-3.1-flash-lite`: 무료 플랜이 있는 모델 중 가장 저렴함
  - 생각(thinking)은 최소로, 출력은 최대 1,200토큰, JSON 형식 강제(군더더기 문장 없음)
  - 항상 1인분으로 받고 인분 계산은 화면에서 함 (인분을 바꿔도 다시 묻지 않음)
  - 냉장고 재료와 기본 양념(물 · 소금 · 설탕 · 간장 · 식용유 · 후추)만으로 만들게 하고, 그 밖의 재료가 나오면 서버가 "있으면 더 좋은 재료"(선택)로 바꿈
  - 요청마다 요리 방향(볶음 · 국물 · 덮밥 · 파스타 · 동남아식 등 15가지)을 하나씩 바꿔 주고, 같은 재료로 최근에 추천한 요리 이름(브라우저에 6개)은 피하게 해서 매번 다른 요리가 나옴
  - **하루 사용 횟수**: 비회원은 IP당 5번, 회원은 100번, 사이트 전체 900번 (환경변수 `AI_GUEST_DAILY` · `AI_MEMBER_DAILY` · `AI_SITE_DAILY`로 조절)
    - Supabase `ai_usage` 표에 서버만 기록 (IP는 해시로만 저장, 7일 지나면 자동 삭제). 성공한 요청만 세고, 캐시로 답한 요청은 세지 않아요
    - 사이트 전체 상한은 AI Studio의 무료 하루 요청 수(RPD)보다 조금 낮게 잡으세요
    - Supabase 서버 키가 없거나 표가 없으면 하루 한도 없이 IP당 1분에 10번 제한만 걸려요
  - 연타 막기: IP당 1분에 10번
- **셰프 프롬프트**: `api/chef.js`의 `SYSTEM_PROMPT`. 전 세계 요리를 통달한 5성급 호텔 총괄 셰프가 자취생 친구에게 쉽게 풀어 설명하는 말투입니다. 자취방 도구만 쓰고, 쉬운 계량 단위만 쓰며, 단계마다 불 세기와 시간, 다음 단계로 넘어갈 신호를 알려 주도록 정해 두었습니다.

### 설정

AI는 **OpenAI(`gpt-4o-mini`)** 와 **Gemini** 중 하나를 써요. `OPENAI_API_KEY`가 있으면 OpenAI, 없으면 Gemini로 호출해요(응답 형식 · 지시문 · 사용 한도는 같음).

- OpenAI: [API 키](https://platform.openai.com/api-keys)를 만들고 `OPENAI_API_KEY`(필요하면 `OPENAI_MODEL`, 기본 `gpt-4o-mini`)를 넣어요. 유료 API라 결제 정보(크레딧)가 있어야 해요.
- Gemini: 아래처럼 `GEMINI_API_KEY`를 넣고 `OPENAI_API_KEY`는 비워 둬요.

1. [Google AI Studio](https://aistudio.google.com/apikey)에서 API 키를 만듭니다.
2. **로컬**: 프로젝트 맨 위 `.env`에 키를 넣고 `npm run dev`를 실행합니다. (`.env`는 git에 올라가지 않습니다. 형식은 `.env.example` 참고)
   ```
   GEMINI_API_KEY=여기에_키
   GEMINI_MODEL=gemini-3.1-flash-lite
   ```
3. **배포**: Vercel 프로젝트 → Settings → Environment Variables에 `GEMINI_API_KEY`(필요하면 `GEMINI_MODEL`도)를 추가한 뒤 다시 배포합니다.

## 회원가입 · 로그인

- **회원가입 항목**: 이름, 닉네임, 아이디, 이메일, 비밀번호, 비밀번호 확인, 필수 동의(만 14세 이상, 개인정보 수집 · 이용)
- **규칙** (화면에서 바로 확인 + DB에서 한 번 더 검사, 규칙은 `web/js/auth.js`의 `RULES`와 `schema.sql`의 `profiles`가 같아야 함)
  - 이름: 2~20자, 한글 · 영문
  - 닉네임: 2~12자, 한글 · 영문 · 숫자 · _, 중복 불가 (대소문자 무시)
  - 아이디: 영문 소문자로 시작, 4~16자, 소문자 · 숫자 · _, 중복 불가, 가입 후 변경 불가
  - 비밀번호: 8~64자, 영문 대문자 + 소문자 + 숫자 + 특수문자, 공백 · 같은 문자 3번 연속 금지, 아이디 · 이메일 포함 금지
  - admin, 운영자 같은 예약어는 아이디 · 닉네임으로 못 씀
- **로그인**: 아이디 또는 이메일. 아이디 로그인은 서버 함수 [`api/login.js`](api/login.js)가 아이디 → 이메일을 찾아 로그인한 뒤 세션만 돌려줘요. (다른 사람의 이메일이 브라우저에 드러나지 않음, IP당 5분에 10번 제한)
- 예전에 이메일만으로 가입한 회원은 로그인하면 이름 · 닉네임 · 아이디를 한 번 채우는 창이 떠요.
- **내 정보 · 회원 탈퇴**: 상단의 내 닉네임 → 내 정보. 탈퇴는 비밀번호 확인 + 확인 체크 후 [`api/delete-account.js`](api/delete-account.js)가 후기 사진을 지우고 계정을 삭제해요. 즐겨찾기 · 레시피 · 추천 · 후기 · 프로필은 DB가 함께 지워요(on delete cascade). 원하면 이 기기의 요리 기록 · 장보기 · 식단도 지워요.
- **설정**
  1. `supabase/schema.sql` 전체를 SQL Editor에서 다시 실행 (`profiles` 테이블과 가입 트리거가 추가됨)
  2. `.env`와 Vercel 환경변수에 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` 추가 (Project Settings → API Keys). secret key는 서버 전용이라 `config.js`에 절대 넣지 마세요
  3. Supabase 대시보드 → Authentication → Providers → Email에서 **Minimum password length 8**, **Password requirements: Lowercase, uppercase letters, digits and symbols**로 바꾸면 비밀번호 규칙이 서버에서도 강제돼요

## 재료비 (1인분 가격)

- 레시피 팝업에 **재료비 약 ○○원**과 재료별 금액이 나와요. (필수 재료 + 가진 선택 재료, 인분에 맞춰 계산)
- 계산: 재료 g · ml(`recipe-core.js`의 환산) × 100g당 가격. **쓰는 만큼** 기준이라 한 봉지를 통째로 사는 장보기 비용과는 달라요.
- 가격
  - **기준 가격**: [`web/js/prices.js`](web/js/prices.js)의 `BASE_PRICE` (모든 재료, 대략적인 소매가)
  - **오늘 시세**: 채소 · 과일 · 고기 · 수산물 등 약 50가지는 매일 [KAMIS](https://www.kamis.or.kr) 소매가격으로 바뀜 ([`api/prices.js`](api/prices.js) → Supabase `ingredient_prices`)
  - 가공식품 · 소스는 기준 가격만 써요. (한국소비자원 참가격 API는 상품 · 매장 단위라 나중에)
- AI 셰프 레시피도 같은 방식으로 계산해서 Gemini 토큰을 더 쓰지 않아요.
- **설정** (안 하면 기준 가격만으로 동작)
  1. [kamis.or.kr](https://www.kamis.or.kr) 회원가입 → Open API 사용신청 → 인증키 발급 (무료)
  2. `supabase/schema.sql` 다시 실행 (`ingredient_prices` 표 추가)
  3. `.env`와 Vercel 환경변수에 `KAMIS_CERT_KEY`, `KAMIS_CERT_ID`(KAMIS 아이디), `CRON_SECRET`(아무 긴 문자열) 추가. `SUPABASE_URL` · `SUPABASE_SECRET_KEY`도 필요
  4. 배포하면 Vercel Cron이 매일 17시(KST)에 `/api/prices`를 불러 시세를 새로 받아요. 바로 받아 보려면:
     ```bash
     curl -H "Authorization: Bearer <CRON_SECRET>" https://내도메인/api/prices
     ```
     결과의 `updated`가 반영된 재료 수, `missing`이 KAMIS에서 못 찾은 재료(기준 가격 사용)예요.

## 계정 · 커뮤니티 · 앱 기능

- **내 냉장고 계정 저장**: 로그인하면 고른 재료가 `fridge_items` 표에 저장돼 다른 기기에서도 같은 냉장고를 봐요. 비회원일 때 고른 재료는 로그인할 때 계정 재료와 합쳐지고, 로그아웃하면 이 기기에서 지워져요.
- **별점 후기**: 후기에 별점(1~5)을 함께 받아요. 레시피 페이지는 빌드할 때 `recipe_rating_summary`에서 평균을 가져와 화면과 JSON-LD(`aggregateRating`)에 함께 넣어요. 별점이 바뀌면 다시 배포해야 페이지에 반영돼요.
- **신고**: 모두의 레시피와 후기에 신고 버튼(로그인 필요, 같은 글은 한 번만). 관리자 페이지의 "신고" 탭에서 숨기기 · 삭제 · 처리 완료 · 반려를 하고, 대시보드에 처리 안 된 신고 수가 보여요.
- **전체 레시피 검색 · 필터**: `/recipes`에서 요리 이름이나 재료로 찾고, 15분 이내 · 쉬움 · 500kcal 이하 · 전자레인지 · 불 없이 조건으로 거를 수 있어요. `/recipes?q=김치`처럼 주소로도 열려요.
- **홈 화면에 추가(PWA)**: `manifest.webmanifest`, 아이콘(`web/icons`), 서비스 워커(`web/sw.js`). 한 번 열어 본 페이지와 내 부엌은 인터넷 없이도 열리고, 처음 보는 페이지는 `/offline` 안내가 떠요. 서비스 워커는 https에서만 등록돼요.

## 관리자 페이지 (/admin)

대시보드(회원 · 레시피 · 후기 · AI 사용량과 최근 14일 추이), 회원 관리(찾기 · 로그인 정지 · 강제 탈퇴), 모두의 레시피 관리(숨기기 · 삭제), 후기 삭제를 할 수 있어요. 관리 작업은 모두 `admin_logs`에 기록돼요.

1. Supabase SQL Editor에서 `supabase/schema.sql`을 다시 실행합니다. (`admins` · `admin_logs` 표, 레시피 숨김 칸이 생겨요)
2. 내 계정을 관리자로 지정합니다. 이메일만 바꿔서 실행하세요.
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'me@example.com' on conflict do nothing;
   ```
3. `https://내도메인/admin`에서 로그인합니다.

관리자인지는 매 요청마다 서버(`api/admin.js`)가 확인해요. 화면 주소를 알아도 관리자가 아니면 데이터를 받을 수 없고, 검색엔진에는 노출되지 않아요. 숨긴 레시피는 쓴 사람만 볼 수 있어요.

## 보안

- **비밀값은 서버에만**: Gemini · Supabase secret · KAMIS 키는 `.env`(git 제외)와 Vercel 환경변수에만 둬요. `.env.example`에는 값을 넣지 마세요. 브라우저의 `config.js`에는 공개용 publishable key만.
- **사칭 방지**: 레시피 · 후기의 작성자 이름은 DB 트리거가 회원 프로필 닉네임으로 덮어써요. 닉네임을 바꾸면 예전 글도 함께 바뀌어요.
- **크기 제한**: 레시피 재료 20KB, 단계 하나 300자, 즐겨찾기 재료 300개 · 이름 80자 등 (`schema.sql` 맨 아래 "보안 강화")
- **보안 헤더** (`vercel.json`): 다른 사이트에 몰래 띄우기 막기(X-Frame-Options, frame-ancestors), MIME 추측 막기, Referrer · 권한 제한, HSTS
- **비밀번호 규칙**: 화면 검사 + Supabase 대시보드 설정(최소 8자, Lowercase, uppercase letters, digits and symbols)
- 남은 과제: AI 셰프 · 아이디 로그인 요청 제한을 DB로 옮기기(지금은 서버 인스턴스 메모리), 외부 스크립트 버전 고정(SRI)

## 배포 (Vercel)

> 방문 통계를 보려면 Vercel 프로젝트 → **Analytics** 탭에서 **Enable**을 한 번 눌러 주세요. 켜기 전에는 통계 스크립트가 404로 무시됩니다.

GitHub `main` 브랜치에 push하면 연결된 Vercel 프로젝트가 자동으로 배포합니다.
[`vercel.json`](vercel.json)이 배포할 때 `npm run build`를 실행하고, `web/` 폴더를 사이트로 올립니다.
`/recipe/aglio`처럼 `.html` 없는 주소(cleanUrls)를 씁니다. `supabase/`, `scripts/`, `package.json` 등은 사이트에 공개되지 않습니다.

### 사이트 주소 (검색 노출 · 공유 미리보기에 쓰임)

레시피 페이지의 대표 주소(canonical), 미리보기 이미지 주소, sitemap · RSS에는 **사이트의 전체 주소**가 들어갑니다.

- Vercel에서 빌드하면 운영 도메인 `https://www.refrirecipe.kr`을 씁니다. (`scripts/build.mjs`의 `PRODUCTION_URL`)
- 로컬에서 빌드하면 `http://localhost:3000`을 씁니다.
- 다른 주소로 만들고 싶으면 환경변수 `SITE_URL`을 주면 그 값이 가장 먼저 쓰입니다.

### 네이버 검색에 등록하기

[네이버 서치어드바이저](https://searchadvisor.naver.com)에 사이트를 등록하고 (소유 확인 메타 태그는 `web/index.html`에 들어 있음) 아래 두 주소를 제출합니다.

- 요청 → 사이트맵 제출: `https://www.refrirecipe.kr/sitemap.xml`
- 요청 → RSS 제출: `https://www.refrirecipe.kr/rss.xml`

### 구글 검색에 등록하기

1. [Google Search Console](https://search.google.com/search-console)에서 사이트(도메인)를 추가하고 소유권을 확인합니다.
2. **Sitemaps** 메뉴에 `https://내주소/sitemap.xml`을 제출합니다.
3. [리치 결과 테스트](https://search.google.com/test/rich-results)에 레시피 페이지 주소를 넣어 "레시피"로 인식되는지 확인합니다.

검색 결과에 실제로 반영되기까지는 보통 며칠에서 몇 주가 걸립니다.

## 폴더 구조

```
package.json            npm run dev / npm run build
.env / .env.example     AI 셰프 설정 (OPENAI_API_KEY · OPENAI_MODEL 또는 GEMINI_API_KEY · GEMINI_MODEL). .env는 git에 올리지 않음
api/chef.js             AI 셰프 서버리스 함수 (Gemini 호출, 셰프 프롬프트, 캐시, 요청 제한)
api/login.js            아이디 로그인 (아이디 → 이메일은 서버에서만)
api/prices.js           재료 시세 새로고침 (KAMIS → Supabase, Vercel Cron 매일)
scripts/dev.mjs         로컬 개발 서버 (web/ + /api/chef)
vercel.json             Vercel 배포 설정 (빌드 명령, 배포 폴더, cleanUrls)
scripts/build.mjs       레시피별 · 재료별 페이지 · 전체 목록 · sitemap · rss · robots 생성기
supabase/schema.sql     즐겨찾기 · 사용자 레시피 · 추천 · 후기 테이블 + 사진 저장소 + RLS 정책 (SQL Editor에서 실행)
web/                    ← 실제 웹사이트 (이 폴더만 배포됨)
├─ index.html           앱 화면 (재료 드롭다운, 추천·필터, 즐겨찾기, 모두의 레시피, 내 부엌, 레시피·요리 모드·작성·로그인·뽑기·공유 팝업)
├─ og.png               공유 미리보기 이미지 (1200×630)
├─ css/style.css        색상 토큰(라이트/다크), 레이아웃, 모바일 규칙
├─ js/
│  ├─ config.js         Supabase URL / 키
│  ├─ data.js           재료 · 카테고리 · 레시피(계량 · 칼로리 · 조리도구 · 셰프 팁)  ← 데이터는 여기만
│  ├─ recipe-core.js    계량 · 칼로리 · 타이머 계산 (앱 · 레시피 페이지 · 생성기가 같이 씀)
│  ├─ store.js          로그인 · 즐겨찾기 · 사용자 레시피 · 추천 · 후기 (Supabase / 데모 모드)
│  ├─ main.js           앱 동작 (추천 → 필터 → 레시피 → 요리 모드 → 즐겨찾기)
│  ├─ kitchen.js        내 부엌(요리 도장판 · 장보기 · 오늘의 세 끼) · 오늘 뭐 먹지? · 결과 이미지 공유 · 재료 묶음
│  ├─ community.js      모두의 레시피 목록 · 작성 / 수정 / 삭제 · 공유 링크(/?u=…) · 추천 · 후기 · 챌린지 · 인기 · 이달의 셰프
│  ├─ ai-chef.js        AI 셰프 칸 (재료 입력 → /api/chef → 레시피 팝업, 최근 추천 요리 기억)
│  ├─ recipe-page.js    레시피 페이지의 인분 바꾸기 · 공유
│  └─ theme.js          테마 바꾸기 (모든 페이지 <head>에서 먼저 실행)
├─ img/recipes/        레시피 사진 (선택, data.js의 photo)
└─ (생성됨) recipe/*.html, ingredient/*.html, recipes.html, sitemap.xml, rss.xml, robots.txt
```

## 레시피 추가하기

[`web/js/data.js`](web/js/data.js)의 `RECIPES`에 항목을 넣고 `npm run build`를 실행하면 앱과 레시피 페이지에 반영됩니다.

```js
{
  id: 'corn-cheese', name: '콘치즈', emoji: '🌽', cuisine: 'western', time: 10, level: 1, tools: ['micro'],
  items: [
    // [재료 id, 1인분 양, 단위, 1인분 kcal, 선택 재료 여부, 메모]
    ['corn', 0.5, '종이컵', 80],
    ['mayo', 1, '밥숟가락', 80],
    ['mozz', 1, '줌', 90],
    ['sugar', 0.5, '밥숟가락', 20, OPT],
  ],
  steps: [
    // {재료 id} 자리에 인분에 맞춘 양이 들어감. "2분" 같은 시간은 요리 모드에서 타이머 버튼이 됨
    '콘({corn})의 물기를 빼고 마요네즈({mayo}), 설탕({sugar})과 섞는다.',
    '피자치즈({mozz})를 올려 전자레인지에 2분 돌린다.',
  ],
  tip: '팬에 버터를 두르고 구우면 가장자리가 바삭해져요.',
},
```

- `id`는 레시피 페이지 주소(`/recipe/corn-cheese`)가 되니 영문 소문자와 `-`만 쓰세요.
- 재료 id는 `INGREDIENTS`에 있어야 합니다. 새 재료(`corn` 등)는 `INGREDIENTS`에 먼저 추가하세요.
- `tools`: `'pan'` 프라이팬, `'pot'` 냄비, `'micro'` 전자레인지, `'none'` 불 없이. 필터에 쓰입니다.
- 양이 0이면 인분과 관계없이 단위 글자를 그대로 보여줍니다. (`['pepper', 0, '약간', 0, OPT]`)
- 칼로리는 일반적인 식품 영양 정보를 바탕으로 한 대략적인 추정치입니다.

## 다음 단계 아이디어

- "이것만 사면" 장보기 힌트 (부족한 재료 하나로 열리는 요리 수)
- "오늘 뭐 먹지?" 랜덤 뽑기
- 레시피마다 다른 공유 미리보기 이미지
