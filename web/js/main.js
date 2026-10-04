// 냉장고 퍼먹기 — 재료 선택 → 요리 추천(필터) → 레시피(인분 · 칼로리 · 공유) → 요리 모드 → 즐겨찾기
// data.js(재료·요리), recipe-core.js(계량·칼로리 계산), store.js(로그인·즐겨찾기)를 사용합니다.

const ALMOST_LIMIT = 2; // 필수 재료가 이 개수 이하로 부족하면 "조금만 더" 목록에 표시
const MAX_SERVINGS = 10;
const LS = { selected: 'fridge:selected', servings: 'fridge:servings' };

// 결과 필터 (여러 개를 고르면 모두 만족하는 요리만)
const FILTERS = [
  { id: 'quick', label: '⏱ 10분 컷', test: (r) => r.time <= 10 },
  { id: 'easy', label: '👌 쉬움', test: (r) => r.level === 1 },
  { id: 'onepan', label: '🧽 설거지 적게', title: '조리도구 하나로 끝나는 요리', test: (r) => r.tools.length === 1 },
  { id: 'nofire', label: '🔌 불 없이', title: '전자레인지만 쓰거나 불이 필요 없는 요리', test: (r) => r.tools.every((t) => t === 'micro' || t === 'none') },
  { id: 'diet', label: '🥗 500kcal 이하', title: '1인분 칼로리 기준', test: (r) => kcalPerServing(r, has) <= 500 },
];

const state = {
  selected: new Set(load(LS.selected, []).filter((id) => ING[id])),
  servings: clampServings(load(LS.servings, 1)),
  cuisine: 'all',
  filters: new Set(),
  activeCat: CATEGORIES[0].id,
  view: 'search',
  favorites: new Map(), // recipe_id → 즐겨찾기 행
  dialog: null, // 열려 있는 레시피 { id, servings }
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
  } catch {
    /* 저장 실패해도 동작에는 문제 없음 */
  }
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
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

// 가진 재료인지 (물 · 기본 양념처럼 항상 있다고 보는 재료 포함)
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
    // 기본 양념만으로 걸리는 요리는 빼기 위해, 직접 고른 재료가 하나 이상 쓰여야 함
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
        <span aria-hidden="true">${c.emoji}</span>
        <span class="dd-cat-name">${c.name}</span>
        ${count ? `<span class="dd-cat-count">${count}</span>` : ''}
      </button>`;
  }).join('');

  const list = q
    ? INGREDIENTS.filter((i) => i.name.includes(q))
    : INGREDIENTS.filter((i) => i.cat === state.activeCat);
  const cat = CATEGORIES.find((c) => c.id === state.activeCat);
  const allOn = list.length > 0 && list.every((i) => state.selected.has(i.id));

  dd.items.innerHTML = `
    <div class="dd-items-head">
      <strong>${q ? `"${esc(q)}" 검색 결과` : `${cat.emoji} ${cat.name}`}</strong>
      ${list.length ? `<button type="button" class="link-btn" data-action="toggle-all">${allOn ? '전체 해제' : '전체 선택'}</button>` : ''}
    </div>
    ${list.length ? `
      <ul class="check-list">
        ${list.map((i) => `
          <li>
            <label class="check">
              <input type="checkbox" value="${i.id}" ${state.selected.has(i.id) ? 'checked' : ''} />
              <span class="check-label"><span aria-hidden="true">${i.emoji}</span> ${i.name}</span>
            </label>
          </li>`).join('')}
      </ul>` : '<p class="none">찾는 재료가 없어요.</p>'}`;
  dd.list = list;
}

dd.trigger.addEventListener('click', () => openDropdown(dd.panel.hidden));

dd.cats.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-cat]');
  if (!btn) return;
  state.activeCat = btn.dataset.cat;
  dd.search.value = '';
  renderDropdown();
});

dd.items.addEventListener('change', (e) => {
  if (e.target.type !== 'checkbox') return;
  if (e.target.checked) state.selected.add(e.target.value);
  else state.selected.delete(e.target.value);
  onSelectionChange();
});

dd.items.addEventListener('click', (e) => {
  if (!e.target.closest('[data-action="toggle-all"]')) return;
  const ids = dd.list.map((i) => i.id);
  const allOn = ids.every((id) => state.selected.has(id));
  ids.forEach((id) => (allOn ? state.selected.delete(id) : state.selected.add(id)));
  onSelectionChange();
});

dd.search.addEventListener('input', renderDropdown);
$('#dd-done').addEventListener('click', () => {
  openDropdown(false);
  dd.trigger.focus();
});

// 바깥 클릭 / Esc 로 닫기
// (클릭 처리 중 목록을 다시 그리면 e.target이 화면에서 빠지므로 composedPath로 확인)
document.addEventListener('click', (e) => {
  if (!dd.panel.hidden && !e.composedPath().includes($('#dropdown'))) openDropdown(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dd.panel.hidden) {
    openDropdown(false);
    dd.trigger.focus();
  }
});

/* ================= 선택한 재료 · 결과 ================= */
function onSelectionChange() {
  save(LS.selected, [...state.selected]);
  if (!dd.panel.hidden) renderDropdown();
  renderSelected();
  renderResults();
}

function renderSelected() {
  const ids = INGREDIENTS.filter((i) => state.selected.has(i.id));
  $('#dd-count').textContent = ids.length;
  $('#dd-count').hidden = ids.length === 0;
  $('#reset-btn').disabled = ids.length === 0;
  $('#selected-tags').innerHTML = ids.length
    ? ids.map((i) => `
        <li class="tag">
          <span aria-hidden="true">${i.emoji}</span>${i.name}
          <button type="button" class="tag-x" data-action="remove-ing" data-id="${i.id}" aria-label="${i.name} 빼기">✕</button>
        </li>`).join('')
    : '<li class="tags-empty">아직 고른 재료가 없어요. 위 버튼을 눌러 냉장고 속 재료를 골라주세요.</li>';
}

function renderResults() {
  const nothing = state.selected.size === 0;
  $('#empty-state').hidden = !nothing;
  $('#results').hidden = nothing;
  if (nothing) return;

  const all = matchRecipes();
  const ready = all.ready.filter((r) => passFilters(r.recipe));
  const almost = all.almost.filter((r) => passFilters(r.recipe));

  $('#filter-chips').innerHTML = FILTERS.map((f) => {
    const on = state.filters.has(f.id);
    return `<button type="button" class="chip-filter ${on ? 'on' : ''}" data-filter="${f.id}" aria-pressed="${on}" ${f.title ? `title="${f.title}"` : ''}>${f.label}</button>`;
  }).join('');

  const counts = { all: ready.length };
  CUISINES.forEach((c) => (counts[c.id] = ready.filter((r) => r.recipe.cuisine === c.id).length));
  $('#cuisine-tabs').innerHTML = [{ id: 'all', name: '전체' }, ...CUISINES].map((c) => `
    <button type="button" class="tab ${state.cuisine === c.id ? 'active' : ''}" data-cuisine="${c.id}" aria-pressed="${state.cuisine === c.id}">
      ${c.name} <span class="tab-count">${counts[c.id]}</span>
    </button>`).join('');

  const pick = (list) => list.filter((r) => state.cuisine === 'all' || r.recipe.cuisine === state.cuisine);
  const readyShown = pick(ready);
  const almostShown = pick(almost);
  const none = state.filters.size
    ? '조건에 맞는 요리가 없어요. 필터를 줄여보세요.'
    : '아직 바로 만들 수 있는 요리가 없어요. 재료를 더 골라보세요.';

  $('#ready-count').textContent = readyShown.length;
  $('#almost-count').textContent = almostShown.length;
  $('#ready-list').innerHTML = readyShown.length ? readyShown.map(cardHTML).join('') : `<li class="none">${none}</li>`;
  $('#almost-list').innerHTML = almostShown.length
    ? almostShown.map(cardHTML).join('')
    : '<li class="none">해당하는 요리가 없어요.</li>';
}

function cardHTML({ recipe, missing }) {
  const fav = state.favorites.has(recipe.id);
  return `
    <li>
      <button type="button" class="card" data-action="open-recipe" data-id="${recipe.id}">
        <span class="card-emoji" aria-hidden="true">${recipe.emoji}</span>
        <span class="card-main">
          <span class="card-name">${recipe.name}${fav ? ' <span class="star" title="즐겨찾기">★</span>' : ''}</span>
          <span class="card-meta">
            <span class="badge cuisine-${recipe.cuisine}">${CUISINE[recipe.cuisine].name}</span>
            ⏱ ${recipe.time}분 · ${levelText(recipe.level)} · 1인분 약 ${kcalPerServing(recipe, has)}kcal
          </span>
          <span class="card-tools">${toolsText(recipe)}</span>
          ${missing.length ? `<span class="card-missing">부족: ${missing.map((id) => info(id).name).join(', ')}</span>` : ''}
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

function openRecipe(id, servings = state.servings) {
  if (!RECIPE[id]) return;
  state.dialog = { id, servings: clampServings(servings) };
  renderRecipe();
  if (!recipeDialog.open) recipeDialog.showModal();
}

function renderRecipe() {
  const { id, servings } = state.dialog;
  const r = RECIPE[id];
  const per = kcalPerServing(r, has);
  const lvl = kcalLevel(per);
  const gauge = Math.min(100, (per / (MEAL_KCAL * 1.5)) * 100);
  const fav = state.favorites.get(id);

  const row = (l) => {
    const i = info(l.id);
    // 기본 양념 · 물은 고른 재료가 아니므로 ✓ 대신 "기본"으로 표시
    const [cls, mark, label] = ALWAYS[l.id]
      ? ['basic', '기본', '기본 재료']
      : has(l.id) ? ['has', '✓', '있음'] : ['lack', '✗', '없음'];
    return `
      <li class="ing-row ${cls}">
        <span class="ing-mark" aria-label="${label}">${mark}</span>
        <span class="ing-name">${i.emoji} ${i.name}${l.note ? ` <small>(${l.note})</small>` : ''}</span>
        <span class="ing-amount">${amount(l, servings)}</span>
        <span class="ing-kcal">${l.kcal ? `${Math.round(l.kcal * servings)}kcal` : '-'}</span>
      </li>`;
  };
  const required = r.lines.filter((l) => !l.opt);
  const optional = r.lines.filter((l) => l.opt);

  $('#recipe-body').innerHTML = `
    <header class="r-head">
      <span class="r-emoji" aria-hidden="true">${r.emoji}</span>
      <div>
        <p class="r-sub"><span class="badge cuisine-${r.cuisine}">${CUISINE[r.cuisine].name}</span> ⏱ ${r.time}분 · ${levelText(r.level)} · ${toolsText(r)}</p>
        <h2 id="recipe-title">${r.name}</h2>
      </div>
    </header>

    <div class="r-controls">
      <div class="stepper" role="group" aria-label="인분 선택">
        <button type="button" data-action="servings" data-delta="-1" aria-label="1인분 줄이기" ${servings <= 1 ? 'disabled' : ''}>−</button>
        <output aria-live="polite"><strong>${servings}</strong>인분</output>
        <button type="button" data-action="servings" data-delta="1" aria-label="1인분 늘리기" ${servings >= MAX_SERVINGS ? 'disabled' : ''}>+</button>
      </div>
      <div class="r-actions">
        <button type="button" class="icon-btn" data-action="share" data-id="${id}">🔗 공유</button>
        <button type="button" class="fav-btn ${fav ? 'on' : ''}" data-action="toggle-fav" aria-pressed="${Boolean(fav)}">
          ${fav ? '★ 즐겨찾기됨' : '☆ 즐겨찾기'}
        </button>
      </div>
    </div>

    <button type="button" class="primary-btn cook-start" data-action="cook">👨‍🍳 요리 모드로 따라하기</button>

    <section class="kcal-box kcal-${lvl.cls}" aria-label="칼로리">
      <div class="kcal-nums">
        <div><span class="kcal-label">1인분</span><strong>약 ${per.toLocaleString()} kcal</strong></div>
        <div><span class="kcal-label">${servings}인분 전체</span><strong>약 ${(per * servings).toLocaleString()} kcal</strong></div>
        <span class="kcal-tag">${lvl.label}</span>
      </div>
      <div class="gauge" aria-hidden="true">
        <div class="gauge-fill" style="width:${gauge}%"></div>
        <div class="gauge-mark" style="left:${100 / 1.5}%"><span>한 끼 권장 ${MEAL_KCAL}</span></div>
      </div>
      <p class="kcal-note">필수 재료와 내가 가진 선택 재료 기준의 대략적인 추정치예요.</p>
    </section>

    <h3>재료 <small>${servings}인분 기준</small></h3>
    <ul class="ing-table">${required.map(row).join('')}</ul>
    ${optional.length ? `<h4>있으면 더 맛있어요 <small>(선택)</small></h4><ul class="ing-table">${optional.map(row).join('')}</ul>` : ''}
    <p class="measure-help">밥숟가락 = 집에서 쓰는 숟가락 · 종이컵 = 자판기 종이컵 한 컵 · 꼬집 = 엄지와 검지로 집은 만큼</p>

    <h3>만드는 법</h3>
    <ol class="steps">${r.steps.map((s) => `<li>${stepHTML(r, s, servings, (k) => !has(k))}</li>`).join('')}</ol>

    <aside class="tip">
      <p class="tip-title">👨‍🍳 ${CUISINE[r.cuisine].name} 셰프의 팁</p>
      <p>${r.tip}</p>
    </aside>`;
}

recipeDialog.addEventListener('click', (e) => {
  if (e.target === recipeDialog || e.target.closest('[data-close]')) recipeDialog.close();
});
recipeDialog.addEventListener('close', () => (state.dialog = null));

/* ================= 공유 ================= */
async function shareRecipe(id) {
  const r = RECIPE[id];
  if (location.protocol === 'file:') {
    toast('공유 링크는 배포된 사이트나 npm run dev 로 열었을 때 만들 수 있어요.');
    return;
  }
  const url = `${location.origin}/recipe/${id}`;
  const data = { title: `${r.name} 레시피 | 냉장고 퍼먹기`, text: `${r.name} · ${r.time}분 · 1인분 약 ${kcalPerServing(r)}kcal`, url };
  if (navigator.share) {
    try {
      await navigator.share(data);
      return;
    } catch (err) {
      if (err.name === 'AbortError') return; // 사용자가 공유 창을 닫음
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('🔗 링크를 복사했어요. 카톡에 붙여넣으면 미리보기가 떠요!');
  } catch {
    window.prompt('아래 링크를 복사하세요', url);
  }
}

/* ================= 요리 모드 ================= */
const cook = {
  dialog: $('#cook-dialog'),
  step: 0,
  timer: null, // { end, total, interval }
  wakeLock: null,
  audio: null,
};

function openCook() {
  if (!state.dialog) return;
  cook.step = 0;
  renderCook();
  cook.dialog.showModal();
  requestWakeLock();
}

function renderCook() {
  const { id, servings } = state.dialog;
  const r = RECIPE[id];
  const total = r.steps.length;
  const i = cook.step;
  const timers = stepTimers(r.steps[i]);
  const used = r.lines.filter((l) => !l.opt || has(l.id));

  $('#cook-body').innerHTML = `
    <header class="cook-head">
      <div>
        <p class="cook-name">${r.emoji} ${r.name} · ${servings}인분</p>
        <p class="cook-count"><strong>${i + 1}</strong> / ${total} 단계</p>
      </div>
      <button type="button" class="close-btn" data-cook="close" aria-label="요리 모드 끝내기">✕</button>
    </header>
    <div class="cook-progress" aria-hidden="true"><div style="width:${((i + 1) / total) * 100}%"></div></div>

    <p class="cook-step">${stepHTML(r, r.steps[i], servings, (k) => !has(k))}</p>

    ${timers.length ? `
      <div class="cook-timers">
        ${timers.map((sec) => `<button type="button" class="timer-btn" data-cook="timer" data-sec="${sec}">⏱ ${fmtDuration(sec)} 타이머</button>`).join('')}
      </div>` : ''}

    <details class="cook-ings">
      <summary>재료 보기 (${servings}인분)</summary>
      <ul>${used.map((l) => `<li>${info(l.id).emoji} ${info(l.id).name} <b>${amount(l, servings)}</b></li>`).join('')}</ul>
    </details>

    <nav class="cook-nav">
      <button type="button" class="ghost-btn big" data-cook="prev" ${i === 0 ? 'disabled' : ''}>◀ 이전</button>
      ${i < total - 1
        ? '<button type="button" class="primary-btn big" data-cook="next">다음 ▶</button>'
        : '<button type="button" class="primary-btn big" data-cook="done">완성! 🎉</button>'}
    </nav>`;
  renderWake();
}

function renderWake() {
  $('#cook-wake').textContent = cook.wakeLock ? '💡 요리하는 동안 화면이 꺼지지 않아요' : '';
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
    cook.wakeLock = null; // 지원하지 않거나 배터리 절약 모드
  }
  renderWake();
}

// 다른 앱에 다녀오면 화면 꺼짐 방지가 풀리므로 다시 요청
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && cook.dialog.open) requestWakeLock();
});

function startTimer(sec) {
  stopTimer();
  // 알람 소리는 사용자가 누른 순간에 오디오를 열어둬야 나중에 재생됨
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
  $('#cook-timer-text').textContent = left ? `⏱ ${fmtClock(left)}` : '⏰ 시간 끝!';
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
  const total = RECIPE[state.dialog.id].steps.length;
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
    case 'done':
      cook.dialog.close();
      toast('🎉 완성! 맛있게 드세요.');
      break;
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
  try {
    const list = Store.user ? await Store.listFavorites() : [];
    state.favorites = new Map(list.map((f) => [f.recipe_id, f]));
  } catch (err) {
    state.favorites = new Map();
    toast(`즐겨찾기를 불러오지 못했어요: ${err.message}`);
  }
  $('#fav-count').textContent = state.favorites.size;
  renderResults();
  renderFavorites();
  if (state.dialog) renderRecipe();
}

async function toggleFavorite() {
  if (!Store.user) {
    recipeDialog.close();
    openAuth('즐겨찾기는 로그인 후 사용할 수 있어요.');
    return;
  }
  const { id, servings } = state.dialog;
  const r = RECIPE[id];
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
      toast(`⭐ ${r.name} (${servings}인분)을 즐겨찾기에 담았어요.`);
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
        <p class="empty-emoji" aria-hidden="true">🔒</p>
        <p>로그인하면 마음에 든 레시피를 모아볼 수 있어요.</p>
        <button type="button" class="primary-btn" data-action="login">로그인 / 회원가입</button>
      </div>`;
    return;
  }
  if (!state.favorites.size) {
    box.innerHTML = `
      <div class="empty">
        <p class="empty-emoji" aria-hidden="true">⭐</p>
        <p>아직 즐겨찾기한 레시피가 없어요.<br />레시피 화면에서 ☆ 버튼을 눌러 담아보세요.</p>
      </div>`;
    return;
  }

  box.innerHTML = `<ul class="fav-list">${[...state.favorites.values()].map((f) => {
    const r = RECIPE[f.recipe_id];
    const date = new Date(f.created_at).toLocaleDateString('ko-KR');
    const ings = (f.ingredients || []).map((id) => ING[id]?.name).filter(Boolean);
    if (!r) {
      return `<li class="fav-item"><div class="fav-main"><strong>${esc(f.recipe_name)}</strong><p class="card-meta">이 레시피는 더 이상 제공되지 않아요.</p></div>
        <div class="fav-actions"><button type="button" class="ghost-btn" data-action="remove-fav" data-id="${esc(f.recipe_id)}">삭제</button></div></li>`;
    }
    return `
      <li class="fav-item">
        <span class="card-emoji" aria-hidden="true">${r.emoji}</span>
        <div class="fav-main">
          <strong>${r.name}</strong>
          <p class="card-meta"><span class="badge cuisine-${r.cuisine}">${CUISINE[r.cuisine].name}</span> ${f.servings}인분 · ⏱ ${r.time}분 · ${date} 저장</p>
          ${ings.length ? `<p class="fav-ings">저장할 때 고른 재료: ${ings.map(esc).join(', ')}</p>` : ''}
        </div>
        <div class="fav-actions">
          <button type="button" class="primary-btn small" data-action="open-fav" data-id="${r.id}">레시피 보기</button>
          ${ings.length ? `<button type="button" class="ghost-btn" data-action="restore" data-id="${r.id}">이 재료로 다시 찾기</button>` : ''}
          <button type="button" class="ghost-btn danger" data-action="remove-fav" data-id="${r.id}">삭제</button>
        </div>
      </li>`;
  }).join('')}</ul>`;
}

/* ================= 로그인 ================= */
const authDialog = $('#auth-dialog');
let authMode = 'signin';

function openAuth(message = '') {
  authMode = 'signin';
  renderAuthForm(message);
  authDialog.showModal();
  $('#auth-email').focus();
}

function renderAuthForm(message = '') {
  const signin = authMode === 'signin';
  $('#auth-title').textContent = signin ? '로그인' : '회원가입';
  $('#auth-submit').textContent = signin ? '로그인' : '가입하기';
  $('#auth-switch').textContent = signin ? '계정이 없나요? 회원가입' : '이미 계정이 있나요? 로그인';
  $('#auth-password').autocomplete = signin ? 'current-password' : 'new-password';
  $('#auth-msg').textContent = message;
}

$('#auth-switch').addEventListener('click', () => {
  authMode = authMode === 'signin' ? 'signup' : 'signin';
  renderAuthForm();
});

$('#auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#auth-email').value.trim();
  const password = $('#auth-password').value;
  const submit = $('#auth-submit');
  submit.disabled = true;
  $('#auth-msg').textContent = '';
  try {
    if (authMode === 'signin') {
      await Store.signIn(email, password);
      authDialog.close();
      toast('로그인했어요.');
    } else {
      const loggedIn = await Store.signUp(email, password);
      if (loggedIn) {
        authDialog.close();
        toast('가입 완료! 바로 로그인됐어요.');
      } else {
        authMode = 'signin';
        renderAuthForm('가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.');
      }
    }
    $('#auth-password').value = '';
  } catch (err) {
    $('#auth-msg').textContent = err.message;
  } finally {
    submit.disabled = false;
  }
});

authDialog.addEventListener('click', (e) => {
  if (e.target === authDialog || e.target.closest('[data-close]')) authDialog.close();
});

function renderAuthArea() {
  const area = $('#auth-area');
  if (Store.isDemo) {
    area.innerHTML = '<span class="demo-badge" title="config.js에 Supabase 정보를 넣으면 계정별로 저장돼요">데모 모드</span>';
  } else if (Store.user) {
    area.innerHTML = `<span class="user-email">${esc(Store.user.email)}</span>
      <button type="button" class="ghost-btn" data-action="logout">로그아웃</button>`;
  } else {
    area.innerHTML = '<button type="button" class="primary-btn small" data-action="login">로그인</button>';
  }
  $('#demo-banner').hidden = !Store.isDemo;
}

/* ================= 화면 전환 · 공통 클릭 ================= */
function setView(view) {
  state.view = view;
  document.querySelectorAll('[data-view]').forEach((b) => {
    const on = b.dataset.view === view;
    b.classList.toggle('active', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });
  $('#view-search').hidden = view !== 'search';
  $('#view-favorites').hidden = view !== 'favorites';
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
    case 'restore':
      state.selected = new Set((state.favorites.get(id)?.ingredients || []).filter((i) => ING[i]));
      state.cuisine = 'all';
      onSelectionChange();
      setView('search');
      toast('저장했던 재료로 다시 찾았어요.');
      break;
    case 'remove-ing':
      state.selected.delete(id);
      onSelectionChange();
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

// 레시피 페이지에서 넘어온 링크: /?recipe=kimchi-fried-rice&servings=2&cook=1
function openFromLink() {
  const params = new URLSearchParams(location.search);
  const id = params.get('recipe');
  if (!RECIPE[id]) return;
  openRecipe(id, params.get('servings') || state.servings);
  if (params.get('cook') === '1') openCook();
}

/* ================= 시작 ================= */
async function start() {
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
  await refreshFavorites();

  Store.onAuthChange(async () => {
    renderAuthArea();
    await refreshFavorites();
  });
}

start();
