-- 出数の記録（いつ・何を・何個取り出したか）
-- Supabase SQL Editor で一度だけ実行してください。

create table if not exists fs_takes (
  id uuid primary key,                       -- 端末で発行（送り直しても二重に記録しないため）
  item_id uuid not null references fs_items(id) on delete cascade,
  count integer not null check (count > 0),  -- 実際に減らした数
  taken_on date not null,                    -- 取り出した日（端末の日付）
  created_at timestamptz not null default now()
);

create index if not exists fs_takes_item_day_idx on fs_takes (item_id, taken_on);

-- 取り出し登録：古い仕込み分から減らし、出数を記録する。
-- 同じ id がすでに記録済みなら何もしない（電波が悪くて送り直しても二重に減らさない）
create or replace function fs_take_logged(p_id uuid, p_item_id uuid, p_count integer, p_taken_on date)
returns integer
language plpgsql
as $$
declare
  taken integer;
begin
  if exists (select 1 from fs_takes where id = p_id) then
    return 0;
  end if;
  taken := fs_take_item(p_item_id, p_count);
  if taken > 0 then
    insert into fs_takes (id, item_id, count, taken_on) values (p_id, p_item_id, taken, p_taken_on);
  end if;
  return taken;
end;
$$;

alter table fs_takes enable row level security;
drop policy if exists "fs_takes anon all" on fs_takes;
create policy "fs_takes anon all" on fs_takes for all to anon using (true) with check (true);

grant execute on function fs_take_logged(uuid, uuid, integer, date) to anon;
