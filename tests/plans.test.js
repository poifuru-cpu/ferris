// カレンダーと行きたいリストのテスト(内容はすべてダミー)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, monthOccurrences, onDate, upcoming } from '../js/plans.js';
import { buildWant, markVisited, wantList } from '../js/wants.js';

const plan = (id, date, extra = {}) => ({ id, kind: 'plan', title: id, date, time: '', place: '', yearly: false, ...extra });
const titles = (list) => list.map((o) => `${o.date} ${o.title}`);

test('最初から入っている行事は、翌年にも出る', () => {
  assert.deepEqual(titles(monthOccurrences(2026, 12)), ['2026-12-24 クリスマスイブ', '2026-12-25 クリスマス']);
  assert.deepEqual(titles(monthOccurrences(2027, 12)), ['2027-12-24 クリスマスイブ', '2027-12-25 クリスマス']);
  assert.deepEqual(titles(monthOccurrences(2027, 2)), ['2027-02-14 バレンタイン']);
});

test('非表示にした行事は出ない', () => {
  assert.deepEqual(titles(monthOccurrences(2026, 12, { hidden: ['xmas-eve'] })), ['2026-12-25 クリスマス']);
});

test('毎年くり返す自分の予定は、翌年にも出る(最初の年より前には出ない)', () => {
  const plans = [plan('誕生日', '2026-07-15', { yearly: true })];
  assert.deepEqual(titles(monthOccurrences(2026, 7, { plans })), ['2026-07-15 誕生日']);
  assert.deepEqual(titles(monthOccurrences(2027, 7, { plans })), ['2027-07-15 誕生日']);
  assert.deepEqual(titles(monthOccurrences(2030, 7, { plans })), ['2030-07-15 誕生日']);
  assert.deepEqual(monthOccurrences(2025, 7, { plans }), []);
});

test('くり返さない予定は、その年のその月だけ', () => {
  const plans = [plan('映画', '2026-12-05')];
  assert.deepEqual(titles(monthOccurrences(2026, 12, { plans })).includes('2026-12-05 映画'), true);
  assert.deepEqual(titles(monthOccurrences(2027, 12, { plans })).includes('2027-12-05 映画'), false);
});

test('2/29の毎年の予定は、平年は2/28に出る', () => {
  const plans = [plan('うるう日', '2028-02-29', { yearly: true })];
  assert.deepEqual(titles(onDate('2029-02-28', { plans })), ['2029-02-28 うるう日']);
  assert.deepEqual(titles(onDate('2032-02-29', { plans })), ['2032-02-29 うるう日']);
});

test('付き合った日は毎年出る(何周年かも付く)', () => {
  const list = monthOccurrences(2027, 5, { startDate: '2026-05-03' });
  assert.deepEqual(list.map((o) => [o.date, o.title, o.note]), [['2027-05-03', '付き合った日', '1周年']]);
  assert.equal(monthOccurrences(2026, 5, { startDate: '2026-05-03' })[0].note, '1日目');
  assert.deepEqual(monthOccurrences(2025, 5, { startDate: '2026-05-03' }), []);
});

test('同じ日は 行事 → 付き合った日 → 自分の予定(時間順)', () => {
  const plans = [plan('夜', '2026-12-24', { time: '19:00' }), plan('昼', '2026-12-24', { time: '12:00' })];
  assert.deepEqual(onDate('2026-12-24', { plans }).map((o) => o.title), ['クリスマスイブ', '昼', '夜']);
});

test('一番近い予定: 自分の予定も入り、過ぎた予定は出ない', () => {
  const plans = [plan('過去', '2026-11-01'), plan('映画', '2026-12-05', { time: '18:00' })];
  const u = upcoming('2026-11-29', { plans });
  assert.equal(u.title, '映画');
  assert.equal(u.daysLeft, 6);
  assert.equal(upcoming('2026-12-06', { plans }).title, 'クリスマスイブ');
});

test('一番近い予定: 毎年の予定は今年が過ぎていれば来年', () => {
  const plans = [plan('誕生日', '2020-11-01', { yearly: true })];
  const u = upcoming('2026-11-29', { plans, hidden: ['valentine', 'whiteday', 'xmas-eve', 'xmas'] });
  assert.equal(u.date, '2027-11-01');
});

test('予定の作成: 予定名と日付は必須、時間と場所は任意', () => {
  assert.ok(buildPlan({ title: ' ', date: '2026-12-05' }).error);
  assert.ok(buildPlan({ title: 'x', date: '' }).error);
  const p = buildPlan({ title: ' 映画 ', date: '2026-12-05', time: '', place: '', yearly: false }, { now: 1 });
  assert.deepEqual([p.title, p.time, p.place, p.yearly], ['映画', '', '', false]);
});

test('行きたいリスト: 「行った」にすると日付が記録される', () => {
  const w = buildWant({ name: 'ダミーのカフェ', type: 'place', heardDate: '2026-11-01' }, { today: '2026-11-29' });
  assert.equal(w.visited, false);
  assert.equal(w.visitedDate, null);
  const v = markVisited(w, '2026-11-29');
  assert.equal(v.visited, true);
  assert.equal(v.visitedDate, '2026-11-29');
});

test('行きたいリスト: 書き直しで「行った」を外すと日付も消える', () => {
  const w = buildWant({ name: 'x', visited: true, visitedDate: '2026-11-20' }, { today: '2026-11-29' });
  assert.equal(w.visitedDate, '2026-11-20');
  const back = buildWant({ name: 'x', visited: false, visitedDate: '2026-11-20' }, { today: '2026-11-29', existing: w });
  assert.equal(back.visitedDate, null);
});

test('行きたいリスト: 名前は必須、種類と聞いた日は初期値', () => {
  assert.ok(buildWant({ name: '' }, { today: '2026-11-29' }).error);
  const w = buildWant({ name: 'x' }, { today: '2026-11-29' });
  assert.deepEqual([w.type, w.heardDate], ['place', '2026-11-29']);
});

test('行きたいリスト: まだ(聞いた日の新しい順)と行った(行った日の新しい順)に分かれる', () => {
  const list = [
    { id: 'a', type: 'place', heardDate: '2026-10-01', visited: false },
    { id: 'b', type: 'plan', heardDate: '2026-11-01', visited: false },
    { id: 'c', type: 'place', heardDate: '2026-09-01', visited: true, visitedDate: '2026-11-20' },
    { id: 'd', type: 'place', heardDate: '2026-09-02', visited: true, visitedDate: '2026-11-25' },
  ];
  const r = wantList(list);
  assert.deepEqual(r.todo.map((w) => w.id), ['b', 'a']);
  assert.deepEqual(r.done.map((w) => w.id), ['d', 'c']);
  assert.deepEqual(wantList(list, 'plan').todo.map((w) => w.id), ['b']);
});
