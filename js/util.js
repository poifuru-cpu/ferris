// 入力された文字を画面に出すときは必ずこれを通す(HTMLとして解釈させない)
export function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

let toastTimer;
export function toast(message, ms = 2400) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function isIOS() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

// 電波がなくても開ける状態か(アプリのファイルがスマホに保存され、それを使って動いているか)
export async function offlineReady() {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return false;
  if (!('caches' in window)) return false;
  return !!(await caches.match('index.html'));
}

export function isMobile() {
  return isIOS() || /Android/.test(navigator.userAgent);
}
