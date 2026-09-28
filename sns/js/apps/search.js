/* 사람 찾기: 닉네임 검색 → 누르면 프로필 */
Shell.register({
  id: 'search',
  title: '사람 찾기',
  icon: 'search',
  color: 'linear-gradient(135deg, #14b8a6, #0ea5e9)',
  width: 420,
  height: 580,

  mount(body, ctx) {
    const input = h('input', { type: 'search', placeholder: '닉네임으로 검색', 'aria-label': '닉네임 검색', autocomplete: 'off' });
    const caption = h('h3', { class: 'list-caption' });
    const list = h('div', { class: 'user-list' });

    body.append(
      h('div', { class: 'app-toolbar' }, h('label', { class: 'search-box' }, Icons.el('search'), input)),
      caption,
      list,
    );

    function run() {
      const query = input.value.trim();
      caption.textContent = query ? `‘${query}’ 검색 결과` : '최근 가입한 사람';
      loadInto(list,
        () => Api.profiles.search(query),
        (users) => users.map((user) => UserRow(user, ctx)),
        () => EmptyState('찾는 사람이 없어요', '다른 닉네임으로 검색해 보세요.'),
      );
    }

    input.addEventListener('input', debounce(run, 300));
    run();
    if (!isMobileLayout()) setTimeout(() => input.focus(), 60);
    return onChanged(run);
  },
});
