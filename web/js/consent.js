// 쿠키 · 저장소 동의 배너
// <head>에서 바로 실행: 방문 통계(Vercel Web Analytics)는 "모두 허용"을 고른 경우에만 불러옵니다.
// 로그인 · 테마 · 고른 재료처럼 서비스에 꼭 필요한 저장은 동의와 관계없이 씁니다. (/cookies 참고)
// 고른 값은 localStorage 'fridge:consent' = { v: 'all' | 'essential', at: ISO 시각 }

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
  }

  if (read()?.v === 'all') loadAnalytics();

  /* ---------- 배너 ---------- */
  let banner;
  function hide() {
    banner?.remove();
    banner = null;
  }

  function choose(v) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v, at: new Date().toISOString() }));
    } catch {
      /* 저장소를 못 쓰면 이번 방문 동안만 */
    }
    if (v === 'all') loadAnalytics();
    // 이미 불러온 통계는 새로고침해야 멈춤 (필수만으로 바꾼 경우)
    else if (analyticsOn) location.reload();
    hide();
  }

  function show() {
    hide();
    banner = document.createElement('section');
    banner.className = 'consent-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', '쿠키 · 저장소 사용 안내');
    const now = read()?.v;
    banner.innerHTML = `
      <div class="consent-banner-inner">
        <p class="consent-banner-text">로그인과 고른 재료를 기억하려고 브라우저 저장소를 써요. 방문 통계는 허용할 때만 익명으로 모아요. <a href="/cookies">쿠키 정책</a></p>
        <div class="consent-banner-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-consent="essential"${now === 'essential' ? ' aria-pressed="true"' : ''}>필수만 허용</button>
          <button type="button" class="btn btn-primary btn-sm" data-consent="all"${now === 'all' ? ' aria-pressed="true"' : ''}>모두 허용</button>
        </div>
      </div>`;
    banner.addEventListener('click', (e) => {
      const b = e.target.closest('[data-consent]');
      if (b) choose(b.dataset.consent);
    });
    document.body.appendChild(banner);
  }

  function mount() {
    if (!read()) show();
    // 바닥글의 "쿠키 설정"으로 다시 열기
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
