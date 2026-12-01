import { todayISO, parseISO, toISO, daysInMonth, weekday, weekdayLabels, formatJP } from '../dates.js';
import { monthOccurrences } from '../plans.js';
import { getPrefs } from '../prefs.js';
import * as vault from '../vault.js';
import { open as openEditor } from '../editor.js';
import { icon } from '../icons.js';
import { esc } from '../util.js';
import { setMet, unsetMet } from '../meet-actions.js';

// 表示中の月と選んだ日は、タブを切り替えても覚えておく
const state = { y: null, m: null, selected: null };

// ＋から「予定」を開いた時、カレンダーで選んでいる日を初期値にするため
export function selectedDate() {
  return state.selected;
}

export function render(el) {
  const today = todayISO();
  if (!state.y) {
    const t = parseISO(today);
    state.y = t.y;
    state.m = t.m;
    state.selected = today;
  }
  draw(el, today);
}

function occurrenceOpts() {
  const prefs = getPrefs();
  return { plans: vault.list('plan'), startDate: prefs.startDate, hidden: prefs.hiddenEvents || [] };
}

function detailItem(o) {
  const sub =
    o.kind === 'builtin' ? '行事' : o.kind === 'anniv' ? o.note : [o.place, o.yearly ? '毎年' : ''].filter(Boolean).join('・');
  const inner = `
    <span class="ev-time">${o.time ? esc(o.time) : ''}</span>
    <span class="ev-body">
      <span>${esc(o.title)}</span>
      ${sub ? `<span class="sub">${esc(sub)}</span>` : ''}
    </span>`;
  return o.kind === 'plan'
    ? `<li><button type="button" class="ev" data-plan="${esc(o.id)}">${inner}</button></li>`
    : `<li><div class="ev">${inner}</div></li>`;
}

function draw(el, today) {
  const { y, m } = state;
  const first = weekday(y, m, 1);
  const total = daysInMonth(y, m);
  const occ = monthOccurrences(y, m, occurrenceOpts());
  const marked = new Map();
  for (const o of occ) marked.set(o.date, (marked.get(o.date) || 0) + 1);
  const met = new Set(vault.list('meet').map((r) => r.date));

  const cells = [];
  for (let i = 0; i < first; i++) cells.push('<span class="blank"></span>');
  for (let d = 1; d <= total; d++) {
    const iso = toISO(y, m, d);
    const cls = [iso === today ? 'today' : '', marked.has(iso) ? 'has-ev' : '', met.has(iso) ? 'met' : ''].filter(Boolean).join(' ');
    const n = marked.get(iso);
    const label = `${formatJP(iso)}${met.has(iso) ? '、会った日' : ''}${n ? `、予定${n}件` : ''}`;
    cells.push(
      `<button type="button" ${cls ? `class="${cls}"` : ''} data-date="${iso}" aria-pressed="${iso === state.selected}" aria-label="${label}">${d}</button>`,
    );
  }

  // 会った日: 今日までの日だけ付けられる
  let meetLine = '';
  if (met.has(state.selected)) {
    meetLine = `<p class="meet-row is-done">${icon('check')}<span>会った日</span><button type="button" class="btn-quiet" data-unmeet>外す</button></p>`;
  } else if (state.selected <= today) {
    meetLine = `<button type="button" class="btn-quiet add-plan" data-meet>${icon('check')}この日に会った</button>`;
  }

  const dayItems = occ.filter((o) => o.date === state.selected);

  el.innerHTML = `
    <div class="page-head">
      <h1>${y}年${m}月</h1>
      <div class="month-nav">
        <button type="button" data-move="-1" aria-label="前の月">${icon('chevronL')}</button>
        <button type="button" data-move="1" aria-label="次の月">${icon('chevronR')}</button>
      </div>
    </div>
    <div class="cal">
      ${weekdayLabels().map((w) => `<span class="wd">${w}</span>`).join('')}
      ${cells.join('')}
    </div>
    <section class="day-detail">
      <h2>${formatJP(state.selected)}</h2>
      ${
        dayItems.length
          ? `<ul class="events">${dayItems.map(detailItem).join('')}</ul>`
          : `<div class="empty">
               <p>この日の予定はまだありません。</p>
               <p class="ex">例：19時 駅前で待ち合わせ／映画を観る</p>
             </div>`
      }
      <div class="day-actions">
        <button type="button" class="btn-quiet add-plan" data-add>${icon('plus')}この日に予定を入れる</button>
        ${meetLine}
      </div>
    </section>`;
  el.querySelector('[data-meet]')?.addEventListener('click', () => setMet(state.selected));
  el.querySelector('[data-unmeet]')?.addEventListener('click', () => unsetMet(state.selected));

  el.querySelectorAll('[data-move]').forEach((b) =>
    b.addEventListener('click', () => {
      let nm = state.m + Number(b.dataset.move);
      let ny = state.y;
      if (nm < 1) { nm = 12; ny--; }
      if (nm > 12) { nm = 1; ny++; }
      state.y = ny;
      state.m = nm;
      // 今月に戻ってきたら今日を、それ以外の月は1日を選ぶ
      const t = parseISO(today);
      state.selected = ny === t.y && nm === t.m ? today : toISO(ny, nm, 1);
      draw(el, today);
    }),
  );
  el.querySelectorAll('[data-date]').forEach((b) =>
    b.addEventListener('click', () => {
      state.selected = b.dataset.date;
      draw(el, today);
    }),
  );
  el.querySelectorAll('[data-plan]').forEach((b) =>
    b.addEventListener('click', () => {
      const p = vault.get(b.dataset.plan);
      if (p) openEditor('plan', { record: p });
    }),
  );
  el.querySelector('[data-add]').addEventListener('click', () => openEditor('plan', { ctx: { date: state.selected } }));
}
