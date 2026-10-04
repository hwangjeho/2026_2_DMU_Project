// 데이터 계층: 로그인 + 즐겨찾기 + 사용자 레시피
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

  // 사용자 레시피: 데모 모드에서는 이 브라우저에만 저장
  const DEMO_RECIPES_KEY = 'fridge:user-recipes';
  const RECIPE_COLUMNS = 'id, user_id, author_name, name, cuisine, minutes, level, tools, base_servings, kcal, items, steps, tip, created_at, updated_at';

  function demoRecipes() {
    try {
      return JSON.parse(localStorage.getItem(DEMO_RECIPES_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function demoRecipesWrite(list) {
    try {
      localStorage.setItem(DEMO_RECIPES_KEY, JSON.stringify(list));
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
    if (/row-level security/i.test(msg)) return '권한이 없어요. 다시 로그인해 주세요.';
    if (/violates check constraint/i.test(msg)) return '입력한 내용을 다시 확인해 주세요.';
    if (/user_recipes/i.test(msg) && /does not exist|Could not find/i.test(msg)) return '레시피 테이블이 아직 없어요. supabase/schema.sql을 다시 실행해 주세요.';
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

    /* ---------- 사용자 레시피 (모두의 레시피) ---------- */
    // 비로그인도 읽을 수 있음. 최신순, offset부터 limit개
    async listUserRecipes({ q = '', cuisine = 'all', mine = false, offset = 0, limit = 24 } = {}) {
      const word = q.trim().replace(/[%_\\,()]/g, '');
      if (!sb) {
        return demoRecipes()
          .filter((r) => (!word || r.name.includes(word)) && (cuisine === 'all' || r.cuisine === cuisine) && (!mine || r.user_id === 'demo'))
          .slice(offset, offset + limit);
      }
      let query = sb.from('user_recipes').select(RECIPE_COLUMNS);
      if (word) query = query.ilike('name', `%${word}%`);
      if (cuisine !== 'all') query = query.eq('cuisine', cuisine);
      if (mine) query = query.eq('user_id', user?.id);
      return call(query.order('created_at', { ascending: false }).range(offset, offset + limit - 1));
    },

    // id(uuid) 목록으로 가져오기. 지워진 레시피는 결과에 없음
    async getUserRecipes(ids) {
      if (!ids.length) return [];
      if (!sb) return demoRecipes().filter((r) => ids.includes(r.id));
      return call(sb.from('user_recipes').select(RECIPE_COLUMNS).in('id', ids));
    },

    // id가 있으면 고치고, 없으면 새로 만듦. 저장된 행을 돌려줌
    async saveUserRecipe(fields, id = null) {
      if (!sb) {
        const list = demoRecipes();
        const now = new Date().toISOString();
        const old = list.find((r) => r.id === id);
        const row = old
          ? { ...old, ...fields, updated_at: now }
          : { ...fields, id: crypto.randomUUID?.() || String(Date.now()), user_id: 'demo', created_at: now, updated_at: now };
        demoRecipesWrite([row, ...list.filter((r) => r.id !== row.id)].sort((a, b) => b.created_at.localeCompare(a.created_at)));
        return row;
      }
      if (!user) throw new Error('로그인이 필요해요.');
      const query = id
        ? sb.from('user_recipes').update(fields).eq('id', id)
        : sb.from('user_recipes').insert({ ...fields, user_id: user.id });
      return call(query.select(RECIPE_COLUMNS).single());
    },

    async deleteUserRecipe(id) {
      if (!sb) {
        demoRecipesWrite(demoRecipes().filter((r) => r.id !== id));
        return;
      }
      await call(sb.from('user_recipes').delete().eq('id', id));
    },
  };
})();
