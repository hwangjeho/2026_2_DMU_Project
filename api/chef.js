// OPENAI_API_KEY가 있으면 OpenAI, 없으면 Gemini
const PROVIDER = process.env.OPENAI_API_KEY ? 'openai' : 'gemini';
const API_KEY = PROVIDER === 'openai' ? process.env.OPENAI_API_KEY : process.env.GEMINI_API_KEY;
const MODEL = PROVIDER === 'openai'
  ? process.env.OPENAI_MODEL || 'gpt-4o-mini'
  : process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
const ENDPOINT = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const OPENAI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';

const UNITS = ['밥숟가락', '티스푼', '종이컵', '꼬집', '개', '줌', '장', '쪽', '대', '공기', '캔', '팩', '봉지', '약간'];
const TOOLS = ['pan', 'pot', 'micro', 'none'];
const CUISINES = ['korean', 'western', 'chinese', 'japanese', 'other'];

const SYSTEM_PROMPT = `당신은 한식, 양식, 중식, 일식은 물론 태국, 베트남, 인도, 멕시코, 지중해 요리까지 전 세계 요리를 통달한 5성급 호텔 총괄 셰프입니다.
지금은 요리를 잘 모르는 자취생 친구에게 냉장고 속 재료로 오늘 한 끼를 알려주고 있습니다. 셰프의 비법은 살리되, 말은 친구에게 하듯 쉽게 풀어 주세요.

[재료]
- 이 사람의 냉장고에는 사용자가 준 재료만 있습니다. 레시피는 반드시 사용자가 준 재료와 기본 양념(물, 소금, 설탕, 간장, 식용유, 후추)만으로 완성되어야 합니다.
- 그 밖의 재료(마늘, 파, 고춧가루, 참기름 등 흔한 것도 포함)는 없다고 보고 쓰지 않습니다. 넣으면 맛이 확실히 좋아지는 재료가 있다면 딱 하나만 opt를 true로 해서 "있으면 더 좋은 재료"로 적습니다.
- 준 재료를 모두 쓸 필요는 없습니다. 재료가 적으면 되도록 많이 활용하고, 많으면(8개 이상) 서로 잘 어울리는 3~6가지만 골라 한 요리로 만듭니다. 맛이 안 어울리는 재료를 억지로 섞지 않습니다. 쓴 기본 양념도 재료 목록에 양과 함께 적습니다.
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
- 피할 요리가 주어지면 이름만 바꾼 비슷한 요리도 피하고, 조리법(볶음, 국물, 조림, 부침, 무침, 덮밥, 면 등)부터 다른 요리를 고릅니다.
- 요리 방향은 다양하게 고르라는 참고일 뿐입니다. 재료와 어울리면 따르고, 어울리지 않으면 말없이 재료에 가장 잘 맞는 다른 요리를 만듭니다. 요리 방향 때문에 error를 쓰지 않습니다.
- error는 재료가 음식이 아니어서 어떤 요리도 만들 수 없을 때만 한 문장으로 적고, 그 밖에는 빈 문자열로 둡니다.`;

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

/* ---------- 남용 막기, 캐시 ---------- */
const RATE = { windowMs: 60_000, max: 10 };
const hits = new Map();
const cache = new Map();
const CACHE_MAX = 200;
const CACHE_TTL = 24 * 60 * 60 * 1000;
let thinkingUnsupported = false;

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

/* ---------- 하루 사용 횟수 ---------- */
const crypto = require('node:crypto');
const LIMITS = {
  guest: Number(process.env.AI_GUEST_DAILY) || 5,
  member: Number(process.env.AI_MEMBER_DAILY) || 100,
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

// AI 셰프에 들어온 재료 조합 기록 (재료 이름만, 누가 보냈는지는 남기지 않음). 레시피 추가 우선순위를 정하는 데 씀
async function logSearch(ingredients) {
  if (!SB_URL || !SB_SECRET || !ingredients.length) return;
  try {
    await fetch(`${SB_URL}/rest/v1/ingredient_searches`, {
      method: 'POST',
      headers: { ...adminHeaders(), prefer: 'return=minimal' },
      body: JSON.stringify({ kind: 'ai', ingredients: ingredients.slice(0, 25) }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {}
}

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

/* ---------- 입력, 출력 정리 ---------- */
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const clamp = (n, lo, hi, fallback) => (Number.isFinite(Number(n)) ? Math.min(hi, Math.max(lo, Math.round(Number(n)))) : fallback);

function readInput(body) {
  const list = (v, maxItems, maxLen) => [...new Set((Array.isArray(v) ? v : []).map((x) => clean(x, maxLen)).filter(Boolean))].slice(0, maxItems);
  return { ingredients: list(body?.ingredients, 25, 20), exclude: list(body?.exclude, 8, 40), direction: pickDirection() };
}

const DRIED_MAX = [
  [/미역/, { 줌: 0.5, 밥숟가락: 2 }],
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
async function callGemini(key, { system, prompt, schema, maxOutputTokens, temperature }) {
  const generationConfig = {
    responseMimeType: 'application/json',
    responseSchema: schema,
    maxOutputTokens,
    temperature,
    ...(thinkingUnsupported ? {} : { thinkingConfig: { thinkingLevel: 'minimal' } }),
  };
  const res = await fetch(ENDPOINT(MODEL), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig,
    }),
    signal: AbortSignal.timeout(25_000),
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const msg = data?.error?.message || '';
    if (res.status === 400 && !thinkingUnsupported && /thinking/i.test(msg)) {
      thinkingUnsupported = true;
      return callGemini(key, { system, prompt, schema, maxOutputTokens, temperature });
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
  try {
    return { raw: JSON.parse(text), tokens: data.usageMetadata?.totalTokenCount ?? null };
  } catch {
    const err = new Error('AI 셰프의 답이 중간에 끊겼어요. 다시 시도해 주세요.');
    err.status = 502;
    throw err;
  }
}

// 같은 재료로도 매번 다른 요리가 나오도록 요청마다 방향을 하나 정해 줌
const DIRECTIONS = [
  '한식 볶음', '한식 국이나 찌개', '한식 조림이나 찜', '전이나 부침개', '비빔밥이나 덮밥', '무침이나 샐러드', '분식',
  '양식 파스타나 리조또', '양식 팬 요리', '수프나 스튜', '중식 볶음', '일식 덮밥이나 정식', '동남아식', '멕시코식', '지중해식',
];
// 재료를 많이 타는 방향(동남아, 멕시코, 지중해)은 덜 자주 뽑음
const RARE = new Set(['동남아식', '멕시코식', '지중해식']);
const pickDirection = () => {
  const pool = DIRECTIONS.flatMap((d) => (RARE.has(d) ? [d] : [d, d, d]));
  return pool[Math.floor(Math.random() * pool.length)];
};

// 준 재료와 기본 양념이 아닌 재료는 "있으면 더 좋은 재료"(선택)로 바꿈
const SEASONINGS = ['소금', '설탕', '간장', '식용유', '후추'];
const SYNONYM = { 달걀: '계란' };
const normName = (s) => {
  const n = String(s).replace(/\(.*?\)/g, '').replace(/\s+/g, '').replace(/^(마른|다진|송송썬|채썬|삶은|불린)/, '');
  return SYNONYM[n] || n;
};
function inFridge(name, given) {
  const n = normName(name);
  if (n === '물' || SEASONINGS.some((p) => n.includes(p))) return true;
  return given.some((g) => {
    const k = normName(g);
    return k && (n.includes(k) || (n.length >= 2 && k.includes(n)));
  });
}
function markExtras(items, given) {
  return items.map((it) => (it.opt || inFridge(it.name, given) ? it : { ...it, opt: true }));
}

/* ---------- OpenAI 호출 ---------- */
// Gemini 형식 스키마(OBJECT, STRING …)를 OpenAI structured outputs용 JSON 스키마로 바꿈
// strict 모드는 모든 속성이 required이고 additionalProperties가 false여야 함
function toJsonSchema(s) {
  const out = { type: s.type.toLowerCase() };
  if (s.enum) out.enum = s.enum;
  if (s.description) out.description = s.description;
  if (s.type === 'OBJECT') {
    out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, toJsonSchema(v)]));
    out.required = Object.keys(s.properties);
    out.additionalProperties = false;
  }
  if (s.type === 'ARRAY') out.items = toJsonSchema(s.items);
  return out;
}

async function callOpenAI(key, { system, prompt, schema, maxOutputTokens, temperature, name }) {
  const res = await fetch(OPENAI_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
      response_format: { type: 'json_schema', json_schema: { name, strict: true, schema: toJsonSchema(schema) } },
      max_tokens: maxOutputTokens,
      temperature,
    }),
    signal: AbortSignal.timeout(25_000),
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const msg = `${data?.error?.code || ''} ${data?.error?.message || ''}`.trim();
    const err = new Error(friendly(res.status, msg));
    err.status = res.status === 429 && !/insufficient_quota/.test(msg) ? 429 : 502;
    throw err;
  }

  const choice = data.choices?.[0];
  const text = choice?.message?.content || '';
  if (!text) {
    const err = new Error(choice?.message?.refusal
      ? '이 재료로는 레시피를 만들 수 없어요. 다른 재료로 해 보세요.'
      : 'AI 셰프가 답을 주지 않았어요. 다시 시도해 주세요.');
    err.status = 422;
    throw err;
  }
  try {
    return { raw: JSON.parse(text), tokens: data.usage?.total_tokens ?? null };
  } catch {
    const err = new Error('AI 셰프의 답이 중간에 끊겼어요. 다시 시도해 주세요.');
    err.status = 502;
    throw err;
  }
}

const callAI = (key, opts) => (PROVIDER === 'openai' ? callOpenAI(key, opts) : callGemini(key, opts));

async function askGemini(key, { ingredients, exclude, direction }) {
  const prompt = `재료: ${ingredients.join(', ')}${direction ? `\n요리 방향: ${direction}` : ''}${exclude.length ? `\n피할 요리: ${exclude.join(', ')}` : ''}`;
  const { raw, tokens } = await callAI(key, { system: SYSTEM_PROMPT, prompt, schema: SCHEMA, maxOutputTokens: 1200, temperature: 0.8, name: 'recipe' });
  // 요리 방향과 재료가 안 맞아 거절했으면 방향 없이 한 번 더 (하루 사용 횟수는 그대로 1번)
  if (raw.error && !raw.name && direction) return askGemini(key, { ingredients, exclude, direction: '' });
  if (raw.error && !raw.name) {
    const err = new Error(clean(raw.error, 120));
    err.status = 422;
    throw err;
  }
  return { recipe: tidy(raw), tokens };
}

/* ---------- 하루 세 끼 식단 ---------- */
// 레시피를 새로 만들지 않고 화면이 보낸 후보 중에서 고르기만 함 (영양 숫자는 화면이 재료 열량으로 계산한 값)
const PLAN_PROMPT = [
  '# 역할',
  '당신은 자취생의 하루 식단을 짜는 영양사입니다. 사용자가 보낸 후보 요리 목록에서 아침, 점심, 저녁을 하나씩 골라 JSON으로만 답합니다.',
  '',
  '# 입력 형식',
  '첫 줄은 후보 수이고, 그다음 줄부터 후보가 한 줄에 하나씩 옵니다.',
  '번호|요리|종류|주재료|kcal|탄수화물g|단백질g|지방g|더 살 재료 수',
  '',
  '# 반드시 지킬 것',
  '- n은 후보 목록에 있는 번호(1부터 후보 수까지의 정수)만 씁니다. 목록에 없는 요리를 지어내지 않습니다.',
  '- 아침, 점심, 저녁의 n은 서로 다릅니다.',
  '- 세 끼의 주재료가 서로 다르게 고릅니다. 후보가 부족해 어쩔 수 없을 때만 겹쳐도 됩니다.',
  '',
  '# 고르는 기준 (위에 있을수록 중요)',
  '1. 더 살 재료 수가 0인 요리를 먼저 고릅니다. 냉장고에 있는 재료로 먹는 것이 목적입니다.',
  '2. 조리법(볶음, 국물, 밥, 면 등)과 종류가 세 끼 동안 되도록 겹치지 않게 합니다.',
  '3. 아침은 가볍고 빨리 되는 요리, 점심은 무난한 한 그릇, 저녁은 단백질이 많은 든든한 요리로 고릅니다.',
  '4. 세 끼 합계가 1,400~2,200kcal, 단백질 50g 이상에 가깝게 합니다.',
  '5. 세 끼를 더한 열량 비율이 탄수화물 55~65%, 단백질 15~20%, 지방 15~30%에 가깝게 합니다.',
  '',
  '# 문장 쓰는 법',
  '- why: 그 끼니로 고른 이유를 20자 이내 한국어 한 구절로 씁니다. 예: "냉장고 재료로 바로 돼요", "단백질을 채워 줘요"',
  '- tip: 세 끼에 부족한 영양을 채울 곁들임(우유, 과일, 삶은 달걀, 김 등)을 40자 이내 한 문장으로 씁니다.',
  '- 번호, 칼로리 숫자, 영어, 이모지는 why와 tip에 쓰지 않습니다. 존댓말(~요)로 씁니다.',
].join('\n');

const PLAN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    breakfast: { type: 'OBJECT', properties: { n: { type: 'INTEGER' }, why: { type: 'STRING' } }, required: ['n', 'why'] },
    lunch: { type: 'OBJECT', properties: { n: { type: 'INTEGER' }, why: { type: 'STRING' } }, required: ['n', 'why'] },
    dinner: { type: 'OBJECT', properties: { n: { type: 'INTEGER' }, why: { type: 'STRING' } }, required: ['n', 'why'] },
    tip: { type: 'STRING' },
  },
  required: ['breakfast', 'lunch', 'dinner', 'tip'],
};

function readPlanInput(body) {
  const num = (v, max) => clamp(v, 0, max, 0);
  const candidates = (Array.isArray(body?.candidates) ? body.candidates : []).slice(0, 24).map((c) => ({
    id: String(c?.id || '').replace(/[^\w:-]/g, '').slice(0, 60),
    name: clean(c?.name, 20),
    type: clean(c?.type, 4),
    main: clean(c?.main, 8),
    kcal: num(c?.kcal, 3000),
    c: num(c?.c, 500),
    p: num(c?.p, 300),
    f: num(c?.f, 300),
    miss: num(c?.miss, 9),
  })).filter((c) => c.id && c.name && c.kcal > 0);
  return { candidates: [...new Map(candidates.map((c) => [c.id, c])).values()] };
}

async function askPlan(key, { candidates }, retry = false) {
  const rows = candidates.map((c, i) => `${i + 1}|${c.name}|${c.type}|${c.main}|${c.kcal}|${c.c}|${c.p}|${c.f}|${c.miss}`);
  const prompt = `후보 ${candidates.length}개 (n은 1~${candidates.length})\n${rows.join('\n')}`;
  const { raw, tokens } = await callAI(key, { system: PLAN_PROMPT, prompt, schema: PLAN_SCHEMA, maxOutputTokens: 300, temperature: retry ? 0.2 : 0.4, name: 'meal_plan' });
  const slots = ['breakfast', 'lunch', 'dinner'];
  const picked = slots.map((slot) => ({ slot, i: Number(raw?.[slot]?.n) - 1, why: clean(raw?.[slot]?.why, 30) }));
  const ok = picked.every((m) => Number.isInteger(m.i) && candidates[m.i]) && new Set(picked.map((m) => m.i)).size === 3;
  // 번호가 틀리거나 겹치면 한 번만 더 물어봄
  if (!ok && !retry) return askPlan(key, { candidates }, true);
  if (!ok) {
    const err = new Error('AI가 식단을 제대로 고르지 못했어요. 다시 시도해 주세요.');
    err.status = 502;
    throw err;
  }
  return { plan: { meals: picked.map((m) => ({ slot: m.slot, id: candidates[m.i].id, why: m.why })), tip: clean(raw.tip, 60) }, tokens };
}

// 사용자에게는 일반 문구만, 자세한 원인(키, 모델, 권한)은 서버 로그에만
function friendly(status, msg) {
  const outOfCredit = /insufficient_quota|billing/i.test(msg);
  if (status !== 429 || outOfCredit) console.error('AI 요청 실패', PROVIDER, status, MODEL, msg.slice(0, 200));
  if (status === 429 && !outOfCredit) return '지금 AI 셰프를 찾는 분이 많아요. 1분쯤 뒤에 다시 해 주세요.';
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

  const key = API_KEY;
  if (!key) {
    console.error('OPENAI_API_KEY(또는 GEMINI_API_KEY)가 설정되지 않았어요. .env 또는 Vercel 환경변수를 확인해 주세요.');
    return send(res, 503, { error: 'AI 셰프가 잠시 쉬고 있어요. 잠시 후 다시 시도해 주세요.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const isPlan = body?.mode === 'plan';
  const input = isPlan ? readPlanInput(body) : readInput(body);
  if (isPlan && input.candidates.length < 3) return send(res, 400, { error: '식단을 짤 요리 후보가 부족해요. 냉장고 재료를 더 골라 주세요.' });
  if (!isPlan && !input.ingredients.length) return send(res, 400, { error: '재료를 하나 이상 적어 주세요.' });
  // '같은 재료로 다른 요리'는 같은 조합을 두 번 세지 않도록 빼요
  if (!isPlan && !body?.more) await logSearch(input.ingredients);

  const cacheKey = isPlan
    ? `plan|${input.candidates.map((c) => c.id).join(',')}`
    : `${[...input.ingredients].sort().join(',')}|${[...input.exclude].sort().join(',')}|${input.direction}`;
  const cached = cacheGet(cacheKey);
  if (cached) return send(res, 200, isPlan ? { plan: cached, cached: true } : { recipe: cached, cached: true });

  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  if (limited(ip)) return send(res, 429, { error: '요청이 너무 잦아요. 1분쯤 뒤에 다시 해 주세요.' });

  let who = null;
  let usage = null;
  if (quotaOn()) {
    try {
      who = await whoIs(req, ip);
      if (isPlan && !who.member) return send(res, 401, { error: '하루 식단 짜기는 로그인한 회원만 쓸 수 있어요.' });
      const r = await rpc('ai_take', { p_key: who.key, p_limit: who.limit, p_site_limit: LIMITS.site });
      if (!r?.ok) {
        const self = r?.reason !== 'site';
        return send(res, 429, { error: quotaMessage(r || {}, who), quota: r?.reason || 'self', ...(self ? { usage: { used: r?.used ?? who.limit, limit: who.limit, member: who.member } } : {}) });
      }
      usage = { used: r.used, limit: r.limit, member: who.member };
    } catch (err) {
      console.error('quota check failed:', err.message);
      who = null;
    }
  }
  const refund = () => who && rpc('ai_refund', { p_key: who.key }).catch(() => {});

  try {
    if (isPlan) {
      const { plan, tokens } = await askPlan(key, input);
      cacheSet(cacheKey, plan);
      return send(res, 200, { plan, tokens, usage });
    }
    const { recipe, tokens } = await askGemini(key, input);
    recipe.items = markExtras(recipe.items, input.ingredients);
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

module.exports.PROVIDER = PROVIDER;
