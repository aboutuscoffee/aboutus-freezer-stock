-- 品目のカテゴリ（お菓子／仕込み）
-- Supabase SQL Editor で一度だけ実行してください。既存の品目はすべて「お菓子」になります。

alter table fs_items
  add column if not exists category text not null default 'お菓子'
  check (category in ('お菓子', '仕込み'));
