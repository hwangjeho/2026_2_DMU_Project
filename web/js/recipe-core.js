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
    `<span class="label">${CUISINE[recipe.cuisine].name}</span>`,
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
    return `<b class="${l.opt && isMissing(key) ? 'amt-opt' : 'amt'}" data-line="${i}">${amount(l, servings)}</b>`;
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

// 재료 이름 → 재료 id ("김 (김밥김, 구운김)"은 "김"으로도 찾음). 냉장고에 있는지 표시하는 데 씀
const ING_BY_NAME = Object.fromEntries(
  [...INGREDIENTS, ...Object.values(ALWAYS)].flatMap((i) => [[i.name, i.id], [i.name.replace(/\s*\(.*\)$/, ''), i.id]]),
);

// 재료 줄 이름 (사용자 레시피는 직접 쓴 이름)
function lineName(l) {
  return l.name ?? info(l.id).name;
}

// DB 행 → 기본 레시피와 같은 모양. id는 기본 레시피와 겹치지 않게 'u:' 접두사
// 이름 · 재료 이름은 그대로 두고(화면에 넣을 때 esc), steps · tip은 HTML로 바로 쓰이므로 여기서 이스케이프
function userRecipeFromRow(row) {
  const base = Math.min(10, Math.max(1, Number(row.base_servings) || 1));
  const tools = (row.tools || []).filter((t) => TOOLS[t]);
  return {
    id: `u:${row.id}`,
    uuid: row.id,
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
