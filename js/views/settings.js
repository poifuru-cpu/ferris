import { icon } from '../icons.js';
import { APP_VERSION } from '../version.js';
import { toast, offlineReady } from '../util.js';

// 中身はステップ2〜6で作る。今は並びと見た目だけ
const rows = [
  { label: '付き合った日', step: 3 },
  { label: 'パスワード変更', step: 2 },
  { label: 'バックアップ', step: 6 },
  { label: '行事の表示切り替え', step: 5 },
];

async function updateOfflineStatus() {
  const el = document.getElementById('offline-status');
  if (!el) return;
  const ready = await offlineReady();
  el.querySelector('.v').textContent = ready ? '完了' : '準備中';
  document.getElementById('offline-help').hidden = ready;
}
// 準備が終わった時(サービスワーカーが動き始めた時)に表示を変える
document.addEventListener('offline-status', updateOfflineStatus);

export function render(el) {
  el.innerHTML = `
    <div class="page-head"><h1>設定</h1></div>
    <ul class="list">
      ${rows
        .map(
          (r) => `
        <li>
          <button type="button" class="row" data-step="${r.step}">
            <span>${r.label}</span>
            <span class="v">準備中${icon('chevronR')}</span>
          </button>
        </li>`,
        )
        .join('')}
    </ul>
    <ul class="list list-gap">
      <li>
        <div class="row" id="offline-status">
          <span>電波なしで開く準備</span>
          <span class="v">確認中</span>
        </div>
      </li>
    </ul>
    <p class="list-note sub" id="offline-help" hidden>電波のある所で、ホーム画面のアイコンから開いたまま少し待つと「完了」になります。</p>
    <p class="app-version">Ferris ${APP_VERSION}</p>`;

  el.querySelectorAll('[data-step]').forEach((b) =>
    b.addEventListener('click', () => toast(`ステップ${b.dataset.step}で作ります`)),
  );
  updateOfflineStatus();
}
