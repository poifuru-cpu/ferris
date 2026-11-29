// 暗号化のテスト(データはすべてダミー)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  KDF_ITERATIONS,
  validatePassword,
  deriveKey,
  encryptJSON,
  decryptJSON,
  randomBytes,
} from '../js/crypto.js';

const FAST = 1000; // テストを速くするための回数(本番は60万回)

test('パスワードの決まり: 8文字以上、数字だけは不可', () => {
  assert.ok(validatePassword('abc1234')); // 7文字
  assert.ok(validatePassword('12345678')); // 数字だけ
  assert.ok(validatePassword('１２３４５６７８')); // 全角の数字だけ
  assert.ok(validatePassword(''));
  assert.equal(validatePassword('abcd1234'), null);
  assert.equal(validatePassword('かんらんしゃ12'), null);
  assert.equal(validatePassword('12345678a'), null);
});

test('鍵づくりは PBKDF2 60万回', () => {
  assert.equal(KDF_ITERATIONS, 600000);
});

test('暗号化して、同じパスワードなら元に戻せる', async () => {
  const salt = randomBytes(16);
  const key = await deriveKey('dummy-pass-1', salt, FAST);
  const data = { kind: 'memo', text: 'ダミーのメモ', pinned: true };
  const box = await encryptJSON(key, data);
  const again = await deriveKey('dummy-pass-1', salt, FAST);
  assert.deepEqual(await decryptJSON(again, box), data);
});

test('パスワードが違うと開けない', async () => {
  const salt = randomBytes(16);
  const box = await encryptJSON(await deriveKey('dummy-pass-1', salt, FAST), { a: 1 });
  const wrong = await deriveKey('dummy-pass-2', salt, FAST);
  await assert.rejects(decryptJSON(wrong, box));
});

test('ソルトが違うと、同じパスワードでも別の鍵になる', async () => {
  const box = await encryptJSON(await deriveKey('dummy-pass-1', randomBytes(16), FAST), { a: 1 });
  const other = await deriveKey('dummy-pass-1', randomBytes(16), FAST);
  await assert.rejects(decryptJSON(other, box));
});

test('保存するたびにIVが変わり、同じ中身でも暗号文が変わる', async () => {
  const key = await deriveKey('dummy-pass-1', randomBytes(16), FAST);
  const a = await encryptJSON(key, { text: 'same' });
  const b = await encryptJSON(key, { text: 'same' });
  assert.equal(a.iv.length, 12);
  assert.notDeepEqual(a.iv, b.iv);
  assert.notDeepEqual(a.ct, b.ct);
});

test('暗号文の中に元の文字がそのまま残っていない', async () => {
  const key = await deriveKey('dummy-pass-1', randomBytes(16), FAST);
  const box = await encryptJSON(key, { text: 'secret-dummy-text', kind: 'memo' });
  const raw = Buffer.from(box.ct).toString('latin1');
  assert.ok(!raw.includes('secret-dummy-text'));
  assert.ok(!raw.includes('memo'));
});

test('書き換えられた暗号文は開けない', async () => {
  const key = await deriveKey('dummy-pass-1', randomBytes(16), FAST);
  const box = await encryptJSON(key, { a: 1 });
  box.ct[0] ^= 1;
  await assert.rejects(decryptJSON(key, box));
});

test('鍵は外に取り出せない', async () => {
  const key = await deriveKey('dummy-pass-1', randomBytes(16), FAST);
  assert.equal(key.extractable, false);
  await assert.rejects(crypto.subtle.exportKey('raw', key));
});

test('本番の回数(60万回)でも鍵が作れる', async () => {
  const key = await deriveKey('dummy-pass-1', randomBytes(16));
  const box = await encryptJSON(key, { ok: true });
  assert.deepEqual(await decryptJSON(key, box), { ok: true });
});
