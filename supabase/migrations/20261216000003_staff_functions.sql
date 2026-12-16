-- HUDE: thao tác của nhân viên. Mỗi hàm tự kiểm vai trò bằng require_role().

create function accept_order(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o orders;
begin
  update orders set status = 'accepted', accepted_at = now() where id = p_order and status = 'awaiting' returning * into o;
  if o.id is null then return; end if;
  update order_items set status = 'queued', queued_at = now() where order_id = o.id and status = 'awaiting';
  update session_devices set approved = true where session_id = o.session_id and device_hash = o.device_hash;
end $$;

-- Chỉ duyệt đúng các đơn nhân viên đang nhìn thấy; đơn đến sau vẫn chờ.
create function approve_orders(p_session uuid, p_orders uuid[], p_guests int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'waiter'); s table_sessions; oid uuid;
begin
  select * into s from table_sessions where id = p_session for update;
  if s.id is null or s.status = 'closed' then raise exception 'Yêu cầu này đã được xử lý.'; end if;
  if s.status = 'pending' then
    update table_sessions set status = 'open', opened_at = now(), opened_by = me,
      guest_count = coalesce(p_guests, 1), join_code = new_join_code() where id = s.id;
  end if;
  foreach oid in array p_orders loop
    if exists (select 1 from orders where id = oid and session_id = s.id) then perform accept_order(oid); end if;
  end loop;
end $$;

create function reject_order(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'waiter'); o orders;
begin
  perform 1 from table_sessions where id = (select session_id from orders where id = p_order) for update;
  select * into o from orders where id = p_order;
  if o.id is null or o.status <> 'awaiting' then raise exception 'Đơn này đã được xử lý.'; end if;
  update order_items set status = 'cancelled', cancel_reason = coalesce(nullif(trim(p_reason), ''), 'Không duyệt đơn') where order_id = o.id;
  perform drop_empty_order(o.id);
  perform log_action(me, 'reject_order', o.session_id, jsonb_build_object('reason', p_reason));
end $$;

create function staff_open_table(p_table uuid, p_guests int, p_reservation uuid default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'waiter'); sid uuid;
begin
  perform 1 from tables where id = p_table and active for update;
  if not found then raise exception 'Không tìm thấy bàn này.'; end if;
  if exists (select 1 from table_sessions where table_id = p_table and status <> 'closed') then
    raise exception 'Bàn này đang có khách hoặc đang chờ duyệt.';
  end if;
  insert into table_sessions (table_id, status, opened_at, opened_by, guest_count, join_code, reservation_id)
    values (p_table, 'open', now(), me, p_guests, new_join_code(), p_reservation) returning id into sid;
  if p_reservation is not null then
    update reservations set status = 'seated', table_id = p_table, handled_by = me
      where id = p_reservation and status in ('requested', 'confirmed');
    if not found then raise exception 'Đặt bàn này đã được xử lý.'; end if;
  end if;
  return sid;
end $$;

create function staff_add_order(p_session uuid, p_key uuid, p_items jsonb, p_note text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'waiter'); s table_sessions; oid uuid;
begin
  s := lock_open_session(p_session);
  select id into oid from orders where client_key = p_key;
  if oid is not null then return oid; end if;
  insert into orders (session_id, placed_by, client_key, status, note, accepted_at)
    values (s.id, me, p_key, 'accepted', left(coalesce(p_note, ''), 300), now()) returning id into oid;
  perform insert_items(oid, s.id, p_items, 'queued');
  return oid;
end $$;

create function set_items_status(p_items uuid[], p_status text, p_reason text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := require_role('owner', 'cashier', 'waiter', 'bar', 'kitchen'); r text := my_role();
  i order_items; s table_sessions; b record;
  rank jsonb := '{"queued":1,"making":2,"ready":3,"served":4}';
begin
  -- khóa lượt khách trước, cùng thứ tự với lúc thu tiền
  perform 1 from table_sessions where id in (select session_id from order_items where id = any(p_items)) order by id for update;
  for i in select * from order_items where id = any(p_items) order by id for update loop
    if r in ('bar', 'kitchen') and i.station <> r then raise exception 'Món này thuộc quầy khác.' using errcode = '42501'; end if;
    if i.status = p_status then continue; end if;
    if i.status in ('cancelled', 'awaiting') then raise exception '% đã bị hủy hoặc chưa được duyệt.', i.name; end if;

    if p_status = 'cancelled' then
      if trim(coalesce(p_reason, '')) = '' then raise exception 'Ghi lý do hủy món.'; end if;
      if r = 'waiter' and i.status <> 'queued' then raise exception 'Món đã làm rồi, nhờ thu ngân hủy.' using errcode = '42501'; end if;
      if r in ('bar', 'kitchen') and i.status not in ('queued', 'making') then raise exception 'Món đã xong, nhờ thu ngân hủy.' using errcode = '42501'; end if;
      select * into s from table_sessions where id = i.session_id;
      if s.status = 'closed' then raise exception 'Bill đã đóng, không hủy món được nữa.'; end if;
      update order_items set status = 'cancelled', cancel_reason = trim(p_reason) where id = i.id;
      select * into b from bill_of(i.session_id);
      if b.paid > b.total then raise exception 'Khách đã trả nhiều hơn số tiền còn lại. Hủy khoản thu trước rồi mới hủy món.'; end if;
      perform log_action(me, 'cancel_item', i.session_id, jsonb_build_object(
        'item', i.name, 'qty', i.qty, 'amount', i.line_total, 'was', i.status, 'reason', trim(p_reason)));
    else
      if (rank->>p_status) is null then raise exception 'Trạng thái không hợp lệ.'; end if;
      -- tiến bao nhiêu bước cũng được, lùi chỉ một bước để sửa bấm nhầm
      if (rank->>p_status)::int < (rank->>i.status)::int - 1 then raise exception 'Chỉ lùi lại được một bước.'; end if;
      if r = 'waiter' and not (p_status = 'served' or (p_status = 'ready' and i.status = 'served')) then
        raise exception 'Phục vụ chỉ đánh dấu đã mang ra.' using errcode = '42501';
      end if;
      update order_items set status = p_status,
        making_at = case when p_status = 'making' then now() when p_status = 'queued' then null else making_at end,
        ready_at = case when p_status = 'ready' then coalesce(ready_at, now()) when p_status in ('queued', 'making') then null else ready_at end,
        served_at = case when p_status = 'served' then now() end
        where id = i.id;
    end if;
  end loop;
end $$;

create function set_available(p_item uuid, p_available boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'bar', 'kitchen'); r text := my_role();
begin
  update menu_items set available = p_available where id = p_item and (r not in ('bar', 'kitchen') or station = r);
  if not found then raise exception 'Món này thuộc quầy khác.'; end if;
end $$;

create function move_session(p_session uuid, p_table uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'waiter'); s table_sessions; old_name text; new_name text;
begin
  perform 1 from tables where id in (p_table, (select table_id from table_sessions where id = p_session)) order by id for update;
  s := lock_open_session(p_session);
  select name into new_name from tables where id = p_table and active;
  if new_name is null then raise exception 'Không tìm thấy bàn muốn chuyển đến.'; end if;
  if exists (select 1 from table_sessions where table_id = p_table and status <> 'closed') then
    raise exception 'Bàn % đang có khách. Dùng gộp bàn nếu muốn chung bill.', new_name;
  end if;
  select name into old_name from tables where id = s.table_id;
  update table_sessions set table_id = p_table where id = s.id;
  perform log_action(me, 'move_table', s.id, jsonb_build_object('from', old_name, 'to', new_name));
end $$;

create function merge_session(p_from uuid, p_into uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'waiter'); a table_sessions; b table_sessions;
begin
  if p_from = p_into then raise exception 'Chọn một bàn khác để gộp.'; end if;
  perform 1 from table_sessions where id in (p_from, p_into) order by id for update;
  a := lock_open_session(p_from);
  b := lock_open_session(p_into);
  if exists (select 1 from payments where session_id = a.id and voided_at is null) then
    raise exception 'Bàn này đã thu một phần tiền nên không gộp được.';
  end if;
  if a.discount_percent > 0 or a.discount_amount > 0 or a.points_to_redeem > 0 then
    raise exception 'Bỏ giảm giá và đổi điểm của bàn này trước khi gộp.';
  end if;
  update orders set session_id = b.id where session_id = a.id;
  update order_items set session_id = b.id where session_id = a.id;
  update song_requests set session_id = b.id where session_id = a.id;
  insert into session_devices (session_id, device_hash, approved)
    select b.id, device_hash, approved from session_devices where session_id = a.id
    on conflict (session_id, device_hash) do update set approved = session_devices.approved or excluded.approved;
  update service_calls set done_at = now(), done_by = me where session_id = a.id and done_at is null;
  update table_sessions set guest_count = least(100, b.guest_count + a.guest_count),
    customer_id = coalesce(b.customer_id, a.customer_id) where id = b.id;
  update table_sessions set status = 'closed', closed_at = now(), closed_by = me, close_reason = 'merged', merged_into = b.id where id = a.id;
  perform log_action(me, 'merge_table', b.id, jsonb_build_object(
    'from', (select name from tables where id = a.table_id), 'to', (select name from tables where id = b.table_id)));
end $$;

create function resolve_call(p_call uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'waiter');
begin
  update service_calls set done_at = now(), done_by = me where id = p_call and done_at is null;
end $$;

-- ================= TIỀN =================

create function assert_not_overpaid(p_session uuid) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b record;
begin
  select * into b from bill_of(p_session);
  if b.paid > b.total then raise exception 'Khách đã trả nhiều hơn số tiền sau khi giảm.'; end if;
end $$;

create function set_discount(p_session uuid, p_percent int, p_amount int, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier'); s table_sessions;
begin
  s := lock_open_session(p_session);
  if (p_percent > 0 or p_amount > 0) and trim(coalesce(p_reason, '')) = '' then raise exception 'Ghi lý do giảm giá.'; end if;
  update table_sessions set discount_percent = p_percent, discount_amount = p_amount,
    discount_reason = trim(coalesce(p_reason, '')) where id = s.id;
  perform assert_not_overpaid(s.id);
  perform log_action(me, 'discount', s.id, jsonb_build_object('percent', p_percent, 'amount', p_amount, 'reason', p_reason));
end $$;

create function link_customer(p_session uuid, p_phone text, p_name text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier'); s table_sessions; cid uuid;
begin
  s := lock_open_session(p_session);
  if p_phone is not null then
    insert into customers (phone, name) values (p_phone, left(trim(coalesce(p_name, '')), 80)) on conflict (phone) do nothing;
    select id into cid from customers where phone = p_phone;
  end if;
  update table_sessions set customer_id = cid, points_to_redeem = 0 where id = s.id;
  perform assert_not_overpaid(s.id);
end $$;

create function redeem_points(p_session uuid, p_points int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier'); s table_sessions; have int; b record; pv int := (select point_value from settings);
begin
  s := lock_open_session(p_session);
  if s.customer_id is null then raise exception 'Gắn khách thân thiết vào bill trước.'; end if;
  select points into have from customers where id = s.customer_id;
  if p_points < 0 or p_points > have then raise exception 'Khách chỉ có % điểm.', have; end if;
  update table_sessions set points_to_redeem = 0 where id = s.id;
  select * into b from bill_of(s.id);
  if p_points::bigint * pv > b.total - b.paid then
    raise exception 'Bill này chỉ dùng được tối đa % điểm.', (b.total - b.paid) / greatest(pv, 1);
  end if;
  update table_sessions set points_to_redeem = p_points where id = s.id;
end $$;

create function close_paid(p_session uuid, p_staff uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s table_sessions; b record; cfg settings; used int := 0; earned int := 0; have int;
begin
  select * into s from table_sessions where id = p_session;
  select * into b from bill_of(p_session);
  select * into cfg from settings;
  if s.customer_id is not null then
    select points into have from customers where id = s.customer_id for update;
    if b.points_discount > 0 then used := ceil(b.points_discount::numeric / cfg.point_value); end if;
    if used > have then raise exception 'Khách không còn đủ điểm (còn %). Sửa lại số điểm đổi.', have; end if;
    earned := b.total / cfg.vnd_per_point;
    if used > 0 then
      insert into point_entries (customer_id, session_id, delta, kind, created_by) values (s.customer_id, s.id, -used, 'redeem', p_staff);
    end if;
    if earned > 0 then
      insert into point_entries (customer_id, session_id, delta, kind, created_by) values (s.customer_id, s.id, earned, 'earn', p_staff);
    end if;
    update customers set points = points - used + earned where id = s.customer_id;
  end if;
  -- đơn còn chờ duyệt không được làm nữa
  update order_items set status = 'cancelled', cancel_reason = 'Bàn đã tính tiền' where session_id = s.id and status = 'awaiting';
  update orders set status = 'rejected' where session_id = s.id and status = 'awaiting';
  update service_calls set done_at = now(), done_by = p_staff where session_id = s.id and done_at is null;
  update table_sessions set status = 'closed', close_reason = 'paid', closed_at = now(), closed_by = p_staff,
    business_date = business_date(now()), subtotal = b.subtotal, discount = b.discount,
    points_discount = b.points_discount, total = b.total
    where id = s.id;
end $$;

-- p_expected: số còn lại mà thu ngân đang thấy. Nếu khách vừa gọi thêm thì dừng lại để kiểm tra.
create function take_payment(p_session uuid, p_method text, p_amount int, p_expected int, p_key uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier'); s table_sessions; b record; sh uuid; remaining int;
begin
  select * into s from table_sessions where id = p_session for update;
  if exists (select 1 from payments where client_key = p_key) then
    return jsonb_build_object('closed', s.status = 'closed');
  end if;
  s := lock_open_session(p_session);
  select id into sh from shifts where closed_at is null for share;
  if sh is null then raise exception 'Chưa mở ca. Mở ca trước khi thu tiền.'; end if;
  select * into b from bill_of(s.id);
  remaining := b.total - b.paid;
  if remaining <> p_expected then raise exception 'Bill vừa thay đổi. Kiểm tra lại số tiền rồi thu.'; end if;
  if p_amount > remaining then raise exception 'Số tiền lớn hơn phần còn lại của bill.'; end if;
  insert into payments (session_id, shift_id, method, amount, client_key, received_by)
    values (s.id, sh, p_method, p_amount, p_key, me);
  if p_amount = remaining then perform close_paid(s.id, me); end if;
  return jsonb_build_object('closed', p_amount = remaining);
end $$;

create function close_zero_bill(p_session uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'waiter'); s table_sessions; b record;
begin
  s := lock_open_session(p_session);
  select * into b from bill_of(s.id);
  if b.total <> b.paid then raise exception 'Bill còn tiền chưa thu.'; end if;
  perform close_paid(s.id, me);
end $$;

create function walkout_session(p_session uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier'); s table_sessions; b record;
begin
  s := lock_open_session(p_session);
  if trim(coalesce(p_reason, '')) = '' then raise exception 'Ghi lý do đóng bill chưa thu đủ.'; end if;
  select * into b from bill_of(s.id);
  update order_items set status = 'cancelled', cancel_reason = 'Khách bỏ về' where session_id = s.id and status in ('awaiting', 'queued');
  update orders set status = 'rejected' where session_id = s.id and status = 'awaiting';
  update service_calls set done_at = now(), done_by = me where session_id = s.id and done_at is null;
  update table_sessions set status = 'closed', close_reason = 'walkout', close_note = trim(p_reason), closed_at = now(), closed_by = me,
    business_date = business_date(now()), subtotal = b.subtotal, discount = b.discount,
    points_discount = b.points_discount, total = b.total where id = s.id;
  perform log_action(me, 'walkout', s.id, jsonb_build_object('unpaid', b.total - b.paid, 'reason', trim(p_reason)));
end $$;

-- Hủy khoản thu nhầm. Nếu bill đã đóng thì mở lại và trả điểm về như cũ.
create function void_payment(p_payment uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier'); p payments; s table_sessions; net int;
begin
  if trim(coalesce(p_reason, '')) = '' then raise exception 'Ghi lý do hủy khoản thu.'; end if;
  select * into s from table_sessions where id = (select session_id from payments where id = p_payment) for update;
  select * into p from payments where id = p_payment for update;
  if p.id is null or p.voided_at is not null then raise exception 'Khoản thu này đã được hủy.'; end if;
  perform 1 from shifts where id = p.shift_id and closed_at is null for share;
  if not found then raise exception 'Ca thu khoản này đã chốt nên không hủy được.'; end if;
  if s.status = 'closed' then
    if s.close_reason <> 'paid' then raise exception 'Bill này không mở lại được.'; end if;
    if my_role() <> 'owner' then raise exception 'Chỉ chủ quán mở lại bill đã đóng.' using errcode = '42501'; end if;
    if exists (select 1 from table_sessions where table_id = s.table_id and status <> 'closed') then
      raise exception 'Bàn đang có khách mới nên chưa mở lại bill được.';
    end if;
    select coalesce(sum(delta), 0) into net from point_entries where session_id = s.id;
    if net <> 0 then
      if (select points from customers where id = s.customer_id for update) < net then
        raise exception 'Khách đã dùng số điểm của bill này.';
      end if;
      insert into point_entries (customer_id, session_id, delta, kind, note, created_by)
        values (s.customer_id, s.id, -net, 'reversal', 'Mở lại bill', me);
      update customers set points = points - net where id = s.customer_id;
    end if;
    update table_sessions set status = 'open', close_reason = null, closed_at = null, closed_by = null, business_date = null,
      subtotal = null, discount = null, points_discount = null, total = null where id = s.id;
  end if;
  update payments set voided_at = now() where id = p.id;
  perform log_action(me, 'void_payment', s.id, jsonb_build_object('amount', p.amount, 'method', p.method, 'reason', trim(p_reason)));
end $$;

create function open_shift(p_cash int) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier'); sid uuid;
begin
  insert into shifts (opened_by, opening_cash) values (me, p_cash) on conflict do nothing returning id into sid;
  if sid is null then raise exception 'Đang có ca mở rồi.'; end if;
  return sid;
end $$;

create function close_shift(p_counted int, p_note text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier'); s shifts; cash int;
begin
  select * into s from shifts where closed_at is null for update;
  if s.id is null then raise exception 'Không có ca nào đang mở.'; end if;
  select coalesce(sum(amount), 0) into cash from payments where shift_id = s.id and method = 'cash' and voided_at is null;
  update shifts set closed_by = me, closed_at = now(), counted_cash = p_counted, expected_cash = s.opening_cash + cash,
    note = trim(coalesce(p_note, '')) where id = s.id;
  return jsonb_build_object('expected', s.opening_cash + cash, 'counted', p_counted);
end $$;

-- ================= ĐẶT BÀN, BÀI HÁT, KHÁCH THÂN THIẾT =================

create function set_reservation(p_id uuid, p_status text, p_table uuid, p_force boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'waiter'); r reservations; clash text;
begin
  perform 1 from tables where id = p_table for update;
  select * into r from reservations where id = p_id for update;
  if r.id is null or r.status in ('seated', 'cancelled', 'no_show') then raise exception 'Đặt bàn này đã được xử lý.'; end if;
  if p_status not in ('confirmed', 'cancelled', 'no_show') then raise exception 'Trạng thái không hợp lệ.'; end if;
  if p_status = 'confirmed' and p_table is not null and not p_force then
    select x.name || ' lúc ' || to_char(x.starts_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI') into clash from reservations x
      where x.table_id = p_table and x.id <> r.id and x.status = 'confirmed'
        and abs(extract(epoch from x.starts_at - r.starts_at)) < 3 * 3600 limit 1;
    if clash is not null then return jsonb_build_object('clash', clash); end if;
  end if;
  update reservations set status = p_status, table_id = p_table, handled_by = me where id = r.id;
  return jsonb_build_object('ok', true);
end $$;

create function staff_reserve(p_name text, p_phone text, p_size int, p_at timestamptz, p_note text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'cashier', 'waiter'); rid uuid;
begin
  insert into reservations (name, phone, party_size, starts_at, note, handled_by)
    values (trim(p_name), p_phone, p_size, p_at, trim(coalesce(p_note, '')), me) returning id into rid;
  return rid;
end $$;

create function set_song_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner', 'stage', 'cashier', 'waiter');
begin
  update song_requests set status = p_status where id = p_id;
end $$;

create function reset_pin(p_customer uuid, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare me uuid := require_role('owner', 'cashier');
begin
  if p_pin !~ '^\d{6}$' then raise exception 'PIN gồm đúng 6 chữ số.'; end if;
  insert into customer_secrets (customer_id, pin_hash) values (p_customer, crypt(p_pin, gen_salt('bf', 8)))
    on conflict (customer_id) do update set pin_hash = excluded.pin_hash, failed = 0, locked_until = null;
  perform log_action(me, 'reset_pin', null, jsonb_build_object('phone_end', (select right(phone, 3) from customers where id = p_customer)));
end $$;

create function adjust_points(p_customer uuid, p_delta int, p_note text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := require_role('owner');
begin
  if trim(coalesce(p_note, '')) = '' then raise exception 'Ghi lý do chỉnh điểm.'; end if;
  update customers set points = points + p_delta where id = p_customer and points + p_delta >= 0;
  if not found then raise exception 'Khách không đủ điểm để trừ.'; end if;
  insert into point_entries (customer_id, delta, kind, note, created_by) values (p_customer, p_delta, 'adjust', trim(p_note), me);
end $$;

create function rotate_table_token(p_table uuid) returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  perform require_role('owner');
  update tables set token = encode(gen_random_bytes(9), 'hex') where id = p_table;
end $$;

-- ================= MÀN HÌNH TỔNG HỢP =================

create function floor_state() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform require_role('owner', 'cashier', 'waiter');
  return jsonb_build_object(
    'shift_open', exists (select 1 from shifts where closed_at is null),
    'tables', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'area', t.area, 'seats', t.seats) order by t.sort, t.name), '[]')
      from tables t where t.active or exists (select 1 from table_sessions x where x.table_id = t.id and x.status <> 'closed')),
    'sessions', (select coalesce(jsonb_agg(
      (to_jsonb(s) - 'join_failed' - 'join_locked_until') || jsonb_build_object(
        'bill', (select to_jsonb(b) from bill_of(s.id) b),
        'customer', (select jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'points', c.points) from customers c where c.id = s.customer_id),
        'calls', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'kind', k.kind, 'created_at', k.created_at)), '[]')
          from service_calls k where k.session_id = s.id and k.done_at is null),
        'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'method', p.method, 'amount', p.amount, 'created_at', p.created_at) order by p.created_at), '[]')
          from payments p where p.session_id = s.id and p.voided_at is null),
        'orders', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'status', o.status, 'note', o.note, 'created_at', o.created_at,
            'by_staff', o.placed_by is not null,
            'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.created_at, i.id), '[]') from order_items i where i.order_id = o.id)) order by o.created_at), '[]')
          from orders o where o.session_id = s.id and o.status <> 'rejected')
      ) order by s.created_at), '[]') from table_sessions s where s.status <> 'closed'),
    -- món đã xong nhưng chưa mang ra, kể cả bàn vừa tính tiền
    'ready', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'qty', i.qty, 'options', i.options, 'note', i.note,
        'ready_at', i.ready_at, 'table', t.name) order by i.ready_at), '[]')
      from order_items i join table_sessions s on s.id = i.session_id join tables t on t.id = s.table_id where i.status = 'ready'),
    'reservations', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'table_id', r.table_id, 'starts_at', r.starts_at,
        'party_size', r.party_size, 'status', r.status) order by r.starts_at), '[]')
      from reservations r where r.status in ('requested', 'confirmed') and business_date(r.starts_at) = business_date(now())),
    'requested_count', (select count(*) from reservations where status = 'requested' and starts_at > now() - interval '3 hours'));
end $$;

create function station_queue(p_station text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform require_role('owner', 'cashier', p_station);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'table', t.name, 'note', o.note, 'queued_at', o.accepted_at, 'items', x.items)
      order by o.accepted_at), '[]')
    from orders o join table_sessions s on s.id = o.session_id join tables t on t.id = s.table_id
    join lateral (select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'qty', i.qty, 'options', i.options, 'note', i.note, 'status', i.status)
        order by i.created_at, i.id) items, bool_or(i.status in ('queued', 'making')) busy
      from order_items i where i.order_id = o.id and i.station = p_station
        and (i.status in ('queued', 'making', 'ready'))) x on x.items is not null
    where o.status = 'accepted' and x.busy);
end $$;

create function bill_detail(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s table_sessions; b record;
begin
  perform require_role('owner', 'cashier');
  select * into s from table_sessions where id = p_session;
  if s.id is null then return null; end if;
  select * into b from bill_of(s.id);
  return jsonb_build_object('id', s.id, 'bill_no', s.bill_no, 'status', s.status, 'close_reason', s.close_reason, 'close_note', s.close_note,
    'opened_at', s.opened_at, 'closed_at', s.closed_at, 'guest_count', s.guest_count, 'discount_reason', s.discount_reason,
    'table', (select name from tables where id = s.table_id), 'closed_by', (select name from staff where id = s.closed_by),
    'customer', (select name from customers where id = s.customer_id), 'items', session_lines(s.id),
    'bill', jsonb_build_object('subtotal', coalesce(s.subtotal, b.subtotal), 'discount', coalesce(s.discount, b.discount),
      'points_discount', coalesce(s.points_discount, b.points_discount), 'total', coalesce(s.total, b.total), 'paid', b.paid),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'method', method, 'amount', amount, 'created_at', created_at, 'voided', voided_at is not null) order by created_at), '[]')
      from payments where session_id = s.id));
end $$;

create function report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform require_role('owner');
  if p_to < p_from or p_to - p_from > 400 then raise exception 'Chọn khoảng thời gian tối đa 400 ngày.'; end if;
  return (
    with paid as (select * from table_sessions ts where ts.close_reason = 'paid' and ts.business_date between p_from and p_to),
    items as (select i.* from order_items i join paid p on p.id = i.session_id where i.status not in ('cancelled', 'awaiting'))
    select jsonb_build_object(
      'revenue', (select coalesce(sum(total), 0) from paid),
      'subtotal', (select coalesce(sum(subtotal), 0) from paid),
      'discount', (select coalesce(sum(discount), 0) from paid),
      'points_discount', (select coalesce(sum(points_discount), 0) from paid),
      'bills', (select count(*) from paid where subtotal > 0),
      'guests', (select coalesce(sum(guest_count), 0) from paid where subtotal > 0),
      'days', (select jsonb_agg(jsonb_build_object('date', d::date, 'revenue', coalesce(r.revenue, 0), 'bills', coalesce(r.bills, 0)) order by d)
        from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
        left join (select p.business_date bd, sum(p.total) revenue, count(*) filter (where p.subtotal > 0) bills from paid p group by 1) r on r.bd = d::date),
      'hours', (select coalesce(jsonb_agg(jsonb_build_object('hour', h, 'amount', a)
          order by (h + 24 - (select day_cutoff_hour from settings)) % 24), '[]') from
        (select extract(hour from created_at at time zone 'Asia/Ho_Chi_Minh')::int h, sum(line_total) a from items group by 1) x),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'station', station, 'qty', q, 'amount', a) order by a desc, name), '[]') from
        (select name, station, sum(qty) q, sum(line_total) a from items group by 1, 2) x),
      'methods', (select coalesce(jsonb_object_agg(method, a), '{}') from
        (select pm.method, sum(pm.amount) a from payments pm join paid p on p.id = pm.session_id where pm.voided_at is null group by 1) x),
      'shows', (select coalesce(jsonb_agg(jsonb_build_object('title', w.title, 'performer', w.performer, 'starts_at', w.starts_at,
          'revenue', (select coalesce(sum(p.total), 0) from paid p where p.business_date = business_date(w.starts_at)),
          'bills', (select count(*) from paid p where p.business_date = business_date(w.starts_at) and p.subtotal > 0)) order by w.starts_at desc), '[]')
        from shows w where business_date(w.starts_at) between p_from and p_to),
      'walkouts', (select jsonb_build_object('count', count(*), 'unpaid', coalesce(sum(s.total -
          (select coalesce(sum(amount), 0) from payments where session_id = s.id and voided_at is null)), 0))
        from table_sessions s where s.close_reason = 'walkout' and s.business_date between p_from and p_to)));
end $$;

-- ---------- Quyền gọi hàm: mặc định đóng hết, mở từng hàm ----------
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
do $$
declare
  f record;
  staff_fns text[] := array['my_role','approve_orders','reject_order','staff_open_table','staff_add_order','set_items_status','set_available',
    'move_session','merge_session','resolve_call','set_discount','link_customer','redeem_points','take_payment','close_zero_bill','walkout_session',
    'void_payment','open_shift','close_shift','set_reservation','staff_reserve','set_song_status','reset_pin','adjust_points','rotate_table_token',
    'floor_state','station_queue','bill_detail','report','business_date'];
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname = any(staff_fns) then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.proname like 'guest\_%' or f.proname = 'business_date' then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
