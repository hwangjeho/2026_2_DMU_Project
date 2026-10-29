// 레시피 페이지(/recipe/…)용: 인분 바꾸기, 공유하기
// 페이지 내용은 scripts/build.mjs가 미리 만들어 두고, 여기서는 인분에 맞춰 숫자만 다시 계산합니다.

(() => {
  const page = document.querySelector('[data-recipe]');
  const r = page && RECIPE[page.dataset.recipe];
  if (!r) return;

  const MAX_SERVINGS = 10;
  const $ = (sel) => document.querySelector(sel);
  let servings = 1;

  function render() {
    // 조리 순서 속 양, 재료 목록의 g · ml(위)과 쉬운 계량(아래)
    document.querySelectorAll('[data-line]').forEach((el) => {
      el.textContent = amountText(r.lines[Number(el.dataset.line)], servings);
    });
    document.querySelectorAll('[data-amt-main]').forEach((el) => {
      const l = r.lines[Number(el.dataset.amtMain)];
      el.textContent = metricAmount(l, servings) || amount(l, servings);
    });
    document.querySelectorAll('[data-amt-sub]').forEach((el) => {
      const l = r.lines[Number(el.dataset.amtSub)];
      el.textContent = metricAmount(l, servings) ? amount(l, servings) : '';
    });
    document.querySelectorAll('[data-kcal-line]').forEach((el) => {
      const l = r.lines[Number(el.dataset.kcalLine)];
      el.textContent = l.kcal ? `${Math.round(l.kcal * servings)}kcal` : '-';
    });
    document.querySelectorAll('[data-servings]').forEach((el) => (el.textContent = servings));
    $('#kcal-total').textContent = `약 ${(kcalPerServing(r) * servings).toLocaleString()}kcal`;
    $('[data-step="-1"]').disabled = servings <= 1;
    $('[data-step="1"]').disabled = servings >= MAX_SERVINGS;
    $('#cook-link').href = `/?recipe=${r.id}&servings=${servings}&cook=1`;
  }

  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2600);
  }

  async function share() {
    const url = document.querySelector('link[rel="canonical"]')?.href || location.href;
    const data = { title: `${r.name} 레시피 | 냉장고 퍼먹기`, text: `${r.name}, ${r.time}분, 1인분 약 ${kcalPerServing(r)}kcal`, url };
    if (navigator.share) {
      try {
        await navigator.share(data);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast('링크를 복사했어요. 카톡에 붙여넣으면 미리보기가 떠요.');
    } catch {
      window.prompt('아래 링크를 복사하세요', url);
    }
  }

  document.addEventListener('click', (e) => {
    const step = e.target.closest('[data-step]');
    if (step) {
      servings = Math.min(MAX_SERVINGS, Math.max(1, servings + Number(step.dataset.step)));
      render();
    }
    if (e.target.closest('#share-btn')) share();
  });
})();
