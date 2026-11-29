// 暗号化の道具(ブラウザ標準の Web Crypto API だけを使う。外部のライブラリは使わない)
// 鍵: パスワード + ランダムなソルト → PBKDF2(SHA-256、60万回) → AES-GCM 256ビット
// 暗号化: 保存のたびに新しいランダムなIV(12バイト)を使う
// パスワード自体はどこにも保存しない。鍵はメモリの中だけに置き、取り出せない設定にする

export const KDF_ITERATIONS = 600000;
export const SALT_BYTES = 16;
const IV_BYTES = 12;

const enc = new TextEncoder();
const dec = new TextDecoder();

// バックアップのファイル(文字)にするための変換
export function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(str) {
  const s = atob(str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function randomBytes(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}

// パスワードの決まり: 8文字以上、数字だけは不可。問題なければ null を返す
export function validatePassword(pw) {
  const s = String(pw ?? '');
  if ([...s].length < 8) return '8文字以上にしてください';
  if (/^\p{Nd}+$/u.test(s)) return '数字だけのパスワードは使えません';
  return null;
}

export async function deriveKey(password, salt, iterations = KDF_ITERATIONS) {
  const base = await crypto.subtle.importKey(
    'raw',
    enc.encode(String(password).normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false, // 鍵を外に取り出せないようにする
    ['encrypt', 'decrypt'],
  );
}

export async function encryptJSON(key, value) {
  const iv = randomBytes(IV_BYTES);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value)));
  return { iv, ct: new Uint8Array(ct) };
}

// 鍵が違う・中身が書き換えられている時は例外になる
export async function decryptJSON(key, { iv, ct }) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
  return JSON.parse(dec.decode(pt));
}
