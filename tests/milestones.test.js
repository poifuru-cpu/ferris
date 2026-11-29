// 何日目・節目のテスト(日付はすべてダミー)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayCount, nextMilestone, anniversaryDate, dateOfDay } from '../js/milestones.js';
import { nearestEvent } from '../js/events.js';

test('付き合った日を今日にすると1日目', () => {
  assert.equal(dayCount('2026-11-29', '2026-11-29'), 1);
  assert.equal(dayCount('2026-11-28', '2026-11-29'), 2);
});

test('うるう年をまたいでも数がずれない', () => {
  // 2028年はうるう年(2/29がある)
  assert.equal(dayCount('2028-02-28', '2028-03-01'), 3); // 2/28, 2/29, 3/1
  assert.equal(dayCount('2027-02-28', '2027-03-01'), 2); // 平年
  assert.equal(dayCount('2027-12-31', '2028-12-31'), 367); // うるう年をまるごとまたぐ
  assert.equal(dayCount('2026-11-29', '2027-11-29'), 366);
  // 4年(うち1回うるう年)= 1461日 → 1462日目
  assert.equal(dayCount('2026-01-01', '2030-01-01'), 1462);
});

test('月末・年末をまたぐ', () => {
  assert.equal(dayCount('2026-01-31', '2026-02-01'), 2);
  assert.equal(dayCount('2026-12-31', '2027-01-01'), 2);
});

test('100日目の日付', () => {
  assert.equal(dateOfDay('2026-01-01', 100), '2026-04-10');
  assert.equal(dateOfDay('2028-01-01', 100), '2028-04-09'); // うるう年は1日早い
});

test('次の節目: 100日ごと', () => {
  const m = nextMilestone('2026-11-29', '2026-11-29');
  assert.deepEqual(m, { label: '100日', date: '2027-03-08', daysLeft: 99 });
  assert.equal(nextMilestone('2026-01-01', '2026-04-11').label, '200日'); // 101日目
});

test('今日が節目なら今日を出し、過ぎた節目は出さない', () => {
  const today = dateOfDay('2026-01-01', 100);
  assert.deepEqual(nextMilestone('2026-01-01', today), { label: '100日', date: today, daysLeft: 0 });
  const next = nextMilestone('2026-01-01', dateOfDay('2026-01-01', 101));
  assert.equal(next.label, '200日');
  assert.ok(next.daysLeft > 0);
});

test('次の節目: 毎年の記念日の方が近ければそちら', () => {
  // 1年目: 2026-06-01開始 → 300日目は2027-03-27、400日目は2027-07-05、1周年は2027-06-01
  const m = nextMilestone('2026-06-01', '2027-04-01');
  assert.deepEqual(m, { label: '1周年', date: '2027-06-01', daysLeft: 61 });
  // 2周年
  assert.equal(nextMilestone('2026-06-01', '2028-05-01').label, '2周年');
});

test('2/29に付き合った場合、平年の記念日は2/28', () => {
  assert.equal(anniversaryDate('2028-02-29', 1), '2029-02-28');
  assert.equal(anniversaryDate('2028-02-29', 4), '2032-02-29');
});

test('記念日の前日は「あと1日」', () => {
  const m = nextMilestone('2026-06-01', '2027-05-31');
  assert.equal(m.label, '1周年');
  assert.equal(m.daysLeft, 1);
});

test('一番近い行事', () => {
  assert.deepEqual(nearestEvent('2026-11-29'), { name: 'クリスマスイブ', date: '2026-12-24', daysLeft: 25 });
  assert.deepEqual(nearestEvent('2026-12-26'), { name: 'バレンタイン', date: '2027-02-14', daysLeft: 50 });
  assert.equal(nearestEvent('2026-12-24').daysLeft, 0);
  assert.equal(nearestEvent('2026-11-29', { hidden: ['xmas-eve'] }).name, 'クリスマス');
});
