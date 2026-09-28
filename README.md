# MySNS — HTML · CSS · JavaScript + Supabase

PC에서는 **데스크탑처럼**, 스마트폰에서는 **폰 홈 화면처럼** 조작하는 SNS 기본 틀입니다.
빌드 도구 없이 순수 HTML/CSS/JS로 동작합니다.

| | PC (768px 이상) | 모바일 (767px 이하) |
|---|---|---|
| 앱 열기 | 바탕화면 아이콘 **더블클릭**, 작업표시줄·시작 메뉴 **클릭** | 홈 화면 아이콘 **탭** |
| 창 | 제목줄 드래그로 이동, 오른쪽 아래 모서리로 크기 조절, 제목줄 더블클릭으로 최대화 | 전체화면 앱 |
| 닫기 | ─ 최소화 / □ 최대화 / ✕ 닫기 | 왼쪽 위 **←**, 휴대폰 **뒤로가기**, 아래 **홈 바**(홈으로) |
| 기타 | 작업표시줄 버튼을 다시 누르면 최소화 | 상태 표시줄, 홈 화면 위젯 |

## 기능

- 회원가입 / 로그인 / 로그아웃 (Supabase Auth, 이메일 + 비밀번호)
- 피드: 전체 글 목록, 좋아요, 내 글 삭제
- 글쓰기 (500자, `Ctrl + Enter`로 게시)
- 사람 찾기: 닉네임 검색 → 프로필 보기
- 프로필: 닉네임·소개 수정, 그 사람의 글 목록
- 설정: 라이트/다크 테마, 배경화면 5종, 로그아웃

## 1. 로컬에서 실행하기

```bash
npm install      # 처음 한 번만
npm run dev      # → http://localhost:3000
```

빌드 과정은 없습니다. 파일을 고치고 브라우저를 새로고침하면 바로 반영됩니다.
Node.js 없이 `sns/index.html`을 더블클릭해서 열어도 동작합니다.

`sns/js/config.js`가 비어 있으면 **데모 모드**로 동작합니다. 계정과 글이 이 브라우저(localStorage)에만 저장되니 화면 확인용으로만 쓰세요.
PC/모바일 화면은 브라우저 창 폭을 줄이거나 개발자 도구(F12)의 기기 모드로 확인할 수 있습니다.

## 배포 (Vercel)

GitHub `main` 브랜치에 push하면 연결된 Vercel 프로젝트가 자동으로 배포합니다.
[`vercel.json`](vercel.json)이 프레임워크를 "Other"(정적 사이트)로, 배포 폴더를 `sns/`로 지정합니다.
`sns/` 밖의 파일(`supabase/`, `package.json` 등)은 사이트에 공개되지 않습니다.

## 2. Supabase 연결

1. [supabase.com](https://supabase.com)에서 새 프로젝트를 만듭니다.
2. **SQL Editor → New query**에 [`supabase/schema.sql`](supabase/schema.sql) 내용을 전부 붙여넣고 **Run**.
3. 대시보드의 **Connect** 버튼(또는 Project Settings → API Keys)에서 **Project URL**과 **Publishable key**(예전 이름: anon public key)를 복사해 [`sns/js/config.js`](sns/js/config.js)에 넣습니다.
   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_KEY: 'sb_publishable_...',
   ```
   > secret key / service_role key는 절대 넣지 마세요. 브라우저에 공개되는 코드입니다.
4. **이메일 인증 설정** (Authentication → Sign In / Providers → Email → *Confirm email*)
   - 개발 중에는 **끄는 것**을 추천합니다. 가입하자마자 로그인됩니다.
   - 켜 두면 가입 후 메일의 인증 링크를 눌러야 로그인할 수 있습니다. 이때는 Authentication → URL Configuration의 **Site URL / Redirect URLs**에 `http://localhost:3000`과 Vercel 배포 주소(`https://….vercel.app`)를 추가하세요.
   - Supabase 기본 메일 서버는 시간당 발송 수가 매우 적습니다.

## 폴더 구조

```
package.json           npm run dev (로컬 서버)
vercel.json            Vercel 배포 설정
supabase/schema.sql    테이블 + 가입 트리거 + RLS 정책 (SQL Editor에서 실행)
sns/                   ← 실제 웹사이트 (이 폴더만 배포됨)
├─ index.html          화면 뼈대 (로그인 화면, 바탕화면, 작업표시줄, 창 템플릿)
├─ css/
│  ├─ base.css         색상 토큰(라이트/다크), 버튼·입력창 등 공통 부품
│  ├─ auth.css         로그인/회원가입 (잠금 화면 스타일)
│  ├─ shell.css        데스크탑 ↔ 스마트폰 레이아웃 (모바일 규칙은 파일 아래쪽)
│  └─ apps.css         각 앱 화면
├─ js/
│  ├─ config.js        앱 이름, Supabase URL/키
│  ├─ utils.js         h() 요소 생성, 시간 표시, 토스트, 테마 설정
│  ├─ icons.js         SVG 아이콘
│  ├─ api.js           데이터 계층 (Supabase / 데모) ← 화면 코드는 여기만 호출
│  ├─ components.js    아바타, 게시물 카드, 목록 로딩 처리
│  ├─ shell.js         창 관리자 (열기·닫기·드래그·최소화·뒤로가기)
│  ├─ auth.js          로그인/회원가입 폼
│  ├─ main.js          시작점 (로그인 상태 → 화면 전환)
│  └─ apps/            앱 하나당 파일 하나
```

## 새 앱 추가하기

1. `sns/js/apps/memo.js` 파일을 만듭니다.
   ```js
   Shell.register({
     id: 'memo',
     title: '메모',
     icon: 'pen',                                     // js/icons.js 에 있는 이름
     color: 'linear-gradient(135deg, #22c55e, #16a34a)',
     width: 420, height: 480,                         // PC 창 기본 크기
     mount(body, ctx) {
       body.append(h('p', { class: 'state' }, `${ctx.session.profile.username}님의 메모장`));
       // return () => { ... }  // 창이 닫힐 때 정리할 것이 있으면
     },
   });
   ```
2. `sns/index.html`의 앱 목록(`<script src="js/apps/...">`)에 한 줄 추가합니다.

바탕화면·홈 화면·작업표시줄·시작 메뉴에 자동으로 나타납니다.
DB가 필요하면 `schema.sql`에 테이블과 RLS 정책을, `api.js`에 함수(Supabase·데모 양쪽)를 추가하세요.

## 다음 단계 아이디어

- 댓글 (`comments` 테이블)
- 이미지 첨부 / 프로필 사진 (Supabase Storage)
- 팔로우와 팔로잉 피드
- 실시간 새 글 알림 (Supabase Realtime)
- 무한 스크롤 (지금은 최신 50개까지만 불러옴)
