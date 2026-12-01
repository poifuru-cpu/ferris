// メモの決まりごと(画面に依存しない部分。テストしやすいようにここにまとめる)
//   形: { kind:'memo', category, text, details:[], answer, date:'YYYY-MM-DD', pinned, createdAt, updatedAt }

export const CATEGORIES = [
  { id: 'like', label: '好き', ex: '例：甘すぎないチョコ／白い花' },
  { id: 'dislike', label: '苦手・嫌い', ex: '例：人混み／えびアレルギー(ピン留めしておくと安心)' },
  { id: 'ask', label: '聞きたいこと', ex: '例：小さい頃の夢は？／行ってみたい国は？' },
  { id: 'quote', label: '嬉しかった言葉', ex: '例：言われて嬉しかった一言、笑った一言' },
  { id: 'other', label: 'その他', ex: '例：どれにも当てはまらないこと' },
];

export const DEFAULT_CATEGORY = 'like';

export function categoryLabel(id) {
  return (CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1]).label;
}

export function isAnswered(memo) {
  return memo.category === 'ask' && !!(memo.answer && memo.answer.trim());
}

// 新しい順(メモした日 → 書いた時刻)
function byNewest(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return (b.createdAt || 0) - (a.createdAt || 0);
}

// メモ画面: ピン留めを一番上に、残りは新しい順。category を渡すとその種類だけ
export function timeline(memos, category = null) {
  const list = memos.filter((m) => !category || m.category === category);
  return {
    pinned: list.filter((m) => m.pinned).sort(byNewest),
    rest: list.filter((m) => !m.pinned).sort(byNewest),
  };
}

// ホーム: 最近書いたメモ(書いた時刻の新しい順)
export function recent(memos, n = 3) {
  return [...memos].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, n);
}

// 入力された内容からメモを作る。内容が空なら null
export function buildMemo(fields, { now = Date.now(), existing = null } = {}) {
  const text = String(fields.text || '').trim();
  if (!text) return null;
  const category = CATEGORIES.some((c) => c.id === fields.category) ? fields.category : DEFAULT_CATEGORY;
  // くわしく(寿司 → サーモン、えんがわ…)。入力欄に書いたまま「足す」を押していないものも入れる
  const details = [];
  for (const d of [...(fields.details || []), fields.detailDraft || '']) {
    const s = String(d).trim();
    if (s && !details.includes(s)) details.push(s);
  }
  return {
    ...(existing || {}),
    kind: 'memo',
    category,
    text,
    details,
    answer: category === 'ask' ? String(fields.answer || '').trim() : '',
    date: fields.date,
    pinned: !!fields.pinned,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}
