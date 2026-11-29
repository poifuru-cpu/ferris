// 日付の道具。日付は時刻を持たない「YYYY-MM-DD」の文字列で扱う。
// 今日の日付はスマホの日付(日本で使う前提なので日本時間)から取る。

const WD = ['日', '月', '火', '水', '木', '金', '土'];

export function toISO(y, m, d) {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

export function todayISO(now = new Date()) {
  return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

// 時差やサマータイムの影響を受けないよう、UTCの0時として通し番号にする
function serial(iso) {
  const { y, m, d } = parseISO(iso);
  return Date.UTC(y, m - 1, d) / 86400000;
}

export function daysBetween(fromISO, toISO_) {
  return serial(toISO_) - serial(fromISO);
}

export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function weekday(y, m, d) {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function weekdayLabels() {
  return WD.slice();
}

export function formatJP(iso, { withWeekday = true } = {}) {
  const { y, m, d } = parseISO(iso);
  const base = `${m}月${d}日`;
  return withWeekday ? `${base}（${WD[weekday(y, m, d)]}）` : base;
}

// 毎年くり返す日(月・日)の、今日以降でいちばん近い日。2/29は平年なら2/28にする
export function nextAnnual(month, day, fromISO) {
  const { y } = parseISO(fromISO);
  for (const year of [y, y + 1]) {
    const d = Math.min(day, daysInMonth(year, month));
    const iso = toISO(year, month, d);
    if (daysBetween(fromISO, iso) >= 0) return iso;
  }
  return null;
}
