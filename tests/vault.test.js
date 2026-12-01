// ロックと保存のテスト。IndexedDB の代わりにメモリ上の保存先を使う(データはすべてダミー)
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as vault from '../js/vault.js';

function memoryStore() {
  const meta = new Map();
  const items = new Map();
  const clone = (x) => structuredClone(x);
  return {
    meta,
    items,
    getMeta: async (k) => clone(meta.get(k)),
    setMeta: async (k, v) => { meta.set(k, clone(v)); },
    getAllItems: async () => [...items.values()].map(clone),
    putItem: async (r) => { items.set(r.id, clone(r)); },
    deleteItem: async (id) => { items.delete(id); },
    replaceAll: async (m, recs) => {
      for (const [k, v] of Object.entries(m)) meta.set(k, clone(v));
      items.clear();
      for (const r of recs) items.set(r.id, clone(r));
    },
    wipe: async () => { meta.clear(); items.clear(); },
  };
}

let store;
beforeEach(() => {
  store = memoryStore();
  vault.configure({ store, iterations: 1000 });
  vault.lock();
});

const PW = 'dummy-pass-1';

test('初回設定: パスワードは保存されず、データは読めない形で保存される', async () => {
  assert.equal(await vault.isSetUp(), false);
  await vault.setup(PW, [{ kind: 'settings', createdAt: '2026-11-29' }]);
  await vault.save({ kind: 'memo', text: 'ダミー：甘いものが好き' });
  assert.equal(await vault.isSetUp(), true);

  const everything = JSON.stringify([...store.meta.entries(), ...store.items.values()], (k, v) =>
    v instanceof Uint8Array ? Buffer.from(v).toString('latin1') : v,
  );
  assert.ok(!everything.includes(PW), 'パスワードが保存されている');
  assert.ok(!everything.includes('甘いもの'), 'メモが読める');
  assert.ok(!everything.includes('memo'), '種類が読める');
  for (const rec of store.items.values()) assert.deepEqual(Object.keys(rec).sort(), ['ct', 'id', 'iv']);
});

test('数字だけ・短いパスワードでは設定できない', async () => {
  await assert.rejects(vault.setup('12345678'));
  await assert.rejects(vault.setup('short1'));
});

test('ロックすると何も見えず、正しいパスワードで元に戻る', async () => {
  await vault.setup(PW);
  await vault.save({ kind: 'memo', text: 'ダミー' });
  vault.lock();
  assert.equal(vault.isUnlocked(), false);
  assert.throws(() => vault.list());
  assert.deepEqual(await vault.unlock(PW), { ok: true });
  assert.equal(vault.list('memo')[0].text, 'ダミー');
});

test('5回続けて間違えると30秒待ち。待てば正しいパスワードで開ける', async () => {
  await vault.setup(PW);
  vault.lock();
  const t0 = 1_000_000;
  for (let i = 1; i <= 4; i++) {
    const r = await vault.unlock('wrong-pass', t0);
    assert.equal(r.ok, false);
    assert.equal(r.remaining, 5 - i);
  }
  const fifth = await vault.unlock('wrong-pass', t0);
  assert.equal(fifth.waitUntil, t0 + 30000);
  // 待っている間は、正しいパスワードでも開かない
  const during = await vault.unlock(PW, t0 + 29000);
  assert.equal(during.ok, false);
  assert.equal(vault.isUnlocked(), false);
  // 30秒たてば開く
  assert.deepEqual(await vault.unlock(PW, t0 + 30001), { ok: true });
});

test('正しく開けたら、間違えた回数は0に戻る', async () => {
  await vault.setup(PW);
  vault.lock();
  await vault.unlock('wrong-pass');
  await vault.unlock('wrong-pass');
  await vault.unlock(PW);
  vault.lock();
  const r = await vault.unlock('wrong-pass');
  assert.equal(r.remaining, 4);
});

test('パスワード変更: 古いパスワードでは開かず、新しいパスワードで同じデータが見える', async () => {
  await vault.setup(PW);
  await vault.save({ kind: 'memo', text: 'ダミーA' });
  await vault.save({ kind: 'want', name: 'ダミーの場所' });
  await assert.rejects(vault.changePassword('wrong-pass', 'new-dummy-2'), /今のパスワード/);
  await vault.changePassword(PW, 'new-dummy-2');
  vault.lock();
  assert.equal((await vault.unlock(PW)).ok, false);
  assert.equal((await vault.unlock('new-dummy-2')).ok, true);
  assert.equal(vault.list().length, 2);
  assert.equal(vault.list('want')[0].name, 'ダミーの場所');
});

test('ロックの前に、登録しておいた処理(書きかけの保存など)が呼ばれる', async () => {
  await vault.setup(PW);
  let called = 0;
  const off = vault.beforeLock(() => { called++; });
  vault.lock();
  off();
  assert.equal(called, 1);
});

test('前の版(1)で保存したメモも、くわしく欄が空の形で読める', async () => {
  await vault.setup(PW);
  // 前の版のメモを、くわしく欄なしで直接保存したことにする
  const { encryptJSON, deriveKey } = await import('../js/crypto.js');
  const kdf = store.meta.get('kdf');
  const key = await deriveKey(PW, kdf.salt, kdf.iterations);
  const box = await encryptJSON(key, { kind: 'memo', text: 'ダミー(古い形)', v: 1 });
  store.items.set('old-1', { id: 'old-1', ...box });
  vault.lock();
  await vault.unlock(PW);
  const m = vault.get('old-1');
  assert.deepEqual(m.details, []);
  assert.equal(m.v, vault.SCHEMA);
});

test('データには版番号が付く', async () => {
  await vault.setup(PW);
  const saved = await vault.save({ kind: 'memo', text: 'ダミー' });
  assert.equal(saved.v, vault.SCHEMA);
  assert.equal(store.meta.get('schema'), vault.SCHEMA);
});
