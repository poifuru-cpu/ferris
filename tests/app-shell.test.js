// 土台のチェック: オフライン用の保存リストに漏れがないか、外部に通信していないか
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url));
const sw = readFileSync(join(root, 'sw.js'), 'utf8');

function listFiles(dir) {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const p = join(dir, name);
    return statSync(join(root, p)).isDirectory() ? listFiles(p) : [p.split(sep).join('/')];
  });
}

const readList = (name) =>
  JSON.parse(
    sw.match(new RegExp(`const ${name} = (\\[[\\s\\S]*?\\]);`))[1].replace(/'/g, '"').replace(/,\s*\]/, ']'),
  );
const swFiles = [...readList('FILES'), ...readList('FONTS')];

test('sw.js と js/version.js の版番号がそろっている', () => {
  const swVer = sw.match(/const VERSION = '([^']+)'/)[1];
  const appVer = readFileSync(join(root, 'js/version.js'), 'utf8').match(/APP_VERSION = '([^']+)'/)[1];
  assert.equal(swVer, appVer);
});

test('保存リストのファイルがすべて存在する', () => {
  for (const f of swFiles) {
    if (f === './') continue;
    assert.ok(existsSync(join(root, f)), `${f} がありません`);
  }
});

test('アプリのファイルが .gitignore で除外されていない(公開先で欠けない)', () => {
  let ignored = '';
  try {
    ignored = execSync(`git check-ignore ${swFiles.filter((f) => f !== './').join(' ')}`, { cwd: root, encoding: 'utf8' });
  } catch (err) {
    // 終了コード1 = 除外されているファイルなし(正常)。git がない環境では確かめない
    ignored = err.status === 1 ? '' : err.stdout || '';
  }
  assert.equal(ignored.trim(), '', `除外されている: ${ignored}`);
});

test('アプリのファイルがすべて保存リストに入っている(オフラインで欠けない)', () => {
  const needed = [
    ...listFiles('js'),
    ...listFiles('css'),
    ...listFiles('fonts').filter((f) => f.endsWith('.woff2')),
    ...listFiles('icons'),
  ];
  for (const f of needed) assert.ok(swFiles.includes(f), `${f} が sw.js の FILES にありません`);
});

test('文字コードが正しい(先頭にBOMがなく、文字化けしていない)', () => {
  const files = ['index.html', 'sw.js', 'manifest.webmanifest', 'package.json', ...listFiles('js'), ...listFiles('css')];
  for (const f of files) {
    const buf = readFileSync(join(root, f));
    assert.ok(!(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf), `${f} の先頭にBOM`);
    const text = buf.toString('utf8');
    assert.ok(!text.includes('�'), `${f} が文字化け`);
    // UTF-8 を Shift_JIS として読み違えた時に出る字(縺 繧 繝)がない
    assert.ok(!/[縺繧繝]/.test(text), `${f} が文字化け(Shift_JISとして読まれた跡)`);
  }
});

test('外部のサイトに通信するURLが書かれていない', () => {
  const files = ['index.html', 'sw.js', 'manifest.webmanifest', ...listFiles('js'), ...listFiles('css')];
  for (const f of files) {
    const text = readFileSync(join(root, f), 'utf8');
    const urls = text.match(/https?:\/\/[^\s'")]+/g) || [];
    const external = urls.filter((u) => !u.startsWith('http://www.w3.org/'));
    assert.deepEqual(external, [], `${f} に外部URL`);
  }
});
