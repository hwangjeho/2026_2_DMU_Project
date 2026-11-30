(() => {
  const $ = (s) => document.querySelector(s);
  const configured = Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_KEY && window.supabase);
  const sb = configured ? window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY) : null;
  const RECIPE_NAME = Object.fromEntries(RECIPES.map((r) => [r.id, r.name]));
  const CUISINE_NAME = { korean: '한식', western: '양식', chinese: '중식', japanese: '일식' };

  const st = {
    tab: 'dashboard',
    users: { q: '', page: 1 },
    recipes: { q: '', page: 1, status: 'all' },
    reviews: { q: '', page: 1 },
    reports: { status: 'open', page: 1 },
    busy: false,
  };

  /* ---------- 도구 ---------- */
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  const icon = (name) => `<i class="ph ph-${name}" aria-hidden="true"></i>`;
  const num = (n) => (n == null ? '–' : Number(n).toLocaleString('ko-KR'));
  const day = (d) => new Date(d).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
  const dateTime = (d) => (d ? new Date(d).toLocaleString('ko-KR', { year: '2-digit', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '없음');
  const shortDay = (iso) => {
    const [, m, d] = iso.split('-').map(Number);
    return `${m}/${d}`;
  };

  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2600);
  }

  function confirmAction({ title, body, ok }) {
    const dlg = $('#confirm-dialog');
    $('#confirm-title').textContent = title;
    $('#confirm-body').textContent = body;
    $('#confirm-ok').textContent = ok;
    dlg.returnValue = '';
    dlg.showModal();
    return new Promise((resolve) => dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true }));
  }

  async function token() {
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data.session?.access_token ?? null;
  }

  async function api(action, body = {}) {
    const t = await token();
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) },
      body: JSON.stringify({ action, ...body }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) {
      const err = new Error(data.error || '관리자 서버에 연결하지 못했어요.');
      err.status = res?.status || 0;
      throw err;
    }
    return data;
  }

  /* ---------- 로그인, 권한 ---------- */
  function showGate(message, { login = true } = {}) {
    $('#admin-gate').hidden = false;
    $('#admin-nav').hidden = true;
    document.querySelectorAll('.admin-tab').forEach((t) => (t.hidden = true));
    $('#gate-title').textContent = login ? '관리자 로그인' : '관리자 페이지';
    $('#gate-msg').textContent = message;
    $('#admin-login').hidden = !login;
  }

  async function boot() {
    if (location.protocol === 'file:') return showGate('관리자 페이지는 npm run dev나 배포된 사이트에서 열어 주세요.', { login: false });
    if (!sb) return showGate('Supabase 설정(web/js/config.js)이 비어 있어 관리자 페이지를 쓸 수 없어요.', { login: false });
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    $('#admin-logout').hidden = !user;
    $('#admin-who').textContent = user?.email || '';
    if (!user) return showGate('관리자 계정으로 로그인해 주세요.');
    try {
      const dash = await api('dashboard');
      $('#admin-gate').hidden = true;
      $('#admin-nav').hidden = false;
      showTab(st.tab, dash);
    } catch (err) {
      if (err.status === 403) return showGate(`${user.email} 계정은 관리자가 아니에요. README의 "관리자 페이지" 안내대로 등록해 주세요.`, { login: false });
      if (err.status === 401) return showGate(err.message);
      showGate(err.message, { login: false });
    }
  }

  $('#admin-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('#al-id').value.trim();
    const password = $('#al-pw').value;
    const msg = $('#al-msg');
    if (!id || !password) {
      msg.textContent = '아이디(또는 이메일)와 비밀번호를 적어 주세요.';
      return;
    }
    msg.textContent = '';
    try {
      if (id.includes('@')) {
        const { error } = await sb.auth.signInWithPassword({ email: id, password });
        if (error) throw new Error('아이디 또는 비밀번호가 맞지 않아요.');
      } else {
        const res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: id.toLowerCase(), password }) }).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        if (!res?.ok || !data.access_token) throw new Error(data.error || '로그인 서버에 연결하지 못했어요.');
        const { error } = await sb.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
        if (error) throw new Error('로그인하지 못했어요. 다시 시도해 주세요.');
      }
      $('#al-pw').value = '';
      boot();
    } catch (err) {
      msg.textContent = err.message;
    }
  });

  $('#admin-logout').addEventListener('click', async () => {
    await sb.auth.signOut();
    location.reload();
  });

  /* ---------- 탭 ---------- */
  function showTab(tab, preloaded = null) {
    st.tab = tab;
    document.querySelectorAll('#admin-nav [data-tab]').forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    document.querySelectorAll('.admin-tab').forEach((t) => (t.hidden = t.id !== `tab-${tab}`));
    load(tab, preloaded);
  }

  $('#admin-nav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) showTab(b.dataset.tab);
  });

  const LOADERS = {
    dashboard: { action: 'dashboard', body: () => ({}), render: renderDashboard },
    users: { action: 'users', body: () => st.users, render: renderUsers },
    recipes: { action: 'recipes', body: () => st.recipes, render: renderRecipes },
    reviews: { action: 'reviews', body: () => st.reviews, render: renderReviews },
    reports: { action: 'reports', body: () => st.reports, render: renderReports },
  };

  async function load(tab, preloaded = null) {
    const L = LOADERS[tab];
    const box = $(`#${tab === 'dashboard' ? 'dash' : tab}-body`);
    if (!preloaded) {
      box.setAttribute('aria-busy', 'true');
      box.innerHTML = `<div class="admin-skeleton">${'<span class="skeleton"></span>'.repeat(tab === 'dashboard' ? 4 : 6)}</div>`;
    }
    try {
      const data = preloaded || (await api(L.action, L.body()));
      if (st.tab !== tab) return;
      box.innerHTML = L.render(data);
    } catch (err) {
      if (err.status === 401 || err.status === 403) return boot();
      box.innerHTML = `<div class="admin-error" role="alert"><p>${esc(err.message)}</p><button type="button" class="btn btn-ghost btn-sm" data-act="retry">다시 불러오기</button></div>`;
    } finally {
      box.removeAttribute('aria-busy');
    }
  }

  /* ---------- 대시보드 ---------- */
  function stat(label, value, note = '') {
    return `<div class="kpi"><dt>${label}</dt><dd>${num(value)}</dd>${note ? `<p class="kpi-note">${note}</p>` : ''}</div>`;
  }

  function barChart({ title, unit, days, values }) {
    const max = Math.max(1, ...values);
    const total = values.reduce((a, b) => a + b, 0);
    const label = (i) => `${day(days[i])} ${values[i]}${unit}`;
    return `
      <figure class="chart">
        <figcaption><span class="chart-title">${title}</span><span class="chart-total">합계 ${num(total)}${unit}</span></figcaption>
        <ol class="bars" aria-label="${esc(title)}">
          ${values.map((v, i) => `
            <li class="bar-col" tabindex="0" aria-label="${esc(label(i))}">
              <span class="bar${v ? '' : ' is-zero'}" style="--h:${(v / max) * 100}%"></span>
              <span class="bar-tip" aria-hidden="true">${esc(label(i))}</span>
            </li>`).join('')}
        </ol>
        <div class="chart-axis" aria-hidden="true"><span>${shortDay(days[0])}</span><span>${shortDay(days[days.length - 1])}</span></div>
        <details class="chart-table">
          <summary>표로 보기</summary>
          <table><thead><tr><th scope="col">날짜</th><th scope="col">${title}</th></tr></thead>
            <tbody>${days.map((d, i) => `<tr><td>${day(d)}</td><td>${values[i]}${unit}</td></tr>`).join('')}</tbody></table>
        </details>
      </figure>`;
  }

  // 재료 검색 기록: 어떤 레시피부터 추가할지 정할 때 봄
  function searchPanels(s, list) {
    if (!s) {
      return `
        <section class="admin-panel" aria-labelledby="search-title">
          <h2 id="search-title">레시피 추가 우선순위</h2>
          <p class="admin-empty">재료 검색 기록 표가 없어요. supabase/schema.sql을 다시 실행해 주세요.</p>
        </section>`;
    }
    const row = (x) => `<li><span class="li-main">${esc(x.name)}</span><span class="li-meta">${num(x.count)}번</span></li>`;
    return `
        <section class="admin-panel" aria-labelledby="empty-combos-title">
          <h2 id="empty-combos-title">결과 0건 재료 조합 <small>최근 30일 ${num(s.emptyTotal)}번</small></h2>
          ${list(s.emptyCombos, row, '아직 결과가 0건이었던 조합이 없어요.')}
          ${s.emptyIngs.length ? `<p class="admin-note">0건 조합에 자주 나온 재료: ${s.emptyIngs.map((x) => `${esc(x.name)} ${num(x.count)}`).join(', ')}</p>` : ''}
        </section>
        <section class="admin-panel" aria-labelledby="ai-ings-title">
          <h2 id="ai-ings-title">AI 셰프에 자주 넣은 재료 <small>최근 30일 ${num(s.aiTotal)}번</small></h2>
          ${list(s.aiTop, row, '아직 AI 셰프 기록이 없어요.')}
        </section>`;
  }

  function renderDashboard(d) {
    const s = d.stats;
    $('#dash-updated').textContent = `${dateTime(new Date())} 기준`;
    $('#report-badge').hidden = !s.openReports;
    $('#report-badge').textContent = s.openReports || '';
    const reportAlert = s.openReports
      ? `<p class="admin-alert" role="status">처리하지 않은 신고가 <b>${num(s.openReports)}건</b> 있어요. <button type="button" class="btn-link" data-goto="reports">신고 확인하기</button></p>`
      : '';
    const aiPct = s.aiToday == null ? null : Math.round((s.aiToday / s.aiLimit) * 100);
    const list = (rows, fmt, empty) => (rows.length ? `<ol class="admin-list">${rows.map(fmt).join('')}</ol>` : `<p class="admin-empty">${empty}</p>`);
    return `
      ${reportAlert}
      <dl class="kpis">
        ${stat('전체 회원', s.members, `오늘 ${num(s.membersToday)}명, 최근 7일 ${num(s.members7)}명${s.banned ? `, 정지 ${num(s.banned)}명` : ''}`)}
        ${stat('모두의 레시피', s.recipes, s.recipes == null ? '표가 없어요' : `최근 7일 ${num(s.recipes7)}개${s.hidden ? `, 숨김 ${num(s.hidden)}개` : ''}`)}
        ${stat('후기', s.reviews, s.reviews == null ? '표가 없어요' : `최근 7일 ${num(s.reviews7)}개, 추천 ${num(s.likes)}개`)}
        ${stat('오늘 AI 셰프', s.aiToday, aiPct == null ? '사용량 표가 없어요' : `하루 한도 ${num(s.aiLimit)}회의 ${aiPct}%`)}
      </dl>

      <div class="charts">
        ${barChart({ title: '가입', unit: '명', days: d.series.days, values: d.series.signups })}
        ${barChart({ title: '새 레시피', unit: '개', days: d.series.days, values: d.series.recipes })}
        ${d.series.ai ? barChart({ title: 'AI 셰프 사용', unit: '회', days: d.series.ai.map((x) => x.day), values: d.series.ai.map((x) => x.count) }) : ''}
      </div>

      <div class="admin-cols">
        <section class="admin-panel" aria-labelledby="recent-users-title">
          <h2 id="recent-users-title">최근 가입</h2>
          ${list(d.recentUsers, (u) => `<li><span class="li-main">${esc(u.nickname || '(프로필 없음)')}${u.username ? ` <small>@${esc(u.username)}</small>` : ''}</span><span class="li-meta">${day(u.created_at)}</span></li>`, '아직 가입한 회원이 없어요.')}
          <button type="button" class="btn-link" data-goto="users">회원 전체 보기</button>
        </section>
        <section class="admin-panel" aria-labelledby="recent-recipes-title">
          <h2 id="recent-recipes-title">최근 올라온 레시피</h2>
          ${list(d.recentRecipes, (r) => `<li><a class="li-main" href="/?recipe=u:${esc(r.id)}" target="_blank" rel="noopener">${esc(r.name)}</a>${r.hidden ? '<span class="badge-hidden">숨김</span>' : ''}<span class="li-meta">${esc(r.author)}, ${day(r.created_at)}</span></li>`, '아직 올라온 레시피가 없어요.')}
          <button type="button" class="btn-link" data-goto="recipes">레시피 전체 보기</button>
        </section>
        <section class="admin-panel" aria-labelledby="top-recipes-title">
          <h2 id="top-recipes-title">추천 많은 레시피</h2>
          ${list(d.topRecipes, (r) => `<li><a class="li-main" href="/?recipe=u:${esc(r.id)}" target="_blank" rel="noopener">${esc(r.name)}</a><span class="li-meta">추천 ${num(r.likes)}, ${esc(r.author)}</span></li>`, '아직 추천받은 레시피가 없어요.')}
        </section>
        ${searchPanels(d.searches, list)}
        <section class="admin-panel" aria-labelledby="logs-title">
          <h2 id="logs-title">최근 관리 기록</h2>
          ${list(d.logs, (l) => `<li><span class="li-main">${esc(l.action)} <small>${esc(l.target || '')}</small></span><span class="li-meta">${esc(l.admin || '관리자')}, ${dateTime(l.created_at)}</span></li>`, '아직 관리 기록이 없어요.')}
        </section>
      </div>`;
  }

  /* ---------- 목록 공통 ---------- */
  function pager(d) {
    const pages = Math.max(1, Math.ceil(d.total / d.pageSize));
    if (pages <= 1) return '';
    return `
      <nav class="pager" aria-label="페이지">
        <button type="button" class="btn btn-ghost btn-sm" data-page="${d.page - 1}" ${d.page <= 1 ? 'disabled' : ''}>이전</button>
        <span>${d.page} / ${pages}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-page="${d.page + 1}" ${d.page >= pages ? 'disabled' : ''}>다음</button>
      </nav>`;
  }
  const countLine = (d, noun) => `<p class="admin-count">${noun} ${num(d.total)}${noun === '회원' ? '명' : '개'}</p>`;
  const emptyRow = (cols, text) => `<tr><td colspan="${cols}" class="admin-empty">${text}</td></tr>`;

  /* ---------- 회원 ---------- */
  function renderUsers(d) {
    const status = (u) => (u.admin ? '<span class="badge">관리자</span>' : u.banned ? '<span class="badge badge-warn">정지</span>' : u.confirmed ? '정상' : '<span class="badge">메일 미인증</span>');
    return `
      ${countLine(d, '회원')}
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th scope="col">닉네임, 아이디</th><th scope="col">이름, 이메일</th><th scope="col">가입, 최근 로그인</th><th scope="col" class="num">레시피</th><th scope="col" class="num">후기</th><th scope="col">상태</th><th scope="col"><span class="visually-hidden">관리</span></th></tr></thead>
          <tbody>
            ${d.rows.length ? d.rows.map((u) => `
              <tr>
                <td><b>${esc(u.nickname || '(프로필 없음)')}</b>${u.username ? `<br><small>@${esc(u.username)}</small>` : ''}</td>
                <td>${esc(u.full_name || '')}<br><small>${esc(u.email)}</small></td>
                <td>${day(u.created_at)}<br><small>${dateTime(u.last_sign_in_at)}</small></td>
                <td class="num">${num(u.recipes)}</td>
                <td class="num">${num(u.reviews)}</td>
                <td>${status(u)}</td>
                <td class="actions">${u.admin ? '' : `
                  <button type="button" class="btn btn-ghost btn-sm" data-act="${u.banned ? 'unban' : 'ban'}" data-id="${esc(u.id)}" data-label="${esc(u.nickname || u.email)}">${u.banned ? '정지 해제' : '정지'}</button>
                  <button type="button" class="btn-link danger" data-act="delete-user" data-id="${esc(u.id)}" data-label="${esc(u.nickname || u.email)}">강제 탈퇴</button>`}</td>
              </tr>`).join('') : emptyRow(7, st.users.q ? '찾는 회원이 없어요.' : '아직 가입한 회원이 없어요.')}
          </tbody>
        </table>
      </div>
      ${pager(d)}`;
  }

  /* ---------- 모두의 레시피 ---------- */
  function renderRecipes(d) {
    return `
      ${countLine(d, '레시피')}
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th scope="col">요리</th><th scope="col">작성자</th><th scope="col">올린 날</th><th scope="col" class="num">추천</th><th scope="col" class="num">후기</th><th scope="col">상태</th><th scope="col"><span class="visually-hidden">관리</span></th></tr></thead>
          <tbody>
            ${d.rows.length ? d.rows.map((r) => `
              <tr${r.hidden ? ' class="is-hidden"' : ''}>
                <td><a href="/?recipe=u:${esc(r.id)}" target="_blank" rel="noopener"><b>${esc(r.name)}</b></a><br><small>${CUISINE_NAME[r.cuisine] || ''}</small></td>
                <td>${esc(r.author_name)}</td>
                <td>${day(r.created_at)}</td>
                <td class="num">${num(r.likes)}</td>
                <td class="num">${num(r.reviews)}</td>
                <td>${r.hidden ? '<span class="badge badge-warn">숨김</span>' : '공개'}</td>
                <td class="actions">
                  <button type="button" class="btn btn-ghost btn-sm" data-act="${r.hidden ? 'show' : 'hide'}" data-id="${esc(r.id)}" data-label="${esc(r.name)}">${r.hidden ? '다시 보이기' : '숨기기'}</button>
                  <button type="button" class="btn-link danger" data-act="delete-recipe" data-id="${esc(r.id)}" data-label="${esc(r.name)}">삭제</button>
                </td>
              </tr>`).join('') : emptyRow(7, st.recipes.q || st.recipes.status !== 'all' ? '조건에 맞는 레시피가 없어요.' : '아직 올라온 레시피가 없어요.')}
          </tbody>
        </table>
      </div>
      ${pager(d)}`;
  }

  /* ---------- 후기 ---------- */
  function renderReviews(d) {
    const recipeLink = (r) => {
      const name = r.recipe_name || RECIPE_NAME[r.recipe_id] || '지워진 레시피';
      return `<a href="/?recipe=${encodeURIComponent(r.recipe_id)}" target="_blank" rel="noopener">${esc(name)}</a>`;
    };
    return `
      ${countLine(d, '후기')}
      ${d.rows.length ? `<ul class="review-admin">${d.rows.map((r) => `
        <li>
          ${r.photo ? `<a class="review-admin-img" href="${esc(r.photo)}" target="_blank" rel="noopener"><img src="${esc(r.photo)}" alt="${esc(r.author_name)} 님의 후기 사진" loading="lazy" /></a>` : ''}
          <div class="review-admin-main">
            <p class="review-admin-body">${esc(r.body)}</p>
            <p class="li-meta">${esc(r.author_name)}, ${recipeLink(r)}, ${dateTime(r.created_at)}</p>
          </div>
          <button type="button" class="btn-link danger" data-act="delete-review" data-id="${esc(r.id)}" data-label="${esc(r.body.slice(0, 30))}">삭제</button>
        </li>`).join('')}</ul>` : `<p class="admin-empty">${st.reviews.q ? '찾는 후기가 없어요.' : '아직 남겨진 후기가 없어요.'}</p>`}
      ${pager(d)}`;
  }

  /* ---------- 신고 ---------- */
  function renderReports(d) {
    const target = (r) => {
      if (!r.exists) return '<span class="li-meta">이미 지워진 글이에요.</span>';
      const link = r.type === 'recipe' ? `/?recipe=u:${encodeURIComponent(r.target_id)}` : r.recipe_id ? `/?recipe=${encodeURIComponent(r.recipe_id)}` : null;
      return `${link ? `<a href="${esc(link)}" target="_blank" rel="noopener"><b>${esc(r.title)}</b></a>` : `<b>${esc(r.title)}</b>`}
        <br><small>${esc(r.author || '')}${r.hidden ? ', <span class="badge badge-warn">숨김</span>' : ''}</small>`;
    };
    const fix = (r) => {
      if (!r.exists || r.status !== 'open') return '';
      return r.type === 'recipe'
        ? (r.hidden ? '' : `<button type="button" class="btn btn-ghost btn-sm" data-act="hide" data-id="${esc(r.target_id)}" data-label="${esc(r.title)}">레시피 숨기기</button>`)
        : `<button type="button" class="btn-link danger" data-act="delete-review" data-id="${esc(r.target_id)}" data-label="${esc(String(r.title).slice(0, 30))}">후기 삭제</button>`;
    };
    const status = (r) => (r.status === 'open'
      ? `<button type="button" class="btn btn-primary btn-sm" data-act="resolve-report" data-id="${r.id}">처리 완료</button>
         <button type="button" class="btn-link" data-act="dismiss-report" data-id="${r.id}">반려</button>`
      : `<button type="button" class="btn-link" data-act="reopen-report" data-id="${r.id}">다시 열기</button>`);
    return `
      <p class="admin-count">신고 ${num(d.total)}건</p>
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th scope="col">대상</th><th scope="col">신고 이유</th><th scope="col">신고한 날</th><th scope="col"><span class="visually-hidden">조치</span></th><th scope="col"><span class="visually-hidden">처리</span></th></tr></thead>
          <tbody>
            ${d.rows.length ? d.rows.map((r) => `
              <tr>
                <td><span class="badge">${r.type === 'recipe' ? '레시피' : '후기'}</span> ${target(r)}</td>
                <td><b>${esc(r.reason)}</b>${r.detail ? `<br><small>${esc(r.detail)}</small>` : ''}<br><small>${esc(r.reporter || '알 수 없음')} 님</small></td>
                <td>${dateTime(r.created_at)}</td>
                <td class="actions">${fix(r)}</td>
                <td class="actions">${status(r)}</td>
              </tr>`).join('') : `<tr><td colspan="5" class="admin-empty">${d.status === 'open' ? '처리할 신고가 없어요.' : '아직 없어요.'}</td></tr>`}
          </tbody>
        </table>
      </div>
      ${pager(d)}`;
  }

  document.querySelector('.report-filter').addEventListener('click', (e) => {
    const b = e.target.closest('[data-report-status]');
    if (!b) return;
    st.reports.status = b.dataset.reportStatus;
    st.reports.page = 1;
    document.querySelectorAll('.report-filter [data-report-status]').forEach((x) => {
      x.classList.toggle('active', x === b);
      x.setAttribute('aria-pressed', String(x === b));
    });
    load('reports');
  });

  /* ---------- 검색, 필터, 페이지 ---------- */
  document.querySelectorAll('[data-search]').forEach((form) => {
    const tab = form.dataset.search;
    let timer;
    const run = () => {
      st[tab].q = form.querySelector('input').value.trim();
      st[tab].page = 1;
      load(tab);
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      clearTimeout(timer);
      run();
    });
    form.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(run, 350);
    });
  });

  document.querySelector('.admin-filter').addEventListener('click', (e) => {
    const b = e.target.closest('[data-status]');
    if (!b) return;
    st.recipes.status = b.dataset.status;
    st.recipes.page = 1;
    document.querySelectorAll('.admin-filter [data-status]').forEach((x) => {
      x.classList.toggle('active', x === b);
      x.setAttribute('aria-pressed', String(x === b));
    });
    load('recipes');
  });

  /* ---------- 관리 동작 ---------- */
  const ACTS = {
    ban: (b) => ({ action: 'user-ban', body: { id: b.dataset.id, ban: true }, done: '로그인을 정지했어요.', ask: { title: `${b.dataset.label} 님을 정지할까요?`, body: '이 회원은 다시 로그인할 수 없어요. 이미 로그인한 화면은 최대 1시간 뒤에 끊겨요. 언제든 해제할 수 있어요.', ok: '정지하기' } }),
    unban: (b) => ({ action: 'user-ban', body: { id: b.dataset.id, ban: false }, done: '정지를 풀었어요.' }),
    'delete-user': (b) => ({ action: 'user-delete', body: { id: b.dataset.id }, done: '회원을 탈퇴시켰어요.', ask: { title: `${b.dataset.label} 님을 강제 탈퇴시킬까요?`, body: '계정과 즐겨찾기, 레시피, 추천, 후기, 후기 사진이 모두 지워지고 되돌릴 수 없어요.', ok: '탈퇴시키기' } }),
    hide: (b) => ({ action: 'recipe-hide', body: { id: b.dataset.id, hidden: true }, done: '레시피를 숨겼어요. 쓴 사람만 볼 수 있어요.' }),
    show: (b) => ({ action: 'recipe-hide', body: { id: b.dataset.id, hidden: false }, done: '레시피를 다시 공개했어요.' }),
    'delete-recipe': (b) => ({ action: 'recipe-delete', body: { id: b.dataset.id }, done: '레시피를 지웠어요.', ask: { title: `"${b.dataset.label}" 레시피를 지울까요?`, body: '레시피와 그 레시피의 추천, 후기, 후기 사진이 함께 지워지고 되돌릴 수 없어요. 잠시 가리기만 하려면 숨기기를 쓰세요.', ok: '삭제하기' } }),
    'resolve-report': (b) => ({ action: 'report-resolve', body: { id: b.dataset.id, status: 'resolved' }, done: '처리 완료로 표시했어요.' }),
    'dismiss-report': (b) => ({ action: 'report-resolve', body: { id: b.dataset.id, status: 'dismissed' }, done: '신고를 반려했어요.' }),
    'reopen-report': (b) => ({ action: 'report-resolve', body: { id: b.dataset.id, status: 'open' }, done: '신고를 다시 열었어요.' }),
    'delete-review': (b) => ({ action: 'review-delete', body: { id: b.dataset.id }, done: '후기를 지웠어요.', ask: { title: '이 후기를 지울까요?', body: `"${b.dataset.label}…" 후기와 사진이 지워지고 되돌릴 수 없어요.`, ok: '삭제하기' } }),
  };

  $('.admin-main').addEventListener('click', async (e) => {
    const goto = e.target.closest('[data-goto]');
    if (goto) return showTab(goto.dataset.goto);
    const pageBtn = e.target.closest('[data-page]');
    if (pageBtn) {
      st[st.tab].page = Number(pageBtn.dataset.page);
      load(st.tab);
      $(`#tab-${st.tab}`).scrollIntoView({ block: 'start' });
      return;
    }
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'retry') return load(st.tab);
    const a = ACTS[btn.dataset.act]?.(btn);
    if (!a || st.busy) return;
    if (a.ask && !(await confirmAction(a.ask))) return;
    st.busy = true;
    btn.disabled = true;
    try {
      await api(a.action, a.body);
      toast(a.done);
      load(st.tab);
    } catch (err) {
      toast(err.message);
      btn.disabled = false;
    } finally {
      st.busy = false;
    }
  });

  boot();
})();
