const Community = (() => {
  const PAGE = 24;
  const NICK_KEY = 'fridge:nickname';
  const cm = { q: '', cuisine: 'all', mine: false, sort: 'new', ing: '', items: [], status: 'idle', error: '', done: false, loaded: false, seq: 0 };

  const so = { ready: null, counts: {}, mine: new Set(), chef: null, reviews: new Map(), sending: false };

  const CHALLENGES = [
    { ing: 'egg', title: '계란 한 판 다 쓰기', text: '계란 한 판을 일주일 안에 다 써 보세요. 계란이 들어간 나만의 레시피를 올리면 챌린지에 참여돼요.' },
    { ing: 'kimchi', title: '신 김치 구출 작전', text: '너무 시어 버린 김치, 버리지 말고 요리로 살려 보세요.' },
    { ing: 'tofu', title: '두부 한 모 끝내기', text: '뜯어 놓은 두부가 상하기 전에! 두부 요리로 한 모를 다 써 보세요.' },
    { ing: 'cabbage', title: '양배추 반 통으로 버티기', text: '양배추 반 통으로 며칠을 버틸 수 있을까요? 볶고, 찌고, 무쳐 보세요.' },
    { ing: 'ramen', title: '라면 업그레이드', text: '봉지 라면 하나를 냉장고 재료로 근사하게 바꿔 보세요.' },
    { ing: 'tuna', title: '참치캔 털기', text: '찬장에 쌓인 참치캔, 이번 주에 하나씩 털어 보세요.' },
    { ing: 'potato', title: '감자 한 봉지 처리반', text: '싹이 나기 전에 감자 한 봉지를 다 써 보세요.' },
    { ing: 'spam', title: '스팸 하나로 세 끼', text: '스팸 한 캔으로 세 끼를 만들어 보세요. 짠맛 조절이 관건!' },
  ];
  const WEEK = 7 * 24 * 60 * 60 * 1000;
  const FIRST_MONDAY = Date.UTC(2026, 0, 5) - 9 * 60 * 60 * 1000;
  function thisChallenge() {
    const n = Math.floor((Date.now() - FIRST_MONDAY) / WEEK);
    const c = CHALLENGES[((n % CHALLENGES.length) + CHALLENGES.length) % CHALLENGES.length];
    const end = FIRST_MONDAY + (n + 1) * WEEK;
    return { ...c, daysLeft: Math.max(1, Math.ceil((end - Date.now()) / (24 * 60 * 60 * 1000))) };
  }

  /* ================= 목록 ================= */
  async function fetchList(reset = true) {
    const seq = ++cm.seq;
    if (reset) {
      cm.items = [];
      cm.done = false;
    }
    cm.status = 'loading';
    render();
    try {
      if (cm.sort === 'popular') {
        const items = await popularList();
        if (seq !== cm.seq) return;
        cm.items = items;
        cm.done = true;
        cm.status = 'idle';
        cm.loaded = true;
        render();
        return;
      }
      const rows = await Store.listUserRecipes({
        q: cm.q,
        cuisine: cm.cuisine,
        mine: cm.mine && Boolean(Store.user),
        ing: cm.ing,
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

  async function popularList() {
    const ranked = Object.entries(so.counts)
      .filter(([id, c]) => id.startsWith('u:') && c.likes > 0)
      .sort((a, b) => b[1].likes - a[1].likes)
      .slice(0, 96);
    if (!ranked.length) return [];
    const rows = await Store.getUserRecipes(ranked.map(([id]) => id.slice(2)));
    const byId = new Map(rememberUserRecipes(rows).map((r) => [r.id, r]));
    return ranked.map(([id]) => byId.get(id)).filter((r) => r
      && (!cm.q || r.name.includes(cm.q))
      && (cm.cuisine === 'all' || r.cuisine === cm.cuisine)
      && (!cm.mine || isMine(r))
      && (!cm.ing || r.lines.some((l) => l.id === cm.ing)));
  }

  function render() {
    $('#cm-sort').hidden = !so.ready;
    $('#cm-sort').innerHTML = [['new', '최신순'], ['popular', '인기순']].map(([v, label]) => `
      <button type="button" class="seg ${cm.sort === v ? 'active' : ''}" data-cm-sort="${v}" aria-pressed="${cm.sort === v}">${label}</button>`).join('');
    const filter = $('#cm-filter');
    filter.hidden = !cm.ing;
    if (cm.ing) {
      filter.innerHTML = `${icon('funnel')}<span><b>${esc(withJosa(shortIng(cm.ing), '이/가'))}</b> 들어간 챌린지 레시피만 보는 중</span>
        <button type="button" class="btn-link" data-action="cm-clear-ing">모두 보기</button>`;
    }
    renderHighlights();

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
          : cm.sort === 'popular'
            ? ['아직 추천받은 레시피가 없어요', '마음에 드는 레시피에 추천을 눌러 주세요. 인기순으로 모여요.']
            : cm.ing
              ? ['아직 챌린지 레시피가 없어요', '이번 주 챌린지의 첫 레시피를 올려 보세요.']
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

  $('#cm-sort').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-cm-sort]');
    if (!tab || tab.dataset.cmSort === cm.sort) return;
    cm.sort = tab.dataset.cmSort;
    fetchList();
  });

  $('#cm-more').addEventListener('click', () => fetchList(false));

  /* ================= 목록 위: 이번 주 챌린지, 인기 레시피, 이달의 셰프 ================= */
  const shortIng = (id) => info(id).name.replace(/\s*\(.*\)$/, '');

  function renderHighlights() {
    const box = $('#cm-highlights');
    const c = thisChallenge();
    const name = shortIng(c.ing);
    const weekTop = so.ready
      ? Object.entries(so.counts).filter(([id, x]) => x.week_likes > 0 && getRecipe(id)).sort((a, b) => b[1].week_likes - a[1].week_likes).slice(0, 3)
      : [];
    box.innerHTML = `
      <section class="hl-card hl-challenge" aria-labelledby="hl-ch-title">
        <p class="hl-kicker">${icon('flag-banner')}이번 주 챌린지 <span class="hl-dday">D-${c.daysLeft}</span></p>
        <h2 id="hl-ch-title">${esc(c.title)}</h2>
        <p class="hl-text">${esc(c.text)}</p>
        <div class="hl-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="challenge-new" data-ing="${c.ing}">${icon('plus')}챌린지 레시피 올리기</button>
          <button type="button" class="btn btn-ghost btn-sm ${cm.ing === c.ing ? 'is-on' : ''}" data-action="challenge-list" data-ing="${c.ing}">참여 레시피 보기</button>
          <a class="btn-link" href="/ingredient/${c.ing}">${esc(name)} 기본 레시피</a>
        </div>
      </section>
      ${so.ready ? `
      <section class="hl-card" aria-labelledby="hl-top-title">
        <p class="hl-kicker">${icon('fire')}이번 주 인기</p>
        <h2 id="hl-top-title" class="visually-hidden">이번 주 인기 레시피</h2>
        ${weekTop.length ? `<ol class="hl-rank">${weekTop.map(([id, x], i) => `
          <li><button type="button" data-action="open-recipe" data-id="${esc(id)}"><b>${i + 1}</b><span>${esc(adapted(getRecipe(id)).name)}</span><small>${icon('thumbs-up')}${x.week_likes}</small></button></li>`).join('')}</ol>`
          : '<p class="hl-text">이번 주에는 아직 추천이 없어요. 맛있었던 레시피에 추천을 눌러 주세요.</p>'}
      </section>
      <section class="hl-card" aria-labelledby="hl-chef-title">
        <p class="hl-kicker">${icon('crown-simple')}이달의 자취 셰프</p>
        ${so.chef
          ? `<h2 id="hl-chef-title" class="hl-chef">${esc(so.chef.author_name)}</h2><p class="hl-text">이번 달 추천 ${so.chef.likes}개, 레시피 ${so.chef.recipes}개</p>`
          : '<h2 id="hl-chef-title" class="visually-hidden">이달의 자취 셰프</h2><p class="hl-text">이번 달 첫 추천을 받는 레시피의 주인공이 이달의 셰프가 돼요.</p>'}
      </section>` : ''}`;
    box.classList.toggle('is-solo', !so.ready);
  }

  async function loadTopRecipes() {
    const need = Object.entries(so.counts).filter(([id, x]) => id.startsWith('u:') && x.week_likes > 0 && !state.userRecipes.has(id)).map(([id]) => id.slice(2));
    if (need.length) rememberUserRecipes(await Store.getUserRecipes(need.slice(0, 30)));
  }

  /* ================= 추천 ================= */
  async function loadSocial() {
    try {
      const counts = await Store.likeCounts();
      if (!counts) {
        so.ready = false;
        return;
      }
      so.counts = counts;
      so.mine = new Set((await Store.myLikes()) || []);
      so.chef = await Store.chefOfMonth().catch(() => null);
      so.ready = true;
      await loadTopRecipes().catch(() => null);
    } catch {
      so.ready = false;
    } finally {
      renderResults();
      renderFavorites();
      if (cm.loaded) render();
      if (state.dialog) mountRecipe(state.dialog.id);
    }
  }

  function likeButtonHTML(id) {
    const on = so.mine.has(id);
    const n = so.counts[id]?.likes || 0;
    return `<button type="button" class="btn btn-ghost btn-sm ${on ? 'is-on' : ''}" data-action="toggle-like" aria-pressed="${on}">
      <i class="${on ? 'ph-fill' : 'ph'} ph-thumbs-up" aria-hidden="true"></i>추천${n ? ` <span class="like-n">${n}</span>` : ''}</button>`;
  }

  async function toggleLike() {
    if (!so.ready) return;
    if (!Store.user) {
      recipeDialog.close();
      openAuth('추천은 로그인 후 누를 수 있어요.');
      return;
    }
    const id = state.dialog.id;
    const on = !so.mine.has(id);
    const c = (so.counts[id] ||= { likes: 0, week_likes: 0 });
    const apply = (yes) => {
      if (yes) so.mine.add(id);
      else so.mine.delete(id);
      c.likes = Math.max(0, c.likes + (yes ? 1 : -1));
      c.week_likes = Math.max(0, c.week_likes + (yes ? 1 : -1));
      mountRecipe(id);
    };
    apply(on);
    try {
      await Store.setLike(id, on);
      if (on) toast('추천했어요. 이번 주 인기 레시피에 반영돼요.');
    } catch (err) {
      apply(!on);
      toast(err.message);
    }
    renderResults();
    if (cm.loaded) render();
  }

  /* ================= 따라 만들기 후기 ================= */
  function mountRecipe(id) {
    const slot = $('#like-slot');
    if (slot) slot.innerHTML = so.ready ? likeButtonHTML(id) : '';
    const box = $('#reviews');
    if (!box) return;
    box.hidden = !so.ready;
    if (!so.ready) return;
    const list = so.reviews.get(id);
    if (list === undefined) {
      so.reviews.set(id, 'loading');
      Store.listReviews(id)
        .then((rows) => so.reviews.set(id, rows || []))
        .catch(() => so.reviews.set(id, 'error'))
        .finally(() => state.dialog?.id === id && mountRecipe(id));
    }
    box.innerHTML = reviewsHTML(id, so.reviews.get(id));
  }

  const starsHTML = (v) => ((n) => `<span class="stars" role="img" aria-label="5점 만점에 ${n}점">${'★'.repeat(n)}<span class="stars-off">${'★'.repeat(5 - n)}</span></span>`)(Math.min(5, Math.max(1, Math.round(Number(v) || 1))));

  function ratingSummary(items) {
    const rated = items.filter((rv) => rv.rating);
    if (!rated.length) return '';
    const avg = rated.reduce((a, rv) => a + rv.rating, 0) / rated.length;
    return `<span class="rating-avg" aria-label="평균 별점 ${avg.toFixed(1)}점, ${rated.length}명"><span aria-hidden="true">★</span>${avg.toFixed(1)}<small>(${rated.length})</small></span>`;
  }

  function reviewsHTML(id, list) {
    const items = Array.isArray(list) ? list : [];
    const form = Store.user
      ? `<form class="review-form" data-review-form>
          <fieldset class="star-input">
            <legend>별점</legend>
            <div class="star-row">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" id="rv-star-${n}" name="rvRating" value="${n}" class="visually-hidden" /><label for="rv-star-${n}" title="${n}점"><span aria-hidden="true">★</span><span class="visually-hidden">${n}점</span></label>`).join('')}</div>
          </fieldset>
          <label class="visually-hidden" for="rv-body">후기</label>
          <textarea id="rv-body" rows="2" maxlength="200" placeholder="만들어 본 소감을 남겨 주세요. (예: 대파 대신 양파를 넣어도 맛있어요)"></textarea>
          <div class="review-form-row">
            <label class="visually-hidden" for="rv-nick">닉네임</label>
            <input id="rv-nick" type="text" maxlength="20" placeholder="닉네임" value="${esc(Store.profile?.nickname || load(NICK_KEY, ''))}" autocomplete="nickname" ${Store.profile ? 'readonly title="회원 정보의 닉네임으로 올라가요"' : ''} />
            <label class="btn btn-ghost btn-sm review-photo">${icon('camera')}<span>사진</span><input type="file" accept="image/*" hidden /></label>
            <button type="submit" class="btn btn-primary btn-sm">후기 남기기</button>
          </div>
          <label class="consent rv-consent"><input type="checkbox" name="rvAgree" /><span><b>[필수]</b> 후기와 사진은 누구나 볼 수 있어요. 공개에 동의해요.</span></label>
          <p class="review-photo-name" aria-live="polite"></p>
        </form>`
      : `<p class="review-login">${icon('camera')}<span>만들어 봤다면 사진과 함께 후기를 남겨 주세요.</span><button type="button" class="btn btn-ghost btn-sm" data-action="login">로그인하고 후기 쓰기</button></p>`;
    return `
      <h3 id="reviews-title" class="r-section-title">따라 만들어 봤어요 ${items.length ? `<span class="count muted">${items.length}</span>` : ''}${ratingSummary(items)}</h3>
      ${form}
      ${list === 'loading' ? '<p class="note">후기를 불러오는 중이에요…</p>' : ''}
      ${list === 'error' ? '<p class="note">후기를 불러오지 못했어요.</p>' : ''}
      ${items.length ? `<ul class="review-list">${items.map((rv) => `
        <li class="review">
          ${safeUrl(rv.photo_url) ? `<a class="review-img" href="${esc(safeUrl(rv.photo_url))}" target="_blank" rel="noopener"><img src="${esc(safeUrl(rv.photo_url))}" alt="${esc(rv.author_name)} 님이 만든 사진" loading="lazy" /></a>` : ''}
          <div class="review-main">
            <p class="review-meta"><b>${esc(rv.author_name)}</b><span>${new Date(rv.created_at).toLocaleDateString('ko-KR')}</span>
              ${Store.user && rv.user_id === Store.user.id
                ? `<button type="button" class="btn-link danger" data-action="delete-review" data-rv="${esc(rv.id)}">지우기</button>`
                : `<button type="button" class="btn-link review-report" data-action="report" data-type="review" data-target="${esc(rv.id)}">신고</button>`}</p>
            ${rv.rating ? starsHTML(rv.rating) : ''}
            <p class="review-body">${esc(rv.body)}</p>
          </div>
        </li>`).join('')}</ul>`
        : list === 'loading' || list === 'error' ? '' : '<p class="note">아직 후기가 없어요. 첫 번째로 만들어 보고 남겨 주세요.</p>'}`;
  }

  async function shrinkPhoto(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('사진을 읽지 못했어요.'))), 'image/jpeg', 0.82));
  }

  document.addEventListener('change', (e) => {
    if (!e.target.matches('.review-photo input')) return;
    const file = e.target.files[0];
    const label = e.target.closest('form').querySelector('.review-photo-name');
    if (file && !file.type.startsWith('image/')) {
      e.target.value = '';
      label.textContent = '사진 파일만 올릴 수 있어요.';
      return;
    }
    if (file && file.size > 20 * 1024 * 1024) {
      e.target.value = '';
      label.textContent = '20MB 이하 사진을 골라 주세요.';
      return;
    }
    label.textContent = file ? `사진: ${file.name}` : '';
  });

  /* ---------- 신고 ---------- */
  const reportDialog = $('#report-dialog');
  const reportForm = $('#report-form');
  let reportTarget = null;

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="report"]');
    if (!btn) return;
    if (!Store.user) {
      openAuth('신고하려면 로그인해 주세요. 보는 건 로그인 없이도 돼요.');
      return;
    }
    reportTarget = { type: btn.dataset.type, id: btn.dataset.target };
    reportForm.reset();
    $('#report-msg').textContent = '';
    $('#report-msg').classList.remove('is-ok');
    $('#report-submit').disabled = false;
    $('#report-title').textContent = reportTarget.type === 'review' ? '후기 신고하기' : '레시피 신고하기';
    reportDialog.showModal();
    reportForm.querySelector('[name="reason"]').focus();
  });

  reportDialog.addEventListener('click', (e) => {
    if (e.target === reportDialog || e.target.closest('[data-close]')) reportDialog.close();
  });

  reportForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#report-msg');
    const reason = reportForm.querySelector('[name="reason"]:checked')?.value;
    if (!reason) {
      msg.textContent = '신고 이유를 골라 주세요.';
      reportForm.querySelector('[name="reason"]').focus();
      return;
    }
    const submit = $('#report-submit');
    submit.disabled = true;
    try {
      await Store.report({ ...reportTarget, reason, detail: $('#report-detail').value.trim().slice(0, 200) });
      reportDialog.close();
      toast('신고를 받았어요. 운영자가 확인할게요.');
    } catch (err) {
      msg.textContent = err.message;
      submit.disabled = false;
    }
  });

  document.addEventListener('submit', async (e) => {
    if (!e.target.matches('[data-review-form]')) return;
    e.preventDefault();
    if (so.sending) return;
    const form = e.target;
    const id = state.dialog?.id;
    const body = form.querySelector('textarea').value.trim().replace(/\s+/g, ' ');
    const nick = form.querySelector('#rv-nick').value.trim();
    const file = form.querySelector('.review-photo input').files[0];
    const msg = form.querySelector('.review-photo-name');
    if (!id) return;
    if (!body) return form.querySelector('textarea').focus();
    if (!nick) {
      msg.textContent = '후기에 보일 닉네임을 적어 주세요.';
      return form.querySelector('#rv-nick').focus();
    }
    const rating = Number(form.querySelector('[name="rvRating"]:checked')?.value) || 0;
    if (!rating) {
      msg.textContent = '별점을 골라 주세요.';
      return form.querySelector('[name="rvRating"]').focus();
    }
    if (!form.querySelector('[name="rvAgree"]').checked) {
      msg.textContent = '후기가 공개된다는 안내에 동의해 주세요.';
      return form.querySelector('[name="rvAgree"]').focus();
    }
    so.sending = true;
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    msg.textContent = file ? '사진을 올리는 중이에요…' : '';
    try {
      const photo = file ? await shrinkPhoto(file) : null;
      await Store.addReview({ recipe_id: id, author_name: nick, body, photo, rating });
      save(NICK_KEY, nick);
      so.reviews.delete(id);
      toast('후기를 남겼어요. 고마워요!');
      mountRecipe(id);
    } catch (err) {
      msg.textContent = err.message;
      submit.disabled = false;
    } finally {
      so.sending = false;
    }
  });

  async function deleteReview(rvId) {
    const id = state.dialog?.id;
    const rv = (so.reviews.get(id) || []).find?.((x) => x.id === rvId);
    if (!rv || !confirm('이 후기를 지울까요?')) return;
    try {
      await Store.deleteReview(rv);
      so.reviews.delete(id);
      mountRecipe(id);
      toast('후기를 지웠어요.');
    } catch (err) {
      toast(err.message);
    }
  }

  function promptReview() {
    if (!so.ready || !recipeDialog.open) return;
    const box = $('#reviews');
    box?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    box?.querySelector('textarea')?.focus({ preventScroll: true });
  }

  /* ================= 작성, 수정 폼 ================= */
  const ed = {
    dialog: $('#editor-dialog'),
    form: $('#editor-form'),
    items: $('#ed-items'),
    steps: $('#ed-steps'),
    editing: null,
    dirty: false,
    photo: null,
    removePhoto: false,
    photoUrl: null,
    photoBusy: false,
  };

  /* ---------- 완성 사진 ---------- */
  function showEdPhoto(src) {
    if (ed.photoUrl) URL.revokeObjectURL(ed.photoUrl);
    ed.photoUrl = src?.startsWith('blob:') ? src : null;
    $('#ed-photo-preview').hidden = !src;
    $('#ed-photo-img').src = src || '';
    $('#ed-photo-label').textContent = src ? '다른 사진으로 바꾸기' : '사진 고르기';
  }

  function resetEdPhoto(row) {
    ed.photo = null;
    ed.removePhoto = false;
    $('#ed-photo-input').value = '';
    showEdPhoto(safeUrl(row?.photo_url) || null);
  }

  $('#ed-photo-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return void ($('#ed-msg').textContent = '사진 파일만 올릴 수 있어요.');
    if (file.size > 20 * 1024 * 1024) return void ($('#ed-msg').textContent = '20MB 이하 사진을 골라 주세요.');
    ed.photoBusy = true;
    $('#ed-photo-label').textContent = '사진 줄이는 중...';
    try {
      const blob = await shrinkPhoto(file);
      ed.photo = blob;
      ed.removePhoto = false;
      ed.dirty = true;
      $('#ed-msg').textContent = '';
      showEdPhoto(URL.createObjectURL(blob));
    } catch {
      $('#ed-msg').textContent = '사진을 읽지 못했어요. 다른 사진을 골라 주세요.';
      $('#ed-photo-label').textContent = $('#ed-photo-preview').hidden ? '사진 고르기' : '다른 사진으로 바꾸기';
    } finally {
      ed.photoBusy = false;
    }
  });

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

  $('#ing-names').innerHTML = [...new Set([...INGREDIENTS, ...Object.values(ALWAYS)].map((i) => i.name.replace(/\s*\(.*\)$/, '')))]
    .map((n) => `<option value="${esc(n)}"></option>`).join('');

  function itemRow(it = {}) {
    const unit = UNITS.includes(it.unit) ? it.unit : '밥숟가락';
    return `
      <li class="ed-row">
        <input class="ed-ing-name" type="text" list="ing-names" maxlength="30" placeholder="재료 이름" aria-label="재료 이름" value="${esc(it.name || '')}" />
        <input class="ed-qty" type="number" inputmode="decimal" min="0" max="99" step="0.25" aria-label="양" value="${unit === '약간' ? '' : Number(it.qty) || 1}" ${unit === '약간' ? 'disabled' : ''} />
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
    f.querySelector('#ed-author').value = v.author_name || Store.profile?.nickname || load(NICK_KEY, '');
    const authorEl = f.querySelector('#ed-author');
    authorEl.readOnly = Boolean(Store.profile);
    if (Store.profile) authorEl.value = Store.profile.nickname;
    $('#ed-author-help').textContent = Store.profile ? '회원 정보의 닉네임으로 올라가요.' : '이메일은 공개되지 않아요.';
    f.querySelector('#ed-minutes').value = v.minutes;
    f.querySelector('#ed-servings').value = v.base_servings;
    f.querySelector('#ed-kcal').value = v.kcal ?? '';
    f.querySelector('#ed-tip').value = v.tip || '';
    f.querySelectorAll('[name="ed-cuisine"]').forEach((r) => (r.checked = r.value === v.cuisine));
    f.querySelectorAll('[name="ed-level"]').forEach((r) => (r.checked = Number(r.value) === v.level));
    f.querySelectorAll('[name="ed-tool"]').forEach((c) => (c.checked = v.tools.includes(c.value)));
    ed.items.innerHTML = v.items.map(itemRow).join('');
    ed.steps.innerHTML = v.steps.map(stepRow).join('');
    resetEdPhoto(row);
    renumber();
    $('#ed-msg').textContent = '';
    $('#ed-agree').checked = Boolean(ed.editing);
    $('#editor-title').textContent = ed.editing ? '레시피 고치기' : '레시피 만들기';
    $('#ed-submit').textContent = ed.editing ? '저장하기' : '올리기';
    ed.dirty = false;
  }

  function openEditor(recipe = null, template = null) {
    if (!Store.user) {
      openAuth('레시피를 올리려면 로그인해 주세요. 보는 건 로그인 없이도 돼요.');
      return;
    }
    ed.editing = recipe;
    fill(recipe?.row || template);
    ed.dialog.showModal();
    ed.form.querySelector('.editor-body').scrollTop = 0;
    $('#ed-name').focus();
  }

  function closeEditor() {
    if (ed.dirty && !confirm('작성 중인 내용이 사라져요. 닫을까요?')) return;
    ed.dirty = false;
    ed.dialog.close();
  }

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
    if (!$('#ed-agree').checked) return fail('레시피가 공개된다는 안내에 동의해 주세요.', $('#ed-agree'));
    if (ed.photoBusy) return fail('사진을 준비하고 있어요. 잠시 후 다시 눌러 주세요.');
    const submit = $('#ed-submit');
    submit.disabled = true;
    $('#ed-msg').textContent = ed.photo ? '사진을 올리는 중이에요...' : '';
    try {
      const row = await Store.saveUserRecipe(fields, ed.editing?.uuid, {
        photo: ed.photo,
        removePhoto: ed.removePhoto,
        oldPath: ed.editing?.row?.photo_path || null,
      });
      $('#ed-msg').textContent = '';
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
      case 'photo-remove':
        ed.photo = null;
        ed.removePhoto = Boolean(ed.editing?.row?.photo_url);
        ed.dirty = true;
        showEdPhoto(null);
        $('#ed-photo-input').focus();
        return;
    }
    renumber();
  });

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
      await Store.deleteUserRecipe(r.uuid, r.row?.photo_path || null);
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
      case 'toggle-like':
        toggleLike();
        break;
      case 'delete-review':
        deleteReview(el.dataset.rv);
        break;
      case 'challenge-new': {
        const ing = el.dataset.ing;
        openEditor(null, { items: [{ name: shortIng(ing), ing, qty: 1, unit: '개' }, {}, {}] });
        break;
      }
      case 'challenge-list':
        cm.ing = cm.ing === el.dataset.ing ? '' : el.dataset.ing;
        fetchList();
        break;
      case 'cm-clear-ing':
        cm.ing = '';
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
    so.reviews.clear();
    loadSocial();
  });

  return {
    show() {
      if (!cm.loaded && cm.status !== 'loading') fetchList();
      else render();
    },
    repaint,
    openEditor,
    openFromLink,
    mountRecipe,
    promptReview,
    loadSocial,
    likes: (id) => so.counts[id]?.likes || 0,
  };
})();

Community.openFromLink();
Store.ready.then(Community.loadSocial);
