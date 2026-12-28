import { useState } from 'react';
import Sheet from './Sheet';
import { addDays, today } from '../lib/dates';

// 仕込みロットの追加・編集。期限は「仕込み日＋保存日数」で自動入力し、手で変えることもできる。
// 保存日数が 0 の品目（チーズなど、元の袋の期限をそのまま使うもの）は自動入力せず、必ず手で入れる
export default function LotSheet({ item, lot, onClose, onSave, onDelete }) {
  const manual = !item.shelf_life_days;
  const [madeOn, setMadeOn] = useState(lot?.made_on ?? today());
  const [expiresOn, setExpiresOn] = useState(lot?.expires_on ?? (manual ? '' : addDays(today(), item.shelf_life_days)));
  const [expiryTouched, setExpiryTouched] = useState(!!lot);
  const [quantity, setQuantity] = useState(lot?.quantity ?? '');
  const [location, setLocation] = useState(lot?.location ?? null);
  const [saving, setSaving] = useState(false);

  function changeMadeOn(v) {
    setMadeOn(v);
    if (!manual && !expiryTouched && v) setExpiresOn(addDays(v, item.shelf_life_days));
  }

  const qty = parseInt(quantity, 10);
  // 新しく入れる分は置いた段を必ず選ぶ（以前からある段未設定の分は空のままでも保存できる）
  const valid = madeOn && expiresOn && qty > 0 && (location || lot);

  async function submit(e) {
    e.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    await onSave({ made_on: madeOn, expires_on: expiresOn, quantity: qty, location });
    setSaving(false);
  }

  return (
    <Sheet title={lot ? `${item.name} を編集` : `${item.name} を追加`} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label>
          <span>仕込み日</span>
          <input type="date" value={madeOn} onChange={(e) => changeMadeOn(e.target.value)} required />
        </label>
        <label>
          <span>期限 {!lot && !manual && <small>（仕込み日＋{item.shelf_life_days}日）</small>}</span>
          <input
            type="date"
            value={expiresOn}
            onChange={(e) => {
              setExpiresOn(e.target.value);
              setExpiryTouched(true);
            }}
            required
          />
          {manual && !expiresOn && <small className="need">袋やブロックに書いてある期限を入れてください</small>}
        </label>
        <label>
          <span>個数</span>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            autoFocus={!lot}
            required
          />
        </label>
        <div className="field">
          <span>置いた段</span>
          <div className="segmented" role="radiogroup" aria-label="置いた段">
            {['上段', '下段'].map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={location === v}
                className={location === v ? 'on' : ''}
                onClick={() => setLocation(v)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        <button className="btn primary block" disabled={!valid || saving}>
          {saving ? '保存中…' : lot ? '更新する' : '追加する'}
        </button>
        {onDelete && (
          <button
            type="button"
            className="btn danger block"
            onClick={() => confirm('この仕込み分を削除しますか？') && onDelete()}
          >
            この仕込み分を削除
          </button>
        )}
      </form>
    </Sheet>
  );
}
