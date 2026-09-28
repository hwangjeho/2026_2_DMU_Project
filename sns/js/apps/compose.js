/* 글쓰기 */
Shell.register({
  id: 'compose',
  title: '글쓰기',
  icon: 'pen',
  color: 'linear-gradient(135deg, #f59e0b, #f97316)',
  width: 480,
  height: 420,

  mount(body, ctx) {
    const MAX = 500;
    const input = h('textarea', { class: 'compose-input', placeholder: '무슨 일이 있었나요?', maxlength: MAX, 'aria-label': '게시물 내용' });
    const count = h('span', { class: 'compose-count' });
    const submit = h('button', { class: 'btn btn-primary', type: 'submit' }, '게시하기');
    const { profile } = ctx.session;

    const form = h('form', { class: 'compose', onsubmit: (e) => { e.preventDefault(); post(); } },
      h('div', { class: 'compose-head' }, Avatar(profile, 'md'), h('strong', {}, profile.username)),
      input,
      h('div', { class: 'compose-foot' },
        h('span', { class: 'compose-hint' }, count, h('span', { class: 'compose-shortcut' }, ' · Ctrl+Enter로 게시')),
        submit,
      ),
    );

    function update() {
      count.textContent = `${input.value.length} / ${MAX}`;
      submit.disabled = !input.value.trim();
    }

    async function post() {
      const content = input.value.trim();
      if (!content || submit.disabled) return;
      submit.disabled = true;
      submit.textContent = '게시 중…';
      try {
        await Api.posts.create(content);
        toast('게시했어요!', 'success');
        notifyChanged();
        ctx.close();
        if (!ctx.shell.isMobile()) ctx.shell.open('feed');
      } catch (error) {
        toast(error.message, 'error');
        submit.textContent = '게시하기';
        update();
      }
    }

    input.addEventListener('input', update);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        post();
      }
    });

    body.append(form);
    update();
    if (!isMobileLayout()) setTimeout(() => input.focus(), 60);
  },
});
