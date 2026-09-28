/* 설정: 계정, 테마, 배경화면 */
Shell.register({
  id: 'settings',
  title: '설정',
  icon: 'settings',
  color: 'linear-gradient(135deg, #64748b, #334155)',
  width: 460,
  height: 620,

  mount(body, ctx) {
    const section = (title, ...children) =>
      h('section', { class: 'settings-section' }, h('h3', { class: 'settings-title' }, title), ...children);

    // 여러 버튼 중 하나만 선택되는 그룹 (테마, 배경화면)
    function choiceGroup(label, className, items, prefKey, decorate) {
      const current = Prefs.get(prefKey);
      const buttons = items.map((item) => {
        const button = h('button', {
          type: 'button',
          class: className,
          title: item.label,
          'aria-pressed': String(item.id === current),
          onclick: () => {
            Prefs.set(prefKey, item.id);
            buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
          },
        }, decorate ? null : item.label);
        if (decorate) decorate(button, item);
        return button;
      });
      return h('div', { class: 'settings-row' },
        h('span', { class: 'settings-label' }, label),
        h('div', { class: className === 'swatch' ? 'swatches' : 'segmented', role: 'group', 'aria-label': label }, buttons),
      );
    }

    function resetDemo() {
      if (!confirm('데모 계정과 글이 모두 지워져요. 계속할까요?')) return;
      Api.resetDemo();
      location.reload();
    }

    function render() {
      const { user, profile } = ctx.session;
      const isDemo = Api.mode === 'demo';

      body.replaceChildren(h('div', { class: 'settings' },
        section('계정',
          h('div', { class: 'settings-account' },
            Avatar(profile, 'lg'),
            h('div', { class: 'settings-account-text' }, h('strong', {}, profile.username), h('span', {}, user.email)),
          ),
          h('div', { class: 'settings-actions' },
            h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: () => ctx.shell.open('profile') }, Icons.el('pen'), '프로필 편집'),
            h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: ctx.shell.logout }, Icons.el('logout'), '로그아웃'),
          ),
        ),
        section('화면',
          choiceGroup('테마', 'theme-option', Prefs.themes, 'theme'),
          choiceGroup('배경화면', 'swatch', Prefs.wallpapers, 'wallpaper', (button, item) => {
            button.setAttribute('aria-label', item.label);
            button.style.background = `var(--wp-${item.id})`;
          }),
        ),
        section('정보',
          h('div', { class: 'info-row' },
            h('span', {}, '데이터 저장소'),
            h('span', { class: 'badge' }, isDemo ? '데모 모드' : 'Supabase'),
          ),
          isDemo && h('p', { class: 'settings-note' }, '지금은 데이터가 이 브라우저에만 저장돼요. js/config.js에 Supabase 정보를 입력하면 실제 DB를 사용합니다.'),
          isDemo && h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: resetDemo }, '데모 데이터 초기화'),
        ),
      ));
    }

    render();
    return onChanged(render); // 프로필이 바뀌면 계정 정보 갱신
  },
});
