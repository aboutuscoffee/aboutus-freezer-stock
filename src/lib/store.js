import * as db from './db';
import { today } from './dates';

// 端末内の保存。電波が悪くて送信に失敗したり、送信前にサイトを閉じたりしても
// 入力が消えないよう、操作はまず「未送信キュー」に積んでから Supabase に送る。
const CACHE_KEY = 'fs-cache-v1';
const QUEUE_KEY = 'fs-queue-v1';

function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export const loadCache = () => {
  const c = read(CACHE_KEY, null);
  return c ? { takes: [], ...c } : null; // 出数の記録ができる前の保存内容にも対応
};
export const saveCache = (snapshot) => write(CACHE_KEY, snapshot);
export const loadQueue = () => read(QUEUE_KEY, []);
export const saveQueue = (queue) => write(QUEUE_KEY, queue);

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)
  );
}

// 出数 count を仕込み日の古い順に割り当てる。{lotId: 減らす数} を返す（DBの fs_take_item と同じ順序）
export function fifoTake(lots, itemId, count) {
  const result = {};
  let remaining = count;
  const targets = lots
    .filter((l) => l.item_id === itemId && l.quantity > 0)
    .sort((a, b) => a.made_on.localeCompare(b.made_on) || String(a.created_at).localeCompare(String(b.created_at)));
  for (const l of targets) {
    if (remaining <= 0) break;
    const take = Math.min(l.quantity, remaining);
    result[l.id] = take;
    remaining -= take;
  }
  return result;
}

// サーバーの内容に未送信の操作を重ねた「いまの状態」を作る
export function applyOp(state, op) {
  const { items, lots, takes = [] } = state;
  const p = op.payload;
  const next = applyStock({ items, lots }, op, p);
  switch (op.type) {
    case 'take': {
      const n = Object.values(fifoTake(lots, p.item_id, p.count)).reduce((s, v) => s + v, 0);
      const id = p.id ?? op.id;
      const added = n > 0 && !takes.some((t) => t.id === id);
      return { ...next, takes: added ? [...takes, { id, item_id: p.item_id, count: n, taken_on: p.taken_on ?? today() }] : takes };
    }
    case 'deleteTake':
      return { ...next, takes: takes.filter((t) => t.id !== p.id) };
    case 'deleteItem':
      return { ...next, takes: takes.filter((t) => t.item_id !== p.id) };
    default:
      return { ...next, takes };
  }
}

function applyStock(state, op, p) {
  const { items, lots } = state;
  switch (op.type) {
    case 'addLot':
      return lots.some((l) => l.id === p.id) ? state : { items, lots: [...lots, p] };
    case 'adjust':
      return {
        items,
        lots: lots.map((l) => (l.id === p.id ? { ...l, quantity: Math.max(l.quantity + p.delta, 0) } : l)),
      };
    case 'take': {
      const taken = fifoTake(lots, p.item_id, p.count);
      return { items, lots: lots.map((l) => (taken[l.id] ? { ...l, quantity: l.quantity - taken[l.id] } : l)) };
    }
    case 'updateLot':
      return { items, lots: lots.map((l) => (l.id === p.id ? { ...l, ...p.fields } : l)) };
    case 'deleteLot':
      return { items, lots: lots.filter((l) => l.id !== p.id) };
    case 'saveItem':
      return {
        items: items.some((i) => i.id === p.id) ? items.map((i) => (i.id === p.id ? { ...i, ...p } : i)) : [...items, p],
        lots,
      };
    case 'deleteItem':
      return { items: items.filter((i) => i.id !== p.id), lots: lots.filter((l) => l.item_id !== p.id) };
    default:
      return state;
  }
}

export function sendOp(op) {
  const p = op.payload;
  switch (op.type) {
    case 'addLot':
      return db.addLot(p);
    case 'adjust':
      return db.adjustLot(p.id, p.delta);
    case 'take':
      return db.takeItem({ id: p.id ?? op.id, item_id: p.item_id, count: p.count, taken_on: p.taken_on ?? today() });
    case 'deleteTake':
      return db.deleteTake(p.id);
    case 'updateLot':
      return db.updateLot(p.id, p.fields);
    case 'deleteLot':
      return db.deleteLot(p.id);
    case 'saveItem':
      return db.saveItem(p);
    case 'deleteItem':
      return db.deleteItem(p.id);
  }
}

// 通信できなかっただけのエラー（電波・オフライン）なら送り直す。
// サーバーが内容を拒否したエラー（code付き）は送り直しても通らないので捨てる。
export function isRetryable(error) {
  return !error?.code;
}
