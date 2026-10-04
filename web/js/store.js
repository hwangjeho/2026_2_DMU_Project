// 데이터 계층: 로그인 + 즐겨찾기
// CONFIG가 채워져 있으면 Supabase, 비어 있으면 데모 모드(localStorage)를 사용합니다.
// 화면 코드(main.js)는 Store의 함수만 호출합니다.

const Store = (() => {
  const configured = Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_KEY && window.supabase);
  const sb = configured ? window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY) : null;
  const DEMO_KEY = 'fridge:favorites';
  const listeners = [];
  let user = null;

  function demoRead() {
    try {
      return JSON.parse(localStorage.getItem(DEMO_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function demoWrite(list) {
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify(list));
    } catch {
      throw new Error('브라우저 저장소를 사용할 수 없어요.');
    }
  }

  // Supabase 오류 메시지를 한국어로
  function friendly(error) {
    const msg = error?.message || String(error);
    if (/Invalid login credentials/i.test(msg)) return '이메일 또는 비밀번호가 맞지 않아요.';
    if (/already registered/i.test(msg)) return '이미 가입된 이메일이에요.';
    if (/Password should be at least/i.test(msg)) return '비밀번호는 6자 이상이어야 해요.';
    if (/Email not confirmed/i.test(msg)) return '메일함에서 인증 링크를 먼저 눌러주세요.';
    if (/valid email|invalid format/i.test(msg)) return '이메일 형식을 확인해 주세요.';
    if (/rate limit/i.test(msg)) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
    if (/Failed to fetch|NetworkError/i.test(msg)) return '서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.';
    return msg;
  }

  async function call(promise) {
    const { data, error } = await promise;
    if (error) throw new Error(friendly(error));
    return data;
  }

  return {
    isDemo: !sb,

    get user() {
      return user;
    },

    async init() {
      if (!sb) {
        user = { id: 'demo', email: '데모 모드' };
        return user;
      }
      const { data } = await sb.auth.getSession();
      user = data.session?.user ?? null;
      sb.auth.onAuthStateChange((_event, session) => {
        const next = session?.user ?? null;
        if (next?.id === user?.id) return;
        user = next;
        listeners.forEach((fn) => fn(user));
      });
      return user;
    },

    onAuthChange(fn) {
      listeners.push(fn);
    },

    async signIn(email, password) {
      await call(sb.auth.signInWithPassword({ email, password }));
    },

    // 반환값: 바로 로그인됐으면 true, 메일 인증이 필요하면 false
    async signUp(email, password) {
      const data = await call(sb.auth.signUp({ email, password }));
      return Boolean(data.session);
    },

    async signOut() {
      await call(sb.auth.signOut());
    },

    // [{ recipe_id, recipe_name, servings, ingredients, created_at }] 최신순
    async listFavorites() {
      if (!sb) return demoRead();
      if (!user) return [];
      return call(
        sb.from('favorites')
          .select('recipe_id, recipe_name, servings, ingredients, created_at')
          .order('created_at', { ascending: false }),
      );
    },

    // 같은 요리를 다시 저장하면 인분·재료만 갱신
    async saveFavorite(fav) {
      if (!sb) {
        const list = demoRead().filter((f) => f.recipe_id !== fav.recipe_id);
        list.unshift({ ...fav, created_at: new Date().toISOString() });
        demoWrite(list);
        return;
      }
      await call(
        sb.from('favorites').upsert({ ...fav, user_id: user.id }, { onConflict: 'user_id,recipe_id' }),
      );
    },

    async removeFavorite(recipeId) {
      if (!sb) {
        demoWrite(demoRead().filter((f) => f.recipe_id !== recipeId));
        return;
      }
      await call(sb.from('favorites').delete().eq('recipe_id', recipeId));
    },
  };
})();
