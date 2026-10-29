// 내 부엌: 요리 도장판(만든 요리 기록) · 장보기 목록 · 이번 주 식단 짜기
// 그리고 요리 찾기 화면의 "오늘 뭐 먹지?" 뽑기, 결과 이미지 공유, 재료 묶음으로 시작하기
// 장보기 · 식단은 이 브라우저(localStorage)에만, 요리 기록은 로그인하면 계정(Supabase cook_logs)에도 저장됩니다.
// main.js의 state · has · adapted · matchRecipes · openRecipe · onSelectionChange 등을 그대로 씁니다.

const Kitchen = (() => {
  const LS_LOG = 'fridge:cooklog';
  const LS_SHOP = 'fridge:shopping';
  const LS_PLAN = 'fridge:plan';
  const SAVE_PER_SERVING = 10000; // 배달 한 끼(약 1만 5천 원) − 장 본 재료비(약 5천 원)
  const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
  const PLAN_DAYS = { 3: ['월', '수', '금'], 5: ['월', '화', '수', '목', '금'], 7: ['월', '화', '수', '목', '금', '토', '일'] };
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const uid = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  // 빈 화면의 "재료 묶음으로 시작하기"
  const BUNDLES = [
    { name: '자취 기본템', emoji: '🍳', ings: ['egg', 'rice', 'kimchi', 'ramen'] },
    { name: '편의점 털이', emoji: '🏪', ings: ['spam', 'tuna', 'ramen', 'egg', 'cheese'] },
    { name: '채소 정리', emoji: '🥬', ings: ['onion', 'greenonion', 'potato', 'carrot', 'cabbage'] },
    { name: '고기 있는 날', emoji: '🥩', ings: ['pork', 'onion', 'garlic', 'greenonion', 'rice'] },
  ];

  const k = {
    log: load(LS_LOG, []), // [{ id, recipeId, name, servings, at }] 최신순
    shop: load(LS_SHOP, []), // [{ key, ing, name, done }]
    plan: load(LS_PLAN, null), // { n, items: [{ recipeId, name, missing }], buy, usedSel }
    month: startOfMonth(new Date()),
    planSize: load(LS_PLAN, null)?.n || 5,
  };

  /* ================= 날짜 도구 ================= */
  function startOfMonth(d) {
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }
  function dayKey(d) {
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }
  function sameMonth(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
  }

  /* ================= 요리 기록 · 도장판 ================= */
  // 로그인했으면 기록을 계정(Supabase cook_logs)에도 저장해, 브라우저 저장소가 지워지거나 기기가 바뀌어도 남게 함
  // 각 기록의 u: 주인 계정 id (비회원일 때 찍은 도장은 없음), synced: 계정에 올라갔는지
  const me = () => (Store.isDemo ? null : Store.user?.id || null);

  function upload(entries) {
    return Store.addCookLogs(entries).then((ok) => {
      if (!ok) return;
      entries.forEach((e) => (e.synced = true));
      save(LS_LOG, k.log);
    });
  }

  let syncing = null;
  function syncLog() {
    syncing = (syncing || Promise.resolve()).then(syncNow).catch(() => {
      /* 오프라인 등: 이 브라우저 기록은 그대로 두고 다음에 다시 맞춤 */
    });
    return syncing;
  }

  async function syncNow() {
    const id = me();
    if (!id) {
      // 로그아웃: 계정에 올라간 기록은 이 기기에서 치움 (비회원일 때 찍은 도장 · 아직 못 올린 도장은 남김)
      // load: 회원 탈퇴 때 "기록 남기기"로 바뀐 내용 반영
      k.log = load(LS_LOG, []).filter((e) => !e.synced);
      save(LS_LOG, k.log);
      render();
      return;
    }
    // 비회원일 때 찍은 도장 + 아직 못 올린 내 도장을 계정에 올림
    const pending = k.log.filter((e) => (!e.u || e.u === id) && !e.synced);
    pending.forEach((e) => (e.u = id));
    if (pending.length && !(await Store.addCookLogs(pending))) return; // 테이블이 없으면 이 브라우저 기록만 씀
    const rows = await Store.listCookLogs();
    if (!rows) return;
    const onServer = new Set(rows.map((x) => x.id));
    const inFlight = k.log.filter((e) => e.u === id && !e.synced && !onServer.has(e.id)); // 동기화 중에 새로 찍은 도장
    k.log = [...inFlight, ...rows.map((x) => ({ id: x.id, recipeId: x.recipe_id, name: x.name, servings: x.servings, at: x.cooked_at, u: id, synced: true }))];
    save(LS_LOG, k.log);
    render();
  }

  function recordCooked(recipeId, servings) {
    const r = getRecipe(recipeId);
    if (!r) return null;
    const entry = { id: uid(), recipeId, name: adapted(r).name, servings: clampServings(servings), at: new Date().toISOString(), u: me() };
    k.log = [entry, ...k.log].slice(0, 1000);
    save(LS_LOG, k.log);
    if (entry.u) upload([entry]).catch(() => {});
    k.month = startOfMonth(new Date());
    render();
    const n = k.log.filter((e) => sameMonth(new Date(e.at), new Date())).length;
    return n;
  }

  // 오늘(또는 어제)까지 며칠 연속으로 요리했는지
  function streak() {
    const days = new Set(k.log.map((e) => dayKey(new Date(e.at))));
    const d = new Date();
    if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
    let n = 0;
    while (days.has(dayKey(d))) {
      n += 1;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }

  function logHTML() {
    const now = new Date();
    const isThisMonth = sameMonth(k.month, now);
    const monthEntries = k.log.filter((e) => sameMonth(new Date(e.at), k.month));
    const servings = monthEntries.reduce((sum, e) => sum + (e.servings || 1), 0);
    const label = isThisMonth ? '이번 달' : `${k.month.getMonth() + 1}월`;
    const stamps = new Map();
    monthEntries.forEach((e) => {
      const d = new Date(e.at).getDate();
      stamps.set(d, [...(stamps.get(d) || []), e.name]);
    });

    const first = k.month.getDay();
    const days = new Date(k.month.getFullYear(), k.month.getMonth() + 1, 0).getDate();
    const cells = [
      ...DAY_NAMES.map((d) => `<li class="stamp-head" aria-hidden="true">${d}</li>`),
      ...Array.from({ length: first }, () => '<li class="stamp-cell is-blank" aria-hidden="true"></li>'),
      ...Array.from({ length: days }, (_, i) => {
        const day = i + 1;
        const names = stamps.get(day);
        const today = isThisMonth && day === now.getDate();
        const title = names ? `${day}일: ${names.join(', ')}` : `${day}일`;
        return `<li class="stamp-cell ${names ? 'is-stamped' : ''} ${today ? 'is-today' : ''}" title="${esc(title)}">
          <span class="stamp-day">${day}</span>
          ${names ? `<span class="stamp" aria-label="${esc(title)}">${icon('chef-hat')}${names.length > 1 ? `<b>${names.length}</b>` : ''}</span>` : ''}
        </li>`;
      }),
    ];

    const recent = k.log.slice(0, 6);
    return `
      <div class="panel-head">
        <h2 id="log-title">요리 도장판</h2>
        <div class="month-nav">
          <button type="button" class="btn-icon" data-kt="prev-month" aria-label="지난달">${icon('caret-left')}</button>
          <strong>${k.month.getFullYear()}년 ${k.month.getMonth() + 1}월</strong>
          <button type="button" class="btn-icon" data-kt="next-month" aria-label="다음 달" ${isThisMonth ? 'disabled' : ''}>${icon('caret-right')}</button>
        </div>
      </div>
      <dl class="stats">
        <div class="stat"><dt>${label} 집밥</dt><dd>${monthEntries.length}<small>번</small></dd></div>
        <div class="stat"><dt>아낀 배달비</dt><dd>${(servings * SAVE_PER_SERVING).toLocaleString()}<small>원</small></dd></div>
        <div class="stat"><dt>연속 요리</dt><dd>${streak()}<small>일</small></dd></div>
      </dl>
      <ol class="stamp-grid" aria-label="${label} 요리한 날">${cells.join('')}</ol>
      <p class="note">아낀 돈은 1인분에 1만 원(배달 한 끼 − 장 본 재료비)으로 계산한 대략적인 값이에요.</p>
      <h3 class="panel-sub">최근 기록</h3>
      ${recent.length ? `<ul class="log-list">${recent.map((e) => `
        <li>
          <button type="button" class="log-name" data-action="open-recipe" data-id="${esc(e.recipeId)}">${esc(e.name)}</button>
          <span class="log-meta">${new Date(e.at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })} · ${e.servings}인분</span>
          <button type="button" class="btn-icon btn-icon-sm" data-kt="remove-log" data-id="${esc(e.id)}" aria-label="${esc(e.name)} 기록 지우기">${icon('x')}</button>
        </li>`).join('')}</ul>`
        : `<p class="panel-empty">요리 모드에서 <b>완성</b>을 누르거나, 레시피의 <b>다 만들었어요</b>를 누르면 도장이 찍혀요.</p>`}`;
  }

  /* ================= 장보기 목록 ================= */
  function shopKey(ing, name) {
    return ing ? ing : `c:${name}`;
  }

  // 재료 id 목록 또는 { name } 목록을 담음. 이미 있는 건 건너뜀. 새로 담긴 개수를 돌려줌
  function addToShopping(entries) {
    let added = 0;
    for (const e of entries) {
      const ing = typeof e === 'string' ? e : e.ing || ING_BY_NAME[e.name] || null;
      const name = ing ? info(ing).name : String(e.name || '').trim().slice(0, 30);
      if (!name) continue;
      const key = shopKey(ing, name);
      const old = k.shop.find((s) => s.key === key);
      if (old) {
        if (old.done) {
          old.done = false;
          added += 1;
        }
        continue;
      }
      k.shop.push({ key, ing, name, done: false });
      added += 1;
    }
    save(LS_SHOP, k.shop);
    render();
    return added;
  }

  function updateShopBadge() {
    const left = k.shop.filter((s) => !s.done).length;
    $('#shop-count').textContent = left;
    $('#shop-count').hidden = left === 0;
  }

  function shopHTML() {
    const left = k.shop.filter((s) => !s.done).length;
    const bought = k.shop.filter((s) => s.done && s.ing).length;
    return `
      <div class="panel-head">
        <h2 id="shop-title">장보기 목록 ${k.shop.length ? `<span class="count muted">${left}</span>` : ''}</h2>
        ${k.shop.length ? `<button type="button" class="btn-link" data-kt="clear-shop">다 지우기</button>` : ''}
      </div>
      <form class="shop-add" data-kt-form="shop">
        <input type="text" list="ing-names" maxlength="30" placeholder="사야 할 재료 (예: 대파)" aria-label="장보기에 담을 재료" autocomplete="off" />
        <button type="submit" class="btn btn-ghost btn-sm">${icon('plus')}담기</button>
      </form>
      ${k.shop.length ? `
        <ul class="shop-list">${k.shop.map((s) => `
          <li class="${s.done ? 'is-done' : ''}">
            <label class="shop-check">
              <input type="checkbox" data-kt-check="${esc(s.key)}" ${s.done ? 'checked' : ''} />
              <span>${s.ing ? `<span aria-hidden="true">${info(s.ing).emoji}</span> ` : ''}${esc(s.name)}</span>
            </label>
            <button type="button" class="btn-icon btn-icon-sm" data-kt="remove-shop" data-id="${esc(s.key)}" aria-label="${esc(s.name)} 빼기">${icon('x')}</button>
          </li>`).join('')}
        </ul>
        <button type="button" class="btn btn-primary btn-sm btn-block" data-kt="stock-bought" ${bought ? '' : 'disabled'}>
          ${icon('basket')}산 재료 냉장고에 넣기${bought ? ` (${bought})` : ''}
        </button>
        <p class="note">산 재료에 체크하고 버튼을 누르면 내 냉장고에 담기고, 목록에서 빠져요.</p>`
        : `<p class="panel-empty">레시피에서 <b>부족한 재료 담기</b>를 누르거나, 식단을 짠 뒤 <b>장보기에 담기</b>를 누르면 여기에 모여요.</p>`}`;
  }

  /* ================= 이번 주 식단 ================= */
  const required = (r) => r.lines.filter((l) => !l.opt && !ALWAYS[l.id]).map((l) => l.id);

  // 냉장고 재료를 최대한 겹쳐 쓰고, 새로 살 재료는 적게 (살 재료끼리도 겹치게) 고르는 욕심쟁이 방식
  function buildPlan(n, randomness) {
    const sel = state.selected;
    const chosen = [];
    const buy = new Set();
    const used = new Set();
    for (let i = 0; i < n; i++) {
      let best = null;
      let bestScore = -Infinity;
      for (const r of RECIPES) {
        if (chosen.includes(r)) continue;
        const missing = required(r).filter((id) => !sel.has(id));
        if (sel.size && missing.length > 2) continue;
        const selLines = r.lines.filter((l) => sel.has(l.id)).map((l) => l.id);
        const fresh = selLines.filter((id) => !used.has(id)).length;
        const newBuy = missing.filter((id) => !buy.has(id)).length;
        const reuseBuy = missing.length - newBuy;
        const prev = chosen[chosen.length - 1];
        const repeatCuisine = prev && prev.cuisine === r.cuisine ? 1 : 0;
        const repeatDish = chosen.some((c) => dishIcon(c) === dishIcon(r)) ? 1 : 0;
        const score = fresh * 3 + selLines.length + reuseBuy * 1.5 - newBuy * 2.5 - repeatCuisine * 0.7 - repeatDish * 0.8 + Math.random() * randomness;
        if (score > bestScore) {
          bestScore = score;
          best = r;
        }
      }
      if (!best) break;
      chosen.push(best);
      required(best).filter((id) => !sel.has(id)).forEach((id) => buy.add(id));
      best.lines.filter((l) => sel.has(l.id)).forEach((l) => used.add(l.id));
    }
    k.plan = {
      n,
      fromFridge: sel.size > 0,
      items: chosen.map((r) => ({ recipeId: r.id, name: adapted(r).name, missing: required(r).filter((id) => !sel.has(id)) })),
      buy: [...buy],
      usedSel: [...used],
    };
    save(LS_PLAN, k.plan);
    render();
  }

  function planHTML() {
    const p = k.plan;
    const days = p ? PLAN_DAYS[p.n] || PLAN_DAYS[5] : [];
    const items = p ? p.items.filter((it) => RECIPE[it.recipeId]) : [];
    return `
      <div class="panel-head">
        <div>
          <h2 id="plan-title">이번 주 식단</h2>
          <p class="panel-desc">냉장고 재료를 최대한 겹쳐 쓰고, 새로 살 재료는 적게 골라 드려요.</p>
        </div>
        <div class="plan-controls">
          <div class="segmented" role="group" aria-label="끼니 수">
            ${[3, 5, 7].map((n) => `<button type="button" class="seg ${k.planSize === n ? 'active' : ''}" data-kt="plan-size" data-n="${n}" aria-pressed="${k.planSize === n}">${n}끼</button>`).join('')}
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-kt="build-plan">${icon(p ? 'arrows-clockwise' : 'calendar-check')}${p ? '다시 짜기' : '식단 짜기'}</button>
        </div>
      </div>
      ${!state.selected.size ? `<p class="plan-hint">${icon('info')}<span>요리 찾기에서 냉장고 재료를 고르면 그 재료 위주로 짜 드려요. 지금은 재료가 많이 겹치는 요리로 골라요.</span></p>` : ''}
      ${items.length ? `
        <ol class="plan-list">${items.map((it, i) => {
          const r = RECIPE[it.recipeId];
          return `
          <li>
            <span class="plan-day">${days[i] || i + 1}</span>
            <button type="button" class="plan-card" data-action="open-recipe" data-id="${r.id}">
              <span class="tile">${icon(dishIcon(r))}</span>
              <span class="plan-main">
                <strong>${esc(adapted(r).name)}</strong>
                <span class="plan-meta">${r.time}분 · ${levelText(r.level)} · ${kcalPerServing(r, has)}kcal</span>
                ${it.missing.length ? `<span class="plan-buy">${icon('shopping-cart-simple')}살 것: ${it.missing.map((id) => info(id).name).join(', ')}</span>` : `<span class="plan-ok">${icon('check')}지금 재료로 바로</span>`}
              </span>
            </button>
          </li>`;
        }).join('')}</ol>
        <div class="plan-summary">
          ${p.usedSel.length ? `<p><b>쓰는 내 재료</b> ${p.usedSel.map((id) => info(id).name).join(', ')}</p>` : ''}
          <p><b>새로 살 재료</b> ${p.buy.length ? p.buy.map((id) => info(id).name).join(', ') : '없어요. 지금 냉장고로 충분해요!'}</p>
          ${p.buy.length ? `<button type="button" class="btn btn-ghost btn-sm" data-kt="plan-to-shop">${icon('shopping-cart-simple')}살 재료 장보기에 담기</button>` : ''}
        </div>`
        : `<p class="panel-empty">끼니 수를 고르고 <b>식단 짜기</b>를 눌러 보세요.</p>`}`;
  }

  /* ================= 그리기 ================= */
  function render() {
    updateShopBadge();
    if (state.view !== 'kitchen') return;
    $('#kt-log').innerHTML = logHTML();
    $('#kt-shop').innerHTML = shopHTML();
    $('#kt-plan').innerHTML = planHTML();
  }

  $('#view-kitchen').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-kt]');
    if (!btn) return;
    switch (btn.dataset.kt) {
      case 'prev-month':
      case 'next-month':
        k.month = new Date(k.month.getFullYear(), k.month.getMonth() + (btn.dataset.kt === 'prev-month' ? -1 : 1), 1);
        if (k.month > new Date()) k.month = startOfMonth(new Date());
        break;
      case 'remove-log':
        const gone = k.log.find((x) => x.id === btn.dataset.id);
        k.log = k.log.filter((x) => x !== gone);
        save(LS_LOG, k.log);
        if (gone?.synced) Store.removeCookLog(gone.id).catch(() => {});
        break;
      case 'remove-shop':
        k.shop = k.shop.filter((s) => s.key !== btn.dataset.id);
        save(LS_SHOP, k.shop);
        break;
      case 'clear-shop':
        if (!confirm('장보기 목록을 모두 지울까요?')) return;
        k.shop = [];
        save(LS_SHOP, k.shop);
        break;
      case 'stock-bought': {
        const bought = k.shop.filter((s) => s.done && s.ing);
        bought.forEach((s) => state.selected.add(s.ing));
        k.shop = k.shop.filter((s) => !(s.done && s.ing));
        save(LS_SHOP, k.shop);
        onSelectionChange();
        toast(`${withJosa(bought.map((s) => s.name).join(', '), '을/를')} 냉장고에 넣었어요.`);
        break;
      }
      case 'plan-size':
        k.planSize = Number(btn.dataset.n);
        break;
      case 'build-plan':
        buildPlan(k.planSize, k.plan ? 4 : 0.6);
        return;
      case 'plan-to-shop': {
        const n = addToShopping(k.plan.buy);
        toast(n ? `${n}개 재료를 장보기에 담았어요.` : '이미 장보기 목록에 있어요.');
        return;
      }
    }
    render();
  });

  $('#view-kitchen').addEventListener('change', (e) => {
    const key = e.target.dataset.ktCheck;
    if (!key) return;
    const item = k.shop.find((s) => s.key === key);
    if (item) item.done = e.target.checked;
    save(LS_SHOP, k.shop);
    render();
  });

  $('#view-kitchen').addEventListener('submit', (e) => {
    if (!e.target.matches('[data-kt-form="shop"]')) return;
    e.preventDefault();
    const input = e.target.querySelector('input');
    const name = input.value.trim();
    if (!name) return input.focus();
    const n = addToShopping([{ name }]);
    if (!n) toast('이미 장보기 목록에 있어요.');
    $('#kt-shop input[type="text"]')?.focus();
  });

  /* ================= 오늘 뭐 먹지? (뽑기) ================= */
  const pickDialog = $('#pick-dialog');
  let pickTimer = null;

  function pickPool() {
    if (!state.selected.size) return { list: RECIPES.map((recipe) => ({ recipe, missing: [] })), why: () => '냉장고 재료를 고르지 않아서 전체 요리 중에서 뽑았어요.' };
    const all = matchRecipes();
    const ready = all.ready.filter((x) => passFilters(x.recipe));
    if (ready.length) return { list: ready, why: () => '지금 냉장고 재료로 바로 만들 수 있어요.' };
    const almost = all.almost.filter((x) => passFilters(x.recipe));
    if (almost.length) return { list: almost, why: (x) => `${x.missing.map((id) => info(id).name).join(', ')}만 더 있으면 돼요.` };
    return { list: RECIPES.map((recipe) => ({ recipe, missing: [] })), why: () => '지금 재료로 맞는 요리가 없어서 전체 요리 중에서 뽑았어요.' };
  }

  function pickRandom() {
    clearTimeout(pickTimer);
    const { list, why } = pickPool();
    const choice = list[Math.floor(Math.random() * list.length)];
    const body = $('#pick-body');
    if (!pickDialog.open) pickDialog.showModal();

    const finish = () => {
      const r = choice.recipe;
      body.innerHTML = `
        <div class="pick-result">
          <span class="tile tile-lg">${icon(dishIcon(r))}</span>
          <h2 id="pick-title" class="pick-name" aria-live="polite">${esc(adapted(r).name)}</h2>
          ${metaHTML(r, recipeKcal(r))}
          <p class="pick-why">${esc(why(choice))}</p>
          <div class="pick-actions">
            <button type="button" class="btn btn-ghost" data-pick="again">${icon('arrows-clockwise')}다시 뽑기</button>
            <button type="button" class="btn btn-primary" data-pick="open" data-id="${r.id}">${icon('book-open-text')}레시피 보기</button>
          </div>
        </div>`;
      body.querySelector('[data-pick="open"]').focus();
    };

    if (reduceMotion() || list.length < 2) return finish();
    // 슬롯머신처럼 이름이 빠르게 바뀌다가 점점 느려지며 멈춤
    body.innerHTML = `<div class="pick-reel" aria-hidden="true"><span></span></div><h2 id="pick-title" class="visually-hidden">뽑는 중</h2>`;
    const slot = body.querySelector('.pick-reel span');
    let tick = 0;
    const TICKS = 12;
    const spin = () => {
      const x = tick === TICKS - 1 ? choice : list[Math.floor(Math.random() * list.length)];
      slot.textContent = adapted(x.recipe).name;
      slot.classList.remove('roll');
      void slot.offsetWidth; // 애니메이션 다시 시작
      slot.classList.add('roll');
      tick += 1;
      if (tick < TICKS) pickTimer = setTimeout(spin, 40 + tick * tick * 1.2);
      else pickTimer = setTimeout(finish, 350);
    };
    spin();
  }

  pickDialog.addEventListener('click', (e) => {
    if (e.target === pickDialog || e.target.closest('[data-close]')) return pickDialog.close();
    const btn = e.target.closest('[data-pick]');
    if (!btn) return;
    if (btn.dataset.pick === 'again') pickRandom();
    if (btn.dataset.pick === 'open') {
      pickDialog.close();
      openRecipe(btn.dataset.id);
    }
  });
  pickDialog.addEventListener('close', () => clearTimeout(pickTimer));

  /* ================= 결과 이미지로 공유 ================= */
  const shareDialog = $('#share-dialog');
  let shareBlob = null;

  function updateShareButton() {
    const btn = $('#share-image-btn');
    if (!btn) return;
    const all = state.selected.size ? matchRecipes() : { ready: [], almost: [] };
    btn.hidden = !(all.ready.length + all.almost.length);
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function fitText(ctx, text, max) {
    if (ctx.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t}…`;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  async function drawShareImage() {
    const W = 1080;
    const H = 1350;
    const P = 84;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const font = cssVar('--font') || 'sans-serif';
    await Promise.all([700, 600].map((w) => document.fonts?.load(`${w} 40px ${font}`).catch(() => null)));
    const c = { bg: cssVar('--bg'), surface: cssVar('--surface'), line: cssVar('--line'), text: cssVar('--text'), sub: cssVar('--text-sub'), accent: cssVar('--accent'), onAccent: cssVar('--on-accent'), soft: cssVar('--accent-soft'), warn: cssVar('--warn') };
    const f = (weight, size) => `${weight} ${size}px ${font}`;

    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, W, H);

    // 머리말
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = c.accent;
    ctx.font = f(700, 32);
    ctx.fillText('냉장고 퍼먹기', P, P + 30);
    ctx.fillStyle = c.text;
    ctx.font = f(760, 70);
    ctx.fillText('내 냉장고로', P, P + 140);
    ctx.fillText('만들 수 있는 요리', P, P + 226);

    // 고른 재료 칩 (최대 2줄)
    const ings = INGREDIENTS.filter((i) => state.selected.has(i.id));
    ctx.font = f(600, 30);
    let x = P;
    let y = P + 290;
    let row = 0;
    let shown = 0;
    for (const ing of ings) {
      const label = `${ing.emoji} ${ing.name.replace(/\s*\(.*\)$/, '')}`;
      const w = ctx.measureText(label).width + 44;
      if (x + w > W - P) {
        row += 1;
        x = P;
        y += 76;
      }
      if (row > 1) break;
      roundRect(ctx, x, y, w, 60, 30);
      ctx.fillStyle = c.soft;
      ctx.fill();
      ctx.fillStyle = c.text;
      ctx.fillText(label, x + 22, y + 41);
      x += w + 12;
      shown += 1;
    }
    if (shown < ings.length) {
      ctx.fillStyle = c.sub;
      ctx.fillText(`외 ${ings.length - shown}개`, x + 6, y + 41);
    }

    // 추천 요리 3개 (바로 만들 수 있는 것부터)
    const all = matchRecipes();
    const top = [...all.ready, ...all.almost].slice(0, 3);
    y += 130;
    ctx.fillStyle = c.sub;
    ctx.font = f(650, 32);
    ctx.fillText(all.ready.length ? `지금 바로 만들 수 있는 요리 ${all.ready.length}가지` : '재료 1~2개만 더 있으면', P, y);
    y += 30;
    top.forEach((x2, i) => {
      const r = x2.recipe;
      const top2 = y + i * 206;
      roundRect(ctx, P, top2, W - P * 2, 186, 32);
      ctx.fillStyle = c.surface;
      ctx.fill();
      ctx.strokeStyle = c.line;
      ctx.lineWidth = 2;
      ctx.stroke();
      // 순위 동그라미
      ctx.beginPath();
      ctx.arc(P + 74, top2 + 93, 38, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? c.accent : c.soft;
      ctx.fill();
      ctx.fillStyle = i === 0 ? c.onAccent : c.accent;
      ctx.font = f(760, 38);
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), P + 74, top2 + 107);
      ctx.textAlign = 'left';
      ctx.fillStyle = c.text;
      ctx.font = f(740, 46);
      ctx.fillText(fitText(ctx, adapted(r).name, W - P * 2 - 180), P + 144, top2 + 82);
      ctx.font = f(550, 30);
      if (x2.missing.length) {
        ctx.fillStyle = c.warn;
        ctx.fillText(fitText(ctx, `${x2.missing.map((id) => info(id).name).join(', ')}만 더 있으면`, W - P * 2 - 180), P + 144, top2 + 132);
      } else {
        ctx.fillStyle = c.sub;
        ctx.fillText(`${r.time}분 · ${levelText(r.level)} · ${recipeKcal(r)}kcal`, P + 144, top2 + 132);
      }
    });

    // 꼬리말
    ctx.fillStyle = c.accent;
    ctx.font = f(700, 34);
    ctx.fillText('www.refrirecipe.kr', P, H - P);
    ctx.fillStyle = c.sub;
    ctx.font = f(550, 28);
    ctx.textAlign = 'right';
    ctx.fillText('냉장고 재료만 고르면 오늘 한 끼 추천', W - P, H - P);
    ctx.textAlign = 'left';

    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  }

  async function openShareImage() {
    const btn = $('#share-image-btn');
    btn.disabled = true;
    try {
      shareBlob = await drawShareImage();
      const url = URL.createObjectURL(shareBlob);
      $('#share-preview').innerHTML = `<img src="${url}" alt="내 냉장고 재료와 만들 수 있는 요리 순위가 담긴 이미지" />`;
      shareDialog.showModal();
    } catch {
      toast('이미지를 만들지 못했어요. 다시 시도해 주세요.');
    } finally {
      btn.disabled = false;
    }
  }

  function shareFile() {
    return new File([shareBlob], '냉장고퍼먹기-내냉장고.png', { type: 'image/png' });
  }

  function saveImage() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(shareBlob);
    a.download = shareFile().name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function sendImage() {
    const file = shareFile();
    const data = { files: [file], title: '내 냉장고로 만들 수 있는 요리', text: '냉장고 재료로 오늘 한 끼 골라 봤어요 🍳 www.refrirecipe.kr' };
    if (navigator.canShare?.(data)) {
      try {
        await navigator.share(data);
      } catch (err) {
        if (err.name !== 'AbortError') toast('공유하지 못했어요. 이미지를 저장해서 올려 주세요.');
      }
      return;
    }
    saveImage();
    toast('이 브라우저는 바로 공유가 안 돼서 이미지를 저장했어요. 인스타나 카톡에 올려 보세요.');
  }

  shareDialog.addEventListener('click', (e) => {
    if (e.target === shareDialog || e.target.closest('[data-close]')) shareDialog.close();
  });
  shareDialog.addEventListener('close', () => {
    const img = $('#share-preview img');
    if (img) URL.revokeObjectURL(img.src);
  });

  /* ================= 재료 묶음으로 시작하기 ================= */
  function renderBundles() {
    $('#quick-bundles').innerHTML = BUNDLES.map((b, i) => `
      <li>
        <button type="button" class="bundle" data-action="add-bundle" data-i="${i}">
          <span class="bundle-emoji" aria-hidden="true">${b.emoji}</span>
          <span class="bundle-main">
            <strong>${b.name}</strong>
            <span>${b.ings.map((id) => ING[id].name.replace(/\s*\(.*\)$/, '')).join(', ')}</span>
          </span>
          ${icon('plus')}
        </button>
      </li>`).join('');
  }

  /* ================= 레시피 팝업 · 요리 찾기에서 오는 동작 ================= */
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    switch (el.dataset.action) {
      case 'pick-random':
        pickRandom();
        break;
      case 'share-image':
        openShareImage();
        break;
      case 'share-save':
        saveImage();
        break;
      case 'share-send':
        sendImage();
        break;
      case 'add-bundle': {
        const b = BUNDLES[Number(el.dataset.i)];
        b.ings.forEach((id) => state.selected.add(id));
        onSelectionChange();
        toast(`${b.name} 재료를 담았어요. 없는 재료는 위에서 빼 주세요.`);
        break;
      }
      case 'mark-cooked': {
        const { id, servings } = state.dialog;
        const n = recordCooked(id, servings);
        if (n) toast(`도장 쾅! 이번 달 ${n}번째 집밥이에요.`);
        if (!getRecipe(id)?.ai && typeof Community !== 'undefined') Community.promptReview?.();
        break;
      }
      case 'shop-missing': {
        const r = getRecipe(state.dialog.id);
        const lack = r.lines.filter((l) => !l.opt && l.id && !ALWAYS[l.id] && !owns(r, l)).map((l) => l.id);
        const n = addToShopping(lack);
        toast(n ? `${withJosa(lack.map((id) => info(id).name).join(', '), '을/를')} 장보기에 담았어요.` : '이미 장보기 목록에 있어요.');
        break;
      }
    }
  });

  // /?view=kitchen 으로 바로 열기
  if (new URLSearchParams(location.search).get('view') === 'kitchen') setView('kitchen');
  renderBundles();
  render();
  updateShareButton();
  Store.ready.then(syncLog);
  Store.onAuthChange(syncLog);

  return {
    show: render,
    onSelection: updateShareButton,
    recordCooked,
  };
})();
