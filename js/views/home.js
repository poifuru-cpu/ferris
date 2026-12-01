import { todayISO, formatJP, parseISO } from '../dates.js';
import { dayCount, nextMilestone } from '../milestones.js';
import { upcoming } from '../plans.js';
import { getPrefs } from '../prefs.js';
import { icon } from '../icons.js';
import { esc, isIOS, isMobile, isStandalone } from '../util.js';
import * as vault from '../vault.js';
import { recent } from '../memos.js';
import { memoItem, wireMemoItems } from './notes.js';
import { backupDue } from '../backup.js';
import * as review from './review.js';
import { meetOn, setMet, unsetMet } from '../meet-actions.js';
import { meetSummary } from '../meets.js';

// 今日会ったら1回押すだけ
function meetRow(today) {
  if (meetOn(today)) {
    const n = meetSummary(vault.list('meet'), today).thisMonth;
    return `
      <div class="meet-row is-done">
        ${icon('check')}<span>今日は会った日(今月${n}回目)</span>
        <button type="button" class="btn-quiet" data-unmeet>取り消す</button>
      </div>`;
  }
  return `
    <div class="meet-row">
      <button type="button" class="btn btn-outline" data-meet>${icon('check')}今日会った</button>
    </div>`;
}

function reviewLink() {
  return `
    <a class="review-link" href="#home/review">
      ${icon('chart')}
      <span class="review-link-text"><span>ふりかえり</span><span class="sub">会った回数・スタンプカード</span></span>
      ${icon('chevronR')}
    </a>`;
}

// 最後のバックアップ(一度もなければ使い始めた日)から2週間たったら知らせる
function backupNotice(today) {
  const last = vault.lastBackupDate();
  const n = backupDue(last, getPrefs().createdAt, today);
  if (n === null) return '';
  return `
    <div class="notice" role="note">
      ${icon('share')}
      <div>
        <p>${last ? `最後のバックアップから${n}日たちました。` : 'まだ一度もバックアップしていません。'}</p>
        <p class="sub">スマホをなくしたり壊れたりしても戻せるように、書き出しておきましょう。</p>
        <p><a class="link" href="#settings/backup">バックアップする</a></p>
      </div>
    </div>`;
}

// ホーム画面に追加していない時の案内(iPhoneは追加しないとデータが消えることがある)
function installNotice() {
  if (isStandalone() || !isMobile()) return '';
  const how = isIOS()
    ? 'Safariの共有ボタン → 「ホーム画面に追加」。追加しないと、iPhoneではデータが消えることがあります。'
    : 'ブラウザのメニュー(︙) → 「ホーム画面に追加」または「アプリをインストール」。';
  return `
    <div class="notice" role="note">
      ${icon('share')}
      <div>
        <p>ホーム画面に追加して使ってください。</p>
        <p class="sub">${how}</p>
      </div>
    </div>`;
}

// 今年なら「3月8日（日）」、来年以降なら「2027年3月8日（月）」
function when(iso, today) {
  const sameYear = parseISO(iso).y === parseISO(today).y;
  return sameYear ? formatJP(iso) : `${parseISO(iso).y}年${formatJP(iso)}`;
}

function left(days) {
  return days === 0 ? '今日' : `あと${days}日`;
}

function counter(start, today) {
  if (!start) {
    return `
      <div class="empty empty-start">
        <p>付き合った日を入れると、ここに今日で何日目かが出ます。</p>
        <p><a class="link" href="#settings/start">付き合った日を入れる</a></p>
      </div>`;
  }
  const n = dayCount(start, today);
  if (n < 1) {
    return `
      <div class="daycount"><span class="num">0</span><span class="unit">日目</span></div>
      <p class="sub">${formatJP(start)}が1日目です(${left(1 - n)})。</p>
      <ul class="facts">${eventRow(today)}</ul>`;
  }
  const m = nextMilestone(start, today);
  return `
    <div class="daycount" aria-label="今日で${n}日目">
      <span class="num">${n}</span><span class="unit">日目</span>
    </div>
    <ul class="facts">
      <li><span class="k">次の節目</span><span class="v">${esc(m.label)}<small>${when(m.date, today)}・${left(m.daysLeft)}</small></span></li>
      ${eventRow(today)}
    </ul>`;
}

function eventRow(today) {
  const e = upcoming(today, { plans: vault.list('plan'), hidden: getPrefs().hiddenEvents || [] });
  if (!e) return '';
  const detail = [`${when(e.date, today)}${e.time ? ` ${esc(e.time)}` : ''}`, left(e.daysLeft)].join('・');
  return `<li><span class="k">近い予定</span><a class="v" href="#calendar">${esc(e.title)}<small>${detail}</small></a></li>`;
}

export function render(el, sub) {
  if (sub === 'review') return review.render(el);
  const today = todayISO();
  const { startDate } = getPrefs();

  el.innerHTML = `
    ${installNotice()}
    ${backupNotice(today)}
    <p class="home-date">${formatJP(today)}</p>
    ${counter(startDate, today)}
    ${startDate ? '' : `<ul class="facts">${eventRow(today)}</ul>`}
    ${meetRow(today)}
    ${recentSection()}
    ${reviewLink()}`;
  wireMemoItems(el);
  el.querySelector('[data-meet]')?.addEventListener('click', () => setMet(today));
  el.querySelector('[data-unmeet]')?.addEventListener('click', () => unsetMet(today));
}

function recentSection() {
  const list = recent(vault.list('memo'), 3);
  if (!list.length) {
    return `
    <section class="section">
      <h2>最近のメモ</h2>
      <div class="empty">
        <p>まだメモはありません。右下の＋から残せます。</p>
        <p class="ex">例：辛いものは少し苦手／好きな花はガーベラ</p>
      </div>
    </section>`;
  }
  return `
    <section class="section">
      <div class="section-head">
        <h2>最近のメモ</h2>
        <a class="link-quiet" href="#notes">すべて見る</a>
      </div>
      <ul class="posts">${list.map(memoItem).join('')}</ul>
    </section>`;
}
