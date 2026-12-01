// 会った日。1日1件 { kind:'meet', date:'YYYY-MM-DD' }
import { parseISO, toISO } from './dates.js';

export function hasMet(records, date) {
  return records.some((r) => r.date === date);
}

function monthKey(iso) {
  return iso.slice(0, 7);
}

// 直近の月ごとの回数(古い順)。付き合った日より前の月は出さない
export function monthlyMeets(records, todayISO, { startDate = null, months = 12 } = {}) {
  const counts = new Map();
  for (const r of records) counts.set(monthKey(r.date), (counts.get(monthKey(r.date)) || 0) + 1);
  const t = parseISO(todayISO);
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(t.y, t.m - 1 - i, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const key = toISO(y, m, 1).slice(0, 7);
    if (startDate && key < monthKey(startDate)) continue;
    out.push({ y, m, key, count: counts.get(key) || 0 });
  }
  return out;
}

export function meetSummary(records, todayISO) {
  const t = parseISO(todayISO);
  const last = new Date(Date.UTC(t.y, t.m - 2, 1));
  const thisKey = monthKey(todayISO);
  const lastKey = toISO(last.getUTCFullYear(), last.getUTCMonth() + 1, 1).slice(0, 7);
  return {
    total: records.length,
    thisMonth: records.filter((r) => monthKey(r.date) === thisKey).length,
    lastMonth: records.filter((r) => monthKey(r.date) === lastKey).length,
  };
}

// 目盛り: 0から、きりのいい間隔で3〜4本
export function niceTicks(max) {
  if (max <= 0) return [0, 1];
  const step = max <= 4 ? 1 : max <= 10 ? 2 : max <= 20 ? 5 : 10;
  const top = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  return ticks;
}
