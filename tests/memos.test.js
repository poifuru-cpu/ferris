// メモの決まりごとのテスト(内容はすべてダミー)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timeline, recent, buildMemo, isAnswered, categoryLabel, CATEGORIES } from '../js/memos.js';

const m = (id, date, createdAt, extra = {}) => ({ id, kind: 'memo', category: 'like', text: id, date, createdAt, ...extra });

test('カテゴリは5つ', () => {
  assert.deepEqual(CATEGORIES.map((c) => c.label), ['好き', '苦手・嫌い', '聞きたいこと', '嬉しかった言葉', 'その他']);
  assert.equal(categoryLabel('quote'), '嬉しかった言葉');
});

test('ピン留めは一番上、残りは新しい順', () => {
  const list = [
    m('a', '2026-11-01', 1),
    m('b', '2026-11-20', 2),
    m('c', '2026-11-10', 3, { pinned: true }),
    m('d', '2026-11-20', 4),
  ];
  const t = timeline(list);
  assert.deepEqual(t.pinned.map((x) => x.id), ['c']);
  assert.deepEqual(t.rest.map((x) => x.id), ['d', 'b', 'a']);
});

test('カテゴリで絞り込める', () => {
  const list = [m('a', '2026-11-01', 1), m('b', '2026-11-02', 2, { category: 'ask' })];
  assert.deepEqual(timeline(list, 'ask').rest.map((x) => x.id), ['b']);
});

test('ホームの最近のメモは、書いた時刻の新しい順に3件', () => {
  const list = [m('a', '2026-11-29', 1), m('b', '2026-01-01', 5), m('c', '2026-11-29', 3), m('d', '2026-11-29', 4)];
  assert.deepEqual(recent(list).map((x) => x.id), ['b', 'd', 'c']);
});

test('中身が空なら保存しない', () => {
  assert.equal(buildMemo({ text: '   ', date: '2026-11-29' }), null);
});

test('カテゴリと日付を変えなくても保存できる(初期値)', () => {
  const memo = buildMemo({ text: ' ダミー ', category: undefined, date: '2026-11-29' }, { now: 10 });
  assert.equal(memo.category, 'like');
  assert.equal(memo.text, 'ダミー');
  assert.equal(memo.createdAt, 10);
  assert.equal(memo.pinned, false);
});

test('聞きたいこと: 答えを書くと「聞けた」になる。他のカテゴリでは答えは残さない', () => {
  const q = buildMemo({ text: 'ダミーの質問', category: 'ask', answer: '', date: '2026-11-29' });
  assert.equal(isAnswered(q), false);
  const a = buildMemo({ text: 'ダミーの質問', category: 'ask', answer: 'ダミーの答え', date: '2026-11-29' });
  assert.equal(isAnswered(a), true);
  const other = buildMemo({ text: 'x', category: 'like', answer: '残らない', date: '2026-11-29' });
  assert.equal(other.answer, '');
});

test('書き直しても、最初に書いた時刻は変わらない', () => {
  const first = buildMemo({ text: 'v1', date: '2026-11-29' }, { now: 100 });
  const edited = buildMemo({ text: 'v2', date: '2026-11-29' }, { now: 200, existing: { ...first, id: 'x' } });
  assert.equal(edited.id, 'x');
  assert.equal(edited.createdAt, 100);
  assert.equal(edited.updatedAt, 200);
  assert.equal(edited.text, 'v2');
});
