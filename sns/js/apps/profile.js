/* 프로필: 내 프로필(편집 가능) 또는 다른 사람 프로필 — Shell.open('profile', { userId }) */
Shell.register({
  id: 'profile',
  title: '내 프로필',
  icon: 'user',
  color: 'linear-gradient(135deg, #ec4899, #f43f5e)',
  width: 520,
  height: 660,
  // 사람마다 창을 따로 엽니다. 내 프로필은 항상 같은 창
  instanceKey: (params, session) => (params.userId && params.userId !== session.user.id ? params.userId : 'me'),

  mount(body, ctx) {
    const userId = ctx.params.userId || ctx.session.user.id;
    const isMe = userId === ctx.session.user.id;
    const header = h('section', { class: 'profile-header' }, Spinner());
    const caption = h('h3', { class: 'list-caption' }, '게시물');
    const list = h('div', { class: 'post-list' });
    let profile = null;

    body.append(header, caption, list);

    function renderHeader() {
      header.replaceChildren(
        Avatar(profile, 'xl'),
        h('h3', { class: 'profile-name' }, profile.username),
        h('p', { class: 'profile-bio' }, profile.bio || (isMe ? '아직 소개가 없어요. 프로필을 편집해 보세요.' : '소개가 없어요.')),
        profile.createdAt && h('p', { class: 'profile-meta' }, `${formatDate(profile.createdAt)} 가입`),
        isMe && h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: renderEditor }, Icons.el('pen'), '프로필 편집'),
      );
    }

    function renderEditor() {
      const username = h('input', { name: 'username', value: profile.username, maxlength: 20, autocomplete: 'nickname', required: true });
      const bio = h('textarea', { name: 'bio', maxlength: 160, rows: 3, placeholder: '나를 한 줄로 소개해 보세요' });
      bio.value = profile.bio;
      const message = h('p', { class: 'form-msg', role: 'alert' });
      const save = h('button', { class: 'btn btn-primary btn-sm', type: 'submit' }, '저장');

      async function onSubmit(e) {
        e.preventDefault();
        const name = username.value.trim();
        if (name.length < 2) {
          message.textContent = '닉네임은 2~20자로 입력해 주세요.';
          return;
        }
        save.disabled = true;
        try {
          profile = await Api.profiles.update(userId, { username: name, bio: bio.value.trim() });
          ctx.shell.setProfile(profile);
          toast('프로필을 저장했어요.', 'success');
          renderHeader();
          notifyChanged(); // 피드 등 다른 창의 닉네임도 갱신
        } catch (error) {
          message.textContent = error.message;
          save.disabled = false;
        }
      }

      header.replaceChildren(h('form', { class: 'profile-form', novalidate: true, onsubmit: onSubmit },
        Avatar(profile, 'xl'),
        h('label', { class: 'field' }, h('span', {}, '닉네임'), username),
        h('label', { class: 'field' }, h('span', {}, '소개'), bio),
        message,
        h('div', { class: 'form-actions' },
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: renderHeader }, '취소'),
          save,
        ),
      ));
      username.focus();
    }

    async function loadProfile() {
      try {
        profile = isMe ? ctx.session.profile : await Api.profiles.get(userId);
        if (!profile) throw new Error('사용자를 찾을 수 없어요.');
        if (!isMe) ctx.setTitle(`${profile.username}님의 프로필`);
        renderHeader();
      } catch (error) {
        header.replaceChildren(ErrorState(error.message, loadProfile));
      }
    }

    function loadPosts() {
      loadInto(list,
        () => Api.posts.list({ userId }),
        (posts) => {
          caption.textContent = `게시물 ${posts.length}`;
          return posts.map((post) => PostCard(post, ctx));
        },
        () => {
          caption.textContent = '게시물 0';
          return EmptyState('아직 작성한 글이 없어요', isMe ? '첫 번째 이야기를 들려주세요!' : '');
        },
      );
    }

    loadProfile();
    loadPosts();
    return onChanged(loadPosts);
  },
});
