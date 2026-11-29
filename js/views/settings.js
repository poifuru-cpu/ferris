import { icon } from '../icons.js';
import { APP_VERSION } from '../version.js';
import { toast } from '../util.js';

// 中身はステップ2〜6で作る。今は並びと見た目だけ
const rows = [
  { label: '付き合った日', step: 3 },
  { label: 'パスワード変更', step: 2 },
  { label: 'バックアップ', step: 6 },
  { label: '行事の表示切り替え', step: 5 },
];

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
    <p class="app-version">Ferris ${APP_VERSION}</p>`;

  el.querySelectorAll('[data-step]').forEach((b) =>
    b.addEventListener('click', () => toast(`ステップ${b.dataset.step}で作ります`)),
  );
}
