// 오프라인에서도 열리게
// 페이지 · 우리 사이트의 JS · CSS: 인터넷 먼저 (배포 직후에도 새 파일끼리 맞물리게), 안 되면 저장해 둔 것
// 외부 글꼴 · 아이콘 · 그림: 저장해 둔 것 먼저, 뒤에서 새로 받아 둠
const VERSION = 'v1';
const PAGES = `pages-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const PRECACHE = ['/', '/offline', '/css/style.css', '/css/editorial.css', '/css/pop-accent.css', '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![PAGES, ASSETS].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isCode = (url) => url.origin === location.origin && /\.(?:css|js|webmanifest)$/.test(url.pathname);
const isAsset = (url) => /\.(?:woff2?|png|jpg|jpeg|webp|svg|ico)$/.test(url.pathname)
  || url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

function networkFirst(req, cacheName, matchOptions) {
  return fetch(req)
    .then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(cacheName).then((c) => c.put(req, copy));
      }
      return res;
    })
    .catch(() => caches.match(req, matchOptions));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 로그인 · AI · DB 요청은 저장하지 않음
  if (url.pathname.startsWith('/api/') || url.hostname.endsWith('supabase.co') || url.pathname.startsWith('/_vercel/')) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      networkFirst(req, PAGES, { ignoreSearch: true }).then((res) => res || caches.match('/offline')),
    );
    return;
  }

  if (isCode(url)) {
    e.respondWith(networkFirst(req, ASSETS));
    return;
  }

  if (isAsset(url)) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req).then((res) => {
          if (res.ok || res.type === 'opaque') {
            const copy = res.clone();
            caches.open(ASSETS).then((c) => c.put(req, copy));
          }
          return res;
        }).catch(() => hit);
        return hit || net;
      }),
    );
  }
});
