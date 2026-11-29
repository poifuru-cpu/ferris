import { icon } from '../icons.js';
import { APP_VERSION } from '../version.js';
import { toast, offlineReady } from '../util.js';
import * as vault from '../vault.js';
import { validatePassword } from '../crypto.js';
import { getPrefs, setPrefs } from '../prefs.js';
import { todayISO, parseISO, formatJP } from '../dates.js';
import { BUILTIN_EVENTS } from '../events.js';
import { renderExport, renderRestore, lastBackupLabel } from '../backup-ui.js';

const rows = [
  { id: 'start', label: '付き合った日' },
  { id: 'password', label: 'パスワード変更' },
  { id: 'backup', label: 'バックアップ' },
  { id: 'events', label: '行事の表示切り替え' },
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

function fullDate(iso) {
  return `${parseISO(iso).y}年${formatJP(iso)}`;
}

function rowValue(r) {
  if (r.id === 'start') {
    const s = getPrefs().startDate;
    return s ? fullDate(s) : '未設定';
  }
  if (r.id === 'backup') return lastBackupLabel();
  if (r.id === 'events') {
    const hidden = (getPrefs().hiddenEvents || []).length;
    return hidden ? `${hidden}つ非表示` : 'すべて表示';
  }
  return '';
}

// 設定の中の画面は「#settings/start」のような形で開く(戻るボタンも効く)
export function render(el, sub) {
  if (sub === 'start') return renderStart(el);
  if (sub === 'password') return renderPassword(el);
  if (sub === 'events') return renderEvents(el);
  if (sub === 'backup') return renderBackup(el);

  el.innerHTML = `
    <div class="page-head"><h1>設定</h1></div>
    <ul class="list">
      ${rows
        .map(
          (r) => `
        <li>
          <button type="button" class="row" data-row="${r.id}">
            <span>${r.label}</span>
            <span class="v">${rowValue(r)}${icon('chevronR')}</span>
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
      if (b.dataset.row === 'lock') return document.dispatchEvent(new Event('request-lock'));
      location.hash = `settings/${b.dataset.row}`;
    }),
  );
  updateOfflineStatus();
}

const BACK = `
  <div class="page-head">
    <a class="back" href="#settings">${icon('chevronL')}<span>設定</span></a>
  </div>`;

/* ---------- 付き合った日 ---------- */

function renderStart(el) {
  const today = todayISO();
  const current = getPrefs().startDate || '';
  el.innerHTML = `
    ${BACK}
    <form class="form" novalidate>
      <h1>付き合った日</h1>
      <label class="field">
        <span class="field-label">この日を「1日目」として数えます</span>
        <input type="date" name="start" value="${current}" max="${today}" required>
      </label>
      <p class="sub" data-preview></p>
      <p class="form-error" role="alert"></p>
      <button type="submit" class="btn">保存</button>
    </form>`;
  const form = el.querySelector('form');
  const preview = form.querySelector('[data-preview]');
  const error = form.querySelector('.form-error');
  const showPreview = () => {
    const v = form.start.value;
    preview.textContent = /^\d{4}-\d{2}-\d{2}$/.test(v) ? fullDate(v) : '';
  };
  form.start.addEventListener('input', showPreview);
  form.start.addEventListener('change', showPreview);
  showPreview();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = form.start.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      error.textContent = '日付を選んでください';
      return;
    }
    if (v > today) {
      error.textContent = '今日より後の日は選べません';
      return;
    }
    form.querySelector('button[type="submit"]').disabled = true;
    try {
      await setPrefs({ startDate: v });
      toast('保存しました');
      location.hash = 'home';
    } catch (err) {
      error.textContent = `保存できませんでした(${err.message})`;
      form.querySelector('button[type="submit"]').disabled = false;
    }
  });
}

/* ---------- バックアップ ---------- */

function renderBackup(el) {
  el.innerHTML = `
    ${BACK}
    <div class="form" data-export-area></div>
    <hr class="rule section-rule">
    <div class="form" data-restore-area></div>`;
  renderExport(el.querySelector('[data-export-area]'), {
    onDone: () => {
      const p = el.querySelector('[data-export-area] .sub');
      if (p) p.textContent = `最後のバックアップ：${lastBackupLabel()}`;
    },
  });
  renderRestore(el.querySelector('[data-restore-area]'), {
    replacing: true,
    onDone: () => {
      location.hash = 'home';
      document.dispatchEvent(new Event('data-changed'));
    },
  });
}

/* ---------- 行事の表示切り替え ---------- */

function renderEvents(el) {
  const hidden = getPrefs().hiddenEvents || [];
  el.innerHTML = `
    ${BACK}
    <div class="form">
      <h1>行事の表示切り替え</h1>
      <p class="sub">チェックを外した行事は、カレンダーとホームに出なくなります。</p>
      <ul class="list">
        ${BUILTIN_EVENTS.map(
          (e) => `
          <li>
            <label class="row check">
              <input type="checkbox" data-event="${e.id}" ${hidden.includes(e.id) ? '' : 'checked'}>
              <span>${e.name}</span>
              <span class="v">${e.month}月${e.day}日</span>
            </label>
          </li>`,
        ).join('')}
      </ul>
      <p class="sub">誕生日などは、＋の「予定」で「毎年くり返す」にして入れてください。</p>
    </div>`;
  el.querySelectorAll('[data-event]').forEach((cb) =>
    cb.addEventListener('change', async () => {
      const next = BUILTIN_EVENTS.filter((e) => !el.querySelector(`[data-event="${e.id}"]`).checked).map((e) => e.id);
      await setPrefs({ hiddenEvents: next });
    }),
  );
}

/* ---------- パスワード変更 ---------- */

function renderPassword(el) {
  const field = (name, label, ac) => `
    <label class="field">
      <span class="field-label">${label}</span>
      <input type="password" name="${name}" autocomplete="${ac}" autocapitalize="off" spellcheck="false" required>
    </label>`;
  el.innerHTML = `
    ${BACK}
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
      toast('パスワードを変えました');
      location.hash = 'settings';
    } catch (err) {
      error.textContent = err.message;
      form.querySelectorAll('input, button').forEach((x) => { x.disabled = false; });
      btn.textContent = '変える';
    }
  });
}
