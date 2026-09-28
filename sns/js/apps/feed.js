/* 피드: 모든 사람의 최신 글 */
Shell.register({
  id: 'feed',
  title: '피드',
  icon: 'home',
  color: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
  width: 560,
  height: 700,

  mount(body, ctx) {
    const list = h('div', { class: 'post-list' });
    const openCompose = () => ctx.shell.open('compose');

    body.append(
      h('div', { class: 'app-toolbar' },
        Avatar(ctx.session.profile, 'sm'),
        h('button', { class: 'composer-fake', type: 'button', onclick: openCompose }, '무슨 일이 있었나요?'),
        h('button', { class: 'btn btn-ghost btn-icon', type: 'button', title: '새로고침', 'aria-label': '새로고침', onclick: load },
          Icons.el('refresh')),
      ),
      list,
    );

    function load() {
      loadInto(list,
        () => Api.posts.list(),
        (posts) => posts.map((post) => PostCard(post, ctx)),
        () => EmptyState('아직 게시물이 없어요', '첫 번째 글을 남겨보세요!',
          h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: openCompose }, '글쓰기')),
      );
    }

    load();
    return onChanged(load); // 다른 창에서 글을 쓰거나 지우면 새로고침
  },
});
