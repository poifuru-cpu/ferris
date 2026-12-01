// Ferris のサービスワーカー: アプリのファイルをスマホに保存して、電波がなくても開けるようにする。
// ファイルを変えて公開するときは VERSION を上げる(js/version.js も同じ値に)。
const VERSION = '1.1.0';
const CACHE = `ferris-${VERSION}`;

// 画面を出すのに必ず要るもの(1つでも保存できなければやり直す)
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/backup.js',
  'js/backup-ui.js',
  'js/crypto.js',
  'js/db.js',
  'js/lock.js',
  'js/vault.js',
  'js/dates.js',
  'js/editor.js',
  'js/events.js',
  'js/meet-actions.js',
  'js/meets.js',
  'js/memos.js',
  'js/milestones.js',
  'js/plans.js',
  'js/prefs.js',
  'js/stamps.js',
  'js/wants.js',
  'js/icons.js',
  'js/util.js',
  'js/version.js',
  'js/views/home.js',
  'js/views/calendar.js',
  'js/views/notes.js',
  'js/views/review.js',
  'js/views/settings.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

// 大きいので別扱い(保存できなくても、ふつうのフォントで開ける)
const FONTS = [
  'fonts/ZenMaruGothic-Regular.woff2',
  'fonts/ZenMaruGothic-Medium.woff2',
  'fonts/CormorantGaramond-Light.woff2',
];

// GitHub Pages の一時保存を飛ばして、必ず最新のファイルを取る
const fresh = (f) => new Request(f, { cache: 'reload' });

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await cache.addAll(FILES.map(fresh));
      await Promise.all(FONTS.map((f) => cache.add(fresh(f)).catch(() => {})));
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ferris-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// 保存してあればそれを使い、なければ取りに行って保存しておく
async function fromCache(req, fallbacks = []) {
  const cache = await caches.open(CACHE);
  for (const key of [req, ...fallbacks]) {
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit) return hit;
  }
  const res = await fetch(req);
  if (res.ok && res.type === 'basic' && !res.redirected) cache.put(req, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(fromCache('index.html', ['./']));
    return;
  }
  event.respondWith(fromCache(req));
});
