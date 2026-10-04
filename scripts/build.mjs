// 레시피별 페이지 생성기 — `npm run build`
// web/js/data.js의 레시피로 아래 파일을 만듭니다. (Vercel은 배포할 때 자동으로 실행)
//   web/recipe/<id>.html  레시피마다 한 장 (구글 검색 노출 · 카톡 공유 미리보기용)
//   web/recipes.html      전체 레시피 목록
//   web/sitemap.xml       검색엔진에 제출할 주소 목록
//   web/robots.txt
// 사이트 주소는 환경변수 SITE_URL → Vercel 운영 주소 → http://localhost:3000 순서로 정합니다.
// 도메인을 연결했다면 Vercel 환경변수에 SITE_URL=https://내도메인 을 넣어주세요.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');
const read = (p) => fs.readFileSync(path.join(WEB, p), 'utf8');

// 브라우저용 스크립트(data.js, recipe-core.js)를 그대로 실행해서 같은 계산 함수를 씀
const D = new Function(`${read('js/data.js')}\n${read('js/recipe-core.js')}
return { ALWAYS, CUISINES, RECIPES, ING, RECIPE, CUISINE, info, levelText, toolsText, amount,
  kcalPerServing, kcalLevel, MEAL_KCAL, stepHTML };`)();

const SITE = (
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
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

const mainIngredients = (r) => r.lines.filter((l) => !l.opt && !D.ALWAYS[l.id]).map((l) => D.info(l.id).name);

function describe(r) {
  return `주재료 ${mainIngredients(r).join(', ')} · ${r.time}분 · ${D.levelText(r.level)} · 1인분 약 ${D.kcalPerServing(r)}kcal. `
    + '종이컵·밥숟가락으로 쉽게 계량하는 자취생 냉장고 파먹기 레시피.';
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

/* ---------- 공통 틀 ---------- */
function head({ title, description, url, type = 'website', ld }) {
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="${type}" />
  <meta property="og:site_name" content="${SITE_NAME}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${OG_IMAGE}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="ko_KR" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🧊</text></svg>" />
  <link rel="stylesheet" href="/css/style.css" />
  ${ld ? `<script type="application/ld+json">${jsonLd(ld)}</script>` : ''}
</head>`;
}

function siteHeader(crumbs) {
  return `
  <header class="site-header">
    <div class="wrap header-row">
      <div>
        <a class="logo-link" href="/"><span class="logo">🧊 냉장고 퍼먹기</span></a>
        <p class="tagline">자취생을 위한 냉장고 파먹기 레시피</p>
      </div>
      <a class="primary-btn small" href="/">🔍 내 재료로 요리 찾기</a>
    </div>
    <nav class="wrap breadcrumb" aria-label="현재 위치">
      ${crumbs.map(([name, href]) => (href ? `<a href="${href}">${esc(name)}</a>` : `<span>${esc(name)}</span>`)).join(' › ')}
    </nav>
  </header>`;
}

const footer = `
  <footer class="site-footer wrap">
    <a href="/recipes">📖 전체 레시피 모아보기</a>
    <span>칼로리는 대략적인 추정치예요.</span>
  </footer>`;

function cardHTML(r) {
  return `
        <li>
          <a class="card" href="/recipe/${r.id}">
            <span class="card-emoji" aria-hidden="true">${r.emoji}</span>
            <span class="card-main">
              <span class="card-name">${esc(r.name)}</span>
              <span class="card-meta"><span class="badge cuisine-${r.cuisine}">${D.CUISINE[r.cuisine].name}</span> ⏱ ${r.time}분 · ${D.levelText(r.level)} · 1인분 약 ${D.kcalPerServing(r)}kcal</span>
              <span class="card-tools">${D.toolsText(r)}</span>
            </span>
          </a>
        </li>`;
}

/* ---------- 레시피 페이지 ---------- */
function recipePage(r) {
  const kcal = D.kcalPerServing(r);
  const lvl = D.kcalLevel(kcal);
  const gauge = Math.min(100, (kcal / (D.MEAL_KCAL * 1.5)) * 100);
  const cuisine = D.CUISINE[r.cuisine].name;
  const title = `${r.name} 레시피 (1인분 ${kcal}kcal) – 자취생 냉장고 파먹기 | ${SITE_NAME}`;
  const description = describe(r);
  const rel = related(r);

  const row = (l) => {
    const i = r.lines.indexOf(l);
    const ing = D.info(l.id);
    const basic = Boolean(D.ALWAYS[l.id]);
    return `
        <li class="ing-row ${basic ? 'basic' : 'req'}">
          <span class="ing-mark">${basic ? '기본' : '·'}</span>
          <span class="ing-name">${ing.emoji} ${esc(ing.name)}${l.note ? ` <small>(${esc(l.note)})</small>` : ''}</span>
          <span class="ing-amount" data-line="${i}">${D.amount(l, 1)}</span>
          <span class="ing-kcal" data-kcal-line="${i}">${l.kcal ? `${l.kcal}kcal` : '-'}</span>
        </li>`;
  };
  const required = r.lines.filter((l) => !l.opt);
  const optional = r.lines.filter((l) => l.opt);

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: r.name,
    description,
    image: [OG_IMAGE],
    url: recipeUrl(r),
    author: { '@type': 'Organization', name: SITE_NAME, url: SITE },
    datePublished: TODAY,
    recipeCuisine: cuisine,
    recipeCategory: '자취 요리',
    keywords: [r.name, `${r.name} 레시피`, '자취 요리', '냉장고 파먹기', ...mainIngredients(r)].join(', '),
    totalTime: `PT${r.time}M`,
    recipeYield: '1인분',
    nutrition: { '@type': 'NutritionInformation', calories: `${kcal} kcal` },
    recipeIngredient: r.lines.map((l) => `${D.info(l.id).name} ${D.amount(l, 1)}${l.opt ? ' (선택)' : ''}`),
    recipeInstructions: r.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, text: stripTags(D.stepHTML(r, s, 1)) })),
  };

  return `${head({ title, description, url: recipeUrl(r), type: 'article', ld })}
<body>
  ${siteHeader([['홈', '/'], ['전체 레시피', '/recipes'], [r.name]])}

  <main class="wrap">
    <article class="panel recipe-page" data-recipe="${r.id}">
      <header class="r-head">
        <span class="r-emoji" aria-hidden="true">${r.emoji}</span>
        <div>
          <p class="r-sub"><span class="badge cuisine-${r.cuisine}">${cuisine}</span> ⏱ ${r.time}분 · ${D.levelText(r.level)} · ${D.toolsText(r)}</p>
          <h1 id="recipe-title">${esc(r.name)}</h1>
        </div>
      </header>
      <p class="r-desc">${esc(description)}</p>

      <div class="r-controls">
        <div class="stepper" role="group" aria-label="인분 선택">
          <button type="button" data-step="-1" aria-label="1인분 줄이기" disabled>−</button>
          <output aria-live="polite"><strong data-servings>1</strong>인분</output>
          <button type="button" data-step="1" aria-label="1인분 늘리기">+</button>
        </div>
        <button type="button" id="share-btn" class="icon-btn">🔗 공유하기</button>
      </div>
      <a id="cook-link" class="primary-btn cook-start" href="/?recipe=${r.id}&amp;cook=1">👨‍🍳 요리 모드로 따라하기</a>

      <section class="kcal-box kcal-${lvl.cls}" aria-label="칼로리">
        <div class="kcal-nums">
          <div><span class="kcal-label">1인분</span><strong>약 ${kcal.toLocaleString()} kcal</strong></div>
          <div><span class="kcal-label"><span data-servings>1</span>인분 전체</span><strong id="kcal-total">약 ${kcal.toLocaleString()} kcal</strong></div>
          <span class="kcal-tag">${lvl.label}</span>
        </div>
        <div class="gauge" aria-hidden="true">
          <div class="gauge-fill" style="width:${gauge}%"></div>
          <div class="gauge-mark" style="left:${100 / 1.5}%"><span>한 끼 권장 ${D.MEAL_KCAL}</span></div>
        </div>
        <p class="kcal-note">필수 재료 기준의 대략적인 추정치예요.</p>
      </section>

      <h2>재료 <small><span data-servings>1</span>인분 기준</small></h2>
      <ul class="ing-table">${required.map(row).join('')}
      </ul>
      ${optional.length ? `<h3>있으면 더 맛있어요 <small>(선택)</small></h3>
      <ul class="ing-table">${optional.map(row).join('')}
      </ul>` : ''}
      <p class="measure-help">밥숟가락 = 집에서 쓰는 숟가락 · 종이컵 = 자판기 종이컵 한 컵 · 꼬집 = 엄지와 검지로 집은 만큼 · "기본" = 소금·설탕·간장·식용유·후추·물</p>

      <h2>만드는 법</h2>
      <ol class="steps">
        ${r.steps.map((s) => `<li>${D.stepHTML(r, s, 1)}</li>`).join('\n        ')}
      </ol>

      <aside class="tip">
        <p class="tip-title">👨‍🍳 ${cuisine} 셰프의 팁</p>
        <p>${esc(r.tip)}</p>
      </aside>

      ${rel.length ? `<h2>비슷한 재료로 만드는 요리</h2>
      <ul class="cards">${rel.map(cardHTML).join('')}
      </ul>` : ''}
    </article>
  </main>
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
  const title = `전체 레시피 ${D.RECIPES.length}가지 – 자취생 냉장고 파먹기 | ${SITE_NAME}`;
  const description = `한식·양식·중식·일식 자취 요리 ${D.RECIPES.length}가지. 냉장고 속 재료로 만드는 간단 레시피를 종이컵·밥숟가락 계량과 칼로리까지 정리했어요.`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: title,
    itemListElement: D.RECIPES.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: recipeUrl(r), name: r.name })),
  };
  return `${head({ title, description, url: `${SITE}/recipes`, ld })}
<body>
  ${siteHeader([['홈', '/'], ['전체 레시피']])}

  <main class="wrap">
    <section class="panel recipe-index">
      <h1 class="panel-title">📖 전체 레시피 ${D.RECIPES.length}가지</h1>
      ${D.CUISINES.map((c) => {
        const list = D.RECIPES.filter((r) => r.cuisine === c.id);
        return `
      <h2>${c.name} <small>${list.length}가지</small></h2>
      <ul class="cards">${list.map(cardHTML).join('')}
      </ul>`;
      }).join('')}
    </section>
  </main>
  ${footer}
</body>
</html>
`;
}

/* ---------- 파일 쓰기 ---------- */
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

const urls = [`${SITE}/`, `${SITE}/recipes`, ...D.RECIPES.map(recipeUrl)];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}
</urlset>
`);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);

// 지워진 레시피의 옛 페이지 정리 (삭제 권한이 없으면 경고만)
for (const f of fs.readdirSync(recipeDir)) {
  if (wanted.has(f)) continue;
  try {
    fs.unlinkSync(path.join(recipeDir, f));
  } catch {
    console.warn(`⚠ 옛 페이지를 지우지 못했어요: web/recipe/${f}`);
  }
}

console.log(`✔ 레시피 페이지 ${D.RECIPES.length}개 + 전체 목록 + sitemap.xml + robots.txt 생성 (사이트 주소: ${SITE})`);
