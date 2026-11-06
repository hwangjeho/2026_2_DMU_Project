const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY || '';
const SECRET = process.env.SUPABASE_SECRET_KEY || '';

const USERNAME = /^[a-z][a-z0-9_]{3,15}$/;
const WRONG = '아이디 또는 비밀번호가 맞지 않아요.';

const RATE = { windowMs: 5 * 60_000, max: 10 };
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

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

async function emailOf(username) {
  const lookup = await fetch(`${URL_}/rest/v1/rpc/login_email`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({ p_username: username }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!lookup.ok) throw new Error(`login_email ${lookup.status}`);
  const email = await lookup.json();
  return typeof email === 'string' ? email : null;
}

// 아이디로 비밀번호 재설정 메일 보내기. 가입 여부를 알 수 없게 항상 같은 답을 줌
const SENT = '가입된 아이디라면 비밀번호 재설정 메일을 보냈어요. 메일함(스팸함 포함)을 확인해 주세요.';
async function recover(res, username, origin, ip) {
  if (limited(ip)) return send(res, 429, { error: '요청이 너무 많아요. 5분 뒤에 다시 해 주세요.' });
  if (!USERNAME.test(username)) return send(res, 200, { ok: true, message: SENT });
  const redirect = /^https?:\/\/[^/\s]+$/.test(origin) ? `${origin}/` : '';
  try {
    const email = await emailOf(username);
    if (email) {
      const r = await fetch(`${URL_}/auth/v1/recover${redirect ? `?redirect_to=${encodeURIComponent(redirect)}` : ''}`, {
        method: 'POST',
        headers: { apikey: PUBLISHABLE, 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
        signal: AbortSignal.timeout(10_000),
      });
      if (r.status === 429) return send(res, 429, { error: '메일을 너무 자주 요청했어요. 잠시 후 다시 해 주세요.' });
      if (!r.ok) console.error('recover failed', r.status, (await r.text().catch(() => '')).slice(0, 200));
    }
  } catch (err) {
    console.error('recover error', err);
  }
  return send(res, 200, { ok: true, message: SENT });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST로 요청해 주세요.' });
  if (!URL_ || !PUBLISHABLE || !SECRET) {
    return send(res, 503, { error: '아이디 로그인이 아직 설정되지 않았어요. 이메일로 로그인해 주세요.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const username = String(body?.username || '').trim().toLowerCase();
  const password = String(body?.password || '');
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  if (body?.recover) return recover(res, username, String(body?.origin || ''), ip);
  if (!USERNAME.test(username) || !password || password.length > 72) return send(res, 400, { error: WRONG });

  if (limited(ip)) return send(res, 429, { error: '로그인 시도가 너무 많아요. 5분 뒤에 다시 해 주세요.' });

  try {
    const lookup = await fetch(`${URL_}/rest/v1/rpc/login_email`, {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ p_username: username }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!lookup.ok) {
      const detail = await lookup.text().catch(() => '');
      console.error('login_email failed', lookup.status, detail.slice(0, 200));
      return send(res, 502, { error: '로그인 서버에 문제가 있어요. 이메일로 로그인해 주세요.' });
    }
    const email = await lookup.json();
    if (!email || typeof email !== 'string') return send(res, 400, { error: WRONG });

    const token = await fetch(`${URL_}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: PUBLISHABLE, 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = await token.json().catch(() => ({}));
    if (!token.ok) {
      const code = data.error_code || data.code || '';
      if (/email_not_confirmed/.test(code) || /not confirmed/i.test(data.msg || data.error_description || '')) {
        return send(res, 400, { error: '메일함에서 인증 링크를 먼저 눌러주세요.' });
      }
      if (token.status === 429) return send(res, 429, { error: '로그인 시도가 너무 많아요. 잠시 후 다시 해 주세요.' });
      return send(res, 400, { error: WRONG });
    }
    return send(res, 200, { access_token: data.access_token, refresh_token: data.refresh_token });
  } catch (err) {
    console.error('login error', err);
    return send(res, 502, { error: '로그인 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.' });
  }
};
