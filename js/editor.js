// 記録を書く画面(全画面で下から出る)。今はメモだけ。行きたい・予定はステップ5で足す
//   ・書いている間は自動で下書きを保存(暗号化)。ロックされても、開き直すと続きから書ける
//   ・閉じた時・消した時は「元に戻す」を数秒出す
import * as vault from './vault.js';
import { CATEGORIES, DEFAULT_CATEGORY, buildMemo } from './memos.js';
import { todayISO } from './dates.js';
import { getPrefs, setPrefs } from './prefs.js';
import { icon } from './icons.js';
import { esc, toast, debounce } from './util.js';

const el = document.getElementById('editor');
let state = null; // { editingId, draftId, fields, dirty }
let queue = Promise.resolve(); // 下書きの保存・削除を順番に行う

const changed = () => document.dispatchEvent(new Event('data-changed'));
const newId = () => crypto.randomUUID();
const enqueue = (fn) => (queue = queue.then(fn).catch(() => {}));

export function isOpen() {
  return !!state;
}

function hasContent(f) {
  return !!((f.text && f.text.trim()) || (f.answer && f.answer.trim()));
}

function draftRecord() {
  return {
    id: state.draftId,
    kind: 'draft',
    target: 'memo',
    editingId: state.editingId,
    fields: state.fields,
    savedAt: Date.now(),
  };
}

const saveDraftSoon = debounce(() => {
  if (!state || !vault.isUnlocked()) return;
  const rec = draftRecord();
  if (!hasContent(rec.fields) && !rec.editingId) {
    enqueue(() => vault.remove(rec.id));
    return;
  }
  enqueue(() => vault.save(rec));
}, 400);

function discardDraft(draftId) {
  saveDraftSoon.cancel();
  enqueue(() => (vault.isUnlocked() ? vault.remove(draftId) : null));
}

/* ---------- 開く ---------- */

// memo: 既存のメモを直す / fields: 下書きなどから再開 / なし: 新しく書く
export function openMemo({ memo = null, fields = null, editingId = null, draftId = null } = {}) {
  const prefs = getPrefs();
  const f =
    fields ||
    (memo
      ? { text: memo.text, category: memo.category, answer: memo.answer || '', date: memo.date, pinned: !!memo.pinned }
      : { text: '', category: prefs.lastCategory || DEFAULT_CATEGORY, answer: '', date: todayISO(), pinned: false });
  const editId = memo?.id || editingId || null;
  state = { editingId: editId && vault.get(editId) ? editId : null, draftId: draftId || newId(), fields: { ...f }, dirty: !!fields && hasContent(f) };
  render();
}

function render() {
  const f = state.fields;
  const cat = CATEGORIES.find((c) => c.id === f.category) || CATEGORIES[0];
  el.innerHTML = `
    <div class="editor-head">
      <h2 id="editor-title">${state.editingId ? 'メモを直す' : 'メモ'}</h2>
      <button type="button" class="btn-quiet" data-close>閉じる</button>
      <button type="submit" form="editor-form" class="btn btn-small">保存</button>
    </div>
    <form id="editor-form" class="editor-body" novalidate>
      <label class="field">
        <span class="field-label">内容</span>
        <textarea name="text" rows="4" placeholder="${esc(cat.ex)}">${esc(f.text)}</textarea>
      </label>
      <fieldset class="chips">
        <legend class="field-label">カテゴリ</legend>
        ${CATEGORIES.map(
          (c) => `
          <label class="chip">
            <input type="radio" name="category" value="${c.id}" ${c.id === f.category ? 'checked' : ''}>
            <span>${c.label}</span>
          </label>`,
        ).join('')}
      </fieldset>
      <label class="field" data-answer ${f.category === 'ask' ? '' : 'hidden'}>
        <span class="field-label">答え(聞けたら書く。書くと「聞けた」になります)</span>
        <textarea name="answer" rows="2">${esc(f.answer)}</textarea>
      </label>
      <label class="field field-date">
        <span class="field-label">メモした日</span>
        <input type="date" name="date" value="${esc(f.date)}" max="${todayISO()}">
      </label>
      <label class="check">
        <input type="checkbox" name="pinned" ${f.pinned ? 'checked' : ''}>
        <span>ピン留め(アレルギーなど、忘れてはいけないこと)</span>
      </label>
      <p class="form-error" role="alert"></p>
      ${state.editingId ? `<button type="button" class="btn-quiet" data-delete>${icon('close')}このメモを削除</button>` : ''}
    </form>`;

  el.hidden = false;
  document.body.classList.add('editing');
  // 「メモ」を押したその流れで入力欄にカーソルを置く(iPhoneでキーボードを出すため、同期的に行う)
  const ta = el.querySelector('textarea[name=text]');
  if (!state.editingId) {
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  requestAnimationFrame(() => el.classList.add('open'));

  const form = el.querySelector('form');
  form.addEventListener('input', onInput);
  form.addEventListener('change', onInput);
  form.addEventListener('submit', onSave);
  el.querySelector('[data-close]').addEventListener('click', onClose);
  el.querySelector('[data-delete]')?.addEventListener('click', onDelete);
}

function readFields() {
  const form = el.querySelector('form');
  return {
    text: form.text.value,
    category: form.category.value || DEFAULT_CATEGORY,
    answer: form.answer.value,
    date: form.date.value || todayISO(),
    pinned: form.pinned.checked,
  };
}

function onInput() {
  const before = state.fields.category;
  state.fields = readFields();
  state.dirty = true;
  if (state.fields.category !== before) {
    const cat = CATEGORIES.find((c) => c.id === state.fields.category);
    el.querySelector('textarea[name=text]').placeholder = cat.ex;
    el.querySelector('[data-answer]').hidden = state.fields.category !== 'ask';
  }
  saveDraftSoon();
}

/* ---------- 保存・閉じる・削除 ---------- */

async function onSave(e) {
  e.preventDefault();
  state.fields = readFields();
  const existing = state.editingId ? vault.get(state.editingId) : null;
  const memo = buildMemo(state.fields, { existing });
  if (!memo) {
    el.querySelector('.form-error').textContent = '内容を書いてください';
    el.querySelector('textarea[name=text]').focus();
    return;
  }
  const { draftId } = state;
  const isNew = !existing;
  el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  try {
    await vault.save(memo);
    if (isNew && getPrefs().lastCategory !== memo.category) await setPrefs({ lastCategory: memo.category });
    discardDraft(draftId);
    close();
    toast('保存しました');
    changed();
  } catch (err) {
    el.querySelector('.form-error').textContent = `保存できませんでした(${err.message})`;
    el.querySelectorAll('button').forEach((b) => { b.disabled = false; });
  }
}

function onClose() {
  const snapshot = { fields: readFields(), editingId: state.editingId };
  const worthKeeping = state.dirty && hasContent(snapshot.fields);
  discardDraft(state.draftId);
  close();
  if (worthKeeping) {
    toast('書きかけを閉じました', { action: '元に戻す', onAction: () => openMemo(snapshot) });
  }
}

async function onDelete() {
  const id = state.editingId;
  discardDraft(state.draftId);
  close();
  const old = await vault.remove(id);
  changed();
  toast('削除しました', {
    action: '元に戻す',
    onAction: async () => {
      await vault.save(old);
      changed();
    },
  });
}

function close() {
  state = null;
  el.classList.remove('open');
  document.body.classList.remove('editing');
  el.innerHTML = '';
  el.hidden = true;
}

/* ---------- ロックとの関係 ---------- */

// ロックされる直前: 書きかけをその場で保存してから、画面から消す(鍵が消える前に暗号化を始める)
vault.beforeLock(() => {
  if (!state) return;
  saveDraftSoon.cancel();
  state.fields = readFields();
  if (hasContent(state.fields) || state.editingId) vault.save(draftRecord()).catch(() => {});
  close();
});

// ロックを解除した直後: 下書きがあれば、その続きから開く
export function resumeDraft() {
  const drafts = vault.list('draft').sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  drafts.slice(1).forEach((d) => enqueue(() => vault.remove(d.id)));
  const d = drafts[0];
  if (!d) return false;
  openMemo({ fields: d.fields, editingId: d.editingId, draftId: d.id });
  toast('書きかけから再開しました');
  return true;
}
