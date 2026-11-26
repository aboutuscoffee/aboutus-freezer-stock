-- 出数入力（古い仕込み分から自動で減らす）と置き場所（上段・下段）
-- Supabase SQL Editor で一度だけ実行してください。

alter table fs_lots add column if not exists location text check (location in ('上段', '下段'));

-- お菓子単位の出数。仕込み日の古い順に在庫を減らす（2台同時に入れてもずれないようDB側で処理）
create or replace function fs_take_item(p_item_id uuid, p_count integer)
returns integer
language plpgsql
as $$
declare
  remaining integer := p_count;
  lot record;
  take integer;
begin
  for lot in
    select id, quantity from fs_lots
     where item_id = p_item_id and quantity > 0
     order by made_on, created_at
     for update
  loop
    exit when remaining <= 0;
    take := least(lot.quantity, remaining);
    update fs_lots set quantity = quantity - take, updated_at = now() where id = lot.id;
    remaining := remaining - take;
  end loop;
  return p_count - remaining; -- 実際に減らした数
end;
$$;

grant execute on function fs_take_item(uuid, integer) to anon;
