import { expiryStatus } from '../lib/dates';

const SHELF_MARK = { 上段: '上', 下段: '下' };

// 一覧の1品目（2列で並べる）。出すのは「どこから取るか（段の1文字）・名前・個数」だけ。
// 仕込み日や期限はタップで開く詳細に出す
export default function ItemTile({ item, lots, onOpen }) {
  const total = lots.reduce((s, l) => s + l.quantity, 0);
  const first = lots[0];
  const nearExpiry = lots.some((l) => expiryStatus(l.expires_on).tone !== 'ok');
  const shelf = first?.location;

  return (
    <button className={`tile ${total === 0 ? 'empty' : ''}`} onClick={onOpen}>
      {first ? (
        <span className={`mark ${shelf === '上段' ? 'up' : shelf === '下段' ? 'down' : 'unset'}`}>
          {SHELF_MARK[shelf] ?? '?'}
        </span>
      ) : (
        <span className="mark none" />
      )}
      <span className="tile-name">{item.name}</span>
      {nearExpiry && <span className="dot" aria-label="期限が近い" />}
      <span className="tile-num">{total}</span>
    </button>
  );
}
