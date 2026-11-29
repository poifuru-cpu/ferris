// メモ画面。上部のタブで「メモ」「行きたい」を切り替える(第2版でプロフィール・プレゼントが増える)
import * as vault from '../vault.js';
import { CATEGORIES, categoryLabel, timeline, isAnswered } from '../memos.js';
import { todayISO, parseISO, formatJP } from '../dates.js';
import { openMemo } from '../editor.js';
import { icon } from '../icons.js';
import { esc } from '../util.js';

const tabs = [
  { id: 'memo', label: 'メモ' },
  { id: 'want', label: '行きたい' },
];

let current = 'memo';
let filter = null; // カテゴリの絞り込み(null = すべて)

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

function wantPanel() {
  return `
    <div class="empty">
      <p>行きたい場所やデートの案をためておく場所です。(ステップ5で作ります)</p>
      <p class="ex">例：場所 … 海の見えるカフェ／プラン … 夜景を見てから屋台でごはん</p>
    </div>`;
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
}
