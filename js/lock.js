// ロック画面と、初回のパスワード設定画面
import * as vault from './vault.js';
import { validatePassword } from './crypto.js';
import { icon } from './icons.js';
import { todayISO } from './dates.js';
import { renderRestore } from './backup-ui.js';

const el = document.getElementById('lock');
let countdown = null;

const FORGET_WARNING = `
  <div class="notice" role="note">
    ${icon('lock')}
    <div>
      <p>パスワードを忘れると、データは戻せません。</p>
      <p class="sub">データはこのスマホの中で暗号化されていて、誰にも(作った人にも)開けません。忘れない形で控えておいてください。</p>
    </div>
  </div>`;

function field(name, label, autocomplete) {
  return `
    <label class="field">
      <span class="field-label">${label}</span>
      <input type="password" name="${name}" autocomplete="${autocomplete}" autocapitalize="off" spellcheck="false" required>
    </label>`;
}

const SHOW_TOGGLE = `
  <label class="check">
    <input type="checkbox" data-show>
    <span>入力した文字を表示する</span>
  </label>`;

function wireShowToggle(root) {
  const cb = root.querySelector('[data-show]');
  if (!cb) return;
  cb.addEventListener('change', () => {
    root.querySelectorAll('input[type="password"], input[data-pw]').forEach((i) => {
      i.dataset.pw = '1';
      i.type = cb.checked ? 'text' : 'password';
    });
  });
}

function setBusy(form, busy, label) {
  const btn = form.querySelector('button[type="submit"]');
  form.querySelectorAll('input, button').forEach((x) => { x.disabled = busy; });
  if (label) btn.textContent = label;
}

/* ---------- 初回: パスワードを決める ---------- */

export function showSetup(onDone) {
  el.hidden = false;
  el.innerHTML = `
    <form class="lock-inner" novalidate>
      <h1>はじめに、パスワードを決めます</h1>
      <p class="sub">8文字以上。数字だけのものは使えません。</p>
      ${field('pw', 'パスワード', 'new-password')}
      ${field('pw2', 'もう一度', 'new-password')}
      ${SHOW_TOGGLE}
      ${FORGET_WARNING}
      <p class="form-error" role="alert"></p>
      <div class="actions">
        <button type="submit" class="btn">決めて始める</button>
        <button type="button" class="btn-quiet" data-restore>バックアップから戻す</button>
      </div>
    </form>`;
  const form = el.querySelector('form');
  const error = form.querySelector('.form-error');
  wireShowToggle(form);
  form.querySelector('[data-restore]').addEventListener('click', () =>
    showRestore({ replacing: false, onDone, onBack: () => showSetup(onDone) }),
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = form.pw.value;
    const msg = validatePassword(pw) || (pw !== form.pw2.value ? '2つのパスワードが一致しません' : null);
    error.textContent = msg || '';
    if (msg) return;
    setBusy(form, true, '準備しています…');
    try {
      await vault.setup(pw, [{ kind: 'settings', startDate: null, hiddenEvents: [], createdAt: todayISO() }]);
      hide();
      onDone();
    } catch (err) {
      error.textContent = `うまくいきませんでした(${err.message})`;
      setBusy(form, false, '決めて始める');
    }
  });
}

/* ---------- ロック画面 ---------- */

export function showLock(onUnlocked) {
  el.hidden = false;
  el.innerHTML = `
    <form class="lock-inner" novalidate>
      <h1>Ferris</h1>
      ${field('pw', 'パスワード', 'current-password')}
      ${SHOW_TOGGLE}
      <p class="form-error" role="alert"></p>
      <div class="actions">
        <button type="submit" class="btn">開く</button>
        <button type="button" class="btn-quiet" data-forgot>パスワードを忘れたとき</button>
      </div>
    </form>`;
  const form = el.querySelector('form');
  const error = form.querySelector('.form-error');
  wireShowToggle(form);
  form.querySelector('[data-forgot]').addEventListener('click', () => showForgot(onUnlocked));

  const waitFor = (until) => {
    clearInterval(countdown);
    const tick = () => {
      const s = Math.ceil((until - Date.now()) / 1000);
      if (s <= 0) {
        clearInterval(countdown);
        error.textContent = '';
        setBusy(form, false, '開く');
        form.pw.focus();
        return;
      }
      setBusy(form, true, '開く');
      error.textContent = `続けて間違えたので、あと${s}秒待ってください`;
    };
    tick();
    countdown = setInterval(tick, 1000);
  };

  vault.attempts().then((a) => {
    if (Date.now() < a.until) waitFor(a.until);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.pw.value) return;
    setBusy(form, true, '開いています…');
    try {
      const r = await vault.unlock(form.pw.value);
      if (r.ok) {
        hide();
        onUnlocked();
        return;
      }
      form.pw.value = '';
      if (r.waitUntil) return waitFor(r.waitUntil);
      error.textContent = `パスワードが違います(あと${r.remaining}回間違えると30秒待ちになります)`;
      setBusy(form, false, '開く');
      form.pw.focus();
    } catch (err) {
      error.textContent = `開けませんでした(${err.message})`;
      setBusy(form, false, '開く');
    }
  });
}

/* ---------- パスワードを忘れたとき ---------- */

function showForgot(onUnlocked) {
  clearInterval(countdown);
  const WORD = 'すべて消す';
  el.innerHTML = `
    <form class="lock-inner" novalidate>
      <h1>パスワードを忘れたとき</h1>
      <p>パスワードがないと、データは誰にも戻せません。</p>
      <p class="sub">最初からやり直す場合は、このスマホの中のデータをすべて消します。消したデータは戻りません。</p>
      <label class="field">
        <span class="field-label">消す場合は「${WORD}」と入力</span>
        <input type="text" name="word" autocomplete="off" autocapitalize="off" spellcheck="false">
      </label>
      <p class="form-error" role="alert"></p>
      <div class="actions">
        <button type="button" class="btn" data-back>戻る</button>
        <button type="submit" class="btn-quiet">すべて消して最初から</button>
      </div>
      <hr class="rule">
      <p>バックアップがあれば、バックアップした時のパスワードで戻せます。</p>
      <button type="button" class="btn-quiet" data-restore>バックアップから戻す</button>
    </form>`;
  const form = el.querySelector('form');
  form.querySelector('[data-back]').addEventListener('click', () => showLock(onUnlocked));
  form.querySelector('[data-restore]').addEventListener('click', () =>
    showRestore({ replacing: true, onDone: onUnlocked, onBack: () => showForgot(onUnlocked) }),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.word.value.trim() !== WORD) {
      form.querySelector('.form-error').textContent = `「${WORD}」と入力すると消せます`;
      return;
    }
    await vault.wipeAll();
    showSetup(onUnlocked);
  });
}

/* ---------- バックアップから戻す(ロック画面から) ---------- */

function showRestore({ replacing, onDone, onBack }) {
  clearInterval(countdown);
  el.innerHTML = `
    <div class="lock-inner">
      <button type="button" class="back" data-back>${icon('chevronL')}<span>戻る</span></button>
      <div data-area></div>
    </div>`;
  el.querySelector('[data-back]').addEventListener('click', onBack);
  renderRestore(el.querySelector('[data-area]'), {
    replacing,
    heading: 'h1',
    onDone: () => {
      hide();
      onDone();
    },
  });
}

export function hide() {
  clearInterval(countdown);
  el.hidden = true;
  el.innerHTML = '';
}
