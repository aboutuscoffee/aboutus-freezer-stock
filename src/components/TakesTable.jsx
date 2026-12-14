import { addDays, today } from '../lib/dates';

const DAYS = 7;
const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

// 出数の表（発注表と同じく、日付の列が並び、右端が今日）
export default function TakesTable({ items, takes }) {
  const t = today();
  const dates = Array.from({ length: DAYS }, (_, i) => addDays(t, i - (DAYS - 1)));
  const sum = {};
  for (const r of takes) {
    const k = r.item_id + '|' + r.taken_on;
    sum[k] = (sum[k] || 0) + r.count;
  }
  const cell = (itemId, d) => sum[itemId + '|' + d] || 0;

  return (
    <section className="takes">
      <h2 className="section-head">
        出数
        <span className="count">直近{DAYS}日・取り出し登録の分</span>
      </h2>
      <div className="takes-scroll">
        <table className="takes-table">
          <thead>
            <tr>
              <th className="name" />
              {dates.map((d) => {
                const dt = new Date(d + 'T00:00:00');
                return (
                  <th key={d} className={d === t ? 'now' : ''}>
                    {d === t ? '今日' : dt.getDate() === 1 || d === dates[0] ? `${dt.getMonth() + 1}/${dt.getDate()}` : dt.getDate()}
                    <small>{WEEK[dt.getDay()]}</small>
                  </th>
                );
              })}
              <th className="total">計</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const counts = dates.map((d) => cell(item.id, d));
              const total = counts.reduce((s, n) => s + n, 0);
              return (
                <tr key={item.id}>
                  <th className="name">{item.name}</th>
                  {counts.map((n, i) => (
                    <td key={dates[i]} className={(dates[i] === t ? 'now ' : '') + (n ? '' : 'zero')}>
                      {n || '−'}
                    </td>
                  ))}
                  <td className={'total' + (total ? '' : ' zero')}>{total || '−'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
