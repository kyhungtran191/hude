-- Bản dịch thực đơn và lịch diễn: {"en": {"name": "..."}, "hk": {"name": "..."}}. Thiếu chỗ nào thì hiện tiếng Việt.
do $$
declare t text;
begin
  foreach t in array array['categories','menu_items','option_groups','options','shows'] loop
    execute format('alter table %I add column tr jsonb not null default ''{}'' check (jsonb_typeof(tr) = ''object'')', t);
  end loop;
end $$;
