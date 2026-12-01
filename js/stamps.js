// スタンプカード: 行きたいリストで「行った」にしたものが、行った日の順に1つずつスタンプになる。10個で1枚
export const PER_CARD = 10;

export function stampCards(wants, per = PER_CARD) {
  const done = wants
    .filter((w) => w.visited && w.visitedDate)
    .sort((a, b) => {
      if (a.visitedDate !== b.visitedDate) return a.visitedDate < b.visitedDate ? -1 : 1;
      return (a.updatedAt || 0) - (b.updatedAt || 0);
    })
    .map((w) => ({ id: w.id, name: w.name, date: w.visitedDate }));

  const cards = [];
  for (let i = 0; i < done.length; i += per) {
    const stamps = done.slice(i, i + per);
    cards.push({ no: cards.length + 1, stamps, full: stamps.length === per });
  }
  // いっぱいになったら(または1つもなければ)、次の空のカードを用意する
  if (!cards.length || cards[cards.length - 1].full) cards.push({ no: cards.length + 1, stamps: [], full: false });
  return { cards, total: done.length };
}
