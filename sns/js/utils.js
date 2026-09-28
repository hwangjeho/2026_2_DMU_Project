/* 공통 도우미 함수 */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// 스마트폰 레이아웃 여부. CSS의 @media (max-width: 767px) 와 같은 기준입니다.
const mobileQuery = window.matchMedia('(max-width: 767px)');
const isMobileLayout = () => mobileQuery.matches;

/**
 * DOM 요소를 만드는 작은 도우미
 *   h('button', { class: 'btn', onclick: fn }, '텍스트', 다른요소)
 * - on으로 시작하는 속성은 이벤트 리스너, dataset은 data-* 속성
 * - 문자열 자식은 텍스트로 들어가므로 사용자 입력을 그대로 넣어도 안전합니다 (XSS 방지)
 */
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

// ---------- 날짜·시간 ----------
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n) => String(n).padStart(2, '0');

function formatClock(kind, d = new Date()) {
  const hours = d.getHours();
  switch (kind) {
    case 'time': return `${pad(hours)}:${pad(d.getMinutes())}`;
    case 'time12': return `${hours < 12 ? '오전' : '오후'} ${hours % 12 || 12}:${pad(d.getMinutes())}`;
    case 'date': return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAYS[d.getDay()]}요일`;
    case 'short-date': return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    default: return '';
  }
}

function formatDate(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

function timeAgo(iso) {
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  if (seconds < 60) return '방금 전';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}분 전`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}시간 전`;
  if (seconds < 86400 * 7) return `${Math.floor(seconds / 86400)}일 전`;
  return formatDate(iso);
}

// 화면의 모든 [data-clock] 요소를 1분마다 갱신
function startClock() {
  const tick = () => {
    const now = new Date();
    $$('[data-clock]').forEach((el) => { el.textContent = formatClock(el.dataset.clock, now); });
  };
  tick();
  setTimeout(() => { tick(); setInterval(tick, 60_000); }, (60 - new Date().getSeconds()) * 1000);
}

// ---------- 기타 ----------
function debounce(fn, wait) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

// 문자열 → 0~359 색상값 (아바타 배경색을 사람마다 다르게)
function hashHue(text) {
  let hash = 0;
  for (const ch of String(text)) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return hash % 360;
}

// 화면 아래에 잠깐 떴다 사라지는 알림. type: 'info' | 'success' | 'error'
function toast(message, type = 'info') {
  const el = h('div', { class: `toast toast-${type}` }, message);
  $('#toasts').append(el);
  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 200);
  }, 2600);
}

// 글 작성·삭제, 프로필 수정처럼 데이터가 바뀌면 열려 있는 모든 앱에 알립니다
function notifyChanged() {
  document.dispatchEvent(new CustomEvent('sns:changed'));
}
function onChanged(handler) {
  document.addEventListener('sns:changed', handler);
  return () => document.removeEventListener('sns:changed', handler);
}

// ---------- 사용자 환경설정 (테마·배경화면) — 이 브라우저에만 저장 ----------
const Prefs = {
  themes: [
    { id: 'system', label: '시스템' },
    { id: 'light', label: '라이트' },
    { id: 'dark', label: '다크' },
  ],
  wallpapers: [
    { id: 'aurora', label: '오로라' },
    { id: 'ocean', label: '바다' },
    { id: 'sunset', label: '노을' },
    { id: 'forest', label: '숲' },
    { id: 'night', label: '밤하늘' },
  ],
  defaults: { theme: 'system', wallpaper: 'aurora' },

  get(key) {
    try {
      return localStorage.getItem(`sns-${key}`) || this.defaults[key];
    } catch {
      return this.defaults[key];
    }
  },
  set(key, value) {
    try { localStorage.setItem(`sns-${key}`, value); } catch { /* 저장이 막힌 브라우저면 이번 방문에만 적용 */ }
    this.apply({ [key]: value });
  },
  apply(overrides = {}) {
    const root = document.documentElement;
    const theme = overrides.theme ?? this.get('theme');
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
    root.dataset.wallpaper = overrides.wallpaper ?? this.get('wallpaper');
  },
};
