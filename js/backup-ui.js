// バックアップの画面部品: 書き出す / バックアップから戻す
import * as vault from './vault.js';
import { backupFileName } from './backup.js';
import { todayISO, parseISO, formatJP } from './dates.js';
import { toast, isMobile } from './util.js';

// ファイルを選ぶ画面や共有の画面が開いている間は、裏に回ってもロックしない(操作が途中で切れないように)
function holdLock(ms = 60000) {
  document.dispatchEvent(new CustomEvent('suspend-lock', { detail: { ms } }));
}
// 選び終わった・やめた・共有が終わったら、すぐ元に戻す(ロックしない時間を残さない)
function releaseLock() {
  document.dispatchEvent(new Event('resume-lock'));
}

export function lastBackupLabel() {
  const d = vault.lastBackupDate();
  return d ? `${parseISO(d).y}年${formatJP(d)}` : 'まだしていません';
}

/* ---------- 書き出す ---------- */

export function renderExport(container, { onDone } = {}) {
  container.innerHTML = `
    <h1>バックアップ</h1>
    <p class="sub">最後のバックアップ：${lastBackupLabel()}</p>
    <p>データを暗号化したまま、1つのファイルに書き出します。開くには、書き出した時のパスワードが必要です。</p>
    <p class="sub">iPhoneでは共有の画面が開くので、「ファイルに保存」などを選んでください。ファイル名は日付だけです。</p>
    <p class="form-error" role="alert"></p>
    <button type="button" class="btn" data-export disabled>準備しています…</button>`;
  const btn = container.querySelector('[data-export]');
  const error = container.querySelector('.form-error');

  // 共有の画面は「押した瞬間」に開く必要があるので、ファイルは先に作っておく
  const today = todayISO();
  let file = null;
  vault
    .exportBackup(today)
    .then((text) => {
      file = new File([text], backupFileName(today), { type: 'application/json' });
      btn.disabled = false;
      btn.textContent = '書き出す';
    })
    .catch((err) => {
      error.textContent = `準備できませんでした(${err.message})`;
    });

  btn.addEventListener('click', async () => {
    if (!file) return;
    error.textContent = '';
    holdLock();
    try {
      if (isMobile() && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
    } catch (err) {
      releaseLock();
      if (err && err.name === 'AbortError') {
        toast('書き出しをやめました');
        return;
      }
      error.textContent = `書き出せませんでした(${err.message})`;
      return;
    }
    releaseLock();
    if (vault.isUnlocked()) await vault.markBackedUp(today);
    toast('書き出しました');
    onDone?.();
  });
}

/* ---------- バックアップから戻す ---------- */

// replacing: 今あるデータを置き換える場合 true(注意を出す)
export function renderRestore(container, { replacing = false, onDone, heading = 'h2' } = {}) {
  container.innerHTML = `
    <${heading}>バックアップから戻す</${heading}>
    <p class="sub">${replacing ? '今このスマホにあるデータは消えて、バックアップの中身に置き換わります。' : ''}パスワードは、バックアップした時のものになります。</p>
    <label class="btn btn-outline file-pick">
      <input type="file" accept=".json,application/json" data-file>
      <span>ファイルを選ぶ</span>
    </label>
    <p class="sub" data-file-name></p>
    <form class="form" data-restore-form novalidate hidden>
      <label class="field">
        <span class="field-label">バックアップした時のパスワード</span>
        <input type="password" name="pw" autocomplete="current-password" autocapitalize="off" spellcheck="false">
      </label>
      <p class="form-error" role="alert"></p>
      <button type="submit" class="btn">${replacing ? '置き換えて戻す' : '戻す'}</button>
    </form>`;

  const input = container.querySelector('[data-file]');
  const form = container.querySelector('[data-restore-form]');
  const error = form.querySelector('.form-error');
  const nameEl = container.querySelector('[data-file-name]');
  let text = null;

  container.querySelector('.file-pick').addEventListener('click', () => holdLock());
  input.addEventListener('cancel', releaseLock);
  input.addEventListener('change', async () => {
    releaseLock();
    const f = input.files && input.files[0];
    if (!f) return;
    text = await f.text();
    nameEl.textContent = `選んだファイル：${f.name}`;
    form.hidden = false;
    error.textContent = '';
    form.pw.focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!text || !form.pw.value) return;
    const btn = form.querySelector('button[type="submit"]');
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = '戻しています…';
    try {
      await vault.restoreBackup(text, form.pw.value);
      toast('バックアップから戻しました');
      onDone?.();
    } catch (err) {
      error.textContent = err.message;
      btn.disabled = false;
      btn.textContent = label;
    }
  });
}
