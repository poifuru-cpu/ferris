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
// action を渡すと「元に戻す」などのボタンが付く(押せるのは表示中の数秒だけ)
export function toast(message, { ms, action, onAction } = {}) {
  const el = document.getElementById('toast');
  el.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = message;
  el.append(span);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = action;
    b.addEventListener('click', () => {
      hideToast();
      onAction();
    });
    el.append(b);
  }
  el.classList.toggle('has-action', !!action);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms || (action ? 5000 : 2400));
}

export function hideToast() {
  clearTimeout(toastTimer);
  const el = document.getElementById('toast');
  el.classList.remove('show', 'has-action');
}

export function debounce(fn, ms) {
  let t;
  const wrapped = (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
  wrapped.cancel = () => clearTimeout(t);
  return wrapped;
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
