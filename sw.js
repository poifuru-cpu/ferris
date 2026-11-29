// Ferris のサービスワーカー: アプリのファイルをスマホに保存して、電波がなくても開けるようにする。
// ファイルを変えて公開するときは VERSION を上げる(js/version.js も同じ値に)。
const VERSION = '0.1.0';
const CACHE = `ferris-${VERSION}`;

const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/dates.js',
  'js/icons.js',
  'js/util.js',
  'js/version.js',
  'js/views/home.js',
  'js/views/calendar.js',
  'js/views/notes.js',
  'js/views/settings.js',
  'fonts/ZenMaruGothic-Regular.woff2',
  'fonts/ZenMaruGothic-Medium.woff2',
  'fonts/CormorantGaramond-Light.woff2',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // GitHub Pages の一時保存を飛ばして、必ず最新のファイルを取る
      cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))),
    ),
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

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(caches.match('index.html').then((r) => r || fetch(req)));
    return;
  }
  event.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req)));
});
