// お試し版（npm run demo）専用。vite.config.js が db.js の代わりにこれを読み込む。
// サーバーには一切つながらず、見本データをこの端末の中だけに保存する。公開版には含まれない。
import { addDays, today } from './dates';
import { applyOp } from './store';

const KEY = 'fs-demo-db-2';

function seed() {
  const d = (n) => addDays(today(), n);
  const items = [];
  const lots = [];
  // [名前, カテゴリ, 保存日数（0は期限を手で入力）, [[何日前に仕込んだか, 個数, 段], …]]
  [
    ['レモン', 'お菓子', 30, [[5, 18, '上段']]],
    ['バナナ', 'お菓子', 30, [[7, 22, '上段']]],
    ['レーズンバター', 'お菓子', 30, [[10, 16, '上段'], [3, 25, '下段']]],
    ['バスク', 'お菓子', 30, [[9, 12, '上段'], [6, 23, '上段'], [2, 24, '下段']]],
    ['パイナップル', 'お菓子', 30, [[6, 71, '上段']]],
    ['ケークサレ', 'お菓子', 30, [[8, 26, '上段']]],
    ['コンフィチュール', 'お菓子', 30, [[27, 4, '上段']]],
    ['生ハム', 'お菓子', 30, [[4, 7, '上段']]],
    ['チーズ', 'お菓子', 0, [[11, 103, '上段'], [4, 100, '下段']]],
    ['レモンカット', 'お菓子', 30, [[5, 41, '上段']]],
    ['バナナカット', 'お菓子', 30, [[7, 43, '上段']]],
    ['ティラミス', 'お菓子', 30, []],
    ['見本の生地A', '仕込み', 30, [[12, 60, '下段'], [3, 40, '下段']]],
    ['見本の生地B', '仕込み', 14, [[6, 35, '下段']]],
  ].forEach(([name, category, shelf_life_days, ls], i) => {
    const id = `demo-item-${i}`;
    items.push({ id, name, category, shelf_life_days, sort_order: i, created_at: '2026-01-01' });
    ls.forEach(([ago, quantity, location], j) =>
      lots.push({ id: `demo-lot-${i}-${j}`, item_id: id, made_on: d(-ago), expires_on: d((shelf_life_days || 60) - ago), quantity, location, created_at: '2026-01-01' })
    );
  });
  const takes = [[2, 4, 2], [3, 4, 2], [3, 3, 5], [5, 5, 3], [9, 4, 5], [10, 1, 4]].map(([item, ago, count], i) => ({
    id: `demo-take-${i}`, item_id: `demo-item-${item}`, count, taken_on: d(-ago),
  }));
  return { items, lots, takes };
}

const load = () => JSON.parse(localStorage.getItem(KEY)) ?? seed();
const run = (type) => async (payload) => localStorage.setItem(KEY, JSON.stringify(applyOp(load(), { id: payload.id, type, payload })));

export async function fetchAll() {
  const s = load();
  return { ...s, lots: s.lots.filter((l) => l.quantity > 0) };
}
export const saveItem = run('saveItem');
export const addLot = run('addLot');
export const takeItem = run('take');
export const deleteItem = (id) => run('deleteItem')({ id });
export const deleteLot = (id) => run('deleteLot')({ id });
export const deleteTake = (id) => run('deleteTake')({ id });
export const updateLot = (id, fields) => run('updateLot')({ id, fields });
export const adjustLot = (id, delta) => run('adjust')({ id, delta });
