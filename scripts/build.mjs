import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STORIES } from './content/stories.mjs';
import { ING_NOTES } from './ing-notes.mjs';
import { ING_GUIDES } from './content/ing-guides.mjs';
import { GUIDES } from './content/guides.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');
const read = (p) => fs.readFileSync(path.join(WEB, p), 'utf8');

const D = new Function(`${read('js/data.js')}\n${read('js/recipe-core.js')}
return { ALWAYS, CUISINES, RECIPES, ING, RECIPE, CUISINE, info, levelText, amount,
  kcalPerServing, kcalLevel, MEAL_KCAL, stepHTML, adaptRecipe, josa, INGREDIENTS, photoUrl, photoCreditHTML, icon, dishIcon, dishTile, metaHTML,
  metricAmount, ingAmtHTML, recipeMacros, macroShare, MACRO_TARGET };`)();

const PRODUCTION_URL = 'https://www.refrirecipe.kr';
const SITE = (
  process.env.SITE_URL ||
  (process.env.VERCEL && PRODUCTION_URL) ||
  'http://localhost:3000'
).replace(/\/+$/, '');
const SITE_NAME = '냉장고 퍼먹기';
const OG_IMAGE = `${SITE}/og.png?v=3`;
const TODAY = new Date().toISOString().slice(0, 10);

// 레시피별 평균 별점 (Supabase recipe_rating_summary). 연결이 안 되면 별점 없이 빌드
async function loadRatings() {
  const cfg = read('js/config.js');
  const url = (process.env.SUPABASE_URL || cfg.match(/SUPABASE_URL:\s*['"]([^'"]+)/)?.[1] || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || cfg.match(/SUPABASE_KEY:\s*['"]([^'"]+)/)?.[1] || '';
  if (!url || !key) return {};
  try {
    const res = await fetch(`${url}/rest/v1/recipe_rating_summary?select=recipe_id,rating,ratings`, {
      headers: { apikey: key, ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return {};
    const rows = await res.json();
    return Object.fromEntries(rows.filter((x) => x.ratings > 0 && Number.isFinite(x.rating)).map((x) => [x.recipe_id, x]));
  } catch {
    return {};
  }
}
const RATINGS = await loadRatings();

/* ---------- 페이지별 게시일, 수정일 ----------
 * scripts/content/page-dates.json 에 페이지마다 내용 해시와 날짜를 남겨 두고,
 * 내용이 실제로 바뀐 페이지만 수정일을 오늘로 올려요 (sitemap lastmod, 레시피 datePublished, dateModified).
 * 별점과 사이트 주소(localhost / 실제 도메인)는 해시에서 빼서, 빌드 환경이 달라도 내용이 같으면 날짜가 그대로예요.
 * 내용을 바꾸고 npm run build 를 돌리면 이 파일이 갱신되니 함께 커밋해 주세요. */
const DATES_FILE = path.join(ROOT, 'scripts/content/page-dates.json');
const PAGE_DATES = fs.existsSync(DATES_FILE) ? JSON.parse(fs.readFileSync(DATES_FILE, 'utf8')) : {};
const seenPages = new Set();
const PUBLISHED = '%%DATE_PUBLISHED%%';
const MODIFIED = '%%DATE_MODIFIED%%';
function contentHash(html) {
  const stable = html
    .split(SITE).join('')
    .split(PRODUCTION_URL).join('')
    .replace(/<p class="r-rating">[\s\S]*?<\/p>/g, '')
    .replace(/"aggregateRating":\{[^}]*\},?/g, '');
  return crypto.createHash('sha256').update(stable).digest('hex').slice(0, 16);
}
function pageDates(urlPath, html) {
  seenPages.add(urlPath);
  const hash = contentHash(html);
  const prev = PAGE_DATES[urlPath];
  if (!prev) PAGE_DATES[urlPath] = { hash, published: TODAY, modified: TODAY };
  else if (prev.hash !== hash) PAGE_DATES[urlPath] = { ...prev, hash, modified: TODAY };
  return PAGE_DATES[urlPath];
}

/* ---------- 도구 ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const stripTags = (html) => html.replace(/<[^>]+>/g, '');
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');
const recipeUrl = (r) => `${SITE}/recipe/${r.id}`;
const { icon } = D;
const amountLabel = (l) => {
  const m = D.metricAmount(l, 1);
  const easy = D.amount(l, 1);
  if (m) return `${m} (${easy}${l.opt ? ', 선택' : ''})`;
  return `${easy}${l.opt ? ' (선택)' : ''}`;
};

const stepName = (text, i) => {
  const t = text.replace(/\([^)]*\)/g, '').split(/\.(\s|$)/)[0].replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
  return `${i + 1}단계: ${t.length > 40 ? `${t.slice(0, 39)}…` : t}`;
};

const mainIngredients =(r) => r.lines.filter((l) => !l.opt && !D.ALWAYS[l.id]).map((l) => D.info(l.id).name);

// 검색 결과 설명문: "○○ 칼로리", "○○ 1인분" 검색에 바로 답하고, 이야기 본문의 핵심 요령 한 문장을 붙임
const firstSentence = (p = '') => (p.match(/^.+?[.!?](?=\s|$)/) || [p])[0];
function describe(r) {
  const m = D.recipeMacros(r);
  const tip = firstSentence(STORIES[r.id]?.[1]);
  const base = `${r.name} 1인분 칼로리는 약 ${m.kcal}kcal(탄수화물 ${m.c}g, 단백질 ${m.p}g, 지방 ${m.f}g)예요. `
    + `${withJosa(r.lines.filter((l) => !l.opt && !D.ALWAYS[l.id]).map((l) => shortName(D.info(l.id))).join(', '), '으로/로')} ${r.time}분이면 만들어요.`;
  return tip && base.length + tip.length < 170 ? `${base} ${tip}` : `${base} 종이컵과 밥숟가락으로 쉽게 계량하는 자취 레시피예요.`;
}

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

const missingPhotos = new Set();
const photoOf = (r) => {
  const src = D.photoUrl(r);
  if (!src) return null;
  if (fs.existsSync(path.join(WEB, src))) return src;
  if (!missingPhotos.has(src)) console.warn(`사진 파일이 없어요: web${src} (${r.id})`);
  missingPhotos.add(src);
  return null;
};
const tileOf = (r) => D.dishTile(r, photoOf(r));

// 광고는 글이 있는 페이지에만 (약관, 정책, 링크 모음 같은 페이지에는 싣지 않음)
const ADSENSE = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7161832844616615"
     crossorigin="anonymous"></script>`;
function head({ title, description, url, type = 'website', ld, image = OG_IMAGE, ads = true }) {
  return `<!doctype html>
<html lang="ko">
<head>
  <!-- Google Tag Manager: gtm.js는 방문 통계를 허용했을 때만 consent.js가 불러와요 -->
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag("js", new Date());
  </script>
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
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
  <script>if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));</script>
  <script src="/js/theme.js"></script>
  <script src="/js/consent.js"></script>
  ${ads ? ADSENSE : ''}
  <link rel="icon" href="/favicon.ico" sizes="32x32" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/wanteddev/wanted-sans@v1.0.3/packages/wanted-sans/fonts/webfonts/variable/split/WantedSansVariable.min.css" media="print" onload="this.media='all'" /><noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/wanteddev/wanted-sans@v1.0.3/packages/wanted-sans/fonts/webfonts/variable/split/WantedSansVariable.min.css" /></noscript>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/regular/style.css" media="print" onload="this.media='all'" /><noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/regular/style.css" /></noscript>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600&display=swap" media="print" onload="this.media='all'" /><noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600&display=swap" /></noscript>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Do+Hyeon&text=%EB%83%89%EC%9E%A5%EA%B3%A0%ED%8D%BC%EB%A8%B9%EA%B8%B0&display=swap" media="print" onload="this.media='all'" /><noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Do+Hyeon&text=%EB%83%89%EC%9E%A5%EA%B3%A0%ED%8D%BC%EB%A8%B9%EA%B8%B0&display=swap" /></noscript>
  <link rel="stylesheet" href="/css/style.css" />
  <link rel="stylesheet" href="/css/editorial.css" />
  <link rel="stylesheet" href="/css/pop-accent.css" />
  ${ld ? `<script type="application/ld+json">${jsonLd(ld)}</script>` : ''}
</head>`;
}

function topbar(active) {
  const link = (href, ic, text, key) =>
    `<a class="nav-link ${active === key ? 'active' : ''}" href="${href}"${active === key ? ' aria-current="page"' : ''}>${icon(ic)}<span class="nav-text">${text}</span></a>`;
  return `
  <header class="topbar">
    <div class="wrap topbar-row">
      <a class="brand" href="/" aria-label="${SITE_NAME} 홈">
        <svg class="brand-mark" viewBox="0 0 72 78" aria-hidden="true"><g fill="currentColor"><ellipse cx="41.1" cy="5.5" rx="3.4" ry="4.2"/><ellipse cx="17.8" cy="15.8" rx="3.4" ry="4.2"/><ellipse cx="59" cy="15.3" rx="3.4" ry="4.2"/><ellipse cx="9.2" cy="23.6" rx="3.4" ry="4.2"/><ellipse cx="33.9" cy="27.6" rx="3.4" ry="4.2"/><ellipse cx="47.6" cy="30.3" rx="3.4" ry="4.2"/><ellipse cx="66.2" cy="33" rx="3.4" ry="4.2"/><ellipse cx="17.8" cy="36.9" rx="3.4" ry="4.2"/><ellipse cx="34.2" cy="41.2" rx="3.4" ry="4.2"/><ellipse cx="5" cy="45.6" rx="3.4" ry="4.2"/><ellipse cx="55" cy="49.7" rx="3.4" ry="4.2"/><ellipse cx="43.4" cy="50.3" rx="3.4" ry="4.2"/><ellipse cx="24.4" cy="53.3" rx="3.4" ry="4.2"/><ellipse cx="10.7" cy="62.8" rx="3.4" ry="4.2"/><ellipse cx="52" cy="62.1" rx="3.4" ry="4.2"/><ellipse cx="32.2" cy="73" rx="3.4" ry="4.2"/></g></svg>
        <span class="brand-word">냉장고 퍼먹기</span>
      </a>
      <nav class="nav" aria-label="메뉴">
        ${link('/', 'magnifying-glass', '요리 찾기', 'home')}
        ${link('/recipes', 'book-open-text', '전체 레시피', 'recipes')}
        ${link('/?view=community', 'users-three', '모두의 레시피', 'community')}
        ${link('/?view=favorites', 'heart', '즐겨찾기', 'favorites')}
        ${link('/?view=kitchen', 'cooking-pot', '내 부엌', 'kitchen')}
      </nav>
      <div class="topbar-actions">
        <div id="theme-switch" class="theme-switch">
          <button type="button" id="theme-btn" class="btn-icon" aria-haspopup="menu" aria-expanded="false" aria-controls="theme-menu" aria-label="테마 바꾸기" title="테마 바꾸기"><i class="ph ph-palette" aria-hidden="true"></i></button>
          <div id="theme-menu" class="theme-menu" role="menu" aria-label="테마" hidden></div>
        </div>
        <div id="auth-area" class="auth-area"><a class="btn btn-primary btn-sm" href="/?login=1">${icon('sign-in')}로그인</a></div>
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
        <a href="/guide">자취 요리 가이드</a>
        <a href="/?view=community">모두의 레시피</a>
      </nav>
      <nav class="footer-col" aria-label="안내">
        <h2>안내</h2>
        <a href="/about">사이트 소개</a>
        <a href="/faq">자주 하는 질문</a>
        <a href="/terms">이용약관</a>
        <a href="/privacy"><strong>개인정보처리방침</strong></a>
        <a href="/cookies">쿠키 정책</a>
        <button type="button" class="footer-btn" data-action="cookie-settings">쿠키 설정</button>
        <a href="mailto:jeho0809@naver.com">문의하기</a>
        <a href="/rss.xml">RSS</a>
        <a href="/family">FAMILY SITE</a>
      </nav>
    </div>
    <div class="wrap footer-bottom">
      <p class="footer-note">칼로리와 g, ml은 대략적인 값이에요. AI 셰프의 레시피는 AI가 만든 것이니 알레르기 재료와 익힘 정도를 꼭 확인해 주세요.</p>
      <p>운영 황제호, 문의 <a href="mailto:jeho0809@naver.com">jeho0809@naver.com</a></p>
      <p class="footer-copy">© 2026 냉장고 퍼먹기. All rights reserved.</p>
    </div>
  </footer>
  <script defer src="/js/config.js"></script>
  <script defer src="/js/site-auth.js"></script>`;

// 전체 레시피 검색, 필터용 정보 (js/recipes-filter.js)
const filterData = (r) => {
  const words = [r.name, ...r.lines.filter((l) => !D.ALWAYS[l.id]).map((l) => D.info(l.id).name.replace(/\s*\(.*\)$/, ''))].join(' ');
  return `data-search="${esc(words.replace(/\s+/g, '').toLowerCase())}" data-time="${r.time}" data-level="${r.level}" data-kcal="${D.kcalPerServing(r)}" data-tools="${r.tools.join(',')}"`;
};

function cardHTML(r, i = 0, { name = r.name, note = '' } = {}) {
  return `
        <li style="--i:${Math.min(i, 12)}" ${filterData(r)}>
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
// 1인분 영양 정보: 재료 열량을 탄수화물, 단백질, 지방 비율로 나눈 값과 한 줄 해석
const STAPLES = new Set(['rice', 'cupbap', 'pasta', 'ramen', 'somen', 'udon', 'bread', 'tortilla', 'tteok', 'dumpling', 'dangmyeon']);
function nutritionHTML(r) {
  const m = D.recipeMacros(r);
  const sh = D.macroShare(m);
  const T = D.MACRO_TARGET;
  const notes = [];
  if (sh.p > T.p[1]) notes.push('단백질 비율이 높아 운동한 날이나 든든한 한 끼로 좋아요.');
  else if (sh.p < T.p[0]) notes.push('단백질이 적은 편이라 달걀이나 두부, 우유를 곁들이면 균형이 맞아요.');
  if (sh.f > T.f[1]) notes.push('지방 비율이 높은 편이라 채소 반찬이나 과일을 곁들여 보세요.');
  if (sh.c > T.c[1]) notes.push('탄수화물 위주라 단백질 반찬을 하나 더하면 좋아요.');
  if (!notes.length) notes.push('탄수화물, 단백질, 지방이 권장 비율에 가깝게 들어 있어요.');
  const side = !r.lines.some((l) => STAPLES.has(l.id));
  return `
        <h2 class="r-section-title">칼로리, 영양 정보 <small>1인분</small></h2>
        <p class="r-text"><b>${esc(r.name)} 1인분 칼로리는 약 ${m.kcal.toLocaleString()}kcal</b>예요. 탄수화물 ${m.c}g, 단백질 ${m.p}g, 지방 ${m.f}g이 들어 있어요.</p>
        <dl class="nutri-grid">
          <div><dt>열량</dt><dd>${m.kcal.toLocaleString()}<small>kcal</small></dd></div>
          <div><dt>탄수화물</dt><dd>${m.c}<small>g, ${sh.c}%</small></dd></div>
          <div><dt>단백질</dt><dd>${m.p}<small>g, ${sh.p}%</small></dd></div>
          <div><dt>지방</dt><dd>${m.f}<small>g, ${sh.f}%</small></dd></div>
        </dl>
        <p class="r-text">${notes.join(' ')}${side ? ` 국이나 반찬이라 밥 한 공기(약 300kcal)와 함께 먹으면 한 끼 약 ${(m.kcal + 300).toLocaleString()}kcal예요.` : ''}</p>
        <p class="note">%는 열량에서 차지하는 비율이고, 권장 비율은 탄수화물 ${T.c.join('~')}%, 단백질 ${T.p.join('~')}%, 지방 ${T.f.join('~')}%예요(한국인 영양섭취기준). 재료 열량으로 계산한 대략적인 값이에요.</p>`;
}

// 대체할 수 있는 재료, 남은 재료 손질과 보관 (scripts/ing-notes.mjs)
function ingNotesHTML(r) {
  const ids = [...new Set(r.lines.filter((l) => !D.ALWAYS[l.id] && ING_NOTES[l.id]).map((l) => l.id))];
  if (!ids.length) return '';
  const name = (id) => D.info(id).name.replace(/\s*\(.*\)$/, '');
  return `
        <h2 class="r-section-title">대체할 수 있는 재료</h2>
        <ul class="r-notes">
          ${ids.slice(0, 5).map((id) => `<li><b>${esc(name(id))}</b> ${esc(ING_NOTES[id].sub)}</li>`).join('\n          ')}
        </ul>
        <h2 class="r-section-title">남은 재료 손질과 보관</h2>
        <ul class="r-notes">
          ${ids.slice(0, 3).map((id) => `<li><b>${esc(name(id))}</b> ${esc(ING_NOTES[id].keep)}</li>`).join('\n          ')}
        </ul>`;
}

function recipePage(r) {
  const kcal = D.kcalPerServing(r);
  const lvl = D.kcalLevel(kcal);
  const cuisine = D.CUISINE[r.cuisine].name;
  const title = `${r.name} 1인분 레시피, 칼로리 ${kcal}kcal, ${r.time}분 | ${SITE_NAME}`;
  const description = describe(r);
  const rel = related(r);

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
    datePublished: PUBLISHED,
    dateModified: MODIFIED,
    recipeCuisine: cuisine,
    recipeCategory: '자취 요리',
    keywords: [r.name, `${r.name} 레시피`, ...variants.map((v) => v.name), '자취 요리', '집밥', '냉장고 파먹기', ...mainIngredients(r)].join(', '),
    totalTime: `PT${r.time}M`,
    recipeYield: '1인분',
    ...(RATINGS[r.id] ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: RATINGS[r.id].rating, ratingCount: RATINGS[r.id].ratings, bestRating: 5, worstRating: 1 } } : {}),
    nutrition: (() => {
      const m = D.recipeMacros(r);
      return { '@type': 'NutritionInformation', calories: `${kcal} kcal`, carbohydrateContent: `${m.c} g`, proteinContent: `${m.p} g`, fatContent: `${m.f} g`, servingSize: '1인분' };
    })(),
    recipeIngredient: r.lines.map((l) => `${D.info(l.id).name} ${amountLabel(l)}`),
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
    ${photoOf(r) ? `<figure class="r-figure"><img class="r-photo" src="${photoOf(r)}" alt="${esc(r.name)} 사진" />${D.photoCreditHTML(r)}</figure>` : ''}
    <header class="r-head">
      ${tileOf(r)}
      <div>
        ${D.metaHTML(r)}
        <h1 id="recipe-title" class="r-title">${esc(r.name)}</h1>
        ${RATINGS[r.id] ? `<p class="r-rating"><span class="stars-avg" aria-hidden="true">★</span><b>${RATINGS[r.id].rating.toFixed(1)}</b><small>후기 ${RATINGS[r.id].ratings}개의 평균 별점</small></p>` : ''}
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

        ${nutritionHTML(r)}
        ${ingNotesHTML(r)}

        ${STORIES[r.id] ? `<h2 class="r-section-title">이 요리 이야기</h2>
        <div class="r-story">
          ${STORIES[r.id].map((p) => `<p>${esc(p)}</p>`).join('\n          ')}
        </div>` : ''}

        ${guideLinksHTML(guidesForRecipe(r))}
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
  <script defer src="/js/data.js"></script>
  <script defer src="/js/recipe-core.js"></script>
  <script defer src="/js/recipe-page.js"></script>
</body>
</html>
`;
}

/* ---------- 전체 레시피 목록 ---------- */
function indexPage() {
  const title = `전체 레시피 ${D.RECIPES.length}가지 | ${SITE_NAME}`;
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
    <form class="recipe-filter" role="search" aria-label="레시피 찾기">
      <div class="search-wrap">
        ${icon('magnifying-glass')}
        <label class="visually-hidden" for="rf-q">요리 이름이나 재료로 찾기</label>
        <input id="rf-q" class="search" type="search" placeholder="요리 이름이나 재료로 찾기 (예: 김치, 파스타)" autocomplete="off" />
      </div>
      <div class="filters" role="group" aria-label="조건">
        <button type="button" class="chip" data-rf="quick" aria-pressed="false">${icon('timer')}15분 이내</button>
        <button type="button" class="chip" data-rf="easy" aria-pressed="false">${icon('thumbs-up')}쉬움</button>
        <button type="button" class="chip" data-rf="light" aria-pressed="false">${icon('leaf')}500kcal 이하</button>
        <button type="button" class="chip" data-rf="micro" aria-pressed="false">${icon('lightning')}전자레인지</button>
        <button type="button" class="chip" data-rf="nofire" aria-pressed="false">${icon('knife')}불 없이</button>
      </div>
      <p id="rf-count" class="rf-count" aria-live="polite"></p>
    </form>
    <p id="rf-empty" class="panel-empty" hidden>조건에 맞는 레시피가 없어요. 조건을 줄이거나 다른 이름으로 찾아보세요.</p>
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
  <script defer src="/js/recipes-filter.js"></script>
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
  const optName = (r) => D.adaptRecipe(r, (id) => id === ing.id || Boolean(D.ALWAYS[id]) || !r.lines.find((l) => l.id === id)?.opt).name;

  const together = new Map();
  all.forEach((r) => r.lines.forEach((l) => {
    if (l.id !== ing.id && HAS_PAGE.has(l.id)) together.set(l.id, (together.get(l.id) || 0) + 1);
  }));
  const pals = [...together].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id]) => D.ING[id]);

  const title = `${name} 요리 ${all.length}가지, ${withJosa(name, '으로/로')} 할 수 있는 자취 레시피 | ${SITE_NAME}`;
  const description = `${withJosa(name, '으로/로')} 할 수 있는 요리 ${all.length}가지: ${all.slice(0, 4).map((r) => `${r.name}(${D.kcalPerServing(r)}kcal)`).join(', ')} 등. `
    + `${ING_GUIDES[ing.id] ? `${name} 고르는 법, 손질법, 보관법과 ` : ''}1인분 칼로리까지 정리했어요.`;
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
    ${ING_GUIDES[ing.id] ? `
    <section class="index-group ing-guide" aria-labelledby="g-guide">
      <h2 id="g-guide">${name} 고르기, 손질, 보관</h2>
      ${[['pick', '고르는 법'], ['prep', '손질법'], ['keep', '보관법'], ['use', '남았을 때 활용']].map(([k, h]) => `
      <h3>${h}</h3>
      <p>${esc(ING_GUIDES[ing.id][k])}</p>`).join('')}
    </section>` : ''}
    ${pals.length ? `
    <section class="index-group" aria-labelledby="g-pals">
      <h2 id="g-pals">${withJosa(name, '과/와')} 함께 자주 쓰는 재료</h2>
      ${ingLinks(pals)}
    </section>` : ''}
    ${guideLinksHTML(['fridge-storage', 'use-up-leftovers', 'one-person-grocery'])}
  </main>
  ${footer}
</body>
</html>
`;
}

/* ---------- 개인정보처리방침 ---------- */
const PRIVACY_DATE = '2026년 11월 30일';
function privacyPage() {
  const title = `개인정보처리방침 | ${SITE_NAME}`;
  const description = `${SITE_NAME}가 어떤 정보를 왜 저장하고 언제 지우는지 안내해요.`;
  const section = (h, body) => `
    <section class="policy-section">
      <h2>${h}</h2>
      ${body}
    </section>`;
  return `${head({ title, description, url: `${SITE}/privacy`, ads: false })}
<body>
  ${topbar('')}
  ${breadcrumb([['홈', '/'], ['개인정보처리방침']])}

  <main class="wrap policy-page">
    <h1 class="page-title">개인정보처리방침</h1>
    <p class="policy-lead">${SITE_NAME}(이하 "서비스")는 서비스를 이용하는 데 꼭 필요한 정보만 저장하고, 그 밖의 목적으로 쓰지 않아요. 로그인하지 않아도 재료 고르기, 레시피 보기, AI 셰프를 쓸 수 있어요.</p>
    ${section('1. 저장하는 정보', `
      <ul>
        <li><b>회원가입, 로그인</b>: 이름, 닉네임, 아이디, 이메일 주소, 비밀번호, 필수 항목 동의 시각. 비밀번호는 암호화되어 로그인 서비스(Supabase)에 저장되며 운영자도 볼 수 없어요. 이름과 아이디는 본인만 볼 수 있어요.</li>
        <li><b>직접 남기는 정보</b>: 즐겨찾기(레시피, 인분, 그때 고른 재료), 직접 올린 레시피와 레시피 사진, 닉네임, 추천, 후기와 후기 사진.</li>
        <li><b>방문 통계</b>: 화면 아래 안내에서 <b>모두 허용</b>을 고른 경우에만 Vercel Web Analytics로 페이지 방문 수 같은 익명 통계를 모아요. 쿠키를 쓰지 않고 개인을 알아보는 정보는 저장하지 않아요. 바닥글의 <b>쿠키 설정</b>에서 언제든 바꿀 수 있어요.</li>
        <li><b>Google 애널리틱스</b>: Google 애널리틱스로 방문 기록을 모읍니다. 화면 아래 안내에서 <b>모두 허용</b>을 고른 경우에만 Google 태그 관리자(Google Tag Manager)를 통해 불러오며, 어떤 페이지를 언제 봤는지, 기기와 브라우저 종류, 대략적인 지역 같은 정보를 쿠키(_ga 등)로 모아요. 이름, 이메일 같은 계정 정보는 보내지 않아요. <b>필수만 허용</b>으로 바꾸면 더 이상 불러오지 않고 이 쿠키를 지워요.</li>
        <li><b>재료 검색 기록</b>: 어떤 레시피부터 추가할지 정하려고, AI 셰프에 넣은 재료 이름과 (방문 통계를 <b>모두 허용</b>한 경우) 요리 찾기에서 만들 수 있는 요리가 없었던 재료 조합을 저장해요. 재료 이름만 남기고 누가 검색했는지는 저장하지 않으며, 180일이 지나면 지워요.</li>
        <li><b>내 기기에 저장</b>: 고른 재료, 테마, 인분, 장보기 목록, 최근 본 레시피 등은 브라우저 저장소(localStorage)에만 남아요. 요리 기록은 로그인했을 때 계정에도 저장돼 다른 기기에서도 보여요. 자세한 목록은 <a href="/cookies">쿠키 정책</a>에 있어요.</li>
      </ul>`)}
    ${section('2. 광고', `
      <p>서비스는 운영비를 마련하기 위해 Google AdSense 광고를 보여 줘요.</p>
      <ul>
        <li>Google을 포함한 제3자 광고 업체는 쿠키를 사용해 이용자가 이 사이트나 다른 사이트를 방문한 기록을 바탕으로 광고를 게재할 수 있어요.</li>
        <li>Google은 광고 쿠키로 이용자에게 맞는 광고를 보여 줘요. 자세한 내용은 <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">Google이 파트너 사이트의 정보를 사용하는 방식</a>에서 볼 수 있어요.</li>
        <li><a href="https://myadcenter.google.com/" target="_blank" rel="noopener">Google 내 광고 센터</a>에서 맞춤 광고를 끌 수 있고, <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener">aboutads.info</a>에서 다른 광고 업체의 맞춤 광고도 끌 수 있어요.</li>
        <li>서비스는 광고 업체로부터 이름, 이메일 같은 개인을 알아보는 정보를 받지 않아요.</li>
      </ul>`)}
    ${section('3. 이용 목적', `
      <ul>
        <li>로그인과 계정 확인</li>
        <li>즐겨찾기, 요리 기록, 직접 만든 레시피, 추천, 후기 기능 제공</li>
        <li>문의 응답과 서비스 개선</li>
      </ul>`)}
    ${section('4. 다른 사람에게 보이는 정보', `
      <p>모두의 레시피와 후기에 적은 <b>닉네임, 레시피, 레시피 사진, 후기, 후기 사진</b>은 로그인하지 않은 사람을 포함해 누구나 볼 수 있어요. 이름, 아이디, 이메일 주소는 공개하지 않아요.</p>`)}
    ${section('5. 보관 기간과 삭제', `
      <p>로그인한 뒤 상단의 내 닉네임 → <b>회원 탈퇴</b>에서 언제든 직접 탈퇴할 수 있어요. 탈퇴하면 회원 정보와 즐겨찾기, 요리 기록, 레시피와 레시피 사진, 추천, 후기, 후기 사진이 바로 함께 지워지고 되돌릴 수 없어요. Vercel 방문 통계는 익명이라 개인별로 지울 대상이 없어요. Google 애널리틱스 방문 기록은 Google에서 14개월이 지나면 자동으로 지워지고, <b>필수만 허용</b>으로 바꾸면 내 기기의 Google 애널리틱스 쿠키도 지워져요.</p>`)}
    ${section('6. 처리를 맡기는 곳', `
      <p>서비스 운영을 위해 아래 회사의 서비스를 써요. 데이터는 해외 서버에 저장될 수 있어요.</p>
      <ul>
        <li><b>Supabase</b>: 로그인, 데이터베이스, 레시피 사진과 후기 사진 저장</li>
        <li><b>Vercel</b>: 웹사이트 호스팅, 방문 통계</li>
        <li><b>Google AdSense</b>: 광고 게재. 위 <b>2. 광고</b>를 봐 주세요.</li>
        <li><b>Google 애널리틱스, Google Tag Manager</b>: 방문 통계 (모두 허용을 고른 경우에만). 자세한 내용은 <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google 개인정보처리방침</a>에서 볼 수 있어요.</li>
        <li><b>외부 AI 서비스</b>: AI 셰프와 오늘의 세 끼. <b>고른 재료 이름과 요리 이름만</b> 보내고 이름, 이메일 같은 계정 정보는 보내지 않아요.</li>
      </ul>`)}
    ${section('7. 이용자의 권리', `
      <p>언제든지 내 정보를 확인하거나 고치고 지워 달라고 요청할 수 있어요. 즐겨찾기, 레시피, 후기는 화면에서 직접 지울 수도 있어요.</p>`)}
    ${section('8. 개인정보 보호 책임자', `
      <p>황제호, <a href="mailto:jeho0809@naver.com">jeho0809@naver.com</a></p>`)}
    <p class="policy-date">시행일: ${PRIVACY_DATE}</p>
  </main>
  ${footer}
</body>
</html>
`;
}


/* ---------- 정책 페이지 공통 ---------- */
function policyPage({ slug, name, description, lead, sections, date, ads = false }) {
  const title = `${name} | ${SITE_NAME}`;
  return `${head({ title, description, url: `${SITE}/${slug}`, ads })}
<body>
  ${topbar('')}
  ${breadcrumb([['홈', '/'], [name]])}

  <main class="wrap policy-page">
    <h1 class="page-title">${name}</h1>
    <p class="policy-lead">${lead}</p>
    ${sections.map(([h, body]) => `
    <section class="policy-section">
      <h2>${h}</h2>
      ${body}
    </section>`).join('')}
    ${date ? `<p class="policy-date">시행일: ${date}</p>` : ''}
  </main>
  ${footer}
</body>
</html>
`;
}

/* ---------- 이용약관 ---------- */
const TERMS_DATE = '2026년 11월 25일';
function termsPage() {
  return policyPage({
    slug: 'terms',
    name: '이용약관',
    description: `${SITE_NAME}를 이용할 때 지켜야 할 약속과 운영자의 책임 범위를 안내해요.`,
    lead: `이 약관은 ${SITE_NAME}(이하 "서비스")를 이용하는 모든 분과 운영자 사이의 약속이에요. 서비스는 무료이고, 로그인하지 않아도 재료 고르기, 레시피 보기, AI 셰프를 쓸 수 있어요.`,
    date: TERMS_DATE,
    sections: [
      ['1. 회원가입과 탈퇴', `
      <ul>
        <li>만 14세 이상이면 이 약관과 <a href="/privacy">개인정보처리방침</a>에 동의하고 가입할 수 있어요.</li>
        <li>가입 정보는 본인의 정확한 정보로 적어 주세요. 다른 사람의 정보로 가입하면 이용이 제한될 수 있어요.</li>
        <li>계정과 비밀번호는 본인이 관리해요. 로그인한 뒤 내 정보에서 언제든 직접 탈퇴할 수 있어요.</li>
      </ul>`],
      ['2. 이용자가 올리는 글과 사진', `
      <ul>
        <li>모두의 레시피와 레시피 사진, 후기, 후기 사진(이하 "게시물")의 권리는 올린 분에게 있어요.</li>
        <li>올린 분은 서비스가 게시물을 사이트 안에서 보여 주고, 공유 링크와 검색 결과에 노출하는 데 필요한 범위에서 쓰는 것을 허락해요. 게시물을 지우면 이 허락도 끝나요.</li>
        <li>게시물은 로그인하지 않은 사람을 포함해 누구나 볼 수 있어요.</li>
      </ul>`],
      ['3. 올리면 안 되는 것', `
      <ul>
        <li>다른 사람의 글, 사진, 레시피를 허락 없이 옮긴 것</li>
        <li>다른 사람의 개인정보, 욕설, 차별, 음란하거나 불법인 내용</li>
        <li>광고, 홍보, 같은 내용의 반복 게시</li>
        <li>건강을 해칠 수 있는 위험한 조리법을 안전한 것처럼 소개하는 내용</li>
      </ul>
      <p>이런 게시물은 알리지 않고 숨기거나 지울 수 있고, 반복되면 이용을 제한할 수 있어요.</p>`],
      ['4. AI 셰프와 레시피 정보', `
      <ul>
        <li>AI 셰프의 레시피는 AI가 만든 것이라 틀린 내용이 있을 수 있어요. 재료의 양, 익힘 정도, 알레르기 재료는 직접 확인해 주세요.</li>
        <li>칼로리, g, ml, 재료비는 대략적인 값이에요. 건강 관리나 의료 판단의 근거로 쓰지 마세요.</li>
        <li>AI 셰프는 공정한 이용을 위해 하루 사용 횟수가 정해져 있어요. 자동 프로그램으로 대량 요청하면 이용을 제한할 수 있어요.</li>
      </ul>`],
      ['5. 서비스의 변경과 중단', `
      <p>서비스는 개인이 운영하는 무료 서비스예요. 기능을 바꾸거나 점검, 장애, 운영상 이유로 잠시 또는 완전히 중단할 수 있어요. 완전히 중단할 때는 사이트에 미리 알릴게요.</p>`],
      ['6. 책임의 범위', `
      <p>운영자는 서비스를 성실하게 운영하지만, 레시피를 따라 하다 생긴 문제나 이용자끼리의 다툼, 이용자가 올린 게시물의 내용에 대해서는 고의나 중대한 과실이 없으면 책임지지 않아요.</p>`],
      ['7. 약관의 변경', `
      <p>약관을 바꿀 때는 시행 7일 전까지 사이트에 알려요. 바뀐 약관에 동의하지 않으면 탈퇴할 수 있어요.</p>`],
      ['8. 문의', `
      <p>황제호, <a href="mailto:jeho0809@naver.com">jeho0809@naver.com</a></p>`],
    ],
  });
}

/* ---------- 패밀리 사이트 ---------- */
const FAMILY_SITES = [
  { name: '원클릭에이아이 (ONECLICK AI)', desc: 'AI를 직접 만들고 학습해 볼 수 있는 AI 교육 서비스', url: 'https://oneclickai.co.kr' },
  { name: '뉴트리비다 (nutrivida)', desc: '식약처 기준 영양제 정보를 정리하고, 복용 중인 약까지 고려해 맞춤 영양제를 추천하는 서비스', url: 'https://www.nutrivida.kr' },
  { name: 'Study License', desc: 'IT 자격증 시험 일정과 접수 정보를 확인하고 모의고사로 실력을 점검하는 사이트', url: 'https://itcert-study.kr' },
  { name: 'Z-DAY : 좀비 사태 생존 게임', desc: '좀비 사태 속에서 20일을 버티며 생존 경로를 고르는 선택형 생존 게임', url: 'https://zombisurvival.com' },
  { name: 'Detour AI', desc: 'URL을 입력하면 AI가 실제 페이지에서 사용자 과제를 직접 수행하며 UX 마찰을 분석하는 서비스', url: 'https://www.detourai.co.kr' },
  { name: '뮤즈닷컴', desc: '영화, 뮤지컬, 연극 흥행을 예측하는 모의투자와 회차, 캐스트, 좌석까지 남기는 관람 일지', url: 'https://www.mustock.kr' },
  { name: '랜선펫파크', desc: '강아지와 고양이의 건강, 영양, 품종 정보를 모은 반려동물 케어 대백과와 자랑 커뮤니티', url: 'https://www.meowbow.co.kr' },
  { name: 'Pianote', desc: '메트로놈, 온라인 피아노, 코드 찾기와 곡별 연습 노트를 담은 나만의 피아노 연습 노트', url: 'https://www.pianote.kr' },
  { name: '404: INTERNET NOT FOUND', desc: '개인 홈페이지, 채팅방, 플래시 게임, MP3까지 2000년대 인터넷을 직접 체험하는 사라진 인터넷 박물관', url: 'https://www.internetmuseum.kr' },
  { name: '메시지 탐정', desc: '받은 카톡과 문자를 분석해 썸, 연애, 직장 등 관계에 맞는 답장을 추천해 주는 서비스', url: 'https://www.msgcase.kr' },
  { name: 'GiftFinder', desc: '나이, 관계, 관심사, 예산, 목적에 맞춰 딱 맞는 선물을 추천해 주는 서비스', url: 'https://www.giftfinder.kr' },
  { name: '캡슐팝 (CAPSULE POP)', desc: '캐릭터 가챠와 쿠지를 온라인에서 뽑아 컬렉션을 모으고, 중복 굿즈는 교환할 수 있는 온라인 가챠샵', url: 'https://www.capsulepop.co.kr' },
  { name: 'WHERE TO?', desc: '내 예산으로 갈 수 있는 해외여행지와 항공, 숙박, 식비 예상 경비, 월별 날씨를 비교해 주는 서비스', url: 'https://www.whereto.co.kr' },
  { name: '월급 좀도둑', desc: '일하기 싫을 때 띄워 두는 Windows 업데이트, AI 터미널 같은 일하는 척 화면 모음', url: 'https://www.salarytinythief.com' },
  { name: '화장실지도', desc: '내 주변 공중화장실, 지하철역, 카페 화장실과 비밀번호 없이 쓸 수 있는지를 지도에서 찾는 서비스', url: 'https://www.seeunext.co.kr' },
  { name: 'B - Course', desc: '가고 싶은 곳 하나만 고르면 근처 맛집과 카페로 데이트 코스와 시간표를 짜 주는 서비스', url: 'https://www.bcourse.co.kr' },
  { name: '팬더스', desc: '몰려오는 적을 처치하며 버티는 로그라이크 생존 액션 게임', url: 'https://www.goblin-suriver.kr' },
  { name: '국내여행 어디로 갈까?', desc: '대한민국 지도에 다트를 던져 랜덤으로 국내 여행지를 정해 보는 사이트', url: 'https://www.tripdart.kr' },
  { name: '빅캣', desc: '아기 고양이가 아파트 물건을 넘어뜨리며 거대 고양이로 커지는 3D 웹 게임', url: 'https://lasttrain.kr' },
  { name: '우리 강아지 행복하개? 3D', desc: '관찰 카메라로 문제 행동을 찾고 훈련사 코칭으로 바로잡는 1인칭 반려견 행동교정 시뮬레이션', url: 'https://www.1q2w3e4r5t.com' },
  { name: '오늘 저녁 뭐 먹지', desc: '오늘도 수고한 당신을 위한 랜덤 저녁 메뉴 추천', url: 'https://www.carryaout.co.kr' },
];
function familyPage() {
  return policyPage({
    slug: 'family',
    name: 'FAMILY SITE',
    description: `${SITE_NAME}와 함께하는 패밀리 사이트를 소개해요.`,
    lead: `${SITE_NAME}와 함께하는 사이트들이에요. 이름을 누르면 새 창으로 열려요.`,
    sections: FAMILY_SITES.map((s) => [
      `<a href="${s.url}" target="_blank" rel="noopener">${esc(s.name)}</a>`,
      `<p>${esc(s.desc)}</p>
      <p><a href="${s.url}" target="_blank" rel="noopener">${s.url.replace(/^https?:\/\//, '')}</a></p>`,
    ]),
  });
}

/* ---------- 쿠키 정책 ---------- */
const COOKIES_DATE = '2026년 11월 30일';
function cookiesPage() {
  return policyPage({
    slug: 'cookies',
    name: '쿠키 정책',
    description: `${SITE_NAME}가 브라우저에 무엇을 저장하고 왜 쓰는지 안내해요.`,
    lead: `${SITE_NAME}는 서비스가 동작하는 데 필요한 값을 브라우저 저장소(localStorage)에 저장하고, 광고를 보여 주기 위해 Google AdSense의 쿠키를, 방문 통계를 허용한 경우 Google 애널리틱스의 쿠키를 사용해요.`,
    date: COOKIES_DATE,
    sections: [
      ['1. 꼭 필요한 저장 (항상 사용)', `
      <p>이 값이 없으면 로그인이나 재료 고르기 같은 기본 기능이 동작하지 않아서, 동의 여부와 관계없이 써요.</p>
      <ul>
        <li><b>로그인 상태</b>: 로그인 서비스(Supabase)가 저장하는 로그인 정보. 로그아웃하면 지워져요.</li>
        <li><b>화면 설정</b>: 테마, 고른 재료, 인분, 최근 본 레시피 30개(<b>오늘 뭐 먹지?</b>가 취향에 맞는 요리를 고를 때 써요. 서버로 보내지 않아요)</li>
        <li><b>내 부엌</b>: 요리 기록, 장보기 목록, 이번 주 식단</li>
        <li><b>빠르게 보여 주기 위한 임시 저장</b>: 재료 시세(6시간), AI 셰프가 최근 추천한 요리 이름(같은 요리를 다시 추천하지 않으려고)</li>
        <li><b>동의 기록</b>: 이 안내에서 고른 값과 고른 시각</li>
      </ul>`],
      ['2. 방문 통계 (허용할 때만)', `
      <p>화면 아래 안내에서 <b>모두 허용</b>을 고른 경우에만 아래 두 가지를 불러와요. <b>필수만 허용</b>을 고르면 둘 다 불러오지 않아요.</p>
      <ul>
        <li><b>Vercel Web Analytics</b>: 어떤 페이지가 많이 열리는지 같은 익명 통계만 모아요. 쿠키를 쓰지 않고 개인을 알아보는 정보는 저장하지 않아요.</li>
        <li><b>Google 애널리틱스</b> (Google Tag Manager로 불러옴): 방문한 페이지, 기기와 브라우저 종류 같은 방문 기록을 모으려고 <b>_ga, _ga_*</b> 쿠키를 최대 2년 동안 저장해요. <b>필수만 허용</b>으로 바꾸면 이 쿠키를 지워요.</li>
      </ul>`],
      ['3. 광고 쿠키', `
      <p>사이트에 광고를 보여 주기 위해 Google AdSense를 불러와요. Google과 제3자 광고 업체는 쿠키를 사용해 이 사이트와 다른 사이트의 방문 기록을 바탕으로 광고를 게재할 수 있어요. <a href="https://myadcenter.google.com/" target="_blank" rel="noopener">Google 내 광고 센터</a>에서 맞춤 광고를 끌 수 있고, 자세한 내용은 <a href="/privacy">개인정보처리방침</a>의 <b>2. 광고</b>에 있어요.</p>`],
      ['4. 외부에서 불러오는 파일', `
      <p>글꼴(Google Fonts, jsDelivr)과 아이콘은 외부 서버에서 받아 와요. 이 과정에서 해당 서버가 접속 기록(IP 주소 등)을 남길 수 있지만, 서비스는 이 정보를 받지 않아요.</p>`],
      ['5. 설정 바꾸기', `
      <p>바닥글의 <b>쿠키 설정</b>을 누르면 언제든 다시 고를 수 있어요. 브라우저 설정에서 사이트 데이터를 지우면 저장된 값이 모두 지워지고, 이때 로그인과 고른 재료도 함께 사라져요. 로그인한 상태의 요리 기록은 계정에 남아 있어 다시 로그인하면 돌아와요.</p>`],
      ['6. 문의', `
      <p>황제호, <a href="mailto:jeho0809@naver.com">jeho0809@naver.com</a></p>`],
    ],
  });
}

/* ---------- 사이트 소개 ---------- */
function aboutPage() {
  const byCuisine = D.CUISINES.map((c) => `${c.name} ${D.RECIPES.filter((r) => r.cuisine === c.id).length}가지`).join(', ');
  return policyPage({
    slug: 'about',
    name: '사이트 소개',
    ads: true,
    description: `${SITE_NAME}는 냉장고에 남은 재료로 지금 만들 수 있는 집밥, 자취 요리를 찾아 주는 레시피 사이트예요.`,
    lead: `${SITE_NAME}는 "냉장고에 이것밖에 없는데 뭘 해 먹지?"라는 고민에서 시작했어요. 장을 새로 보지 않아도, 냉장고에 남은 재료만 골라 넣으면 지금 바로 만들 수 있는 요리를 찾아 드려요.`,
    sections: [
      ['1. 왜 만들었나요', `
      <p>혼자 살면서 저녁은 거의 배달로 해결했어요. 퇴근하고 지친 채로 냉장고를 열면 반쯤 남은 양파, 유통기한이 다가오는 계란, 언제 샀는지 모를 김치가 있었지만, 이걸로 뭘 만들 수 있을지 떠오르지 않아 결국 배달 앱을 켜곤 했어요. 그렇게 한 달을 보내고 나면 배달비와 음식값은 쌓여 있었고, 냉장고 속 재료는 그대로 버려졌어요.</p>
      <p>돌아보니 요리를 못해서가 아니라, 지금 있는 재료로 무엇을 만들 수 있는지 몰라서 시작을 못 했던 거였어요. 레시피를 검색하면 집에 없는 재료나 저울, 계량컵이 필요한 경우가 많았고, 4인분 기준인 양을 혼자 먹을 만큼 줄이는 것도 번거로웠어요.</p>
      <p>그래서 냉장고에 있는 재료만 고르면 지금 바로 만들 수 있는 요리를 알려 주고, 종이컵과 밥숟가락만으로 1인분을 잴 수 있는 사이트를 만들었어요. 거창한 요리가 아니어도 괜찮아요. 일주일에 한두 번이라도 배달 대신 직접 만든 한 끼를 먹는 것, ${SITE_NAME}는 그 작은 변화를 돕고 싶어요.</p>`],
      ['2. 이런 분을 위해 만들었어요', `
      <ul>
        <li>혼자 살아서 재료가 조금씩 남고, 남은 재료를 버리기 아까운 분</li>
        <li>계량컵이나 저울 없이 종이컵과 밥숟가락으로 요리하는 분</li>
        <li>프라이팬 하나, 전자레인지 하나로 끝나는 간단한 요리를 찾는 분</li>
        <li>배달 대신 집밥을 해 먹고 싶지만 무엇부터 해야 할지 모르는 분</li>
      </ul>`],
      ['3. 무엇을 할 수 있나요', `
      <ul>
        <li><b>재료로 요리 찾기</b>: 재료 ${D.INGREDIENTS.length}가지 중 냉장고에 있는 것을 고르면, 지금 만들 수 있는 요리와 1~2가지만 더 사면 되는 요리를 나눠 보여 줘요. 소금, 설탕, 간장, 식용유, 후추는 집에 늘 있다고 보고 따로 고르지 않아도 돼요.</li>
        <li><b>직접 정리한 레시피 ${D.RECIPES.length}가지</b>: ${byCuisine}. 모든 레시피에 재료 양, 조리 순서, 도구, 걸리는 시간, 1인분 칼로리, 셰프의 팁을 담았어요. <a href="/recipes">전체 레시피</a>에서 한눈에 볼 수 있어요.</li>
        <li><b>자취방 맞춤 필터</b>: 10분 안에 끝나는 요리, 쉬운 요리, 도구 하나로 끝나 설거지가 적은 요리, 불 없이 전자레인지로만 만드는 요리, 500kcal 이하 요리만 골라 볼 수 있어요.</li>
        <li><b>요리 모드</b>: 조리 순서를 한 단계씩 큰 글씨로 보여 주고, "3분 볶는다" 같은 시간은 누르면 바로 타이머가 돼요.</li>
        <li><b>AI 셰프</b>: 목록에 없는 재료 조합은 AI가 새 레시피를 써 드려요.</li>
        <li><b>모두의 레시피</b>: 이용자가 직접 만든 레시피와 따라 만든 후기를 나누는 공간이에요.</li>
      </ul>`],
      ['4. 계량은 이렇게 해요', `
      <p>모든 재료는 g, ml을 먼저 적고, 그 아래에 집에 있는 도구로 재는 방법을 함께 적어요. 인분을 바꾸면 재료 양과 조리 순서 속 계량이 같이 바뀌어요.</p>
      <ul>
        <li><b>밥숟가락 1</b> = 약 15ml</li>
        <li><b>티스푼 1</b> = 약 5ml</li>
        <li><b>종이컵 1컵</b> = 약 180ml</li>
        <li><b>한 꼬집</b> = 약 0.5g</li>
      </ul>
      <p>개, 줌, 장처럼 세는 재료는 재료마다 평균 무게로 바꿔 계산해요.</p>`],
      ['5. 레시피 정보를 볼 때 알아 두세요', `
      <ul>
        <li>칼로리와 g, ml은 재료의 평균 열량과 무게로 계산한 대략적인 값이에요. 건강 관리나 의료 판단의 근거로 쓰지 마세요.</li>
        <li>AI 셰프의 레시피는 AI가 만든 것이라 틀린 내용이 있을 수 있어요. 알레르기 재료와 익힘 정도는 꼭 직접 확인해 주세요.</li>
        <li>모두의 레시피와 후기는 이용자가 올린 글이에요. 운영 원칙은 <a href="/terms">이용약관</a>에 있어요.</li>
      </ul>`],
      ['6. 운영자', `
      <p>${SITE_NAME}는 개인이 운영하는 무료 서비스예요. 레시피가 틀렸거나, 있었으면 하는 요리나 기능이 있다면 편하게 알려 주세요.</p>
      <p>황제호, <a href="mailto:jeho0809@naver.com">jeho0809@naver.com</a></p>`],
    ],
  });
}

/* ---------- 자주 하는 질문 ----------
   답은 실제 동작과 맞춰 둘 것 (AI 횟수: api/chef.js LIMITS, 계정 저장: js/main.js syncFridge) */
const FAQ = [
  ['pick', '재료 고르기', [
    ['pantry', '냉장고에 있는 재료를 전부 골라야 하나요?',
      `<p>있는 것만 고르면 돼요. 소금, 설탕, 간장, 식용유, 후추는 집에 늘 있다고 보고 추천하니 따로 고르지 않아도 돼요. 많이 고를수록 만들 수 있는 요리가 늘어나요.</p>`],
    ['almost', '"재료 1~2개만 더 있으면"은 무슨 뜻인가요?',
      `<p>지금 고른 재료에 한두 가지만 더하면 만들 수 있는 요리예요. 레시피를 열어 <b>부족한 재료 담기</b>를 누르면 그 재료가 <b>내 부엌</b>의 장보기 목록에 모여요.</p>`],
    ['missing-ing', '찾는 재료가 목록에 없어요.',
      `<p>목록에는 자취방에서 자주 쓰는 재료 ${D.INGREDIENTS.length}가지가 있어요. 없는 재료는 <a href="/#ai-chef">AI 셰프</a> 검색창에 이름을 적고 Enter를 누르면 담기고, 그 재료로 AI가 새 레시피를 써 드려요.</p>`],
    ['filters', '시간이 없거나 설거지가 귀찮을 때 고를 수 있나요?',
      `<p>추천 결과 위의 필터를 눌러 보세요. <b>10분 컷</b>, <b>쉬움</b>, <b>설거지 적게</b>(도구 하나로 끝나는 요리), <b>불 없이</b>(전자레인지만 쓰는 요리), <b>500kcal 이하</b>를 골라 볼 수 있어요.</p>`],
    ['random', '뭘 먹을지 도저히 못 고르겠어요.',
      `<p>추천 결과 오른쪽 위의 <b>오늘 뭐 먹지?</b>를 누르면 지금 만들 수 있는 요리 중 하나를 골라 드려요.</p>`],
  ]],
  ['ai', 'AI 셰프', [
    ['ai-limit', 'AI 셰프는 하루에 몇 번 쓸 수 있나요?',
      `<p>로그인하지 않으면 하루 5번, 로그인하면 하루 100번까지 쓸 수 있어요. 오늘 남은 횟수는 <b>레시피 받기</b> 버튼 아래에 나와요.</p>`],
    ['ai-trust', 'AI가 쓴 레시피를 그대로 따라 해도 되나요?',
      `<p>AI가 만든 레시피라 틀린 내용이 있을 수 있어요. 특히 알레르기 재료와 고기, 해산물의 익힘 정도는 꼭 직접 확인해 주세요.</p>`],
    ['ai-data', 'AI 셰프를 쓰면 제 정보도 함께 보내지나요?',
      `<p>고른 재료 이름만 보내요. 이름, 이메일 같은 계정 정보는 보내지 않아요. 자세한 내용은 <a href="/privacy">개인정보처리방침</a>에 있어요.</p>`],
  ]],
  ['recipe', '레시피와 계량', [
    ['measure', '계량컵이나 저울이 없어요.',
      `<p>모든 재료를 집에 있는 도구로 잴 수 있게 함께 적어 두었어요.</p>
      <ul>
        <li><b>밥숟가락 1</b>: 약 15ml</li>
        <li><b>티스푼 1</b>: 약 5ml</li>
        <li><b>종이컵 1컵</b>: 약 180ml</li>
        <li><b>한 꼬집</b>: 약 0.5g</li>
      </ul>`],
    ['servings', '2인분으로 만들고 싶어요.',
      `<p>레시피에서 인분을 바꾸면 재료 양과 조리 순서 속 계량이 함께 바뀌어요.</p>`],
    ['cook-mode', '요리하면서 화면 보기가 불편해요.',
      `<p>레시피의 <b>요리 모드</b>를 켜면 조리 순서를 한 단계씩 큰 글씨로 보여 줘요. "3분 볶는다" 같은 시간은 누르면 바로 타이머가 돼요.</p>`],
    ['kcal', '칼로리는 정확한가요?',
      `<p>재료의 평균 열량과 무게로 계산한 대략적인 값이에요. 식단 관리의 참고로만 써 주세요.</p>`],
  ]],
  ['account', '계정과 저장', [
    ['login-needed', '로그인하지 않아도 쓸 수 있나요?',
      `<p>재료 고르기, 레시피 보기, AI 셰프는 로그인 없이 쓸 수 있어요. 아래 기능은 로그인한 뒤에 쓸 수 있어요.</p>
      <ul>
        <li>즐겨찾기</li>
        <li>레시피 올리기, 추천, 후기, 신고</li>
        <li>AI가 짜 주는 <b>오늘의 세 끼</b> 식단</li>
        <li>AI 셰프를 하루 100번까지 쓰기</li>
      </ul>`],
    ['sync', '휴대폰과 컴퓨터에서 같은 냉장고를 볼 수 있나요?',
      `<p>로그인하면 고른 재료, 즐겨찾기, 요리 기록이 계정에 저장돼서 어느 기기에서든 같은 냉장고가 보여요. 테마와 장보기 목록은 그 기기에만 남아요.</p>`],
    ['logout-empty', '로그아웃했더니 냉장고가 비었어요.',
      `<p>다른 사람이 같은 기기를 쓸 때 내 재료가 보이지 않도록 로그아웃하면 화면에서 비워요. 재료는 계정에 그대로 있으니 다시 로그인하면 돌아와요.</p>`],
    ['password', '비밀번호를 잊어버렸어요.',
      `<p>로그인 창 아래의 <b>비밀번호 찾기</b>를 누르고 가입한 이메일을 적으면 재설정 메일이 가요. 메일의 링크를 눌러 새 비밀번호를 정해 주세요.</p>`],
    ['leave', '탈퇴하면 제 기록은 어떻게 되나요?',
      `<p>상단의 내 닉네임을 누르고 <b>회원 탈퇴</b>를 고르면 바로 탈퇴돼요. 회원 정보와 즐겨찾기, 요리 기록, 올린 레시피와 레시피 사진, 후기와 후기 사진이 함께 지워지고 되돌릴 수 없어요.</p>`],
  ]],
  ['community', '모두의 레시피', [
    ['post-recipe', '제 레시피를 올리고 싶어요.',
      `<p>로그인한 뒤 <a href="/?view=community">모두의 레시피</a>에서 <b>레시피 만들기</b>를 눌러 주세요. 직접 만든 요리의 완성 사진도 한 장 올릴 수 있어요. 올린 레시피는 로그인하지 않은 사람도 볼 수 있어요.</p>`],
    ['review', '따라 만든 요리에 후기를 남길 수 있나요?',
      `<p>레시피 아래 <b>따라 만들어 봤어요</b>에서 별점과 사진을 함께 남길 수 있어요. 다른 사람이 남긴 별점의 평균도 거기서 볼 수 있어요.</p>`],
    ['report', '불쾌한 글이나 사진을 봤어요.',
      `<p>글이나 후기 옆의 <b>신고</b>를 눌러 주세요. 확인한 뒤 숨기거나 지워요. 어떤 글을 올리면 안 되는지는 <a href="/terms">이용약관</a>에 있어요.</p>`],
  ]],
  ['app', '앱처럼 쓰기', [
    ['home-screen', '휴대폰 홈 화면에 앱처럼 둘 수 있나요?',
      `<p>네, 설치 없이 홈 화면에 추가할 수 있어요.</p>
      <ul>
        <li><b>안드로이드 크롬</b>: 오른쪽 위 메뉴에서 <b>홈 화면에 추가</b> 또는 <b>앱 설치</b></li>
        <li><b>아이폰 사파리</b>: 아래 공유 버튼에서 <b>홈 화면에 추가</b></li>
      </ul>
      <p>홈 화면 아이콘을 길게 누르면 <b>내 부엌</b>과 <b>전체 레시피</b>로 바로 갈 수 있어요.</p>`],
    ['offline', '인터넷이 끊겨도 볼 수 있나요?',
      `<p>한 번 열어 본 페이지는 인터넷이 끊겨도 다시 열려요. AI 셰프, 로그인, 모두의 레시피는 인터넷이 있어야 해요.</p>`],
    ['theme', '화면 색을 바꿀 수 있나요?',
      `<p>상단 오른쪽 팔레트 버튼을 누르면 기본, 토마토, 블루베리, 흑임자 테마를 라이트와 다크로 골라 쓸 수 있어요. <b>시스템 설정</b>을 고르면 기기의 다크 모드를 따라가요.</p>`],
    ['free', '정말 무료인가요?',
      `<p>네, 모든 기능이 무료예요. 운영비는 사이트에 보이는 광고로 마련해요.</p>`],
  ]],
];

function faqPage() {
  const title = `자주 하는 질문 | ${SITE_NAME}`;
  const description = `${SITE_NAME}를 쓰다가 궁금한 재료 고르기, AI 셰프, 계량, 계정 저장에 대한 답을 모았어요.`;
  const all = FAQ.flatMap(([, , qs]) => qs);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: all.map(([, q, a]) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: stripTags(a).replace(/\s+/g, ' ').trim() },
    })),
  };
  return `${head({ title, description, url: `${SITE}/faq`, ld })}
<body>
  ${topbar('')}
  ${breadcrumb([['홈', '/'], ['자주 하는 질문']])}

  <main class="wrap faq-page">
    <div class="faq-side">
      <h1 class="page-title">자주 하는 질문</h1>
      <p class="faq-lead">써 보다가 막히는 부분을 모았어요. 찾는 답이 없으면 메일로 물어봐 주세요.</p>
      <nav class="faq-toc" aria-label="질문 주제">
        ${FAQ.map(([id, name, qs]) => `<a href="#${id}" data-topic="${id}">${name}<span class="faq-toc-n">${qs.length}</span></a>`).join('')}
      </nav>
      <a class="btn btn-ghost faq-ask" href="mailto:jeho0809@naver.com?subject=${encodeURIComponent('[냉장고 퍼먹기] 질문')}">${icon('envelope-simple')}메일로 물어보기</a>
    </div>

    <div class="faq-main">
      <div class="search-wrap faq-search">
        ${icon('magnifying-glass')}
        <input id="faq-search" class="search" type="search" placeholder="궁금한 것을 적어 보세요 (예: 비밀번호)" autocomplete="off" aria-label="질문 찾기" aria-controls="faq-list" />
      </div>
      <p id="faq-status" class="visually-hidden" role="status"></p>

      <div id="faq-list">
        ${FAQ.map(([id, name, qs]) => `
        <section class="faq-topic" id="${id}" aria-labelledby="${id}-title">
          <h2 id="${id}-title">${name}</h2>
          ${qs.map(([qid, q, a]) => `
          <details class="faq-item" id="q-${qid}">
            <summary><span class="faq-q"><span class="faq-q-text">${esc(q)}</span></span><span class="faq-toggle" aria-hidden="true"></span></summary>
            <div class="faq-a">${a}</div>
          </details>`).join('')}
        </section>`).join('')}
      </div>

      <div id="faq-empty" class="faq-empty" hidden>
        <p><b id="faq-empty-word"></b>에 맞는 질문이 없어요.</p>
        <p>다른 낱말로 찾아보거나, <a href="mailto:jeho0809@naver.com?subject=${encodeURIComponent('[냉장고 퍼먹기] 질문')}">메일로 물어봐 주세요</a>.</p>
      </div>
    </div>
  </main>
  ${footer}
  <script defer src="/js/faq.js"></script>
</body>
</html>
`;
}

/* ---------- 자취 요리 가이드 (scripts/content/guides.mjs) ---------- */
const guideUrl = (g) => `${SITE}/guide/${g.slug}`;
const GUIDE = Object.fromEntries(GUIDES.map((g) => [g.slug, g]));
const RAW_MEAT = new Set(['pork', 'beef', 'chicken', 'chickenbreast', 'samgyeop', 'daepae', 'mackerel', 'salmon', 'shrimp', 'squid']);

// 레시피 아래 "함께 읽으면 좋은 글": 계량법은 늘, 그다음은 도구나 재료에 맞춰 하나
function guidesForRecipe(r) {
  const second = r.tools.includes('micro') ? 'one-room-kitchen-tools'
    : r.lines.some((l) => !l.opt && RAW_MEAT.has(l.id)) ? 'kitchen-hygiene'
      : 'basic-seasoning';
  return ['measure-without-tools', second];
}

function guideLinksHTML(slugs) {
  const list = slugs.map((s) => {
    if (!GUIDE[s]) throw new Error(`없는 가이드 ${s}`);
    return GUIDE[s];
  });
  return `<section class="guide-more" aria-labelledby="guide-more-title">
        <h2 id="guide-more-title" class="r-section-title">함께 읽으면 좋은 가이드</h2>
        <ul class="guide-list">
          ${list.map(guideCard).join('\n          ')}
        </ul>
      </section>`;
}

// {r:id} → 레시피 링크, {i:id} → 재료별 페이지 링크. 없는 id면 빌드를 멈춰 깨진 링크가 나가지 않게
function guideLinks(html, g, used) {
  return html.replace(/\{([ri]):([\w-]+)\}/g, (_, kind, id) => {
    if (kind === 'r') {
      const r = D.RECIPE[id];
      if (!r) throw new Error(`가이드 ${g.slug}: 없는 레시피 ${id}`);
      used.add(r);
      return `<a href="/recipe/${r.id}">${esc(r.name)}</a>`;
    }
    const ing = D.ING[id];
    if (!ing || !HAS_PAGE.has(id)) throw new Error(`가이드 ${g.slug}: 재료 페이지가 없는 재료 ${id}`);
    return `<a href="/ingredient/${id}">${esc(shortName(ing))}</a>`;
  });
}

function guideCard(g) {
  return `<li><a class="guide-card" href="/guide/${g.slug}">
          <span class="guide-card-icon">${icon(g.icon)}</span>
          <span class="guide-card-body"><b>${esc(g.title)}</b><span>${esc(g.desc)}</span></span>
        </a></li>`;
}

function guidePage(g) {
  const used = new Set();
  const sections = g.sections.map(([h, body]) => [h, guideLinks(body, g, used)]);
  const title = `${g.title} | ${SITE_NAME}`;
  const text = stripTags(sections.map(([, b]) => b).join(' ')).replace(/\s+/g, ' ');
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: g.title,
      description: g.desc,
      inLanguage: 'ko-KR',
      mainEntityOfPage: guideUrl(g),
      image: OG_IMAGE,
      author: { '@type': 'Person', name: '황제호', url: `${SITE}/about` },
      publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE },
      datePublished: PUBLISHED,
      dateModified: MODIFIED,
      wordCount: text.split(' ').length,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [['홈', `${SITE}/`], ['자취 요리 가이드', `${SITE}/guide`], [g.short, guideUrl(g)]]
        .map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: u })),
    },
  ];
  const others = GUIDES.filter((o) => o !== g);
  const recipes = [...used].slice(0, 6);
  return `${head({ title, description: g.desc, url: guideUrl(g), type: 'article', ld })}
<body>
  ${topbar('')}
  ${breadcrumb([['홈', '/'], ['자취 요리 가이드', '/guide'], [g.short]])}

  <main class="wrap policy-page guide-page">
    <article>
      <p class="guide-kicker">${icon(g.icon)}자취 요리 가이드</p>
      <h1 class="page-title">${esc(g.title)}</h1>
      <p class="guide-meta">글 황제호, <time datetime="${MODIFIED}">${MODIFIED}</time> 고침</p>
      <p class="policy-lead">${esc(g.lead)}</p>
      <nav class="guide-toc" aria-label="이 글의 차례">
        <ol>${sections.map(([h], i) => `<li><a href="#s${i + 1}">${esc(h)}</a></li>`).join('')}</ol>
      </nav>
      ${sections.map(([h, body], i) => `
      <section class="policy-section" id="s${i + 1}">
        <h2>${esc(h)}</h2>
        ${body}
      </section>`).join('')}
    </article>
    ${recipes.length ? `
    <section class="index-group" aria-labelledby="g-used">
      <h2 id="g-used">이 글에 나온 레시피</h2>
      <ul class="cards">${recipes.map(cardHTML).join('')}
      </ul>
    </section>` : ''}
    <section class="index-group" aria-labelledby="g-more">
      <h2 id="g-more">다른 가이드</h2>
      <ul class="guide-list">
        ${others.map(guideCard).join('\n        ')}
      </ul>
    </section>
  </main>
  ${footer}
</body>
</html>
`;
}

function guideIndexPage() {
  const title = `자취 요리 가이드 | ${SITE_NAME}`;
  const description = '계량법, 냉장고 정리, 1인분 장보기, 남은 재료 활용, 기본 양념, 원룸 부엌 도구, 위생까지 혼자 요리할 때 알아 두면 좋은 기본기를 정리했어요.';
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: '자취 요리 가이드',
    itemListElement: GUIDES.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: guideUrl(g), name: g.title })),
  };
  return `${head({ title, description, url: `${SITE}/guide`, ld })}
<body>
  ${topbar('')}
  ${breadcrumb([['홈', '/'], ['자취 요리 가이드']])}

  <main class="wrap policy-page guide-page">
    <h1 class="page-title">자취 요리 가이드</h1>
    <p class="policy-lead">레시피를 따라 하다 보면 "밥숟가락 하나가 얼마지?", "남은 두부는 어떻게 두지?" 같은 질문이 생겨요. 혼자 요리할 때 알아 두면 좋은 기본기를 긴 글로 정리했어요. 필요한 주제부터 골라 읽어 보세요.</p>
    <ul class="guide-list">
      ${GUIDES.map(guideCard).join('\n      ')}
    </ul>
    <p class="note">재료가 정해져 있다면 <a href="/">요리 찾기</a>에서 냉장고 재료를 고르고, 요리 이름이 궁금하다면 <a href="/recipes">전체 레시피</a>를 둘러보세요.</p>
  </main>
  ${footer}
</body>
</html>
`;
}

// 첫 화면(index.html)은 손으로 쓴 앱 화면이라, 검색 로봇과 처음 온 사람이 읽을 글을 빌드 때 표시 사이에 채워 넣음
function homeGuideHTML() {
  const picks = ['egg-rice', 'kimchi-fried-rice', 'dubu-jorim', 'gyeran-jjim', 'jeyuk', 'tomato-egg'].map((id) => D.RECIPE[id]).filter(Boolean);
  return `
      <section class="wrap home-guide" aria-labelledby="home-guide-title">
        <div class="section-head">
          <h2 id="home-guide-title">자취 요리 가이드</h2>
          <a class="btn btn-ghost btn-sm" href="/guide">${icon('book-open-text')}전체 보기</a>
        </div>
        <p class="home-guide-lead">냉장고 퍼먹기는 냉장고에 남은 재료를 고르면 지금 만들 수 있는 요리를 찾아 주는 자취 요리 사이트예요. 직접 정리한 레시피 ${D.RECIPES.length}가지는 모두 1인분 기준이고, 계량은 종이컵과 밥숟가락으로 적었어요. 처음 요리를 시작한다면 아래 가이드부터 읽어 보세요.</p>
        <ul class="guide-list">
          ${GUIDES.map(guideCard).join('\n          ')}
        </ul>
        <h3 class="home-guide-sub">처음이라면 이 요리부터</h3>
        <ul class="cards">${picks.map(cardHTML).join('')}
        </ul>
      </section>`;
}

/* ---------- 404 (없는 주소) ----------
 * Vercel은 없는 주소에 web/404.html을 보여 줘요. 검색에 잡히지 않도록 noindex, 사이트맵에도 넣지 않아요. */
function notFoundPage() {
  const picks = ['egg-rice', 'kimchi-fried-rice', 'gyeran-jjim'].map((id) => D.RECIPE[id]).filter(Boolean);
  const html = head({
    title: `페이지를 찾을 수 없어요 | ${SITE_NAME}`,
    description: '주소가 바뀌었거나 없어진 페이지예요. 홈에서 냉장고 재료로 다시 찾아보세요.',
    url: `${SITE}/`,
    ads: false,
  }).replace(/\s*<link rel="canonical"[^>]*>/, '\n  <meta name="robots" content="noindex" />');
  return `${html}
<body>
  ${topbar('')}

  <main class="wrap not-found">
    <p class="not-found-code" aria-hidden="true">404</p>
    <h1 class="page-title">찾으시는 페이지가 없어요</h1>
    <p class="not-found-lead">주소가 바뀌었거나 없어진 페이지예요. 냉장고 문을 다시 열어 볼까요?</p>
    <div class="not-found-actions">
      <a class="btn btn-primary btn-lg" href="/">${icon('house')}홈으로 가기</a>
      <a class="btn btn-ghost btn-lg" href="/recipes">${icon('book-open-text')}전체 레시피 보기</a>
    </div>
    ${picks.length ? `
    <section class="not-found-picks" aria-labelledby="nf-picks">
      <h2 id="nf-picks" class="home-guide-sub">이런 요리는 어때요?</h2>
      <ul class="cards">${picks.map((r, i) => cardHTML(r, i)).join('')}
      </ul>
    </section>` : ''}
  </main>
  ${footer}
</body>
</html>
`;
}

/* ---------- 파일 쓰기 ---------- */
function write(rel, content) {
  const file = path.join(WEB, rel);
  if (rel.endsWith('.html')) {
    const d = pageDates(`/${rel.replace(/\.html$/, '')}`, content);
    content = content.split(PUBLISHED).join(d.published).split(MODIFIED).join(d.modified);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

const recipeDir = path.join(WEB, 'recipe');
fs.mkdirSync(recipeDir, { recursive: true });
const wanted = new Set(D.RECIPES.map((r) => `${r.id}.html`));

D.RECIPES.forEach((r) => write(`recipe/${r.id}.html`, recipePage(r)));
write('recipes.html', indexPage());
write('privacy.html', privacyPage());
write('terms.html', termsPage());
write('cookies.html', cookiesPage());
write('about.html', aboutPage());
write('faq.html', faqPage());
write('family.html', familyPage());
fs.writeFileSync(path.join(WEB, '404.html'), notFoundPage());
const ingDir = path.join(WEB, 'ingredient');
fs.mkdirSync(ingDir, { recursive: true });
ING_PAGES.forEach((ing) => write(`ingredient/${ing.id}.html`, ingredientPage(ing)));
const guideDir = path.join(WEB, 'guide');
fs.mkdirSync(guideDir, { recursive: true });
write('guide.html', guideIndexPage());
GUIDES.forEach((g) => write(`guide/${g.slug}.html`, guidePage(g)));

const HOME_START = '<!-- home-guide:start (npm run build가 채움) -->';
const HOME_END = '<!-- home-guide:end -->';
const homeSrc = read('index.html');
const hs = homeSrc.indexOf(HOME_START);
const he = homeSrc.indexOf(HOME_END);
if (hs < 0 || he < hs) throw new Error('index.html에 home-guide 표시가 없어요');
const homeOut = `${homeSrc.slice(0, hs + HOME_START.length)}${homeGuideHTML()}\n      ${homeSrc.slice(he)}`;
if (homeOut !== homeSrc) fs.writeFileSync(path.join(WEB, 'index.html'), homeOut);

const urls = [`${SITE}/`, `${SITE}/recipes`, `${SITE}/guide`, ...GUIDES.map(guideUrl), `${SITE}/about`, `${SITE}/faq`, `${SITE}/privacy`, `${SITE}/terms`, `${SITE}/cookies`, `${SITE}/family`, ...D.RECIPES.map(recipeUrl), ...ING_PAGES.map((i) => ingUrl(i.id))];
pageDates('/', homeOut);
for (const k of Object.keys(PAGE_DATES)) if (!seenPages.has(k)) delete PAGE_DATES[k];
const datesJson = `${JSON.stringify(Object.fromEntries(Object.keys(PAGE_DATES).sort().map((k) => [k, PAGE_DATES[k]])), null, 2)}\n`;
if (!fs.existsSync(DATES_FILE) || fs.readFileSync(DATES_FILE, 'utf8') !== datesJson) fs.writeFileSync(DATES_FILE, datesJson);
const lastmodOf = (u) => PAGE_DATES[u.slice(SITE.length) || '/']?.modified || TODAY;
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${lastmodOf(u)}</lastmod></url>`).join('\n')}
</urlset>
`);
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
    <description>냉장고에 있는 재료로 만드는 자취생 레시피. 종이컵, 밥숟가락 계량과 1인분 칼로리까지.</description>
    <language>ko</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml" />
${D.RECIPES.map(rssItem).join('\n')}
  </channel>
</rss>
`);
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${SITE}/sitemap.xml\n`);

const wantedIng = new Set(ING_PAGES.map((i) => `${i.id}.html`));
const wantedGuide = new Set(GUIDES.map((g) => `${g.slug}.html`));
for (const [dir, keep] of [[recipeDir, wanted], [ingDir, wantedIng], [guideDir, wantedGuide]]) {
  for (const f of fs.readdirSync(dir)) {
    if (keep.has(f)) continue;
    try {
      fs.unlinkSync(path.join(dir, f));
    } catch {
      console.warn(`옛 페이지를 지우지 못했어요: ${path.relative(ROOT, path.join(dir, f))}`);
    }
  }
}

console.log(`레시피 페이지 ${D.RECIPES.length}개, 재료별 페이지 ${ING_PAGES.length}개, 가이드 ${GUIDES.length}편, 전체 목록, sitemap.xml, rss.xml, robots.txt 생성 완료 (사이트 주소: ${SITE})`);
