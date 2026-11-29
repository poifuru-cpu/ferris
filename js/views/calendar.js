import { todayISO, parseISO, toISO, daysInMonth, weekday, weekdayLabels, formatJP } from '../dates.js';
import { icon } from '../icons.js';

// 表示中の月と選んだ日は、タブを切り替えても覚えておく
const state = { y: null, m: null, selected: null };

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

function draw(el, today) {
  const { y, m } = state;
  const first = weekday(y, m, 1);
  const total = daysInMonth(y, m);

  const cells = [];
  for (let i = 0; i < first; i++) cells.push('<span class="blank"></span>');
  for (let d = 1; d <= total; d++) {
    const iso = toISO(y, m, d);
    const cls = iso === today ? ' class="today"' : '';
    const pressed = iso === state.selected ? 'true' : 'false';
    cells.push(`<button type="button"${cls} data-date="${iso}" aria-pressed="${pressed}" aria-label="${formatJP(iso)}">${d}</button>`);
  }

  el.innerHTML = `
    <div class="page-head">
      <h1>${y}年${m}月</h1>
      <div class="month-nav">
        <button type="button" data-move="-1" aria-label="前の月">${icon('chevronL')}</button>
        <button type="button" data-move="1" aria-label="次の月">${icon('chevronR')}</button>
      </div>
    </div>
    <div class="cal" role="grid">
      ${weekdayLabels().map((w) => `<span class="wd">${w}</span>`).join('')}
      ${cells.join('')}
    </div>
    <section class="day-detail">
      <h2>${formatJP(state.selected)}</h2>
      <div class="empty">
        <p>この日の予定はまだありません。</p>
        <p class="ex">例：19時 駅前で待ち合わせ／映画を観る</p>
      </div>
    </section>`;

  el.querySelectorAll('[data-move]').forEach((b) =>
    b.addEventListener('click', () => {
      const step = Number(b.dataset.move);
      let nm = state.m + step;
      let ny = state.y;
      if (nm < 1) { nm = 12; ny--; }
      if (nm > 12) { nm = 1; ny++; }
      state.y = ny;
      state.m = nm;
      draw(el, today);
    }),
  );
  el.querySelectorAll('[data-date]').forEach((b) =>
    b.addEventListener('click', () => {
      state.selected = b.dataset.date;
      draw(el, today);
    }),
  );
}
