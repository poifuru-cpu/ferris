// メモ画面。上部のタブで「メモ」「行きたい」を切り替える(第2版でプロフィール・プレゼントが増える)
import * as vault from '../vault.js';
import { CATEGORIES, categoryLabel, timeline, isAnswered } from '../memos.js';
import { todayISO, parseISO, formatJP } from '../dates.js';
import { openMemo, open as openEditor } from '../editor.js';
import { WANT_TYPES, wantTypeLabel, wantList, markVisited } from '../wants.js';
import { icon } from '../icons.js';
import { esc, toast } from '../util.js';

const tabs = [
  { id: 'memo', label: 'メモ' },
  { id: 'want', label: '行きたい' },
];

let current = 'memo';
let filter = null; // カテゴリの絞り込み(null = すべて)
let wantFilter = null; // 場所・プランの絞り込み

// ＋から「行きたい」を保存した後などに、どちらのタブを見せるか切り替える
export function setSub(id) {
  current = id;
}

// 今年なら「11月29日」、それ以外は「2025年11月29日」
export function shortDate(iso) {
  const { y } = parseISO(iso);
  const base = formatJP(iso, { withWeekday: false });
  return y === parseISO(todayISO()).y ? base : `${y}年${base}`;
}

// 1件分(Xのタイムラインのように、上に小さく種類と日付、下に本文)
export function memoItem(m) {
  let answer = '';
  if (m.category === 'ask') {
    answer = isAnswered(m)
      ? `<p class="post-answer"><span class="tag">聞けた</span>${esc(m.answer)}</p>`
      : '<p class="post-answer sub">まだ聞けていない</p>';
  }
  return `
    <li>
      <button type="button" class="post" data-memo="${esc(m.id)}">
        <span class="post-meta">
          <span>${categoryLabel(m.category)}</span>
          <span>${shortDate(m.date)}</span>
          ${m.pinned ? `<span class="pin" aria-label="ピン留め">${icon('pin')}</span>` : ''}
        </span>
        <span class="post-text">${esc(m.text)}</span>
        ${m.details && m.details.length ? `<span class="post-details">${m.details.map((d) => `<span>${esc(d)}</span>`).join('')}</span>` : ''}
        ${answer}
      </button>
    </li>`;
}

export function wireMemoItems(root) {
  root.querySelectorAll('[data-memo]').forEach((b) =>
    b.addEventListener('click', () => {
      const memo = vault.get(b.dataset.memo);
      if (memo) openMemo({ memo });
    }),
  );
}

function memoPanel() {
  const all = vault.list('memo');
  const { pinned, rest } = timeline(all, filter);
  const cat = CATEGORIES.find((c) => c.id === filter);

  const chips = `
    <div class="filter" role="group" aria-label="カテゴリで絞り込む">
      <button type="button" data-filter="" aria-pressed="${filter === null}">すべて</button>
      ${CATEGORIES.map((c) => `<button type="button" data-filter="${c.id}" aria-pressed="${filter === c.id}">${c.label}</button>`).join('')}
    </div>`;

  if (!pinned.length && !rest.length) {
    return `
      ${all.length ? chips : ''}
      <div class="empty">
        <p>${cat ? `「${cat.label}」のメモはまだありません。` : '知ったこと・言われて嬉しかった一言を残しておく場所です。右下の＋から書けます。'}</p>
        <p class="ex">${cat ? cat.ex : '例：好き … 甘すぎないチョコ／苦手 … 人混み／聞きたいこと … 小さい頃の夢'}</p>
      </div>`;
  }

  return `
    ${chips}
    ${pinned.length ? `<h2 class="list-head">ピン留め</h2><ul class="posts">${pinned.map(memoItem).join('')}</ul>` : ''}
    ${pinned.length && rest.length ? '<h2 class="list-head">すべてのメモ</h2>' : ''}
    ${rest.length ? `<ul class="posts">${rest.map(memoItem).join('')}</ul>` : ''}`;
}

function wantItem(w) {
  const when = w.visited ? `行った ${shortDate(w.visitedDate)}` : `聞いた日 ${shortDate(w.heardDate)}`;
  return `
    <li class="want${w.visited ? ' is-done' : ''}">
      <button type="button" class="post" data-want="${esc(w.id)}">
        <span class="post-meta"><span>${wantTypeLabel(w.type)}</span><span>${when}</span></span>
        <span class="post-text">${esc(w.name)}</span>
        ${w.note ? `<span class="post-note">${esc(w.note)}</span>` : ''}
      </button>
      ${w.visited ? '' : `<button type="button" class="went" data-went="${esc(w.id)}">行った</button>`}
    </li>`;
}

function wantPanel() {
  const all = vault.list('want');
  const { todo, done } = wantList(all, wantFilter);
  const chipsHtml = `
    <div class="filter" role="group" aria-label="種類で絞り込む">
      <button type="button" data-wfilter="" aria-pressed="${wantFilter === null}">すべて</button>
      ${WANT_TYPES.map((t) => `<button type="button" data-wfilter="${t.id}" aria-pressed="${wantFilter === t.id}">${t.label}</button>`).join('')}
    </div>`;

  if (!todo.length && !done.length) {
    return `
      ${all.length ? chipsHtml : ''}
      <div class="empty">
        <p>行きたい場所やデートの案をためておく場所です。右下の＋から書けます。</p>
        <p class="ex">例：場所 … 海の見えるカフェ／プラン … 夜景を見てから屋台でごはん</p>
      </div>`;
  }
  return `
    ${chipsHtml}
    ${todo.length ? `<ul class="posts">${todo.map(wantItem).join('')}</ul>` : '<div class="empty"><p>行きたいところは全部行けました。</p></div>'}
    ${done.length ? `<h2 class="list-head">行った(${done.length})</h2><ul class="posts">${done.map(wantItem).join('')}</ul>` : ''}`;
}

function wireWants(el) {
  el.querySelectorAll('[data-want]').forEach((b) =>
    b.addEventListener('click', () => {
      const w = vault.get(b.dataset.want);
      if (w) openEditor('want', { record: w });
    }),
  );
  el.querySelectorAll('[data-went]').forEach((b) =>
    b.addEventListener('click', async () => {
      const before = vault.get(b.dataset.went);
      if (!before) return;
      const after = await vault.save(markVisited(before, todayISO()));
      document.dispatchEvent(new Event('data-changed'));
      toast(`行ったにしました(${shortDate(after.visitedDate)})`, {
        action: '元に戻す',
        onAction: async () => {
          await vault.save(before);
          document.dispatchEvent(new Event('data-changed'));
        },
      });
    }),
  );
  el.querySelectorAll('[data-wfilter]').forEach((b) =>
    b.addEventListener('click', () => {
      wantFilter = b.dataset.wfilter || null;
      render(el);
    }),
  );
}

export function render(el) {
  el.innerHTML = `
    <div class="page-head"><h1>メモ</h1></div>
    <div class="subtabs" role="tablist">
      ${tabs
        .map((x) => `<button type="button" role="tab" data-sub="${x.id}" aria-selected="${x.id === current}">${x.label}</button>`)
        .join('')}
    </div>
    <div role="tabpanel">${current === 'memo' ? memoPanel() : wantPanel()}</div>`;

  el.querySelectorAll('[data-sub]').forEach((b) =>
    b.addEventListener('click', () => {
      current = b.dataset.sub;
      render(el);
    }),
  );
  el.querySelectorAll('[data-filter]').forEach((b) =>
    b.addEventListener('click', () => {
      filter = b.dataset.filter || null;
      render(el);
    }),
  );
  wireMemoItems(el);
  wireWants(el);
}
