(() => {
  const KEY = 'fridge:theme';
  const THEMES = [
    { id: 'system', name: '시스템 설정', bg: '#f8f7f4', accent: '#1a1c18' },
    { id: 'light', group: '기본', mode: '라이트', bg: '#f8f7f4', accent: '#3b4a3f' },
    { id: 'dark', group: '기본', mode: '다크', bg: '#121316', accent: '#ccff00' },
    { id: 'tomato', group: '토마토', mode: '라이트', bg: '#f7f2ee', accent: '#a5352a' },
    { id: 'tomato-dark', group: '토마토', mode: '다크', bg: '#1d1513', accent: '#f08c75' },
    { id: 'blueberry-light', group: '블루베리', mode: '라이트', bg: '#f5f5f2', accent: '#3a4672' },
    { id: 'blueberry', group: '블루베리', mode: '다크', bg: '#18191f', accent: '#aeb8e2' },
    { id: 'sesame-light', group: '흑임자', mode: '라이트', bg: '#f3f1ec', accent: '#2f2b26' },
    { id: 'sesame', group: '흑임자', mode: '다크', bg: '#161513', accent: '#e2b660' },
    { id: 'swiss', group: '팝', mode: '스위스', bg: '#f8f7f4', accent: '#00e676' },
    { id: 'sand', group: '팝', mode: '샌드', bg: '#f4efea', accent: '#ff0055' },
  ];
  const byId = Object.fromEntries(THEMES.map((t) => [t.id, t]));
  const root = document.documentElement;
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  let current = 'system';
  try {
    const saved = localStorage.getItem(KEY);
    if (byId[saved]) current = saved;
  } catch {}

  function apply(id) {
    current = id;
    if (id === 'system') root.removeAttribute('data-theme');
    else root.dataset.theme = id;
    const shown = id === 'system' ? byId[systemDark.matches ? 'dark' : 'light'] : byId[id];
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', shown.bg);
  }

  function choose(id) {
    apply(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {}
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
