/* 시작점: 로그인 상태에 따라 로그인 화면 ↔ 데스크탑(홈 화면)을 전환합니다 */
(() => {
  document.title = CONFIG.APP_NAME;
  $$('[data-app-name]').forEach((el) => { el.textContent = CONFIG.APP_NAME; });
  $$('[data-app-initial]').forEach((el) => { el.textContent = [...CONFIG.APP_NAME][0]; });
  Icons.hydrate(document.body);
  Prefs.apply();
  startClock();

  let currentUserId; // undefined = 아직 확인 전

  Api.auth.onChange(async (user) => {
    const nextId = user?.id ?? null;
    if (nextId === currentUserId) return; // 토큰 갱신처럼 같은 사용자의 이벤트는 무시
    currentUserId = nextId;
    $('#boot')?.remove();

    if (!user) {
      Shell.unmount();
      Auth.show();
      return;
    }

    let profile = null;
    try {
      profile = await Api.profiles.get(user.id);
    } catch (error) {
      toast(error.message, 'error');
    }
    if (currentUserId !== user.id) return; // 기다리는 사이 로그아웃한 경우
    // 프로필 행이 없으면(트리거 미설정 등) 이메일 앞부분을 임시 닉네임으로 사용
    profile ??= { id: user.id, username: user.email.split('@')[0], bio: '', createdAt: null };

    Auth.hide();
    Shell.mount({ user, profile });
  });
})();
