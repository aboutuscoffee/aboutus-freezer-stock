import { expiryStatus, label } from '../lib/dates';

// lots は made_on の昇順（古い順）で渡ってくる。先頭が「先に使う」ロット
// 閉じた状態は1行（名前・どこから取るか・合計）にして、在庫量を一覧でひと目で見られるようにする。
// 取り出しの記録は一覧上の「取り出し登録」で行う
export default function ItemCard({ item, lots, open, onToggle, onAdjust, onAdd, onEditLot }) {
  const total = lots.reduce((s, l) => s + l.quantity, 0);
  const first = lots[0];
  const nearExpiry = lots.some((l) => expiryStatus(l.expires_on).tone !== 'ok');

  return (
    <section className={`card ${total === 0 ? 'empty' : ''} ${open ? 'open' : ''}`}>
      <button className="card-head" onClick={onToggle} aria-expanded={open}>
        <span className="chev" aria-hidden="true">▾</span>
        <span className="card-title">
          <h2>{item.name}</h2>
          <span className="card-sub">
            {first ? (
              <>
                先に使う <b>{first.location ?? '段未設定'}</b>・{label(first.made_on)}仕込み
                {nearExpiry && <span className="warn"> 期限近い</span>}
              </>
            ) : (
              '在庫なし'
            )}
          </span>
        </span>
        <span className="card-total">
          <span className="num">{total}</span>
          <span className="unit">個</span>
        </span>
      </button>

      {open && (
        <div className="card-body">
          {lots.length > 0 && (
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
        </div>
      )}
    </section>
  );
}
