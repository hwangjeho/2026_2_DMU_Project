// 재료비: 1인분에 쓰는 양(g · ml) × 재료 가격
// - BASE_PRICE: 재료 100g(액체는 100ml)당 대략적인 소매가(원). 모든 재료의 기본값
// - 채소 · 과일 · 고기 · 수산물 등은 매일 KAMIS(aT 농산물유통정보) 소매 시세로 바뀜 (api/prices.js → Supabase ingredient_prices)
// - "쓰는 만큼" 기준입니다. 한 봉지를 통째로 사야 하는 실제 장보기 비용과는 다를 수 있어요.
// recipe-core.js 다음에 불러와야 합니다. (metricValue를 씀)

const BASE_PRICE = {
  // 기본 양념 (항상 있다고 보는 재료)
  water: 0, salt: 200, sugar: 250, soy: 500, oil: 400, pepper: 5000,

  // 육류
  pork: 1600, beef: 3500, chicken: 1000, porkbelly: 2800, groundmeat: 1800, chickenbreast: 1300, duck: 2500, lamb: 3500,
  // 해산물
  shrimp: 2000, squid: 1500, laver: 5000, salmon: 4500, mackerel: 1500, clam: 1200, mussel: 600, jjukkumi: 2500,
  anchovy: 4000, seaweed: 5000, kelp: 3000,
  // 계란 · 유제품
  egg: 500, milk: 280, cheese: 1900, mozz: 1800, butter: 3000, yogurt: 500, cream: 1000, parmesan: 6000, creamcheese: 2500,
  // 콩 · 두부류
  tofu: 600, softtofu: 430, yubu: 1500, natto: 2200, soymilk: 250, beansprout: 440, sukju: 500, chickpea: 1000,
  blackbean: 1500, peanutbutter: 2000,
  // 채소
  onion: 250, greenonion: 300, garlic: 1200, potato: 400, carrot: 450, zucchini: 500, cabbage: 200, paprika: 1000,
  mushroom: 1200, tomato: 700, chili: 1500, cucumber: 500, spinach: 900, chive: 800, radish: 200, scallion: 1200,
  broccoli: 1000, eggplant: 700, lettuce: 1500, perilla: 2000, sweetpotato: 600, pumpkin: 400, corn: 750, bokchoy: 800,
  ginger: 1500, cilantro: 3000, celery: 800, bellpepper: 900, cherrytomato: 1000, oyster_mushroom: 800, enoki: 600,
  // 과일 · 견과
  apple: 700, banana: 300, lemon: 1000, avocado: 1000, pineapple: 800, strawberry: 1500, kiwi: 1000, walnut: 3500,
  almond: 2500, raisin: 1500,
  // 손질 · 냉동 재료
  mincedgarlic: 1300, slicedgarlic: 1500, mincedginger: 2000, frozengreenonion: 1000, mincedchili: 1500, frozenveg: 600,
  frozenseafood: 1200, frozenbroccoli: 800, frozenpotato: 700, shreddedcabbage: 800, saladmix: 1500, quailegg: 1200,
  boiledegg: 700, smokedchicken: 1800, daepae: 1500, bulgogi: 2000, namul: 1500, gosari: 1200, wholetomato: 500,
  peeledchestnut: 2000,
  // 밥, 면, 빵 (밥은 지은 밥 기준)
  rice: 200, ramen: 750, somen: 400, pasta: 500, udon: 500, bread: 750, tteok: 500, flour: 500, dangmyeon: 1000,
  tortilla: 1000, flourplain: 250, breadcrumb: 1000, pancakemix: 600, oats: 800, naengmyeon: 600, ricenoodle: 1000,
  baguette: 1200, cupbap: 620,
  // 가공식품 · 반찬
  kimchi: 700, spam: 2250, tuna: 1700, sausage: 1500, bacon: 3000, fishcake: 800, ham: 1800, crabstick: 1200,
  dumpling: 1000, danmuji: 600, myeongran: 6000, kkakdugi: 700, nugget: 1200, tteokgalbi: 1500, cupsoup: 3000,
  jjajang: 2500, saeujeot: 2000,
  // 조미료 · 향신료
  gochugaru: 3500, starch: 400, curry: 2500, msg: 1500, dashida: 2500, chickenstock: 4000, matsogeum: 500, herbsalt: 2000,
  kkaesogeum: 2500, deulkkae: 3000, brownsugar: 400, garlicpowder: 4000, parsley: 10000, basil: 12000, oregano: 12000,
  paprikapowder: 6000, cinnamon: 8000, cumin: 8000, chilipowder: 6000, peperoncino: 8000, bayleaf: 15000, huajiao: 10000,
  fivespice: 8000, yeongyeoja: 4000, frymix: 500, bakingpowder: 2000,
  // 양념 · 소스 (액체는 100ml당)
  gochujang: 1000, doenjang: 800, sesameoil: 3000, vinegar: 300, oyster: 1200, ketchup: 600, mayo: 700, tomatosauce: 800,
  oliveoil: 2000, perillaoil: 3500, sesame: 2000, honey: 2500, oligo: 500, mirin: 600, fishsauce: 800, sriracha: 2000,
  mustard: 1500, wasabi: 4000, balsamic: 1500, chunjang: 800, tonkatsu: 700, chilioil: 2000, creamsauce: 900, stock: 7500,
  gukganjang: 500, tsuyu: 1000, teriyaki: 1200, steaksauce: 1200, sweetchili: 1000, hotsauce: 3000, mala: 2000,
  doubanjiang: 1500, hoisin: 1500, bulgogisauce: 700, galbisauce: 700, ssamjang: 900, chogochujang: 900, honeymustard: 1200,
  caesar: 1500, sesamedressing: 1200, oriental: 1000, lemonjuice: 800, maesil: 800, mulyeot: 500, yondu: 1500,
  cookingwine: 800, tomatopaste: 1500, bbqsauce: 1000, applevinegar: 600, salsa: 1500,
};

// 오늘 시세로 바뀐 가격: id → { won: 100g당, date: 'YYYY-MM-DD', item: 'KAMIS 품목 이름' }
const LIVE_PRICE = {};

function applyLivePrices(rows) {
  for (const r of rows || []) {
    const won = Number(r.won_per_100);
    if (r.ing_id && Number.isFinite(won)) LIVE_PRICE[r.ing_id] = { won, date: r.price_date, item: r.item || '' };
  }
}

function pricePer100(id) {
  return LIVE_PRICE[id]?.won ?? BASE_PRICE[id] ?? null;
}

// 한 줄의 재료비(원). 양을 g · ml로 모르거나 가격이 없으면 null
function lineCost(line, servings) {
  const id = line.id ?? ING_BY_NAME[line.name];
  const per = pricePer100(id);
  if (per == null) return null;
  if (!line.qty) return 0; // 약간 · 넉넉히: 거의 들지 않음
  const v = metricValue(line, servings);
  return v ? (v.n * per) / 100 : null;
}

// 레시피 재료비: 필수 재료 + 가진(또는 쓰기로 한) 선택 재료
// → { total, lines: [{ line, cost }], unknown: 계산 못 한 재료 수, live: 오늘 시세를 쓴 재료 수, date }
function recipeCost(recipe, servings, uses = (l) => !l.opt) {
  const lines = recipe.lines.filter(uses).map((line) => ({ line, cost: lineCost(line, servings) }));
  const known = lines.filter((x) => x.cost != null);
  const liveIds = known.map((x) => x.line.id ?? ING_BY_NAME[x.line.name]).filter((id) => LIVE_PRICE[id]);
  return {
    total: Math.round(known.reduce((a, x) => a + x.cost, 0) / 10) * 10,
    lines,
    unknown: lines.length - known.length,
    live: liveIds.length,
    date: liveIds.map((id) => LIVE_PRICE[id].date).sort().at(-1) || null,
  };
}

function fmtWon(n) {
  if (n < 10) return '10원 미만';
  return `${(Math.round(n / 10) * 10).toLocaleString()}원`;
}
