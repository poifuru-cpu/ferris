// 日付の道具のテスト(何日目の計算そのものはステップ3で追加する)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysBetween, daysInMonth, weekday, nextAnnual, todayISO, formatJP } from '../js/dates.js';

test('日数の差: うるう年をまたいでもずれない', () => {
  assert.equal(daysBetween('2028-02-28', '2028-03-01'), 2);
  assert.equal(daysBetween('2027-02-28', '2027-03-01'), 1);
  assert.equal(daysBetween('2026-11-29', '2027-11-29'), 365);
  assert.equal(daysBetween('2027-11-29', '2028-11-29'), 366);
});

test('月の日数', () => {
  assert.equal(daysInMonth(2028, 2), 29);
  assert.equal(daysInMonth(2026, 2), 28);
  assert.equal(daysInMonth(2026, 12), 31);
});

test('曜日', () => {
  assert.equal(weekday(2026, 11, 29), 0); // 日曜
  assert.equal(formatJP('2026-11-29'), '11月29日（日）');
});

test('毎年の日: 今年が過ぎていれば来年、2/29は平年なら2/28', () => {
  assert.equal(nextAnnual(12, 24, '2026-11-29'), '2026-12-24');
  assert.equal(nextAnnual(2, 14, '2026-11-29'), '2027-02-14');
  assert.equal(nextAnnual(11, 29, '2026-11-29'), '2026-11-29');
  assert.equal(nextAnnual(2, 29, '2026-03-01'), '2027-02-28');
  assert.equal(nextAnnual(2, 29, '2027-03-01'), '2028-02-29');
});

test('今日の日付はスマホの日付から取る', () => {
  assert.equal(todayISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});
