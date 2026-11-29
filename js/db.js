// IndexedDB への保存。ここに入るのは暗号化済みのデータと、鍵を作るための材料(ソルト等)だけ
//   meta  : kdf(ソルト・回数) / verifier(パスワード確認用の暗号文) / schema(データの形の版) / attempts(間違えた回数)
//   items : { id, iv, ct } … 中身(種類も含む)はすべて暗号文の中

const DB_NAME = 'ferris';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
        if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let result;
    const r = fn(t);
    if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('保存できませんでした'));
  });
}

export const db = {
  getMeta: (key) => run(['meta'], 'readonly', (t) => t.objectStore('meta').get(key)),
  setMeta: (key, value) => run(['meta'], 'readwrite', (t) => { t.objectStore('meta').put(value, key); }),
  getAllItems: () => run(['items'], 'readonly', (t) => t.objectStore('items').getAll()),
  putItem: (rec) => run(['items'], 'readwrite', (t) => { t.objectStore('items').put(rec); }),
  deleteItem: (id) => run(['items'], 'readwrite', (t) => { t.objectStore('items').delete(id); }),
  // パスワード変更や初期設定で、全部を1回でまとめて書き換える(途中で失敗したら何も変わらない)
  replaceAll: (meta, items) =>
    run(['meta', 'items'], 'readwrite', (t) => {
      const ms = t.objectStore('meta');
      for (const [k, v] of Object.entries(meta)) ms.put(v, k);
      const is = t.objectStore('items');
      is.clear();
      for (const rec of items) is.put(rec);
    }),
  wipe: () =>
    run(['meta', 'items'], 'readwrite', (t) => {
      t.objectStore('meta').clear();
      t.objectStore('items').clear();
    }),
};
