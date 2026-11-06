(() => {
  const form = document.querySelector('.recipe-filter');
  if (!form) return;
  const input = form.querySelector('#rf-q');
  const count = form.querySelector('#rf-count');
  const empty = document.getElementById('rf-empty');
  const groups = [...document.querySelectorAll('.index-group')].filter((g) => g.querySelector('.cards'));
  const items = groups.flatMap((g) => [...g.querySelectorAll('.cards > li')]);
  const on = new Set();

  const TESTS = {
    quick: (li) => Number(li.dataset.time) <= 15,
    easy: (li) => li.dataset.level === '1',
    light: (li) => Number(li.dataset.kcal) <= 500,
    micro: (li) => li.dataset.tools.split(',').includes('micro'),
    nofire: (li) => li.dataset.tools.split(',').every((t) => t === 'none' || t === 'micro'),
  };

  function apply() {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    items.forEach((li) => {
      const ok = words.every((w) => li.dataset.search.includes(w)) && [...on].every((k) => TESTS[k](li));
      li.hidden = !ok;
      if (ok) shown += 1;
    });
    groups.forEach((g) => {
      const n = g.querySelectorAll('.cards > li:not([hidden])').length;
      g.hidden = n === 0;
      const badge = g.querySelector('h2 .count');
      if (badge) badge.textContent = n;
    });
    const filtering = words.length || on.size;
    count.textContent = filtering ? `${shown}개 찾았어요` : '';
    empty.hidden = !filtering || shown > 0;
    const params = new URLSearchParams(location.search);
    if (input.value.trim()) params.set('q', input.value.trim());
    else params.delete('q');
    const rest = params.toString();
    history.replaceState(null, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
  }

  form.addEventListener('submit', (e) => e.preventDefault());
  input.addEventListener('input', apply);
  form.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-rf]');
    if (!chip) return;
    const key = chip.dataset.rf;
    if (on.has(key)) on.delete(key);
    else on.add(key);
    chip.classList.toggle('on', on.has(key));
    chip.setAttribute('aria-pressed', String(on.has(key)));
    apply();
  });

  const q = new URLSearchParams(location.search).get('q');
  if (q) {
    input.value = q;
    apply();
  }
})();
