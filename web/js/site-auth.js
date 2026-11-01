(() => {
  const area = document.getElementById('auth-area');
  if (!area || typeof CONFIG === 'undefined' || !CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_KEY) return;

  let hasSession = false;
  try {
    hasSession = Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k));
  } catch {}
  if (!hasSession) return;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const loginHTML = area.innerHTML;

  const lib = document.createElement('script');
  lib.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  lib.onload = start;
  document.head.appendChild(lib);

  async function start() {
    const sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    if (!user) return;
    const { data: profile } = await sb.from('profiles').select('nickname').eq('id', user.id).maybeSingle();
    const who = profile?.nickname ? `${profile.nickname} 님` : user.email;
    area.innerHTML = `<a class="btn btn-ghost btn-sm user-btn" href="/?account=1" title="내 정보 · 회원 탈퇴"><i class="ph ph-user-circle" aria-hidden="true"></i><span class="user-email">${esc(who)}</span></a>
      <button type="button" class="btn btn-ghost btn-sm" data-logout><i class="ph ph-sign-out" aria-hidden="true"></i>로그아웃</button>`;
    area.querySelector('[data-logout]').addEventListener('click', async () => {
      await sb.auth.signOut();
      area.innerHTML = loginHTML;
    });
  }
})();
