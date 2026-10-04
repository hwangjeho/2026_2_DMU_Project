// 냉장고 퍼먹기 — 재료 선택 → 요리 추천
// data.js의 CATEGORIES, INGREDIENTS, RECIPES를 사용합니다.

const STORAGE_KEY = 'fridge:selected';
const ALMOST_LIMIT = 2; // 이 개수 이하로 부족하면 "조금만 더" 목록에 보여줌

const byId = Object.fromEntries(INGREDIENTS.map((i) => [i.id, i]));
const selected = new Set(loadSelected());

const $ = (sel) => document.querySelector(sel);
const els = {
  groups: $('#ingredient-groups'),
  search: $('#ingredient-search'),
  count: $('#selected-count'),
  reset: $('#reset-btn'),
  readyList: $('#ready-list'),
  readyCount: $('#ready-count'),
  almostList: $('#almost-list'),
  almostCount: $('#almost-count'),
  empty: $('#empty-state'),
  results: $('#results'),
  mobileBar: $('#mobile-bar'),
  mobileText: $('#mobile-bar-text'),
  dialog: $('#recipe-dialog'),
  dialogBody: $('#dialog-body'),
};

/* ---------- 저장 ---------- */
function loadSelected() {
  try {
    const ids = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return ids.filter((id) => byId[id]);
  } catch {
    return [];
  }
}

function saveSelected() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...selected]));
  } catch {
    /* 저장 실패해도 동작에는 문제 없음 */
  }
}

/* ---------- 재료 선택 영역 ---------- */
function renderIngredients() {
  els.groups.innerHTML = CATEGORIES.map((cat) => {
    const items = INGREDIENTS.filter((i) => i.cat === cat.id);
    return `
      <fieldset class="group" data-cat="${cat.id}">
        <legend class="group-head">
          <span class="group-name">${cat.name}</span>
          <button type="button" class="link-btn" data-toggle-cat="${cat.id}">전체 선택</button>
        </legend>
        <div class="chips">
          ${items.map(chipHTML).join('')}
        </div>
      </fieldset>`;
  }).join('');
  syncCategoryButtons();
}

function chipHTML(item) {
  return `
    <label class="chip" data-name="${item.name}">
      <input type="checkbox" value="${item.id}" ${selected.has(item.id) ? 'checked' : ''} />
      <span class="chip-body"><span class="chip-emoji" aria-hidden="true">${item.emoji}</span>${item.name}</span>
    </label>`;
}

function syncCategoryButtons() {
  els.groups.querySelectorAll('[data-toggle-cat]').forEach((btn) => {
    const ids = INGREDIENTS.filter((i) => i.cat === btn.dataset.toggleCat).map((i) => i.id);
    btn.textContent = ids.every((id) => selected.has(id)) ? '전체 해제' : '전체 선택';
  });
}

function filterIngredients(query) {
  const q = query.trim();
  els.groups.querySelectorAll('.group').forEach((group) => {
    let visible = 0;
    group.querySelectorAll('.chip').forEach((chip) => {
      const show = !q || chip.dataset.name.includes(q);
      chip.hidden = !show;
      if (show) visible++;
    });
    group.hidden = visible === 0;
  });
}

/* ---------- 추천 로직 ---------- */
function matchRecipes() {
  const ready = [];
  const almost = [];

  for (const recipe of RECIPES) {
    const missing = recipe.need.filter((id) => !selected.has(id));
    const have = recipe.need.length - missing.length;
    const extraHave = recipe.extra.filter((id) => selected.has(id)).length;
    const result = { recipe, missing, have, extraHave };

    if (missing.length === 0) ready.push(result);
    // 가진 재료가 하나도 안 쓰이는 요리는 제외
    else if (missing.length <= ALMOST_LIMIT && have > 0) almost.push(result);
  }

  ready.sort((a, b) => b.extraHave - a.extraHave || a.recipe.time - b.recipe.time);
  almost.sort((a, b) => a.missing.length - b.missing.length || b.have - a.have);
  return { ready, almost };
}

function renderResults() {
  const { ready, almost } = matchRecipes();
  const nothingSelected = selected.size === 0;

  els.count.textContent = selected.size;
  els.reset.disabled = nothingSelected;
  els.empty.hidden = !nothingSelected;
  els.results.hidden = nothingSelected;

  els.readyCount.textContent = ready.length;
  els.almostCount.textContent = almost.length;
  els.readyList.innerHTML = ready.length
    ? ready.map(cardHTML).join('')
    : '<p class="none">아직 바로 만들 수 있는 요리가 없어요. 재료를 더 골라보세요.</p>';
  els.almostList.innerHTML = almost.length
    ? almost.map(cardHTML).join('')
    : '<p class="none">해당하는 요리가 없어요.</p>';

  els.mobileText.textContent = nothingSelected
    ? '재료를 골라주세요'
    : `재료 ${selected.size}개 · 바로 가능 ${ready.length}개`;
  els.mobileBar.disabled = nothingSelected;
}

function cardHTML({ recipe, missing }) {
  const missingText = missing.length
    ? `<p class="card-missing">부족: ${missing.map((id) => byId[id].name).join(', ')}</p>`
    : '';
  return `
    <li>
      <button type="button" class="card" data-recipe="${recipe.id}">
        <span class="card-emoji" aria-hidden="true">${recipe.emoji}</span>
        <span class="card-main">
          <span class="card-name">${recipe.name}</span>
          <span class="card-meta">⏱ ${recipe.time}분 · ${levelText(recipe.level)}</span>
          ${missingText}
        </span>
      </button>
    </li>`;
}

function levelText(level) {
  return ['', '쉬움', '보통', '손이 감'][level];
}

/* ---------- 레시피 상세 ---------- */
function openRecipe(id) {
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe) return;

  const ingredientList = (ids) => ids.map((iid) => {
    const has = selected.has(iid);
    return `<li class="${has ? 'has' : 'lack'}">${has ? '✓' : '✗'} ${byId[iid].emoji} ${byId[iid].name}</li>`;
  }).join('');

  els.dialogBody.innerHTML = `
    <div class="dialog-head">
      <span class="dialog-emoji" aria-hidden="true">${recipe.emoji}</span>
      <div>
        <h2 id="dialog-title">${recipe.name}</h2>
        <p class="card-meta">⏱ ${recipe.time}분 · ${levelText(recipe.level)}</p>
      </div>
    </div>
    <h3>필수 재료</h3>
    <ul class="ing-list">${ingredientList(recipe.need)}</ul>
    <h3>있으면 더 맛있어요</h3>
    <ul class="ing-list">${ingredientList(recipe.extra)}</ul>
    <h3>만드는 법</h3>
    <ol class="steps">${recipe.steps.map((s) => `<li>${s}</li>`).join('')}</ol>`;
  els.dialog.showModal();
}

/* ---------- 이벤트 ---------- */
els.groups.addEventListener('change', (e) => {
  if (e.target.type !== 'checkbox') return;
  if (e.target.checked) selected.add(e.target.value);
  else selected.delete(e.target.value);
  update();
});

els.groups.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-toggle-cat]');
  if (!btn) return;
  const ids = INGREDIENTS.filter((i) => i.cat === btn.dataset.toggleCat).map((i) => i.id);
  const allOn = ids.every((id) => selected.has(id));
  ids.forEach((id) => (allOn ? selected.delete(id) : selected.add(id)));
  els.groups.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.checked = selected.has(cb.value);
  });
  update();
});

els.search.addEventListener('input', () => filterIngredients(els.search.value));

els.reset.addEventListener('click', () => {
  selected.clear();
  els.groups.querySelectorAll('input[type="checkbox"]').forEach((cb) => (cb.checked = false));
  update();
});

document.addEventListener('click', (e) => {
  const card = e.target.closest('[data-recipe]');
  if (card) openRecipe(card.dataset.recipe);
});

els.dialog.addEventListener('click', (e) => {
  // 바깥(배경) 클릭 또는 닫기 버튼
  if (e.target === els.dialog || e.target.closest('[data-close]')) els.dialog.close();
});

els.mobileBar.addEventListener('click', () => {
  els.results.scrollIntoView({ behavior: 'smooth' });
});

function update() {
  saveSelected();
  syncCategoryButtons();
  renderResults();
}

renderIngredients();
renderResults();
