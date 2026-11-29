// 最初から入っている行事(毎年くり返す)。非表示の切り替えと自分の予定はステップ5で足す
import { nextAnnual, daysBetween } from './dates.js';

export const BUILTIN_EVENTS = [
  { id: 'valentine', name: 'バレンタイン', month: 2, day: 14 },
  { id: 'whiteday', name: 'ホワイトデー', month: 3, day: 14 },
  { id: 'xmas-eve', name: 'クリスマスイブ', month: 12, day: 24 },
  { id: 'xmas', name: 'クリスマス', month: 12, day: 25 },
];

// 今日以降でいちばん近い行事。{ name, date, daysLeft } / なければ null
export function nearestEvent(todayISO, { hidden = [], extra = [] } = {}) {
  const list = [...BUILTIN_EVENTS.filter((e) => !hidden.includes(e.id)), ...extra];
  let best = null;
  for (const e of list) {
    const date = nextAnnual(e.month, e.day, todayISO);
    const daysLeft = daysBetween(todayISO, date);
    if (!best || daysLeft < best.daysLeft) best = { name: e.name, date, daysLeft };
  }
  return best;
}
