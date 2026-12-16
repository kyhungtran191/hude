-- HUDE: hàm dùng chung và thao tác của khách.
-- Lỗi nghiệp vụ dùng raise exception (P0001) với câu tiếng Việt hiển thị thẳng cho người dùng.

create function business_date(ts timestamptz) returns date language sql stable security definer
set search_path = public, pg_temp as
$$ select ((ts at time zone 'Asia/Ho_Chi_Minh') - make_interval(hours => (select day_cutoff_hour from settings)))::date $$;

create function require_role(variadic roles text[]) returns uuid language plpgsql stable security definer
set search_path = public, pg_temp as $$
begin
  if coalesce(my_role() = any(roles), false) then return auth.uid(); end if;
  raise exception 'Tài khoản này không có quyền làm việc đó.' using errcode = '42501';
end $$;

create function log_action(p_staff uuid, p_action text, p_session uuid, p_detail jsonb default '{}') returns void
language sql security definer set search_path = public, pg_temp as
$$ insert into audit_log (staff_id, action, session_id, detail) values (p_staff, p_action, p_session, p_detail) $$;

create function bill_of(p_session uuid, out subtotal int, out discount int, out points_discount int, out total int, out paid int)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s table_sessions;
begin
  select * into s from table_sessions where id = p_session;
  select coalesce(sum(line_total), 0) into subtotal from order_items
    where session_id = p_session and status not in ('awaiting', 'cancelled');
  discount := least(subtotal, s.discount_amount + (subtotal::bigint * s.discount_percent / 100)::int);
  points_discount := least(subtotal - discount, s.points_to_redeem * (select point_value from settings));
  total := subtotal - discount - points_discount;
  select coalesce(sum(amount), 0) into paid from payments where session_id = p_session and voided_at is null;
end $$;

create function lock_open_session(p_session uuid) returns table_sessions
language plpgsql security definer set search_path = public, pg_temp as $$
declare s table_sessions;
begin
  select * into s from table_sessions where id = p_session for update;
  if s.id is null then raise exception 'Không tìm thấy lượt khách này.'; end if;
  if s.status <> 'open' then raise exception 'Bàn này chưa mở hoặc đã tính tiền xong.'; end if;
  return s;
end $$;

create function new_join_code() returns text language sql volatile
set search_path = public, extensions, pg_temp as
$$ select lpad(((('x' || encode(gen_random_bytes(3), 'hex'))::bit(24)::int) % 10000)::text, 4, '0') $$;

-- Ghi món vào đơn. Giá luôn lấy từ database, không tin số tiền từ điện thoại khách.
create function insert_items(p_order uuid, p_session uuid, p_items jsonb, p_status text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  line jsonb; m menu_items; opt_ids uuid[]; v_options jsonb; v_extra int; v_count int; g record; picked int;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Chưa chọn món nào.';
  end if;
  if jsonb_array_length(p_items) > 40 then raise exception 'Một đơn tối đa 40 dòng món.'; end if;
  for line in select * from jsonb_array_elements(p_items) loop
    select i.* into m from menu_items i join categories c on c.id = i.category_id
      where i.id = (line->>'menu_item_id')::uuid and i.active and c.active;
    if m.id is null then raise exception 'Có món không còn trong thực đơn. Tải lại trang rồi chọn lại.'; end if;
    if not m.available then raise exception '% vừa hết. Bỏ món này ra rồi gửi lại.', m.name; end if;

    select coalesce(array_agg(distinct x::uuid), '{}') into opt_ids
      from jsonb_array_elements_text(coalesce(line->'option_ids', '[]')) x;
    select count(*), coalesce(sum(o.price_delta), 0),
           coalesce(jsonb_agg(jsonb_build_object('group', og.name, 'name', o.name, 'price', o.price_delta) order by og.sort, o.sort), '[]')
      into v_count, v_extra, v_options
      from options o join option_groups og on og.id = o.group_id
      join item_option_groups ig on ig.group_id = og.id and ig.item_id = m.id
      where o.id = any(opt_ids);
    if v_count <> cardinality(opt_ids) then raise exception 'Tùy chọn của % đã thay đổi. Chọn lại món này.', m.name; end if;
    for g in select og.* from option_groups og join item_option_groups ig on ig.group_id = og.id where ig.item_id = m.id loop
      select count(*) into picked from options where group_id = g.id and id = any(opt_ids);
      if picked < g.min_select or picked > g.max_select then
        raise exception 'Chọn lại "%" cho %.', g.name, m.name;
      end if;
    end loop;

    insert into order_items (order_id, session_id, menu_item_id, name, station, options, note, unit_price, qty, status, queued_at)
    values (p_order, p_session, m.id, m.name, m.station, v_options, left(coalesce(line->>'note', ''), 200),
            m.price + v_extra, (line->>'qty')::int, p_status, case when p_status = 'queued' then now() end);
  end loop;
end $$;

-- ================= KHÁCH (chỉ server Next.js gọi được) =================

create function guest_live_session(p_device text) returns uuid language sql stable security definer
set search_path = public, pg_temp as $$
  select s.id from table_sessions s join session_devices d on d.session_id = s.id
  where d.device_hash = p_device and d.approved and s.status = 'open'
  order by s.created_at desc limit 1
$$;

create function guest_require(p_device text) returns table_sessions
language plpgsql security definer set search_path = public, pg_temp as $$
declare sid uuid := guest_live_session(p_device);
begin
  if sid is null then raise exception 'Bàn chưa được mở. Gọi món đầu tiên để nhân viên mở bàn.'; end if;
  return lock_open_session(sid);
end $$;

create function guest_submit_order(p_token text, p_device text, p_key uuid, p_items jsonb, p_note text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare t tables; s table_sessions; o orders; sid uuid; direct boolean := false;
begin
  select * into t from tables where token = p_token and active for update;
  if t.id is null then raise exception 'Mã QR này không còn dùng được. Nhờ nhân viên hỗ trợ.'; end if;

  select * into o from orders where client_key = p_key;
  if o.id is not null then
    if o.device_hash is distinct from p_device then raise exception 'Không gửi được đơn. Thử lại.'; end if;
    return jsonb_build_object('order_id', o.id, 'status', o.status);
  end if;

  sid := guest_live_session(p_device);
  if sid is not null then
    s := lock_open_session(sid);
    direct := true;
  else
    select * into s from table_sessions where table_id = t.id and status <> 'closed' for update;
    if s.id is null then insert into table_sessions (table_id) values (t.id) returning * into s; end if;
    if (select count(*) from orders where session_id = s.id and status = 'awaiting') >= 5 then
      raise exception 'Bàn này đang có nhiều đơn chờ duyệt. Nhờ nhân viên mở bàn giúp.';
    end if;
    insert into session_devices (session_id, device_hash) values (s.id, p_device) on conflict do nothing;
  end if;

  insert into orders (session_id, device_hash, client_key, status, note, accepted_at)
  values (s.id, p_device, p_key, case when direct then 'accepted' else 'awaiting' end, left(coalesce(p_note, ''), 300),
          case when direct then now() end)
  returning * into o;
  perform insert_items(o.id, s.id, p_items, case when direct then 'queued' else 'awaiting' end);
  return jsonb_build_object('order_id', o.id, 'status', o.status);
end $$;

-- Trả lỗi trong kết quả (không raise) để bộ đếm nhập sai được lưu lại.
create function guest_join(p_token text, p_device text, p_code text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s table_sessions;
begin
  select s1.* into s from table_sessions s1 join tables t on t.id = s1.table_id
    where t.token = p_token and t.active and s1.status = 'open' for update of s1;
  if s.id is null then return jsonb_build_object('error', 'Bàn này chưa mở. Bạn cứ chọn món và gửi đơn.'); end if;
  if s.join_locked_until > now() then
    return jsonb_build_object('error', 'Nhập sai nhiều lần. Thử lại sau 5 phút, hoặc gửi đơn để nhân viên duyệt.');
  end if;
  if s.join_code is distinct from p_code then
    update table_sessions set
      join_failed = case when join_failed >= 4 then 0 else join_failed + 1 end,
      join_locked_until = case when join_failed >= 4 then now() + interval '5 minutes' end
      where id = s.id;
    return jsonb_build_object('error', 'Mã bàn chưa đúng. Xem lại mã trên điện thoại của bạn cùng bàn.');
  end if;
  insert into session_devices (session_id, device_hash, approved) values (s.id, p_device, true)
    on conflict (session_id, device_hash) do update set approved = true;
  -- máy đã có mã thì đơn đang chờ của máy đó cũng được vào quầy
  update order_items set status = 'queued', queued_at = now() where status = 'awaiting'
    and order_id in (select id from orders where session_id = s.id and device_hash = p_device and status = 'awaiting');
  update orders set status = 'accepted', accepted_at = now()
    where session_id = s.id and device_hash = p_device and status = 'awaiting';
  update table_sessions set join_failed = 0 where id = s.id;
  return jsonb_build_object('ok', true);
end $$;

create function drop_empty_order(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o orders;
begin
  select * into o from orders where id = p_order;
  if exists (select 1 from order_items where order_id = p_order and status <> 'cancelled') then return; end if;
  if o.status = 'awaiting' then update orders set status = 'rejected' where id = p_order; end if;
  update table_sessions s set status = 'closed', closed_at = now(), close_reason = 'rejected'
    where s.id = o.session_id and s.status = 'pending'
      and not exists (select 1 from orders where session_id = s.id and status = 'awaiting');
end $$;

create function guest_cancel_item(p_device text, p_item uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare i order_items;
begin
  perform 1 from table_sessions where id = (select session_id from order_items where id = p_item) for update;
  select oi.* into i from order_items oi join session_devices d on d.session_id = oi.session_id and d.device_hash = p_device
    join orders o on o.id = oi.order_id
    where oi.id = p_item and (d.approved or o.device_hash = p_device) for update of oi;
  if i.id is null then raise exception 'Không tìm thấy món này.'; end if;
  if i.status not in ('awaiting', 'queued') then raise exception 'Quầy đã bắt đầu làm món này. Nhờ nhân viên nếu cần đổi.'; end if;
  if exists (select 1 from table_sessions where id = i.session_id and status = 'closed') then raise exception 'Bill đã đóng.'; end if;
  if (select b.paid from bill_of(i.session_id) b) > 0 then raise exception 'Bàn đang thanh toán. Nhờ nhân viên nếu cần đổi.'; end if;
  update order_items set status = 'cancelled', cancel_reason = 'Khách tự hủy' where id = p_item;
  perform drop_empty_order(i.order_id);
end $$;

create function guest_call(p_device text, p_kind text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s table_sessions := guest_require(p_device);
begin
  insert into service_calls (session_id, kind) values (s.id, p_kind) on conflict do nothing;
end $$;

create function guest_request_song(p_device text, p_title text, p_artist text, p_message text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s table_sessions := guest_require(p_device); lim int := (select song_limit from settings);
begin
  if (select count(*) from song_requests where session_id = s.id and status in ('waiting', 'accepted')) >= lim then
    raise exception 'Mỗi bàn gửi tối đa % bài đang chờ. Đợi ban nhạc hát xong rồi gửi tiếp nhé.', lim;
  end if;
  insert into song_requests (session_id, table_name, title, artist, message)
  values (s.id, (select name from tables where id = s.table_id), trim(p_title), trim(coalesce(p_artist, '')), trim(coalesce(p_message, '')));
end $$;

-- Đăng ký (p_create) hoặc đăng nhập thẻ thân thiết, rồi gắn vào bill của bàn.
create function guest_loyalty(p_device text, p_phone text, p_pin text, p_name text, p_create boolean) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare s table_sessions := guest_require(p_device); c customers; k customer_secrets;
begin
  if p_pin !~ '^\d{6}$' then return jsonb_build_object('error', 'PIN gồm đúng 6 chữ số.'); end if;
  select * into c from customers where phone = p_phone for update;
  if p_create then
    if c.id is not null then
      return jsonb_build_object('error', 'Số này đã có thẻ. Đăng nhập bằng PIN, hoặc nhờ nhân viên đặt lại PIN.');
    end if;
    insert into customers (phone, name) values (p_phone, left(trim(coalesce(p_name, '')), 80)) returning * into c;
    insert into customer_secrets (customer_id, pin_hash) values (c.id, crypt(p_pin, gen_salt('bf', 8)));
  else
    select * into k from customer_secrets where customer_id = c.id;
    if k.locked_until > now() then
      return jsonb_build_object('error', 'Nhập sai nhiều lần. Thử lại sau 15 phút hoặc nhờ nhân viên đặt lại PIN.');
    end if;
    if k.customer_id is null or crypt(p_pin, k.pin_hash) <> k.pin_hash then
      update customer_secrets set
        failed = case when failed >= 4 then 0 else failed + 1 end,
        locked_until = case when failed >= 4 then now() + interval '15 minutes' end
        where customer_id = c.id;
      return jsonb_build_object('error', 'Số điện thoại hoặc PIN chưa đúng.');
    end if;
    update customer_secrets set failed = 0, locked_until = null where customer_id = c.id;
  end if;
  if s.points_to_redeem > 0 and s.customer_id is distinct from c.id then
    return jsonb_build_object('error', 'Bill này đang đổi điểm cho thẻ khác. Nhờ thu ngân hỗ trợ.');
  end if;
  update table_sessions set customer_id = c.id where id = s.id;
  return jsonb_build_object('ok', true, 'customer_id', c.id);
end $$;

create function guest_history(p_customer uuid) returns jsonb language sql stable security definer
set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x.j order by x.closed_at desc), '[]') from (
    select s.closed_at, jsonb_build_object('date', s.business_date, 'total', s.total,
      'points', (select coalesce(sum(delta), 0) from point_entries where session_id = s.id and customer_id = p_customer),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'qty', q) order by q desc, n), '[]')
        from (select name n, sum(qty) q from order_items where session_id = s.id and status not in ('cancelled', 'awaiting') group by name) y)) j
    from table_sessions s where s.customer_id = p_customer and s.close_reason = 'paid'
    order by s.closed_at desc limit 20) x
$$;

create function guest_reserve(p_name text, p_phone text, p_size int, p_at timestamptz, p_note text, p_source text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('reserve' || p_source));
  if p_at < now() + interval '30 minutes' then raise exception 'Chọn giờ đến cách hiện tại ít nhất 30 phút.'; end if;
  if p_at > now() + interval '60 days' then raise exception 'Chỉ nhận đặt bàn trong vòng 60 ngày tới.'; end if;
  if (select count(*) from reservations where created_at > now() - interval '1 hour'
      and (source_hash = p_source or phone = p_phone)) >= 5 then
    raise exception 'Bạn đã gửi nhiều yêu cầu. Gọi trực tiếp cho quán để được giúp nhanh hơn.';
  end if;
  insert into reservations (name, phone, party_size, starts_at, note, source_hash)
  values (trim(p_name), p_phone, p_size, p_at, trim(coalesce(p_note, '')), p_source);
end $$;

create function session_lines(p_session uuid, p_only_device text default null) returns jsonb language sql stable security definer
set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'name', i.name, 'qty', i.qty, 'options', i.options, 'note', i.note, 'line_total', i.line_total,
    'status', i.status, 'cancel_reason', i.cancel_reason, 'created_at', i.created_at) order by i.created_at, i.id), '[]')
  from order_items i join orders o on o.id = i.order_id
  where i.session_id = p_session and (p_only_device is null or o.device_hash = p_only_device)
$$;

-- Mọi thứ trang khách cần, trong một lần hỏi.
create function guest_state(p_token text, p_device text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t tables; s table_sessions; b record; res jsonb;
begin
  select * into t from tables where token = p_token and active;
  if t.id is null then return jsonb_build_object('phase', 'invalid'); end if;
  res := jsonb_build_object('table', t.name, 'sold_out',
    (select coalesce(jsonb_agg(id), '[]') from menu_items where active and not available));

  select * into s from table_sessions where id = guest_live_session(p_device);
  if s.id is not null then
    select * into b from bill_of(s.id);
    return res || jsonb_build_object(
      'phase', 'open', 'table', (select name from tables where id = s.table_id), 'code', s.join_code,
      'items', session_lines(s.id), 'bill', to_jsonb(b),
      'calls', (select coalesce(jsonb_agg(kind), '[]') from service_calls where session_id = s.id and done_at is null),
      'songs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'artist', artist, 'status', status) order by created_at), '[]')
                from song_requests where session_id = s.id),
      -- máy đã mở bàn thấy tên và điểm; lịch sử cần PIN
      'customer', (select jsonb_build_object('name', name, 'points', points, 'phone_end', right(phone, 3)) from customers where id = s.customer_id));
  end if;

  select s1.* into s from table_sessions s1 join session_devices d on d.session_id = s1.id
    where d.device_hash = p_device and s1.table_id = t.id and s1.status <> 'closed'
      and exists (select 1 from orders where session_id = s1.id and device_hash = p_device and status = 'awaiting') limit 1;
  if s.id is not null then
    return res || jsonb_build_object('phase', 'waiting', 'items', session_lines(s.id, p_device), 'can_join', s.status = 'open');
  end if;

  select s1.* into s from table_sessions s1 join session_devices d on d.session_id = s1.id
    where d.device_hash = p_device and s1.closed_at > now() - interval '3 hours'
      and ((d.approved and s1.close_reason = 'paid') or s1.close_reason = 'rejected')
    order by s1.closed_at desc limit 1;
  return res || jsonb_build_object(
    'phase', 'new',
    'can_join', exists (select 1 from table_sessions where table_id = t.id and status = 'open'),
    'last', case when s.id is not null then jsonb_build_object(
      'id', s.id, 'reason', s.close_reason, 'bill_no', s.bill_no, 'total', s.total, 'subtotal', s.subtotal,
      'discount', coalesce(s.discount, 0) + coalesce(s.points_discount, 0),
      'items', case when s.close_reason = 'paid' then session_lines(s.id) else '[]'::jsonb end) end);
end $$;
