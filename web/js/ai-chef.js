// AI 셰프: 재료를 고르거나 적으면 서버(/api/chef → Gemini)가 레시피를 새로 만들어 줌
// 받은 레시피는 사용자 레시피와 같은 모양(id 'ai:…')으로 바꿔 레시피 팝업 · 요리 모드를 그대로 씁니다.
// 토큰을 아끼려고 같은 재료 조합은 이 브라우저에 저장해 두고 다시 묻지 않습니다.

const AiChef = (() => {
  const ENDPOINT = '/api/chef';
  const CACHE_KEY = 'fridge:ai-cache';
  const CACHE_MAX = 20;
  const MAX_ING = 15;
  const POPULAR = ['egg', 'rice', 'kimchi', 'onion', 'greenonion', 'tofu', 'ramen', 'tuna', 'spam', 'potato', 'pork', 'tomato', 'cheese', 'mushroom', 'chicken', 'sausage'];
  const TABS = [{ id: 'popular', name: '자주 쓰는' }, ...CATEGORIES];
  const ai = { ings: [], results: [], busy: false, n: 0, cat: 'popular' };

  const input = $('#ai-input');
  const tags = $('#ai-tags');
  const grid = $('#ai-grid');
  const cats = $('#ai-cats');
  const msg = $('#ai-msg');
  const submit = $('#ai-submit');
  const out = $('#ai-result');

  // "김 (김밥김, 구운김)" → "김". AI에게 보내는 이름이자 고른 재료의 기준
  const short = (i) => i.name.replace(/\s*\(.*\)$/, '');

  /* ---------- 고른 재료 ---------- */
  function addIngs(names) {
    let added = 0;
    for (const raw of names) {
      const name = raw.replace(/\s+/g, ' ').trim().slice(0, 20);
      if (!name || ai.ings.includes(name)) continue;
      if (ai.ings.length >= MAX_ING) {
        msg.textContent = `재료는 ${MAX_ING}개까지 고를 수 있어요.`;
        break;
      }
      ai.ings.push(name);
      added++;
    }
    if (added) changed();
  }

  function toggle(name) {
    if (ai.ings.includes(name)) {
      ai.ings = ai.ings.filter((n) => n !== name);
      msg.textContent = '';
      changed();
    } else addIngs([name]);
  }

  // 재료가 바뀌면 이전 추천은 지움 (다른 조합이므로)
  function changed() {
    ai.results = [];
    render();
    renderResult();
  }

  function render() {
    renderBasket();
    renderPicker();
  }

  function renderBasket() {
    tags.innerHTML = ai.ings.map((name) => {
      const emoji = info(ING_BY_NAME[name])?.emoji;
      return `
        <li class="ai-tag">
          ${emoji ? `<span aria-hidden="true">${emoji}</span>` : ''}${esc(name)}
          <button type="button" class="tag-x" data-ai="remove" data-name="${esc(name)}" aria-label="${esc(name)} 빼기">${icon('x')}</button>
        </li>`;
    }).join('');
    tags.hidden = !ai.ings.length;
    $('#ai-empty').hidden = ai.ings.length > 0;
    $('#ai-count').textContent = ai.ings.length;
    $('[data-ai="clear"]').disabled = !ai.ings.length;
  }

  // 왼쪽: 종류 탭 + 재료 버튼. 검색어가 있으면 모든 종류에서 찾고, 없는 재료는 "직접 담기"
  function renderPicker() {
    const q = input.value.trim();
    cats.innerHTML = TABS.map((t) => {
      const n = t.id === 'popular' ? 0 : INGREDIENTS.filter((i) => i.cat === t.id && ai.ings.includes(short(i))).length;
      const active = !q && t.id === ai.cat;
      return `<button type="button" class="ai-cat ${active ? 'active' : ''}" data-ai-cat="${t.id}" aria-pressed="${active}">${t.name}${n ? `<span class="ai-cat-n">${n}</span>` : ''}</button>`;
    }).join('');

    const list = q
      ? INGREDIENTS.filter((i) => nameMatches(i.name, q))
      : ai.cat === 'popular' ? POPULAR.map((id) => ING[id]).filter(Boolean) : INGREDIENTS.filter((i) => i.cat === ai.cat);
    const exact = list.some((i) => nameKey(short(i)) === nameKey(q));
    grid.innerHTML = `
      ${list.map((i) => {
        const name = short(i);
        const on = ai.ings.includes(name);
        return `<button type="button" class="ai-ing ${on ? 'on' : ''}" data-ai="toggle" data-name="${esc(name)}" aria-pressed="${on}" title="${esc(i.name)}"><span class="ai-ing-emoji" aria-hidden="true">${i.emoji}</span>${esc(name)}</button>`;
      }).join('')}
      ${q && !exact ? `<button type="button" class="ai-ing ai-ing--add" data-ai="add-typed">${icon('plus')}${esc(q)} 직접 담기</button>` : ''}
      ${q && !list.length ? '<p class="ai-grid-note">목록에 없는 재료예요. 그대로 담아도 셰프가 알아서 써요.</p>' : ''}`;
  }

  // 입력칸의 글자를 담기 (쉼표로 여러 개). 목록 이름과 같으면 그 재료로
  function flushInput() {
    const parts = input.value.split(/[,，、\n]/);
    input.value = '';
    addIngs(parts);
    renderPicker();
  }

  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return; // 한글 조합 중 Enter는 무시
    const q = input.value.trim();
    if (e.key === 'Enter' && q) {
      e.preventDefault();
      // 검색 결과가 하나뿐이면 그 재료를, 아니면 적은 그대로 담음
      const hits = INGREDIENTS.filter((i) => nameMatches(i.name, q));
      const exact = hits.find((i) => nameKey(short(i)) === nameKey(q));
      const pick = exact || (hits.length === 1 ? hits[0] : null);
      input.value = '';
      if (pick) addIngs([short(pick)]);
      else addIngs([q]);
      renderPicker();
    } else if (e.key === 'Backspace' && !input.value && ai.ings.length) {
      ai.ings.pop();
      changed();
    }
  });

  input.addEventListener('input', () => {
    msg.textContent = '';
    if (/[,，、]/.test(input.value)) flushInput();
    else renderPicker();
  });

  cats.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-ai-cat]');
    if (!tab) return;
    ai.cat = tab.dataset.aiCat;
    input.value = '';
    renderPicker();
  });

  /* ---------- 캐시 ---------- */
  const keyOf = (exclude) => `${[...ai.ings].sort().join(',')}|${[...exclude].sort().join(',')}`;

  function cacheGet(key) {
    return load(CACHE_KEY, {})[key] || null;
  }

  function cacheSet(key, recipe) {
    const all = load(CACHE_KEY, {});
    delete all[key];
    all[key] = recipe;
    const keys = Object.keys(all);
    keys.slice(0, Math.max(0, keys.length - CACHE_MAX)).forEach((k) => delete all[k]);
    save(CACHE_KEY, all);
  }

  /* ---------- 요청 ---------- */
  async function ask(exclude = []) {
    if (location.protocol === 'file:') {
      msg.textContent = 'AI 셰프는 npm run dev로 연 사이트나 배포된 사이트에서 동작해요.';
      return;
    }
    const key = keyOf(exclude);
    const cached = cacheGet(key);
    if (cached) return cached;

    // 로그인했으면 토큰을 함께 보내 회원 한도(하루 더 많이)로 셈
    const token = await Store.accessToken().catch(() => null);
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ ingredients: ai.ings, exclude }),
    });
    const data = await res.json().catch(() => ({}));
    if (data.usage) showQuota(data.usage);
    if (!res.ok || !data.recipe) {
      const err = new Error(data.error || 'AI 셰프와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
      err.guestLimit = data.quota === 'self' && data.usage && !data.usage.member;
      throw err;
    }
    cacheSet(key, data.recipe);
    return data.recipe;
  }

  // 오늘 남은 횟수
  function showQuota({ used, limit, member }) {
    const box = $('#ai-quota');
    const left = Math.max(0, limit - used);
    box.hidden = false;
    box.innerHTML = `${icon('ticket')}오늘 ${member ? '' : '비회원 '}${limit}번 중 <b>${left}번</b> 남았어요${!member && left <= 3 ? ' · <button type="button" class="btn-link" data-action="login">로그인하면 더 많이</button>' : ''}`;
  }

  // 서버가 준 레시피 → 앱의 레시피 객체 (화면에 넣을 때는 recipe-core가 이스케이프)
  function toRecipe(raw) {
    const n = ++ai.n;
    const row = {
      ...raw,
      id: `ai-${n}`,
      user_id: null,
      author_name: 'AI 셰프',
      base_servings: 1,
      items: raw.items.map((it) => ({ ...it, ing: ING_BY_NAME[it.name] || null })),
    };
    const r = userRecipeFromRow(row);
    r.id = `ai:${Date.now().toString(36)}${n}`;
    r.ai = true;
    r.cuisineName = raw.cuisine_name;
    r.raw = raw;
    // AI 셰프에게 준 재료는 레시피에서 "있음"으로 표시 (내 냉장고에 없어도)
    r.given = new Set([...ai.ings, ...ai.ings.map((n) => ING_BY_NAME[n]).filter(Boolean)]);
    state.userRecipes.set(r.id, r);
    return r;
  }

  async function run(more = false) {
    if (ai.busy) return;
    flushInput();
    if (!ai.ings.length) {
      msg.textContent = '재료를 하나 이상 적어 주세요.';
      input.focus();
      return;
    }
    ai.busy = true;
    msg.textContent = '';
    renderResult(true);
    try {
      const exclude = more ? ai.results.map((r) => r.name).slice(0, 5) : [];
      const raw = await ask(exclude);
      if (!raw) return;
      const r = toRecipe(raw);
      ai.results = more ? [r, ...ai.results].slice(0, 6) : [r];
      openRecipe(r.id, state.servings);
    } catch (err) {
      msg.textContent = err.message;
    } finally {
      ai.busy = false;
      renderResult();
    }
  }

  function renderResult(loading = false) {
    submit.disabled = loading;
    submit.innerHTML = loading ? `${icon('spinner-gap', 'spin')}셰프가 고민 중이에요` : `${icon('sparkle')}레시피 받기`;
    if (!ai.results.length && !loading) {
      out.innerHTML = '';
      return;
    }
    out.innerHTML = `
      <ul class="cards">
        ${loading ? '<li class="skeleton skeleton-card" aria-label="레시피를 만드는 중"></li>' : ''}
        ${ai.results.map((recipe, i) => cardHTML({ recipe }, i)).join('')}
      </ul>
      ${ai.results.length && !loading ? `
        <div class="ai-more">
          <button type="button" class="btn btn-ghost btn-sm" data-ai="more">${icon('arrows-clockwise')}같은 재료로 다른 요리</button>
          <span class="ai-note">AI가 만든 레시피라 간과 익힘은 맛보며 조절해 주세요.</span>
        </div>` : ''}`;
  }

  /* ---------- 이벤트 ---------- */
  $('#ai-form').addEventListener('submit', (e) => {
    e.preventDefault();
    run(false);
  });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-ai], [data-action="ai-save"]');
    if (!el) return;
    if (el.dataset.action === 'ai-save') return saveAsMine(state.dialog?.id);
    switch (el.dataset.ai) {
      case 'toggle':
      case 'remove':
        toggle(el.dataset.name);
        break;
      case 'add-typed':
        flushInput();
        input.focus();
        break;
      case 'clear':
        ai.ings = [];
        msg.textContent = '';
        changed();
        break;
      case 'from-fridge': {
        const names = INGREDIENTS.filter((i) => state.selected.has(i.id)).map(short);
        if (!names.length) {
          msg.textContent = '내 냉장고에서 고른 재료가 없어요. 위에서 먼저 골라 주세요.';
          return;
        }
        addIngs(names);
        break;
      }
      case 'more':
        run(true);
        break;
    }
  });

  // AI 레시피를 내 이름으로 고쳐서 모두의 레시피에 올리기 (작성 폼을 미리 채움)
  function saveAsMine(id) {
    const r = getRecipe(id);
    if (!r?.ai || typeof Community === 'undefined') return;
    const raw = r.raw;
    recipeDialog.close();
    Community.openEditor(null, {
      name: raw.name,
      cuisine: CUISINE[raw.cuisine] ? raw.cuisine : 'korean',
      minutes: raw.minutes,
      level: raw.level,
      tools: raw.tools,
      base_servings: 1,
      kcal: raw.kcal,
      items: raw.items,
      steps: raw.steps,
      tip: raw.tip,
    });
  }

  render();
  return { addIngs };
})();
