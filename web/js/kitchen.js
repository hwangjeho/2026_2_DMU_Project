const Kitchen = (() => {
  const LS_LOG = 'fridge:cooklog';
  const LS_SHOP = 'fridge:shopping';
  const LS_PLAN = 'fridge:plan';
  const SAVE_PER_SERVING = 10000;
  const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const uid = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const BUNDLES = [
    { name: '자취 기본템', emoji: '🍳', ings: ['egg', 'rice', 'kimchi', 'ramen'] },
    { name: '편의점 털이', emoji: '🏪', ings: ['spam', 'tuna', 'ramen', 'egg', 'cheese'] },
    { name: '채소 정리', emoji: '🥬', ings: ['onion', 'greenonion', 'potato', 'carrot', 'cabbage'] },
    { name: '고기 있는 날', emoji: '🥩', ings: ['pork', 'onion', 'garlic', 'greenonion', 'rice'] },
  ];

  const k = {
    log: load(LS_LOG, []),
    shop: load(LS_SHOP, []),
    plan: load(LS_PLAN, null)?.v === 2 ? load(LS_PLAN, null) : null,
    month: startOfMonth(new Date()),
    planBusy: false,
    planError: '',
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

  /* ================= 요리 기록, 도장판 ================= */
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
    });
    return syncing;
  }

  async function syncNow() {
    const id = me();
    if (!id) {
      k.log = load(LS_LOG, []).filter((e) => !e.synced);
      save(LS_LOG, k.log);
      render();
      return;
    }
    const pending = k.log.filter((e) => (!e.u || e.u === id) && !e.synced);
    pending.forEach((e) => (e.u = id));
    if (pending.length && !(await Store.addCookLogs(pending))) return;
    const rows = await Store.listCookLogs();
    if (!rows) return;
    const onServer = new Set(rows.map((x) => x.id));
    const inFlight = k.log.filter((e) => e.u === id && !e.synced && !onServer.has(e.id));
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
          <span class="log-meta">${new Date(e.at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}, ${e.servings}인분</span>
          <button type="button" class="btn-icon btn-icon-sm" data-kt="remove-log" data-id="${esc(e.id)}" aria-label="${esc(e.name)} 기록 지우기">${icon('x')}</button>
        </li>`).join('')}</ul>`
        : `<p class="panel-empty">요리 모드에서 <b>완성</b>을 누르거나, 레시피의 <b>다 만들었어요</b>를 누르면 도장이 찍혀요.</p>`}`;
  }

  /* ================= 장보기 목록 ================= */
  function shopKey(ing, name) {
    return ing ? ing : `c:${name}`;
  }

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

  /* ================= 하루 세 끼 ================= */
  const SLOTS = [['breakfast', '아침'], ['lunch', '점심'], ['dinner', '저녁']];
  const STAPLES = new Set(['rice', 'cupbap', 'pasta', 'ramen', 'somen', 'udon', 'bread', 'tortilla', 'tteok', 'dumpling', 'dangmyeon']);
  const RICE_BOWL = { kcal: 300, c: 67, p: 7, f: 1 };
  const required = (r) => r.lines.filter((l) => !l.opt && !ALWAYS[l.id]).map((l) => l.id);
  const needsRice = (r) => !r.lines.some((l) => STAPLES.has(l.id));

  // 국, 찌개, 반찬처럼 밥, 면, 빵이 없는 요리는 밥 한 공기를 더해 한 끼로 계산
  function mealOf(r) {
    const m = recipeMacros(r, has);
    const rice = needsRice(r);
    const missing = required(r).filter((id) => !state.selected.has(id));
    if (rice && !state.selected.has('rice')) missing.push('rice');
    return rice
      ? { kcal: m.kcal + RICE_BOWL.kcal, c: m.c + RICE_BOWL.c, p: m.p + RICE_BOWL.p, f: m.f + RICE_BOWL.f, rice, missing }
      : { ...m, rice, missing };
  }

  // 요리의 주재료: 기본 양념, 밥을 뺀 첫 필수 재료
  const mainIng = (r) => r.lines.find((l) => !l.opt && !ALWAYS[l.id] && l.id !== 'rice')?.id || r.lines[0]?.id;

  // 주재료가 겹치지 않게 번갈아 고름
  function diversify(rows, max) {
    const groups = new Map();
    rows.forEach((x) => {
      const key = mainIng(x.r);
      groups.set(key, [...(groups.get(key) || []), x]);
    });
    const out = [];
    while (out.length < max && groups.size) {
      for (const [key, list] of groups) {
        out.push(list.shift());
        if (!list.length) groups.delete(key);
        if (out.length >= max) break;
      }
    }
    return out;
  }

  // 지금 냉장고로 바로 되는 요리가 후보. 6개가 안 되면 재료 하나만 더 사면 되는 요리로 채움
  function planCandidates(avoid) {
    const rows = RECIPES.map((r) => ({ r, meal: mealOf(r), rand: Math.random() }))
      .sort((a, b) => a.meal.missing.length - b.meal.missing.length || a.rand - b.rand);
    const fresh = rows.filter((x) => !avoid.includes(x.r.id));
    const base = fresh.filter((x) => x.meal.missing.length <= 1).length >= 6 ? fresh : rows;
    if (!state.selected.size) return diversify(base, 20);
    const ready = base.filter((x) => !x.meal.missing.length);
    const near = base.filter((x) => x.meal.missing.length === 1);
    return diversify(ready.length >= 6 ? ready : [...ready, ...near.slice(0, 6 - ready.length)], 20);
  }

  function dayTotal(meals) {
    return meals.reduce((t, m) => ({ kcal: t.kcal + m.kcal, c: t.c + m.c, p: t.p + m.p, f: t.f + m.f }), { kcal: 0, c: 0, p: 0, f: 0 });
  }

  // AI를 쓸 수 없을 때: 후보 조합을 모두 따져 영양 비율이 권장 범위에 가장 가까운 세 끼
  function localPlan(pool) {
    const off = (v, [lo, hi]) => (v < lo ? lo - v : v > hi ? v - hi : 0);
    let best = null;
    let bestScore = Infinity;
    for (const b of pool) for (const l of pool) for (const d of pool) {
      if (b === l || l === d || b === d) continue;
      const t = dayTotal([b.meal, l.meal, d.meal]);
      const sh = macroShare(t);
      const score = off(sh.c, MACRO_TARGET.c) + off(sh.p, MACRO_TARGET.p) * 1.5 + off(sh.f, MACRO_TARGET.f)
        + Math.max(0, 50 - t.p) * 0.5 + off(t.kcal, [1400, 2200]) / 40
        + (b.meal.missing.length + l.meal.missing.length + d.meal.missing.length) * 2
        + (b.meal.kcal > l.meal.kcal ? 3 : 0) + (b.r.cuisine === l.r.cuisine && l.r.cuisine === d.r.cuisine ? 2 : 0)
        + (new Set([b, l, d].map((x) => mainIng(x.r))).size === 3 ? 0 : 6);
      if (score < bestScore) {
        bestScore = score;
        best = [b, l, d];
      }
    }
    return { meals: best.map((x, i) => ({ slot: SLOTS[i][0], id: x.r.id, why: '' })), tip: '' };
  }

  async function aiPlan(pool) {
    const token = await Store.accessToken();
    const res = await fetch('/api/chef', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({
        mode: 'plan',
        candidates: pool.map(({ r, meal }) => ({ id: r.id, name: `${adapted(r).name}${meal.rice ? '+밥' : ''}`, type: CUISINE[r.cuisine]?.name || '', main: info(mainIng(r))?.name.replace(/\s*\(.*\)$/, '') || '', kcal: meal.kcal, c: meal.c, p: meal.p, f: meal.f, miss: meal.missing.length })),
      }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok || !data.plan) {
      const err = new Error(data.error || 'AI 서버에 연결하지 못했어요.');
      err.status = res?.status || 0;
      throw err;
    }
    return data.plan;
  }

  // 부족한 영양을 채울 곁들임 (AI가 팁을 주지 않았을 때)
  function fallbackTip(t) {
    const sh = macroShare(t);
    if (sh.p < MACRO_TARGET.p[0] || t.p < 50) return '단백질이 조금 부족해요. 우유 한 잔이나 삶은 달걀을 곁들여 보세요.';
    if (sh.f > MACRO_TARGET.f[1]) return '지방이 많은 편이에요. 국물은 남기고 채소나 과일을 곁들여 보세요.';
    if (sh.c > MACRO_TARGET.c[1]) return '탄수화물이 많은 편이에요. 밥을 조금 덜고 두부나 달걀을 더해 보세요.';
    if (t.kcal < 1400) return '하루 열량이 적은 편이에요. 간식으로 과일이나 요거트를 더해 보세요.';
    return '균형이 잘 맞는 하루예요. 물을 충분히 마셔 주세요.';
  }

  async function buildPlan() {
    if (k.planBusy) return;
    const pool = planCandidates(k.plan?.meals?.map((m) => m.id) || []);
    if (pool.length < 3) {
      k.planError = '식단을 짤 요리가 부족해요. 요리 찾기에서 냉장고 재료를 더 골라 주세요.';
      render();
      return;
    }
    k.planBusy = true;
    k.planError = '';
    render();
    let plan = null;
    let note = '';
    if (!Store.isDemo) {
      try {
        plan = await aiPlan(pool);
      } catch (err) {
        if (err.status === 401) {
          k.planBusy = false;
          k.planError = err.message;
          render();
          return;
        }
        note = `AI를 쓸 수 없어 자동으로 짰어요. (${err.message})`;
      }
    }
    if (!plan) plan = localPlan(pool);
    const byId = Object.fromEntries(pool.map((x) => [x.r.id, x]));
    const meals = plan.meals.filter((m) => byId[m.id]);
    const total = dayTotal(meals.map((m) => byId[m.id].meal));
    k.plan = {
      v: 2,
      at: new Date().toISOString(),
      ai: !note && !Store.isDemo,
      note,
      meals: meals.map((m) => ({ slot: m.slot, recipeId: m.id, why: m.why })),
      tip: plan.tip || fallbackTip(total),
      buy: [...new Set(meals.flatMap((m) => byId[m.id].meal.missing))],
    };
    k.planBusy = false;
    save(LS_PLAN, k.plan);
    render();
  }

  function macroBars(t) {
    const sh = macroShare(t);
    return `
      <ul class="macro-bars">
        ${[['c', '탄수화물', t.c], ['p', '단백질', t.p], ['f', '지방', t.f]].map(([key, label, g]) => {
          const [lo, hi] = MACRO_TARGET[key];
          const v = sh[key];
          const state = v < lo ? '권장보다 낮음' : v > hi ? '권장보다 높음' : '권장 범위';
          return `
          <li>
            <span class="macro-name">${label} <small>${g}g</small></span>
            <span class="macro-track" role="img" aria-label="${label} ${v}%, ${state} (권장 ${lo}~${hi}%)">
              <span class="macro-range" style="left:${lo}%;width:${hi - lo}%"></span>
              <span class="macro-fill" style="width:${Math.min(100, v)}%"></span>
            </span>
            <span class="macro-val${state === '권장 범위' ? '' : ' is-off'}">${v}%<small>${state === '권장 범위' ? '' : state.replace('권장보다 ', '')}</small></span>
          </li>`;
        }).join('')}
      </ul>`;
  }

  function planHTML() {
    const p = k.plan;
    const meals = p ? p.meals.filter((m) => RECIPE[m.recipeId]).map((m) => ({ ...m, r: RECIPE[m.recipeId], meal: mealOf(RECIPE[m.recipeId]) })) : [];
    const canAI = Store.isDemo || Store.user;
    const button = !canAI
      ? `<button type="button" class="btn btn-primary btn-sm" data-action="login">${icon('sign-in')}로그인하고 짜기</button>`
      : `<button type="button" class="btn btn-primary btn-sm" data-kt="build-plan" ${k.planBusy ? 'disabled' : ''}>${icon(k.planBusy ? 'spinner-gap' : p ? 'arrows-clockwise' : 'sparkle', k.planBusy ? 'spin' : '')}${k.planBusy ? '짜는 중이에요' : p ? '다시 짜기' : '세 끼 짜기'}</button>`;
    const total = meals.length ? dayTotal(meals.map((m) => m.meal)) : null;
    return `
      <div class="panel-head">
        <div>
          <h2 id="plan-title">오늘의 세 끼</h2>
          <p class="panel-desc">냉장고 재료로 아침, 점심, 저녁을 영양 균형에 맞춰 골라 드려요.</p>
        </div>
        <div class="plan-controls">${button}</div>
      </div>
      ${!canAI ? `<p class="plan-hint">${icon('info')}<span>하루 식단 짜기는 회원 기능이에요. 로그인하면 AI가 탄수화물, 단백질, 지방 비율을 맞춰 세 끼를 골라 드려요.</span></p>` : ''}
      ${canAI && !state.selected.size ? `<p class="plan-hint">${icon('info')}<span>요리 찾기에서 냉장고 재료를 고르면 그 재료 위주로 짜 드려요. 지금은 새로 살 재료가 적은 요리로 골라요.</span></p>` : ''}
      ${k.planError ? `<p class="plan-error" role="alert">${esc(k.planError)}</p>` : ''}
      ${k.planBusy ? `<ol class="plan-list" aria-busy="true">${SLOTS.map(() => '<li><span class="skeleton plan-skel"></span></li>').join('')}</ol>` : meals.length ? `
        <ol class="plan-list">${meals.map((m) => `
          <li>
            <span class="plan-day">${SLOTS.find(([id]) => id === m.slot)?.[1] || ''}</span>
            <button type="button" class="plan-card" data-action="open-recipe" data-id="${m.r.id}">
              ${dishTile(m.r)}
              <span class="plan-main">
                <strong>${esc(adapted(m.r).name)}${m.meal.rice ? '<small> + 밥 한 공기</small>' : ''}</strong>
                <span class="plan-meta">${m.meal.kcal}kcal, 탄 ${m.meal.c}g, 단 ${m.meal.p}g, 지 ${m.meal.f}g</span>
                ${m.why ? `<span class="plan-why">${esc(m.why)}</span>` : ''}
                ${m.meal.missing.length ? `<span class="plan-buy">${icon('shopping-cart-simple')}살 것: ${m.meal.missing.map((id) => info(id).name).join(', ')}</span>` : `<span class="plan-ok">${icon('check')}지금 재료로 바로</span>`}
              </span>
            </button>
          </li>`).join('')}</ol>
        <div class="plan-nutri">
          <p class="plan-total"><b>${total.kcal.toLocaleString()}</b><small>kcal</small> 하루 합계 <span class="plan-by">${p.ai ? `${icon('sparkle')}AI가 고른 식단` : '자동으로 짠 식단'}</span></p>
          ${macroBars(total)}
          <p class="plan-tip">${icon('lightbulb')}<span>${esc(p.tip)}</span></p>
          ${p.note ? `<p class="note">${esc(p.note)}</p>` : ''}
          <p class="note">옅은 칸은 한국인 영양섭취기준의 권장 비율이에요. 영양 수치는 재료 열량으로 계산한 대략적인 값이에요.</p>
        </div>
        <div class="plan-summary">
          <p><b>새로 살 재료</b> ${p.buy.length ? p.buy.map((id) => info(id).name).join(', ') : '없어요. 지금 냉장고로 충분해요!'}</p>
          ${p.buy.length ? `<button type="button" class="btn btn-ghost btn-sm" data-kt="plan-to-shop">${icon('shopping-cart-simple')}살 재료 장보기에 담기</button>` : ''}
        </div>`
        : canAI ? `<p class="panel-empty"><b>세 끼 짜기</b>를 누르면 아침, 점심, 저녁을 골라 드려요.</p>` : ''}`;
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
      case 'build-plan':
        buildPlan();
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

  /* ================= 오늘 뭐 먹지? ================= */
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

  /* 취향 반영: 설문 대신 즐겨찾기, 최근 본 레시피, 요리 기록에서 짐작해 뽑을 확률을 조정
   * - 자주 보는 요리 종류(한식, 양식...)와 겹치는 재료가 많을수록 잘 나옴
   * - 같은 요리를 자주 다시 해 먹는 사람이면 즐겨찾기, 최근 요리도 잘 나오고,
   *   금방 질리는 사람이면 최근 며칠 안에 만든 요리는 잘 안 나옴 */
  const DAY = 86400000;
  let lastPickId = null;

  function mainIngs(r) {
    return (r.lines || []).filter((l) => l.id && !l.opt && !ALWAYS[l.id]).map((l) => l.id);
  }

  function tasteProfile() {
    const cuisine = new Map();
    const ings = new Map();
    let total = 0;
    const add = (id, w) => {
      const r = getRecipe(id);
      if (!r || r.ai) return;
      cuisine.set(r.cuisine, (cuisine.get(r.cuisine) || 0) + w);
      mainIngs(r).forEach((i) => ings.set(i, (ings.get(i) || 0) + w));
      total += w;
    };
    const now = Date.now();
    state.favorites.forEach((_, id) => add(id, 3));
    k.log.slice(0, 60).forEach((e) => add(e.recipeId, 2));
    recentViews().forEach((v) => add(v.id, now - v.at < 14 * DAY ? 1 : 0.5));

    const lastCooked = new Map();
    k.log.forEach((e) => {
      const t = new Date(e.at).getTime();
      if (!(lastCooked.get(e.recipeId) >= t)) lastCooked.set(e.recipeId, t);
    });
    const cooks = [...k.log].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 30);
    // 최근 요리 기록 중 같은 요리를 다시 만든 비율. 기록이 적으면 판단하지 않음
    const repeatRate = cooks.length >= 4 ? 1 - new Set(cooks.map((e) => e.recipeId)).size / cooks.length : null;
    const topCuisine = [...cuisine].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    return { cuisine, ings, total, lastCooked, tolerant: repeatRate !== null && repeatRate >= 0.35, topCuisine };
  }

  function tasteScore(r, p) {
    if (!p.total) return { w: 1, note: '' };
    const cShare = (p.cuisine.get(r.cuisine) || 0) / p.total;
    const ingHit = mainIngs(r).reduce((s, i) => s + (p.ings.get(i) || 0), 0) / p.total;
    const fav = state.favorites.has(r.id);
    const last = p.lastCooked.get(r.id);
    const days = last ? (Date.now() - last) / DAY : Infinity;

    let w = 1 + cShare * 2 + Math.min(ingHit, 3) * 0.5;
    if (fav) w += p.tolerant ? 2 : 0.8;
    if (days < 3) w *= p.tolerant ? 0.7 : 0.15;
    else if (days < 7) w *= p.tolerant ? 0.9 : 0.5;

    let note = '';
    if (fav) note = '즐겨찾기해 둔 요리예요.';
    else if (days < 7 && p.tolerant) note = '요즘 자주 해 먹는 요리예요.';
    else if (r.cuisine === p.topCuisine && cShare >= 0.4) note = `자주 보는 ${CUISINE[r.cuisine]?.name || ''} 위주로 골랐어요.`;
    else if (ingHit >= 1) note = '자주 보는 요리와 재료가 비슷해요.';
    return { w, note };
  }

  function weightedPick(list) {
    const p = tasteProfile();
    const scored = list.map((x) => {
      const s = tasteScore(x.recipe, p);
      // 다시 뽑기에서 방금 나온 요리는 빼기
      return { x, note: s.note, w: list.length > 1 && x.recipe.id === lastPickId ? 0 : s.w };
    });
    const sum = scored.reduce((acc, y) => acc + y.w, 0);
    let t = Math.random() * sum;
    for (const y of scored) {
      t -= y.w;
      if (t < 0) return y;
    }
    return scored.find((y) => y.w > 0) || scored[0];
  }

  function pickRandom() {
    clearTimeout(pickTimer);
    const { list, why } = pickPool();
    const picked = weightedPick(list);
    const choice = picked.x;
    lastPickId = choice.recipe.id;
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
          ${picked.note ? `<p class="pick-taste">${icon('heart')}${esc(picked.note)}</p>` : ''}
          <div class="pick-actions">
            <button type="button" class="btn btn-ghost" data-pick="again">${icon('arrows-clockwise')}다시 뽑기</button>
            <button type="button" class="btn btn-primary" data-pick="open" data-id="${r.id}">${icon('book-open-text')}레시피 보기</button>
          </div>
        </div>`;
      body.querySelector('[data-pick="open"]').focus();
    };

    if (reduceMotion() || list.length < 2) return finish();
    body.innerHTML = `<div class="pick-reel" aria-hidden="true"><span></span></div><h2 id="pick-title" class="visually-hidden">뽑는 중</h2>`;
    const slot = body.querySelector('.pick-reel span');
    let tick = 0;
    const TICKS = 12;
    const spin = () => {
      const x = tick === TICKS - 1 ? choice : list[Math.floor(Math.random() * list.length)];
      slot.textContent = adapted(x.recipe).name;
      slot.classList.remove('roll');
      void slot.offsetWidth;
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

  // 공유 이미지 모양: 인스타 스토리(9:16)와 에브리타임, 카톡, 피드용 게시물(4:5)
  // 스토리는 위아래가 인스타 화면 요소(프로필, 답장 칸)에 가리므로 내용을 가운데 안전 영역에만 그림
  const SHARE_FORMATS = {
    story: { W: 1080, H: 1920, top: 250, bottom: 270, h1: 88, cardH: 214, gap: 238 },
    post: { W: 1080, H: 1350, top: 84, bottom: 84, h1: 70, cardH: 186, gap: 206 },
  };
  const SHARE_URL = 'https://www.refrirecipe.kr/?utm_source=share&utm_medium=image';
  let shareFormat = 'story';

  async function drawShareImage(format = 'story') {
    const L = SHARE_FORMATS[format] || SHARE_FORMATS.story;
    const story = format === 'story';
    const { W, H } = L;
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

    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = c.accent;
    ctx.font = f(700, story ? 36 : 32);
    ctx.fillText('냉장고 퍼먹기', P, L.top + 30);
    ctx.fillStyle = c.text;
    ctx.font = f(760, L.h1);
    const line1 = L.top + Math.round(L.h1 * 2);
    const line2 = line1 + Math.round(L.h1 * 1.23);
    ctx.fillText('내 냉장고로', P, line1);
    ctx.fillText('만들 수 있는 요리', P, line2);

    const ings = INGREDIENTS.filter((i) => state.selected.has(i.id));
    ctx.font = f(600, 30);
    let x = P;
    let y = line2 + 64;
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
      if (row > (story ? 2 : 1)) break;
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

    const all = matchRecipes();
    const top = [...all.ready, ...all.almost].slice(0, 3);
    y += story ? 150 : 130;
    ctx.fillStyle = c.sub;
    ctx.font = f(650, story ? 34 : 32);
    ctx.fillText(all.ready.length ? `지금 바로 만들 수 있는 요리 ${all.ready.length}가지` : '재료 1~2개만 더 있으면', P, y);
    y += 30;
    // 재료 칩이 여러 줄이면 카드 자리가 줄어드니, 아래 주소 띠와 겹치지 않게 카드 높이와 간격을 줄여 맞춤
    const bottom = H - L.bottom;
    const room = (story ? bottom - 150 - 36 : bottom - 70) - y;
    const need = top.length ? (top.length - 1) * L.gap + L.cardH : 0;
    const fit = need > room ? room / need : 1;
    const cardH = Math.round(L.cardH * fit);
    const gap = Math.round(L.gap * fit);
    const nameY = Math.round(cardH * 0.44);
    const metaY = Math.round(cardH * 0.71);
    top.forEach((x2, i) => {
      const r = x2.recipe;
      const top2 = y + i * gap;
      roundRect(ctx, P, top2, W - P * 2, cardH, 32);
      ctx.fillStyle = c.surface;
      ctx.fill();
      ctx.strokeStyle = c.line;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(P + 74, top2 + cardH / 2, 38, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? c.accent : c.soft;
      ctx.fill();
      ctx.fillStyle = i === 0 ? c.onAccent : c.accent;
      ctx.font = f(760, 38);
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), P + 74, top2 + cardH / 2 + 14);
      ctx.textAlign = 'left';
      ctx.fillStyle = c.text;
      ctx.font = f(740, story ? 50 : 46);
      ctx.fillText(fitText(ctx, adapted(r).name, W - P * 2 - 180), P + 144, top2 + nameY);
      ctx.font = f(550, 30);
      if (x2.missing.length) {
        ctx.fillStyle = c.warn;
        ctx.fillText(fitText(ctx, `${x2.missing.map((id) => info(id).name).join(', ')}만 더 있으면`, W - P * 2 - 180), P + 144, top2 + metaY);
      } else {
        ctx.fillStyle = c.sub;
        ctx.fillText(`${r.time}분, ${levelText(r.level)}, ${recipeKcal(r)}kcal`, P + 144, top2 + metaY);
      }
    });

    if (story) {
      // 스토리: 아래쪽에 눈에 띄는 주소 띠 (링크 스티커를 붙일 자리 바로 위)
      roundRect(ctx, P, bottom - 150, W - P * 2, 150, 36);
      ctx.fillStyle = c.accent;
      ctx.fill();
      ctx.fillStyle = c.onAccent;
      ctx.font = f(600, 30);
      ctx.fillText('냉장고 재료만 고르면 오늘 한 끼 추천', P + 44, bottom - 88);
      ctx.font = f(760, 42);
      ctx.fillText('www.refrirecipe.kr', P + 44, bottom - 36);
    } else {
      ctx.fillStyle = c.accent;
      ctx.font = f(700, 34);
      ctx.fillText('www.refrirecipe.kr', P, bottom);
      ctx.fillStyle = c.sub;
      ctx.font = f(550, 28);
      ctx.textAlign = 'right';
      ctx.fillText('냉장고 재료만 고르면 오늘 한 끼 추천', W - P, bottom);
      ctx.textAlign = 'left';
    }

    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  }

  async function renderSharePreview() {
    shareBlob = await drawShareImage(shareFormat);
    const old = $('#share-preview img');
    if (old) URL.revokeObjectURL(old.src);
    const url = URL.createObjectURL(shareBlob);
    $('#share-preview').innerHTML = `<img src="${url}" alt="내 냉장고 재료와 만들 수 있는 요리 순위가 담긴 ${shareFormat === 'story' ? '세로형 스토리' : '게시물'} 이미지" />`;
    shareDialog.querySelectorAll('[data-share-format]').forEach((b) => {
      const on = b.dataset.shareFormat === shareFormat;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  async function openShareImage() {
    const btn = $('#share-image-btn');
    btn.disabled = true;
    try {
      await renderSharePreview();
      shareDialog.showModal();
      track('share_open', { format: shareFormat });
    } catch {
      toast('이미지를 만들지 못했어요. 다시 시도해 주세요.');
    } finally {
      btn.disabled = false;
    }
  }

  shareDialog.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-share-format]');
    if (!b || b.dataset.shareFormat === shareFormat) return;
    shareFormat = b.dataset.shareFormat;
    try {
      await renderSharePreview();
    } catch {
      toast('이미지를 만들지 못했어요. 다시 시도해 주세요.');
    }
  });

  // 에브리타임처럼 글과 함께 올리는 곳에 붙여 넣을 문구
  function shareText() {
    const names = INGREDIENTS.filter((i) => state.selected.has(i.id)).map((i) => i.name.replace(/\s*\(.*\)$/, ''));
    const all = matchRecipes();
    const top = [...all.ready, ...all.almost].slice(0, 3).map((x) => adapted(x.recipe).name);
    const ingText = names.length > 4 ? `${names.slice(0, 4).join(', ')} 외 ${names.length - 4}개` : names.join(', ');
    return [
      `냉장고에 남은 재료(${ingText})로 만들 수 있는 요리를 찾아봤어요.`,
      all.ready.length ? `바로 만들 수 있는 요리만 ${all.ready.length}가지! ${top.join(', ')}` : `재료 한두 개만 더 있으면: ${top.join(', ')}`,
      `재료만 고르면 오늘 한 끼 골라 주는 사이트예요 👉 ${SHARE_URL.replace('medium=image', 'medium=text')}`,
    ].join('\n');
  }

  async function copyShareText() {
    const text = shareText();
    track('share_copy_text');
    try {
      await navigator.clipboard.writeText(text);
      toast('글과 링크를 복사했어요. 에브리타임 글쓰기에 붙여 넣고 이미지도 함께 올려 보세요.');
    } catch {
      window.prompt('아래 글을 복사하세요', text);
    }
  }

  function shareFile() {
    return new File([shareBlob], `냉장고퍼먹기-내냉장고-${shareFormat === 'story' ? '스토리' : '게시물'}.png`, { type: 'image/png' });
  }

  function saveImage() {
    track('share_save', { format: shareFormat });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(shareBlob);
    a.download = shareFile().name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function sendImage() {
    const file = shareFile();
    const data = { files: [file], title: '내 냉장고로 만들 수 있는 요리', text: `냉장고 재료로 오늘 한 끼 골라 봤어요 🍳 ${SHARE_URL}` };
    track('share_send', { format: shareFormat });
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

  /* ================= 레시피 팝업, 요리 찾기에서 오는 동작 ================= */
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    switch (el.dataset.action) {
      case 'pick-random':
        track('pick_random', { has_ingredients: state.selected.size > 0 });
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
      case 'share-copy':
        copyShareText();
        break;
      case 'add-bundle': {
        const b = BUNDLES[Number(el.dataset.i)];
        noteSource(b.ings.filter((id) => !state.selected.has(id)), el);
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
