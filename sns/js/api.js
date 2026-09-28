/*
 * 데이터 계층 — 화면 코드는 Supabase를 직접 부르지 않고 항상 Api.* 만 사용합니다.
 *
 *   Api.auth.signUp({ email, password, username }) → { needsConfirm }
 *   Api.auth.signIn({ email, password })
 *   Api.auth.signOut()
 *   Api.auth.onChange(callback)            callback(user | null), user = { id, email }
 *   Api.profiles.get(id)                   → profile | null
 *   Api.profiles.update(id, { username, bio }) → profile
 *   Api.profiles.search(query)             → profile[]
 *   Api.posts.list({ userId? })            → post[]
 *   Api.posts.create(content)
 *   Api.posts.remove(id)
 *   Api.likes.set(postId, liked)
 *
 *   profile = { id, username, bio, createdAt }
 *   post    = { id, content, createdAt, userId, author: { id, username }, likeCount, likedByMe }
 *
 * config.js가 비어 있으면 같은 모양의 "데모" 구현(localStorage)을 사용합니다.
 * (실제 Api 객체는 파일 맨 아래에서 만들어집니다)
 */

function isSecretKey(key) {
  if (key.startsWith('sb_secret_')) return true;
  try {
    return JSON.parse(atob(key.split('.')[1])).role === 'service_role';
  } catch {
    return false;
  }
}

// ---------- 오류 메시지를 한국어로 ----------
const ERROR_MESSAGES = {
  invalid_credentials: '이메일 또는 비밀번호가 올바르지 않아요.',
  email_not_confirmed: '이메일 인증이 아직 안 됐어요. 메일함의 인증 링크를 눌러 주세요.',
  user_already_exists: '이미 가입된 이메일이에요.',
  email_exists: '이미 가입된 이메일이에요.',
  weak_password: '비밀번호가 너무 약해요. 6자 이상으로 입력해 주세요.',
  email_address_invalid: '사용할 수 없는 이메일 주소예요.',
  over_email_send_rate_limit: '인증 메일 발송 한도를 넘었어요. 잠시 후 다시 시도해 주세요.',
  over_request_rate_limit: '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.',
  signup_disabled: '지금은 회원가입이 막혀 있어요.',
  '42P01': 'DB 테이블이 없어요. supabase/schema.sql을 먼저 실행해 주세요.',
  PGRST205: 'DB 테이블이 없어요. supabase/schema.sql을 먼저 실행해 주세요.',
  PGRST116: '데이터를 찾을 수 없어요.',
  42501: '권한이 없어요. 로그인 상태와 RLS 정책을 확인해 주세요.',
  23505: '이미 처리된 요청이에요.',
  23514: '입력한 내용이 비어 있거나 너무 길어요.',
};

function toFriendlyError(error) {
  if (/fetch|network/i.test(error.message ?? '')) {
    return new Error('서버에 연결할 수 없어요. 인터넷 연결과 Supabase URL을 확인해 주세요.');
  }
  return new Error(ERROR_MESSAGES[error.code] ?? error.message ?? '알 수 없는 오류가 발생했어요.');
}

// ---------- Supabase 구현 ----------
function createSupabaseApi(sb) {
  const PROFILE_FIELDS = 'id, username, bio, created_at';
  const POST_FIELDS = 'id, content, created_at, user_id, author:profiles(id, username), likes(user_id)';
  let currentUserId = null;

  const unwrap = ({ data, error }) => {
    if (error) throw toFriendlyError(error);
    return data;
  };
  const toProfile = (row) => row && { id: row.id, username: row.username, bio: row.bio ?? '', createdAt: row.created_at };
  const toPost = (row) => ({
    id: row.id,
    content: row.content,
    createdAt: row.created_at,
    userId: row.user_id,
    author: row.author ?? { id: row.user_id, username: '알 수 없음' },
    likeCount: row.likes.length,
    likedByMe: row.likes.some((like) => like.user_id === currentUserId),
  });
  // 메일 인증 링크를 누르면 돌아올 주소 (file:// 로 열었으면 Supabase의 Site URL 사용)
  const redirectUrl = location.protocol.startsWith('http') ? location.origin + location.pathname : undefined;

  return {
    mode: 'supabase',
    auth: {
      async signUp({ email, password, username }) {
        const data = unwrap(await sb.auth.signUp({
          email,
          password,
          options: { data: { username }, emailRedirectTo: redirectUrl },
        }));
        // Supabase의 "Confirm email"이 켜져 있으면 세션 없이 돌아옵니다
        return { needsConfirm: !data.session };
      },
      async signIn({ email, password }) {
        unwrap(await sb.auth.signInWithPassword({ email, password }));
      },
      async signOut() {
        unwrap(await sb.auth.signOut());
      },
      onChange(callback) {
        sb.auth.onAuthStateChange((_event, session) => {
          const user = session?.user ? { id: session.user.id, email: session.user.email } : null;
          currentUserId = user?.id ?? null;
          // 이 콜백 안에서 곧바로 Supabase를 다시 호출하면 멈출 수 있어 한 박자 뒤에 실행
          setTimeout(() => callback(user), 0);
        });
      },
    },
    profiles: {
      async get(id) {
        return toProfile(unwrap(await sb.from('profiles').select(PROFILE_FIELDS).eq('id', id).maybeSingle()));
      },
      async update(id, { username, bio }) {
        return toProfile(unwrap(await sb.from('profiles').update({ username, bio }).eq('id', id).select(PROFILE_FIELDS).single()));
      },
      async search(query) {
        let request = sb.from('profiles').select(PROFILE_FIELDS).order('created_at', { ascending: false }).limit(30);
        if (query) request = request.ilike('username', `%${query.replace(/[\\%_]/g, '\\$&')}%`);
        return unwrap(await request).map(toProfile);
      },
    },
    posts: {
      async list({ userId } = {}) {
        let request = sb.from('posts').select(POST_FIELDS).order('created_at', { ascending: false }).limit(50);
        if (userId) request = request.eq('user_id', userId);
        return unwrap(await request).map(toPost);
      },
      async create(content) {
        // user_id는 DB 기본값(auth.uid())으로 자동 입력됩니다
        unwrap(await sb.from('posts').insert({ content }));
      },
      async remove(id) {
        unwrap(await sb.from('posts').delete().eq('id', id));
      },
    },
    likes: {
      async set(postId, liked) {
        if (liked) unwrap(await sb.from('likes').insert({ post_id: postId }));
        else unwrap(await sb.from('likes').delete().eq('post_id', postId).eq('user_id', currentUserId));
      },
    },
  };
}

// 설정 오류로 Supabase를 쓸 수 없을 때: 로그인 화면에 이유를 보여줍니다
function createUnavailableApi(message) {
  const fail = async () => { throw new Error(message); };
  return {
    mode: 'supabase',
    bootError: message,
    auth: { signUp: fail, signIn: fail, signOut: fail, onChange: (callback) => setTimeout(() => callback(null), 0) },
  };
}

// ---------- 데모 구현 (localStorage) — 테스트 전용, 실제 비밀번호를 쓰지 마세요 ----------
function createDemoApi() {
  const DB_KEY = 'sns-demo-db';
  const SESSION_KEY = 'sns-demo-session';
  const listeners = new Set();
  const wait = () => new Promise((resolve) => setTimeout(resolve, 120)); // 서버처럼 살짝 지연
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  let sessionUserId = safeGet(SESSION_KEY);

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeSet(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { /* 저장소가 막혀 있으면 새로고침 시 초기화됨 */ }
  }
  function read() {
    try {
      const db = JSON.parse(safeGet(DB_KEY));
      if (db) return db;
    } catch { /* 손상된 데이터면 새로 만든다 */ }
    return seed();
  }
  function write(db) {
    safeSet(DB_KEY, JSON.stringify(db));
  }
  function seed() {
    const now = Date.now();
    const db = {
      users: [{
        id: 'demo-guide',
        email: 'guide@demo.local',
        password: null,
        username: `${CONFIG.APP_NAME} 가이드`,
        bio: '데모 모드 안내 계정이에요.',
        createdAt: new Date(now - 86_400_000).toISOString(),
      }],
      posts: [{
        id: 1,
        userId: 'demo-guide',
        content: '환영합니다! 👋\n지금은 데모 모드라 계정과 글이 이 브라우저에만 저장돼요.\njs/config.js에 Supabase 정보를 넣으면 실제 서버에 저장됩니다.',
        createdAt: new Date(now - 3_600_000).toISOString(),
      }],
      likes: [],
      nextPostId: 2,
    };
    write(db);
    return db;
  }

  const toProfile = (u) => ({ id: u.id, username: u.username, bio: u.bio, createdAt: u.createdAt });
  const byNewest = (a, b) => b.createdAt.localeCompare(a.createdAt);

  function currentUser() {
    const user = read().users.find((u) => u.id === sessionUserId);
    return user ? { id: user.id, email: user.email } : null;
  }
  function setSession(userId) {
    sessionUserId = userId;
    safeSet(SESSION_KEY, userId);
    const user = currentUser();
    listeners.forEach((callback) => callback(user));
  }
  function requireUser() {
    if (!sessionUserId) throw new Error('로그인이 필요해요.');
    return sessionUserId;
  }

  return {
    mode: 'demo',
    auth: {
      async signUp({ email, password, username }) {
        await wait();
        const db = read();
        if (db.users.some((u) => u.email === email)) throw new Error(ERROR_MESSAGES.user_already_exists);
        const user = { id: newId(), email, password, username, bio: '', createdAt: new Date().toISOString() };
        db.users.push(user);
        write(db);
        setSession(user.id);
        return { needsConfirm: false };
      },
      async signIn({ email, password }) {
        await wait();
        const user = read().users.find((u) => u.email === email && u.password === password);
        if (!user) throw new Error(ERROR_MESSAGES.invalid_credentials);
        setSession(user.id);
      },
      async signOut() {
        setSession(null);
      },
      onChange(callback) {
        listeners.add(callback);
        setTimeout(() => callback(currentUser()), 0);
      },
    },
    profiles: {
      async get(id) {
        const user = read().users.find((u) => u.id === id);
        return user ? toProfile(user) : null;
      },
      async update(id, { username, bio }) {
        await wait();
        const db = read();
        const user = db.users.find((u) => u.id === id && u.id === requireUser());
        if (!user) throw new Error(ERROR_MESSAGES[42501]);
        Object.assign(user, { username, bio });
        write(db);
        return toProfile(user);
      },
      async search(query) {
        await wait();
        const q = query.toLowerCase();
        return read().users
          .filter((u) => u.username.toLowerCase().includes(q))
          .sort(byNewest)
          .slice(0, 30)
          .map(toProfile);
      },
    },
    posts: {
      async list({ userId } = {}) {
        await wait();
        const db = read();
        return db.posts
          .filter((p) => !userId || p.userId === userId)
          .sort(byNewest)
          .slice(0, 50)
          .map((p) => {
            const author = db.users.find((u) => u.id === p.userId);
            const likes = db.likes.filter((l) => l.postId === p.id);
            return {
              ...p,
              author: author ? { id: author.id, username: author.username } : { id: p.userId, username: '알 수 없음' },
              likeCount: likes.length,
              likedByMe: likes.some((l) => l.userId === sessionUserId),
            };
          });
      },
      async create(content) {
        await wait();
        const userId = requireUser();
        const db = read();
        db.posts.push({ id: db.nextPostId++, userId, content, createdAt: new Date().toISOString() });
        write(db);
      },
      async remove(id) {
        await wait();
        const userId = requireUser();
        const db = read();
        db.posts = db.posts.filter((p) => !(p.id === id && p.userId === userId));
        db.likes = db.likes.filter((l) => db.posts.some((p) => p.id === l.postId));
        write(db);
      },
    },
    likes: {
      async set(postId, liked) {
        const userId = requireUser();
        const db = read();
        db.likes = db.likes.filter((l) => !(l.postId === postId && l.userId === userId));
        if (liked) db.likes.push({ postId, userId });
        write(db);
      },
    },
    resetDemo() {
      safeSet(DB_KEY, null);
      safeSet(SESSION_KEY, null);
    },
  };
}

// ---------- 설정에 따라 구현 선택 ----------
const Api = (() => {
  const { SUPABASE_URL, SUPABASE_KEY } = CONFIG;
  if (!SUPABASE_URL || !SUPABASE_KEY) return createDemoApi();
  if (isSecretKey(SUPABASE_KEY)) {
    return createUnavailableApi('config.js에 secret(service_role) 키가 들어 있어요. 브라우저에는 Publishable(anon) 키만 넣어야 합니다.');
  }
  if (!window.supabase) {
    return createUnavailableApi('Supabase 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.');
  }
  try {
    return createSupabaseApi(window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY));
  } catch {
    return createUnavailableApi('Supabase URL 또는 키 형식이 올바르지 않아요. js/config.js를 확인해 주세요.');
  }
})();
