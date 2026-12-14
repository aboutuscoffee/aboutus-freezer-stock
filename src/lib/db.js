import { supabase } from './supabase';
import { addDays, today } from './dates';

export const TAKE_DAYS = 14; // 出数を読み込む日数

export async function fetchAll() {
  const [items, lots, takes] = await Promise.all([
    supabase.from('fs_items').select('*').order('sort_order').order('created_at'),
    supabase.from('fs_lots').select('*').gt('quantity', 0).order('made_on'),
    supabase.from('fs_takes').select('id,item_id,count,taken_on').gte('taken_on', addDays(today(), -(TAKE_DAYS - 1))),
  ]);
  if (items.error) throw items.error;
  if (lots.error) throw lots.error;
  // 出数が読めなくても在庫は表示する
  if (takes.error) console.warn('出数を読み込めませんでした', takes.error);
  return { items: items.data, lots: lots.data, takes: takes.data ?? [] };
}

// id は端末側で発行する。送り直しても二重登録にならないよう upsert にしている
export async function saveItem(item) {
  const row = {
    id: item.id,
    name: item.name,
    shelf_life_days: item.shelf_life_days,
    sort_order: item.sort_order ?? 0,
    category: item.category ?? 'お菓子',
  };
  const { error } = await supabase.from('fs_items').upsert(row);
  if (error) throw error;
}

export async function deleteItem(id) {
  const { error } = await supabase.from('fs_items').delete().eq('id', id);
  if (error) throw error;
}

export async function addLot({ id, item_id, made_on, expires_on, quantity, location }) {
  const { error } = await supabase
    .from('fs_lots')
    .upsert({ id, item_id, made_on, expires_on, quantity, location }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function updateLot(id, fields) {
  const { error } = await supabase
    .from('fs_lots')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function adjustLot(id, delta) {
  const { data, error } = await supabase.rpc('fs_adjust_lot', { p_lot_id: id, p_delta: delta });
  if (error) throw error;
  return data;
}

// 出数：仕込み日の古い順に count 個減らし、出数を記録する（DB側の fs_take_logged で処理）。
// 同じ id は一度しか処理されないので、送り直しても二重に減らない
export async function takeItem({ id, item_id, count, taken_on }) {
  const { data, error } = await supabase.rpc('fs_take_logged', {
    p_id: id,
    p_item_id: item_id,
    p_count: count,
    p_taken_on: taken_on,
  });
  if (error) throw error;
  return data;
}

export async function deleteTake(id) {
  const { error } = await supabase.from('fs_takes').delete().eq('id', id);
  if (error) throw error;
}

export async function deleteLot(id) {
  const { error } = await supabase.from('fs_lots').delete().eq('id', id);
  if (error) throw error;
}
