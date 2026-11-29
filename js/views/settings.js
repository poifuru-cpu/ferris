import { icon } from '../icons.js';
import { APP_VERSION } from '../version.js';
import { toast, offlineReady } from '../util.js';
import * as vault from '../vault.js';
import { validatePassword } from '../crypto.js';

// まだの項目はステップ3〜6で作る
const rows = [
  { id: 'start', label: '付き合った日', step: 3 },
  { id: 'password', label: 'パスワード変更' },
  { id: 'backup', label: 'バックアップ', step: 6 },
  { id: 'events', label: '行事の表示切り替え', step: 5 },
];

async function updateOfflineStatus() {
  const el = document.getElementById('offline-status');
  if (!el) return;
  const ready = await offlineReady();
  el.querySelector('.v').textContent = ready ? '完了' : '準備中';
  document.getElementById('offline-help').hidden = ready;
}
// 準備が終わった時(サービスワーカーが動き始めた時)に表示を変える
document.addEventListener('offline-status', updateOfflineStatus);

export function render(el) {
  el.innerHTML = `
    <div class="page-head"><h1>設定</h1></div>
    <ul class="list">
      ${rows
        .map(
          (r) => `
        <li>
          <button type="button" class="row" data-row="${r.id}">
            <span>${r.label}</span>
            <span class="v">${r.step ? '準備中' : ''}${icon('chevronR')}</span>
          </button>
        </li>`,
        )
        .join('')}
      <li>
        <button type="button" class="row" data-row="lock">
          <span>今すぐロック</span>
          <span class="v">${icon('lock')}</span>
        </button>
      </li>
    </ul>
    <p class="list-note sub">パスワードを忘れると、データは戻せません。</p>
    <ul class="list list-gap">
      <li>
        <div class="row" id="offline-status">
          <span>電波なしで開く準備</span>
          <span class="v">確認中</span>
        </div>
      </li>
    </ul>
    <p class="list-note sub" id="offline-help" hidden>電波のある所で、ホーム画面のアイコンから開いたまま少し待つと「完了」になります。</p>
    <p class="app-version">Ferris ${APP_VERSION}</p>`;

  el.querySelectorAll('[data-row]').forEach((b) =>
    b.addEventListener('click', () => {
      const row = rows.find((r) => r.id === b.dataset.row);
      if (b.dataset.row === 'lock') return document.dispatchEvent(new Event('request-lock'));
      if (b.dataset.row === 'password') return renderPassword(el);
      if (row && row.step) toast(`ステップ${row.step}で作ります`);
    }),
  );
  updateOfflineStatus();
}

/* ---------- パスワード変更 ---------- */

function renderPassword(el) {
  const field = (name, label, ac) => `
    <label class="field">
      <span class="field-label">${label}</span>
      <input type="password" name="${name}" autocomplete="${ac}" autocapitalize="off" spellcheck="false" required>
    </label>`;
  el.innerHTML = `
    <div class="page-head">
      <button type="button" class="back" data-back>${icon('chevronL')}<span>設定</span></button>
    </div>
    <form class="form" novalidate>
      <h1>パスワード変更</h1>
      ${field('current', '今のパスワード', 'current-password')}
      ${field('next', '新しいパスワード(8文字以上、数字だけは不可)', 'new-password')}
      ${field('next2', '新しいパスワードをもう一度', 'new-password')}
      <div class="notice" role="note">
        ${icon('lock')}
        <div>
          <p>パスワードを忘れると、データは戻せません。</p>
          <p class="sub">新しいパスワードは、忘れない形で控えておいてください。</p>
        </div>
      </div>
      <p class="form-error" role="alert"></p>
      <button type="submit" class="btn">変える</button>
    </form>`;
  el.querySelector('[data-back]').addEventListener('click', () => render(el));
  const form = el.querySelector('form');
  const error = form.querySelector('.form-error');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg =
      (!form.current.value && '今のパスワードを入れてください') ||
      validatePassword(form.next.value) ||
      (form.next.value !== form.next2.value && '新しいパスワードが一致しません') ||
      null;
    error.textContent = msg || '';
    if (msg) return;
    const btn = form.querySelector('button[type="submit"]');
    form.querySelectorAll('input, button').forEach((x) => { x.disabled = true; });
    btn.textContent = '変えています…';
    try {
      await vault.changePassword(form.current.value, form.next.value);
      render(el);
      toast('パスワードを変えました');
    } catch (err) {
      error.textContent = err.message;
      form.querySelectorAll('input, button').forEach((x) => { x.disabled = false; });
      btn.textContent = '変える';
    }
  });
}
