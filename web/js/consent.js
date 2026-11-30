// 화면 흐름 이벤트 (어느 단계에서 떠나는지 보려고). dataLayer에만 쌓고,
// 방문 통계를 허용해서 Google Tag Manager가 불러와졌을 때만 실제로 전송돼요
window.track = (event, params = {}) => {
  try {
    (window.dataLayer = window.dataLayer || []).push({ event, ...params });
  } catch {}
};

(() => {
  const KEY = 'fridge:consent';
  const deployed = !/^(localhost|127\.|\[::1\])/.test(location.hostname) && location.protocol !== 'file:';

  function read() {
    try {
      const c = JSON.parse(localStorage.getItem(KEY) || 'null');
      return c && (c.v === 'all' || c.v === 'essential') ? c : null;
    } catch {
      return null;
    }
  }

  let analyticsOn = false;
  function loadAnalytics() {
    if (analyticsOn || !deployed) return;
    analyticsOn = true;
    const s = document.createElement('script');
    s.defer = true;
    s.src = '/_vercel/insights/script.js';
    document.head.appendChild(s);

    // Google Tag Manager (Google 애널리틱스)
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const g = document.createElement('script');
    g.async = true;
    g.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-K66P9QSG';
    document.head.appendChild(g);
  }

  // 동의를 거두면 Google 애널리틱스 쿠키(_ga, _ga_*)를 지움
  function clearAnalyticsCookies() {
    const host = location.hostname.replace(/^www\./, '');
    document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter((n) => /^_ga(_|$)/.test(n)).forEach((n) => {
      [`; domain=.${host}`, `; domain=${location.hostname}`, ''].forEach((d) => {
        document.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`;
      });
    });
  }

  if (read()?.v === 'essential') clearAnalyticsCookies();

  if (read()?.v === 'all') loadAnalytics();

  /* ---------- 배너 ---------- */
  let banner;
  let resizeObs = null;
  function hide() {
    banner?.remove();
    banner = null;
    resizeObs?.disconnect();
    document.body.classList.remove('has-consent-banner');
  }

  // 배너 높이만큼 페이지 아래에 여백을 줘서, 끝까지 내리면 배너에 가린 내용이 보이게 함
  function reserveSpace() {
    const set = () => banner && document.documentElement.style.setProperty('--consent-h', `${banner.offsetHeight}px`);
    set();
    document.body.classList.add('has-consent-banner');
    if ('ResizeObserver' in window) {
      resizeObs = new ResizeObserver(set);
      resizeObs.observe(banner);
    }
  }

  function choose(v) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v, at: new Date().toISOString() }));
    } catch {}
    if (v === 'all') loadAnalytics();
    else {
      clearAnalyticsCookies();
      if (analyticsOn) location.reload();
    }
    hide();
  }

  function show() {
    hide();
    banner = document.createElement('section');
    banner.className = 'consent-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', '쿠키, 저장소 사용 안내');
    const now = read()?.v;
    banner.innerHTML = `
      <div class="consent-banner-inner">
        <p class="consent-banner-text">고른 재료와 로그인을 기억하려고 브라우저 저장소를 써요. 방문 통계는 허용할 때만 모아요. <a href="/cookies">쿠키 정책</a></p>
        <div class="consent-banner-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-consent="essential"${now === 'essential' ? ' aria-pressed="true"' : ''}>필수만</button>
          <button type="button" class="btn btn-primary btn-sm" data-consent="all"${now === 'all' ? ' aria-pressed="true"' : ''}>모두 허용</button>
        </div>
      </div>`;
    banner.addEventListener('click', (e) => {
      const b = e.target.closest('[data-consent]');
      if (b) choose(b.dataset.consent);
    });
    document.body.appendChild(banner);
    reserveSpace();
  }

  function mount() {
    if (!read()) show();
    document.addEventListener('click', (e) => {
      if (!e.target.closest('[data-action="cookie-settings"]')) return;
      e.preventDefault();
      show();
      banner.querySelector('[data-consent="all"]').focus();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
