import { useState } from 'react';
import Sheet from './Sheet';
import { CATEGORIES } from './ItemsSheet';
import { label } from '../lib/dates';

const CART_KEY = 'fs-takecart-v1';
const COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function loadCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) ?? [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {}
}

// 取り出し専用の入力欄。品目を選ぶ→個数を1〜10から選ぶ→追加、を繰り返して最後にまとめて登録する。
// 品目選びは押し間違えないよう、行を大きくとった一覧シートから選ぶ（スマホ標準のドロップダウンは使わない）
export default function TakeOutPanel({ items, lots, onSubmit }) {
  const [itemId, setItemId] = useState(null);
  const [count, setCount] = useState(1);
  const [cart, setCartState] = useState(loadCart); // 登録前の一時リスト。閉じても消えないよう端末に保存
  const [picking, setPicking] = useState(false);

  const stockOf = (id) => lots.filter((l) => l.item_id === id).reduce((s, l) => s + l.quantity, 0);
  const firstLotOf = (id) => lots.find((l) => l.item_id === id && l.quantity > 0);
  const selected = items.find((i) => i.id === itemId);
  const validCart = cart.filter((c) => items.some((i) => i.id === c.item_id));
  const cartTotal = validCart.reduce((s, c) => s + c.count, 0);

  function setCart(next) {
    saveCart(next);
    setCartState(next);
  }

  function add() {
    if (!selected) return;
    const exists = cart.find((c) => c.item_id === itemId);
    setCart(
      exists
        ? cart.map((c) => (c.item_id === itemId ? { ...c, count: c.count + count } : c))
        : [...cart, { item_id: itemId, count }]
    );
    setItemId(null);
    setCount(1);
  }

  function submit() {
    if (validCart.length === 0) return;
    onSubmit(validCart.map((c) => ({ item: items.find((i) => i.id === c.item_id), count: c.count })));
    setCart([]);
  }

  const first = selected && firstLotOf(selected.id);

  return (
    <section className="takeout">
      <h2 className="takeout-title">取り出し登録</h2>

      <button className={`pick ${selected ? 'chosen' : ''}`} onClick={() => setPicking(true)}>
        {selected ? (
          <span className="pick-text">
            <span className="pick-name">{selected.name}</span>
            {first && (
              <span className="pick-sub">
                先に使う <b>{first.location ?? '段未設定'}</b>・{label(first.made_on)}仕込み
              </span>
            )}
          </span>
        ) : (
          <span className="pick-placeholder">品目を選ぶ</span>
        )}
        <span className="pick-chev" aria-hidden="true">▾</span>
      </button>

      <div className="counts" role="radiogroup" aria-label="取り出した数">
        {COUNTS.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={count === n}
            className={count === n ? 'on' : ''}
            onClick={() => setCount(n)}
          >
            {n}
          </button>
        ))}
      </div>

      <button className="btn block add-cart" disabled={!selected} onClick={add}>
        {selected ? `${selected.name} を${count}個 追加` : '品目を選ぶと追加できます'}
      </button>

      {validCart.length > 0 && (
        <ul className="cart">
          {validCart.map((c) => {
            const item = items.find((i) => i.id === c.item_id);
            return (
              <li key={c.item_id}>
                <span className="cart-name">{item.name}</span>
                <span className="cart-count">{c.count}個</span>
                <button
                  className="cart-remove"
                  aria-label={`${item.name} を取り消す`}
                  onClick={() => setCart(cart.filter((x) => x.item_id !== c.item_id))}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button className="btn primary block" disabled={validCart.length === 0} onClick={submit}>
        まとめて登録（{cartTotal}個）
      </button>

      {picking && (
        <Sheet title="品目を選ぶ" onClose={() => setPicking(false)}>
          {CATEGORIES.map((category) => {
            const group = items.filter((i) => (i.category ?? 'お菓子') === category);
            if (group.length === 0) return null;
            return (
              <div key={category} className="pick-group">
                <h4>{category}</h4>
                {group.map((item) => {
                  const stock = stockOf(item.id);
                  const f = firstLotOf(item.id);
                  return (
                    <button
                      key={item.id}
                      className={`pick-row ${item.id === itemId ? 'on' : ''}`}
                      disabled={stock === 0}
                      onClick={() => {
                        setItemId(item.id);
                        setPicking(false);
                      }}
                    >
                      <span className="pick-row-name">{item.name}</span>
                      <span className="pick-row-sub">
                        {f ? (
                          <>
                            <b>{f.location ?? '段未設定'}</b>・{stock}個
                          </>
                        ) : (
                          '在庫なし'
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </Sheet>
      )}
    </section>
  );
}
