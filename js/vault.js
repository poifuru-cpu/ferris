// 金庫: 鍵を持っている間(ロック解除中)だけ、復号したデータをメモリに置く。ロックしたら全部捨てる
import { db as idb } from './db.js';
import { KDF_ITERATIONS, SALT_BYTES, randomBytes, validatePassword, deriveKey, encryptJSON, decryptJSON } from './crypto.js';

export const SCHEMA = 1; // データの形の版。項目を増やす時はここを上げて migrate() で古い形を直す
export const MAX_FAILS = 5;
export const WAIT_MS = 30000;
const VERIFIER = { check: 'ferris' };

let store = idb;
let iterations = KDF_ITERATIONS;
let key = null;
let items = new Map();
const beforeLockHooks = new Set();

// テスト用: 保存先と鍵づくりの回数を差し替える
export function configure(opts = {}) {
  if (opts.store) store = opts.store;
  if (opts.iterations) iterations = opts.iterations;
}

function migrate(obj) {
  // 今は第1版の形だけ。版が上がったら、ここで古い形を新しい形に直す
  return { ...obj, v: SCHEMA };
}

function newId() {
  return crypto.randomUUID ? crypto.randomUUID() : [...randomBytes(16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function isUnlocked() {
  return key !== null;
}

export async function isSetUp() {
  return !!(await store.getMeta('kdf'));
}

export async function attempts() {
  return (await store.getMeta('attempts')) || { fails: 0, until: 0 };
}

export async function setup(password, initial = []) {
  const err = validatePassword(password);
  if (err) throw new Error(err);
  const salt = randomBytes(SALT_BYTES);
  const k = await deriveKey(password, salt, iterations);
  const verifier = await encryptJSON(k, VERIFIER);
  const recs = [];
  const mem = new Map();
  for (const obj of initial) {
    const id = newId();
    const data = { ...obj, v: SCHEMA };
    recs.push({ id, ...(await encryptJSON(k, data)) });
    mem.set(id, { ...data, id });
  }
  await store.replaceAll(
    { kdf: { salt, iterations, hash: 'SHA-256' }, verifier, schema: SCHEMA, attempts: { fails: 0, until: 0 } },
    recs,
  );
  key = k;
  items = mem;
}

// 戻り値: { ok: true } / { ok: false, remaining, waitUntil }
export async function unlock(password, now = Date.now()) {
  const a = await attempts();
  if (now < a.until) return { ok: false, remaining: 0, waitUntil: a.until };

  const kdf = await store.getMeta('kdf');
  const verifier = await store.getMeta('verifier');
  const k = await deriveKey(password, kdf.salt, kdf.iterations);
  try {
    await decryptJSON(k, verifier);
  } catch {
    const fails = a.fails + 1;
    if (fails >= MAX_FAILS) {
      const until = now + WAIT_MS;
      await store.setMeta('attempts', { fails: 0, until });
      return { ok: false, remaining: 0, waitUntil: until };
    }
    await store.setMeta('attempts', { fails, until: 0 });
    return { ok: false, remaining: MAX_FAILS - fails, waitUntil: 0 };
  }

  const mem = new Map();
  for (const rec of await store.getAllItems()) {
    mem.set(rec.id, { ...migrate(await decryptJSON(k, rec)), id: rec.id });
  }
  await store.setMeta('attempts', { fails: 0, until: 0 });
  key = k;
  items = mem;
  return { ok: true };
}

// ロックする前にやっておきたいこと(書きかけの保存など)を登録する
export function beforeLock(fn) {
  beforeLockHooks.add(fn);
  return () => beforeLockHooks.delete(fn);
}

export function lock() {
  for (const fn of beforeLockHooks) {
    try { fn(); } catch { /* ロックは必ず進める */ }
  }
  key = null;
  items = new Map();
}

function requireKey() {
  if (!key) throw new Error('ロック中です');
}

export function list(kind) {
  requireKey();
  return [...items.values()].filter((x) => !kind || x.kind === kind);
}

export function get(id) {
  requireKey();
  return items.get(id) || null;
}

export async function save(obj) {
  requireKey();
  const id = obj.id || newId();
  const { id: _drop, ...rest } = obj;
  const data = { ...rest, v: SCHEMA };
  const k = key;
  const rec = { id, ...(await encryptJSON(k, data)) };
  await store.putItem(rec);
  if (key === k) items.set(id, { ...data, id });
  return { ...data, id };
}

export async function remove(id) {
  requireKey();
  const old = items.get(id) || null;
  await store.deleteItem(id);
  items.delete(id);
  return old;
}

export async function changePassword(current, next) {
  requireKey();
  const err = validatePassword(next);
  if (err) throw new Error(err);
  const kdf = await store.getMeta('kdf');
  const verifier = await store.getMeta('verifier');
  const oldKey = await deriveKey(current, kdf.salt, kdf.iterations);
  try {
    await decryptJSON(oldKey, verifier);
  } catch {
    throw new Error('今のパスワードが違います');
  }
  const salt = randomBytes(SALT_BYTES);
  const k = await deriveKey(next, salt, iterations);
  const recs = [];
  for (const [id, obj] of items) {
    const { id: _drop, ...data } = obj;
    recs.push({ id, ...(await encryptJSON(k, data)) });
  }
  await store.replaceAll(
    { kdf: { salt, iterations, hash: 'SHA-256' }, verifier: await encryptJSON(k, VERIFIER), schema: SCHEMA },
    recs,
  );
  key = k;
}

export async function wipeAll() {
  await store.wipe();
  key = null;
  items = new Map();
}
