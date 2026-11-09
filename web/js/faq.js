// 자주 하는 질문: 질문 찾기 · 주소(#q-...)로 들어오면 그 질문을 펼침
(() => {
  const input = document.getElementById('faq-search');
  const items = [...document.querySelectorAll('.faq-item')];
  const topics = [...document.querySelectorAll('.faq-topic')];
  const empty = document.getElementById('faq-empty');
  const emptyWord = document.getElementById('faq-empty-word');
  const status = document.getElementById('faq-status');
  if (!input) return;

  const norm = (s) => s.toLowerCase().replace(/\s+/g, '');
  const text = new Map(items.map((d) => [d, norm(d.textContent)]));

  function filter() {
    const q = norm(input.value);
    let shown = 0;
    items.forEach((d) => {
      const hit = !q || text.get(d).includes(q);
      d.hidden = !hit;
      if (hit) shown += 1;
    });
    topics.forEach((t) => {
      t.hidden = !t.querySelector('.faq-item:not([hidden])');
      const link = document.querySelector(`.faq-toc [data-topic="${t.id}"]`);
      if (link) link.classList.toggle('is-off', t.hidden);
    });
    empty.hidden = shown > 0;
    emptyWord.textContent = `"${input.value.trim()}"`;
    status.textContent = q ? `질문 ${shown}개` : '';
  }

  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(filter, 120);
  });

  function openFromHash() {
    const el = location.hash.startsWith('#q-') && document.getElementById(location.hash.slice(1));
    if (el && el.tagName === 'DETAILS') {
      el.open = true;
      el.scrollIntoView({ block: 'start' });
    }
  }
  addEventListener('hashchange', openFromHash);
  openFromHash();

  // 펼친 질문의 주소를 남겨 링크로 공유할 수 있게
  items.forEach((d) => d.addEventListener('toggle', () => {
    if (d.open) history.replaceState(null, '', `#${d.id}`);
  }));
})();
