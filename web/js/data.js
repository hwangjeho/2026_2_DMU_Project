// 재료 · 요리 데이터
// 새 재료를 추가하려면 INGREDIENTS에, 새 요리를 추가하려면 RECIPES에 항목을 넣으면 됩니다.
// 요리의 need(필수 재료)·extra(있으면 좋은 재료)에는 INGREDIENTS의 id를 씁니다.

constCATEGORIES = [
  { id: 'grain', name: '밥 · 면 · 빵' },
  { id: 'veg', name: '채소' },
  { id: 'protein', name: '고기 · 계란 · 가공식품' },
  { id: 'dairy', name: '유제품' },
  { id: 'sauce', name: '기본 양념' },
];

constINGREDIENTS = [
  // 밥 · 면 · 빵
  { id: 'rice', name: '밥', emoji: '🍚', cat: 'grain' },
  { id: 'ramen', name: '라면', emoji: '🍜', cat: 'grain' },
  { id: 'somen', name: '소면', emoji: '🍝', cat: 'grain' },
  { id: 'pasta', name: '파스타면', emoji: '🍝', cat: 'grain' },
  { id: 'bread', name: '식빵', emoji: '🍞', cat: 'grain' },
  { id: 'tteok', name: '떡', emoji: '🍡', cat: 'grain' },
  { id: 'flour', name: '부침가루', emoji: '🌾', cat: 'grain' },

  // 채소
  { id: 'onion', name: '양파', emoji: '🧅', cat: 'veg' },
  { id: 'greenonion', name: '대파', emoji: '🌿', cat: 'veg' },
  { id: 'garlic', name: '마늘', emoji: '🧄', cat: 'veg' },
  { id: 'potato', name: '감자', emoji: '🥔', cat: 'veg' },
  { id: 'carrot', name: '당근', emoji: '🥕', cat: 'veg' },
  { id: 'zucchini', name: '애호박', emoji: '🥒', cat: 'veg' },
  { id: 'cabbage', name: '양배추', emoji: '🥬', cat: 'veg' },
  { id: 'mushroom', name: '버섯', emoji: '🍄', cat: 'veg' },
  { id: 'tomato', name: '토마토', emoji: '🍅', cat: 'veg' },
  { id: 'chili', name: '청양고추', emoji: '🌶️', cat: 'veg' },
  { id: 'kimchi', name: '김치', emoji: '🥬', cat: 'veg' },

  // 고기 · 계란 · 가공식품
  { id: 'egg', name: '계란', emoji: '🥚', cat: 'protein' },
  { id: 'spam', name: '스팸', emoji: '🥫', cat: 'protein' },
  { id: 'tuna', name: '참치캔', emoji: '🐟', cat: 'protein' },
  { id: 'sausage', name: '소시지', emoji: '🌭', cat: 'protein' },
  { id: 'bacon', name: '베이컨', emoji: '🥓', cat: 'protein' },
  { id: 'pork', name: '돼지고기', emoji: '🥩', cat: 'protein' },
  { id: 'chicken', name: '닭가슴살', emoji: '🍗', cat: 'protein' },
  { id: 'tofu', name: '두부', emoji: '🧈', cat: 'protein' },
  { id: 'fishcake', name: '어묵', emoji: '🍢', cat: 'protein' },

  // 유제품
  { id: 'milk', name: '우유', emoji: '🥛', cat: 'dairy' },
  { id: 'cheese', name: '슬라이스 치즈', emoji: '🧀', cat: 'dairy' },
  { id: 'butter', name: '버터', emoji: '🧈', cat: 'dairy' },

  // 기본 양념
  { id: 'soy', name: '간장', emoji: '🫙', cat: 'sauce' },
  { id: 'gochujang', name: '고추장', emoji: '🌶️', cat: 'sauce' },
  { id: 'doenjang', name: '된장', emoji: '🫘', cat: 'sauce' },
  { id: 'gochugaru', name: '고춧가루', emoji: '🌶️', cat: 'sauce' },
  { id: 'sugar', name: '설탕', emoji: '🍬', cat: 'sauce' },
  { id: 'salt', name: '소금', emoji: '🧂', cat: 'sauce' },
  { id: 'oil', name: '식용유', emoji: '🫗', cat: 'sauce' },
  { id: 'sesameoil', name: '참기름', emoji: '🫗', cat: 'sauce' },
  { id: 'ketchup', name: '케첩', emoji: '🍅', cat: 'sauce' },
  { id: 'mayo', name: '마요네즈', emoji: '🥚', cat: 'sauce' },
  { id: 'oyster', name: '굴소스', emoji: '🦪', cat: 'sauce' },
];

// time: 분, level: 1(쉬움) ~ 3(조금 손이 감)
constRECIPES = [
  {
    id: 'egg-rice', name: '간장계란밥', emoji: '🍳', time: 5, level: 1,
    need: ['rice', 'egg', 'soy', 'sesameoil'], extra: ['butter', 'greenonion'],
    steps: ['계란 프라이를 반숙으로 굽는다.', '따뜻한 밥 위에 계란을 올린다.', '간장 1숟갈, 참기름 1숟갈을 두르고 비벼 먹는다.'],
  },
  {
    id: 'kimchi-fried-rice', name: '김치볶음밥', emoji: '🍛', time: 15, level: 1,
    need: ['rice', 'kimchi', 'oil'], extra: ['egg', 'spam', 'greenonion', 'sesameoil'],
    steps: ['김치를 잘게 썰어 기름에 3분 볶는다.', '밥을 넣고 김치와 고루 섞이도록 볶는다.', '있으면 스팸을 같이 볶고, 계란 프라이를 올린다.'],
  },
  {
    id: 'spam-mayo', name: '스팸마요덮밥', emoji: '🍱', time: 15, level: 1,
    need: ['rice', 'spam', 'egg', 'mayo', 'soy'], extra: ['onion', 'sugar'],
    steps: ['스팸을 깍둑썰어 노릇하게 굽는다.', '계란을 스크램블한다.', '밥 위에 스팸·계란을 올리고 간장과 마요네즈를 뿌린다.'],
  },
  {
    id: 'tuna-mayo', name: '참치마요덮밥', emoji: '🐟', time: 10, level: 1,
    need: ['rice', 'tuna', 'mayo', 'soy'], extra: ['egg', 'onion', 'sugar'],
    steps: ['참치캔의 기름을 뺀다.', '참치에 간장 1숟갈을 넣고 섞는다.', '밥 위에 참치를 올리고 마요네즈를 뿌린다.'],
  },
  {
    id: 'egg-roll', name: '계란말이', emoji: '🥚', time: 10, level: 2,
    need: ['egg', 'salt', 'oil'], extra: ['greenonion', 'carrot', 'cheese'],
    steps: ['계란 3개를 풀고 소금으로 간한다. 있으면 잘게 썬 채소를 넣는다.', '약불에 기름을 두르고 계란물을 얇게 붓는다.', '반쯤 익으면 돌돌 말고, 남은 계란물을 부어 반복한다.'],
  },
  {
    id: 'egg-soup', name: '계란국', emoji: '🥣', time: 10, level: 1,
    need: ['egg', 'greenonion', 'soy', 'salt'], extra: ['garlic', 'sesameoil'],
    steps: ['물 2컵을 끓이고 간장 1숟갈, 소금으로 간한다.', '풀어둔 계란을 둘러 붓고 젓지 않고 30초 둔다.', '썬 대파를 넣고 한소끔 끓인다.'],
  },
  {
    id: 'kimchi-stew', name: '김치찌개', emoji: '🍲', time: 25, level: 2,
    need: ['kimchi', 'tofu', 'greenonion', 'gochugaru'], extra: ['pork', 'tuna', 'onion', 'garlic'],
    steps: ['냄비에 김치(+돼지고기)를 넣고 5분 볶는다.', '물 2컵, 고춧가루 1숟갈을 넣고 15분 끓인다.', '두부·대파(+참치)를 넣고 5분 더 끓인다.'],
  },
  {
    id: 'doenjang-stew', name: '된장찌개', emoji: '🍲', time: 20, level: 2,
    need: ['doenjang', 'tofu', 'zucchini', 'onion'], extra: ['potato', 'mushroom', 'chili', 'greenonion', 'garlic'],
    steps: ['물 2컵에 된장 2숟갈을 풀어 끓인다.', '감자·양파 등 단단한 채소부터 넣고 끓인다.', '애호박·두부·버섯을 넣고 5분 더 끓인다.'],
  },
  {
    id: 'tteokbokki', name: '떡볶이', emoji: '🍢', time: 20, level: 1,
    need: ['tteok', 'fishcake', 'gochujang', 'sugar'], extra: ['greenonion', 'egg', 'gochugaru', 'cabbage'],
    steps: ['물 1.5컵에 고추장 2숟갈, 설탕 1숟갈을 풀어 끓인다.', '떡과 어묵을 넣고 졸인다.', '국물이 걸쭉해지면 대파를 넣고 마무리한다.'],
  },
  {
    id: 'rabokki', name: '라볶이', emoji: '🍜', time: 15, level: 1,
    need: ['ramen', 'tteok', 'gochujang', 'sugar'], extra: ['fishcake', 'egg', 'cheese', 'greenonion'],
    steps: ['물 2컵에 고추장 2숟갈, 설탕 1숟갈을 풀어 끓인다.', '떡(+어묵)을 넣고 3분 끓인다.', '라면 사리를 넣고 국물이 졸아들 때까지 끓인다.'],
  },
  {
    id: 'budae', name: '자취생 부대찌개', emoji: '🥘', time: 20, level: 2,
    need: ['ramen', 'spam', 'sausage', 'kimchi', 'gochujang'], extra: ['cheese', 'greenonion', 'tofu', 'gochugaru'],
    steps: ['냄비에 스팸·소시지·김치를 담는다.', '물 3컵과 고추장 1숟갈, 라면 스프 반 개를 넣고 끓인다.', '라면을 넣고, 다 익으면 치즈를 올린다.'],
  },
  {
    id: 'cheese-ramen', name: '치즈라면', emoji: '🧀', time: 5, level: 1,
    need: ['ramen', 'cheese'], extra: ['egg', 'greenonion', 'chili'],
    steps: ['라면을 평소대로 끓인다.', '불을 끄기 직전에 계란을 넣는다.', '그릇에 담고 치즈를 올려 녹인다.'],
  },
  {
    id: 'potato-stirfry', name: '감자채볶음', emoji: '🥔', time: 15, level: 1,
    need: ['potato', 'onion', 'salt', 'oil'], extra: ['carrot', 'sesameoil'],
    steps: ['감자를 채썰어 찬물에 헹궈 전분을 뺀다.', '기름에 감자를 볶다가 양파를 넣는다.', '감자가 투명해지면 소금으로 간한다.'],
  },
  {
    id: 'sausage-veg', name: '소시지야채볶음', emoji: '🌭', time: 15, level: 1,
    need: ['sausage', 'onion', 'ketchup', 'oil'], extra: ['carrot', 'oyster', 'sugar', 'cabbage'],
    steps: ['소시지에 칼집을 내고 채소를 한입 크기로 썬다.', '기름에 소시지와 채소를 볶는다.', '케첩 2숟갈(+굴소스 반 숟갈)을 넣고 버무린다.'],
  },
  {
    id: 'tomato-egg', name: '토마토달걀볶음', emoji: '🍅', time: 10, level: 1,
    need: ['tomato', 'egg', 'salt', 'sugar', 'oil'], extra: ['greenonion', 'oyster'],
    steps: ['계란을 스크램블해서 따로 덜어둔다.', '토마토를 큼직하게 썰어 볶다가 설탕 반 숟갈, 소금을 넣는다.', '계란을 다시 넣고 섞는다.'],
  },
  {
    id: 'french-toast', name: '프렌치토스트', emoji: '🍞', time: 10, level: 1,
    need: ['bread', 'egg', 'milk', 'sugar', 'butter'], extra: ['salt'],
    steps: ['계란 2개, 우유 반 컵, 설탕 1숟갈을 섞는다.', '식빵을 계란물에 앞뒤로 적신다.', '버터를 두른 팬에 노릇하게 굽는다.'],
  },
  {
    id: 'street-toast', name: '길거리 토스트', emoji: '🥪', time: 15, level: 2,
    need: ['bread', 'egg', 'cabbage', 'ketchup', 'sugar'], extra: ['butter', 'cheese', 'carrot', 'spam'],
    steps: ['양배추를 채썰어 계란과 섞어 네모나게 부친다.', '식빵을 버터에 굽는다.', '빵 사이에 계란부침을 넣고 설탕·케첩을 뿌린다.'],
  },
  {
    id: 'aglio', name: '알리오올리오', emoji: '🍝', time: 15, level: 2,
    need: ['pasta', 'garlic', 'oil', 'salt'], extra: ['chili', 'bacon'],
    steps: ['소금 넣은 물에 면을 7분 삶는다. 면수 반 컵은 남겨둔다.', '기름에 편 썬 마늘(+청양고추)을 약불로 볶는다.', '면과 면수를 넣고 빠르게 섞어 소금으로 간한다.'],
  },
  {
    id: 'cream-pasta', name: '우유 크림파스타', emoji: '🍝', time: 20, level: 2,
    need: ['pasta', 'milk', 'cheese', 'bacon'], extra: ['onion', 'mushroom', 'garlic', 'butter'],
    steps: ['면을 삶는다.', '베이컨과 채소를 볶다가 우유 1컵, 치즈 2장을 넣고 끓인다.', '소스가 걸쭉해지면 면을 넣고 섞는다.'],
  },
  {
    id: 'tofu-pan', name: '두부부침', emoji: '🧈', time: 10, level: 1,
    need: ['tofu', 'salt', 'oil'], extra: ['soy', 'greenonion', 'gochugaru'],
    steps: ['두부를 1cm 두께로 썰어 물기를 닦는다.', '소금을 살짝 뿌리고 기름에 앞뒤로 노릇하게 굽는다.', '간장에 대파·고춧가루를 섞어 양념장을 곁들인다.'],
  },
  {
    id: 'bibim-noodle', name: '비빔국수', emoji: '🍜', time: 10, level: 1,
    need: ['somen', 'gochujang', 'sugar', 'sesameoil'], extra: ['kimchi', 'egg', 'cabbage'],
    steps: ['소면을 3분 삶아 찬물에 비벼 헹군다.', '고추장 2숟갈, 설탕 1숟갈, 참기름 1숟갈을 섞는다.', '면과 양념을 비비고 김치·삶은 계란을 올린다.'],
  },
  {
    id: 'chicken-soy', name: '닭가슴살 간장볶음', emoji: '🍗', time: 15, level: 1,
    need: ['chicken', 'onion', 'soy', 'sugar'], extra: ['garlic', 'oil', 'greenonion', 'rice'],
    steps: ['닭가슴살과 양파를 한입 크기로 썬다.', '팬에 닭가슴살을 먼저 볶다가 양파를 넣는다.', '간장 2숟갈, 설탕 1숟갈을 넣고 졸인다.'],
  },
  {
    id: 'fishcake-stirfry', name: '어묵볶음', emoji: '🍢', time: 10, level: 1,
    need: ['fishcake', 'onion', 'soy', 'sugar', 'oil'], extra: ['carrot', 'garlic', 'sesameoil'],
    steps: ['어묵과 양파를 길게 썬다.', '기름에 양파를 볶다가 어묵을 넣는다.', '간장 1숟갈, 설탕 반 숟갈을 넣고 볶는다.'],
  },
  {
    id: 'jeyuk', name: '제육볶음', emoji: '🥩', time: 25, level: 2,
    need: ['pork', 'onion', 'gochujang', 'gochugaru', 'soy', 'sugar'], extra: ['garlic', 'greenonion', 'carrot', 'cabbage'],
    steps: ['고추장 2, 고춧가루 1, 간장 1, 설탕 1숟갈로 양념장을 만든다.', '돼지고기를 양념장에 버무려 10분 재운다.', '팬에 고기와 양파를 넣고 익을 때까지 볶는다.'],
  },
  {
    id: 'kimchi-jeon', name: '김치전', emoji: '🥞', time: 15, level: 1,
    need: ['kimchi', 'flour', 'oil'], extra: ['onion', 'chili', 'tuna'],
    steps: ['김치를 잘게 썰고 부침가루 1컵, 물 2/3컵과 섞는다.', '기름을 넉넉히 두른 팬에 얇게 편다.', '앞뒤로 바삭하게 부친다.'],
  },
  {
    id: 'mushroom-stirfry', name: '버섯굴소스볶음', emoji: '🍄', time: 10, level: 1,
    need: ['mushroom', 'onion', 'oyster', 'oil'], extra: ['garlic', 'greenonion'],
    steps: ['버섯과 양파를 먹기 좋게 썬다.', '기름에 양파를 볶다가 버섯을 넣는다.', '굴소스 1숟갈로 간하고 30초 더 볶는다.'],
  },
];
