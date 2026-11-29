// バックアップのテスト。「別のブラウザ」= 空の保存先を新しく用意して戻す(データはすべてダミー)
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as vault from '../js/vault.js';
import { backupFileName, backupDue } from '../js/backup.js';
import { toB64, fromB64, randomBytes } from '../js/crypto.js';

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

const PW = 'dummy-pass-1';
let phone;

async function makeBackup() {
  phone = memoryStore();
  vault.configure({ store: phone, iterations: 1000 });
  vault.lock();
  await vault.setup(PW, [{ kind: 'settings', startDate: '2026-05-03', createdAt: '2026-11-01' }]);
  await vault.save({ kind: 'memo', category: 'like', text: 'ダミー：甘いもの', date: '2026-11-29' });
  await vault.save({ kind: 'want', type: 'place', name: 'ダミーのカフェ', visited: false });
  await vault.save({ kind: 'plan', title: 'ダミーの誕生日', date: '2026-07-15', yearly: true });
  return vault.exportBackup('2026-11-29');
}

function otherBrowser() {
  const s = memoryStore();
  vault.configure({ store: s });
  vault.lock();
  return s;
}

beforeEach(() => vault.lock());

test('base64 の変換で中身が変わらない', () => {
  // 0x8000 ごとに区切って変換するので、それをまたぐ長さで確かめる
  const b = new Uint8Array([...randomBytes(60000), ...randomBytes(10000)]);
  assert.deepEqual(fromB64(toB64(b)), b);
});

test('書き出したファイルは暗号化されたまま(中身もパスワードも読めない)', async () => {
  const text = await makeBackup();
  for (const word of [PW, 'ダミー', '甘いもの', 'memo', 'want', 'plan', '2026-05-03', 'yearly']) {
    assert.ok(!text.includes(word), `「${word}」が読める`);
  }
  assert.equal(JSON.parse(text).items.length, 4);
});

test('別のブラウザで、バックアップした時のパスワードで元に戻せる', async () => {
  const text = await makeBackup();
  const before = vault.list().map((x) => JSON.stringify(x)).sort();
  const s = otherBrowser();
  assert.equal(await vault.isSetUp(), false);
  await vault.restoreBackup(text, PW);
  assert.equal(vault.isUnlocked(), true);
  assert.deepEqual(vault.list().map((x) => JSON.stringify(x)).sort(), before);
  assert.equal(vault.list('memo')[0].text, 'ダミー：甘いもの');
  // 戻した後は、そのパスワードでロック解除できる
  vault.lock();
  assert.equal((await vault.unlock(PW)).ok, true);
  assert.equal(vault.list('plan')[0].title, 'ダミーの誕生日');
  assert.equal(s.items.size, 4);
  assert.equal(vault.lastBackupDate(), '2026-11-29');
});

test('パスワードが違うと戻せず、何も変わらない', async () => {
  const text = await makeBackup();
  const s = otherBrowser();
  await assert.rejects(vault.restoreBackup(text, 'wrong-pass'), /パスワードが違います/);
  assert.equal(vault.isUnlocked(), false);
  assert.equal(s.items.size, 0);
  assert.equal(await vault.isSetUp(), false);
});

test('壊れたファイル・関係ないファイルは戻さない', async () => {
  const text = await makeBackup();
  otherBrowser();
  await assert.rejects(vault.restoreBackup('{"hello":1}', PW), /バックアップのファイルではありません/);
  await assert.rejects(vault.restoreBackup('not json', PW), /バックアップのファイルではありません/);
  const broken = JSON.parse(text);
  const ct = fromB64(broken.items[1].ct);
  ct[0] ^= 1;
  broken.items[1].ct = toB64(ct);
  await assert.rejects(vault.restoreBackup(JSON.stringify(broken), PW), /壊れています/);
  assert.equal(vault.isUnlocked(), false);
});

test('今あるデータを、バックアップの中身で置き換えられる(パスワードもバックアップの時のものになる)', async () => {
  const text = await makeBackup();
  await vault.changePassword(PW, 'new-dummy-2');
  await vault.save({ kind: 'memo', text: 'バックアップ後に書いたダミー', date: '2026-11-30' });
  await vault.restoreBackup(text, PW);
  assert.equal(vault.list('memo').length, 1);
  vault.lock();
  assert.equal((await vault.unlock('new-dummy-2')).ok, false);
  assert.equal((await vault.unlock(PW)).ok, true);
});

test('新しい版で作られたバックアップは戻さない', async () => {
  const data = JSON.parse(await makeBackup());
  data.format = 99;
  otherBrowser();
  await assert.rejects(vault.restoreBackup(JSON.stringify(data), PW), /新しい版/);
});

test('ファイル名は日付だけ', () => {
  assert.equal(backupFileName('2026-11-29'), 'backup-2026-11-29.json');
});

test('最後のバックアップから2週間たったら知らせる', () => {
  assert.equal(backupDue('2026-11-15', '2026-01-01', '2026-11-28'), null); // 13日
  assert.equal(backupDue('2026-11-15', '2026-01-01', '2026-11-29'), 14);
  assert.equal(backupDue(null, '2026-11-20', '2026-11-29'), null); // 使い始めて9日
  assert.equal(backupDue(null, '2026-11-01', '2026-11-29'), 28); // 一度もしていない
  assert.equal(backupDue(null, null, '2026-11-29'), null);
});
