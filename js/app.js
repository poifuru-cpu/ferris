import { icon } from './icons.js';
import * as vault from './vault.js';
import * as lockScreen from './lock.js';
import * as editor from './editor.js';
import * as home from './views/home.js';
import * as calendar from './views/calendar.js';
import * as notes from './views/notes.js';
import * as settings from './views/settings.js';

const TABS = [
  { id: 'home', label: 'ホーム', icon: 'home', view: home },
  { id: 'calendar', label: 'カレンダー', icon: 'calendar', view: calendar },
  { id: 'notes', label: 'メモ', icon: 'note', view: notes },
  { id: 'settings', label: '設定', icon: 'settings', view: settings },
];

const viewEl = document.getElementById('view');
const tabbar = document.getElementById('tabbar');
const fab = document.getElementById('fab');

/* ---------- 下のタブ ---------- */

tabbar.innerHTML = TABS.map(
  (t) => `<button type="button" data-tab="${t.id}">${icon(t.icon)}<span class="label">${t.label}</span></button>`,
).join('');
fab.innerHTML = icon('plus');

// 「#settings/start」なら タブ=settings、中の画面=start
function route() {
  const [id, sub] = location.hash.slice(1).split('/');
  return { tab: TABS.find((t) => t.id === id) || TABS[0], sub: sub || null };
}

function show({ refresh = false } = {}) {
  if (!vault.isUnlocked()) return;
  const { tab, sub } = route();
  tabbar.querySelectorAll('button').forEach((b) => {
    if (b.dataset.tab === tab.id) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  tab.view.render(viewEl, sub);
  if (refresh) return; // 保存した後の描き直しは、動かさず・スクロール位置もそのまま
  viewEl.classList.remove('enter');
  void viewEl.offsetWidth; // 動きをやり直すため
  viewEl.classList.add('enter');
  window.scrollTo(0, 0);
}
document.addEventListener('data-changed', () => show({ refresh: true }));

tabbar.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  if (location.hash.slice(1) === b.dataset.tab) return show();
  location.hash = b.dataset.tab;
});
window.addEventListener('hashchange', show);

/* ---------- ＋ボタンと選択シート ---------- */

const sheet = document.getElementById('sheet');
const backdrop = document.getElementById('backdrop');

const CHOICES = [
  { id: 'memo', label: 'メモ', icon: 'note' },
  { id: 'want', label: '行きたい', icon: 'place' },
  { id: 'plan', label: '予定', icon: 'calendar' },
];

sheet.innerHTML = `
  <h2 id="sheet-title">何を残す？</h2>
  <ul class="choices">
    ${CHOICES.map(
      (c) => `<li><button type="button" data-choice="${c.id}">${icon(c.icon)}<span>${c.label}</span></button></li>`,
    ).join('')}
  </ul>`;

function openSheet() {
  backdrop.hidden = false;
  sheet.hidden = false;
  requestAnimationFrame(() => {
    backdrop.classList.add('open');
    sheet.classList.add('open');
    sheet.querySelector('button').focus({ preventScroll: true });
  });
}

function closeSheet({ refocus = true } = {}) {
  backdrop.classList.remove('open');
  sheet.classList.remove('open');
  setTimeout(() => {
    backdrop.hidden = true;
    sheet.hidden = true;
  }, 240);
  if (refocus) fab.focus({ preventScroll: true });
}

fab.addEventListener('click', openSheet);
backdrop.addEventListener('click', closeSheet);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !sheet.hidden) closeSheet();
});sheet.addEventListener('click', (e) => {
  const b = e.target.closest('[data-choice]');
  if (!b) return;
  closeSheet({ refocus: false });
  const { tab } = route();
  // 押したその流れで開く(iPhoneでキーボードをすぐ出すため)
  if (b.dataset.choice === 'memo') {
    if (tab.id === 'notes') notes.setSub('memo');
    editor.open('memo');
  } else if (b.dataset.choice === 'want') {
    if (tab.id === 'notes') notes.setSub('want');
    editor.open('want');
  } else {
    // カレンダーを見ている時は、選んでいる日を初期値にする
    editor.open('plan', { ctx: { date: tab.id === 'calendar' ? calendar.selectedDate() : null } });
  }
});

/* ---------- 更新の知らせ ---------- */

function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const bar = document.getElementById('update-bar');
  let reloading = false;
  // 初めて開いた時は読み込み直さない(保存の途中で邪魔をしないため)。更新の時だけ読み込み直す
  const hadController = !!navigator.serviceWorker.controller;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    document.dispatchEvent(new Event('offline-status'));
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });

  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = (worker) => {
      bar.hidden = false;
      bar.querySelector('button').onclick = () => worker.postMessage({ type: 'SKIP_WAITING' });
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
    // ホーム画面のアプリは開きっぱなしになりがちなので、前に出るたびに更新を確かめる
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => {});
}

/* ---------- ロック ---------- */

const AUTO_LOCK_MS = 5 * 60 * 1000; // 5分操作しないとロック
let lastActive = Date.now();

function enterApp() {
  lastActive = Date.now();
  document.body.classList.remove('locked');
  show();
  editor.resumeDraft(); // 書きかけがあれば続きから
}

function lockNow() {
  if (!vault.isUnlocked()) return;
  vault.lock(); // 鍵と復号したデータをメモリから捨てる
  if (!sheet.hidden) {
    backdrop.hidden = true;
    sheet.hidden = true;
    backdrop.classList.remove('open');
    sheet.classList.remove('open');
  }
  viewEl.innerHTML = '';
  document.body.classList.add('locked');
  lockScreen.showLock(enterApp);
}

['pointerdown', 'keydown', 'input', 'touchstart', 'wheel'].forEach((type) =>
  document.addEventListener(type, () => { lastActive = Date.now(); }, { passive: true, capture: true }),
);
setInterval(() => {
  if (vault.isUnlocked() && Date.now() - lastActive > AUTO_LOCK_MS) lockNow();
}, 10000);

// ファイルを選ぶ画面・共有の画面を開いている間だけは、裏に回ってもロックしない(バックアップの操作が切れないように)
let holdUntil = 0;
document.addEventListener('suspend-lock', (e) => {
  holdUntil = Date.now() + ((e.detail && e.detail.ms) || 120000);
});
document.addEventListener('resume-lock', () => {
  holdUntil = 0;
});
// ファイルを選ぶ画面から戻ってきた時(キャンセルを含む)も元に戻す
window.addEventListener('focus', () => {
  holdUntil = 0;
});
const holding = () => Date.now() < holdUntil;

// アプリを閉じた瞬間(裏に回った時)にロックし、アプリ切り替え画面に中身が映らないよう隠す
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (holding()) return;
    document.body.classList.add('covered');
    lockNow();
  } else {
    document.body.classList.remove('covered');
    holdUntil = 0;
  }
});
window.addEventListener('pagehide', () => {
  if (!holding()) lockNow();
});
document.addEventListener('request-lock', lockNow);

async function start() {
  try {
    if (await vault.isSetUp()) lockScreen.showLock(enterApp);
    else lockScreen.showSetup(enterApp);
  } catch (err) {
    document.getElementById('lock').hidden = false;
    document.getElementById('lock').textContent = `データを読み込めませんでした(${err.message})`;
  }
}

// 「容量が足りなくてもこのデータは消さないで」とブラウザに頼む
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

start();
setupServiceWorker();
