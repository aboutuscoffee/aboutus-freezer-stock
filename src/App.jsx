import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as db from './lib/db';
import * as store from './lib/store';
import { today } from './lib/dates';
import ItemTile from './components/ItemTile';
import ItemDetailSheet from './components/ItemDetailSheet';
import LotSheet from './components/LotSheet';
import ItemsSheet from './components/ItemsSheet';
import TakesTable from './components/TakesTable';
import QrSheet from './components/QrSheet';
import TakeOutPanel from './components/TakeOutPanel';

const byItemOrder = (a, b) => a.sort_order - b.sort_order || String(a.created_at).localeCompare(String(b.created_at));
// タブ：スタッフ＝カテゴリ「お菓子」、仕込み＝カテゴリ「仕込み」
const TABS = [
  { key: 'staff', label: 'スタッフ', category: 'お菓子' },
  { key: 'prep', label: '仕込み', category: '仕込み' },
];
const TAB_KEY = 'fs-tab-v1';
const loadTab = () => {
  try {
    return localStorage.getItem(TAB_KEY) === 'prep' ? 'prep' : 'staff';
  } catch {
    return 'staff';
  }
};

const byMadeOn = (a, b) => a.made_on.localeCompare(b.made_on) || String(a.created_at).localeCompare(String(b.created_at));

export default function App() {
  useEffect(() => {
    if ('caches' in window) {
      caches.keys().then(names => Promise.all(names.map(n => caches.delete(n))));
    }
  }, []);

  const [cached] = useState(store.loadCache);
  const [snapshot, setSnapshot] = useState(cached ?? { items: [], lots: [], takes: [] }); // 最後にサーバーから読んだ内容
  const [queue, setQueue] = useState(store.loadQueue); // まだサーバーに届いていない操作
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [sheet, setSheet] = useState(null); // {type:'item', itemId} | {type:'lot', item, lot?} | {type:'items'} | {type:'qr'}
  const [toast, setToast] = useState(null); // {text, undo?}
  const [tab, setTabState] = useState(loadTab);
  const toastTimer = useRef(null);
  const queueRef = useRef(queue);
  const flushing = useRef(false);
  const writeCount = useRef(0);

  const { items, lots, takes } = useMemo(() => {
    const s = queue.reduce(store.applyOp, { takes: [], ...snapshot });
    return { items: [...s.items].sort(byItemOrder), lots: [...s.lots].sort(byMadeOn), takes: s.takes };
  }, [snapshot, queue]);

  function setTab(key) {
    try {
      localStorage.setItem(TAB_KEY, key);
    } catch {}
    setTabState(key);
  }

  function showToast(t) {
    clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }

  function setQueueBoth(next) {
    queueRef.current = next;
    store.saveQueue(next);
    setQueue(next);
  }

  const reload = useCallback(async () => {
    const before = writeCount.current;
    try {
      const data = await db.fetchAll();
      // 読み込み中に別の操作が送信済みになったら、この結果は古いので捨てる（送信後にもう一度読む）
      if (writeCount.current !== before) return;
      setSnapshot(data);
      store.saveCache(data);
      setError('');
      setOffline(false);
    } catch (e) {
      setOffline(true);
      setError(e.message || '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  // 未送信の操作を古い順に1件ずつ送る。通信エラーなら残して次の機会に送り直す
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    let sent = false;
    try {
      while (queueRef.current.length) {
        const op = queueRef.current[0];
        try {
          await store.sendOp(op);
        } catch (e) {
          if (store.isRetryable(e)) {
            setOffline(true);
            break;
          }
          showToast({ text: '保存できない操作がありました：' + (e.message || '') });
        }
        writeCount.current++;
        sent = true;
        setQueueBoth(queueRef.current.filter((o) => o.id !== op.id));
      }
    } finally {
      flushing.current = false;
    }
    if (sent) reload();
  }, [reload]);

  // 開いたとき・画面に戻ったとき・電波が戻ったとき・30秒ごとに、送り直しと再読込
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState !== 'visible') return;
      flush();
      reload();
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    const timer = setInterval(sync, 30000);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('online', sync);
      clearInterval(timer);
    };
  }, [flush, reload]);

  function enqueue(type, payload) {
    setQueueBoth([...queueRef.current, { id: store.newId(), type, payload }]);
    flush();
  }

  function adjust(lot, delta, { silent } = {}) {
    enqueue('adjust', { id: lot.id, delta });
    if (!silent && delta < 0) {
      const item = items.find((i) => i.id === lot.item_id);
      showToast({
        text: `${item?.name ?? ''} を${-delta}個減らしました`,
        undo: () => adjust(lot, -delta, { silent: true }),
      });
    }
  }

  // 取り出し登録：複数品目の出数をまとめて登録する（同じ品目は追加時にまとめてある）。
  // 古い仕込み分から自動で減らし、元に戻すときは実際に減らしたロットへ戻す
  function takeMany(entries) {
    const undos = [];
    let total = 0;
    let short = false;
    for (const { item, count } of entries) {
      const taken = store.fifoTake(lots, item.id, count);
      const n = Object.values(taken).reduce((s, v) => s + v, 0);
      if (n < count) short = true;
      if (n === 0) continue;
      const takeId = store.newId();
      enqueue('take', { id: takeId, item_id: item.id, count: n, taken_on: today() });
      undos.push({ takeId, taken });
      total += n;
    }
    if (total === 0) {
      showToast({ text: '在庫がないため登録できませんでした' });
      return;
    }
    showToast({
      text: `${undos.length}品目・${total}個を登録しました${short ? '（在庫が足りない分は除きました）' : ''}`,
      // 元に戻す：出数の記録を消し、実際に減らした仕込み分へ戻す
      undo: () =>
        undos.forEach(({ takeId, taken }) => {
          enqueue('deleteTake', { id: takeId });
          Object.entries(taken).forEach(([id, n]) => enqueue('adjust', { id, delta: n }));
        }),
    });
  }

  function act(type, payload, doneText, { keepOpen } = {}) {
    enqueue(type, payload);
    if (!keepOpen) setSheet(null);
    if (doneText) showToast({ text: doneText });
  }

  const lotsOf = (itemId) => lots.filter((l) => l.item_id === itemId && l.quantity > 0);
  const detailItem = sheet?.type === 'item' ? items.find((i) => i.id === sheet.itemId) : null;

  // 仕込み分の追加・編集を閉じたら、その品目の詳細に戻る
  function backToDetail() {
    setSheet(sheet?.item ? { type: 'item', itemId: sheet.item.id } : null);
  }

  const tabCategory = TABS.find((t) => t.key === tab).category;
  const tabItems = items.filter((i) => (i.category ?? 'お菓子') === tabCategory);

  const totalAll = lots.reduce((s, l) => s + l.quantity, 0);
  const pending = queue.length;

  return (
    <div className="app">
      <header>
        <div>
          <p className="eyebrow">Freezer Stock</p>
          <h1>冷凍庫在庫</h1>
        </div>
        <div className="header-total">
          <span className="num">{totalAll}</span>
          <span className="unit">個</span>
        </div>
      </header>

      {pending > 0 ? (
        <p className="sync-note pending">未送信 {pending}件・この端末に保存済み。電波が戻ると自動で送信します</p>
      ) : (
        offline && !loading && items.length > 0 && <p className="sync-note">オフライン（前回読み込んだ内容を表示中）</p>
      )}

      {loading ? (
        <p className="state">読み込み中…</p>
      ) : error && items.length === 0 ? (
        <div className="state">
          <p>{error}</p>
          <button className="btn" onClick={reload}>再読み込み</button>
        </div>
      ) : items.length === 0 ? (
        <div className="state">
          <p>まだお菓子が登録されていません。</p>
          <button className="btn primary" onClick={() => setSheet({ type: 'items' })}>お菓子を登録する</button>
        </div>
      ) : (
        <main className="cards">
          <nav className="tabs" role="tablist">
            {TABS.map((t) => {
              const n = lots
                .filter((l) => items.some((i) => i.id === l.item_id && (i.category ?? 'お菓子') === t.category))
                .reduce((sum, l) => sum + l.quantity, 0);
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={tab === t.key}
                  className={tab === t.key ? 'on' : ''}
                  onClick={() => setTab(t.key)}
                >
                  {t.label}
                  <span className="tab-count">{n}</span>
                </button>
              );
            })}
          </nav>
          {tab === 'staff' && <TakeOutPanel items={tabItems} lots={lots} onSubmit={takeMany} />}
          {tabItems.length === 0 ? (
            <p className="state small">このタブの品目はまだありません。「品目の登録・編集」で切り替えられます。</p>
          ) : (
            <div className="tiles">
              {tabItems.map((item) => (
                <ItemTile
                  key={item.id}
                  item={item}
                  lots={lotsOf(item.id)}
                  onOpen={() => setSheet({ type: 'item', itemId: item.id })}
                />
              ))}
            </div>
          )}
          {tab === 'staff' && tabItems.length > 0 && <TakesTable items={tabItems} takes={takes} />}
        </main>
      )}

      <footer>
        <button className="btn ghost" onClick={() => setSheet({ type: 'items' })}>品目の登録・編集</button>
        <button className="btn ghost" onClick={() => setSheet({ type: 'qr' })}>QRコード</button>
      </footer>

      {sheet?.type === 'item' && detailItem && (
        <ItemDetailSheet
          item={detailItem}
          lots={lotsOf(detailItem.id)}
          onClose={() => setSheet(null)}
          onAdjust={adjust}
          onAdd={() => setSheet({ type: 'lot', item: detailItem })}
          onEditLot={(lot) => setSheet({ type: 'lot', item: detailItem, lot })}
        />
      )}
      {sheet?.type === 'lot' && (
        <LotSheet
          item={sheet.item}
          lot={sheet.lot}
          onClose={backToDetail}
          onSave={(fields) => {
            if (sheet.lot) act('updateLot', { id: sheet.lot.id, fields }, '更新しました', { keepOpen: true });
            else
              act(
                'addLot',
                { id: store.newId(), item_id: sheet.item.id, created_at: new Date().toISOString(), ...fields },
                `${sheet.item.name} を${fields.quantity}個追加しました`,
                { keepOpen: true }
              );
            backToDetail();
          }}
          onDelete={
            sheet.lot
              ? () => {
                  act('deleteLot', { id: sheet.lot.id }, '削除しました', { keepOpen: true });
                  backToDetail();
                }
              : null
          }
        />
      )}
      {sheet?.type === 'items' && (
        <ItemsSheet
          items={items}
          first={tabCategory}
          onClose={() => setSheet(null)}
          onSave={(item) =>
            act(
              'saveItem',
              item.id ? item : { ...item, id: store.newId(), created_at: new Date().toISOString() },
              `${item.name} を保存しました`,
              { keepOpen: true }
            )
          }
          onDelete={(item) => act('deleteItem', { id: item.id }, `${item.name} を削除しました`, { keepOpen: true })}
        />
      )}
      {sheet?.type === 'qr' && <QrSheet onClose={() => setSheet(null)} />}

      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              onClick={() => {
                toast.undo();
                setToast(null);
              }}
            >
              元に戻す
            </button>
          )}
        </div>
      )}
    </div>
  );
}
