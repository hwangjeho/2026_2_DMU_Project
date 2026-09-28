/*
 * 셸(창 관리자)
 *  - PC: 바탕화면 아이콘(더블클릭), 창 드래그·크기 조절·최소화·최대화, 작업표시줄, 시작 메뉴
 *  - 모바일: 홈 화면 아이콘(탭), 전체화면 앱, ← 버튼·홈 바·휴대폰 뒤로가기로 닫기
 *
 * 앱 등록:
 *   Shell.register({
 *     id: 'feed', title: '피드', icon: 'home', color: 'linear-gradient(...)',
 *     width: 560, height: 700,                      // PC 창 기본 크기
 *     instanceKey: (params, session) => '...',      // (선택) 같은 앱을 여러 창으로 열 때 구분값
 *     mount(body, ctx) { ...; return cleanup; },    // body에 화면을 그림. 닫힐 때 cleanup() 호출
 *   });
 *   ctx = { session: { user, profile }, params, shell: Shell, setTitle(text), close() }
 */
const Shell = (() => {
  const MIN_W = 320;
  const MIN_H = 240;

  const els = {
    shell: $('#shell'),
    grid: $('#app-grid'),
    layer: $('#window-layer'),
    taskApps: $('#taskbar-apps'),
    startBtn: $('#start-btn'),
    startMenu: $('#start-menu'),
    startApps: $('#start-apps'),
    template: $('#tpl-window'),
  };

  const apps = new Map();     // id → 앱 정의
  const windows = new Map();  // key → 열린 창 상태
  let session = null;
  let activeKey = null;
  let zTop = 10;
  let cascade = 0;
  // 모바일에서 앱을 열 때마다 history에 한 칸씩 쌓아 휴대폰 "뒤로가기"로 닫히게 합니다
  let historyDepth = 0;

  function register(app) {
    apps.set(app.id, app);
  }

  function mount(nextSession) {
    session = nextSession;
    renderLaunchers();
    renderProfile();
    history.replaceState({ snsDepth: 0 }, '');
    historyDepth = 0;
    els.shell.hidden = false;
  }

  function unmount() {
    [...windows.values()].forEach((win) => close(win, { animate: false }));
    rewindHistory(0);
    toggleStartMenu(false);
    els.shell.hidden = true;
    session = null;
  }

  function setProfile(profile) {
    session.profile = profile;
    renderProfile();
  }

  async function logout() {
    try {
      await Api.auth.signOut();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  // ---------- 런처: 바탕화면/홈 화면 아이콘, 작업표시줄, 시작 메뉴 ----------
  function appIcon(app, className) {
    const el = h('span', { class: className }, Icons.el(app.icon));
    el.style.setProperty('--app-color', app.color);
    return el;
  }

  function renderLaunchers() {
    const list = [...apps.values()];

    els.grid.replaceChildren(...list.map((app) => {
      let pointerType = 'mouse';
      return h('button', {
        class: 'launcher',
        type: 'button',
        title: `${app.title} — 더블클릭해서 열기`,
        onpointerdown: (e) => { pointerType = e.pointerType; },
        onclick: (e) => {
          // PC 마우스: 더블클릭 / 모바일·터치·키보드(Enter): 한 번에 열기
          if (isMobileLayout() || pointerType === 'touch' || e.detail === 0 || e.detail === 2) open(app.id);
        },
      }, appIcon(app, 'launcher-icon'), h('span', { class: 'launcher-label' }, app.title));
    }));

    els.taskApps.replaceChildren(...list.map((app) => h('button', {
      class: 'task-btn',
      type: 'button',
      title: app.title,
      'aria-label': app.title,
      dataset: { app: app.id },
      onclick: () => onTaskbarClick(app.id),
    }, appIcon(app, 'task-icon'))));

    els.startApps.replaceChildren(...list.map((app) => h('button', {
      class: 'start-app',
      type: 'button',
      onclick: () => open(app.id),
    }, appIcon(app, 'start-app-icon'), h('span', {}, app.title))));

    updateTaskbar();
  }

  function renderProfile() {
    const { user, profile } = session;
    $$('[data-profile-name]').forEach((el) => { el.textContent = profile.username; });
    $$('[data-profile-email]').forEach((el) => { el.textContent = user.email; });
    $$('[data-profile-avatar]').forEach((el) => el.replaceChildren(Avatar(profile, el.dataset.profileAvatar)));
  }

  function toggleStartMenu(force) {
    const show = force ?? els.startMenu.hidden;
    els.startMenu.hidden = !show;
    els.startBtn.setAttribute('aria-expanded', String(show));
  }

  // 작업표시줄 버튼: 안 열려 있으면 열기 → 앞에 있으면 최소화 → 뒤에 있으면 앞으로
  function onTaskbarClick(appId) {
    const top = windowsOf(appId)[0];
    if (!top) open(appId);
    else if (top.key === activeKey && !top.minimized) minimize(top);
    else focus(top);
  }

  function windowsOf(appId) {
    return [...windows.values()].filter((w) => w.app.id === appId).sort((a, b) => b.z - a.z);
  }

  function updateTaskbar() {
    $$('.task-btn', els.taskApps).forEach((btn) => {
      const appWindows = windowsOf(btn.dataset.app);
      btn.classList.toggle('is-open', appWindows.length > 0);
      btn.classList.toggle('is-active', appWindows.some((w) => w.key === activeKey));
    });
    els.shell.classList.toggle('has-window', [...windows.values()].some((w) => !w.minimized));
  }

  // ---------- 창 열기/닫기 ----------
  function open(appId, params = {}) {
    const app = apps.get(appId);
    if (!app || !session) return null;
    toggleStartMenu(false);

    const key = app.instanceKey ? `${appId}:${app.instanceKey(params, session)}` : appId;
    const win = windows.get(key) ?? createWindow(app, key, params);
    const alreadyInFront = win.key === activeKey && !win.minimized;
    if (isMobileLayout() && !alreadyInFront) pushHistory(win);
    focus(win);
    return win;
  }

  function createWindow(app, key, params) {
    const el = els.template.content.firstElementChild.cloneNode(true);
    Icons.hydrate(el);
    el.querySelector('.window-icon').replaceWith(appIcon(app, 'window-icon'));

    const win = { key, app, el, params, geom: null, z: 0, depth: 0, minimized: false, maximized: false, cleanup: null };
    windows.set(key, win);
    els.layer.append(el);
    setTitle(win, app.title);
    setGeometry(win, initialGeometry(app));

    el.addEventListener('pointerdown', () => { if (activeKey !== key) focus(win); });
    const titlebar = el.querySelector('.window-titlebar');
    titlebar.addEventListener('pointerdown', (e) => startDrag(win, e));
    titlebar.addEventListener('dblclick', (e) => {
      if (!isMobileLayout() && !e.target.closest('button')) toggleMaximize(win);
    });
    el.querySelector('[data-action="minimize"]').addEventListener('click', () => minimize(win));
    el.querySelector('[data-action="maximize"]').addEventListener('click', () => toggleMaximize(win));
    el.querySelector('[data-action="close"]').addEventListener('click', () => requestClose(win));
    el.querySelector('.win-back').addEventListener('click', () => requestClose(win));
    el.querySelector('.home-indicator').addEventListener('click', goHome);
    el.querySelector('.window-resize').addEventListener('pointerdown', (e) => startResize(win, e));

    const ctx = {
      session,
      params,
      shell: Shell,
      setTitle: (title) => setTitle(win, title),
      close: () => requestClose(win),
    };
    win.cleanup = app.mount(el.querySelector('.window-body'), ctx) || null;
    return win;
  }

  function setTitle(win, title) {
    win.el.querySelector('.window-title').textContent = title;
    win.el.setAttribute('aria-label', title);
  }

  function focus(win) {
    win.minimized = false;
    win.el.classList.remove('is-minimized');
    if (activeKey !== win.key) {
      win.z = ++zTop;
      win.el.style.zIndex = win.z;
      activeKey = win.key;
    }
    windows.forEach((w) => w.el.classList.toggle('is-active', w === win));
    updateTaskbar();
  }

  function focusTopmost() {
    const next = [...windows.values()].filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0];
    if (next) focus(next);
    else updateTaskbar();
  }

  function minimize(win) {
    win.minimized = true;
    win.el.classList.add('is-minimized');
    win.el.classList.remove('is-active');
    if (activeKey === win.key) {
      activeKey = null;
      focusTopmost();
    }
    updateTaskbar();
  }

  function toggleMaximize(win) {
    win.maximized = !win.maximized;
    win.el.classList.toggle('is-maximized', win.maximized);
    const button = win.el.querySelector('[data-action="maximize"]');
    const label = win.maximized ? '이전 크기로' : '최대화';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.replaceChildren(Icons.el(win.maximized ? 'restore' : 'maximize'));
  }

  function close(win, { animate = true } = {}) {
    if (!windows.has(win.key)) return;
    windows.delete(win.key);
    try {
      win.cleanup?.();
    } catch (error) {
      console.error(error);
    }
    if (animate) {
      win.el.classList.add('is-closing');
      setTimeout(() => win.el.remove(), 200);
    } else {
      win.el.remove();
    }
    if (activeKey === win.key) {
      activeKey = null;
      focusTopmost();
    }
    updateTaskbar();
  }

  // ---------- 모바일 뒤로가기 연동 ----------
  function pushHistory(win) {
    win.depth = ++historyDepth;
    history.pushState({ snsDepth: historyDepth }, '');
  }

  // 화면의 ← / × 버튼으로 닫을 때: 창을 닫고, 쌓아둔 history도 그만큼 되돌립니다
  function requestClose(win) {
    close(win);
    rewindHistory(win.depth - 1);
  }

  function goHome() {
    [...windows.values()].forEach((win) => close(win));
    rewindHistory(0);
  }

  function rewindHistory(depth) {
    if (depth < 0 || depth >= historyDepth) return;
    const delta = depth - historyDepth;
    historyDepth = depth;
    history.go(delta);
  }

  // 휴대폰/브라우저의 뒤로가기: 그 시점 이후에 연 앱을 닫습니다
  window.addEventListener('popstate', (e) => {
    const depth = e.state?.snsDepth ?? 0;
    [...windows.values()].forEach((win) => { if (win.depth > depth) close(win); });
    historyDepth = depth;
  });

  // ---------- 창 위치·크기 (PC) ----------
  function layerSize() {
    return { width: els.layer.clientWidth || window.innerWidth, height: els.layer.clientHeight || window.innerHeight };
  }

  function initialGeometry(app) {
    const area = layerSize();
    const w = Math.max(MIN_W, Math.min(app.width || 480, area.width - 32));
    const h = Math.max(MIN_H, Math.min(app.height || 560, area.height - 32));
    const step = (cascade++ % 6) * 32; // 새 창을 조금씩 비껴서 열기
    return {
      x: Math.round(Math.max(16, Math.min((area.width - w) / 2 - 80 + step, area.width - w - 16))),
      y: Math.round(Math.max(16, Math.min((area.height - h) / 2 - 60 + step, area.height - h - 16))),
      w,
      h,
    };
  }

  // 창이 화면 밖으로 완전히 사라지지 않게 (제목표시줄 일부는 항상 보이게)
  function clampGeometry({ x, y, w, h }) {
    const area = layerSize();
    w = Math.max(MIN_W, Math.min(w, area.width));
    h = Math.max(MIN_H, Math.min(h, area.height));
    x = Math.min(Math.max(x, 100 - w), area.width - 100);
    y = Math.min(Math.max(y, 0), area.height - 40);
    return { x, y, w, h };
  }

  function setGeometry(win, geom) {
    win.geom = geom;
    for (const [name, value] of Object.entries(geom)) win.el.style.setProperty(`--${name}`, `${value}px`);
  }

  function startDrag(win, e) {
    if (isMobileLayout() || win.maximized || e.button !== 0 || e.target.closest('button')) return;
    trackPointer(win, e, (dx, dy, start) => clampGeometry({ ...start, x: start.x + dx, y: start.y + dy }));
  }

  function startResize(win, e) {
    if (isMobileLayout() || win.maximized || e.button !== 0) return;
    trackPointer(win, e, (dx, dy, start) => clampGeometry({ ...start, w: start.w + dx, h: start.h + dy }));
  }

  function trackPointer(win, e, nextGeometry) {
    e.preventDefault();
    const target = e.currentTarget;
    const startX = e.clientX;
    const startY = e.clientY;
    const start = { ...win.geom };
    target.setPointerCapture(e.pointerId);
    win.el.classList.add('is-moving');

    const move = (ev) => setGeometry(win, nextGeometry(ev.clientX - startX, ev.clientY - startY, start));
    const end = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', end);
      target.removeEventListener('pointercancel', end);
      win.el.classList.remove('is-moving');
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  }

  window.addEventListener('resize', debounce(() => {
    if (!isMobileLayout()) windows.forEach((win) => setGeometry(win, clampGeometry(win.geom)));
  }, 100));

  // ---------- 공통 이벤트 ----------
  els.startBtn.addEventListener('click', () => toggleStartMenu());

  document.addEventListener('pointerdown', (e) => {
    if (!els.startMenu.hidden && !els.startMenu.contains(e.target) && !els.startBtn.contains(e.target)) toggleStartMenu(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggleStartMenu(false);
  });

  // HTML에서 data-open="앱id" / data-logout 으로 바로 쓸 수 있게
  els.shell.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-open]');
    if (opener) open(opener.dataset.open);
    if (e.target.closest('[data-logout]')) logout();
  });

  return {
    register,
    mount,
    unmount,
    open,
    setProfile,
    logout,
    isMobile: isMobileLayout,
  };
})();
