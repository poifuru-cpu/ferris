// メモ画面。上部のタブで「メモ」「行きたい」を切り替える(第2版でプロフィール・プレゼントが増える)
const tabs = [
  {
    id: 'memo',
    label: 'メモ',
    empty: '知ったこと・言われて嬉しかった一言を残しておく場所です。',
    ex: '例：好き … 甘すぎないチョコ／苦手 … 人混み／聞きたいこと … 小さい頃の夢',
  },
  {
    id: 'want',
    label: '行きたい',
    empty: '行きたい場所やデートの案をためておく場所です。',
    ex: '例：場所 … 海の見えるカフェ／プラン … 夜景を見てから屋台でごはん',
  },
];

let current = 'memo';

export function render(el) {
  const t = tabs.find((x) => x.id === current);
  el.innerHTML = `
    <div class="page-head"><h1>メモ</h1></div>
    <div class="subtabs" role="tablist">
      ${tabs
        .map(
          (x) =>
            `<button type="button" role="tab" data-sub="${x.id}" aria-selected="${x.id === current}">${x.label}</button>`,
        )
        .join('')}
    </div>
    <div role="tabpanel">
      <div class="empty">
        <p>${t.empty}</p>
        <p class="ex">${t.ex}</p>
      </div>
    </div>`;

  el.querySelectorAll('[data-sub]').forEach((b) =>
    b.addEventListener('click', () => {
      current = b.dataset.sub;
      render(el);
    }),
  );
}
