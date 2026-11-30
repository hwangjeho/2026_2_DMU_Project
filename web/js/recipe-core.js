const TOOLS = {
  pan: { name: '프라이팬', icon: 'flame' },
  pot: { name: '냄비', icon: 'cooking-pot' },
  micro: { name: '전자레인지', icon: 'lightning' },
  none: { name: '불 없이', icon: 'knife' },
};

const icon = (name, extra = '') => `<i class="ph ph-${name}${extra ? ` ${extra}` : ''}" aria-hidden="true"></i>`;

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

RECIPES.forEach((r) => {
  r.lines = r.items.map(([id, qty, unit, kcal, opt = false, note = '']) => ({ id, qty, unit, kcal, opt, note }));
});

function photoUrl(recipe) {
  if (recipe.photoSrc) return recipe.photoSrc;
  return recipe.photo ? `/img/recipes/${recipe.photo}` : null;
}

// 사진 출처 (Wikimedia Commons 등 자유 이용 사진은 라이선스상 저작자, 라이선스 표기가 필요)
// recipe.photoCredit = { by: '저작자', license: 'CC BY-SA 4.0', url: '원본 페이지', licenseUrl: '라이선스 주소' }
function photoCreditHTML(recipe) {
  const c = recipe.photoCredit;
  if (!c) return '';
  const link = (href, text) => (href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text));
  return `<figcaption class="r-photo-credit">사진: ${link(c.url, c.by || '출처')}, ${link(c.licenseUrl, c.license)}, Wikimedia Commons, 참고용 사진이라 실제 레시피 결과와 다를 수 있어요</figcaption>`;
}

function dishTile(recipe, src = null) {
  const ch = Array.from(String(recipe.name || '').trim())[0] || '?';
  return `<span class="tile tile-mono" data-cuisine="${esc(recipe.cuisine || 'other')}" aria-hidden="true"><span class="tile-ch">${esc(ch)}</span>${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()" />` : ''}</span>`;
}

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

function metaHTML(recipe, kcal) {
  const items = [
    `<span class="label">${recipe.cuisineName ? esc(recipe.cuisineName) : CUISINE[recipe.cuisine].name}</span>`,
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

function amount(line, servings) {
  if (!line.qty) return line.unit;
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

/* ---------- g, ml 환산 ---------- */
const UNIT_ML = { 밥숟가락: 15, 티스푼: 5, 종이컵: 180 };
const PINCH_G = 0.5;

const DENSITY = {
  sugar: 0.85, salt: 1.2, gochujang: 1.25, doenjang: 1.2, gochugaru: 0.45, starch: 0.6, flour: 0.55, flourplain: 0.55,
  frymix: 0.55, pancakemix: 0.55, breadcrumb: 0.25, oats: 0.4, curry: 0.6, butter: 0.95, mayo: 0.95, ketchup: 1.15,
  kimchi: 0.65, tteok: 0.75, mozz: 0.4, parmesan: 0.4, mincedgarlic: 1, mincedginger: 1, frozengreenonion: 0.5, mincedchili: 0.6,
  honey: 1.4, oligo: 1.35, mulyeot: 1.4, maesil: 1.25, peanutbutter: 1, ssamjang: 1.2, chogochujang: 1.2, chunjang: 1.2,
  doubanjiang: 1.2, sesame: 0.6, kkaesogeum: 0.5, deulkkae: 0.4, brownsugar: 0.8, msg: 0.8, dashida: 0.6, matsogeum: 1.1,
  herbsalt: 1.1, chickenstock: 0.6, garlicpowder: 0.5, paprikapowder: 0.45, chilipowder: 0.45, cinnamon: 0.5, cumin: 0.45,
  bakingpowder: 0.9, yeongyeoja: 1.1, wasabi: 1.1, tomatopaste: 1.1, jjajang: 0.6, cupsoup: 0.6, anchovy: 0.3, rice: 0.8,
};

const PIECE_G = {
  rice: { 공기: 210 }, cupbap: { 개: 210 },
  kimchi: { 줌: 50, 장: 30, 개: 30 }, kkakdugi: { 줌: 50, 개: 10 },
  egg: { 개: 50 }, quailegg: { 개: 10 }, boiledegg: { 개: 50 },
  onion: { 개: 200 }, chili: { 개: 10 }, zucchini: { 개: 300 }, potato: { 개: 150 }, carrot: { 개: 150 }, paprika: { 개: 150 },
  cucumber: { 개: 200 }, tomato: { 개: 150 }, cherrytomato: { 개: 15 }, bellpepper: { 개: 120 }, eggplant: { 개: 150 },
  sweetpotato: { 개: 200 }, broccoli: { 개: 300, 줌: 70 }, pumpkin: { 개: 800 }, apple: { 개: 250 }, banana: { 개: 120 },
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

function amountText(line, servings) {
  const m = metricAmount(line, servings);
  const easy = amount(line, servings);
  return m ? `${m}, ${easy}` : easy;
}

function ingAmtHTML(line, servings, i = null) {
  const m = metricAmount(line, servings);
  const easy = amount(line, servings);
  const at = (k) => (i == null ? '' : ` data-${k}="${i}"`);
  return `<span class="ing-amt"><b${at('amt-main')}>${m || easy}</b><span class="ing-sub"><span class="ing-measure"${at('amt-sub')}>${m ? easy : ''}</span>${line.kcal ? `<span class="ing-kcal"${at('kcal-line')}>${Math.round(line.kcal * servings)}kcal</span>` : ''}</span></span>`;
}

const MEASURE_HELP = `
  <p class="measure-help">
    <span><b>밥숟가락</b> 약 15ml</span>
    <span><b>티스푼</b> 약 5ml</span>
    <span><b>종이컵</b> 약 180ml</span>
    <span><b>꼬집</b> 약 0.5g</span>
    <span>g, ml은 대략적인 값이에요</span>
  </p>`;

/* ---------- 칼로리 ---------- */
function kcalPerServing(recipe, has = () => false) {
  const sum = recipe.lines.reduce((acc, l) => acc + (!l.opt || has(l.id) ? l.kcal : 0), 0);
  return Math.round(sum / 10) * 10;
}

// 재료 열량 중 탄수화물, 단백질, 지방이 차지하는 비율 (식품성분표 기준 근삿값)
const MACRO_RATIO = {
  rice: [0.89, 0.09, 0.02], egg: [0.02, 0.35, 0.63], oil: [0, 0, 1], sesameoil: [0, 0, 1], butter: [0, 0, 1], mayo: [0.02, 0.01, 0.97],
  pork: [0, 0.36, 0.64], beef: [0, 0.43, 0.57], chicken: [0, 0.64, 0.36], bacon: [0.01, 0.13, 0.86], ham: [0.07, 0.33, 0.6],
  spam: [0.04, 0.17, 0.79], sausage: [0.07, 0.16, 0.77], tuna: [0, 0.45, 0.55], shrimp: [0, 0.9, 0.1], squid: [0.09, 0.84, 0.07],
  oyster: [0.27, 0.49, 0.24], fishcake: [0.4, 0.28, 0.32], crabstick: [0.52, 0.44, 0.04],
  pasta: [0.82, 0.14, 0.04], ramen: [0.57, 0.09, 0.34], somen: [0.88, 0.11, 0.01], udon: [0.85, 0.11, 0.04], dangmyeon: [1, 0, 0],
  bread: [0.74, 0.14, 0.12], tortilla: [0.68, 0.11, 0.21], flour: [0.86, 0.12, 0.02], starch: [1, 0, 0], tteok: [0.92, 0.07, 0.01],
  dumpling: [0.47, 0.15, 0.38], potato: [0.89, 0.1, 0.01], sugar: [1, 0, 0], ketchup: [0.95, 0.05, 0],
  tofu: [0.1, 0.4, 0.5], softtofu: [0.15, 0.4, 0.45], yubu: [0.14, 0.21, 0.65], natto: [0.24, 0.32, 0.44], soymilk: [0.43, 0.25, 0.32],
  milk: [0.31, 0.21, 0.48], cheese: [0.06, 0.23, 0.71], mozz: [0.03, 0.3, 0.67],
  soy: [0.6, 0.4, 0], gochujang: [0.89, 0.08, 0.03], doenjang: [0.36, 0.3, 0.34], gochugaru: [0.59, 0.14, 0.27], curry: [0.35, 0.05, 0.6],
  tomatosauce: [0.61, 0.12, 0.27], kimchi: [0.56, 0.28, 0.16], laver: [0.48, 0.48, 0.04],
  onion: [0.88, 0.11, 0.01], garlic: [0.84, 0.15, 0.01], greenonion: [0.78, 0.18, 0.04], carrot: [0.88, 0.08, 0.04], cabbage: [0.78, 0.18, 0.04],
  paprika: [0.82, 0.12, 0.06], tomato: [0.74, 0.16, 0.1], mushroom: [0.55, 0.35, 0.1], spinach: [0.55, 0.35, 0.1], cucumber: [0.8, 0.15, 0.05],
  chive: [0.6, 0.3, 0.1], radish: [0.86, 0.12, 0.02], chili: [0.75, 0.15, 0.1], beansprout: [0.45, 0.45, 0.1], zucchini: [0.65, 0.25, 0.1],
};
const MACRO_DEFAULT = [0.6, 0.15, 0.25];

// 1인분 탄수화물, 단백질, 지방(g)과 열량. 사용자, AI 레시피는 재료 열량이 없어 계산하지 않음(null)
function recipeMacros(recipe, has = () => false) {
  if (recipe.user) return null;
  let c = 0;
  let p = 0;
  let f = 0;
  recipe.lines.forEach((l) => {
    if (!l.kcal || (l.opt && !has(l.id))) return;
    const [rc, rp, rf] = MACRO_RATIO[l.id] || MACRO_DEFAULT;
    c += (l.kcal * rc) / 4;
    p += (l.kcal * rp) / 4;
    f += (l.kcal * rf) / 9;
  });
  return { kcal: kcalPerServing(recipe, has), c: Math.round(c), p: Math.round(p), f: Math.round(f) };
}

// 탄, 단, 지가 열량에서 차지하는 비율(%) — 권장(한국인 영양섭취기준): 탄 55~65, 단 7~20, 지 15~30
const MACRO_TARGET = { c: [55, 65], p: [15, 20], f: [15, 30] };
function macroShare({ c, p, f }) {
  const total = c * 4 + p * 4 + f * 9 || 1;
  return { c: Math.round((c * 400) / total), p: Math.round((p * 400) / total), f: Math.round((f * 900) / total) };
}

const MEAL_KCAL = 700;

function kcalLevel(kcal) {
  if (kcal <= 450) return { label: '가벼운 한 끼', cls: 'light' };
  if (kcal <= 800) return { label: '적당한 한 끼', cls: 'normal' };
  return { label: '든든한 한 끼, 고칼로리', cls: 'heavy' };
}

/* ---------- 조리 순서 ---------- */
function stepHTML(recipe, step, servings, isMissing = () => false) {
  return step.replace(/\{(\w+)\}/g, (_, key) => {
    const i = recipe.lines.findIndex((l) => l.id === key);
    if (i < 0) return '';
    const l = recipe.lines[i];
    return `<b class="${l.opt && isMissing(key) ? 'amt-opt' : 'amt'}" data-line="${i}">${amountText(l, servings)}</b>`;
  });
}

/* ---------- 가진 재료에 맞춘 레시피 ---------- */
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
  if (token === '으로/로') return final && final !== 8 ? withFinal : withoutFinal;
  return final ? withFinal : withoutFinal;
}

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

/* ---------- 사용자 레시피 ---------- */
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const UNITS = ['밥숟가락', '티스푼', '종이컵', '꼬집', '개', '줌', '장', '쪽', '대', '공기', '캔', '팩', '봉지', '약간'];

const ING_BY_NAME = Object.fromEntries(
  [...INGREDIENTS, ...Object.values(ALWAYS)].flatMap((i) => {
    const short = i.name.replace(/\s*\(.*\)$/, '');
    return [[i.name, i.id], [short, i.id], [`마른 ${short}`, i.id]];
  }),
);

function lineName(l) {
  return l.name ?? info(l.id).name;
}

function safeUrl(u) {
  const s = String(u || '').trim();
  return /^https:\/\//i.test(s) || /^data:image\/(jpeg|png|webp);base64,/i.test(s) ? s : '';
}

function userRecipeFromRow(row) {
  const uid = String(row.id ?? '').replace(/[^\w-]/g, '');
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
    photoSrc: safeUrl(row.photo_url) || null,
    createdAt: row.created_at,
    row,
  };
}

/* ---------- 최근 본 레시피 ----------
 * "오늘 뭐 먹지?"가 취향을 짐작할 때 쓰는 기록. 이 브라우저에만 남고 서버로 보내지 않아요. */
const RECENT_VIEWS_KEY = 'fridge:recent-views';
const RECENT_VIEWS_MAX = 30;
function recentViews() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_VIEWS_KEY) || '[]');
    return Array.isArray(list) ? list.filter((x) => x && typeof x.id === 'string' && Number.isFinite(x.at)) : [];
  } catch {
    return [];
  }
}
function rememberView(id) {
  if (!id) return;
  try {
    const list = [{ id, at: Date.now() }, ...recentViews().filter((x) => x.id !== id)].slice(0, RECENT_VIEWS_MAX);
    localStorage.setItem(RECENT_VIEWS_KEY, JSON.stringify(list));
  } catch {}
}
