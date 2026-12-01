// 金庫: 鍵を持っている間(ロック解除中)だけ、復号したデータをメモリに置く。ロックしたら全部捨てる
import { db as idb } from './db.js';
import {
  KDF_ITERATIONS,
  SALT_BYTES,
  randomBytes,
  validatePassword,
  deriveKey,
  encryptJSON,
  decryptJSON,
  toB64,
  fromB64,
} from './crypto.js';

export const SCHEMA = 2; // データの形の版。項目を増やす時はここを上げて migrate() で古い形を直す
// 1 → 2: メモに details(くわしく)を足した
export const MAX_FAILS = 5;
export const WAIT_MS = 30000;
const VERIFIER = { check: 'ferris' };

let store = idb;
let iterations = KDF_ITERATIONS;
let key = null;
let items = new Map();
let lastBackup = null; // 最後にバックアップした日(日付だけなので暗号化しない)
const beforeLockHooks = new Set();

// テスト用: 保存先と鍵づくりの回数を差し替える
export function configure(opts = {}) {
  if (opts.store) store = opts.store;
  if (opts.iterations) iterations = opts.iterations;
}

// 古い形で保存されたデータを、今の形に直す(保存し直すのは、次にそのデータを保存した時)
export function migrate(obj) {
  const out = { ...obj };
  if (out.kind === 'memo' && !Array.isArray(out.details)) out.details = [];
  out.v = SCHEMA;
  return out;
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
    const data = migrate(obj);
    recs.push({ id, ...(await encryptJSON(k, data)) });
    mem.set(id, { ...data, id });
  }
  await store.replaceAll(
    { kdf: { salt, iterations, hash: 'SHA-256' }, verifier, schema: SCHEMA, attempts: { fails: 0, until: 0 }, lastBackup: null },
    recs,
  );
  key = k;
  items = mem;
  lastBackup = null;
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
  lastBackup = (await store.getMeta('lastBackup')) || null;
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
  const data = migrate(rest);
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
  lastBackup = null;
}

/* ---------- バックアップ ---------- */
// 暗号化したまま書き出す。開くにはバックアップした時のパスワードが要る
//   { app, format, schema, exportedAt, kdf:{salt,iterations,hash}, verifier:{iv,ct}, items:[{id,iv,ct}] }

export const BACKUP_FORMAT = 1;

export function lastBackupDate() {
  return lastBackup;
}

export async function markBackedUp(dateISO) {
  lastBackup = dateISO;
  await store.setMeta('lastBackup', dateISO);
}

export async function exportBackup(todayISO) {
  requireKey();
  const kdf = await store.getMeta('kdf');
  const verifier = await store.getMeta('verifier');
  const recs = await store.getAllItems();
  const box = (b) => ({ iv: toB64(b.iv), ct: toB64(b.ct) });
  return JSON.stringify({
    app: 'ferris',
    format: BACKUP_FORMAT,
    schema: (await store.getMeta('schema')) || SCHEMA,
    exportedAt: todayISO,
    kdf: { salt: toB64(kdf.salt), iterations: kdf.iterations, hash: kdf.hash },
    verifier: box(verifier),
    items: recs.map((r) => ({ id: r.id, ...box(r) })),
  });
}

// バックアップの中身で、今のデータをすべて置き換える。成功したらロック解除した状態になる
export async function restoreBackup(text, password) {
  const notBackup = () => new Error('Ferrisのバックアップのファイルではありません');
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw notBackup();
  }
  if (!data || data.app !== 'ferris' || !data.kdf || !data.verifier || !Array.isArray(data.items)) throw notBackup();
  if (data.format > BACKUP_FORMAT || data.schema > SCHEMA) {
    throw new Error('新しい版のアプリで作られたバックアップです。アプリを更新してから戻してください');
  }

  let salt, verifier, recs;
  try {
    const unbox = (b) => ({ iv: fromB64(b.iv), ct: fromB64(b.ct) });
    salt = fromB64(data.kdf.salt);
    verifier = unbox(data.verifier);
    recs = data.items.map((r) => ({ id: String(r.id), ...unbox(r) }));
  } catch {
    throw new Error('ファイルが壊れています');
  }

  const k = await deriveKey(password, salt, data.kdf.iterations);
  try {
    await decryptJSON(k, verifier);
  } catch {
    throw new Error('パスワードが違います(バックアップした時のパスワードを入れてください)');
  }

  // 全部開けることを確かめてから置き換える(途中で壊れていたら何も変えない)
  const mem = new Map();
  for (const r of recs) {
    try {
      mem.set(r.id, { ...migrate(await decryptJSON(k, r)), id: r.id });
    } catch {
      throw new Error('ファイルが壊れています');
    }
  }
  const backedUp = /^\d{4}-\d{2}-\d{2}$/.test(data.exportedAt || '') ? data.exportedAt : null;
  await store.replaceAll(
    {
      kdf: { salt, iterations: data.kdf.iterations, hash: 'SHA-256' },
      verifier,
      schema: SCHEMA,
      attempts: { fails: 0, until: 0 },
      lastBackup: backedUp,
    },
    recs,
  );
  key = k;
  items = mem;
  lastBackup = backedUp;
}
