// バックアップの決まりごと
import { daysBetween } from './dates.js';

export const REMIND_DAYS = 14;

// ファイル名は日付だけ(中身が何のアプリか分からないようにする)
export function backupFileName(todayISO) {
  return `backup-${todayISO}.json`;
}

// ホームに知らせるか。最後のバックアップ(なければ使い始めた日)から2週間たったら、たった日数を返す
export function backupDue(lastBackupISO, startedISO, todayISO, days = REMIND_DAYS) {
  const since = lastBackupISO || startedISO;
  if (!since) return null;
  const n = daysBetween(since, todayISO);
  return n >= days ? n : null;
}
