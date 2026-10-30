// AI 셰프: 재료 목록 → Gemini로 레시피 1개 만들기
// POST /api/chef  { ingredients: ['계란', '김치'], exclude: ['김치볶음밥'] }
//   → { recipe: { name, cuisine, cuisine_name, minutes, level, tools, kcal, items, steps, tip } }
// API 키는 서버 환경변수(GEMINI_API_KEY)에만 두고 브라우저로 보내지 않습니다.
// Vercel에서는 이 파일이 그대로 서버리스 함수가 되고, 로컬에서는 scripts/dev.mjs가 불러 씁니다.
//
// 토큰 아끼기 (무료 플랜 기준)
//   - 가장 저렴한 flash-lite 모델, 생각(thinking) 최소, 출력 길이 제한
//   - JSON 형식을 강제해 군더더기 문장 없이 필요한 값만 받음
//   - 항상 1인분으로 받고 인분 계산은 화면에서 (인분마다 다시 묻지 않음)
//   - 같은 재료 조합은 서버 메모리와 브라우저에 캐시

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
const ENDPOINT = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

// web/js/recipe-core.js의 UNITS와 같게 유지
const UNITS = ['밥숟가락', '티스푼', '종이컵', '꼬집', '개', '줌', '장', '쪽', '대', '공기', '캔', '팩', '봉지', '약간'];
const TOOLS = ['pan', 'pot', 'micro', 'none'];
const CUISINES = ['korean', 'western', 'chinese', 'japanese', 'other'];

const SYSTEM_PROMPT = `당신은 한식, 양식, 중식, 일식은 물론 태국, 베트남, 인도, 멕시코, 지중해 요리까지 전 세계 요리를 통달한 5성급 호텔 총괄 셰프입니다.
지금은 요리를 잘 모르는 자취생 친구에게 냉장고 속 재료로 오늘 한 끼를 알려주고 있습니다. 셰프의 비법은 살리되, 말은 친구에게 하듯 쉽게 풀어 주세요.

[재료]
- 사용자가 준 재료를 주인공으로 씁니다. 모두 쓸 필요는 없습니다.
- 물, 소금, 설탕, 간장, 식용유, 후추는 집에 있다고 보고 자유롭게 씁니다. 쓴 것은 재료 목록에 양과 함께 적습니다.
- 그 밖의 재료는 꼭 필요할 때만 1~2개 더하고, 없어도 되는 재료는 opt를 true로 합니다.
- 양은 1인분 기준입니다. 단위는 밥숟가락, 티스푼, 종이컵, 꼬집, 개, 줌, 장, 쪽, 대, 공기, 캔, 팩, 봉지, 약간만 씁니다. ml, g, cc는 쓰지 않습니다.
- 마른 미역, 다시마, 건표고버섯, 당면처럼 물에 불리면 몇 배로 커지는 말린 재료는 이름에 "마른"을 붙이고 마른 상태의 양으로 적습니다. 1인분에 마른 미역은 반 줌(약 2~3g), 다시마는 손바닥 반만 한 1장, 당면은 1줌을 넘기지 않습니다.

[조리]
- 자취방 부엌 기준으로 프라이팬, 냄비, 전자레인지, 칼과 도마만 씁니다. 오븐, 에어프라이어, 믹서, 튀김기는 쓰지 않습니다.
- 되도록 30분 안에 끝나는 요리를 고릅니다.
- 만드는 법은 3~7단계, 한 단계에 한두 동작만 적습니다.
- 단계마다 불 세기(센불, 중불, 약불)와 시간(예: 3분, 30초)을 숫자로 적고, 다음 단계로 넘어갈 신호(색, 소리, 냄새, 질감)를 알려 줍니다.
- 전문 용어는 피하고, 꼭 써야 하면 괄호 안에 쉬운 말로 풀어 줍니다.
- 단계 안에는 재료의 양을 다시 쓰지 않습니다. 양은 화면이 인분에 맞춰 따로 보여 줍니다.

[그 밖]
- tip에는 셰프만 아는 맛의 비결 하나를 1~2문장으로 적습니다.
- cuisine은 korean, western, chinese, japanese, other 중 하나, cuisine_name은 한식, 양식, 태국식처럼 짧게 적습니다.
- kcal은 1인분의 대략적인 칼로리입니다.
- 피할 요리가 주어지면 그것과 다른 요리를 고릅니다.
- 재료가 음식이 아니거나 요리를 만들 수 없으면 error에 이유를 한 문장으로 적습니다.`;

// Gemini 구조화 출력 형식 (이 모양의 JSON만 돌려받음)
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    error: { type: 'STRING' },
    name: { type: 'STRING' },
    cuisine: { type: 'STRING', enum: CUISINES },
    cuisine_name: { type: 'STRING' },
    minutes: { type: 'INTEGER' },
    level: { type: 'INTEGER', description: '1 쉬움, 2 보통, 3 어려움' },
    tools: { type: 'ARRAY', items: { type: 'STRING', enum: TOOLS } },
    kcal: { type: 'INTEGER' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          qty: { type: 'NUMBER', description: '약간이면 0' },
          unit: { type: 'STRING', enum: UNITS },
          opt: { type: 'BOOLEAN' },
        },
        required: ['name', 'qty', 'unit', 'opt'],
      },
    },
    steps: { type: 'ARRAY', items: { type: 'STRING' } },
    tip: { type: 'STRING' },
  },
  propertyOrdering: ['error', 'name', 'cuisine', 'cuisine_name', 'minutes', 'level', 'tools', 'kcal', 'items', 'steps', 'tip'],
};

/* ---------- 남용 막기 · 캐시 (서버 인스턴스 메모리, 재시작하면 비워짐) ---------- */
const RATE = { windowMs: 60_000, max: 10 }; // 연타 막기: IP당 1분에 10번 (하루 횟수는 아래 DB 한도)
const hits = new Map();
const cache = new Map(); // 재료 조합 → 레시피
const CACHE_MAX = 200;
const CACHE_TTL = 24 * 60 * 60 * 1000;
let thinkingUnsupported = false; // 모델이 생각 설정을 안 받으면 다음부터 빼고 보냄

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE.windowMs);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > RATE.max;
}

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit || Date.now() - hit.at > CACHE_TTL) return null;
  return hit.recipe;
}

function cacheSet(key, recipe) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, { recipe, at: Date.now() });
}

/* ---------- 하루 사용 횟수 (Supabase ai_usage, 서버 인스턴스끼리 공유) ---------- */
// 비회원은 IP마다, 회원은 계정마다 하루 횟수 + 사이트 전체 하루 상한. 숫자는 환경변수로 바꿀 수 있음
// Supabase 서버 키가 없으면(로컬 등) 하루 한도 없이 위의 1분 제한만 씀
const crypto = require('node:crypto');
const LIMITS = {
  guest: Number(process.env.AI_GUEST_DAILY) || 10,
  member: Number(process.env.AI_MEMBER_DAILY) || 50,
  site: Number(process.env.AI_SITE_DAILY) || 900,
};
const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SB_PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY || '';
const SB_SECRET = process.env.SUPABASE_SECRET_KEY || '';
const quotaOn = () => Boolean(SB_URL && SB_PUBLISHABLE && SB_SECRET);

function adminHeaders() {
  const h = { apikey: SB_SECRET, 'content-type': 'application/json' };
  if (SB_SECRET.startsWith('eyJ')) h.authorization = `Bearer ${SB_SECRET}`;
  return h;
}

async function rpc(fn, args) {
  const res = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: adminHeaders(), body: JSON.stringify(args), signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${fn}: HTTP ${res.status}`);
  return res.status === 204 ? null : res.json();
}

// 누가 부르는지: 로그인 토큰이 맞으면 회원, 아니면 IP(해시)
async function whoIs(req, ip) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (token) {
    const me = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_PUBLISHABLE, authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }).catch(() => null);
    const user = me?.ok ? await me.json().catch(() => null) : null;
    if (user?.id) return { key: `user:${user.id}`, limit: LIMITS.member, member: true };
  }
  const hash = crypto.createHash('sha256').update(`${ip}|${SB_SECRET}`).digest('hex').slice(0, 32);
  return { key: `ip:${hash}`, limit: LIMITS.guest, member: false };
}

function quotaMessage(r, who) {
  if (r.reason === 'site') return '오늘은 AI 셰프를 찾는 분이 많아 준비한 횟수가 다 찼어요. 내일 다시 해 주세요.';
  return who.member
    ? `오늘 쓸 수 있는 ${who.limit}번을 다 썼어요. 내일 다시 만나요.`
    : `비회원은 하루 ${who.limit}번까지예요. 로그인하면 하루 ${LIMITS.member}번까지 쓸 수 있어요.`;
}

/* ---------- 입력 · 출력 정리 ---------- */
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const clamp = (n, lo, hi, fallback) => (Number.isFinite(Number(n)) ? Math.min(hi, Math.max(lo, Math.round(Number(n)))) : fallback);

function readInput(body) {
  const list = (v, maxItems, maxLen) => [...new Set((Array.isArray(v) ? v : []).map((x) => clean(x, maxLen)).filter(Boolean))].slice(0, maxItems);
  return { ingredients: list(body?.ingredients, 15, 20), exclude: list(body?.exclude, 5, 40) };
}

// 모델이 형식을 조금 어겨도 화면이 깨지지 않게 범위를 맞춤
// 말린 재료는 불리면 몇 배로 커져서, AI가 많이 적어도 1인분 상한으로 줄임 (불린 것은 그대로)
const DRIED_MAX = [
  [/미역/, { 줌: 0.5, 밥숟가락: 2 }], // 마른 미역 반 줌 ≈ 2.5g
  [/다시마/, { 장: 1 }],
  [/당면/, { 줌: 1 }],
];
function driedCap(name, unit, qty) {
  if (/불린/.test(name)) return qty;
  const max = DRIED_MAX.find(([re]) => re.test(name))?.[1]?.[unit];
  return max ? Math.min(qty, max) : qty;
}

function tidy(raw) {
  const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, 20).map((it) => {
    const unit = UNITS.includes(it?.unit) ? it.unit : '약간';
    const name = clean(it?.name, 30);
    return {
      name,
      qty: unit === '약간' ? 0 : driedCap(name, unit, Math.min(99, Math.max(0.25, Math.round((Number(it?.qty) || 1) * 4) / 4))),
      unit,
      opt: Boolean(it?.opt),
    };
  }).filter((it) => it.name);
  const steps = (Array.isArray(raw.steps) ? raw.steps : []).map((s) => clean(s, 200)).filter(Boolean).slice(0, 10);
  const tools = [...new Set((Array.isArray(raw.tools) ? raw.tools : []).filter((t) => TOOLS.includes(t)))];
  return {
    name: clean(raw.name, 40),
    cuisine: CUISINES.includes(raw.cuisine) ? raw.cuisine : 'other',
    cuisine_name: clean(raw.cuisine_name, 10) || '세계 요리',
    minutes: clamp(raw.minutes, 1, 240, 20),
    level: clamp(raw.level, 1, 3, 1),
    tools: tools.length ? tools : ['pan'],
    kcal: raw.kcal == null ? null : clamp(raw.kcal, 0, 3000, null),
    items,
    steps,
    tip: clean(raw.tip, 200),
  };
}

/* ---------- Gemini 호출 ---------- */
async function askGemini(key, { ingredients, exclude }) {
  const prompt = `재료: ${ingredients.join(', ')}${exclude.length ? `\n피할 요리: ${exclude.join(', ')}` : ''}`;
  const generationConfig = {
    responseMimeType: 'application/json',
    responseSchema: SCHEMA,
    maxOutputTokens: 1200,
    temperature: 0.8,
    ...(thinkingUnsupported ? {} : { thinkingConfig: { thinkingLevel: 'minimal' } }),
  };
  const res = await fetch(ENDPOINT(MODEL), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig,
    }),
    signal: AbortSignal.timeout(25_000),
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const msg = data?.error?.message || '';
    // 모델이 생각 설정을 지원하지 않으면 한 번만 빼고 다시 시도
    if (res.status === 400 && !thinkingUnsupported && /thinking/i.test(msg)) {
      thinkingUnsupported = true;
      return askGemini(key, { ingredients, exclude });
    }
    const err = new Error(friendly(res.status, msg));
    err.status = res.status === 429 ? 429 : 502;
    throw err;
  }

  const cand = data.candidates?.[0];
  const text = cand?.content?.parts?.map((p) => p.text || '').join('') || '';
  if (!text) {
    const err = new Error(cand?.finishReason === 'SAFETY' || data.promptFeedback?.blockReason
      ? '이 재료로는 레시피를 만들 수 없어요. 다른 재료로 해 보세요.'
      : 'AI 셰프가 답을 주지 않았어요. 다시 시도해 주세요.');
    err.status = 422;
    throw err;
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    const err = new Error('AI 셰프의 답이 중간에 끊겼어요. 다시 시도해 주세요.');
    err.status = 502;
    throw err;
  }
  if (raw.error && !raw.name) {
    const err = new Error(clean(raw.error, 120));
    err.status = 422;
    throw err;
  }
  return { recipe: tidy(raw), tokens: data.usageMetadata?.totalTokenCount ?? null };
}

function friendly(status, msg) {
  if (status === 429) return '무료 사용량 한도에 걸렸어요. 1분쯤 뒤에 다시 해 주세요.';
  if (/API key/i.test(msg)) return 'Gemini API 키가 올바르지 않아요. GEMINI_API_KEY를 확인해 주세요.';
  if (status === 404 || /not found|not supported/i.test(msg)) return `모델(${MODEL})을 쓸 수 없어요. GEMINI_MODEL을 확인해 주세요.`;
  if (status === 403) return 'Gemini API를 쓸 권한이 없어요. 키의 프로젝트 설정을 확인해 주세요.';
  return 'AI 셰프와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.';
}

/* ---------- 요청 처리 ---------- */
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST로 요청해 주세요.' });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return send(res, 503, { error: '서버에 GEMINI_API_KEY가 설정되지 않았어요. .env 또는 Vercel 환경변수를 확인해 주세요.' });

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const input = readInput(body);
  if (!input.ingredients.length) return send(res, 400, { error: '재료를 하나 이상 적어 주세요.' });

  const cacheKey = `${[...input.ingredients].sort().join(',')}|${[...input.exclude].sort().join(',')}`;
  const cached = cacheGet(cacheKey);
  if (cached) return send(res, 200, { recipe: cached, cached: true });

  // Vercel이 넣어 주는 x-real-ip를 먼저 (x-forwarded-for는 사용자가 앞부분을 꾸밀 수 있음)
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  if (limited(ip)) return send(res, 429, { error: '요청이 너무 잦아요. 1분쯤 뒤에 다시 해 주세요.' });

  // 하루 횟수: 성공한 요청만 셈 (실패하면 돌려줌, 캐시로 답한 요청은 위에서 이미 끝남)
  let who = null;
  let usage = null;
  if (quotaOn()) {
    try {
      who = await whoIs(req, ip);
      const r = await rpc('ai_take', { p_key: who.key, p_limit: who.limit, p_site_limit: LIMITS.site });
      if (!r?.ok) {
        const self = r?.reason !== 'site'; // 사이트 전체가 찬 경우엔 개인 남은 횟수를 보여주지 않음
        return send(res, 429, { error: quotaMessage(r || {}, who), quota: r?.reason || 'self', ...(self ? { usage: { used: r?.used ?? who.limit, limit: who.limit, member: who.member } } : {}) });
      }
      usage = { used: r.used, limit: r.limit, member: who.member };
    } catch (err) {
      // 기록 저장소에 문제가 있으면(표가 아직 없음 등) 막지 않고 1분 제한만으로 계속 (서비스가 멈추지 않게)
      console.error('quota check failed:', err.message);
      who = null;
    }
  }
  const refund = () => who && rpc('ai_refund', { p_key: who.key }).catch(() => {});

  try {
    const { recipe, tokens } = await askGemini(key, input);
    if (!recipe.name || !recipe.items.length || !recipe.steps.length) {
      await refund();
      return send(res, 502, { error: 'AI 셰프의 레시피가 완성되지 않았어요. 다시 시도해 주세요.' });
    }
    cacheSet(cacheKey, recipe);
    return send(res, 200, { recipe, tokens, usage });
  } catch (err) {
    await refund();
    const timeout = err.name === 'TimeoutError' || err.name === 'AbortError';
    return send(res, timeout ? 504 : err.status || 500, {
      error: timeout ? 'AI 셰프가 너무 오래 고민하고 있어요. 다시 시도해 주세요.' : err.message,
    });
  }
};

module.exports.LIMITS = LIMITS;

module.exports.MODEL = MODEL;
