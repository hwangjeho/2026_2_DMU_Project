const Store = (() => {
  const configured = Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_KEY && window.supabase);
  const sb = configured ? window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY) : null;

  // 메일 링크로 돌아왔을 때: 비밀번호 재설정(type=recovery)인지, 링크가 만료됐는지
  const hash = new URLSearchParams(location.hash.slice(1));
  let recovering = hash.get('type') === 'recovery';
  let linkError = hash.get('error_code')
    ? (hash.get('error_code') === 'otp_expired' ? '메일 링크가 만료됐거나 이미 사용됐어요.' : '메일 링크를 열지 못했어요.')
    : '';
  if (linkError) history.replaceState(null, '', `${location.pathname}${location.search}`);
  sb?.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') recovering = true;
  });
  const DEMO_KEY = 'fridge:favorites';
  const listeners = [];
  let user = null;
  let profile = null;
  let profileState = 'none';
  let markReady;
  const ready = new Promise((resolve) => (markReady = resolve));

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

  const DEMO_RECIPES_KEY = 'fridge:user-recipes';
  const RECIPE_COLUMNS = 'id, user_id, author_name, name, cuisine, minutes, level, tools, base_servings, kcal, items, steps, tip, created_at, updated_at';
  // 레시피 사진 칸(photo_path)은 schema.sql을 다시 실행해야 생김. 없으면 사진 없이 동작
  let recipePhotoColumn = true;
  const recipeCols = () => (recipePhotoColumn ? `${RECIPE_COLUMNS}, photo_path` : RECIPE_COLUMNS);
  const NO_PHOTO_COLUMN = '레시피 사진 기능이 아직 준비되지 않았어요. 사진 없이 올리거나 잠시 후 다시 시도해 주세요.';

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

  function friendly(error) {
    const msg = error?.message || String(error);
    if (/Invalid login credentials/i.test(msg)) return '아이디(이메일) 또는 비밀번호가 맞지 않아요.';
    if (/Database error saving new user/i.test(msg)) return '아이디나 닉네임이 이미 쓰이고 있거나 형식이 맞지 않아요. 다시 확인해 주세요.';
    if (/profiles_username_key/i.test(msg)) return '이미 쓰이고 있는 아이디예요.';
    if (/profiles_nickname_key/i.test(msg)) return '이미 쓰이고 있는 닉네임이에요.';
    if (/weak_password|Password should contain|password is known/i.test(msg)) return '비밀번호가 너무 쉬워요. 영문 대문자, 소문자, 숫자, 특수문자를 섞어 8자 이상으로 만들어 주세요.';
    if (/already registered/i.test(msg)) return '이미 가입된 이메일이에요.';
    if (/Password should be at least/i.test(msg)) return '비밀번호는 8자 이상이어야 해요.';
    if (/Email not confirmed/i.test(msg)) return '메일함에서 인증 링크를 먼저 눌러주세요.';
    if (/different from the old password/i.test(msg)) return '지금 쓰는 비밀번호와 다른 비밀번호로 정해 주세요.';
    if (/Auth session missing|session.*expired/i.test(msg)) return '재설정 링크가 만료됐어요. 비밀번호 찾기를 다시 해 주세요.';
    if (/Password should|weak password/i.test(msg)) return '비밀번호 조건을 확인해 주세요.';
    if (/valid email|invalid format/i.test(msg)) return '이메일 형식을 확인해 주세요.';
    if (/rate limit/i.test(msg)) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
    if (/Error sending .*email/i.test(msg)) return '인증 메일을 보내지 못했어요. 잠시 후 다시 시도하거나 jeho0809@naver.com으로 알려 주세요.';
    if (/row-level security/i.test(msg)) return '권한이 없어요. 다시 로그인해 주세요.';
    if (/violates check constraint/i.test(msg)) return '입력한 내용을 다시 확인해 주세요.';
    if (/user_recipes|recipe_likes|recipe_reviews/i.test(msg) && /does not exist|Could not find/i.test(msg)) return '필요한 테이블이 아직 없어요. supabase/schema.sql을 다시 실행해 주세요.';
    if (/Bucket not found/i.test(msg)) return '사진 저장소가 아직 없어요. supabase/schema.sql을 다시 실행해 주세요.';
    if (/exceeded the maximum allowed size|Payload too large/i.test(msg)) return '사진이 너무 커요. 다른 사진을 골라 주세요.';
    if (/Failed to fetch|NetworkError/i.test(msg)) return '서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.';
    return msg;
  }

  async function call(promise) {
    const { data, error } = await promise;
    if (error) throw new Error(friendly(error));
    return data;
  }

  async function social(promise) {
    const { data, error } = await promise;
    if (!error) return data;
    if (/does not exist|Could not find|schema cache/i.test(error.message || '')) return null;
    throw new Error(friendly(error));
  }

  async function saved(promise) {
    const { error } = await promise;
    if (!error) return true;
    if (/does not exist|Could not find|schema cache/i.test(error.message || '')) return null;
    throw new Error(friendly(error));
  }

  const DAY = 24 * 60 * 60 * 1000;
  const PHOTO_BUCKET = 'review-photos';
  const DEMO_LIKES_KEY = 'fridge:likes';
  const DEMO_REVIEWS_KEY = 'fridge:reviews';

  function demoReadKey(key) {
    try {
      return JSON.parse(localStorage.getItem(key) || '[]');
    } catch {
      return [];
    }
  }

  function demoWriteKey(key, list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {
      throw new Error('브라우저 저장소가 가득 찼어요. 사진이 있는 후기를 몇 개 지워 주세요.');
    }
  }

  const demoLikes = () => demoReadKey(DEMO_LIKES_KEY);
  const demoReviews = () => demoReadKey(DEMO_REVIEWS_KEY);

  // build(cols)가 만든 요청을 보내고, photo_path 칸이 없다는 오류면 그 칸 없이 한 번 더
  async function recipeQuery(build) {
    let res = await build(recipeCols());
    if (res.error && recipePhotoColumn && /photo_path/i.test(res.error.message || '')) {
      recipePhotoColumn = false;
      res = await build(recipeCols());
    }
    if (res.error) throw new Error(friendly(res.error));
    return res.data;
  }

  function withRecipePhoto(row) {
    if (!row) return row;
    return { ...row, photo_url: row.photo_path ? sb.storage.from(PHOTO_BUCKET).getPublicUrl(row.photo_path).data.publicUrl : null };
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  async function loadProfile() {
    profile = null;
    profileState = 'none';
    if (!sb || !user) return;
    const { data, error } = await sb.from('profiles').select('username, nickname, full_name').eq('id', user.id).maybeSingle();
    if (error) {
      profileState = /does not exist|Could not find|schema cache/i.test(error.message || '') ? 'unavailable' : 'none';
      return;
    }
    profile = data;
    profileState = data ? 'ok' : 'missing';
  }

  return {
    isDemo: !sb,
    ready,

    get user() {
      return user;
    },

    get profile() {
      return profile;
    },

    get profileState() {
      return profileState;
    },

    async init() {
      try {
        return await this.initSession();
      } finally {
        markReady();
      }
    },

    async initSession() {
      if (!sb) {
        user = { id: 'demo', email: '데모 모드' };
        return user;
      }
      const { data } = await sb.auth.getSession();
      user = data.session?.user ?? null;
      await loadProfile();
      sb.auth.onAuthStateChange((_event, session) => {
        const next = session?.user ?? null;
        if (next?.id === user?.id) return;
        user = next;
        setTimeout(async () => {
          await loadProfile();
          listeners.forEach((fn) => fn(user));
        }, 0);
      });
      return user;
    },

    onAuthChange(fn) {
      listeners.push(fn);
    },

    async signIn(identifier, password) {
      const id = identifier.trim();
      if (id.includes('@')) {
        await call(sb.auth.signInWithPassword({ email: id, password }));
        return;
      }
      if (location.protocol === 'file:') throw new Error('아이디 로그인은 npm run dev나 배포된 사이트에서만 돼요. 이메일로 로그인해 주세요.');
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: id.toLowerCase(), password }),
      }).catch(() => null);
      const data = res ? await res.json().catch(() => ({})) : {};
      if (!res || !res.ok || !data.access_token) throw new Error(data.error || '로그인 서버에 연결하지 못했어요. 이메일로 로그인해 보세요.');
      await call(sb.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token }));
    },

    async signUp({ email, password, username, nickname, fullName }) {
      const data = await call(sb.auth.signUp({
        email,
        password,
        options: {
          data: { username, nickname, full_name: fullName },
          emailRedirectTo: location.protocol === 'file:' ? undefined : location.origin,
        },
      }));
      return Boolean(data.session);
    },

    async listPrices() {
      if (!sb) return [];
      const KEY = 'fridge:prices';
      try {
        const c = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (c && Date.now() - c.at < 6 * 3600_000) return c.rows;
      } catch {}
      const { data, error } = await sb.from('ingredient_prices').select('ing_id, won_per_100, item, price_date');
      if (error) return [];
      try {
        localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), rows: data }));
      } catch {}
      return data;
    },

    async checkAvailable({ username = null, nickname = null }) {
      if (!sb) return null;
      const { data, error } = await sb.rpc('signup_available', { p_username: username, p_nickname: nickname });
      if (error) return null;
      return data;
    },

    async accessToken() {
      if (!sb || !user) return null;
      const { data } = await sb.auth.getSession();
      return data.session?.access_token ?? null;
    },

    async deleteAccount(password, { clearLocal = true } = {}) {
      if (!sb || !user) throw new Error('로그인이 필요해요.');
      if (location.protocol === 'file:') throw new Error('회원 탈퇴는 배포된 사이트나 npm run dev에서만 할 수 있어요.');
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('로그인이 만료됐어요. 다시 로그인한 뒤 시도해 주세요.');
      const res = await fetch('/api/delete-account', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ password }),
      }).catch(() => null);
      const body = res ? await res.json().catch(() => ({})) : {};
      if (!res || !res.ok) throw new Error(body.error || '탈퇴 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
      await sb.auth.signOut({ scope: 'local' }).catch(() => {});
      const keys = ['fridge:nickname', 'fridge:favorites'];
      if (clearLocal) keys.push('fridge:cooklog', 'fridge:shopping', 'fridge:plan');
      else {
        try {
          const log = JSON.parse(localStorage.getItem('fridge:cooklog') || '[]');
          localStorage.setItem('fridge:cooklog', JSON.stringify(log.map(({ u, synced, ...e }) => e)));
        } catch {}
      }
      keys.forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {}
      });
    },

    async listCookLogs() {
      if (!sb || !user) return null;
      return social(sb.from('cook_logs').select('id, recipe_id, name, servings, cooked_at').order('cooked_at', { ascending: false }).limit(1000));
    },

    async addCookLogs(entries) {
      if (!sb || !user || !entries.length) return null;
      const rows = entries.map((e) => ({
        user_id: user.id,
        id: String(e.id).slice(0, 64),
        recipe_id: String(e.recipeId).slice(0, 100),
        name: String(e.name || '요리').slice(0, 100),
        servings: e.servings || 1,
        cooked_at: e.at,
      }));
      return saved(sb.from('cook_logs').upsert(rows, { onConflict: 'user_id,id', ignoreDuplicates: true }));
    },

    // 내 냉장고 재료 (로그인했을 때만). 표가 없으면 null
    async getFridge() {
      if (!sb || !user) return null;
      const rows = await social(sb.from('fridge_items').select('items').limit(1));
      return rows === null ? null : rows[0]?.items || [];
    },

    async saveFridge(items) {
      if (!sb || !user) return null;
      return saved(sb.from('fridge_items').upsert({ user_id: user.id, items, updated_at: new Date().toISOString() }));
    },

    async removeCookLog(id) {
      if (!sb || !user) return null;
      return saved(sb.from('cook_logs').delete().eq('id', id));
    },

    async completeProfile({ username, nickname, fullName }) {
      await call(sb.from('profiles').insert({ id: user.id, username, nickname, full_name: fullName }));
      await loadProfile();
      listeners.forEach((fn) => fn(user));
    },

    // 비밀번호 재설정 메일. 가입 여부는 알려 주지 않고 항상 같은 안내
    async requestPasswordReset(identifier) {
      const id = identifier.trim();
      if (!sb) throw new Error('데모 모드에서는 비밀번호를 찾을 수 없어요.');
      if (id.includes('@')) {
        const { error } = await sb.auth.resetPasswordForEmail(id, { redirectTo: `${location.origin}/` });
        if (error && /rate limit|security purposes/i.test(error.message || '')) throw new Error('메일을 너무 자주 요청했어요. 잠시 후 다시 해 주세요.');
        return '가입된 이메일이라면 비밀번호 재설정 메일을 보냈어요. 메일함(스팸함 포함)을 확인해 주세요.';
      }
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: id.toLowerCase(), recover: true, origin: location.origin }),
      }).catch(() => null);
      const data = res ? await res.json().catch(() => ({})) : {};
      if (!res || !res.ok) throw new Error(data.error || '서버에 연결하지 못했어요. 이메일로 다시 시도해 주세요.');
      return data.message;
    },

    async updatePassword(password) {
      await call(sb.auth.updateUser({ password }));
    },

    takeRecovery() {
      const r = recovering;
      recovering = false;
      if (r && /type=recovery/.test(location.hash)) history.replaceState(null, '', `${location.pathname}${location.search}`);
      return r;
    },

    takeLinkError() {
      const e = linkError;
      linkError = '';
      return e;
    },

    async signOut() {
      await call(sb.auth.signOut());
    },

    async listFavorites() {
      if (!sb) return demoRead();
      if (!user) return [];
      return call(
        sb.from('favorites')
          .select('recipe_id, recipe_name, servings, ingredients, created_at')
          .order('created_at', { ascending: false }),
      );
    },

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

    /* ---------- 사용자 레시피 ---------- */
    async listUserRecipes({ q = '', cuisine = 'all', mine = false, ing = '', offset = 0, limit = 24 } = {}) {
      const word = q.trim().replace(/[%_\\,()]/g, '');
      if (!sb) {
        return demoRecipes()
          .filter((r) => (!word || r.name.includes(word)) && (cuisine === 'all' || r.cuisine === cuisine) && (!mine || r.user_id === 'demo') && (!ing || r.items.some((it) => it.ing === ing)))
          .slice(offset, offset + limit);
      }
      const rows = await recipeQuery((cols) => {
        let query = sb.from('user_recipes').select(cols);
        if (word) query = query.ilike('name', `%${word}%`);
        if (cuisine !== 'all') query = query.eq('cuisine', cuisine);
        if (mine) query = query.eq('user_id', user?.id);
        if (ing) query = query.contains('items', [{ ing }]);
        return query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);
      });
      return rows.map(withRecipePhoto);
    },

    async getUserRecipes(ids) {
      if (!ids.length) return [];
      if (!sb) return demoRecipes().filter((r) => ids.includes(r.id));
      const rows = await recipeQuery((cols) => sb.from('user_recipes').select(cols).in('id', ids));
      return rows.map(withRecipePhoto);
    },

    // photo: 줄인 사진(Blob), removePhoto: 있던 사진 빼기, oldPath: 고치기 전 사진 경로 (바꾸거나 뺄 때 지움)
    async saveUserRecipe(fields, id = null, { photo = null, removePhoto = false, oldPath = null } = {}) {
      if (!sb) {
        const list = demoRecipes();
        const now = new Date().toISOString();
        const old = list.find((r) => r.id === id);
        const extra = photo ? { photo_url: await blobToDataUrl(photo) } : removePhoto ? { photo_url: null } : {};
        const row = old
          ? { ...old, ...fields, ...extra, updated_at: now }
          : { ...fields, ...extra, id: crypto.randomUUID?.() || String(Date.now()), user_id: 'demo', created_at: now, updated_at: now };
        demoRecipesWrite([row, ...list.filter((r) => r.id !== row.id)].sort((a, b) => b.created_at.localeCompare(a.created_at)));
        return row;
      }
      if (!user) throw new Error('로그인이 필요해요.');
      if (photo && recipePhotoColumn) {
        const probe = await sb.from('user_recipes').select('photo_path').limit(0);
        if (probe.error && /photo_path/i.test(probe.error.message || '')) recipePhotoColumn = false;
      }
      if (photo && !recipePhotoColumn) throw new Error(NO_PHOTO_COLUMN);

      const payload = { ...fields };
      let newPath = null;
      if (photo) {
        newPath = `${user.id}/r-${crypto.randomUUID?.() || Date.now()}.jpg`;
        await call(sb.storage.from(PHOTO_BUCKET).upload(newPath, photo, { contentType: 'image/jpeg', upsert: false }));
        payload.photo_path = newPath;
      } else if (removePhoto) payload.photo_path = null;

      let row;
      try {
        row = await recipeQuery((cols) => {
          const body = { ...payload };
          if (!recipePhotoColumn) delete body.photo_path;
          const query = id
            ? sb.from('user_recipes').update(body).eq('id', id)
            : sb.from('user_recipes').insert({ ...body, user_id: user.id });
          return query.select(cols).single();
        });
      } catch (err) {
        if (newPath) sb.storage.from(PHOTO_BUCKET).remove([newPath]);
        throw err;
      }
      if ((newPath || removePhoto) && oldPath && oldPath !== newPath) sb.storage.from(PHOTO_BUCKET).remove([oldPath]);
      return withRecipePhoto(row);
    },

    async deleteUserRecipe(id, photoPath = null) {
      if (!sb) {
        demoRecipesWrite(demoRecipes().filter((r) => r.id !== id));
        return;
      }
      await call(sb.from('user_recipes').delete().eq('id', id));
      if (photoPath) sb.storage.from(PHOTO_BUCKET).remove([photoPath]);
    },

    /* ---------- 추천, 후기 ---------- */

    async likeCounts() {
      if (!sb) {
        const counts = {};
        demoLikes().forEach((l) => {
          const c = (counts[l.recipe_id] ||= { likes: 0, week_likes: 0 });
          c.likes += 1;
          if (Date.now() - Date.parse(l.created_at) < 7 * DAY) c.week_likes += 1;
        });
        return counts;
      }
      const rows = await social(sb.from('recipe_like_counts').select('recipe_id, likes, week_likes').limit(2000));
      return rows && Object.fromEntries(rows.map((r) => [r.recipe_id, { likes: r.likes, week_likes: r.week_likes }]));
    },

    async myLikes() {
      if (!sb) return demoLikes().map((l) => l.recipe_id);
      if (!user) return [];
      const rows = await social(sb.from('recipe_likes').select('recipe_id').eq('user_id', user.id));
      return rows && rows.map((r) => r.recipe_id);
    },

    async setLike(recipeId, on) {
      if (!sb) {
        const rest = demoLikes().filter((l) => l.recipe_id !== recipeId);
        demoWriteKey(DEMO_LIKES_KEY, on ? [...rest, { recipe_id: recipeId, created_at: new Date().toISOString() }] : rest);
        return;
      }
      if (!user) throw new Error('로그인이 필요해요.');
      await call(on
        ? sb.from('recipe_likes').upsert({ recipe_id: recipeId, user_id: user.id }, { onConflict: 'user_id,recipe_id', ignoreDuplicates: true })
        : sb.from('recipe_likes').delete().eq('recipe_id', recipeId).eq('user_id', user.id));
    },

    async chefOfMonth() {
      if (!sb) return null;
      const rows = await social(sb.from('monthly_chefs').select('author_name, likes, recipes').order('likes', { ascending: false }).limit(1));
      return rows?.[0] || null;
    },

    async listReviews(recipeId) {
      if (!sb) return demoReviews().filter((r) => r.recipe_id === recipeId);
      const query = (cols) => sb.from('recipe_reviews').select(cols).eq('recipe_id', recipeId).order('created_at', { ascending: false }).limit(50);
      const base = 'id, recipe_id, user_id, author_name, body, photo_path, created_at';
      // 별점 칸이 아직 없으면(schema.sql 실행 전) 별점 없이
      const first = await query(`${base}, rating`);
      const rows = first.error && /rating/i.test(first.error.message || '') ? await social(query(base)) : await social(Promise.resolve(first));
      return rows && rows.map((r) => ({
        ...r,
        photo_url: r.photo_path ? sb.storage.from(PHOTO_BUCKET).getPublicUrl(r.photo_path).data.publicUrl : null,
      }));
    },

    async addReview({ recipe_id, author_name, body, photo, rating }) {
      if (!sb) {
        const photo_url = photo ? await blobToDataUrl(photo) : null;
        const row = { id: crypto.randomUUID?.() || String(Date.now()), recipe_id, user_id: 'demo', author_name, body, rating, photo_url, created_at: new Date().toISOString() };
        demoWriteKey(DEMO_REVIEWS_KEY, [row, ...demoReviews()].slice(0, 200));
        return row;
      }
      if (!user) throw new Error('로그인이 필요해요.');
      let photo_path = null;
      if (photo) {
        photo_path = `${user.id}/${crypto.randomUUID?.() || Date.now()}.jpg`;
        await call(sb.storage.from(PHOTO_BUCKET).upload(photo_path, photo, { contentType: 'image/jpeg', upsert: false }));
      }
      try {
        const row = { recipe_id, author_name, body, photo_path, user_id: user.id, rating };
        const first = await sb.from('recipe_reviews').insert(row).select().single();
        if (first.error && /rating/i.test(first.error.message || '')) {
          delete row.rating;
          return await call(sb.from('recipe_reviews').insert(row).select().single());
        }
        return await call(Promise.resolve(first));
      } catch (err) {
        if (photo_path) sb.storage.from(PHOTO_BUCKET).remove([photo_path]);
        throw err;
      }
    },

    // 신고: target_type 'recipe' | 'review'. 같은 글은 한 번만
    // 만들 수 있는 요리가 0건이었던 재료 조합 (재료 이름만, 누가 했는지는 남기지 않음). 실패해도 조용히 넘어감
    async logEmptySearch(names) {
      if (!sb || !names.length) return;
      try {
        await sb.from('ingredient_searches').insert({ kind: 'empty', ingredients: names.slice(0, 25).map((n) => String(n).slice(0, 40)) });
      } catch {}
    },

    async report({ type, id, reason, detail }) {
      if (!sb) return true;
      if (!user) throw new Error('로그인이 필요해요.');
      const { error } = await sb.from('reports').insert({ reporter: user.id, target_type: type, target_id: String(id), reason, detail: detail || null });
      if (!error) return true;
      if (error.code === '23505' || /duplicate/i.test(error.message || '')) throw new Error('이미 신고한 글이에요. 확인 중이니 조금만 기다려 주세요.');
      if (/does not exist|Could not find|schema cache/i.test(error.message || '')) throw new Error('신고 기능이 아직 준비되지 않았어요.');
      throw new Error(friendly(error));
    },

    async deleteReview(review) {
      if (!sb) {
        demoWriteKey(DEMO_REVIEWS_KEY, demoReviews().filter((r) => r.id !== review.id));
        return;
      }
      await call(sb.from('recipe_reviews').delete().eq('id', review.id));
      if (review.photo_path) await sb.storage.from(PHOTO_BUCKET).remove([review.photo_path]);
    },
  };
})();
