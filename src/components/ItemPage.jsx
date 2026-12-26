import { expiryStatus, label, shortDate } from '../lib/dates';

// 品目名を押したときの画面。lots は仕込み日の古い順で、先頭が「先に使う」分
export default function ItemPage({ item, lots, takes, onAdjust, onAdd, onEditLot }) {
  const total = lots.reduce((s, l) => s + l.quantity, 0);
  const byDay = {};
  for (const t of takes) byDay[t.taken_on] = (byDay[t.taken_on] || 0) + t.count;
  const days = Object.keys(byDay).sort().reverse().slice(0, 7);

  return (
    <main>
      <div className="item-total">
        <b>{total}</b>個
        <small>{lots.length ? `仕込み${lots.length}回分` : '在庫なし'}</small>
      </div>

      {lots.length > 0 && <h2 className="sec">仕込み日ごとの在庫</h2>}
      <ul className="list">
        {lots.map((lot, i) => {
          const ex = expiryStatus(lot.expires_on);
          return (
            <li key={lot.id} className="lot">
              <button className="row-main" onClick={() => onEditLot(lot)}>
                <span className="row-name">
                  {shortDate(lot.made_on)} 仕込み
                  {i === 0 && lots.length > 1 && <span className="badge">先に使う</span>}
                </span>
                <span className="row-sub">
                  {lot.location ?? '段未設定'} ・ <em className={ex.tone}>期限 {shortDate(lot.expires_on)}（{ex.text}）</em>
                </span>
              </button>
              <button className="step" aria-label="1個減らす" onClick={() => onAdjust(lot, -1)}>−</button>
              <span className="qty">{lot.quantity}</span>
              <button className="step" aria-label="1個増やす" onClick={() => onAdjust(lot, 1)}>＋</button>
            </li>
          );
        })}
      </ul>
      <div className="pad">
        <button className="btn block" onClick={onAdd}>＋ 仕込んだ分を追加</button>
      </div>

      {days.length > 0 && (
        <>
          <h2 className="sec">最近の取り出し</h2>
          <ul className="list">
            {days.map((d) => (
              <li key={d} className="kv">
                <span>{label(d)}</span>
                <span>{byDay[d]}個</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
