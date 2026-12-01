// 「会った」を付ける・外す(ホームとカレンダーから使う)
import * as vault from './vault.js';
import { formatJP } from './dates.js';
import { toast } from './util.js';

const changed = () => document.dispatchEvent(new Event('data-changed'));

export function meetOn(date) {
  return vault.list('meet').find((r) => r.date === date) || null;
}

export async function setMet(date) {
  if (meetOn(date)) return;
  await vault.save({ kind: 'meet', date, createdAt: Date.now() });
  changed();
}

export async function unsetMet(date) {
  const rec = meetOn(date);
  if (!rec) return;
  await vault.remove(rec.id);
  changed();
  toast(`${formatJP(date, { withWeekday: false })}の「会った」を外しました`, {
    action: '元に戻す',
    onAction: () => setMet(date),
  });
}
