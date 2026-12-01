// 会った回数・スタンプカード・メモのくわしくのテスト(内容はすべてダミー)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasMet, monthlyMeets, meetSummary, niceTicks } from '../js/meets.js';
import { stampCards } from '../js/stamps.js';
import { buildMemo } from '../js/memos.js';

const meet = (date) => ({ kind: 'meet', date });

test('会った回数: 月ごとに数える(直近12か月、古い順)', () => {
  const list = [meet('2026-11-01'), meet('2026-11-15'), meet('2026-10-03'), meet('2025-12-24'), meet('2025-11-30')];
  const months = monthlyMeets(list, '2026-11-29');
  assert.equal(months.length, 12);
  assert.deepEqual(months[0], { y: 2025, m: 12, key: '2025-12', count: 1 }); // 2025年11月は12か月より前なので入らない
  assert.equal(months[10].count, 1); // 2026年10月
  assert.deepEqual(months[11], { y: 2026, m: 11, key: '2026-11', count: 2 });
});

test('会った回数: 年をまたぐ', () => {
  const months = monthlyMeets([meet('2027-01-02')], '2027-01-10');
  assert.deepEqual(months.slice(-2).map((x) => `${x.y}-${x.m}:${x.count}`), ['2026-12:0', '2027-1:1']);
});

test('会った回数: 付き合った日より前の月は出さない', () => {
  const months = monthlyMeets([], '2026-11-29', { startDate: '2026-09-20' });
  assert.deepEqual(months.map((x) => x.m), [9, 10, 11]);
});

test('会った回数: 合計・今月・先月', () => {
  const list = [meet('2026-11-01'), meet('2026-11-15'), meet('2026-10-03'), meet('2025-01-01')];
  assert.deepEqual(meetSummary(list, '2026-11-29'), { total: 4, thisMonth: 2, lastMonth: 1 });
  assert.deepEqual(meetSummary([meet('2026-12-31')], '2027-01-05'), { total: 1, thisMonth: 0, lastMonth: 1 });
});

test('会った日かどうか', () => {
  assert.equal(hasMet([meet('2026-11-29')], '2026-11-29'), true);
  assert.equal(hasMet([meet('2026-11-29')], '2026-11-28'), false);
});

test('グラフの目盛りはきりのいい数', () => {
  assert.deepEqual(niceTicks(0), [0, 1]);
  assert.deepEqual(niceTicks(3), [0, 1, 2, 3]);
  assert.deepEqual(niceTicks(7), [0, 2, 4, 6, 8]);
  assert.deepEqual(niceTicks(13), [0, 5, 10, 15]);
});

const want = (id, visitedDate, extra = {}) => ({ id, name: id, visited: !!visitedDate, visitedDate, ...extra });

test('スタンプ: 1つもなければ空のカードが1枚', () => {
  const r = stampCards([want('a', null)]);
  assert.equal(r.total, 0);
  assert.deepEqual(r.cards, [{ no: 1, stamps: [], full: false }]);
});

test('スタンプ: 行った日の順に押され、10個で1枚いっぱい → 次のカード', () => {
  const list = [];
  for (let i = 1; i <= 13; i++) list.push(want(`p${i}`, `2026-11-${String(30 - i).padStart(2, '0')}`));
  const r = stampCards(list);
  assert.equal(r.total, 13);
  assert.equal(r.cards.length, 2);
  assert.equal(r.cards[0].full, true);
  assert.equal(r.cards[0].stamps[0].id, 'p13'); // いちばん前に行ったもの
  assert.equal(r.cards[1].stamps.length, 3);
});

test('スタンプ: ちょうど10個なら、次の空のカードも出る', () => {
  const list = Array.from({ length: 10 }, (_, i) => want(`p${i}`, '2026-11-01', { updatedAt: i }));
  const r = stampCards(list);
  assert.deepEqual(r.cards.map((c) => [c.no, c.stamps.length, c.full]), [[1, 10, true], [2, 0, false]]);
});

test('メモのくわしく: 空は除き、入力途中の1つも含める', () => {
  const m = buildMemo({ text: '寿司', details: ['サーモン', ' ', 'えんがわ '], detailDraft: ' いくら ', date: '2026-11-29' });
  assert.deepEqual(m.details, ['サーモン', 'えんがわ', 'いくら']);
  assert.equal('detailDraft' in m, false);
  assert.deepEqual(buildMemo({ text: 'x', date: '2026-11-29' }).details, []);
});

test('メモのくわしく: 同じものは2回入れない', () => {
  const m = buildMemo({ text: '寿司', details: ['サーモン'], detailDraft: 'サーモン', date: '2026-11-29' });
  assert.deepEqual(m.details, ['サーモン']);
});
