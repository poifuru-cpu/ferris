// 行きたいリスト: 行きたい場所とデートの案を1つのリストで管理する
//   形: { kind:'want', type:'place'|'plan', name, heardDate, note, visited, visitedDate, createdAt, updatedAt }

export const WANT_TYPES = [
  { id: 'place', label: '場所', ex: '例：海の見えるカフェ／駅前の新しいパン屋' },
  { id: 'plan', label: 'プラン', ex: '例：夜景を見てから屋台でごはん' },
];

export function wantTypeLabel(id) {
  return (WANT_TYPES.find((t) => t.id === id) || WANT_TYPES[0]).label;
}

export function buildWant(fields, { now = Date.now(), existing = null, today } = {}) {
  const name = String(fields.name || '').trim();
  if (!name) return { error: '名前を書いてください' };
  const type = WANT_TYPES.some((t) => t.id === fields.type) ? fields.type : 'place';
  const visited = !!fields.visited;
  return {
    ...(existing || {}),
    kind: 'want',
    type,
    name,
    heardDate: fields.heardDate || today,
    note: String(fields.note || '').trim(),
    visited,
    visitedDate: visited ? fields.visitedDate || today : null,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}

// 「行った」にする: 今日の日付を記録する
export function markVisited(want, today, now = Date.now()) {
  return { ...want, visited: true, visitedDate: today, updatedAt: now };
}

// まだ行っていないもの(聞いた日の新しい順)と、行ったもの(行った日の新しい順)
export function wantList(list, type = null) {
  const items = list.filter((w) => !type || w.type === type);
  const newest = (key) => (a, b) => {
    if ((a[key] || '') !== (b[key] || '')) return (a[key] || '') < (b[key] || '') ? 1 : -1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  };
  return {
    todo: items.filter((w) => !w.visited).sort(newest('heardDate')),
    done: items.filter((w) => w.visited).sort(newest('visitedDate')),
  };
}
