import { useState } from 'react';
import Sheet from './Sheet';

// DBの値はそのまま（お菓子／仕込み）、画面ではタブと同じ名前で表示する
export const CATEGORIES = ['お菓子', '仕込み'];
export const CATEGORY_LABEL = { お菓子: 'スタッフ', 仕込み: '仕込み' };

function ItemRow({ item, category, onSave, onDelete }) {
  const [name, setName] = useState(item?.name ?? '');
  const [days, setDays] = useState(item ? item.shelf_life_days || '' : 30); // 空欄（保存時は0）＝期限を手で入れる品目;
  const isNew = !item;
  const dirty = isNew ? name.trim() : name.trim() !== item.name || Number(days) !== item.shelf_life_days;

  function submit(e) {
    e.preventDefault();
    if (!name.trim() || !(Number(days) >= 0)) return;
    onSave({ ...item, category: item?.category ?? category, name: name.trim(), shelf_life_days: Number(days) });
    if (isNew) setName('');
  }

  return (
    <form className="item-row" onSubmit={submit}>
      <input placeholder={isNew ? '新しい品目の名前' : ''} value={name} onChange={(e) => setName(e.target.value)} />
      <label className="days">
        <input type="number" inputMode="numeric" min="1" placeholder="手" aria-label="期限までの日数（空欄は手で入力）" value={days} onChange={(e) => setDays(e.target.value)} />
        <span>日</span>
      </label>
      {!isNew && (
        // カテゴリは切り替えた時点で保存する（保存ボタン不要）
        <select
          className="category"
          value={item.category ?? 'お菓子'}
          onChange={(e) => onSave({ ...item, category: e.target.value })}
          aria-label={`${item.name} のカテゴリ`}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
          ))}
        </select>
      )}
      {dirty ? (
        <button className="btn primary small">{isNew ? '追加' : '保存'}</button>
      ) : (
        !isNew && (
          <button
            type="button"
            className="btn danger small"
            onClick={() => confirm(`${item.name} を削除しますか？\n在庫の記録もすべて消えます。`) && onDelete(item)}
          >
            削除
          </button>
        )
      )}
    </form>
  );
}

export default function ItemsSheet({ items, onClose, onSave, onDelete, first }) {
  return (
    <Sheet title="品目の登録・編集" onClose={onClose}>
      <p className="hint">「日」は仕込み日から期限までの日数です。追加時の期限に自動で入ります。空欄（「手」と表示）にすると、追加のたびに期限を手で入れる形になります。右の「スタッフ／仕込み」を切り替えると、すぐにそのタブへ移動します。</p>
      {[first, ...CATEGORIES.filter((c) => c !== first)].map((category) => (
        <div key={category} className="item-group">
          <h4>{CATEGORY_LABEL[category]}</h4>
          <div className="item-rows">
            {items
              .filter((i) => (i.category ?? 'お菓子') === category)
              .map((item) => (
                <ItemRow
                  key={item.id + item.name + item.shelf_life_days}
                  item={item}
                  category={category}
                  onSave={onSave}
                  onDelete={onDelete}
                />
              ))}
            <ItemRow key={'new-' + category} category={category} onSave={(i) => onSave({ ...i, sort_order: items.length })} />
          </div>
        </div>
      ))}
    </Sheet>
  );
}
