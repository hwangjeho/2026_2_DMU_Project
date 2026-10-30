// 로컬 개발 서버: `npm run dev` → http://localhost:3000
// web/ 폴더를 Vercel과 같은 방식(cleanUrls)으로 보여주고, /api/chef(AI 셰프)를 실행합니다.
// .env 파일의 GEMINI_API_KEY 등을 읽어 씁니다. (.env는 git에 올라가지 않음)

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');
const PORT = Number(process.env.PORT) || 3000;

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  console.warn('.env 파일이 없어요. AI 셰프를 쓰려면 .env에 GEMINI_API_KEY를 넣어 주세요.');
}

// .env를 읽은 뒤에 불러와야 GEMINI_MODEL이 반영됨
const chef = createRequire(import.meta.url)('../api/chef.js');
const API = { '/api/chef': chef, '/api/login': createRequire(import.meta.url)('../api/login.js'), '/api/prices': createRequire(import.meta.url)('../api/prices.js'), '/api/delete-account': createRequire(import.meta.url)('../api/delete-account.js'), '/api/admin': createRequire(import.meta.url)('../api/admin.js') };

const SECURITY_HEADERS = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers?.[0]?.headers || [];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

// /recipes → recipes.html, /recipe/abc → recipe/abc.html, / → index.html
function resolveFile(urlPath) {
  const safe = path.normalize(decodeURIComponent(urlPath)).replace(/^([/\\])+/, '');
  const base = path.join(WEB, safe);
  if (!base.startsWith(WEB)) return null;
  for (const p of [base, `${base}.html`, path.join(base, 'index.html')]) {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  }
  return null;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 16 * 1024) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

http.createServer(async (req, res) => {
  // vercel.json의 보안 헤더와 같게 (HSTS는 https에서만 의미가 있어 뺌)
  for (const h of SECURITY_HEADERS) if (h.key !== 'Strict-Transport-Security') res.setHeader(h.key, h.value);
  const { pathname } = new URL(req.url, `http://${req.headers.host}`);

  const fn = API[pathname];
  if (fn) {
    try {
      const raw = req.method === 'POST' ? await readBody(req) : '';
      try {
        req.body = raw ? JSON.parse(raw) : {};
      } catch {
        req.body = {};
      }
      await fn(req, res);
    } catch (err) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  const file = resolveFile(pathname);
  if (!file) {
    const notFound = resolveFile('/404');
    res.writeHead(404, { 'content-type': TYPES['.html'] });
    res.end(notFound ? fs.readFileSync(notFound) : 'Not found');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => {
  console.log(`냉장고 퍼먹기: http://localhost:${PORT}`);
  console.log(`AI 셰프 모델: ${chef.MODEL}${process.env.GEMINI_API_KEY ? '' : ' (GEMINI_API_KEY 없음)'}`);
});
