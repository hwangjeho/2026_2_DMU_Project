// 레시피별 페이지 생성기: `npm run build`
// web/js/data.js의 레시피로 아래 파일을 만듭니다. (Vercel은 배포할 때 자동으로 실행)
//   web/recipe/<id>.html  레시피마다 한 장 (구글 검색 노출 · 카톡 공유 미리보기용)
//   web/recipes.html      전체 레시피 목록
//   web/ingredient/<id>.html  재료별 레시피 모음 ("계란 요리"처럼 재료로 검색해 들어오는 입구)
//   web/sitemap.xml       검색엔진에 제출할 주소 목록
//   web/rss.xml           레시피 RSS 피드 (네이버 서치어드바이저 · RSS 리더용)
//   web/robots.txt
// 사이트 주소는 환경변수 SITE_URL → (Vercel에서 빌드하면) 운영 도메인 → http://localhost:3000 순서로 정합니다.
// 로컬에서 운영 주소로 만들어 보려면: SITE_URL=https://www.refrirecipe.kr npm run build

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');
const read = (p) => fs.readFileSync(path.join(WEB, p), 'utf8');

// 브라우저용 스크립트(data.js, recipe-core.js)를 그대로 실행해서 같은 계산 함수를 씀
const D = new Function(`${read('js/data.js')}\n${read('js/recipe-core.js')}
return { ALWAYS, CUISINES, RECIPES, ING, RECIPE, CUISINE, info, levelText, amount,
  kcalPerServing, kcalLevel, MEAL_KCAL, stepHTML, adaptRecipe, josa, INGREDIENTS, photoUrl, icon, dishIcon, metaHTML,
  metricAmount, ingAmtHTML };`)();

const PRODUCTION_URL = 'https://www.refrirecipe.kr';
const SITE = (
  process.env.SITE_URL ||
  (process.env.VERCEL && PRODUCTION_URL) ||
  'http://localhost:3000'
).replace(/\/+$/, '');
const SITE_NAME = '냉장고 퍼먹기';
const OG_IMAGE = `${SITE}/og.png`;
const TODAY = new Date().toISOString().slice(0, 10);

/* ---------- 도구 ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const stripTags = (html) => html.replace(/<[^>]+>/g, '');
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');
const recipeUrl = (r) => `${SITE}/recipe/${r.id}`;
const { icon } = D;
// 검색엔진 · RSS용 재료 양: "15ml (밥숟가락 1)", 선택 재료는 "50g (1개, 선택)"
const amountLabel = (l) => {
  const m = D.metricAmount(l, 1);
  const easy = D.amount(l, 1);
  if (m) return `${m} (${easy}${l.opt ? ', 선택' : ''})`;
  return `${easy}${l.opt ? ' (선택)' : ''}`;
};

// 단계 요약 이름: 첫 문장(괄호 속 양은 빼고) 40자 이내. 예: "1단계: 팬에 식용유를 두르고 중불로 달군다"
const stepName = (text, i) => {
  const t = text.replace(/\([^)]*\)/g, '').split(/\.(\s|$)/)[0].replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
  return `${i + 1}단계: ${t.length > 40 ? `${t.slice(0, 39)}…` : t}`;
};

const mainIngredients =(r) => r.lines.filter((l) => !l.opt && !D.ALWAYS[l.id]).map((l) => D.info(l.id).name);

function describe(r) {
  return `주재료 ${mainIngredients(r).join(', ')}. ${r.time}분이면 만드는 ${D.levelText(r.level)} 난이도의 ${D.CUISINE[r.cuisine].name}, 1인분 약 ${D.kcalPerServing(r)}kcal. `
    + '종이컵과 밥숟가락으로 쉽게 계량하는 자취생 냉장고 파먹기 레시피예요.';
}

// 필수 재료가 많이 겹치는 요리 4개 (같은 요리 종류면 가산점)
function related(r) {
  const mine = new Set(r.lines.filter((l) => !l.opt && !D.ALWAYS[l.id]).map((l) => l.id));
  return D.RECIPES.filter((o) => o.id !== r.id)
    .map((o) => {
      const shared = o.lines.filter((l) => !l.opt && mine.has(l.id)).length;
      return { o, score: shared * 2 + (o.cuisine === r.cuisine ? 1 : 0) };
    })
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score || a.o.time - b.o.time)
    .slice(0, 4)
    .map((x) => x.o);
}

/* ---------- 재료별 페이지 대상 ---------- */
// 레시피 3개 이상에 쓰이는 재료만 (양념류는 주재료로 3번 이상 쓰일 때만) — 내용이 빈약한 페이지는 만들지 않음
const shortName = (ing) => ing.name.replace(/\s*\(.*\)$/, '');
const withJosa = (word, token) => word + D.josa(word, token);
const usesOf = (id) => ({
  req: D.RECIPES.filter((r) => r.lines.some((l) => l.id === id && !l.opt)),
  opt: D.RECIPES.filter((r) => r.lines.some((l) => l.id === id && l.opt)),
});
const ING_PAGES = D.INGREDIENTS.filter((ing) => {
  const { req, opt } = usesOf(ing.id);
  return ['sauce', 'spice'].includes(ing.cat) ? req.length >= 3 : req.length + opt.length >= 3;
});
const HAS_PAGE = new Set(ING_PAGES.map((i) => i.id));
const ingUrl = (id) => `${SITE}/ingredient/${id}`;

/* ---------- 공통 틀 ---------- */
const FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect x='6' y='2' width='20' height='28' rx='5' fill='%2323794d'/%3E%3Crect x='6' y='13' width='20' height='2' fill='%23fbfbf9'/%3E%3Crect x='20' y='6' width='2' height='4' rx='1' fill='%23fbfbf9'/%3E%3Crect x='20' y='18' width='2' height='6' rx='1' fill='%23fbfbf9'/%3E%3C/svg%3E";

// 레시피 사진: 파일이 실제로 있을 때만 씀 (없으면 경고하고 아이콘으로)
const missingPhotos = new Set();
const photoOf = (r) => {
  const src = D.photoUrl(r);
  if (!src) return null;
  if (fs.existsSync(path.join(WEB, src))) return src;
  if (!missingPhotos.has(src)) console.warn(`사진 파일이 없어요: web${src} (${r.id})`);
  missingPhotos.add(src);
  return null;
};
const tileOf = (r) => (photoOf(r)
  ? `<span class="tile tile-photo"><img src="${photoOf(r)}" alt="" loading="lazy" /></span>`
  : `<span class="tile">${icon(D.dishIcon(r))}</span>`);

function head({ title, description, url, type = 'website', ld, image = OG_IMAGE }) {
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${url}" />
  <link rel="alternate" type="application/rss+xml" title="${SITE_NAME} 레시피" href="${SITE}/rss.xml" />
  <meta property="og:type" content="${type}" />
  <meta property="og:site_name" content="${SITE_NAME}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${image}" />
  ${image === OG_IMAGE ? `<meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />` : ''}
  <meta property="og:locale" content="ko_KR" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="theme-color" content="#f8f7f4" />
  <script src="/js/theme.js"></script>
  <script>/* 방문 통계 (Vercel Web Analytics, 배포된 사이트에서만) */ if (!/^(localhost|127\\.|\\[::1\\])/.test(location.hostname)) { const s = document.createElement('script'); s.defer = true; s.src = '/_vercel/insights/script.js'; document.head.appendChild(s); }</script>
  <link rel="icon" href="${FAVICON}" />
  <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/wanteddev/wanted-sans@v1.0.3/packages/wanted-sans/fonts/webfonts/variable/split/WantedSansVariable.min.css" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/regular/style.css" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600&display=swap" />
  <link rel="stylesheet" href="/css/style.css" />
  <link rel="stylesheet" href="/css/editorial.css" />
  ${ld ? `<script type="application/ld+json">${jsonLd(ld)}</script>` : ''}
</head>`;
}

// 앱(index.html)과 같은 상단 바. 현재 페이지에 맞는 메뉴를 강조
function topbar(active) {
  const link = (href, ic, text, key) =>
    `<a class="nav-link ${active === key ? 'active' : ''}" href="${href}"${active === key ? ' aria-current="page"' : ''}>${icon(ic)}<span class="nav-text">${text}</span></a>`;
  return `
  <header class="topbar">
    <div class="wrap topbar-row">
      <a class="brand" href="/" aria-label="${SITE_NAME} 홈">
        <svg class="brand-mark" viewBox="0 0 22 28" aria-hidden="true">
          <rect class="mark-body" x="1" y="1" width="20" height="26" rx="5" />
          <rect class="mark-cut" x="1" y="11" width="20" height="2" />
          <rect class="mark-cut" x="15" y="4" width="2" height="4" rx="1" />
          <rect class="mark-cut" x="15" y="15" width="2" height="6" rx="1" />
        </svg>
        <span class="brand-text">${SITE_NAME}</span>
      </a>
      <nav class="nav" aria-label="메뉴">
        ${link('/', 'magnifying-glass', '요리 찾기', 'home')}
        ${link('/recipes', 'book-open-text', '전체 레시피', 'recipes')}
        ${link('/?view=community', 'users-three', '모두의 레시피', 'community')}
      </nav>
      <div class="topbar-actions">
        <div id="theme-switch" class="theme-switch">
          <button type="button" id="theme-btn" class="btn-icon" aria-haspopup="menu" aria-expanded="false" aria-controls="theme-menu" aria-label="테마 바꾸기" title="테마 바꾸기"><i class="ph ph-palette" aria-hidden="true"></i></button>
          <div id="theme-menu" class="theme-menu" role="menu" aria-label="테마" hidden></div>
        </div>
      </div>
    </div>
  </header>`;
}

function breadcrumb(crumbs) {
  return `
  <nav class="wrap breadcrumb" aria-label="현재 위치">
    ${crumbs.map(([name, href]) => (href ? `<a href="${href}">${esc(name)}</a>` : `<span aria-current="page">${esc(name)}</span>`)).join(icon('caret-right'))}
  </nav>`;
}

// 사이트 공통 꼬리말 (web/index.html의 footer와 같은 내용으로 유지)
const footer = `
  <footer class="site-footer">
    <div class="wrap footer-grid">
      <div class="footer-brand">
        <a class="footer-logo" href="/">냉장고 퍼먹기</a>
        <p>냉장고에 있는 재료로 만드는 자취 요리 레시피. 종이컵과 밥숟가락이면 충분해요.</p>
      </div>
      <nav class="footer-col" aria-label="서비스">
        <h2>서비스</h2>
        <a href="/">요리 찾기</a>
        <a href="/#ai-chef">AI 셰프</a>
        <a href="/recipes">전체 레시피</a>
        <a href="/recipes#by-ingredient">재료로 찾기</a>
        <a href="/?view=community">모두의 레시피</a>
      </nav>
      <nav class="footer-col" aria-label="안내">
        <h2>안내</h2>
        <a href="/privacy"><strong>개인정보처리방침</strong></a>
        <a href="mailto:jeho0809@naver.com">문의하기</a>
        <a href="/rss.xml">RSS</a>
      </nav>
    </div>
    <div class="wrap footer-bottom">
      <p class="footer-note">칼로리와 g · ml은 대략적인 값이에요. AI 셰프의 레시피는 AI가 만든 것이니 알레르기 재료와 익힘 정도를 꼭 확인해 주세요.</p>
      <p>운영 황제호 · 문의 <a href="mailto:jeho0809@naver.com">jeho0809@naver.com</a></p>
      <p class="footer-copy">© 2026 냉장고 퍼먹기. All rights reserved.</p>
    </div>
  </footer>`;

function cardHTML(r, i = 0, { name = r.name, note = '' } = {}) {
  return `
        <li style="--i:${Math.min(i, 12)}">
          <a class="card" href="/recipe/${r.id}">
            ${tileOf(r)}
            <span class="card-main">
              <span class="card-name">${esc(name)}</span>
              ${D.metaHTML(r, D.kcalPerServing(r))}
              ${note ? `<span class="card-note">${esc(note)}</span>` : ''}
            </span>
          </a>
        </li>`;
}

/* ---------- 레시피 페이지 ---------- */
function recipePage(r) {
  const kcal = D.kcalPerServing(r);
  const lvl = D.kcalLevel(kcal);
  const cuisine = D.CUISINE[r.cuisine].name;
  const title = `${r.name} 레시피 (1인분 ${kcal}kcal) | 자취생 냉장고 파먹기`;
  const description = describe(r);
  const rel = related(r);

  // 재료 한 줄. 레시피 페이지에서는 "가진 재료" 정보가 없으므로 기본 재료만 표시
  const row = (l) => {
    const i = r.lines.indexOf(l);
    const basic = Boolean(D.ALWAYS[l.id]);
    return `
          <li class="ing ing--${basic ? 'basic' : 'req'}">
            <span class="ing-status">${basic ? '기본' : ''}</span>
            <span class="ing-name">${HAS_PAGE.has(l.id) ? `<a href="/ingredient/${l.id}">${esc(D.info(l.id).name)}</a>` : esc(D.info(l.id).name)}${l.note ? ` <small>${esc(l.note)}</small>` : ''}</span>
            ${D.ingAmtHTML(l, 1, i)}
          </li>`;
  };
  const required = r.lines.filter((l) => !l.opt);
  const optional = r.lines.filter((l) => l.opt);
  // 가진 재료에 따라 바뀌는 이름 (예: 스팸 → 스팸 김치볶음밥). 검색어로도 걸리도록 페이지에 적어 둠
  const variants = (r.variants || []).filter((v) => v.name).map((v) => {
    const names = [].concat(v.if).flatMap((c) => c.split('|')).map((id) => shortName(D.info(id)));
    const last = names[names.length - 1];
    return { name: v.name, when: `${names.join(Array.isArray(v.if) ? ' + ' : ' 또는 ')}${D.josa(last, '을/를')} 넣으면` };
  });

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: r.name,
    description,
    image: [photoOf(r) ? `${SITE}${photoOf(r)}` : OG_IMAGE],
    url: recipeUrl(r),
    author: { '@type': 'Organization', name: SITE_NAME, url: SITE },
    datePublished: TODAY,
    recipeCuisine: cuisine,
    recipeCategory: '자취 요리',
    keywords: [r.name, `${r.name} 레시피`, ...variants.map((v) => v.name), '자취 요리', '집밥', '냉장고 파먹기', ...mainIngredients(r)].join(', '),
    totalTime: `PT${r.time}M`,
    recipeYield: '1인분',
    nutrition: { '@type': 'NutritionInformation', calories: `${kcal} kcal` },
    recipeIngredient: r.lines.map((l) => `${D.info(l.id).name} ${amountLabel(l)}`),
    // 단계마다 요약 이름 + 그 단계로 바로 가는 주소 (구글 권장 항목)
    recipeInstructions: D.adaptRecipe(r).steps.map((s, i) => {
      const text = stripTags(D.stepHTML(r, s, 1));
      return { '@type': 'HowToStep', position: i + 1, name: stepName(text, i), text, url: `${recipeUrl(r)}#step-${i + 1}` };
    }),
  };

  return `${head({ title, description, url: recipeUrl(r), type: 'article', ld, image: photoOf(r) ? `${SITE}${photoOf(r)}` : OG_IMAGE })}
<body>
  ${topbar('recipes')}
  ${breadcrumb([['홈', '/'], ['전체 레시피', '/recipes'], [r.name]])}

  <main class="wrap recipe-page" data-recipe="${r.id}">
    ${photoOf(r) ? `<img class="r-photo" src="${photoOf(r)}" alt="${esc(r.name)} 완성 사진" />` : ''}
    <header class="r-head">
      ${tileOf(r)}
      <div>
        ${D.metaHTML(r)}
        <h1 id="recipe-title" class="r-title">${esc(r.name)}</h1>
      </div>
    </header>
    <p class="r-desc">${esc(description)}</p>

    <div class="recipe-layout">
      <div class="recipe-main">
        <h2 class="r-section-title">재료 <small><span data-servings>1</span>인분</small></h2>
        <ul class="ings">${required.map(row).join('')}
        </ul>
        ${optional.length ? `<h3 class="r-sub-title">있으면 더 맛있어요</h3>
        <ul class="ings">${optional.map(row).join('')}
        </ul>` : ''}
        <p class="measure-help">
          <span><b>밥숟가락</b> 약 15ml</span>
          <span><b>티스푼</b> 약 5ml</span>
          <span><b>종이컵</b> 약 180ml</span>
          <span><b>꼬집</b> 약 0.5g</span>
          <span><b>기본</b> 소금, 설탕, 간장, 식용유, 후추, 물</span>
        </p>

        <h2 class="r-section-title">만드는 법</h2>
        <ol class="steps">
          ${D.adaptRecipe(r).steps.map((s, i) => `<li id="step-${i + 1}"><span>${D.stepHTML(r, s, 1)}</span></li>`).join('\n          ')}
        </ol>

        ${variants.length ? `<h2 class="r-section-title">이렇게도 만들어요</h2>
        <ul class="variant-list">
          ${variants.map((v) => `<li><strong>${esc(v.name)}</strong><span>${esc(v.when)}</span></li>`).join('\n          ')}
        </ul>` : ''}

        <aside class="tip">
          ${icon('chef-hat')}
          <div>
            <p class="tip-title">${cuisine} 셰프의 팁</p>
            <p>${esc(r.tip)}</p>
          </div>
        </aside>
      </div>

      <aside class="recipe-aside" aria-label="인분과 칼로리">
        <section class="kcal kcal-${lvl.cls}">
          <div>
            <div class="kcal-main"><span class="kcal-num">${kcal.toLocaleString()}</span><span class="kcal-unit">kcal</span></div>
            <span class="kcal-cap">1인분 기준</span>
          </div>
          <div class="kcal-side">
            <span><strong><span data-servings>1</span>인분 전체</strong> <span id="kcal-total">약 ${kcal.toLocaleString()}kcal</span></span>
            <span>한 끼 권장량(${D.MEAL_KCAL}kcal)의 ${Math.round((kcal / D.MEAL_KCAL) * 100)}%</span>
            <span class="kcal-tag">${lvl.label}</span>
          </div>
        </section>
        <div class="r-controls">
          <div class="stepper" role="group" aria-label="인분 선택">
            <button type="button" data-step="-1" aria-label="1인분 줄이기" disabled>${icon('minus')}</button>
            <output aria-live="polite"><strong data-servings>1</strong>인분</output>
            <button type="button" data-step="1" aria-label="1인분 늘리기">${icon('plus')}</button>
          </div>
          <button type="button" id="share-btn" class="btn btn-ghost btn-sm">${icon('share-network')}공유</button>
        </div>
        <a id="cook-link" class="btn btn-primary btn-lg btn-block" href="/?recipe=${r.id}&amp;cook=1">${icon('chef-hat')}요리 모드로 따라하기</a>
        <p class="note">필수 재료로 계산한 대략적인 값이에요.</p>
      </aside>
    </div>
  </main>

  ${rel.length ? `<section class="wrap related" aria-labelledby="related-title">
    <h2 id="related-title" class="r-section-title">비슷한 재료로 만드는 요리</h2>
    <ul class="cards">${rel.map(cardHTML).join('')}
    </ul>
  </section>` : ''}
  ${footer}

  <div id="toast" class="toast" role="status" hidden></div>
  <script src="/js/data.js"></script>
  <script src="/js/recipe-core.js"></script>
  <script src="/js/recipe-page.js"></script>
</body>
</html>
`;
}

/* ---------- 전체 레시피 목록 ---------- */
function indexPage() {
  const title = `전체 레시피 ${D.RECIPES.length}가지 | 자취생 냉장고 파먹기`;
  const description = `한식, 양식, 중식, 일식 자취 요리 ${D.RECIPES.length}가지. 냉장고 속 재료로 만드는 간단 레시피를 종이컵과 밥숟가락 계량, 칼로리까지 정리했어요.`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: title,
    itemListElement: D.RECIPES.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: recipeUrl(r), name: r.name })),
  };
  return `${head({ title, description, url: `${SITE}/recipes`, ld })}
<body>
  ${topbar('recipes')}

  <main class="wrap index-page">
    <h1 class="page-title">전체 레시피</h1>
    <p class="index-intro">한식, 양식, 중식, 일식 ${D.RECIPES.length}가지를 모았어요. 내 냉장고 재료로 고르고 싶다면 <a href="/">요리 찾기</a>에서 시작하세요.</p>
    ${D.CUISINES.map((c) => {
      const list = D.RECIPES.filter((r) => r.cuisine === c.id);
      return `
    <section class="index-group" aria-labelledby="g-${c.id}">
      <h2 id="g-${c.id}">${c.name} <span class="count muted">${list.length}</span></h2>
      <ul class="cards">${list.map(cardHTML).join('')}
      </ul>
    </section>`;
    }).join('')}

    <section class="index-group" id="by-ingredient" aria-labelledby="g-ingredient">
      <h2 id="g-ingredient">재료로 찾기 <span class="count muted">${ING_PAGES.length}</span></h2>
      ${ingLinks(ING_PAGES)}
    </section>
  </main>
  ${footer}
</body>
</html>
`;
}

/* ---------- 재료별 페이지 ---------- */
function ingLinks(list) {
  return `<ul class="ing-links">
        ${list.map((ing) => `<li><a class="chip" href="/ingredient/${ing.id}"><span aria-hidden="true">${ing.emoji}</span>${esc(shortName(ing))} 요리</a></li>`).join('\n        ')}
      </ul>`;
}

function ingredientPage(ing) {
  const name = shortName(ing);
  const { req, opt } = usesOf(ing.id);
  const all = [...req, ...opt];
  const others = (r) => r.lines.filter((l) => !l.opt && !D.ALWAYS[l.id] && l.id !== ing.id).map((l) => shortName(D.info(l.id)));
  const solo = req.filter((r) => others(r).length === 0);
  const withMore = req.filter((r) => others(r).length > 0).sort((a, b) => others(a).length - others(b).length || a.time - b.time);
  // 선택 재료로 넣었을 때 이름이 바뀌는 요리는 바뀐 이름으로 (예: 스팸 → 스팸 김치볶음밥)
  const optName = (r) => D.adaptRecipe(r, (id) => id === ing.id || Boolean(D.ALWAYS[id]) || !r.lines.find((l) => l.id === id)?.opt).name;

  // 함께 자주 쓰는 재료 (페이지가 있는 것만)
  const together = new Map();
  all.forEach((r) => r.lines.forEach((l) => {
    if (l.id !== ing.id && HAS_PAGE.has(l.id)) together.set(l.id, (together.get(l.id) || 0) + 1);
  }));
  const pals = [...together].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id]) => D.ING[id]);

  const title = `${name} 요리 레시피 ${all.length}가지 | ${withJosa(name, '으로/로')} 만드는 자취 요리`;
  const description = `${withJosa(name, '이/가')} 냉장고에 있다면? ${withJosa(name, '으로/로')} 만들 수 있는 집밥 · 자취 요리 ${all.length}가지. `
    + `${all.slice(0, 5).map((r) => r.name).join(', ')} 등을 종이컵 · 밥숟가락 계량과 칼로리까지 정리했어요.`;
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `${name} 요리 레시피`,
      itemListElement: all.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: recipeUrl(r), name: r.name })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [['홈', `${SITE}/`], ['전체 레시피', `${SITE}/recipes`], [`${name} 요리`, ingUrl(ing.id)]]
        .map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: u })),
    },
  ];

  const group = (id, heading, sub, list, cardOpts = () => ({})) => (list.length ? `
    <section class="index-group" aria-labelledby="g-${id}">
      <h2 id="g-${id}">${heading} <span class="count muted">${list.length}</span></h2>
      ${sub ? `<p class="index-intro">${sub}</p>` : ''}
      <ul class="cards">${list.map((r, i) => cardHTML(r, i, cardOpts(r))).join('')}
      </ul>
    </section>` : '');

  return `${head({ title, description, url: ingUrl(ing.id), ld })}
<body>
  ${topbar('recipes')}
  ${breadcrumb([['홈', '/'], ['전체 레시피', '/recipes'], [`${name} 요리`]])}

  <main class="wrap index-page ing-page">
    <h1 class="page-title"><span aria-hidden="true">${ing.emoji}</span> ${withJosa(name, '으로/로')} 만드는 요리</h1>
    <p class="index-intro">${withJosa(name, '이/가')} 남았다면 이렇게 해 먹어 보세요. ${withJosa(name, '이/가')} 주재료인 요리 ${req.length}가지${opt.length ? `, 넣으면 더 맛있는 요리 ${opt.length}가지` : ''}를 모았어요.</p>
    <a class="btn btn-primary btn-lg ing-cta" href="/?add=${ing.id}">${icon('basket')}${withJosa(name, '을/를')} 넣고 냉장고 털기</a>
    <p class="note">버튼을 누르면 ${withJosa(name, '이/가')} 담긴 채로 요리 찾기가 열려요. 가진 재료를 더 고르면 딱 맞는 요리를 골라드려요.</p>
    ${group('solo', `${name}만 있으면 바로`, '물, 소금, 간장 같은 기본 양념 말고는 다른 재료가 필요 없어요.', solo)}
    ${group('main', `${withJosa(name, '이/가')} 주재료인 요리`, '', withMore, (r) => ({ note: `+ ${others(r).join(', ')}` }))}
    ${group('extra', `${withJosa(name, '을/를')} 넣으면 더 맛있는 요리`, `없어도 되지만, ${withJosa(name, '이/가')} 있으면 맛이 한층 살아나요.`, opt, (r) => {
      const n = optName(r);
      return n === r.name ? {} : { name: n, note: `${r.name}에 ${withJosa(name, '을/를')} 더한 버전` };
    })}
    ${pals.length ? `
    <section class="index-group" aria-labelledby="g-pals">
      <h2 id="g-pals">${withJosa(name, '과/와')} 함께 자주 쓰는 재료</h2>
      ${ingLinks(pals)}
    </section>` : ''}
  </main>
  ${footer}
</body>
</html>
`;
}

/* ---------- 파일 쓰기 ---------- */
/* ---------- 개인정보처리방침 ---------- */
// 실제로 저장 · 전송하는 정보만 적음. 저장하는 정보가 바뀌면 여기도 함께 고칠 것
const PRIVACY_DATE = '2026년 10월 29일';
function privacyPage() {
  const title = `개인정보처리방침 | ${SITE_NAME}`;
  const description = `${SITE_NAME}가 어떤 정보를 왜 저장하고 언제 지우는지 안내해요.`;
  const section = (h, body) => `
    <section class="policy-section">
      <h2>${h}</h2>
      ${body}
    </section>`;
  return `${head({ title, description, url: `${SITE}/privacy` })}
<body>
  ${topbar('')}
  ${breadcrumb([['홈', '/'], ['개인정보처리방침']])}

  <main class="wrap policy-page">
    <h1 class="page-title">개인정보처리방침</h1>
    <p class="policy-lead">${SITE_NAME}(이하 "서비스")는 서비스를 이용하는 데 꼭 필요한 정보만 저장하고, 그 밖의 목적으로 쓰지 않아요. 로그인하지 않아도 재료 고르기, 레시피 보기, AI 셰프를 쓸 수 있어요.</p>
    ${section('1. 저장하는 정보', `
      <ul>
        <li><b>회원가입 · 로그인</b>: 이름, 닉네임, 아이디, 이메일 주소, 비밀번호, 필수 항목 동의 시각. 비밀번호는 암호화되어 로그인 서비스(Supabase)에 저장되며 운영자도 볼 수 없어요. 이름과 아이디는 본인만 볼 수 있어요.</li>
        <li><b>직접 남기는 정보</b>: 즐겨찾기(레시피, 인분, 그때 고른 재료), 직접 올린 레시피와 닉네임, 추천, 후기와 후기 사진.</li>
        <li><b>방문 통계</b>: Vercel Web Analytics로 페이지 방문 수 같은 익명 통계를 모아요. 쿠키를 쓰지 않고 개인을 알아보는 정보는 저장하지 않아요.</li>
        <li><b>내 기기에만 저장</b>: 고른 재료, 테마, 인분, 요리 기록, 장보기 목록 등은 브라우저 저장소(localStorage)에만 남고 서버로 보내지 않아요.</li>
      </ul>`)}
    ${section('2. 이용 목적', `
      <ul>
        <li>로그인과 계정 확인</li>
        <li>즐겨찾기, 직접 만든 레시피, 추천, 후기 기능 제공</li>
        <li>문의 응답과 서비스 개선</li>
      </ul>`)}
    ${section('3. 다른 사람에게 보이는 정보', `
      <p>모두의 레시피와 후기에 적은 <b>닉네임, 레시피, 후기, 후기 사진</b>은 로그인하지 않은 사람을 포함해 누구나 볼 수 있어요. 이름, 아이디, 이메일 주소는 공개하지 않아요.</p>`)}
    ${section('4. 보관 기간과 삭제', `
      <p>로그인한 뒤 상단의 내 닉네임 → <b>회원 탈퇴</b>에서 언제든 직접 탈퇴할 수 있어요. 탈퇴하면 회원 정보와 즐겨찾기, 레시피, 추천, 후기, 후기 사진이 바로 함께 지워지고 되돌릴 수 없어요. 방문 통계는 익명이라 개인별로 지울 대상이 없어요.</p>`)}
    ${section('5. 처리를 맡기는 곳', `
      <p>서비스 운영을 위해 아래 회사의 서비스를 써요. 데이터는 해외 서버에 저장될 수 있어요.</p>
      <ul>
        <li><b>Supabase</b>: 로그인, 데이터베이스, 후기 사진 저장</li>
        <li><b>Vercel</b>: 웹사이트 호스팅, 방문 통계</li>
        <li><b>Google (Gemini API)</b>: AI 셰프. <b>고른 재료 이름만</b> 보내고 이메일 같은 계정 정보는 보내지 않아요.</li>
      </ul>`)}
    ${section('6. 이용자의 권리', `
      <p>언제든지 내 정보를 확인하거나 고치고 지워 달라고 요청할 수 있어요. 즐겨찾기, 레시피, 후기는 화면에서 직접 지울 수도 있어요.</p>`)}
    ${section('7. 개인정보 보호 책임자', `
      <p>황제호 · <a href="mailto:jeho0809@naver.com">jeho0809@naver.com</a></p>`)}
    <p class="policy-date">시행일: ${PRIVACY_DATE}</p>
  </main>
  ${footer}
</body>
</html>
`;
}

function write(rel, content) {
  const file = path.join(WEB, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

const recipeDir = path.join(WEB, 'recipe');
fs.mkdirSync(recipeDir, { recursive: true });
const wanted = new Set(D.RECIPES.map((r) => `${r.id}.html`));

D.RECIPES.forEach((r) => write(`recipe/${r.id}.html`, recipePage(r)));
write('recipes.html', indexPage());
write('privacy.html', privacyPage());
const ingDir = path.join(WEB, 'ingredient');
fs.mkdirSync(ingDir, { recursive: true });
ING_PAGES.forEach((ing) => write(`ingredient/${ing.id}.html`, ingredientPage(ing)));

const urls = [`${SITE}/`, `${SITE}/recipes`, `${SITE}/privacy`, ...D.RECIPES.map(recipeUrl), ...ING_PAGES.map((i) => ingUrl(i.id))];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}
</urlset>
`);
// RSS 2.0: 레시피마다 항목 하나 (요리 이름 · 요약 · 재료 · 만드는 법)
// 레시피에는 작성일이 없어 항목별 pubDate는 넣지 않고, 채널의 lastBuildDate만 빌드 시각으로 둠
const cdata = (s) => `<![CDATA[${String(s).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const rssItem = (r) => {
  const ings = r.lines.filter((l) => !D.ALWAYS[l.id]).map((l) => `${D.info(l.id).name} ${amountLabel(l)}`);
  const steps = D.adaptRecipe(r).steps.map((s) => `<li>${stripTags(D.stepHTML(r, s, 1))}</li>`).join('');
  return `    <item>
      <title>${esc(`${r.name} 레시피`)}</title>
      <link>${recipeUrl(r)}</link>
      <guid isPermaLink="true">${recipeUrl(r)}</guid>
      <category>${esc(D.CUISINE[r.cuisine].name)}</category>
      <description>${cdata(`<p>${describe(r)}</p><p><b>재료 (1인분)</b> ${ings.join(', ')}</p><ol>${steps}</ol>`)}</description>
    </item>`;
};
write('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${SITE_NAME}</title>
    <link>${SITE}/</link>
    <description>냉장고에 있는 재료로 만드는 자취생 레시피. 종이컵 · 밥숟가락 계량과 1인분 칼로리까지.</description>
    <language>ko</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml" />
${D.RECIPES.map(rssItem).join('\n')}
  </channel>
</rss>
`);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);

// 지워진 레시피 · 재료의 옛 페이지 정리 (삭제 권한이 없으면 경고만)
const wantedIng = new Set(ING_PAGES.map((i) => `${i.id}.html`));
for (const [dir, keep] of [[recipeDir, wanted], [ingDir, wantedIng]]) {
  for (const f of fs.readdirSync(dir)) {
    if (keep.has(f)) continue;
    try {
      fs.unlinkSync(path.join(dir, f));
    } catch {
      console.warn(`옛 페이지를 지우지 못했어요: ${path.relative(ROOT, path.join(dir, f))}`);
    }
  }
}

console.log(`레시피 페이지 ${D.RECIPES.length}개, 재료별 페이지 ${ING_PAGES.length}개, 전체 목록, sitemap.xml, rss.xml, robots.txt 생성 완료 (사이트 주소: ${SITE})`);
