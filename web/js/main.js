const ALMOST_LIMIT = 2;
const MAX_SERVINGS = 10;
const LS = { selected: 'fridge:selected', servings: 'fridge:servings' };
const QUICK_START = ['egg', 'rice', 'kimchi', 'ramen', 'tofu', 'onion'];

const FILTERS = [
  { id: 'quick', label: '10분 컷', icon: 'timer', test: (r) => r.time <= 10 },
  { id: 'easy', label: '쉬움', icon: 'thumbs-up', test: (r) => r.level === 1 },
  { id: 'onepan', label: '설거지 적게', icon: 'drop', title: '조리도구 하나로 끝나는 요리', test: (r) => r.tools.length === 1 },
  { id: 'nofire', label: '불 없이', icon: 'lightning', title: '전자레인지만 쓰거나 불이 필요 없는 요리', test: (r) => r.tools.every((t) => t === 'micro' || t === 'none') },
  { id: 'diet', label: '500kcal 이하', icon: 'leaf', title: '1인분 칼로리 기준', test: (r) => kcalPerServing(r, has) <= 500 },
];

const state = {
  selected: new Set(load(LS.selected, []).filter((id) => ING[id])),
  servings: clampServings(load(LS.servings, 1)),
  cuisine: 'all',
  filters: new Set(),
  activeCat: CATEGORIES[0].id,
  view: 'search',
  favorites: new Map(),
  favStatus: 'idle',
  dialog: null,
  userRecipes: new Map(),
};

const $ = (sel) => document.querySelector(sel);

/* ================= 공통 도구 ================= */
function load(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function clampServings(n) {
  return Math.min(MAX_SERVINGS, Math.max(1, Math.round(Number(n)) || 1));
}

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2600);
}

function getRecipe(id) {
  return RECIPE[id] || state.userRecipes.get(id);
}

function rememberUserRecipes(rows) {
  return rows.map((row) => {
    const r = userRecipeFromRow(row);
    state.userRecipes.set(r.id, r);
    return r;
  });
}

function isMine(r) {
  return Boolean(r?.user && Store.user && r.ownerId === Store.user.id);
}

function recipeKcal(r) {
  return r.user ? r.kcal : kcalPerServing(r, has);
}

function adapted(r) {
  return adaptRecipe(r, has);
}

function owns(r, l) {
  return has(l.id) || Boolean(r?.given && (r.given.has(l.id) || r.given.has(lineName(l))));
}

function has(id) {
  return Boolean(ALWAYS[id]) || state.selected.has(id);
}

/* ================= 추천 로직 ================= */
function matchRecipes() {
  const ready = [];
  const almost = [];

  for (const recipe of RECIPES) {
    const required = recipe.lines.filter((l) => !l.opt && !ALWAYS[l.id]);
    const missing = required.filter((l) => !has(l.id)).map((l) => l.id);
    const used = required.filter((l) => state.selected.has(l.id)).length;
    const extra = recipe.lines.filter((l) => l.opt && state.selected.has(l.id)).length;
    if (!used) continue;

    const result = { recipe, missing, used, extra };
    if (missing.length === 0) ready.push(result);
    else if (missing.length <= ALMOST_LIMIT) almost.push(result);
  }

  ready.sort((a, b) => b.extra - a.extra || a.recipe.time - b.recipe.time);
  almost.sort((a, b) => a.missing.length - b.missing.length || b.used - a.used);
  return { ready, almost };
}

function passFilters(recipe) {
  return FILTERS.every((f) => !state.filters.has(f.id) || f.test(recipe));
}

/* ================= 재료 드롭다운 ================= */
const dd = {
  trigger: $('#dd-trigger'),
  panel: $('#dd-panel'),
  search: $('#dd-search'),
  cats: $('#dd-cats'),
  items: $('#dd-items'),
  list: [],
};

function openDropdown(open) {
  dd.panel.hidden = !open;
  dd.trigger.setAttribute('aria-expanded', String(open));
  if (open) renderDropdown();
}

function renderDropdown() {
  const q = dd.search.value.trim();

  dd.cats.innerHTML = CATEGORIES.map((c) => {
    const count = INGREDIENTS.filter((i) => i.cat === c.id && state.selected.has(i.id)).length;
    const active = !q && c.id === state.activeCat;
    return `
      <button type="button" class="dd-cat ${active ? 'active' : ''}" data-cat="${c.id}" aria-pressed="${active}">
        <span class="dd-cat-name">${c.name}</span>
        ${count ? `<span class="dd-cat-count">${count}</span>` : ''}
      </button>`;
  }).join('');

  const list = q
    ? INGREDIENTS.filter((i) => nameMatches(i.name, q))
    : INGREDIENTS.filter((i) => i.cat === state.activeCat);
  const cat = CATEGORIES.find((c) => c.id === state.activeCat);
  const allOn = list.length > 0 && list.every((i) => state.selected.has(i.id));

  dd.items.innerHTML = `
    <div class="dd-items-head">
      <strong>${q ? `"${esc(q)}" 검색 결과` : cat.name}</strong>
      ${list.length ? `<button type="button" class="btn-link" data-action="toggle-all">${allOn ? '전체 해제' : '전체 선택'}</button>` : ''}
    </div>
    ${list.length ? `
      <ul class="ing-grid">
        ${list.map((i) => `
          <li>
            <label class="ing-tile" data-id="${i.id}">
              <input type="checkbox" value="${i.id}" ${state.selected.has(i.id) ? 'checked' : ''} />
              <span class="ing-tile-face">
                <span class="ing-tile-emoji" aria-hidden="true">${i.emoji}</span>
                <span class="ing-tile-name">${i.name}</span>
                <span class="ing-tile-check" aria-hidden="true">${icon('check')}</span>
              </span>
            </label>
          </li>`).join('')}
      </ul>` : '<p class="none">찾는 재료가 없어요. 다른 이름으로 검색해 보세요.</p>'}`;
  dd.list = list;
  updateDropdownMore();
}

// 재료 목록 아래에 더 있는지 표시 (끝을 흐리게 하고 안내 문구를 보여 줌)
function updateDropdownMore() {
  const el = dd.items;
  const more = el.scrollHeight - el.scrollTop - el.clientHeight > 8;
  el.classList.toggle('has-more', more);
  $('#dd-more').hidden = !more;
}
dd.items.addEventListener('scroll', updateDropdownMore, { passive: true });
addEventListener('resize', () => { if (!dd.panel.hidden) updateDropdownMore(); });

dd.trigger.addEventListener('click', () => openDropdown(dd.panel.hidden));

dd.cats.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-cat]');
  if (!btn) return;
  state.activeCat = btn.dataset.cat;
  dd.search.value = '';
  dd.items.scrollTop = 0;
  renderDropdown();
});

dd.items.addEventListener('change', (e) => {
  if (e.target.type !== 'checkbox') return;
  if (e.target.checked) {
    state.selected.add(e.target.value);
    noteSource(e.target.value, e.target.closest('.ing-tile'));
  } else state.selected.delete(e.target.value);
  onSelectionChange();
  const tile = dd.items.querySelector(`.ing-tile[data-id="${e.target.value}"]`);
  if (tile) {
    tile.classList.add(e.target.checked ? 'pop-in' : 'pop-out');
    tile.querySelector('input').focus({ preventScroll: true });
  }
});

dd.items.addEventListener('click', (e) => {
  if (!e.target.closest('[data-action="toggle-all"]')) return;
  const ids = dd.list.map((i) => i.id);
  const allOn = ids.every((id) => state.selected.has(id));
  ids.forEach((id) => (allOn ? state.selected.delete(id) : state.selected.add(id)));
  onSelectionChange();
});

dd.search.addEventListener('input', () => {
  dd.items.scrollTop = 0;
  renderDropdown();
});
$('#dd-done').addEventListener('click', () => {
  openDropdown(false);
  dd.trigger.focus();
});

document.addEventListener('click', (e) => {
  if (!dd.panel.hidden && !e.composedPath().includes($('#dropdown'))) openDropdown(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dd.panel.hidden) {
    openDropdown(false);
    dd.trigger.focus();
  }
});

/* ================= 선택한 재료, 결과 ================= */
// 로그인하면 냉장고 재료를 계정에 저장해 다른 기기에서도 같은 냉장고를 봄
// fridge:owner = 이 브라우저의 재료가 누구 것인지 (비회원일 때 고른 재료는 비어 있음)
const LS_OWNER = 'fridge:owner';
let fridgeTimer;

function scheduleFridgeSave() {
  if (Store.isDemo || !Store.user) return;
  clearTimeout(fridgeTimer);
  fridgeTimer = setTimeout(() => Store.saveFridge([...state.selected]).catch(() => {}), 800);
}

async function syncFridge() {
  if (Store.isDemo) return;
  const me = Store.user?.id || null;
  const owner = load(LS_OWNER, null);
  if (!me) {
    if (owner) {
      state.selected = new Set();
      save(LS_OWNER, null);
      onSelectionChange({ upload: false });
    }
    return;
  }
  let items;
  try {
    items = await Store.getFridge();
  } catch {
    return;
  }
  if (items === null) return;
  const server = items.filter((id) => ING[id]);
  // 비회원일 때 고른 재료는 계정 재료와 합치고, 계정 재료가 이미 있던 기기면 계정 쪽을 그대로 씀
  const next = owner ? new Set(server) : new Set([...server, ...state.selected]);
  save(LS_OWNER, me);
  const changed = next.size !== state.selected.size || [...next].some((id) => !state.selected.has(id));
  state.selected = next;
  if (changed) onSelectionChange({ upload: false });
  if (!owner && next.size !== server.length) Store.saveFridge([...next]).catch(() => {});
}

// 이번 방문에서 처음 재료를 담았을 때 한 번만 (재료 고르기 단계까지 왔는지 보려고)
let trackedFirstPick = false;
function onSelectionChange({ upload = true } = {}) {
  if (!trackedFirstPick && state.selected.size) {
    trackedFirstPick = true;
    track('ingredient_first_pick');
  }
  save(LS.selected, [...state.selected]);
  if (upload) scheduleFridgeSave();
  if (!dd.panel.hidden) renderDropdown();
  renderSelected();
  renderResults();
  if (typeof Kitchen !== 'undefined') Kitchen.onSelection();
  if (typeof AiChef !== 'undefined') AiChef.sync();
}

// 냉장고 그림: 고른 재료가 스티커로 붙음. 누른 곳(재료 칸, 묶음, 빠른 담기)에서 날아 들어감
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const flyFrom = new Map();

function noteSource(ids, el) {
  if (!el || calm()) return;
  const rect = el.getBoundingClientRect();
  [].concat(ids).forEach((id) => flyFrom.set(id, rect));
}

const tilt = (id) => ([...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 11) - 5;

function flyIn(li, from, k) {
  const to = li.getBoundingClientRect();
  if (!to.width || !from.width) return li.classList.add('sticker-drop');
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  li.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(0.5)`, opacity: 0.6 },
    { transform: 'translate(0, 0) scale(1.12)', opacity: 1, offset: 0.75 },
    { transform: 'none', opacity: 1 },
  ], { duration: 560, delay: k * 60, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' });
}

function bumpFridge() {
  const fridge = $('#fridge');
  fridge.classList.remove('bump');
  void fridge.offsetWidth;
  fridge.classList.add('bump');
}

// 아래에 스티커가 더 있으면 냉장고 아래쪽을 흐리게
function updateFridgeFade() {
  const list = $('#selected-tags');
  list.classList.toggle('has-more', list.scrollTop + list.clientHeight < list.scrollHeight - 4);
}
$('#selected-tags').addEventListener('scroll', updateFridgeFade, { passive: true });

function renderFridge(ids, prev) {
  const list = $('#selected-tags');
  $('#fridge-count').textContent = ids.length ? `${ids.length}개` : '';
  list.innerHTML = ids.length
    ? ids.map((i) => `
        <li class="sticker" data-id="${i.id}" style="--tilt:${tilt(i.id)}deg">
          <button type="button" class="sticker-btn" data-action="remove-ing" data-id="${i.id}" aria-label="${i.name} 빼기" title="눌러서 빼기">
            <span class="sticker-emoji" aria-hidden="true">${i.emoji}</span><span class="sticker-name">${i.name.replace(/\s*\(.*\)$/, '')}</span>
          </button>
        </li>`).join('')
    : '<li class="fridge-empty">텅 비었어요. 재료를 골라 채워 보세요.</li>';
  const added = prev ? ids.filter((i) => !prev.has(i.id)) : [];
  // 새로 담은 스티커가 보이도록 냉장고 안을 먼저 스크롤
  const first = added.length && list.querySelector(`[data-id="${added[0].id}"]`);
  if (first && (first.offsetTop < list.scrollTop || first.offsetTop + first.offsetHeight > list.scrollTop + list.clientHeight)) {
    list.scrollTop = first.offsetTop - 12;
  }
  updateFridgeFade();
  if (added.length && !calm()) {
    added.forEach((i, k) => {
      const li = list.querySelector(`[data-id="${i.id}"]`);
      li.classList.add('sticker-new');
      if (flyFrom.has(i.id)) flyIn(li, flyFrom.get(i.id), k);
      else li.classList.add('sticker-drop');
    });
    bumpFridge();
  }
  flyFrom.clear();
}

let shownTags = null;
function renderSelected() {
  const ids = INGREDIENTS.filter((i) => state.selected.has(i.id));
  $('#dd-count').textContent = ids.length;
  $('#dd-count').hidden = ids.length === 0;
  $('#reset-btn').disabled = ids.length === 0;
  const prev = shownTags;
  shownTags = new Set(ids.map((i) => i.id));
  renderFridge(ids, prev);
}

function renderQuickStart() {
  $('#quick-start').innerHTML = QUICK_START.map((id) => `
    <button type="button" class="chip" data-action="quick-add" data-id="${id}">${icon('plus')}${ING[id].name}</button>`).join('');
}

/* 만들 수 있는 요리가 0건인 재료 조합을 기록해서, 어떤 레시피부터 추가할지 정하는 데 씀.
 * 재료를 고르는 도중에는 남기지 않도록 4초 동안 그대로일 때만, 같은 조합은 한 번만, 방문 통계를 허용했을 때만 */
let emptyLogTimer = null;
function scheduleEmptyLog() {
  clearTimeout(emptyLogTimer);
  emptyLogTimer = setTimeout(() => {
    try {
      if (JSON.parse(localStorage.getItem('fridge:consent') || 'null')?.v !== 'all') return;
    } catch {
      return;
    }
    const names = [...state.selected].map((id) => ING[id]?.name).filter(Boolean).sort();
    if (!names.length) return;
    const key = names.join(',');
    let seen = [];
    try {
      seen = JSON.parse(sessionStorage.getItem('fridge:empty-logged') || '[]');
    } catch {}
    if (seen.includes(key)) return;
    try {
      sessionStorage.setItem('fridge:empty-logged', JSON.stringify([...seen, key].slice(-50)));
    } catch {}
    Store.logEmptySearch(names);
    track('no_results', { ingredient_count: names.length });
  }, 4000);
}

function renderResults() {
  const nothing = state.selected.size === 0;
  $('#empty-state').hidden = !nothing;
  $('#results').hidden = nothing;
  const go = $('#to-results');
  if (nothing) {
    go.innerHTML = `${icon('cooking-pot')}만들 수 있는 요리 보기`;
    return;
  }

  const all = matchRecipes();
  if (!all.ready.length && !all.almost.length) scheduleEmptyLog();
  else clearTimeout(emptyLogTimer);
  const ready = all.ready.filter((r) => passFilters(r.recipe));
  const almost = all.almost.filter((r) => passFilters(r.recipe));
  go.innerHTML = `${icon('cooking-pot')}${ready.length ? `바로 만들 수 있는 요리 ${ready.length}개 보기` : '만들 수 있는 요리 보기'}`;

  $('#filter-chips').innerHTML = FILTERS.map((f) => {
    const on = state.filters.has(f.id);
    return `<button type="button" class="chip ${on ? 'on' : ''}" data-filter="${f.id}" aria-pressed="${on}" ${f.title ? `title="${f.title}"` : ''}>${icon(f.icon)}${f.label}</button>`;
  }).join('');

  const counts = { all: ready.length };
  CUISINES.forEach((c) => (counts[c.id] = ready.filter((r) => r.recipe.cuisine === c.id).length));
  $('#cuisine-tabs').innerHTML = [{ id: 'all', name: '전체' }, ...CUISINES].map((c) => `
    <button type="button" class="seg ${state.cuisine === c.id ? 'active' : ''}" data-cuisine="${c.id}" aria-pressed="${state.cuisine === c.id}">
      ${c.name} <span class="seg-count">${counts[c.id]}</span>
    </button>`).join('');

  const pick = (list) => list.filter((r) => state.cuisine === 'all' || r.recipe.cuisine === state.cuisine);
  const readyShown = pick(ready);
  const almostShown = pick(almost);
  const none = state.filters.size
    ? '조건에 맞는 요리가 없어요. 필터를 하나씩 꺼보세요.'
    : '아직 바로 만들 수 있는 요리가 없어요. 재료를 더 골라보세요.';

  $('#ready-count').textContent = readyShown.length;
  $('#almost-count').textContent = almostShown.length;
  $('#ready-list').innerHTML = readyShown.length ? readyShown.map(cardHTML).join('') : `<li class="none">${none}</li>`;
  $('#almost-list').innerHTML = almostShown.length
    ? almostShown.map(cardHTML).join('')
    : '<li class="none">해당하는 요리가 없어요.</li>';
}

function tileHTML(recipe) {
  return dishTile(recipe, photoUrl(recipe));
}

function likeBadge(id) {
  const n = typeof Community !== 'undefined' ? Community.likes(id) : 0;
  return n ? `<span class="card-likes" aria-label="추천 ${n}개">${icon('thumbs-up')}${n}</span>` : '';
}

function cardHTML({ recipe, missing = [] }, i) {
  const fav = state.favorites.has(recipe.id);
  return `
    <li style="--i:${Math.min(i, 12)}">
      <button type="button" class="card" data-action="open-recipe" data-id="${recipe.id}">
        ${tileHTML(recipe)}
        <span class="card-main">
          <span class="card-name">${esc(adapted(recipe).name)}${fav ? `<i class="ph-fill ph-heart" aria-label="즐겨찾기"></i>` : ''}${likeBadge(recipe.id)}</span>
          ${metaHTML(recipe, recipeKcal(recipe))}
          ${recipe.user ? `<span class="card-by">${icon(recipe.ai ? 'sparkle' : 'user-circle')}${esc(recipe.author)}${isMine(recipe) ? '<span class="mine-badge">내 레시피</span>' : ''}</span>` : ''}
          ${missing.length ? `<span class="card-missing">${icon('warning-circle')}부족: ${missing.map((id) => info(id).name).join(', ')}</span>` : ''}
        </span>
      </button>
    </li>`;
}

$('#filter-chips').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-filter]');
  if (!chip) return;
  const id = chip.dataset.filter;
  if (state.filters.has(id)) state.filters.delete(id);
  else state.filters.add(id);
  renderResults();
});

$('#cuisine-tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('[data-cuisine]');
  if (!tab) return;
  state.cuisine = tab.dataset.cuisine;
  renderResults();
});

$('#reset-btn').addEventListener('click', () => {
  state.selected.clear();
  onSelectionChange();
});

/* ================= 레시피 상세 ================= */
const recipeDialog = $('#recipe-dialog');

function openRecipe(id, servings = state.servings, { fromHistory = false } = {}) {
  if (!getRecipe(id)) return;
  if (!getRecipe(id).ai) rememberView(id);
  track('recipe_open', { recipe_id: String(id).slice(0, 60), ai: Boolean(getRecipe(id).ai), has_ingredients: state.selected.size > 0 });
  state.dialog = { id, servings: clampServings(servings) };
  renderRecipe();
  if (!recipeDialog.open) recipeDialog.showModal();
  showRecipeMeta(getRecipe(id));
  if (!fromHistory) pushRecipeUrl(id);
}

// 팝업으로 열어도 주소는 그 레시피의 페이지 주소로. 새로고침, 공유하면 미리 만든 레시피 페이지가 열림
const pageMeta = { title: document.title, desc: document.querySelector('meta[name="description"]')?.content || '' };
let leavingByCode = false;
let closingByHistory = false;

function recipePath(r) {
  if (!r || r.ai) return null;
  return r.user ? `/?u=${r.uuid}` : `/recipe/${r.id}`;
}

function pushRecipeUrl(id) {
  const path = recipePath(getRecipe(id));
  if (!path || location.protocol === 'file:' || `${location.pathname}${location.search}` === path) return;
  try {
    history.pushState({ recipe: id, depth: (history.state?.depth || 0) + 1 }, '', path);
  } catch {}
}

function showRecipeMeta(r) {
  const name = adapted(r).name;
  document.title = `${name} 레시피 | 냉장고 퍼먹기`;
  document.querySelector('meta[name="description"]')?.setAttribute('content',
    `${name}: ${r.lines.filter((l) => !l.opt).map((l) => lineName(l)).join(', ')}로 ${r.time}분이면 만드는 ${CUISINE[r.cuisine]?.name || ''} 레시피.`);
}

function restorePageMeta() {
  document.title = pageMeta.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', pageMeta.desc);
}

recipeDialog.addEventListener('close', () => {
  restorePageMeta();
  if (closingByHistory) {
    closingByHistory = false;
    return;
  }
  const depth = history.state?.depth || 0;
  if (depth) {
    leavingByCode = true;
    history.go(-depth);
  } else if (/^\/recipe\/|[?&]u=/.test(`${location.pathname}${location.search}`)) {
    history.replaceState(null, '', '/');
  }
});

window.addEventListener('popstate', (e) => {
  const id = e.state?.recipe;
  if (leavingByCode) {
    if (!id) leavingByCode = false;
    return;
  }
  if (id && getRecipe(id)) openRecipe(id, state.dialog?.servings || state.servings, { fromHistory: true });
  else if (recipeDialog.open) {
    closingByHistory = true;
    recipeDialog.close();
  }
});

function ingHTML(l, servings, r) {
  const [cls, mark, label] = ALWAYS[l.id]
    ? ['basic', '기본', '기본 재료']
    : owns(r, l)
      ? ['has', icon('check'), '있음']
      : !l.id ? ['free', icon('dot-outline'), '직접 쓴 재료'] : ['lack', icon('x'), '없음'];
  return `
    <li class="ing ing--${cls}">
      <span class="ing-status" role="img" aria-label="${label}">${mark}</span>
      <span class="ing-name">${esc(lineName(l))}${l.note ? ` <small>${l.note}</small>` : ''}</span>
      ${ingAmtHTML(l, servings)}
    </li>`;
}

function costHTML(r, servings) {
  const c = recipeCost(r, servings, (l) => !l.opt || owns(r, l));
  if (!c.lines.some((x) => x.cost > 0)) return '';
  const date = c.date ? `${Number(c.date.slice(5, 7))}월 ${Number(c.date.slice(8, 10))}일` : '';
  const isLive = (l) => Boolean(LIVE_PRICE[l.id ?? ING_BY_NAME[l.name]]);
  return `
    <details class="cost">
      <summary>
        <span class="cost-icon">${icon('coins')}</span>
        <span class="cost-main"><b>재료비 약 ${fmtWon(c.total)}</b><small>${servings}인분${servings > 1 ? `, 1인분 약 ${fmtWon(c.total / servings)}` : ''}</small></span>
        <span class="cost-more">재료별 보기${icon('caret-down')}</span>
      </summary>
      <ul class="cost-lines">${c.lines.map(({ line, cost }) => `
        <li><span>${esc(lineName(line))}${isLive(line) ? '<em>오늘 시세</em>' : ''}</span><b>${cost == null ? '계산 못 함' : cost === 0 ? '-' : fmtWon(cost)}</b></li>`).join('')}
      </ul>
      <p class="note">쓰는 만큼의 가격이에요. ${c.live ? `${c.live}가지는 ${date} KAMIS 소매 시세, 나머지는 기준 가격으로` : '기준 가격으로'} 계산했어요.${c.unknown ? ` 양을 g으로 알 수 없는 재료 ${c.unknown}가지는 빠졌어요.` : ''}</p>
    </details>`;
}

function kcalHTML(per, servings) {
  const lvl = kcalLevel(per);
  return `
    <section class="kcal kcal-${lvl.cls}" aria-label="칼로리">
      <div>
        <div class="kcal-main"><span class="kcal-num">${per.toLocaleString()}</span><span class="kcal-unit">kcal</span></div>
        <span class="kcal-cap">1인분 기준</span>
      </div>
      <div class="kcal-side">
        <span><strong>${servings}인분 전체</strong> 약 ${(per * servings).toLocaleString()}kcal</span>
        <span>한 끼 권장량(${MEAL_KCAL}kcal)의 ${Math.round((per / MEAL_KCAL) * 100)}%</span>
        <span class="kcal-tag">${lvl.label}</span>
      </div>
    </section>`;
}

function renderRecipe() {
  const { id, servings } = state.dialog;
  const r = getRecipe(id);
  const a = adapted(r);
  const per = recipeKcal(r);
  const fav = state.favorites.has(id);
  const required = r.lines.filter((l) => !l.opt);
  const optional = r.lines.filter((l) => l.opt);
  const lack = required.filter((l) => l.id && !ALWAYS[l.id] && !owns(r, l));

  $('#recipe-body').innerHTML = `
    ${photoUrl(r) ? `<figure class="r-figure"><img class="r-photo" src="${esc(photoUrl(r))}" alt="${esc(r.name)} 사진" onerror="this.parentNode.remove()" />${photoCreditHTML(r)}${r.user ? `<figcaption class="r-photo-credit">${esc(r.author)} 님이 직접 만든 사진이에요</figcaption>` : ''}</figure>` : ''}
    <header class="r-head">
      ${dishTile(r)}
      <div>
        ${metaHTML(r)}
        <h2 id="recipe-title" class="r-title">${esc(a.name)}</h2>
        ${a.name !== r.name ? `<p class="r-base-name">${esc(r.name)}</p>` : ''}
      </div>
    </header>
    ${r.ai ? `
      <div class="r-byline">
        <span class="by-badge by-badge--ai">${icon('sparkle')}AI 셰프</span>
        <span>재료에 맞춰 방금 만든 레시피예요. 간과 익힘은 맛보며 조절해 주세요.</span>
        <span class="r-owner">
          <button type="button" class="btn-link" data-action="ai-save">${icon('upload-simple')}모두의 레시피로 올리기</button>
        </span>
      </div>` : r.user ? `
      <div class="r-byline">
        <span class="by-badge">${icon('users-three')}모두의 레시피</span>
        <span>${esc(r.author)} 님이 ${r.baseServings}인분 기준으로 만들었어요</span>
        ${isMine(r) ? `
          <span class="r-owner">
            <button type="button" class="btn-link" data-action="edit-user-recipe" data-id="${id}">${icon('pencil-simple')}수정</button>
            <button type="button" class="btn-link danger" data-action="delete-user-recipe" data-id="${id}">${icon('trash')}삭제</button>
          </span>` : `<button type="button" class="btn-link r-report" data-action="report" data-type="recipe" data-target="${r.uuid}">${icon('flag')}신고</button>`}
      </div>` : ''}

    <div class="r-controls">
      <div class="stepper" role="group" aria-label="인분 선택">
        <button type="button" data-action="servings" data-delta="-1" aria-label="1인분 줄이기" ${servings <= 1 ? 'disabled' : ''}>${icon('minus')}</button>
        <output aria-live="polite"><strong>${servings}</strong>인분</output>
        <button type="button" data-action="servings" data-delta="1" aria-label="1인분 늘리기" ${servings >= MAX_SERVINGS ? 'disabled' : ''}>${icon('plus')}</button>
      </div>
      ${r.ai ? '' : `<div class="r-actions">
        <span id="like-slot"></span>
        <button type="button" class="btn btn-ghost btn-sm" data-action="share" data-id="${id}">${icon('share-network')}공유</button>
        <button type="button" class="btn btn-ghost btn-sm ${fav ? 'is-on' : ''}" data-action="toggle-fav" aria-pressed="${fav}">
          <i class="${fav ? 'ph-fill' : 'ph'} ph-heart" aria-hidden="true"></i>${fav ? '저장됨' : '즐겨찾기'}
        </button>
      </div>`}
    </div>

    <button type="button" class="btn btn-primary btn-lg btn-block" data-action="cook">${icon('chef-hat')}요리 모드로 따라하기</button>
    <div class="r-after">
      <button type="button" class="btn btn-ghost btn-sm" data-action="mark-cooked">${icon('seal-check')}다 만들었어요</button>
      ${lack.length ? `<button type="button" class="btn btn-ghost btn-sm" data-action="shop-missing">${icon('shopping-cart-simple')}부족한 재료 장보기에 담기 (${lack.map((l) => esc(lineName(l))).join(', ')})</button>` : ''}
    </div>

    ${per == null ? '' : `${kcalHTML(per, servings)}
    <p class="note">${r.ai ? 'AI 셰프가 추정한 대략적인 값이에요.' : r.user ? '만든 사람이 적은 대략적인 값이에요.' : '필수 재료와 내가 가진 선택 재료로 계산한 대략적인 값이에요.'}</p>`}

    ${costHTML(r, servings)}

    <h3 class="r-section-title">재료 <small>${servings}인분</small></h3>
    <ul class="ings">${required.map((l) => ingHTML(l, servings, r)).join('')}</ul>
    ${optional.length ? `<h4 class="r-sub-title">있으면 더 맛있어요</h4><ul class="ings">${optional.map((l) => ingHTML(l, servings, r)).join('')}</ul>` : ''}
    ${MEASURE_HELP}

    <h3 class="r-section-title">만드는 법</h3>
    ${a.changed ? adaptNoteHTML(r) : ''}
    <ol class="steps">${a.steps.map((s) => `<li><span>${stepHTML(r, s, servings, (k) => !has(k))}</span></li>`).join('')}</ol>

    ${a.tips.length ? `
    <aside class="tip">
      ${icon('chef-hat')}
      <div>
        <p class="tip-title">${r.ai ? 'AI 셰프의 팁' : r.user ? '만든 사람의 팁' : `${CUISINE[r.cuisine].name} 셰프의 팁`}</p>
        ${a.tips.map((t) => `<p>${t}</p>`).join('')}
      </div>
    </aside>` : ''}

    <section id="reviews" class="reviews" aria-labelledby="reviews-title" hidden></section>`;
  if (!r.ai && typeof Community !== 'undefined') Community.mountRecipe(id);
}

function adaptNoteHTML(r) {
  const opt = r.lines.filter((l) => l.opt && l.id && !ALWAYS[l.id]);
  const used = opt.filter((l) => has(l.id)).map((l) => info(l.id).name);
  const skipped = opt.filter((l) => !has(l.id)).map((l) => info(l.id).name);
  return `
    <p class="adapt-note">
      ${icon('sparkle')}
      <span>내 재료에 맞춘 순서예요.
        ${used.length ? `<b>${used.join(', ')}</b> 넣고` : ''}
        ${skipped.length ? `<span class="adapt-skip">${skipped.join(', ')} 없이</span>` : ''}
        만들어요.</span>
    </p>`;
}

recipeDialog.addEventListener('click', (e) => {
  if (e.target === recipeDialog || e.target.closest('[data-close]')) recipeDialog.close();
});
recipeDialog.addEventListener('close', () => (state.dialog = null));

/* ================= 공유 ================= */
async function shareRecipe(id) {
  const r = getRecipe(id);
  if (location.protocol === 'file:') {
    toast('공유 링크는 배포된 사이트나 npm run dev로 열었을 때 만들 수 있어요.');
    return;
  }
  const url = r.user ? `${location.origin}/?u=${r.uuid}` : `${location.origin}/recipe/${id}`;
  const kcal = r.user ? r.kcal : kcalPerServing(r);
  const text = [r.name, `${r.time}분`, kcal == null ? '' : `1인분 약 ${kcal}kcal`, r.user ? `${r.author} 님의 레시피` : ''].filter(Boolean).join(', ');
  const data = { title: `${r.name} 레시피 | 냉장고 퍼먹기`, text, url };
  if (navigator.share) {
    try {
      await navigator.share(data);
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('링크를 복사했어요. 카톡에 붙여넣으면 미리보기가 떠요.');
  } catch {
    window.prompt('아래 링크를 복사하세요', url);
  }
}

/* ================= 요리 모드 ================= */
const cook = {
  dialog: $('#cook-dialog'),
  step: 0,
  timer: null,
  wakeLock: null,
  audio: null,
};

function openCook() {
  if (!state.dialog) return;
  cook.step = 0;
  track('cook_mode_start', { recipe_id: String(state.dialog.id).slice(0, 60) });
  renderCook();
  cook.dialog.showModal();
  requestWakeLock();
}

function renderCook() {
  const { id, servings } = state.dialog;
  const r = getRecipe(id);
  const a = adapted(r);
  const total = a.steps.length;
  const i = cook.step;
  const timers = stepTimers(a.steps[i]);
  const used = r.lines.filter((l) => !l.opt || owns(r, l));

  $('#cook-body').innerHTML = `
    <header class="cook-head">
      <div>
        <p class="cook-name">${esc(a.name)}, ${servings}인분</p>
        <p class="cook-count"><strong>${i + 1}</strong> / ${total} 단계</p>
      </div>
      <button type="button" class="btn-icon" data-cook="close" aria-label="요리 모드 끝내기">${icon('x')}</button>
    </header>
    <div class="cook-progress" aria-hidden="true"><div style="width:${((i + 1) / total) * 100}%"></div></div>

    <p class="cook-step">${stepHTML(r, a.steps[i], servings, (k) => !has(k))}</p>

    ${timers.length ? `
      <div class="cook-timers">
        ${timers.map((sec) => `<button type="button" class="btn btn-ghost" data-cook="timer" data-sec="${sec}">${icon('timer')}${fmtDuration(sec)} 타이머</button>`).join('')}
      </div>` : ''}

    <details class="cook-ings">
      <summary>재료 보기 (${servings}인분)</summary>
      <ul>${used.map((l) => `<li>${esc(lineName(l))} <b>${amountText(l, servings)}</b></li>`).join('')}</ul>
    </details>

    <nav class="cook-nav">
      <button type="button" class="btn btn-ghost btn-lg" data-cook="prev" ${i === 0 ? 'disabled' : ''}>${icon('arrow-left')}이전</button>
      ${i < total - 1
        ? `<button type="button" class="btn btn-primary btn-lg" data-cook="next">다음${icon('arrow-right')}</button>`
        : `<button type="button" class="btn btn-primary btn-lg" data-cook="done">${icon('check')}완성</button>`}
    </nav>`;
  renderWake();
}

function renderWake() {
  $('#cook-wake').innerHTML = cook.wakeLock ? `${icon('lightbulb')}요리하는 동안 화면이 꺼지지 않아요` : '';
}

async function requestWakeLock() {
  if (!('wakeLock' in navigator) || cook.wakeLock) return;
  try {
    cook.wakeLock = await navigator.wakeLock.request('screen');
    cook.wakeLock.addEventListener('release', () => {
      cook.wakeLock = null;
      renderWake();
    });
  } catch {
    cook.wakeLock = null;
  }
  renderWake();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && cook.dialog.open) requestWakeLock();
});

function startTimer(sec) {
  stopTimer();
  try {
    cook.audio ||= new (window.AudioContext || window.webkitAudioContext)();
    cook.audio.resume();
  } catch {
    cook.audio = null;
  }
  cook.timer = { end: Date.now() + sec * 1000, total: sec, interval: setInterval(tickTimer, 250) };
  tickTimer();
}

function tickTimer() {
  const t = cook.timer;
  const left = Math.max(0, Math.ceil((t.end - Date.now()) / 1000));
  const bar = $('#cook-timer');
  bar.hidden = false;
  bar.classList.toggle('ring', left === 0);
  $('#cook-timer-text').textContent = left ? fmtClock(left) : '시간 끝!';
  $('#cook-timer-btn').textContent = left ? '취소' : '확인';
  if (left === 0 && t.interval) {
    clearInterval(t.interval);
    t.interval = null;
    ringAlarm();
  }
}

function stopTimer() {
  if (cook.timer?.interval) clearInterval(cook.timer.interval);
  cook.timer = null;
  $('#cook-timer').hidden = true;
}

function ringAlarm() {
  navigator.vibrate?.([300, 150, 300, 150, 300]);
  const ctx = cook.audio;
  if (!ctx) return;
  for (let k = 0; k < 3; k++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const at = ctx.currentTime + k * 0.4;
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.25, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.3);
  }
}

function moveCook(delta) {
  const total = adapted(getRecipe(state.dialog.id)).steps.length;
  const next = cook.step + delta;
  if (next < 0 || next >= total) return;
  cook.step = next;
  renderCook();
}

cook.dialog.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-cook]');
  if (!btn) return;
  switch (btn.dataset.cook) {
    case 'prev': moveCook(-1); break;
    case 'next': moveCook(1); break;
    case 'timer': startTimer(Number(btn.dataset.sec)); break;
    case 'stop-timer': stopTimer(); break;
    case 'close': cook.dialog.close(); break;
    case 'done': {
      cook.dialog.close();
      const n = Kitchen.recordCooked(state.dialog.id, state.dialog.servings);
      toast(n ? `완성! 도장 쾅, 이번 달 ${n}번째 집밥이에요.` : '완성! 맛있게 드세요.');
      if (typeof Community !== 'undefined') Community.promptReview?.();
      break;
    }
  }
});

cook.dialog.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') moveCook(1);
  if (e.key === 'ArrowLeft') moveCook(-1);
});

cook.dialog.addEventListener('close', () => {
  stopTimer();
  cook.wakeLock?.release();
  cook.wakeLock = null;
});

/* ================= 즐겨찾기 ================= */
async function refreshFavorites() {
  if (Store.user && !Store.isDemo) {
    state.favStatus = 'loading';
    renderFavorites();
  }
  try {
    const list = Store.user ? await Store.listFavorites() : [];
    const need = list.map((f) => f.recipe_id).filter((id) => id.startsWith('u:') && !state.userRecipes.has(id)).map((id) => id.slice(2));
    if (need.length) rememberUserRecipes(await Store.getUserRecipes(need));
    state.favorites = new Map(list.map((f) => [f.recipe_id, f]));
    state.favStatus = 'idle';
  } catch (err) {
    state.favorites = new Map();
    state.favStatus = 'error';
    state.favError = err.message;
  }
  const n = state.favorites.size;
  $('#fav-count').textContent = n;
  $('#fav-count').hidden = n === 0;
  renderResults();
  renderFavorites();
  if (state.dialog) renderRecipe();
  if (typeof Community !== 'undefined') Community.repaint();
}

async function toggleFavorite() {
  if (!Store.user) {
    recipeDialog.close();
    openAuth('즐겨찾기는 로그인 후 사용할 수 있어요.');
    return;
  }
  const { id, servings } = state.dialog;
  const r = getRecipe(id);
  try {
    if (state.favorites.has(id)) {
      await Store.removeFavorite(id);
      toast('즐겨찾기에서 뺐어요.');
    } else {
      await Store.saveFavorite({
        recipe_id: id,
        recipe_name: r.name,
        servings,
        ingredients: [...state.selected],
      });
      toast(`${r.name} (${servings}인분)을 즐겨찾기에 담았어요.`);
    }
  } catch (err) {
    toast(err.message);
  }
  await refreshFavorites();
}

function renderFavorites() {
  const box = $('#fav-list');
  if (!Store.user) {
    box.innerHTML = `
      <div class="empty">
        <span class="empty-icon">${icon('lock-simple')}</span>
        <div>
          <h3>로그인하면 즐겨찾기를 쓸 수 있어요</h3>
          <p>마음에 든 레시피를 인분, 그때 고른 재료와 함께 저장해 둘 수 있어요.</p>
          <button type="button" class="btn btn-primary" data-action="login">로그인</button>
        </div>
      </div>`;
    return;
  }
  if (state.favStatus === 'loading') {
    box.innerHTML = `<ul class="fav-list" aria-busy="true">${'<li class="skeleton skeleton-card"></li>'.repeat(3)}</ul>`;
    return;
  }
  if (state.favStatus === 'error') {
    box.innerHTML = `
      <div class="empty">
        <span class="empty-icon">${icon('warning-circle')}</span>
        <div>
          <h3>즐겨찾기를 불러오지 못했어요</h3>
          <p>${esc(state.favError || '잠시 후 다시 시도해 주세요.')}</p>
          <button type="button" class="btn btn-ghost" data-action="retry-fav">${icon('arrow-counter-clockwise')}다시 시도</button>
        </div>
      </div>`;
    return;
  }
  if (!state.favorites.size) {
    box.innerHTML = `
      <div class="empty">
        <span class="empty-icon">${icon('heart')}</span>
        <div>
          <h3>아직 즐겨찾기한 레시피가 없어요</h3>
          <p>레시피 화면에서 즐겨찾기 버튼을 누르면 여기에 모여요.</p>
          <button type="button" class="btn btn-primary" data-view="search">요리 찾기</button>
        </div>
      </div>`;
    return;
  }

  box.innerHTML = `<ul class="fav-list">${[...state.favorites.values()].map((f) => {
    const r = getRecipe(f.recipe_id);
    const date = new Date(f.created_at).toLocaleDateString('ko-KR');
    const ings = (f.ingredients || []).map((id) => ING[id]?.name).filter(Boolean);
    if (!r) {
      return `
        <li class="fav-item">
          <span class="tile">${icon('question')}</span>
          <div class="fav-main"><strong>${esc(f.recipe_name)}</strong><p class="fav-ings">이 레시피는 더 이상 제공되지 않아요.</p></div>
          <div class="fav-actions"><button type="button" class="btn btn-ghost btn-sm danger" data-action="remove-fav" data-id="${esc(f.recipe_id)}">${icon('trash')}삭제</button></div>
        </li>`;
    }
    return `
      <li class="fav-item">
        <span class="tile">${icon(dishIcon(r))}</span>
        <div class="fav-main">
          <strong>${esc(r.name)}</strong>
          <span class="meta"><span class="label">${CUISINE[r.cuisine].name}</span>${r.user ? `<span class="meta-item">${icon('user-circle')}${esc(r.author)}</span>` : ''}<span class="meta-item">${f.servings}인분</span><span class="meta-item">${icon('clock')}${r.time}분</span><span class="meta-item">${date} 저장</span></span>
          ${ings.length ? `<p class="fav-ings">저장할 때 고른 재료: ${ings.map(esc).join(', ')}</p>` : ''}
        </div>
        <div class="fav-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="open-fav" data-id="${r.id}">레시피 보기</button>
          ${ings.length && !r.user ? `<button type="button" class="btn btn-ghost btn-sm" data-action="restore" data-id="${r.id}">${icon('arrow-counter-clockwise')}이 재료로 다시 찾기</button>` : ''}
          <button type="button" class="btn btn-ghost btn-sm danger" data-action="remove-fav" data-id="${r.id}">${icon('trash')}삭제</button>
        </div>
      </li>`;
  }).join('')}</ul>`;
}

/* ================= 로그인 ================= */
function renderAuthArea() {
  const area = $('#auth-area');
  if (Store.isDemo) {
    area.innerHTML = `<span class="demo-badge" title="config.js에 Supabase 정보를 넣으면 계정별로 저장돼요">${icon('flask')}데모 모드</span>`;
  } else if (Store.user) {
    const who = Store.profile ? `${Store.profile.nickname} 님` : Store.user.email;
    area.innerHTML = `<button type="button" class="btn btn-ghost btn-sm user-btn" data-action="account" title="내 정보, 회원 탈퇴">${icon('user-circle')}<span class="user-email">${esc(who)}</span></button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="logout">${icon('sign-out')}로그아웃</button>`;
  } else {
    area.innerHTML = `<button type="button" class="btn btn-primary btn-sm" data-action="login">${icon('sign-in')}로그인</button>`;
  }
  $('#demo-banner').hidden = !Store.isDemo;
}

/* ================= 화면 전환, 공통 클릭 ================= */
function setView(view) {
  state.view = view;
  document.querySelectorAll('.nav [data-view]').forEach((b) => {
    const on = b.dataset.view === view;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('#view-search').hidden = view !== 'search';
  $('#view-favorites').hidden = view !== 'favorites';
  $('#view-community').hidden = view !== 'community';
  $('#view-kitchen').hidden = view !== 'kitchen';
  if (view === 'community' && typeof Community !== 'undefined') Community.show();
  if (view === 'kitchen' && typeof Kitchen !== 'undefined') Kitchen.show();
}

document.addEventListener('click', async (e) => {
  const viewBtn = e.target.closest('[data-view]');
  if (viewBtn) return setView(viewBtn.dataset.view);

  const el = e.target.closest('[data-action]');
  if (!el) return;
  const { action, id } = el.dataset;

  switch (action) {
    case 'open-recipe':
      openRecipe(id);
      break;
    case 'open-fav':
      openRecipe(id, state.favorites.get(id)?.servings);
      break;
    case 'servings':
      state.dialog.servings = clampServings(state.dialog.servings + Number(el.dataset.delta));
      state.servings = state.dialog.servings;
      save(LS.servings, state.servings);
      renderRecipe();
      break;
    case 'cook':
      openCook();
      break;
    case 'share':
      shareRecipe(id);
      break;
    case 'toggle-fav':
      el.disabled = true;
      await toggleFavorite();
      break;
    case 'remove-fav':
      try {
        await Store.removeFavorite(id);
        toast('즐겨찾기에서 뺐어요.');
      } catch (err) {
        toast(err.message);
      }
      await refreshFavorites();
      break;
    case 'retry-fav':
      await refreshFavorites();
      break;
    case 'restore':
      state.selected = new Set((state.favorites.get(id)?.ingredients || []).filter((i) => ING[i]));
      state.cuisine = 'all';
      onSelectionChange();
      setView('search');
      toast('저장했던 재료로 다시 찾았어요.');
      break;
    case 'remove-ing': {
      const sticker = el.closest('.sticker');
      const remove = () => {
        state.selected.delete(id);
        onSelectionChange();
      };
      if (sticker && !calm()) {
        sticker.classList.add('sticker-out');
        setTimeout(remove, 200);
      } else remove();
      break;
    }
    case 'quick-add':
      state.selected.add(id);
      noteSource(id, el);
      onSelectionChange();
      break;
    case 'to-results':
      track('results_view', { ingredient_count: state.selected.size });
      $('.results-section').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      break;
    case 'focus-picker':
      $('#picker').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      openDropdown(true);
      dd.search.focus({ preventScroll: true });
      break;
    case 'login':
      openAuth();
      break;
    case 'logout':
      try {
        await Store.signOut();
        toast('로그아웃했어요.');
      } catch (err) {
        toast(err.message);
      }
      break;
  }
});

function openFromLink() {
  const params = new URLSearchParams(location.search);

  const add = (params.get('add') || '').split(',').filter((x) => ING[x]);
  if (add.length) {
    add.forEach((x) => state.selected.add(x));
    onSelectionChange();
    params.delete('add');
    const rest = params.toString();
    history.replaceState(null, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
    toast(`${withJosa(add.map((x) => ING[x].name.replace(/\s*\(.*\)$/, '')).join(', '), '을/를')} 냉장고에 담았어요. 가진 재료를 더 골라 보세요.`);
    $('.results-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (params.get('view') === 'favorites') setView('favorites');
  const authParam = ['login', 'account'].find((k) => params.get(k) === '1');
  if (authParam) {
    params.delete(authParam);
    const rest = params.toString();
    history.replaceState(null, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
    if (Store.user && !Store.isDemo) openAuth('', 'account');
    else if (!Store.isDemo) openAuth();
  }

  const id = params.get('recipe');
  if (!RECIPE[id]) return;
  openRecipe(id, params.get('servings') || state.servings);
  if (params.get('cook') === '1') openCook();
}

/* ================= 시작 ================= */
async function start() {
  renderQuickStart();
  renderSelected();
  renderResults();
  renderFavorites();
  setView('search');
  openFromLink();

  try {
    await Store.init();
  } catch {
    toast('로그인 정보를 확인하지 못했어요.');
  }
  renderAuthArea();
  Store.listPrices().then((rows) => {
    applyLivePrices(rows);
    if (state.dialog) renderRecipe();
  });
  await refreshFavorites();
  syncFridge();

  Store.onAuthChange(async () => {
    renderAuthArea();
    syncFridge();
    await refreshFavorites();
  });
}

start();
