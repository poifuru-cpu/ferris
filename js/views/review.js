// ふりかえり画面(ホームの一番下から開く): 会った回数の棒グラフ と スタンプカード
import * as vault from '../vault.js';
import { getPrefs } from '../prefs.js';
import { todayISO, parseISO } from '../dates.js';
import { monthlyMeets, meetSummary, niceTicks } from '../meets.js';
import { stampCards, PER_CARD } from '../stamps.js';
import { icon } from '../icons.js';
import { esc, toast } from '../util.js';

const SVG = 'http://www.w3.org/2000/svg';
const md = (iso) => `${parseISO(iso).m}/${parseISO(iso).d}`;

export function render(el) {
  const today = todayISO();
  const meets = vault.list('meet');
  const months = monthlyMeets(meets, today, { startDate: getPrefs().startDate });
  const sum = meetSummary(meets, today);
  const { cards, total } = stampCards(vault.list('want'));
  const ordered = [...cards].reverse(); // 今のカードを上に

  el.innerHTML = `
    <div class="page-head">
      <a class="back" href="#home">${icon('chevronL')}<span>ホーム</span></a>
    </div>
    <h1>ふりかえり</h1>

    <section class="review-block">
      <h2>会った回数</h2>
      <p class="review-figure"><span class="fig">${sum.total}</span><span>回</span></p>
      <p class="sub">今月 ${sum.thisMonth}回・先月 ${sum.lastMonth}回</p>
      <figure class="chart" data-chart></figure>
      <table class="sr-only">
        <caption>月ごとの会った回数</caption>
        <tr><th scope="col">月</th><th scope="col">回数</th></tr>
        ${months.map((x) => `<tr><td>${x.y}年${x.m}月</td><td>${x.count}回</td></tr>`).join('')}
      </table>
      ${
        sum.total === 0
          ? `<div class="empty"><p>まだ会った日の記録がありません。</p>
               <p class="ex">ホームの「今日会った」を押すと、ここに月ごとの回数が出ます。前の日はカレンダーから付けられます。</p></div>`
          : '<p class="sub chart-hint">棒を押すと、その月の回数が出ます。</p>'
      }
    </section>

    <section class="review-block">
      <h2>スタンプカード</h2>
      <p class="sub">行きたいリストで「行った」にすると、スタンプが1つ押されます。${PER_CARD}個で1枚です。</p>
      ${ordered.map(cardHtml).join('')}
      ${total === 0 ? '<div class="empty"><p class="ex">例：海の見えるカフェに行ったら、メモタブの「行きたい」で「行った」を押す</p></div>' : ''}
    </section>`;

  drawChart(el.querySelector('[data-chart]'), months);

  const all = cards.flatMap((c) => c.stamps);
  el.querySelectorAll('[data-stamp]').forEach((b) =>
    b.addEventListener('click', () => {
      const s = all.find((x) => x.id === b.dataset.stamp);
      if (s) toast(`${s.name}・${parseISO(s.date).y}年${parseISO(s.date).m}月${parseISO(s.date).d}日`);
    }),
  );
}

/* ---------- スタンプカード ---------- */

function cardHtml(card) {
  const slots = [];
  for (let i = 0; i < PER_CARD; i++) {
    const s = card.stamps[i];
    slots.push(
      s
        ? `<li><button type="button" class="stamp" data-stamp="${esc(s.id)}" aria-label="${esc(s.name)}、${md(s.date)}">
             <span class="stamp-mark">${icon('ferris')}</span><span class="stamp-date">${md(s.date)}</span>
           </button></li>`
        : '<li><span class="slot" aria-hidden="true"></span></li>',
    );
  }
  return `
    <div class="stamp-card${card.full ? ' is-full' : ''}">
      <div class="stamp-head">
        <span>${card.no}枚目</span>
        <span class="sub">${card.full ? 'いっぱい' : `${card.stamps.length}/${PER_CARD}`}</span>
      </div>
      <ol class="stamps">${slots.join('')}</ol>
    </div>`;
}

/* ---------- 月ごとの棒グラフ(SVGを手で描く。外部の部品は使わない) ---------- */

function svg(tag, attrs = {}, text) {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text;
  return n;
}

// 上の角だけ4px丸く、下(0の線)は四角い棒
function barPath(x, yTop, w, base) {
  const h = base - yTop;
  if (h <= 0) return '';
  const r = Math.min(4, h, w / 2);
  return `M${x},${base}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + w - r}Q${x + w},${yTop} ${x + w},${yTop + r}V${base}Z`;
}

function drawChart(fig, months) {
  const W = Math.max(260, Math.round(fig.clientWidth || 340));
  const H = 200;
  const padL = 30;
  const padR = 6;
  const padT = 30; // 上に回数の文字を出す分
  const padB = 30; // 下に月の文字を出す分
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const base = padT + plotH;
  const ticks = niceTicks(Math.max(0, ...months.map((x) => x.count)));
  const top = ticks[ticks.length - 1];
  const y = (v) => base - (v / top) * plotH;
  const band = plotW / Math.max(1, months.length);
  const barW = Math.max(6, Math.min(24, band - 8));

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': '月ごとの会った回数の棒グラフ' });

  // 目盛り線(細く、目立たせない)と目盛りの数
  for (const t of ticks) {
    root.append(svg('line', { x1: padL, x2: W - padR, y1: y(t), y2: y(t), class: 'grid' }));
    root.append(svg('text', { x: padL - 8, y: y(t), class: 'tick', 'text-anchor': 'end', 'dominant-baseline': 'middle' }, String(t)));
  }

  const showEvery = band < 22 ? 2 : 1;
  const label = svg('text', { class: 'value', 'text-anchor': 'middle' });
  const cx = (i) => padL + band * i + band / 2;

  months.forEach((mo, i) => {
    const x = cx(i) - barW / 2;
    const d = barPath(x, y(mo.count), barW, base);
    if (d) root.append(svg('path', { d, class: 'bar' }));
    if ((months.length - 1 - i) % showEvery === 0) {
      root.append(svg('text', { x: cx(i), y: H - 8, class: `tick${i === months.length - 1 ? ' is-now' : ''}`, 'text-anchor': 'middle' }, String(mo.m)));
    }
    // 押せる範囲は棒より広く(縦いっぱい)
    const hit = svg('rect', {
      x: padL + band * i, y: padT - 20, width: band, height: plotH + 20, class: 'hit', tabindex: '0',
      'aria-label': `${mo.y}年${mo.m}月 ${mo.count}回`,
    });
    const showLabel = () => {
      label.textContent = `${mo.m}月 ${mo.count}回`;
      // 端ではみ出さないよう、文字のそろえ方を変える
      const anchor = i === 0 && months.length > 1 ? 'start' : i === months.length - 1 && months.length > 1 ? 'end' : 'middle';
      const lx = anchor === 'start' ? padL + band * i : anchor === 'end' ? padL + band * (i + 1) : cx(i);
      label.setAttribute('text-anchor', anchor);
      label.setAttribute('x', lx);
      label.setAttribute('y', Math.max(18, y(mo.count) - 10));
    };
    hit.addEventListener('click', showLabel);
    hit.addEventListener('focus', showLabel);
    root.append(hit);
  });

  // 最初は今月の回数だけを出す(数字を全部の棒に付けない)
  const last = months.length - 1;
  if (last >= 0) {
    label.textContent = `${months[last].count}`;
    label.setAttribute('x', cx(last));
    label.setAttribute('y', Math.max(18, y(months[last].count) - 10));
  }
  root.append(label);
  fig.append(root);
}
