-- Club: Helsinki-day booking selection, keeping real loyalty grants closed.
alter table singbox_club_demo.bookings add column source_booking_id bigint unique;
comment on column singbox_club_demo.bookings.source_booking_id is 'Stable test-only mapping to a booking in the booking system; never updates source.';
create function singbox_club_demo.current_day_bookings()
returns table(source_id bigint,label text,starts_at timestamp,ends_at timestamp,payment_status text,status text,is_test boolean,refunded boolean,quantity integer,minutes numeric)
language sql stable security invoker set search_path='' as $$
  with date_context as (select (now() at time zone 'Europe/Helsinki')::date as today),
  src as (
    select b.id,b.status,b.is_test,b.payment_status,b.paid_amount,
      b.booking_date+b.start_time as starts_at,
      b.booking_date+b.end_time+case when b.end_time<b.start_time then interval '1 day' else interval '0' end as ends_at,
      coalesce(r.name,'Huone '||b.room_id::text,'Huone') as room_name,
      exists(select 1 from public.booking_refunds f where f.booking_id=b.id) as refunded,d.today
    from public.bookings b cross join date_context d left join public.rooms r on r.id=b.room_id
    where b.booking_date between d.today-1 and d.today and b.start_time is not null and b.end_time is not null
  )
  select id,room_name||' · #'||id::text||' · '||to_char(starts_at,'HH24:MI')||'–'||to_char(ends_at,'HH24:MI'),
    starts_at,ends_at,case when payment_status='paid' and paid_amount>0 and not refunded then 'paid' else 'unpaid' end,
    status,is_test,refunded,singbox_club_demo.hours_for_booking(starts_at,ends_at),extract(epoch from (ends_at-starts_at))/60
  from src
  where starts_at::date=today or (starts_at::date<today and ends_at>today::timestamp);
$$;
revoke all on function singbox_club_demo.current_day_bookings() from public,anon,authenticated;
create or replace function singbox_club_demo.booking_action_for_actor(p_action text,p_booking_id uuid,p_token uuid,p_actor uuid,p_employee bigint,p_device bigint,p_admin boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  v_booking singbox_club_demo.bookings%rowtype;
  v_code singbox_club_demo.codes%rowtype;
  v_quantity int;
  v_count int;
  v_now timestamptz;
  v_today date:=(now() at time zone 'Europe/Helsinki')::date;
  v_actual record;
begin
  if p_action='samples' then
    if not p_admin then raise exception 'Vain ylläpitäjä luo testivarauksia.' using errcode='42501';end if;
    insert into singbox_club_demo.bookings(label,starts_at,ends_at,payment_status,status)
    select x.label,(v_today+time '22:00'),(v_today+time '22:00')+make_interval(mins=>x.minutes),x.payment_status,x.status
    from (values
      ('Testivaraus · 1 h',60,'paid','confirmed'),
      ('Testivaraus · 2 h',120,'paid','confirmed'),
      ('Testivaraus · 3 h (yön yli)',180,'paid','confirmed'),
      ('Testivaraus · 1 h 30 min',90,'paid','confirmed'),
      ('Testivaraus · maksamatta',120,'unpaid','confirmed'),
      ('Testivaraus · peruttu',120,'paid','cancelled')
    ) as x(label,minutes,payment_status,status);
  end if;
  if p_action in ('list','samples') then
    insert into singbox_club_demo.bookings(source_booking_id,label,starts_at,ends_at,payment_status,status)
    select a.source_id,a.label,a.starts_at,a.ends_at,a.payment_status,case when a.status='confirmed' then 'confirmed' else 'cancelled' end
    from singbox_club_demo.current_day_bookings() a
    where a.is_test and a.ends_at>a.starts_at
    order by a.source_id
    on conflict(source_booking_id) do nothing;
    return jsonb_build_object('ok',true,'admin',p_admin,'day',v_today,'bookings',(
      select coalesce(jsonb_agg(to_jsonb(b) order by b.source,b.starts_at,b.label),'[]'::jsonb) from (
        select coalesce(d.id::text,'live-'||a.source_id::text) as id,a.label,a.starts_at,a.payment_status,a.status,a.quantity,a.minutes,
          coalesce(d.id is not null and exists(select 1 from singbox_club_demo.stamps s where s.booking_id=d.id),false) as used,
          'day'::text as source,a.is_test and d.id is not null as can_grant_test,a.refunded
        from singbox_club_demo.current_day_bookings() a
        left join singbox_club_demo.bookings d on d.source_booking_id=a.source_id and a.is_test
        union all
        select d.id::text,d.label,d.starts_at,d.payment_status,d.status,singbox_club_demo.hours_for_booking(d.starts_at,d.ends_at),
          extract(epoch from (d.ends_at-d.starts_at))/60,
          exists(select 1 from singbox_club_demo.stamps s where s.booking_id=d.id),
          'sample'::text,true,false
        from singbox_club_demo.bookings d
        where d.source_booking_id is null and d.starts_at::date=v_today
      ) b
    ));
  end if;
  if p_action is null or p_action not in ('inspect','grant') then raise exception 'Tuntematon toiminto.' using errcode='22023';end if;
  -- Check live, server-owned reservation values. Lock booking for grant so parallel calls
  -- cannot claim one reservation twice, even across different accounts.
  if p_action='grant' then
    select * into v_booking from singbox_club_demo.bookings where id=p_booking_id for update;
  else
    select * into v_booking from singbox_club_demo.bookings where id=p_booking_id;
  end if;
  if not found then return jsonb_build_object('ok',false,'reason','booking_required');end if;
  if v_booking.source_booking_id is not null then
    if p_action='grant' then
      perform 1 from public.bookings where id=v_booking.source_booking_id for share;
    end if;
    select * into v_actual from singbox_club_demo.current_day_bookings() a where a.source_id=v_booking.source_booking_id;
    if not found then return jsonb_build_object('ok',false,'reason','booking_not_today');end if;
    if not v_actual.is_test then return jsonb_build_object('ok',false,'reason','booking_test_only');end if;
    v_booking.starts_at:=v_actual.starts_at;v_booking.ends_at:=v_actual.ends_at;
    v_booking.status:=v_actual.status;v_booking.payment_status:=v_actual.payment_status;
  elsif v_booking.starts_at::date<>v_today then
    return jsonb_build_object('ok',false,'reason','booking_not_today');
  end if;
  if v_booking.status<>'confirmed' or v_booking.payment_status<>'paid' then
    return jsonb_build_object('ok',false,'reason','booking_unpaid');end if;
  v_quantity:=singbox_club_demo.hours_for_booking(v_booking.starts_at,v_booking.ends_at);
  if v_quantity<1 then return jsonb_build_object('ok',false,'reason','booking_short');end if;
  if exists(select 1 from singbox_club_demo.stamps where booking_id=v_booking.id) then
    return jsonb_build_object('ok',false,'reason','purchase_used');end if;
  select c.* into v_code from singbox_club_demo.codes c join public.report_admins a on a.auth_user_id=c.owner_id where c.token=p_token;
  if not found then return jsonb_build_object('ok',false,'reason','invalid');end if;
  if p_action='grant' then
    perform 1 from singbox_club_demo.passes where owner_id=v_code.owner_id for update;
    select * into v_code from singbox_club_demo.codes where token=p_token;
    if not found then return jsonb_build_object('ok',false,'reason','invalid');end if;
  end if;
  v_now:=clock_timestamp();
  if v_code.used_at is not null then return jsonb_build_object('ok',false,'reason','used');end if;
  if v_code.expires_at<=v_now then return jsonb_build_object('ok',false,'reason','expired');end if;
  select coalesce(sum(quantity),0)::int into v_count from singbox_club_demo.stamps where owner_id=v_code.owner_id;
  if p_action='inspect' then
    return jsonb_build_object('ok',true,'stamps',v_count,'quantity',v_quantity,'booking_id',v_booking.id,'expires_at',v_code.expires_at,'server_now',v_now);
  end if;
  update singbox_club_demo.codes set used_at=clock_timestamp() where token=p_token and used_at is null and expires_at>clock_timestamp();
  if not found then return jsonb_build_object('ok',false,'reason','expired');end if;
  insert into singbox_club_demo.stamps(owner_id,token,purchase_ref,quantity,booking_id,issued_by,staff_device_id,issued_employee_id)
  values(v_code.owner_id,p_token,'BOOKING-'||v_booking.id,v_quantity,v_booking.id,p_actor,p_device,p_employee);
  return jsonb_build_object('ok',true,'quantity',v_quantity,'stamps',v_count+v_quantity);
end;
$$;
