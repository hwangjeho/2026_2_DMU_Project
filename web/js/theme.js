// 테마: 시스템 설정 + 기본 · 토마토 · 블루베리 · 흑임자 (각각 라이트/다크). 모두 지면 디자인(css/editorial.css)에 맞춘 색
// <head>에서 바로 실행해 첫 화면부터 저장된 테마로 그립니다. (깜빡임 방지)
// 색 값은 css/editorial.css의 :root[data-theme="…"] 블록에 있고, 여기 bg/accent는 메뉴 미리보기용입니다.

(() => {
  const KEY = 'fridge:theme';
  // id는 저장값이라 바꾸지 않음 (예전부터 있던 tomato=라이트, blueberry·sesame=다크)
  const THEMES = [
    { id: 'system', name: '시스템 설정', bg: '#f8f7f4', accent: '#1a1c18' },
    { id: 'light', group: '기본', mode: '라이트', bg: '#f8f7f4', accent: '#3b4a3f' },
    { id: 'dark', group: '기본', mode: '다크', bg: '#1a1c18', accent: '#a7bcab' },
    { id: 'tomato', group: '토마토', mode: '라이트', bg: '#f7f2ee', accent: '#a5352a' },
    { id: 'tomato-dark', group: '토마토', mode: '다크', bg: '#1d1513', accent: '#f08c75' },
    { id: 'blueberry-light', group: '블루베리', mode: '라이트', bg: '#f5f5f2', accent: '#3a4672' },
    { id: 'blueberry', group: '블루베리', mode: '다크', bg: '#18191f', accent: '#aeb8e2' },
    { id: 'sesame-light', group: '흑임자', mode: '라이트', bg: '#f3f1ec', accent: '#2f2b26' },
    { id: 'sesame', group: '흑임자', mode: '다크', bg: '#161513', accent: '#e2b660' },
  ];
  const byId = Object.fromEntries(THEMES.map((t) => [t.id, t]));
  const root = document.documentElement;
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  let current = 'system';
  try {
    const saved = localStorage.getItem(KEY);
    if (byId[saved]) current = saved;
  } catch {
    /* 저장소를 못 쓰면 시스템 설정 */
  }

  function apply(id) {
    current = id;
    if (id === 'system') root.removeAttribute('data-theme');
    else root.dataset.theme = id;
    // 모바일 브라우저 주소창 색
    const shown = id === 'system' ? byId[systemDark.matches ? 'dark' : 'light'] : byId[id];
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', shown.bg);
  }

  function choose(id) {
    apply(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* 이번 방문 동안만 적용 */
    }
    render();
  }

  apply(current);
  systemDark.addEventListener('change', () => current === 'system' && apply('system'));

  /* ---------- 상단 바의 테마 메뉴 ---------- */
  let btn;
  let menu;

  function option(t, label, wide = false) {
    return `
      <button type="button" class="theme-option${wide ? ' theme-option--wide' : ''}" role="menuitemradio" aria-checked="${t.id === current}"
        aria-label="${t.group ? `${t.group} ${t.mode}` : t.name}" data-theme-id="${t.id}">
        <span class="swatch" style="--sw-bg:${t.bg};--sw-accent:${t.accent}" aria-hidden="true"></span>
        <span>${label}</span>
        ${wide ? '<i class="ph ph-check" aria-hidden="true"></i>' : ''}
      </button>`;
  }

  // 시스템 설정 한 줄 + 맛별로 [라이트] [다크] 한 줄씩
  function render() {
    if (!menu) return;
    const groups = [...new Set(THEMES.filter((t) => t.group).map((t) => t.group))];
    menu.innerHTML = `
      <p class="theme-menu-title">테마</p>
      ${option(THEMES[0], THEMES[0].name, true)}
      ${groups.map((g) => `
        <div class="theme-row" role="group" aria-label="${g}">
          <span class="theme-row-name">${g}</span>
          ${THEMES.filter((t) => t.group === g).map((t) => option(t, t.mode)).join('')}
        </div>`).join('')}`;
  }

  function open(show) {
    menu.hidden = !show;
    btn.setAttribute('aria-expanded', String(show));
    if (show) (menu.querySelector('[aria-checked="true"]') || menu.querySelector('.theme-option')).focus();
  }

  function mount() {
    btn = document.getElementById('theme-btn');
    menu = document.getElementById('theme-menu');
    if (!btn || !menu) return;
    render();

    btn.addEventListener('click', () => open(menu.hidden));

    menu.addEventListener('click', (e) => {
      const opt = e.target.closest('[data-theme-id]');
      if (!opt) return;
      choose(opt.dataset.themeId);
      open(false);
      btn.focus();
    });

    // 키보드: ↑↓ ←→로 이동, Esc로 닫기
    menu.addEventListener('keydown', (e) => {
      const opts = [...menu.querySelectorAll('.theme-option')];
      const i = opts.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); opts[(i + 1) % opts.length].focus(); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); opts[(i - 1 + opts.length) % opts.length].focus(); }
      if (e.key === 'Escape') { open(false); btn.focus(); }
    });

    document.addEventListener('click', (e) => {
      if (!menu.hidden && !e.composedPath().includes(document.getElementById('theme-switch'))) open(false);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
