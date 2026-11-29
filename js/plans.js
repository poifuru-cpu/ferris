// カレンダーに出すもの: 最初から入っている行事 + 毎年の付き合った日 + 自分の予定
//   自分の予定の形: { kind:'plan', title, date:'YYYY-MM-DD', time:'HH:MM'|'', place, yearly, createdAt, updatedAt }
//   毎年くり返す予定は、最初の年から毎年出す。2/29 は、うるう年でない年は 2/28 に出す
import { BUILTIN_EVENTS } from './events.js';
import { parseISO, toISO, daysInMonth, daysBetween, nextAnnual } from './dates.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

export function buildPlan(fields, { now = Date.now(), existing = null } = {}) {
  const title = String(fields.title || '').trim();
  if (!title) return { error: '予定名を書いてください' };
  if (!ISO.test(fields.date || '')) return { error: '日付を選んでください' };
  return {
    ...(existing || {}),
    kind: 'plan',
    title,
    date: fields.date,
    time: TIME.test(fields.time || '') ? fields.time : '',
    place: String(fields.place || '').trim(),
    yearly: !!fields.yearly,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}

function dayIn(year, month, day) {
  return toISO(year, month, Math.min(day, daysInMonth(year, month)));
}

const ORDER = { builtin: 0, anniv: 1, plan: 2 };
function byDateThenTime(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (ORDER[a.kind] !== ORDER[b.kind]) return ORDER[a.kind] - ORDER[b.kind];
  if ((a.time || '') !== (b.time || '')) return (a.time || '') < (b.time || '') ? -1 : 1;
  return a.title < b.title ? -1 : 1;
}

// y年m月に出るもの(日付順)
export function monthOccurrences(y, m, { plans = [], startDate = null, hidden = [] } = {}) {
  const out = [];
  for (const e of BUILTIN_EVENTS) {
    if (e.month === m && !hidden.includes(e.id)) out.push({ date: toISO(y, m, e.day), title: e.name, kind: 'builtin', id: e.id });
  }
  if (startDate) {
    const s = parseISO(startDate);
    if (s.m === m && y >= s.y) {
      out.push({ date: dayIn(y, m, s.d), title: '付き合った日', note: y > s.y ? `${y - s.y}周年` : '1日目', kind: 'anniv' });
    }
  }
  for (const p of plans) {
    const d = parseISO(p.date);
    const base = { title: p.title, time: p.time || '', place: p.place || '', kind: 'plan', id: p.id, yearly: !!p.yearly };
    if (p.yearly) {
      if (d.m === m && y >= d.y) out.push({ ...base, date: dayIn(y, m, d.d) });
    } else if (d.y === y && d.m === m) {
      out.push({ ...base, date: p.date });
    }
  }
  return out.sort(byDateThenTime);
}

export function onDate(iso, opts) {
  const { y, m } = parseISO(iso);
  return monthOccurrences(y, m, opts).filter((o) => o.date === iso);
}

// 今日以降でいちばん近い予定(行事 + 自分の予定)。付き合った日はホームの「節目」に出るのでここには入れない
export function upcoming(todayISO, { plans = [], hidden = [] } = {}) {
  const cands = [];
  for (const e of BUILTIN_EVENTS) {
    if (!hidden.includes(e.id)) cands.push({ title: e.name, date: nextAnnual(e.month, e.day, todayISO), time: '', kind: 'builtin' });
  }
  for (const p of plans) {
    let date = null;
    if (p.yearly) {
      const d = parseISO(p.date);
      date = p.date >= todayISO ? p.date : nextAnnual(d.m, d.d, todayISO);
    } else if (p.date >= todayISO) {
      date = p.date;
    }
    if (date) cands.push({ title: p.title, date, time: p.time || '', place: p.place || '', kind: 'plan', id: p.id });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.kind !== b.kind) return a.kind === 'plan' ? -1 : 1; // 同じ日なら自分の予定を先に
    return (a.time || '') < (b.time || '') ? -1 : 1;
  });
  const best = cands[0];
  return { ...best, daysLeft: daysBetween(todayISO, best.date) };
}
