import { useState } from 'react';
import Sheet from './Sheet';
import { shortDate } from '../lib/dates';

const COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// 取り出した数を選ぶ。1〜10は押した時点で決まって閉じる。11個以上は数字で入れる
export default function CountSheet({ item, lots, count, onPick, onDetail, onClose }) {
  const [typing, setTyping] = useState(count > 10);
  const [text, setText] = useState(count > 10 ? String(count) : '');
  const stock = lots.reduce((s, l) => s + l.quantity, 0);
  const first = lots[0];
  const n = parseInt(text, 10);
  const valid = n > 0 && n <= stock;

  return (
    <Sheet title={item.name} onClose={onClose}>
      <p className="count-sub">
        {first && `${first.location ?? '段未設定'} ・ ${shortDate(first.made_on)} 仕込みから使う ・ `}在庫 {stock}
      </p>
      <div className="counts">
        {COUNTS.map((c) => (
          <button key={c} className={count === c ? 'on' : ''} disabled={c > stock} onClick={() => onPick(c)}>
            {c}
          </button>
        ))}
      </div>
      {typing ? (
        <form
          className="count-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) onPick(n);
          }}
        >
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max={stock}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="取り出した数"
            autoFocus
          />
          <button className="btn primary" disabled={!valid}>決定</button>
        </form>
      ) : (
        stock > 10 && <button className="text-btn" onClick={() => setTyping(true)}>11個以上を入れる</button>
      )}
      {count > 0 && <button className="text-btn" onClick={() => onPick(0)}>取り消す（0にする）</button>}
      <button className="btn block" onClick={onDetail}>仕込み日ごとの在庫を見る・追加する</button>
    </Sheet>
  );
}
