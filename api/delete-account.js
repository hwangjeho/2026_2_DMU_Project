const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY || '';
const SECRET = process.env.SUPABASE_SECRET_KEY || '';
const BUCKET = 'review-photos';

const RATE = { windowMs: 10 * 60_000, max: 5 };
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE.windowMs);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > RATE.max;
}

function adminHeaders() {
  const h = { apikey: SECRET, 'content-type': 'application/json' };
  if (SECRET.startsWith('eyJ')) h.authorization = `Bearer ${SECRET}`;
  return h;
}

const timeout = () => AbortSignal.timeout(10_000);

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

async function deletePhotos(userId) {
  for (let round = 0; round < 20; round++) {
    const list = await fetch(`${URL_}/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ prefix: `${userId}/`, limit: 100, offset: 0 }),
      signal: timeout(),
    });
    if (list.status === 404) return;
    if (!list.ok) throw new Error(`사진 목록 실패: HTTP ${list.status}`);
    const files = (await list.json()).filter((f) => f && f.name && f.id !== null);
    if (!files.length) return;
    const del = await fetch(`${URL_}/storage/v1/object/${BUCKET}`, {
      method: 'DELETE',
      headers: adminHeaders(),
      body: JSON.stringify({ prefixes: files.map((f) => `${userId}/${f.name}`) }),
      signal: timeout(),
    });
    if (!del.ok) throw new Error(`사진 삭제 실패: HTTP ${del.status}`);
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST로 요청해 주세요.' });
  if (!URL_ || !PUBLISHABLE || !SECRET) return send(res, 503, { error: '지금 서버 문제로 탈퇴를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' });

  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const password = String(body?.password || '');
  if (!token) return send(res, 401, { error: '로그인한 뒤 탈퇴할 수 있어요.' });
  if (!password || password.length > 72) return send(res, 400, { error: '비밀번호를 적어 주세요.' });

  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  if (limited(ip)) return send(res, 429, { error: '시도가 너무 많아요. 10분 뒤에 다시 해 주세요.' });

  try {
    const me = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: PUBLISHABLE, authorization: `Bearer ${token}` }, signal: timeout() });
    if (!me.ok) return send(res, 401, { error: '로그인이 만료됐어요. 다시 로그인한 뒤 시도해 주세요.' });
    const user = await me.json();
    if (!user?.id || !user?.email) return send(res, 401, { error: '로그인이 만료됐어요. 다시 로그인한 뒤 시도해 주세요.' });

    const check = await fetch(`${URL_}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: PUBLISHABLE, 'content-type': 'application/json' },
      body: JSON.stringify({ email: user.email, password }),
      signal: timeout(),
    });
    if (!check.ok) return send(res, 400, { error: '비밀번호가 맞지 않아요.' });

    await deletePhotos(user.id);
    const del = await fetch(`${URL_}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE', headers: adminHeaders(), signal: timeout() });
    if (!del.ok) {
      console.error('delete user failed', del.status, (await del.text().catch(() => '')).slice(0, 200));
      return send(res, 502, { error: '탈퇴 처리 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' });
    }
    return send(res, 200, { ok: true });
  } catch (err) {
    console.error('delete-account error', err);
    return send(res, 502, { error: '탈퇴 처리 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' });
  }
};
