import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error('Supabase 環境変数が設定されていません。.env を確認してください。');
}

// 他の店舗アプリと同じアドレス（aboutuscoffee.github.io）・同じSupabaseを使っているため、
// 既定のままだと別アプリのログイン情報（localStorage）を拾ってしまい、保存が拒否されることがある。
// このアプリはログインを使わないので、ログイン情報は保存も読み込みもしない。通信もキャッシュさせない。
export const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: (u, o = {}) => fetch(u, { ...o, cache: 'no-store' }) },
});
