import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as db from './lib/db';
import * as store from './lib/store';
import { today } from './lib/dates';
import ItemTile from './components/ItemTile';
import ItemPage from './components/ItemPage';
import CountSheet from './components/CountSheet';
import LotSheet from './components/LotSheet';
import ItemsSheet from './components/ItemsSheet';
import TakesTable from './components/TakesTable';
import QrSheet from './components/QrSheet';

const byItemOrder = (a, b) => a.sort_order - b.sort_order || String(a.created_at).localeCompare(String(b.created_at));
const DEMO = import.meta.env.MODE === 'demo'; // お試し版（npm run demo）。サーバーにはつながらない

// 下のタブ。スタッフ＝カテゴリ「お菓子」、仕込み＝カテゴリ「仕込み」
const TABS = [
  { key: 'staff', label: 'スタッフ', category: 'お菓子' },
  { key: 'prep', label: '仕込み', category: '仕込み' },
  { key: 'takes', label: '出数' },
  { key: 'settings', label: '設定' },
];
// 開き直したときに戻すのは、スタッフ／仕込みのどちらを使っていたかだけ
const TAB_KEY = 'fs-tab-v1';
const loadTab = () => {
  try {
    return localStorage.getItem(TAB_KEY) === 'prep' ? 'prep' : 'staff';
  } catch {
    return 'staff';
  }
};

// 登録前の取り出し数 [{item_id, count}]。閉じても消えないよう端末に保存
const CART_KEY = 'fs-takecart-v1';
const loadCart = () => {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) ?? [];
  } catch {
    return [];
  }
};

// この端末で今日登録した取り出し [{on, at, items:[{takeId, taken, name, count}]}]。後からでも新しい順に取り消せる
const DONE_KEY = 'fs-done-v1';
const loadDone = () => {
  try {
    return JSON.parse(localStorage.getItem(DONE_KEY)) ?? [];
  } catch {
    return [];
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
  const [sheet, setSheet] = useState(null); // {type:'count', item} | {type:'lot', item, lot?} | {type:'items'} | {type:'qr'}
  const [toast, setToast] = useState(null); // {text, undo?}
  const [tab, setTabState] = useState(loadTab);
  const [cart, setCartState] = useState(loadCart);
  const [done, setDoneState] = useState(loadDone);
  const [itemId, setItemId] = useState(() => window.history.state?.itemId ?? null); // 詳細を開いている品目
  const listScroll = useRef(0);
  const toastTimer = useRef(null);
  const queueRef = useRef(queue);
  const flushing = useRef(false);
  const writeCount = useRef(0);

  const { items, lots, takes } = useMemo(() => {
    const s = queue.reduce(store.applyOp, { takes: [], ...snapshot });
    return { items: [...s.items].sort(byItemOrder), lots: [...s.lots].sort(byMadeOn), takes: s.takes };
  }, [snapshot, queue]);

  function setTab(key) {
    if (key === 'staff' || key === 'prep') {
      try {
        localStorage.setItem(TAB_KEY, key);
      } catch {}
    }
    if (itemId) window.history.replaceState(null, '');
    listScroll.current = 0;
    setItemId(null);
    setTabState(key);
    window.scrollTo(0, 0);
  }

  function setCart(next) {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(next));
    } catch {}
    setCartState(next);
  }

  function setDone(next) {
    try {
      localStorage.setItem(DONE_KEY, JSON.stringify(next));
    } catch {}
    setDoneState(next);
  }

  // 品目の詳細は1つのページとして開き、スマホの「戻る」でも一覧に戻れるようにする
  function openItem(id) {
    listScroll.current = window.scrollY;
    window.history.pushState({ itemId: id }, '');
    setItemId(id);
  }
  useEffect(() => {
    const onPop = (e) => {
      setSheet(null);
      setItemId(e.state?.itemId ?? null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useLayoutEffect(() => {
    window.scrollTo(0, itemId ? 0 : listScroll.current);
  }, [itemId]);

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
      undos.push({ takeId, taken, name: item.name, count: n });
      total += n;
    }
    if (total === 0) {
      showToast({ text: '在庫がないため登録できませんでした' });
      return;
    }
    const at = new Date().toTimeString().slice(0, 5);
    setDone([...done.filter((d) => d.on === today()), { on: today(), at, items: undos }]);
    showToast({ text: `${undos.length}品目・${total}個を登録しました${short ? '（在庫が足りない分は除きました）' : ''}` });
  }

  // 最後の登録を取り消す：出数の記録を消し、実際に減らした仕込み分へ戻す
  function undoLast() {
    if (!lastDone || !confirm(`${lastDone.at} の登録を取り消しますか？\n${doneText}\n在庫が元に戻ります。`)) return;
    lastDone.items.forEach(({ takeId, taken }) => {
      enqueue('deleteTake', { id: takeId });
      Object.entries(taken).forEach(([id, n]) => enqueue('adjust', { id, delta: n }));
    });
    setDone(done.slice(0, -1));
    showToast({ text: '登録を取り消しました' });
  }

  function act(type, payload, doneText, { keepOpen } = {}) {
    enqueue(type, payload);
    if (!keepOpen) setSheet(null);
    if (doneText) showToast({ text: doneText });
  }

  const lotsOf = (itemId) => lots.filter((l) => l.item_id === itemId && l.quantity > 0);
  const detailItem = items.find((i) => i.id === itemId);
  const itemsIn = (category) => items.filter((i) => (i.category ?? 'お菓子') === category);
  const staffItems = itemsIn('お菓子');
  const tabCategory = TABS.find((t) => t.key === tab).category;
  const tabItems = tabCategory ? itemsIn(tabCategory) : [];

  const validCart = cart.filter((c) => staffItems.some((i) => i.id === c.item_id));
  const cartCount = (id) => validCart.find((c) => c.item_id === id)?.count ?? 0;
  const cartTotal = validCart.reduce((s, c) => s + c.count, 0);
  const nameOf = (id) => items.find((i) => i.id === id)?.name;

  const lastDone = done.at(-1)?.on === today() ? done.at(-1) : null;
  const doneText = lastDone?.items.map((i) => `${i.name} ${i.count}`).join(' ・ ');

  function submitCart() {
    takeMany(validCart.map((c) => ({ item: items.find((i) => i.id === c.item_id), count: c.count })));
    setCart([]);
  }

  const pending = queue.length;

  const ready = !loading && items.length > 0;
  const showBar = ready && !detailItem && tab === 'staff' && tabItems.length > 0;

  return (
    <div className={`app ${showBar ? 'with-bar' : ''}`}>
      <header>
        {detailItem ? (
          <>
            <button className="back" aria-label="一覧に戻る" onClick={() => window.history.back()}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <h1>{detailItem.name}</h1>
          </>
        ) : (
          <h1 className="brand" aria-label="冷凍庫在庫">ABOUT US</h1>
        )}
      </header>

      {DEMO && <p className="sync-note">お試し版 ・ 本番の在庫は変わりません</p>}
      {pending > 0 ? (
        <p className="sync-note pending">未送信 {pending}件 ・ この端末に保存済み。電波が戻ると自動で送信します</p>
      ) : (
        offline && ready && <p className="sync-note">オフライン（前回読み込んだ内容を表示中）</p>
      )}

      {loading ? (
        <p className="state">読み込み中…</p>
      ) : error && items.length === 0 ? (
        <div className="state">
          <p>{error}</p>
          <button className="btn" onClick={reload}>再読み込み</button>
        </div>
      ) : detailItem ? (
        <ItemPage
          item={detailItem}
          lots={lotsOf(detailItem.id)}
          takes={takes.filter((t) => t.item_id === detailItem.id)}
          onAdjust={adjust}
          onAdd={() => setSheet({ type: 'lot', item: detailItem })}
          onEditLot={(lot) => setSheet({ type: 'lot', item: detailItem, lot })}
        />
      ) : tab === 'settings' ? (
        <main>
          <div className="page-title">
            <h2>設定</h2>
          </div>
          <ul className="list">
            <li><button className="menu-row" onClick={() => setSheet({ type: 'items' })}>品目の登録・編集</button></li>
            <li><button className="menu-row" onClick={() => setSheet({ type: 'qr' })}>QRコード</button></li>
            {DEMO && (
              <li>
                <button
                  className="menu-row"
                  onClick={() => {
                    localStorage.clear();
                    window.location.reload();
                  }}
                >
                  お試しの内容を最初に戻す
                </button>
              </li>
            )}
          </ul>
        </main>
      ) : items.length === 0 ? (
        <div className="state">
          <p>まだ品目が登録されていません。</p>
          <button className="btn primary" onClick={() => setSheet({ type: 'items' })}>品目を登録する</button>
        </div>
      ) : tab === 'takes' ? (
        <TakesTable items={staffItems} takes={takes} />
      ) : tabItems.length === 0 ? (
        <p className="state">このタブの品目はまだありません。「設定」の「品目の登録・編集」で切り替えられます。</p>
      ) : (
        <main>
          <div className="tiles">
            {tabItems.map((item) => (
              <ItemTile
                key={item.id}
                item={item}
                lots={lotsOf(item.id)}
                takeCount={tab === 'staff' ? cartCount(item.id) : 0}
                onClick={() => (tab === 'staff' ? setSheet({ type: 'count', item }) : openItem(item.id))}
              />
            ))}
          </div>
        </main>
      )}

      {showBar && (
        <div className="bar">
          <div className="bar-text">
            {cartTotal || !lastDone ? (
              <>
                <b>{cartTotal}個</b>
                <small>
                  {cartTotal ? validCart.map((c) => `${nameOf(c.item_id)} ${c.count}`).join(' ・ ') : '取り出した品目を押す'}
                </small>
              </>
            ) : (
              <>
                <b className="done">{lastDone.at} に登録済み</b>
                <small>{doneText}</small>
              </>
            )}
          </div>
          {cartTotal ? (
            <>
              <button className="btn" onClick={() => setCart([])}>やめる</button>
              <button className="btn primary" onClick={submitCart}>登録する</button>
            </>
          ) : lastDone ? (
            <button className="btn" onClick={undoLast}>登録を取り消す</button>
          ) : (
            <button className="btn primary" disabled>登録する</button>
          )}
        </div>
      )}
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.key} aria-current={tab === t.key ? 'page' : undefined} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </nav>

      {sheet?.type === 'count' && (
        <CountSheet
          item={sheet.item}
          lots={lotsOf(sheet.item.id)}
          count={cartCount(sheet.item.id)}
          onDetail={() => {
            setSheet(null);
            openItem(sheet.item.id);
          }}
          onClose={() => setSheet(null)}
          onPick={(n) => {
            const id = sheet.item.id;
            const entry = { item_id: id, count: n };
            if (n === 0) setCart(validCart.filter((c) => c.item_id !== id));
            else if (cartCount(id)) setCart(validCart.map((c) => (c.item_id === id ? entry : c)));
            else setCart([...validCart, entry]);
            setSheet(null);
          }}
        />
      )}
      {sheet?.type === 'lot' && (
        <LotSheet
          item={sheet.item}
          lot={sheet.lot}
          onClose={() => setSheet(null)}
          onSave={(fields) => {
            if (sheet.lot) act('updateLot', { id: sheet.lot.id, fields }, '更新しました');
            else
              act(
                'addLot',
                { id: store.newId(), item_id: sheet.item.id, created_at: new Date().toISOString(), ...fields },
                `${sheet.item.name} を${fields.quantity}個追加しました`
              );
          }}
          onDelete={
            sheet.lot
              ? () => act('deleteLot', { id: sheet.lot.id }, '削除しました')
              : null
          }
        />
      )}
      {sheet?.type === 'items' && (
        <ItemsSheet
          items={items}
          first="お菓子"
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
        <div className={`toast ${sheet ? 'top' : ''}`} role="status">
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
