// 何日目と節目の計算。日付はすべて「YYYY-MM-DD」の文字列
//   何日目: 付き合った日を「1日目」とする
//   節目  : 100日、200日…と、毎年の付き合った日(1周年、2周年…)。過ぎた節目は出さない(今日の節目は出す)
import { daysBetween, parseISO, toISO, daysInMonth } from './dates.js';

export function dayCount(startISO, todayISO) {
  return daysBetween(startISO, todayISO) + 1;
}

export function addDays(iso, n) {
  const { y, m, d } = parseISO(iso);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return toISO(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

// k年後の記念日。2/29に付き合った場合、うるう年でない年は2/28にする
export function anniversaryDate(startISO, years) {
  const { y, m, d } = parseISO(startISO);
  const yy = y + years;
  return toISO(yy, m, Math.min(d, daysInMonth(yy, m)));
}

// N日目にあたる日付
export function dateOfDay(startISO, n) {
  return addDays(startISO, n - 1);
}

// 今日以降でいちばん近い節目。{ label, date, daysLeft }
export function nextMilestone(startISO, todayISO) {
  const count = dayCount(startISO, todayISO);

  const n = Math.max(100, Math.ceil(count / 100) * 100);
  const hundred = { label: `${n}日`, date: dateOfDay(startISO, n) };

  let k = Math.max(1, parseISO(todayISO).y - parseISO(startISO).y - 1);
  while (daysBetween(todayISO, anniversaryDate(startISO, k)) < 0) k++;
  const year = { label: `${k}周年`, date: anniversaryDate(startISO, k) };

  const diff = daysBetween(hundred.date, year.date);
  let pick;
  if (diff === 0) pick = { label: `${year.label}・${hundred.label}`, date: year.date };
  else pick = diff > 0 ? hundred : year;
  return { ...pick, daysLeft: daysBetween(todayISO, pick.date) };
}
