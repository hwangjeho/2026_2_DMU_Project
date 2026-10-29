// 재료 시세 새로고침: KAMIS 소매가격 → 100g(100ml)당 가격 → Supabase ingredient_prices
// Vercel Cron이 하루 한 번 부릅니다 (vercel.json의 crons). 손으로 부를 때:
//   curl -H "Authorization: Bearer $CRON_SECRET" https://내도메인/api/prices
//   저장하지 않고 결과만 보기: .../api/prices?dry=1
// 화면은 이 표를 읽기만 하고, 없는 재료는 web/js/prices.js의 BASE_PRICE를 씁니다.
//
// 환경변수
//   KAMIS_CERT_KEY, KAMIS_CERT_ID   kamis.or.kr에서 발급 (Open API 사용신청). ID는 KAMIS 회원 아이디
//   CRON_SECRET                     아무 긴 문자열. Vercel이 Cron 요청에 자동으로 붙여 보냄
//   SUPABASE_URL, SUPABASE_SECRET_KEY  (api/login.js와 같은 값)

const KAMIS_URL = 'https://www.kamis.or.kr/service/price/xml.do';
const CATEGORIES = ['100', '200', '300', '400', '500', '600']; // 식량작물, 채소, 특용작물, 과일, 축산물, 수산물

// [재료 id, KAMIS 품목 이름(여러 이름 가능), 품종 정규식(없으면 상관없음), { g: 단위가 개수일 때 1개 무게, factor: 가격 보정 }]
const MAP = [
  ['rice', ['쌀'], null, { factor: 1 / 2.2 }], // 쌀 → 지은 밥 (밥을 지으면 무게가 약 2.2배)
  ['potato', ['감자']],
  ['sweetpotato', ['고구마']],
  ['cabbage', ['양배추'], null, { g: 2000 }],
  ['spinach', ['시금치']],
  ['lettuce', ['상추'], /청/],
  ['cucumber', ['오이'], null, { g: 200 }],
  ['zucchini', ['호박', '애호박'], /애호박|^$/, { g: 300 }],
  ['tomato', ['토마토'], null, { g: 150 }],
  ['cherrytomato', ['방울토마토']],
  ['strawberry', ['딸기']],
  ['radish', ['무'], null, { g: 1500 }],
  ['carrot', ['당근']],
  ['chili', ['풋고추', '청양고추'], /청양|^$/],
  ['onion', ['양파']],
  ['greenonion', ['파', '대파'], /대파|^$/, { g: 100 }],
  ['scallion', ['파', '쪽파'], /쪽파/],
  ['ginger', ['생강']],
  ['gochugaru', ['고춧가루']],
  ['perilla', ['깻잎']],
  ['bellpepper', ['피망'], null, { g: 120 }],
  ['paprika', ['파프리카'], null, { g: 150 }],
  ['garlic', ['깐마늘', '마늘'], /깐|^$/],
  ['sesame', ['참깨']],
  ['oyster_mushroom', ['느타리버섯']],
  ['enoki', ['팽이버섯']],
  ['mushroom', ['새송이버섯', '새송이']],
  ['walnut', ['호두']],
  ['almond', ['아몬드']],
  ['apple', ['사과'], null, { g: 250 }],
  ['banana', ['바나나'], null, { g: 120 }],
  ['kiwi', ['참다래', '키위'], null, { g: 90 }],
  ['pineapple', ['파인애플'], null, { g: 1500 }],
  ['lemon', ['레몬'], null, { g: 100 }],
  ['raisin', ['건포도']],
  ['avocado', ['아보카도'], null, { g: 200 }],
  ['beef', ['쇠고기', '소고기', '소'], /불고기|^$/],
  ['porkbelly', ['돼지고기', '돼지'], /삼겹/],
  ['pork', ['돼지고기', '돼지'], /앞다리/],
  ['chicken', ['닭고기', '닭'], null, { g: 1000 }],
  ['egg', ['계란', '달걀'], /특란|^$/, { g: 50 }],
  ['milk', ['우유']],
  ['mackerel', ['고등어'], null, { g: 300 }],
  ['squid', ['물오징어', '오징어'], null, { g: 250 }],
  ['anchovy', ['건멸치', '멸치']],
  ['laver', ['마른김', '김'], null, { g: 2.5 }],
  ['seaweed', ['건미역', '미역']],
  ['saeujeot', ['새우젓']],
  ['fishsauce', ['멸치액젓', '액젓']],
  ['shrimp', ['흰다리새우', '새우'], null, { g: 15 }],
  ['salt', ['굵은소금', '소금']],
];

const COUNT_UNITS = /(개|구|마리|장|포기|송이|단|봉|통|손|알)/;

// "1kg" → 1000, "100g" → 100, "1L" → 1000, "30구" → 30 × g, "10장" → 10 × g. 모르면 null
function unitGrams(unit, g) {
  const s = String(unit || '').replace(/\s+/g, '');
  const m = s.match(/([\d.]+)?(kg|g|ml|l|ℓ|리터)/i);
  if (m) {
    const n = Number(m[1] || 1);
    const u = m[2].toLowerCase();
    return n * (u === 'kg' || u === 'l' || u === 'ℓ' || u === '리터' ? 1000 : 1);
  }
  const c = s.match(/([\d.]+)?/);
  if (COUNT_UNITS.test(s) && g) return Number(c?.[1] || 1) * g;
  return null;
}

const toNum = (v) => {
  const n = Number(String(v ?? '').replace(/[,\s원]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const baseName = (s) => String(s || '').replace(/\(.*?\)/g, '').trim();

// KST 기준 오늘 날짜
function todayKST() {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

async function fetchCategory(code, day) {
  const params = new URLSearchParams({
    action: 'dailyPriceByCategoryList',
    p_product_cls_code: '01', // 소매
    p_item_category_code: code,
    p_regday: day,
    p_convert_kg_yn: 'N',
    p_cert_key: process.env.KAMIS_CERT_KEY,
    p_cert_id: process.env.KAMIS_CERT_ID,
    p_returntype: 'json',
  });
  const res = await fetch(`${KAMIS_URL}?${params}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`KAMIS ${code}: HTTP ${res.status}`);
  const json = await res.json();
  const items = json?.data?.item;
  return Array.isArray(items) ? items : []; // 자료가 없는 날은 data가 ["001"] 같은 코드만 옴
}

// KAMIS 행들 → [{ ing_id, won_per_100, item, price_date }]
function toPrices(rows, day) {
  const out = [];
  const missing = [];
  for (const [id, names, kind, opt = {}] of MAP) {
    const cands = rows.filter((r) => names.includes(baseName(r.item_name)) && (!kind || kind.test(baseName(r.kind_name))));
    // 상품(좋은 등급) 우선, 그다음 중품
    cands.sort((a, b) => (a.rank === '상품' ? 0 : 1) - (b.rank === '상품' ? 0 : 1));
    let hit = null;
    for (const r of cands) {
      const price = toNum(r.dpr1) ?? toNum(r.dpr2) ?? toNum(r.dpr3); // 오늘 → 1일 전 → 1주일 전
      const grams = unitGrams(r.unit, opt.g);
      if (!price || !grams) continue;
      const per100 = Math.round((price / grams) * 100 * (opt.factor ?? 1));
      if (per100 < 5 || per100 > 30000) continue; // 단위를 잘못 읽은 값은 버림
      hit = { ing_id: id, won_per_100: per100, source: 'kamis', item: `${r.item_name} ${r.kind_name || ''} ${r.unit || ''}`.replace(/\s+/g, ' ').trim().slice(0, 80), price_date: day };
      break;
    }
    if (hit) out.push(hit);
    else missing.push(id);
  }
  return { prices: out, missing };
}

async function savePrices(prices) {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || '';
  const headers = { apikey: key, 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,return=minimal' };
  if (key.startsWith('eyJ')) headers.authorization = `Bearer ${key}`;
  const res = await fetch(`${url}/rest/v1/ingredient_prices?on_conflict=ing_id`, {
    method: 'POST',
    headers,
    body: JSON.stringify(prices.map((p) => ({ ...p, updated_at: new Date().toISOString() }))),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Supabase 저장 실패: HTTP ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

module.exports = async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return send(res, 503, { error: 'CRON_SECRET이 설정되지 않았어요.' });
  if (req.headers.authorization !== `Bearer ${secret}`) return send(res, 401, { error: '권한이 없어요.' });
  if (!process.env.KAMIS_CERT_KEY || !process.env.KAMIS_CERT_ID) return send(res, 503, { error: 'KAMIS_CERT_KEY, KAMIS_CERT_ID를 설정해 주세요.' });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) return send(res, 503, { error: 'SUPABASE_URL, SUPABASE_SECRET_KEY를 설정해 주세요.' });

  const day = todayKST();
  const rows = [];
  const errors = [];
  for (const code of CATEGORIES) {
    try {
      rows.push(...(await fetchCategory(code, day)));
    } catch (err) {
      errors.push(err.message);
    }
  }
  const { prices, missing } = toPrices(rows, day);
  // ?dry=1: 저장하지 않고 결과만 보기 (품목 연결 확인용)
  if (new URL(req.url || '/', 'http://local').searchParams.get('dry') === '1') {
    return send(res, 200, { dry: true, date: day, kamisRows: rows.length, updated: prices.length, prices, missing, errors });
  }
  try {
    if (prices.length) await savePrices(prices);
  } catch (err) {
    return send(res, 502, { error: err.message, kamisRows: rows.length });
  }
  console.log(`prices: ${prices.length} updated, missing: ${missing.join(',')}`);
  return send(res, 200, { date: day, kamisRows: rows.length, updated: prices.length, missing, errors });
};

module.exports.toPrices = toPrices;
module.exports.unitGrams = unitGrams;
