// アプリの設定(付き合った日・非表示の行事など)。これも暗号化して保存される
import * as vault from './vault.js';

export function getPrefs() {
  return vault.list('settings')[0] || { kind: 'settings', startDate: null, hiddenEvents: [] };
}

export async function setPrefs(patch) {
  return vault.save({ ...getPrefs(), ...patch, kind: 'settings' });
}
