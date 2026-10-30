// 관리자 페이지(/admin)용 서버 함수: POST /api/admin  { action, ... }   헤더 Authorization: Bearer <로그인 토큰>
// 요청마다 1) 토큰으로 누구인지 확인  2) public.admins에 있는지 확인한 뒤에만 처리합니다.
// 회원 정보 · 정지 · 강제 탈퇴는 secret key가 필요해서 서버에서만 합니다. 환경변수는 api/login.js와 같음
//   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY  (+ AI 하루 한도 표시용 AI_SITE_DAILY)
//
// action
//   dashboard                          대시보드 숫자 · 최근 14일 추이 · 최근 가입 · 인기 레시피 · 관리 기록
//   users        { q, page }           회원 목록 (이메일 · 아이디 · 닉네임 · 이름으로 찾기)
//   user-ban     { id, ban }           로그인 정지 / 해제
//   user-delete  { id }                강제 탈퇴 (후기 사진 → 계정, DB 기록은 함께 삭제)
//   recipes      { q, page, status }   모두의 레시피 목록 (status: all | shown | hidden)
//   recipe-hide  { id, hidden }        숨기기 / 다시 보이기
//   recipe-delete{ id }                삭제 (그 레시피의 추천 · 후기 · 후기 사진도)
//   reviews      { q, page }           후기 목록
//   review-delete{ id }                후기 삭제 (사진도)

const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY || '';
const SECRET = process.env.SUPABASE_SECRET_KEY || '';
const AI_SITE_DAILY = Math.max(1, Number(process.env.AI_SITE_DAILY) || 900);
const BUCKET = 'review-photos';
const PAGE = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const timeout = () => AbortSignal.timeout(10_000);

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function adminHeaders(extra = {}) {
  const h = { apikey: SECRET, 'content-type': 'application/json', ...extra };
  if (SECRET.startsWith('eyJ')) h.authorization = `Bearer ${SECRET}`;
  return h;
}

/* ---------- Supabase REST (secret key) ---------- */
async function rest(pathAndQuery, { method = 'GET', body, prefer } = {}) {
  const res = await fetch(`${URL_}/rest/v1/${pathAndQuery}`, {
    method,
    headers: adminHeaders(prefer ? { prefer } : {}),
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: timeout(),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (/does not exist|Could not find|schema cache/i.test(text)) throw fail(503, '관리자 표가 아직 없어요. supabase/schema.sql을 다시 실행해 주세요.');
    throw fail(502, `DB 요청 실패 (HTTP ${res.status})`);
  }
  if (res.status === 204 || method === 'DELETE' || method === 'PATCH') return null;
  return res.json();
}

// 표가 없거나 실패해도 대시보드의 나머지는 보이게 (그 칸만 비움)
const soft = (p) => p.catch(() => null);

// 개수만: Prefer count=exact → Content-Range "0-0/123"
async function count(table, filter = '') {
  const res = await fetch(`${URL_}/rest/v1/${table}?select=*&limit=1${filter ? `&${filter}` : ''}`, {
    headers: adminHeaders({ prefer: 'count=exact', range: '0-0' }),
    signal: timeout(),
  });
  if (!res.ok) return null;
  const total = Number(String(res.headers.get('content-range') || '').split('/')[1]);
  return Number.isFinite(total) ? total : null;
}

// 회원 전체 (작은 서비스 기준, 최대 10,000명)
async function authUsers() {
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`${URL_}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: adminHeaders(), signal: timeout() });
    if (!res.ok) throw fail(502, `회원 목록을 불러오지 못했어요 (HTTP ${res.status})`);
    const data = await res.json();
    const users = Array.isArray(data) ? data : data.users || [];
    all.push(...users);
    if (users.length < 1000) break;
  }
  return all;
}

async function authUser(id) {
  const res = await fetch(`${URL_}/auth/v1/admin/users/${encodeURIComponent(id)}`, { headers: adminHeaders(), signal: timeout() });
  if (res.status === 404) throw fail(404, '이미 없는 회원이에요.');
  if (!res.ok) throw fail(502, `회원 정보를 불러오지 못했어요 (HTTP ${res.status})`);
  return res.json();
}

async function deleteObjects(paths) {
  if (!paths.length) return;
  const del = await fetch(`${URL_}/storage/v1/object/${BUCKET}`, {
    method: 'DELETE',
    headers: adminHeaders(),
    body: JSON.stringify({ prefixes: paths }),
    signal: timeout(),
  });
  if (!del.ok && del.status !== 404) throw fail(502, `사진 삭제 실패 (HTTP ${del.status})`);
}

// 이 회원 폴더의 후기 사진을 모두 지움 (api/delete-account.js와 같은 방식)
async function deleteUserPhotos(userId) {
  for (let round = 0; round < 20; round++) {
    const list = await fetch(`${URL_}/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ prefix: `${userId}/`, limit: 100, offset: 0 }),
      signal: timeout(),
    });
    if (list.status === 404) return;
    if (!list.ok) throw fail(502, `사진 목록 실패 (HTTP ${list.status})`);
    const files = (await list.json()).filter((f) => f && f.name && f.id !== null);
    if (!files.length) return;
    await deleteObjects(files.map((f) => `${userId}/${f.name}`));
  }
}

/* ---------- 도구 ---------- */
const KST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }); // YYYY-MM-DD
const kstDay = (d) => KST.format(new Date(d));
function lastDays(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(kstDay(Date.now() - i * 86_400_000));
  return out;
}
function perDay(days, dates) {
  const m = Object.fromEntries(days.map((d) => [d, 0]));
  dates.forEach((d) => {
    const k = kstDay(d);
    if (k in m) m[k] += 1;
  });
  return days.map((d) => m[d]);
}
const since = (days) => Date.now() - days * 86_400_000;
const isBanned = (u) => Boolean(u.banned_until && new Date(u.banned_until).getTime() > Date.now());

// PostgREST 필터에 넣을 검색어: 문법 문자(쉼표 · 괄호 · 따옴표 · 와일드카드)는 빼고 40자까지
const searchTerm = (q) => String(q || '').replace(/[,()*%"'\\:.]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
const pageOf = (p) => Math.min(1000, Math.max(1, Math.floor(Number(p) || 1)));
const tally = (rows, key) => (rows || []).reduce((m, r) => ((m[r[key]] = (m[r[key]] || 0) + 1), m), {});
const photoUrl = (p) => (p ? `${URL_}/storage/v1/object/public/${BUCKET}/${p.split('/').map(encodeURIComponent).join('/')}` : null);

async function profilesById() {
  const rows = (await soft(rest('profiles?select=id,username,nickname,full_name&limit=10000'))) || [];
  return Object.fromEntries(rows.map((p) => [p.id, p]));
}

async function adminIds() {
  const rows = await rest('admins?select=user_id');
  return new Set(rows.map((r) => r.user_id));
}

async function writeLog(adminId, action, target) {
  await soft(rest('admin_logs', { method: 'POST', body: { admin_id: adminId, action, target: String(target || '').slice(0, 200) }, prefer: 'return=minimal' }));
}

/* ---------- 대시보드 ---------- */
async function dashboard() {
  const days = lastDays(14);
  const [users, profiles, recipes, reviews, likes, ai, logs, top] = await Promise.all([
    authUsers(),
    profilesById(),
    soft(rest('user_recipes?select=id,name,author_name,created_at,hidden&order=created_at.desc&limit=10000')),
    soft(rest('recipe_reviews?select=created_at&order=created_at.desc&limit=10000')),
    count('recipe_likes'),
    soft(rest(`ai_usage?select=day,count&key=eq.site&day=gte.${days[days.length - 7]}`)),
    soft(rest('admin_logs?select=action,target,created_at,admin_id&order=created_at.desc&limit=8')),
    soft(rest('recipe_like_counts?select=recipe_id,likes&recipe_id=like.u:*&order=likes.desc&limit=5')),
  ]);
  const today = kstDay(Date.now());
  const recipeList = recipes || [];
  const recipeById = Object.fromEntries(recipeList.map((r) => [r.id, r]));
  const aiByDay = Object.fromEntries((ai || []).map((r) => [r.day, r.count]));
  const nick = (id) => profiles[id]?.nickname || null;

  return {
    stats: {
      members: users.length,
      membersToday: users.filter((u) => kstDay(u.created_at) === today).length,
      members7: users.filter((u) => new Date(u.created_at).getTime() > since(7)).length,
      banned: users.filter(isBanned).length,
      recipes: recipes ? recipeList.length : null,
      recipes7: recipes ? recipeList.filter((r) => new Date(r.created_at).getTime() > since(7)).length : null,
      hidden: recipes ? recipeList.filter((r) => r.hidden).length : null,
      reviews: reviews ? reviews.length : null,
      reviews7: reviews ? reviews.filter((r) => new Date(r.created_at).getTime() > since(7)).length : null,
      likes,
      aiToday: ai ? aiByDay[today] || 0 : null,
      aiLimit: AI_SITE_DAILY,
    },
    series: {
      days,
      signups: perDay(days, users.map((u) => u.created_at)),
      recipes: perDay(days, recipeList.map((r) => r.created_at)),
      // ai_usage는 7일만 보관
      ai: ai ? days.slice(-7).map((d) => ({ day: d, count: aiByDay[d] || 0 })) : null,
    },
    recentUsers: users
      .slice()
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5)
      .map((u) => ({ id: u.id, nickname: nick(u.id), username: profiles[u.id]?.username || null, email: u.email, created_at: u.created_at })),
    recentRecipes: recipeList.slice(0, 5).map((r) => ({ id: r.id, name: r.name, author: r.author_name, created_at: r.created_at, hidden: r.hidden })),
    topRecipes: (top || [])
      .map((t) => ({ id: t.recipe_id.slice(2), likes: t.likes }))
      .filter((t) => recipeById[t.id])
      .map((t) => ({ ...t, name: recipeById[t.id].name, author: recipeById[t.id].author_name })),
    logs: (logs || []).map((l) => ({ action: l.action, target: l.target, created_at: l.created_at, admin: nick(l.admin_id) })),
  };
}

/* ---------- 회원 ---------- */
async function listUsers({ q, page }) {
  const [users, profiles, recipes, reviews, admins] = await Promise.all([
    authUsers(),
    profilesById(),
    soft(rest('user_recipes?select=user_id&limit=10000')),
    soft(rest('recipe_reviews?select=user_id&limit=10000')),
    adminIds(),
  ]);
  const recipeN = tally(recipes, 'user_id');
  const reviewN = tally(reviews, 'user_id');
  const term = String(q || '').trim().toLowerCase().slice(0, 60);
  const rows = users
    .map((u) => {
      const p = profiles[u.id] || {};
      return {
        id: u.id,
        email: u.email || '',
        username: p.username || null,
        nickname: p.nickname || null,
        full_name: p.full_name || null,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at || null,
        confirmed: Boolean(u.email_confirmed_at || u.confirmed_at),
        banned: isBanned(u),
        admin: admins.has(u.id),
        recipes: recipeN[u.id] || 0,
        reviews: reviewN[u.id] || 0,
      };
    })
    .filter((r) => !term || [r.email, r.username, r.nickname, r.full_name].some((v) => v && v.toLowerCase().includes(term)))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const p = pageOf(page);
  return { total: rows.length, page: p, pageSize: PAGE, rows: rows.slice((p - 1) * PAGE, p * PAGE) };
}

async function targetMember(me, id) {
  if (!UUID.test(String(id || ''))) throw fail(400, '회원을 찾을 수 없어요.');
  if (id === me.id) throw fail(400, '내 계정은 여기서 바꿀 수 없어요. 내 정보에서 탈퇴해 주세요.');
  if ((await adminIds()).has(id)) throw fail(400, '다른 관리자 계정은 바꿀 수 없어요. 먼저 관리자에서 빼 주세요.');
  const [user, profiles] = await Promise.all([authUser(id), soft(rest(`profiles?select=nickname&id=eq.${id}`))]);
  return { user, label: profiles?.[0]?.nickname || user.email || id };
}

async function banUser(me, { id, ban }) {
  const { label } = await targetMember(me, id);
  const res = await fetch(`${URL_}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: adminHeaders(),
    body: JSON.stringify({ ban_duration: ban ? '876000h' : 'none' }), // 정지 = 100년
    signal: timeout(),
  });
  if (!res.ok) throw fail(502, `처리하지 못했어요 (HTTP ${res.status})`);
  await writeLog(me.id, ban ? '회원 정지' : '정지 해제', label);
  return { ok: true };
}

async function deleteUser(me, { id }) {
  const { label } = await targetMember(me, id);
  await deleteUserPhotos(id); // 사진 삭제가 실패하면 계정은 그대로 둠
  const del = await fetch(`${URL_}/auth/v1/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE', headers: adminHeaders(), signal: timeout() });
  if (!del.ok) throw fail(502, `탈퇴 처리 실패 (HTTP ${del.status})`);
  await writeLog(me.id, '강제 탈퇴', label);
  return { ok: true };
}

/* ---------- 모두의 레시피 ---------- */
async function listRecipes({ q, page, status }) {
  const p = pageOf(page);
  const term = searchTerm(q);
  const filters = [
    term ? `or=(name.ilike.*${encodeURIComponent(term)}*,author_name.ilike.*${encodeURIComponent(term)}*)` : '',
    status === 'hidden' ? 'hidden=is.true' : status === 'shown' ? 'hidden=is.false' : '',
  ].filter(Boolean).join('&');
  const res = await fetch(
    `${URL_}/rest/v1/user_recipes?select=id,name,author_name,user_id,cuisine,created_at,updated_at,hidden&order=created_at.desc${filters ? `&${filters}` : ''}`,
    { headers: adminHeaders({ prefer: 'count=exact', range: `${(p - 1) * PAGE}-${p * PAGE - 1}` }), signal: timeout() },
  );
  if (!res.ok && res.status !== 416) throw fail(502, `레시피 목록을 불러오지 못했어요 (HTTP ${res.status})`);
  const rows = res.status === 416 ? [] : await res.json();
  const total = Number(String(res.headers.get('content-range') || '').split('/')[1]) || 0;
  const ids = rows.map((r) => `u:${r.id}`);
  const inList = `(${ids.map((i) => `"${i}"`).join(',')})`;
  const [likes, reviews] = ids.length
    ? await Promise.all([
      soft(rest(`recipe_like_counts?select=recipe_id,likes&recipe_id=in.${encodeURIComponent(inList)}`)),
      soft(rest(`recipe_reviews?select=recipe_id&recipe_id=in.${encodeURIComponent(inList)}`)),
    ])
    : [[], []];
  const likeN = Object.fromEntries((likes || []).map((l) => [l.recipe_id, l.likes]));
  const reviewN = tally(reviews, 'recipe_id');
  return {
    total,
    page: p,
    pageSize: PAGE,
    rows: rows.map((r) => ({ ...r, likes: likeN[`u:${r.id}`] || 0, reviews: reviewN[`u:${r.id}`] || 0 })),
  };
}

async function targetRecipe(id) {
  if (!UUID.test(String(id || ''))) throw fail(400, '레시피를 찾을 수 없어요.');
  const rows = await rest(`user_recipes?select=id,name,author_name&id=eq.${id}`);
  if (!rows.length) throw fail(404, '이미 지워진 레시피예요.');
  return rows[0];
}

async function hideRecipe(me, { id, hidden }) {
  const r = await targetRecipe(id);
  await rest(`user_recipes?id=eq.${id}`, { method: 'PATCH', body: { hidden: Boolean(hidden) }, prefer: 'return=minimal' });
  await writeLog(me.id, hidden ? '레시피 숨김' : '레시피 다시 보이기', `${r.name} (${r.author_name})`);
  return { ok: true };
}

async function deleteRecipe(me, { id }) {
  const r = await targetRecipe(id);
  const key = encodeURIComponent(`u:${id}`);
  const reviews = (await soft(rest(`recipe_reviews?select=photo_path&recipe_id=eq.${key}`))) || [];
  await deleteObjects(reviews.map((rv) => rv.photo_path).filter(Boolean));
  await soft(rest(`recipe_reviews?recipe_id=eq.${key}`, { method: 'DELETE' }));
  await soft(rest(`recipe_likes?recipe_id=eq.${key}`, { method: 'DELETE' }));
  await rest(`user_recipes?id=eq.${id}`, { method: 'DELETE' });
  await writeLog(me.id, '레시피 삭제', `${r.name} (${r.author_name})`);
  return { ok: true };
}

/* ---------- 후기 ---------- */
async function listReviews({ q, page }) {
  const p = pageOf(page);
  const term = searchTerm(q);
  const filter = term ? `&or=(body.ilike.*${encodeURIComponent(term)}*,author_name.ilike.*${encodeURIComponent(term)}*)` : '';
  const res = await fetch(`${URL_}/rest/v1/recipe_reviews?select=id,recipe_id,user_id,author_name,body,photo_path,created_at&order=created_at.desc${filter}`, {
    headers: adminHeaders({ prefer: 'count=exact', range: `${(p - 1) * PAGE}-${p * PAGE - 1}` }),
    signal: timeout(),
  });
  if (!res.ok && res.status !== 416) throw fail(502, `후기 목록을 불러오지 못했어요 (HTTP ${res.status})`);
  const rows = res.status === 416 ? [] : await res.json();
  const total = Number(String(res.headers.get('content-range') || '').split('/')[1]) || 0;
  // 모두의 레시피 이름 (기본 레시피 이름은 화면이 data.js로 찾음)
  const userIds = [...new Set(rows.filter((r) => r.recipe_id.startsWith('u:')).map((r) => r.recipe_id.slice(2)).filter((i) => UUID.test(i)))];
  const names = userIds.length ? (await soft(rest(`user_recipes?select=id,name&id=in.(${userIds.join(',')})`))) || [] : [];
  const nameById = Object.fromEntries(names.map((n) => [`u:${n.id}`, n.name]));
  return {
    total,
    page: p,
    pageSize: PAGE,
    rows: rows.map((r) => ({ id: r.id, recipe_id: r.recipe_id, recipe_name: nameById[r.recipe_id] || null, author_name: r.author_name, body: r.body, photo: photoUrl(r.photo_path), created_at: r.created_at })),
  };
}

async function deleteReview(me, { id }) {
  if (!UUID.test(String(id || ''))) throw fail(400, '후기를 찾을 수 없어요.');
  const rows = await rest(`recipe_reviews?select=id,author_name,body,photo_path&id=eq.${id}`);
  if (!rows.length) throw fail(404, '이미 지워진 후기예요.');
  if (rows[0].photo_path) await deleteObjects([rows[0].photo_path]);
  await rest(`recipe_reviews?id=eq.${id}`, { method: 'DELETE' });
  await writeLog(me.id, '후기 삭제', `${rows[0].author_name}: ${rows[0].body.slice(0, 40)}`);
  return { ok: true };
}

/* ---------- 관리자 확인 ---------- */
async function requireAdmin(token) {
  if (!token) throw fail(401, '로그인이 필요해요.');
  const me = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: PUBLISHABLE, authorization: `Bearer ${token}` }, signal: timeout() });
  if (!me.ok) throw fail(401, '로그인이 만료됐어요. 다시 로그인해 주세요.');
  const user = await me.json();
  if (!user?.id) throw fail(401, '로그인이 만료됐어요. 다시 로그인해 주세요.');
  const rows = await rest(`admins?select=user_id&user_id=eq.${user.id}`);
  if (!rows.length) throw fail(403, '관리자만 볼 수 있어요.');
  return user;
}

const ACTIONS = {
  dashboard: () => dashboard(),
  users: (me, b) => listUsers(b),
  'user-ban': banUser,
  'user-delete': deleteUser,
  recipes: (me, b) => listRecipes(b),
  'recipe-hide': hideRecipe,
  'recipe-delete': deleteRecipe,
  reviews: (me, b) => listReviews(b),
  'review-delete': deleteReview,
};

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST로 요청해 주세요.' });
  if (!URL_ || !PUBLISHABLE || !SECRET) return send(res, 503, { error: '서버에 SUPABASE_URL · SUPABASE_PUBLISHABLE_KEY · SUPABASE_SECRET_KEY가 없어요.' });

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body && typeof body === 'object' ? body : {};
  const run = ACTIONS[body.action];
  if (!run) return send(res, 400, { error: '알 수 없는 요청이에요.' });

  try {
    const me = await requireAdmin(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    return send(res, 200, await run(me, body));
  } catch (err) {
    if (!err.status) console.error('admin error', err);
    return send(res, err.status || 502, { error: err.status ? err.message : '처리 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' });
  }
};
