// 記録を書く画面(全画面で下から出る)。メモ・行きたい・予定の3種類
//   ・書いている間は自動で下書きを保存(暗号化)。ロックされても、開き直すと続きから書ける
//   ・閉じた時・消した時は「元に戻す」を数秒出す
import * as vault from './vault.js';
import { CATEGORIES, DEFAULT_CATEGORY, buildMemo } from './memos.js';
import { WANT_TYPES, buildWant } from './wants.js';
import { buildPlan } from './plans.js';
import { todayISO } from './dates.js';
import { getPrefs, setPrefs } from './prefs.js';
import { icon } from './icons.js';
import { esc, toast, debounce } from './util.js';

const el = document.getElementById('editor');
let state = null; // { target, editingId, draftId, fields, dirty }
let queue = Promise.resolve(); // 下書きの保存・削除を順番に行う

const changed = () => document.dispatchEvent(new Event('data-changed'));
const newId = () => crypto.randomUUID();
const enqueue = (fn) => (queue = queue.then(fn).catch(() => {}));
const checked = (b) => (b ? 'checked' : '');
const filled = (...xs) => xs.some((x) => x && String(x).trim());

function field(label, inner, attrs = '') {
  return `<label class="field" ${attrs}><span class="field-label">${label}</span>${inner}</label>`;
}
function chips(name, options, value, legend) {
  return `
    <fieldset class="chips">
      <legend class="field-label">${legend}</legend>
      ${options
        .map((o) => `<label class="chip"><input type="radio" name="${name}" value="${o.id}" ${checked(o.id === value)}><span>${o.label}</span></label>`)
        .join('')}
    </fieldset>`;
}

function detailItem(d) {
  return `<li data-detail="${esc(d)}"><span>${esc(d)}</span><button type="button" class="detail-del" aria-label="${esc(d)}を消す">${icon('close')}</button></li>`;
}

/* ---------- 3種類の書き方 ---------- */

const FORMS = {
  memo: {
    title: (editing) => (editing ? 'メモを直す' : 'メモ'),
    defaults: () => ({
      text: '', details: [], detailDraft: '', category: getPrefs().lastCategory || DEFAULT_CATEGORY, answer: '', date: todayISO(), pinned: false,
    }),
    fromRecord: (r) => ({
      text: r.text, details: [...(r.details || [])], detailDraft: '', category: r.category, answer: r.answer || '', date: r.date, pinned: !!r.pinned,
    }),
    hasContent: (f) => filled(f.text, f.answer, f.detailDraft) || (f.details || []).length > 0,
    html: (f) => {
      const cat = CATEGORIES.find((c) => c.id === f.category) || CATEGORIES[0];
      return `
        ${field('内容', `<textarea name="text" rows="3" data-main placeholder="${esc(cat.ex)}">${esc(f.text)}</textarea>`)}
        <div class="details-field">
          <span class="field-label">くわしく(任意。例：寿司なら好きなネタ)</span>
          <ul class="details-list" data-details>${(f.details || []).map(detailItem).join('')}</ul>
          <div class="detail-add">
            <input type="text" name="detailDraft" value="${esc(f.detailDraft || '')}" placeholder="例：サーモン" autocomplete="off" enterkeyhint="done">
            <button type="button" class="btn btn-outline btn-small" data-add-detail>足す</button>
          </div>
        </div>
        ${chips('category', CATEGORIES, f.category, 'カテゴリ')}
        ${field('答え(聞けたら書く。書くと「聞けた」になります)', `<textarea name="answer" rows="2">${esc(f.answer)}</textarea>`, `data-answer ${f.category === 'ask' ? '' : 'hidden'}`)}
        ${field('メモした日', `<input type="date" name="date" value="${esc(f.date)}" max="${todayISO()}">`, 'class="field field-date"')}
        <label class="check"><input type="checkbox" name="pinned" ${checked(f.pinned)}><span>ピン留め(アレルギーなど、忘れてはいけないこと)</span></label>`;
    },
    read: (form) => ({
      text: form.text.value,
      details: [...form.querySelectorAll('[data-detail]')].map((li) => li.dataset.detail),
      detailDraft: form.detailDraft.value,
      category: form.category.value || DEFAULT_CATEGORY,
      answer: form.answer.value,
      date: form.date.value || todayISO(),
      pinned: form.pinned.checked,
    }),
    update: (root, f) => {
      const cat = CATEGORIES.find((c) => c.id === f.category);
      root.querySelector('[data-main]').placeholder = cat.ex;
      root.querySelector('[data-answer]').hidden = f.category !== 'ask';
    },
    // 「足す」ボタン・Enterで1つずつ足す、× で消す
    wire: (root, notify) => {
      const list = root.querySelector('[data-details]');
      const input = root.querySelector('[name=detailDraft]');
      const add = () => {
        const v = input.value.trim();
        const have = [...list.querySelectorAll('[data-detail]')].map((li) => li.dataset.detail);
        if (v && !have.includes(v)) list.insertAdjacentHTML('beforeend', detailItem(v));
        input.value = '';
        input.focus();
        notify();
      };
      root.querySelector('[data-add-detail]').addEventListener('click', add);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault(); // 日本語の変換中のEnterでは足さない
          add();
        }
      });
      list.addEventListener('click', (e) => {
        const del = e.target.closest('.detail-del');
        if (!del) return;
        del.closest('[data-detail]').remove();
        notify();
      });
    },
    build: (f, existing) => buildMemo(f, { existing }) || { error: '内容を書いてください' },
    afterSave: async (rec, isNew) => {
      if (isNew && getPrefs().lastCategory !== rec.category) await setPrefs({ lastCategory: rec.category });
    },
    deleteLabel: 'このメモを削除',
  },

  want: {
    title: (editing) => (editing ? '行きたいを直す' : '行きたい'),
    defaults: () => ({ name: '', type: 'place', heardDate: todayISO(), note: '', visited: false, visitedDate: todayISO() }),
    fromRecord: (r) => ({
      name: r.name, type: r.type, heardDate: r.heardDate, note: r.note || '', visited: !!r.visited, visitedDate: r.visitedDate || todayISO(),
    }),
    hasContent: (f) => filled(f.name, f.note),
    html: (f) => {
      const t = WANT_TYPES.find((x) => x.id === f.type) || WANT_TYPES[0];
      return `
        ${field('名前', `<input type="text" name="name" data-main value="${esc(f.name)}" placeholder="${esc(t.ex)}" autocomplete="off">`)}
        ${chips('type', WANT_TYPES, f.type, '種類')}
        ${field('メモ(任意)', `<textarea name="note" rows="3" placeholder="例：どこで聞いたか、予約がいるか">${esc(f.note)}</textarea>`)}
        ${field('聞いた日', `<input type="date" name="heardDate" value="${esc(f.heardDate)}" max="${todayISO()}">`, 'class="field field-date"')}
        <label class="check"><input type="checkbox" name="visited" ${checked(f.visited)}><span>行った</span></label>
        ${field('行った日', `<input type="date" name="visitedDate" value="${esc(f.visitedDate)}" max="${todayISO()}">`, `class="field field-date" data-visited ${f.visited ? '' : 'hidden'}`)}`;
    },
    read: (form) => ({
      name: form.name.value,
      type: form.type.value || 'place',
      note: form.note.value,
      heardDate: form.heardDate.value || todayISO(),
      visited: form.visited.checked,
      visitedDate: form.visitedDate.value || todayISO(),
    }),
    update: (root, f) => {
      root.querySelector('[data-main]').placeholder = (WANT_TYPES.find((x) => x.id === f.type) || WANT_TYPES[0]).ex;
      root.querySelector('[data-visited]').hidden = !f.visited;
    },
    build: (f, existing) => buildWant(f, { existing, today: todayISO() }),
    deleteLabel: 'リストから削除',
  },

  plan: {
    title: (editing) => (editing ? '予定を直す' : '予定'),
    defaults: (ctx) => ({ title: '', date: ctx.date || todayISO(), time: '', place: '', yearly: false }),
    fromRecord: (r) => ({ title: r.title, date: r.date, time: r.time || '', place: r.place || '', yearly: !!r.yearly }),
    hasContent: (f) => filled(f.title, f.place),
    html: (f) => `
      ${field('予定名', `<input type="text" name="title" data-main value="${esc(f.title)}" placeholder="例：映画／誕生日(毎年くり返すにする)" autocomplete="off">`)}
      ${field('日付', `<input type="date" name="date" value="${esc(f.date)}">`, 'class="field field-date"')}
      ${field('時間(任意)', `<input type="time" name="time" value="${esc(f.time)}">`, 'class="field field-date"')}
      ${field('場所(任意)', `<input type="text" name="place" value="${esc(f.place)}" autocomplete="off">`)}
      <label class="check"><input type="checkbox" name="yearly" ${checked(f.yearly)}><span>毎年くり返す(誕生日など)</span></label>`,
    read: (form) => ({
      title: form.title.value,
      date: form.date.value,
      time: form.time.value,
      place: form.place.value,
      yearly: form.yearly.checked,
    }),
    update: () => {},
    build: (f, existing) => buildPlan(f, { existing }),
    deleteLabel: 'この予定を削除',
  },
};

/* ---------- 下書き ---------- */

function draftRecord() {
  return {
    id: state.draftId,
    kind: 'draft',
    target: state.target,
    editingId: state.editingId,
    fields: state.fields,
    savedAt: Date.now(),
  };
}

const saveDraftSoon = debounce(() => {
  if (!state || !vault.isUnlocked()) return;
  const rec = draftRecord();
  if (!FORMS[rec.target].hasContent(rec.fields) && !rec.editingId) {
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

export function isOpen() {
  return !!state;
}

// record: 既存のものを直す / fields: 下書きなどから再開 / どちらもなし: 新しく書く(ctx.date で日付の初期値)
export function open(target, { record = null, fields = null, editingId = null, draftId = null, ctx = {} } = {}) {
  const form = FORMS[target];
  const f = fields || (record ? form.fromRecord(record) : form.defaults(ctx));
  const editId = record?.id || editingId || null;
  state = {
    target,
    editingId: editId && vault.get(editId) ? editId : null,
    draftId: draftId || newId(),
    fields: { ...f },
    dirty: !!fields && form.hasContent(f),
  };
  render();
}

export const openMemo = (opts = {}) => open('memo', { ...opts, record: opts.memo || opts.record || null });

function render() {
  const form = FORMS[state.target];
  el.innerHTML = `
    <div class="editor-head">
      <h2 id="editor-title">${form.title(!!state.editingId)}</h2>
      <button type="button" class="btn-quiet" data-close>閉じる</button>
      <button type="submit" form="editor-form" class="btn btn-small">保存</button>
    </div>
    <form id="editor-form" class="editor-body" novalidate>
      ${form.html(state.fields)}
      <p class="form-error" role="alert"></p>
      ${state.editingId ? `<button type="button" class="btn-quiet" data-delete>${icon('close')}${form.deleteLabel}</button>` : ''}
    </form>`;

  el.hidden = false;
  document.body.classList.add('editing');
  // 押したその流れで入力欄にカーソルを置く(iPhoneでキーボードを出すため、同期的に行う)
  const main = el.querySelector('[data-main]');
  if (!state.editingId) {
    main.focus({ preventScroll: true });
    main.setSelectionRange?.(main.value.length, main.value.length);
  }
  requestAnimationFrame(() => el.classList.add('open'));

  const f = el.querySelector('form');
  f.addEventListener('input', onInput);
  f.addEventListener('change', onInput);
  f.addEventListener('submit', onSave);
  el.querySelector('[data-close]').addEventListener('click', onClose);
  el.querySelector('[data-delete]')?.addEventListener('click', onDelete);
  form.wire?.(el, onInput);
}

function readFields() {
  return FORMS[state.target].read(el.querySelector('form'));
}

function onInput() {
  state.fields = readFields();
  state.dirty = true;
  FORMS[state.target].update(el, state.fields);
  saveDraftSoon();
}

/* ---------- 保存・閉じる・削除 ---------- */

async function onSave(e) {
  e.preventDefault();
  const form = FORMS[state.target];
  state.fields = readFields();
  const existing = state.editingId ? vault.get(state.editingId) : null;
  const rec = form.build(state.fields, existing);
  if (rec.error) {
    el.querySelector('.form-error').textContent = rec.error;
    el.querySelector('[data-main]').focus();
    return;
  }
  const { draftId } = state;
  el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  try {
    const saved = await vault.save(rec);
    if (form.afterSave) await form.afterSave(saved, !existing);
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
  const { target } = state;
  const worthKeeping = state.dirty && FORMS[target].hasContent(snapshot.fields);
  discardDraft(state.draftId);
  close();
  if (worthKeeping) {
    toast('書きかけを閉じました', { action: '元に戻す', onAction: () => open(target, snapshot) });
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
  if (FORMS[state.target].hasContent(state.fields) || state.editingId) vault.save(draftRecord()).catch(() => {});
  close();
});

// ロックを解除した直後: 下書きがあれば、その続きから開く
export function resumeDraft() {
  const drafts = vault.list('draft').sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  drafts.slice(1).forEach((d) => enqueue(() => vault.remove(d.id)));
  const d = drafts[0];
  if (!d || !FORMS[d.target || 'memo']) return false;
  open(d.target || 'memo', { fields: d.fields, editingId: d.editingId, draftId: d.id });
  toast('書きかけから再開しました');
  return true;
}
