import { expiryStatus, shortDate } from '../lib/dates';

// 一覧の1マス（3列）。取り出し数を選んだ品目は濃い色になり、数字が在庫数から取り出し数に変わる。
// lots は仕込み日の古い順で、先頭が「先に使う」分
export default function ItemTile({ item, lots, takeCount, onClick }) {
  const total = lots.reduce((s, l) => s + l.quantity, 0);
  const first = lots[0];
  const near = lots
    .filter((l) => expiryStatus(l.expires_on).tone !== 'ok')
    .sort((a, b) => a.expires_on.localeCompare(b.expires_on))[0];
  const ex = near && expiryStatus(near.expires_on);

  return (
    <button className={`tile ${takeCount ? 'has' : ''} ${total === 0 ? 'empty' : ''}`} onClick={onClick}>
      <span className="tile-name">{item.name}</span>
      <span className="tile-sub">
        {first ? (
          <>
            {first.location ?? '段未設定'} {ex ? <em className={ex.tone}>{ex.text}</em> : shortDate(first.made_on)}
          </>
        ) : (
          '在庫なし'
        )}
      </span>
      <span className="tile-num">
        {takeCount ? (
          <>
            <small>取り出し</small>
            {takeCount}
          </>
        ) : (
          total
        )}
      </span>
    </button>
  );
}
