/* 여러 앱에서 함께 쓰는 화면 조각 */

// 프로필 사진 대신 닉네임 첫 글자 + 사람마다 다른 배경색. size: xs | sm | md | lg | xl
function Avatar(profile, size = 'md') {
  const name = profile?.username || '?';
  const el = h('span', { class: `avatar avatar-${size}`, 'aria-hidden': 'true' }, [...name][0].toUpperCase());
  el.style.setProperty('--avatar-hue', hashHue(profile?.id || name));
  return el;
}

function Spinner() {
  return h('div', { class: 'state' }, h('div', { class: 'spinner', role: 'status', 'aria-label': '불러오는 중' }));
}

function EmptyState(title, description, action) {
  return h('div', { class: 'state' },
    h('p', { class: 'state-title' }, title),
    description && h('p', {}, description),
    action,
  );
}

function ErrorState(message, retry) {
  return h('div', { class: 'state' },
    h('p', { class: 'state-title' }, '불러오지 못했어요'),
    h('p', {}, message),
    h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: retry }, '다시 시도'),
  );
}

/**
 * 목록을 불러와 container에 그립니다. 로딩·빈 목록·오류 화면을 알아서 처리합니다.
 *   load:  () => Promise<item[]>
 *   render: (items) => Node[]
 *   empty: () => Node
 */
const loadTokens = new WeakMap();
async function loadInto(container, load, render, empty) {
  const token = {};
  loadTokens.set(container, token);
  const isLatest = () => loadTokens.get(container) === token;

  if (container.hasChildNodes()) container.classList.add('is-refreshing');
  else container.replaceChildren(Spinner());
  container.setAttribute('aria-busy', 'true');

  try {
    const items = await load();
    if (!isLatest()) return;
    container.replaceChildren(...(items.length ? render(items) : [empty()]));
  } catch (error) {
    if (!isLatest()) return;
    container.replaceChildren(ErrorState(error.message, () => loadInto(container, load, render, empty)));
  } finally {
    if (isLatest()) {
      container.classList.remove('is-refreshing');
      container.removeAttribute('aria-busy');
    }
  }
}

// 게시물 카드: 작성자·시간·내용·좋아요·삭제(내 글만)
function PostCard(post, ctx) {
  const isMine = post.userId === ctx.session.user.id;
  const openAuthor = () => ctx.shell.open('profile', { userId: post.userId });

  const likeCount = h('span', {});
  const likeButton = h('button', { class: 'post-action like-btn', type: 'button', onclick: toggleLike }, Icons.el('heart'), likeCount);
  let liking = false;

  function paintLike() {
    likeButton.setAttribute('aria-pressed', String(post.likedByMe));
    likeButton.setAttribute('aria-label', `좋아요 ${post.likeCount}개${post.likedByMe ? ', 누름' : ''}`);
    likeCount.textContent = post.likeCount;
  }

  // 누르는 즉시 화면을 바꾸고(낙관적 업데이트), 실패하면 되돌립니다
  async function toggleLike() {
    if (liking) return;
    liking = true;
    const liked = !post.likedByMe;
    post.likedByMe = liked;
    post.likeCount += liked ? 1 : -1;
    paintLike();
    try {
      await Api.likes.set(post.id, liked);
    } catch (error) {
      post.likedByMe = !liked;
      post.likeCount += liked ? -1 : 1;
      paintLike();
      toast(error.message, 'error');
    } finally {
      liking = false;
    }
  }

  async function remove() {
    if (!confirm('이 게시물을 삭제할까요?')) return;
    try {
      await Api.posts.remove(post.id);
      toast('삭제했어요.');
      notifyChanged();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  paintLike();
  return h('article', { class: 'post' },
    h('button', { class: 'post-avatar', type: 'button', onclick: openAuthor, 'aria-label': `${post.author.username} 프로필 보기` },
      Avatar(post.author, 'md')),
    h('div', { class: 'post-main' },
      h('header', { class: 'post-head' },
        h('button', { class: 'post-author', type: 'button', onclick: openAuthor }, post.author.username),
        h('time', { class: 'post-time', datetime: post.createdAt, title: new Date(post.createdAt).toLocaleString('ko-KR') },
          timeAgo(post.createdAt)),
      ),
      h('p', { class: 'post-content' }, post.content),
      h('footer', { class: 'post-actions' },
        likeButton,
        isMine && h('button', { class: 'post-action delete-btn', type: 'button', onclick: remove }, Icons.el('trash'), h('span', {}, '삭제')),
      ),
    ),
  );
}

// 사람 목록의 한 줄: 누르면 그 사람 프로필이 열립니다
function UserRow(profile, ctx) {
  const isMe = profile.id === ctx.session.user.id;
  return h('button', { class: 'user-row', type: 'button', onclick: () => ctx.shell.open('profile', { userId: profile.id }) },
    Avatar(profile, 'md'),
    h('span', { class: 'user-row-text' },
      h('span', { class: 'user-row-name' }, profile.username, isMe && h('span', { class: 'badge' }, '나')),
      h('span', { class: 'user-row-bio' }, profile.bio || '소개가 없어요'),
    ),
  );
}
