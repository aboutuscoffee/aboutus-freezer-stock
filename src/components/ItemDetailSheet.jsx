import Sheet from './Sheet';
import { expiryStatus, label } from '../lib/dates';

// 品目をタップしたときの詳細。lots は made_on の昇順（古い順）で、先頭が「先に使う」ロット
export default function ItemDetailSheet({ item, lots, onClose, onAdjust, onAdd, onEditLot }) {
  const total = lots.reduce((s, l) => s + l.quantity, 0);

  return (
    <Sheet title={`${item.name}　${total}個`} onClose={onClose}>
      {lots.length === 0 ? (
        <p className="no-stock">在庫なし</p>
      ) : (
        <ul className="lots">
          {lots.map((lot, i) => {
            const ex = expiryStatus(lot.expires_on);
            return (
              <li key={lot.id} className={`lot ${i === 0 ? 'first' : ''}`}>
                <button className="lot-info" onClick={() => onEditLot(lot)}>
                  <span className="made">
                    {i === 0 && lots.length > 1 && <span className="badge">先に使う</span>}
                    <span className={`shelf ${lot.location ? '' : 'unset'}`}>{lot.location ?? '段未設定'}</span>
                    {label(lot.made_on)} 仕込み
                  </span>
                  <span className={`expiry ${ex.tone}`}>
                    期限 {label(lot.expires_on)}・{ex.text}
                  </span>
                </button>
                <div className="stepper">
                  <button aria-label="1個減らす" onClick={() => onAdjust(lot, -1)}>−</button>
                  <span className="qty">{lot.quantity}</span>
                  <button aria-label="1個増やす" onClick={() => onAdjust(lot, 1)}>＋</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <button className="add-lot" onClick={onAdd}>＋ 仕込んだ分を追加</button>
    </Sheet>
  );
}
