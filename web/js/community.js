// 모두의 레시피: 사용자가 직접 만든 레시피 목록 + 작성 · 수정 · 삭제
// 기본 레시피(data.js)와 따로 Supabase user_recipes 테이블에 저장되고, 로그인하지 않아도 볼 수 있습니다.
// 레시피 팝업 · 요리 모드 · 즐겨찾기 · 공유는 main.js의 것을 그대로 씁니다. (id가 'u:'로 시작)
// 공유 링크: /?u=<레시피 uuid>   목록 바로가기: /?view=community

const Community = (() => {
  const PAGE = 24;
  const NICK_KEY = 'fridge:nickname';
  const cm = { q: '', cuisine: 'all', mine: false, items: [], status: 'idle', error: '', done: false, loaded: false, seq: 0 };

  /* ================= 목록 ================= */
  async function fetchList(reset = true) {
    const seq = ++cm.seq; // 검색어를 빨리 바꿀 때 늦게 온 이전 응답은 버림
    if (reset) {
      cm.items = [];
      cm.done = false;
    }
    cm.status = 'loading';
    render();
    try {
      const rows = await Store.listUserRecipes({
        q: cm.q,
        cuisine: cm.cuisine,
        mine: cm.mine && Boolean(Store.user),
        offset: cm.items.length,
        limit: PAGE,
      });
      if (seq !== cm.seq) return;
      cm.items.push(...rememberUserRecipes(rows));
      cm.done = rows.length < PAGE;
      cm.status = 'idle';
    } catch (err) {
      if (seq !== cm.seq) return;
      cm.status = 'error';
      cm.error = err.message;
    }
    cm.loaded = true;
    render();
  }

  function render() {
    const scope = $('#cm-scope');
    scope.hidden = !Store.user;
    scope.innerHTML = [[false, '전체'], [true, '내가 만든']].map(([mine, label]) => `
      <button type="button" class="seg ${cm.mine === mine ? 'active' : ''}" data-cm-mine="${mine}" aria-pressed="${cm.mine === mine}">${label}</button>`).join('');

    $('#cm-cuisine').innerHTML = [{ id: 'all', name: '전체' }, ...CUISINES].map((c) => `
      <button type="button" class="seg ${cm.cuisine === c.id ? 'active' : ''}" data-cm-cuisine="${c.id}" aria-pressed="${cm.cuisine === c.id}">${c.name}</button>`).join('');

    const list = $('#cm-list');
    const more = $('#cm-more');
    more.hidden = cm.done || !cm.items.length || cm.status === 'error';
    more.disabled = cm.status === 'loading';
    list.setAttribute('aria-busy', String(cm.status === 'loading'));

    if (cm.status === 'loading' && !cm.items.length) {
      list.innerHTML = '<li class="skeleton skeleton-card"></li>'.repeat(6);
      return;
    }
    if (cm.status === 'error') {
      list.innerHTML = `
        <li class="empty cm-empty">
          <span class="empty-icon">${icon('warning-circle')}</span>
          <div>
            <h3>레시피를 불러오지 못했어요</h3>
            <p>${esc(cm.error || '잠시 후 다시 시도해 주세요.')}</p>
            <button type="button" class="btn btn-ghost" data-action="cm-retry">${icon('arrow-counter-clockwise')}다시 시도</button>
          </div>
        </li>`;
      return;
    }
    if (!cm.items.length) {
      const filtered = cm.q || cm.cuisine !== 'all';
      const [title, text] = filtered
        ? ['조건에 맞는 레시피가 없어요', '검색어나 요리 종류를 바꿔 보세요.']
        : cm.mine
          ? ['아직 만든 레시피가 없어요', '자취하며 자주 해 먹는 요리를 올려 보세요. 다른 사람도 보고 즐겨찾기할 수 있어요.']
          : ['아직 올라온 레시피가 없어요', '첫 번째 레시피의 주인공이 되어 보세요.'];
      list.innerHTML = `
        <li class="empty cm-empty">
          <span class="empty-icon">${icon('users-three')}</span>
          <div>
            <h3>${title}</h3>
            <p>${text}</p>
            ${filtered ? '' : `<button type="button" class="btn btn-primary" data-action="new-recipe">${icon('plus')}레시피 만들기</button>`}
          </div>
        </li>`;
      return;
    }
    list.innerHTML = cm.items.map((recipe, i) => cardHTML({ recipe }, i)).join('');
  }

  // 즐겨찾기 하트 · 내 레시피 표시만 다시 그림
  function repaint() {
    if (cm.loaded && cm.status !== 'loading') render();
  }

  let searchTimer;
  $('#cm-search').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      cm.q = e.target.value.trim();
      fetchList();
    }, 300);
  });

  $('#cm-cuisine').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-cm-cuisine]');
    if (!tab || tab.dataset.cmCuisine === cm.cuisine) return;
    cm.cuisine = tab.dataset.cmCuisine;
    fetchList();
  });

  $('#cm-scope').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-cm-mine]');
    if (!tab) return;
    const mine = tab.dataset.cmMine === 'true';
    if (mine === cm.mine) return;
    cm.mine = mine;
    fetchList();
  });

  $('#cm-more').addEventListener('click', () => fetchList(false));

  /* ================= 작성 · 수정 폼 ================= */
  const ed = {
    dialog: $('#editor-dialog'),
    form: $('#editor-form'),
    items: $('#ed-items'),
    steps: $('#ed-steps'),
    editing: null, // 고치는 중인 레시피 (새로 만들 때는 null)
    dirty: false,
  };

  const DEFAULT_ROW = {
    author_name: '',
    name: '',
    cuisine: 'korean',
    minutes: 15,
    level: 1,
    tools: ['pan'],
    base_servings: 1,
    kcal: null,
    items: [{}, {}, {}],
    steps: ['', '', ''],
    tip: '',
  };

  // 재료 이름 자동완성 (목록에 있는 이름을 고르면 냉장고 재료와 연결됨)
  $('#ing-names').innerHTML = [...new Set([...INGREDIENTS, ...Object.values(ALWAYS)].map((i) => i.name.replace(/\s*\(.*\)$/, '')))]
    .map((n) => `<option value="${esc(n)}"></option>`).join('');

  function itemRow(it = {}) {
    const unit = UNITS.includes(it.unit) ? it.unit : '밥숟가락';
    return `
      <li class="ed-row">
        <input class="ed-ing-name" type="text" list="ing-names" maxlength="30" placeholder="재료 이름" aria-label="재료 이름" value="${esc(it.name || '')}" />
        <input class="ed-qty" type="number" inputmode="decimal" min="0" max="99" step="0.25" aria-label="양" value="${unit === '약간' ? '' : it.qty ?? 1}" ${unit === '약간' ? 'disabled' : ''} />
        <select class="ed-unit" aria-label="단위">${UNITS.map((u) => `<option ${u === unit ? 'selected' : ''}>${u}</option>`).join('')}</select>
        <label class="ed-opt" title="없어도 되는 재료면 체크"><input type="checkbox" ${it.opt ? 'checked' : ''} />선택</label>
        <button type="button" class="btn-icon ed-remove" data-ed="remove" aria-label="이 재료 빼기">${icon('x')}</button>
      </li>`;
  }

  function stepRow(text = '') {
    return `
      <li class="ed-step">
        <textarea rows="2" maxlength="200" placeholder="예: 냄비에 물 2컵을 붓고 5분 끓인다.">${esc(text)}</textarea>
        <button type="button" class="btn-icon ed-remove" data-ed="remove" aria-label="이 단계 빼기">${icon('x')}</button>
      </li>`;
  }

  function renumber() {
    ed.steps.querySelectorAll('textarea').forEach((t, i) => t.setAttribute('aria-label', `${i + 1}단계`));
    ed.items.querySelectorAll('.ed-row').forEach((row, i) => row.querySelector('.ed-ing-name').setAttribute('aria-label', `${i + 1}번째 재료 이름`));
  }

  function fill(row) {
    const f = ed.form;
    const v = { ...DEFAULT_ROW, ...row };
    f.querySelector('#ed-name').value = v.name;
    f.querySelector('#ed-author').value = v.author_name || load(NICK_KEY, '');
    f.querySelector('#ed-minutes').value = v.minutes;
    f.querySelector('#ed-servings').value = v.base_servings;
    f.querySelector('#ed-kcal').value = v.kcal ?? '';
    f.querySelector('#ed-tip').value = v.tip || '';
    f.querySelectorAll('[name="ed-cuisine"]').forEach((r) => (r.checked = r.value === v.cuisine));
    f.querySelectorAll('[name="ed-level"]').forEach((r) => (r.checked = Number(r.value) === v.level));
    f.querySelectorAll('[name="ed-tool"]').forEach((c) => (c.checked = v.tools.includes(c.value)));
    ed.items.innerHTML = v.items.map(itemRow).join('');
    ed.steps.innerHTML = v.steps.map(stepRow).join('');
    renumber();
    $('#ed-msg').textContent = '';
    $('#editor-title').textContent = row ? '레시피 고치기' : '레시피 만들기';
    $('#ed-submit').textContent = row ? '저장하기' : '올리기';
    ed.dirty = false;
  }

  function openEditor(recipe = null) {
    if (!Store.user) {
      openAuth('레시피를 올리려면 로그인해 주세요. 보는 건 로그인 없이도 돼요.');
      return;
    }
    ed.editing = recipe;
    fill(recipe?.row);
    ed.dialog.showModal();
    ed.form.querySelector('.editor-body').scrollTop = 0;
    $('#ed-name').focus();
  }

  function closeEditor() {
    if (ed.dirty && !confirm('작성 중인 내용이 사라져요. 닫을까요?')) return;
    ed.dirty = false;
    ed.dialog.close();
  }

  // 검사에 걸리면 메시지를 보여주고 해당 칸으로 이동
  function fail(message, el) {
    $('#ed-msg').textContent = message;
    el?.focus();
    el?.scrollIntoView({ block: 'center' });
    return null;
  }

  function collect() {
    const f = ed.form;
    const name = f.querySelector('#ed-name').value.trim();
    const author = f.querySelector('#ed-author').value.trim();
    const minutes = Math.round(Number(f.querySelector('#ed-minutes').value));
    const kcalRaw = f.querySelector('#ed-kcal').value.trim();
    const kcal = kcalRaw === '' ? null : Math.round(Number(kcalRaw));
    const tools = [...f.querySelectorAll('[name="ed-tool"]:checked')].map((c) => c.value);

    if (!name) return fail('요리 이름을 적어 주세요.', f.querySelector('#ed-name'));
    if (!author) return fail('레시피에 보일 닉네임을 적어 주세요.', f.querySelector('#ed-author'));
    if (!(minutes >= 1 && minutes <= 240)) return fail('걸리는 시간은 1분에서 240분 사이로 적어 주세요.', f.querySelector('#ed-minutes'));
    if (kcal != null && !(kcal >= 0 && kcal <= 5000)) return fail('칼로리는 0에서 5000 사이로 적거나 비워 주세요.', f.querySelector('#ed-kcal'));
    if (!tools.length) return fail('쓰는 조리도구를 하나 이상 골라 주세요.', f.querySelector('[name="ed-tool"]'));

    const items = [];
    for (const row of ed.items.querySelectorAll('.ed-row')) {
      const nameEl = row.querySelector('.ed-ing-name');
      const qtyEl = row.querySelector('.ed-qty');
      const ingName = nameEl.value.trim();
      if (!ingName) continue;
      const unit = row.querySelector('.ed-unit').value;
      const qty = unit === '약간' ? 0 : Number(qtyEl.value);
      if (unit !== '약간' && !(qty > 0 && qty <= 99)) return fail(`${ingName}의 양을 적어 주세요. (예: 0.5, 1, 2)`, qtyEl);
      items.push({ name: ingName, ing: ING_BY_NAME[ingName] || null, qty, unit, opt: row.querySelector('.ed-opt input').checked });
    }
    if (!items.length) return fail('재료를 하나 이상 적어 주세요.', ed.items.querySelector('.ed-ing-name') || $('[data-ed="add-item"]'));
    if (items.length > 30) return fail('재료는 30개까지 적을 수 있어요.');

    const steps = [...ed.steps.querySelectorAll('textarea')].map((t) => t.value.trim().replace(/\s+/g, ' ')).filter(Boolean);
    if (!steps.length) return fail('만드는 법을 한 단계 이상 적어 주세요.', ed.steps.querySelector('textarea') || $('[data-ed="add-step"]'));
    if (steps.length > 20) return fail('만드는 법은 20단계까지 적을 수 있어요.');

    const levelEl = f.querySelector('[name="ed-level"]:checked');
    return {
      author_name: author,
      name,
      cuisine: f.querySelector('[name="ed-cuisine"]:checked')?.value || 'korean',
      minutes,
      level: Number(levelEl?.value) || 1,
      tools,
      base_servings: Number(f.querySelector('#ed-servings').value) || 1,
      kcal,
      items,
      steps,
      tip: f.querySelector('#ed-tip').value.trim() || null,
    };
  }

  ed.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fields = collect();
    if (!fields) return;
    const submit = $('#ed-submit');
    submit.disabled = true;
    $('#ed-msg').textContent = '';
    try {
      const row = await Store.saveUserRecipe(fields, ed.editing?.uuid);
      save(NICK_KEY, fields.author_name);
      const [r] = rememberUserRecipes([row]);
      const isNew = !ed.editing;
      ed.dirty = false;
      ed.dialog.close();
      toast(isNew ? `${r.name} 레시피를 올렸어요. 공유 버튼으로 친구에게 보내 보세요.` : '레시피를 고쳤어요.');
      if (state.view !== 'community') setView('community');
      fetchList();
      openRecipe(r.id, r.baseServings);
    } catch (err) {
      $('#ed-msg').textContent = err.message;
    } finally {
      submit.disabled = false;
    }
  });

  ed.form.addEventListener('input', () => (ed.dirty = true));

  ed.form.addEventListener('change', (e) => {
    // '약간'은 양을 적지 않음
    if (e.target.classList.contains('ed-unit')) {
      const qty = e.target.closest('.ed-row').querySelector('.ed-qty');
      qty.disabled = e.target.value === '약간';
      if (qty.disabled) qty.value = '';
      else if (!qty.value) qty.value = 1;
    }
  });

  ed.form.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ed]');
    if (!btn) return;
    switch (btn.dataset.ed) {
      case 'add-item':
        if (ed.items.children.length >= 30) return toast('재료는 30개까지 적을 수 있어요.');
        ed.items.insertAdjacentHTML('beforeend', itemRow());
        ed.items.lastElementChild.querySelector('input').focus();
        break;
      case 'add-step':
        if (ed.steps.children.length >= 20) return toast('만드는 법은 20단계까지 적을 수 있어요.');
        ed.steps.insertAdjacentHTML('beforeend', stepRow());
        ed.steps.lastElementChild.querySelector('textarea').focus();
        break;
      case 'remove': {
        const row = btn.closest('li');
        const list = row.parentElement;
        const next = row.nextElementSibling || row.previousElementSibling;
        row.remove();
        next?.querySelector('input, textarea')?.focus();
        if (!list.children.length) list.insertAdjacentHTML('beforeend', list === ed.items ? itemRow() : stepRow());
        ed.dirty = true;
        break;
      }
      case 'close':
        closeEditor();
        return;
    }
    renumber();
  });

  // Esc · 바깥 클릭으로 닫을 때도 작성 중이면 한 번 물어봄
  ed.dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeEditor();
  });
  ed.dialog.addEventListener('click', (e) => {
    if (e.target === ed.dialog) closeEditor();
  });

  /* ================= 삭제 ================= */
  async function remove(id) {
    const r = getRecipe(id);
    if (!r || !confirm(`${r.name} 레시피를 지울까요? 지우면 되돌릴 수 없어요.`)) return;
    try {
      await Store.deleteUserRecipe(r.uuid);
      if (state.favorites.has(id)) await Store.removeFavorite(id);
      state.userRecipes.delete(id);
      recipeDialog.close();
      toast('레시피를 지웠어요.');
      fetchList();
      await refreshFavorites();
    } catch (err) {
      toast(err.message);
    }
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    switch (el.dataset.action) {
      case 'new-recipe':
        openEditor();
        break;
      case 'edit-user-recipe':
        recipeDialog.close();
        openEditor(getRecipe(el.dataset.id));
        break;
      case 'delete-user-recipe':
        remove(el.dataset.id);
        break;
      case 'cm-retry':
        fetchList();
        break;
    }
  });

  /* ================= 공유 링크로 들어온 경우 ================= */
  async function openFromLink() {
    const params = new URLSearchParams(location.search);
    const uuid = params.get('u');
    if (params.get('view') === 'community' || uuid) setView('community');
    if (!uuid || !/^[\w-]{1,64}$/.test(uuid)) return;
    try {
      const [row] = await Store.getUserRecipes([uuid]);
      if (!row) {
        toast('레시피를 찾을 수 없어요. 만든 사람이 지웠을 수 있어요.');
        return;
      }
      const [r] = rememberUserRecipes([row]);
      openRecipe(r.id, params.get('servings') || r.baseServings);
      if (params.get('cook') === '1') openCook();
    } catch (err) {
      toast(err.message);
    }
  }

  Store.onAuthChange(() => {
    if (!Store.user) {
      cm.mine = false;
      if (ed.dialog.open) {
        ed.dirty = false;
        ed.dialog.close();
      }
    }
    if (cm.loaded) fetchList();
  });

  return {
    show() {
      if (!cm.loaded && cm.status !== 'loading') fetchList();
    },
    repaint,
    openFromLink,
  };
})();

Community.openFromLink();
