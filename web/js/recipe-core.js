// 레시피 계산 공통 도구. 앱 화면(main.js), 레시피 페이지(recipe-page.js),
// 페이지 생성기(scripts/build.mjs)가 함께 씁니다. data.js 다음에 불러와야 합니다.
// 아이콘은 Phosphor Icons (https://phosphoricons.com) 클래스 이름입니다.

const TOOLS = {
  pan: { name: '프라이팬', icon: 'flame' },
  pot: { name: '냄비', icon: 'cooking-pot' },
  micro: { name: '전자레인지', icon: 'lightning' },
  none: { name: '불 없이', icon: 'knife' },
};

const icon = (name, extra = '') => `<i class="ph ph-${name}${extra ? ` ${extra}` : ''}" aria-hidden="true"></i>`;

// 요리 종류에 맞는 대표 아이콘 (카드 · 레시피 머리에 표시)
const DISH_ICONS = [
  [/계란찜|오믈렛|타마고/, 'egg'],
  [/짬뽕|찌개|국$|수프/, 'bowl-steam'],
  [/라면|국수|파스타|올리오|우동|라볶이|잡채/, 'fork-knife'],
  [/밥|동$|라이스/, 'bowl-food'],
  [/토스트/, 'bread'],
  [/피자/, 'pizza'],
  [/달걀|계란/, 'egg'],
  [/무침|나물/, 'leaf'],
  [/볶음|볶이|전$|야키|조림|만두|두부김치/, 'flame'],
];

function dishIcon(recipe) {
  const hit = DISH_ICONS.find(([re]) => re.test(recipe.name));
  return hit ? hit[1] : 'fork-knife';
}

const ING = Object.fromEntries(INGREDIENTS.map((i) => [i.id, i]));
const RECIPE = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
const CUISINE = Object.fromEntries(CUISINES.map((c) => [c.id, c]));

// items 배열을 다루기 쉬운 객체로 변환
RECIPES.forEach((r) => {
  r.lines = r.items.map(([id, qty, unit, kcal, opt = false, note = '']) => ({ id, qty, unit, kcal, opt, note }));
});

// 레시피 사진 (data.js의 photo: 'kimchi-fried-rice.jpg' → web/img/recipes/ 안의 파일). 없으면 null
function photoUrl(recipe) {
  return recipe.photo ? `/img/recipes/${recipe.photo}` : null;
}

// 재료 이름 검색: 띄어쓰기 · 대소문자 무시 ("다진마늘"로 "다진 마늘"을 찾음)
const nameKey = (s) => String(s).replace(/\s+/g, '').toLowerCase();
function nameMatches(name, q) {
  return nameKey(name).includes(nameKey(q));
}

function info(id) {
  return ING[id] || ALWAYS[id];
}

function levelText(level) {
  return ['', '쉬움', '보통', '어려움'][level];
}

function toolsText(recipe) {
  return recipe.tools.map((t) => TOOLS[t].name).join(', ');
}

// 카드 · 레시피 머리의 정보 줄 (구분점 대신 간격으로 나눔)
function metaHTML(recipe, kcal) {
  const items = [
    `<span class="label">${recipe.cuisineName ? esc(recipe.cuisineName) : CUISINE[recipe.cuisine].name}</span>`, // AI 레시피는 태국식 등 자유 표기
    `<span class="meta-item">${icon('clock')}${recipe.time}분</span>`,
    `<span class="meta-item">${levelText(recipe.level)}</span>`,
    kcal == null ? '' : `<span class="meta-item">${kcal}kcal</span>`,
    ...recipe.tools.map((t) => `<span class="meta-item">${icon(TOOLS[t].icon)}${TOOLS[t].name}</span>`),
  ];
  return `<span class="meta">${items.join('')}</span>`;
}

/* ---------- 계량 ---------- */
const FRAC = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
const NATIVE = ['', '한', '두', '세', '네', '다섯'];

function fmtNumber(n) {
  const whole = Math.floor(n);
  const frac = FRAC[+(n - whole).toFixed(2)] || '';
  return (whole ? String(whole) : '') + frac || '0';
}

// 1인분 양 × 인분 → "종이컵 1½컵", "밥숟가락 2", "한 꼬집", "3개" …
function amount(line, servings) {
  if (!line.qty) return line.unit; // 약간, 넉넉히
  let q = line.qty * servings;
  if (line.unit === '꼬집') {
    q = Math.max(1, Math.round(q));
    return q < NATIVE.length ? `${NATIVE[q]} 꼬집` : `${q}꼬집`;
  }
  const n = fmtNumber(Math.max(0.25, Math.round(q * 4) / 4));
  if (line.unit === '종이컵') return `종이컵 ${n}컵`;
  if (line.unit === '밥숟가락' || line.unit === '티스푼') return `${line.unit} ${n}`;
  return `${n}${line.unit}`;
}

/* ---------- g · ml 환산 (대략) ---------- */
// 레시피 데이터는 쉬운 계량(밥숟가락, 개, 줌 …)으로 적고, 화면에는 g · ml을 먼저 보여준 뒤 쉬운 계량을 함께 적습니다.
// 숟가락 · 종이컵은 부피(ml)로 바꾸고, 장 · 가루처럼 액체가 아닌 재료는 밀도를 곱해 g으로 바꿉니다.
// 개 · 줌 · 장처럼 셀 수 있는 단위는 재료마다 대략적인 무게를 씁니다. 표에 없으면 g · ml 없이 쉬운 계량만 보여줍니다.
const UNIT_ML = { 밥숟가락: 15, 티스푼: 5, 종이컵: 180 };
const PINCH_G = 0.5; // 한 꼬집

// 1ml당 g (숟가락 · 종이컵으로 재는 비액체 재료)
const DENSITY = {
  sugar: 0.85, salt: 1.2, gochujang: 1.25, doenjang: 1.2, gochugaru: 0.45, starch: 0.6, flour: 0.55, flourplain: 0.55,
  frymix: 0.55, pancakemix: 0.55, breadcrumb: 0.25, oats: 0.4, curry: 0.6, butter: 0.95, mayo: 0.95, ketchup: 1.15,
  kimchi: 0.65, tteok: 0.75, mozz: 0.4, parmesan: 0.4, mincedgarlic: 1, mincedginger: 1, frozengreenonion: 0.5, mincedchili: 0.6,
  honey: 1.4, oligo: 1.35, mulyeot: 1.4, maesil: 1.25, peanutbutter: 1, ssamjang: 1.2, chogochujang: 1.2, chunjang: 1.2,
  doubanjiang: 1.2, sesame: 0.6, kkaesogeum: 0.5, deulkkae: 0.4, brownsugar: 0.8, msg: 0.8, dashida: 0.6, matsogeum: 1.1,
  herbsalt: 1.1, chickenstock: 0.6, garlicpowder: 0.5, paprikapowder: 0.45, chilipowder: 0.45, cinnamon: 0.5, cumin: 0.45,
  bakingpowder: 0.9, yeongyeoja: 1.1, wasabi: 1.1, tomatopaste: 1.1, jjajang: 0.6, cupsoup: 0.6, anchovy: 0.3, rice: 0.8,
};

// 셀 수 있는 단위 한 개의 무게(g)
const PIECE_G = {
  rice: { 공기: 210 }, cupbap: { 개: 210 },
  kimchi: { 줌: 50, 장: 30, 개: 30 }, kkakdugi: { 줌: 50, 개: 10 }, // 김치 한 줌 · 한 잎, 깍두기 한 조각
  egg: { 개: 50 }, quailegg: { 개: 10 }, boiledegg: { 개: 50 },
  onion: { 개: 200 }, chili: { 개: 10 }, zucchini: { 개: 300 }, potato: { 개: 150 }, carrot: { 개: 150 }, paprika: { 개: 150 },
  cucumber: { 개: 200 }, tomato: { 개: 150 }, cherrytomato: { 개: 15 }, bellpepper: { 개: 120 }, eggplant: { 개: 150 },
  sweetpotato: { 개: 200 }, broccoli: { 개: 300 }, pumpkin: { 개: 800 }, apple: { 개: 250 }, banana: { 개: 120 },
  lemon: { 개: 100 }, avocado: { 개: 200 }, kiwi: { 개: 90 }, dumpling: { 개: 30 }, nugget: { 개: 20 }, tteokgalbi: { 개: 70 },
  greenonion: { 대: 100 }, scallion: { 대: 10 }, garlic: { 쪽: 5 }, ginger: { 쪽: 10 }, tofu: { 모: 300 }, radish: { 토막: 150 },
  spam: { 캔: 200 }, tuna: { 캔: 150 }, corn: { 캔: 200 }, wholetomato: { 캔: 400 }, pineapple: { 캔: 230 }, chickpea: { 캔: 240 },
  pork: { 줌: 100 }, beef: { 줌: 100 }, chicken: { 줌: 100 }, porkbelly: { 줌: 100, 줄: 50 }, groundmeat: { 줌: 100 }, daepae: { 줌: 80 },
  bulgogi: { 줌: 100 }, duck: { 줌: 80 }, chickenbreast: { 개: 120, 줌: 100 }, smokedchicken: { 개: 100, 팩: 100 },
  mushroom: { 줌: 50 }, oyster_mushroom: { 줌: 50 }, enoki: { 줌: 50, 봉지: 150 }, cabbage: { 줌: 50 }, shreddedcabbage: { 줌: 50 },
  saladmix: { 줌: 30 }, lettuce: { 장: 10, 줌: 30 }, perilla: { 장: 2, 줌: 20 }, sausage: { 줌: 80, 개: 10 }, beansprout: { 줌: 50 },
  sukju: { 줌: 50 }, spinach: { 줌: 50 }, chive: { 줌: 40 }, bokchoy: { 개: 40, 줌: 50 }, cilantro: { 줌: 10 }, namul: { 줌: 50 },
  gosari: { 줌: 50 }, frozenveg: { 줌: 50 }, frozenseafood: { 줌: 80 }, frozenbroccoli: { 줌: 60 }, frozenpotato: { 줌: 80 },
  shrimp: { 마리: 15, 줌: 80 }, squid: { 마리: 250 }, jjukkumi: { 마리: 40 }, mackerel: { 마리: 300, 토막: 100 }, salmon: { 토막: 150 },
  clam: { 줌: 100 }, mussel: { 줌: 100 }, seaweed: { 줌: 5 }, kelp: { 장: 5 },
  somen: { 줌: 90 }, pasta: { 줌: 90 }, dangmyeon: { 줌: 30 }, naengmyeon: { 개: 160 }, ricenoodle: { 줌: 80 }, mozz: { 줌: 40 },
  ramen: { 봉: 120, 봉지: 120 }, softtofu: { 봉: 350, 봉지: 350 }, udon: { 봉: 200, 봉지: 200 }, natto: { 팩: 45 },
  fishcake: { 장: 30 }, cheese: { 장: 20 }, laver: { 장: 2.5 }, bread: { 장: 35 }, ham: { 장: 15, 줄: 20 }, tortilla: { 장: 40 },
  yubu: { 장: 10 }, crabstick: { 줄: 20, 개: 20 }, bacon: { 줄: 15, 장: 15 }, danmuji: { 줄: 15, 장: 10 }, myeongran: { 개: 40 },
  baguette: { 개: 250, 장: 20 }, walnut: { 줌: 30 }, almond: { 줌: 30 }, raisin: { 줌: 30 }, peeledchestnut: { 개: 10, 줌: 50 },
  kkakdugi: { 줌: 60 }, strawberry: { 개: 20 },
};

function fmtMetric(n, unit) {
  if (n >= 1000) return `${+(n / 1000).toFixed(1)}${unit === 'g' ? 'kg' : 'L'}`;
  const r = n < 2 ? Math.round(n * 2) / 2 : n < 20 ? Math.round(n) : n < 100 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10;
  return `${r || 0.5}${unit}`;
}

// 1인분 양 × 인분 → "15ml", "200g" (모르면 null). 쉬운 계량과 같은 반올림을 거친 양으로 계산
// 숫자로: { n: 15, unit: 'ml' } (재료비 계산에도 씀). 모르면 null
function metricValue(line, servings) {
  if (!line.qty) return null;
  const id = line.id ?? ING_BY_NAME[line.name];
  if (line.unit === '꼬집') return { n: Math.max(1, Math.round(line.qty * servings)) * PINCH_G, unit: 'g' };
  const q = Math.max(0.25, Math.round(line.qty * servings * 4) / 4);
  if (UNIT_ML[line.unit]) {
    const ml = q * UNIT_ML[line.unit];
    return DENSITY[id] ? { n: ml * DENSITY[id], unit: 'g' } : { n: ml, unit: 'ml' };
  }
  const g = PIECE_G[id]?.[line.unit];
  return g ? { n: q * g, unit: 'g' } : null;
}

function metricAmount(line, servings) {
  const v = metricValue(line, servings);
  return v ? fmtMetric(v.n, v.unit) : null;
}

// 조리 순서 · 요리 모드 · 검색엔진용 글: "15ml, 밥숟가락 1" (g · ml을 모르면 쉬운 계량만)
function amountText(line, servings) {
  const m = metricAmount(line, servings);
  const easy = amount(line, servings);
  return m ? `${m}, ${easy}` : easy;
}

// 재료 목록의 양 칸: 위에 g · ml, 아래에 쉬운 계량 · 칼로리
// i를 주면 레시피 페이지에서 인분을 바꿀 때 다시 계산할 수 있게 data- 속성을 붙임
function ingAmtHTML(line, servings, i = null) {
  const m = metricAmount(line, servings);
  const easy = amount(line, servings);
  const at = (k) => (i == null ? '' : ` data-${k}="${i}"`);
  return `<span class="ing-amt"><b${at('amt-main')}>${m || easy}</b><span class="ing-sub"><span class="ing-measure"${at('amt-sub')}>${m ? easy : ''}</span>${line.kcal ? `<span class="ing-kcal"${at('kcal-line')}>${Math.round(line.kcal * servings)}kcal</span>` : ''}</span></span>`;
}

// 계량 도움말 (레시피 팝업 · 레시피 페이지)
const MEASURE_HELP = `
  <p class="measure-help">
    <span><b>밥숟가락</b> 약 15ml</span>
    <span><b>티스푼</b> 약 5ml</span>
    <span><b>종이컵</b> 약 180ml</span>
    <span><b>꼬집</b> 약 0.5g</span>
    <span>g · ml은 대략적인 값이에요</span>
  </p>`;

/* ---------- 칼로리 ---------- */
// 1인분 칼로리: 필수 재료 + (has로 확인되는) 가진 선택 재료
function kcalPerServing(recipe, has = () => false) {
  const sum = recipe.lines.reduce((acc, l) => acc + (!l.opt || has(l.id) ? l.kcal : 0), 0);
  return Math.round(sum / 10) * 10;
}

const MEAL_KCAL = 700; // 성인 한 끼 기준 (하루 약 2,000~2,500kcal ÷ 3)

function kcalLevel(kcal) {
  if (kcal <= 450) return { label: '가벼운 한 끼', cls: 'light' };
  if (kcal <= 800) return { label: '적당한 한 끼', cls: 'normal' };
  return { label: '든든한 한 끼 · 고칼로리', cls: 'heavy' };
}

/* ---------- 조리 순서 ---------- */
// {재료id} → 인분에 맞춘 양. data-line은 인분을 바꿀 때 다시 계산하는 데 쓰임
function stepHTML(recipe, step, servings, isMissing = () => false) {
  return step.replace(/\{(\w+)\}/g, (_, key) => {
    const i = recipe.lines.findIndex((l) => l.id === key);
    if (i < 0) return '';
    const l = recipe.lines[i];
    return `<b class="${l.opt && isMissing(key) ? 'amt-opt' : 'amt'}" data-line="${i}">${amountText(l, servings)}</b>`;
  });
}

/* ---------- 가진 재료에 맞춘 레시피 ---------- */
// 같은 요리라도 가진 선택 재료에 따라 이름 · 조리 순서 · 팁이 달라짐
// - steps 한 줄이 문자열이면: 그 안의 재료가 모두 "없는 선택 재료"일 때 저절로 빠짐 ([덩어리]가 있으면 덩어리만 빠짐)
// - { if: 'egg', then: '…', else: '…' }: egg가 있으면 then, 없으면 else (else가 없으면 단계가 빠짐)
//   if에 배열을 주면 모두 있어야 함, 'a|b'처럼 쓰면 하나만 있어도 됨
// - variants: [{ if: 'spam', name: '스팸 김치볶음밥', tip: '…' }]
//   이름은 조건이 맞는 첫 번째 것, 팁은 조건이 맞는 것 모두 기본 팁 뒤에 붙음
// - 문장 안에서도 없는 재료 부분만 뺄 수 있음
//   [[양파({onion}) | 당근({carrot})]] 목록: 없는 선택 재료 항목은 빠지고 나머지는 ", "로 이어짐
//   [참치({tuna})를 쓴다면 이때 넣는다.] 덩어리: 안의 선택 재료가 모두 없으면 통째로 빠짐 (안에 목록을 넣어도 됨)
//   양파{-onion}: 양은 표시하지 않고 "어떤 재료 이야기인지"만 알려줌 (없으면 빠지는 판단에만 쓰임)
//   {을/를} {이/가} {은/는} {과/와} {으로/로}: 바로 앞 글자의 받침에 맞춰 골라짐 ("양파({onion}){을/를}" → 양파를)
// has를 주지 않으면 선택 재료를 모두 가진 "전체 버전"이 됨 (레시피 페이지 · 검색엔진용)
function meets(cond, has) {
  if (Array.isArray(cond)) return cond.every((c) => meets(c, has));
  return cond.split('|').some((id) => has(id));
}

const JOSA = { '을/를': ['을', '를'], '이/가': ['이', '가'], '은/는': ['은', '는'], '과/와': ['과', '와'], '으로/로': ['으로', '로'] };

function josa(before, token) {
  const plain = before.replace(/(?:\(\{\w+\}\)|\{-?\w+\}|[\s\])])+$/, '');
  const code = plain.charCodeAt(plain.length - 1) - 0xac00;
  const [withFinal, withoutFinal] = JOSA[token];
  if (code < 0 || code > 11171) return withoutFinal;
  const final = code % 28;
  if (token === '으로/로') return final && final !== 8 ? withFinal : withoutFinal; // ㄹ받침은 "로"
  return final ? withFinal : withoutFinal;
}

// optional: 이 레시피의 선택 재료인지, skip: 빼야 하는(= 없는 선택 재료)인지
// 물 · 소금처럼 항상 있는 재료는 덩어리를 남길지 판단할 때 보지 않음
// "두부" + 을/를 → "두부를" (화면 문구용)
function withJosa(word, token) {
  return word + josa(word, token);
}

function fitText(text, optional, skip) {
  const gone = (part) => {
    const ids = [...part.matchAll(/\{-?(\w+)\}/g)].map((m) => m[1]).filter((id) => optional(id) && !ALWAYS[id]);
    return ids.length > 0 && ids.every(skip);
  };
  return text
    .replace(/(?<!\[)\[(?!\[[^[])((?:\[\[[^\]]*\]\]|[^[\]])*)\]/g, (_, part) => (gone(part) ? '' : part))
    .replace(/\[\[(.+?)\]\]/g, (_, list) => list.split('|').map((s) => s.trim()).filter((s) => !gone(s)).join(', '))
    .replace(/\{(을\/를|이\/가|은\/는|과\/와|으로\/로)\}/g, (_, token, at, whole) => josa(whole.slice(0, at), token))
    .replace(/\{-\w+\}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function adaptRecipe(recipe, has = () => true) {
  // 사용자 레시피는 직접 쓴 글 그대로 (대괄호 등을 문법으로 해석하지 않음)
  if (recipe.user) return { name: recipe.name, steps: recipe.steps, tips: [recipe.tip].filter(Boolean), changed: false };
  const optional = new Set(recipe.lines.filter((l) => l.opt).map((l) => l.id));
  const isOpt = (id) => optional.has(id);
  const skip = (id) => isOpt(id) && !has(id);
  const steps = [];
  let changed = false;

  for (const s of recipe.steps) {
    let text;
    if (typeof s === 'string') {
      const ids = [...s.matchAll(/\{-?(\w+)\}/g)].map((m) => m[1]);
      // [덩어리]가 있는 문장은 남는 부분이 있으므로 통째로 빼지 않음 (목록만 있으면 뺌)
      const hasPart = /(?<!\[)\[(?!\[[^[])/.test(s);
      text = !hasPart && ids.length > 0 && ids.every(skip) ? '' : s;
    } else {
      text = meets(s.if, has) ? s.then : s.else;
    }
    const fitted = text ? fitText(text, isOpt, skip) : '';
    if (fitted !== fitText(typeof s === 'string' ? s : s.then, isOpt, () => false)) changed = true;
    if (fitted) steps.push(fitted);
  }

  const matched = (recipe.variants || []).filter((v) => meets(v.if, has));
  const named = matched.find((v) => v.name);
  return {
    name: named ? named.name : recipe.name,
    steps,
    tips: [recipe.tip, ...matched.map((v) => v.tip)].filter(Boolean),
    changed: changed || matched.length > 0,
  };
}

// 문장 속 시간 → 타이머 후보(초). "1~2분"은 긴 쪽, "1분 30초"는 90초
function stepTimers(step) {
  const found = [];
  const re = /(\d+)(?:\s*~\s*(\d+))?\s*분(?:\s*(\d+)\s*초)?|(\d+)\s*초/g;
  for (const m of step.replace(/\{\w+\}/g, '').matchAll(re)) {
    const sec = m[4] ? Number(m[4]) : Number(m[2] || m[1]) * 60 + Number(m[3] || 0);
    if (sec > 0 && !found.includes(sec)) found.push(sec);
  }
  return found;
}

function fmtDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (!m) return `${s}초`;
  return s ? `${m}분 ${s}초` : `${m}분`;
}

function fmtClock(sec) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/* ---------- 사용자 레시피 (모두의 레시피) ---------- */
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// 작성 폼에서 고를 수 있는 쉬운 계량 단위 (ml, g 없음). '약간'은 양 없이 표시
const UNITS = ['밥숟가락', '티스푼', '종이컵', '꼬집', '개', '줌', '장', '쪽', '대', '공기', '캔', '팩', '봉지', '약간'];

// 재료 이름 → 재료 id ("김 (김밥김, 구운김)"은 "김"으로도, "미역"은 AI가 쓰는 "마른 미역"으로도 찾음). 냉장고에 있는지 표시하는 데 씀
const ING_BY_NAME = Object.fromEntries(
  [...INGREDIENTS, ...Object.values(ALWAYS)].flatMap((i) => {
    const short = i.name.replace(/\s*\(.*\)$/, '');
    return [[i.name, i.id], [short, i.id], [`마른 ${short}`, i.id]];
  }),
);

// 재료 줄 이름 (사용자 레시피는 직접 쓴 이름)
function lineName(l) {
  return l.name ?? info(l.id).name;
}

// DB 행 → 기본 레시피와 같은 모양. id는 기본 레시피와 겹치지 않게 'u:' 접두사
// 이름 · 재료 이름은 그대로 두고(화면에 넣을 때 esc), steps · tip은 HTML로 바로 쓰이므로 여기서 이스케이프
// 링크 · 이미지 주소로 써도 되는 것만 (javascript: 같은 주소 막기)
function safeUrl(u) {
  const s = String(u || '').trim();
  return /^https:\/\//i.test(s) || /^data:image\/(jpeg|png|webp);base64,/i.test(s) ? s : '';
}

function userRecipeFromRow(row) {
  const uid = String(row.id ?? '').replace(/[^\w-]/g, ''); // uuid만 남김 (data-id 등 속성에 그대로 들어가도 안전하게)
  const base = Math.min(10, Math.max(1, Number(row.base_servings) || 1));
  const tools = (row.tools || []).filter((t) => TOOLS[t]);
  return {
    id: `u:${uid}`,
    uuid: uid,
    user: true,
    ownerId: row.user_id,
    author: row.author_name || '익명',
    name: String(row.name || '이름 없는 요리'),
    cuisine: CUISINE[row.cuisine] ? row.cuisine : 'korean',
    time: Number(row.minutes) || 10,
    level: [1, 2, 3].includes(row.level) ? row.level : 1,
    tools: tools.length ? tools : ['none'],
    kcal: Number.isFinite(row.kcal) ? row.kcal : null,
    baseServings: base,
    lines: (Array.isArray(row.items) ? row.items : []).map((it) => {
      const unit = UNITS.includes(it.unit) ? it.unit : '개';
      return {
        id: ING[it.ing] || ALWAYS[it.ing] ? it.ing : null,
        name: String(it.name || '').slice(0, 30),
        qty: unit === '약간' ? 0 : Math.max(0, Number(it.qty) || 0) / base,
        unit,
        kcal: 0,
        opt: Boolean(it.opt),
        note: '',
      };
    }),
    steps: (row.steps || []).map((s) => esc(s).replace(/[{}]/g, (c) => (c === '{' ? '&#123;' : '&#125;'))),
    tip: row.tip ? esc(row.tip) : '',
    createdAt: row.created_at,
    row,
  };
}
