-- Closed Club test: a grant represents a paid simulated karaoke booking.
-- No actual booking, payment, real customer or real loyalty records are modified.
create table singbox_club_demo.bookings (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  starts_at timestamp not null,
  ends_at timestamp not null check (ends_at>starts_at),
  payment_status text not null check(payment_status in ('paid','unpaid')),
  status text not null check(status in ('confirmed','cancelled')),
  created_at timestamptz not null default clock_timestamp()
);
alter table singbox_club_demo.bookings enable row level security;
revoke all on singbox_club_demo.bookings from public, anon, authenticated;
alter table singbox_club_demo.stamps
  add column quantity integer not null default 1 check(quantity>0),
  add column booking_id uuid unique references singbox_club_demo.bookings(id),
  add column issued_by uuid,
  add column staff_device_id bigint;
-- Existing test stamps remain one stamp per old event. New grants are linked globally
-- to one booking, not just unique per customer.
create function singbox_club_demo.hours_for_booking(p_start timestamp,p_end timestamp)
returns integer language sql immutable strict set search_path='' as $$
  select greatest(0,floor(extract(epoch from (p_end-p_start))/3600)::integer)
$$;
revoke all on function singbox_club_demo.hours_for_booking(timestamp,timestamp) from public,anon,authenticated;

create or replace function singbox_club_demo.action(p_action text, p_token uuid default null, p_purchase_ref text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_code singbox_club_demo.codes%rowtype;
  v_count int;
  v_now timestamptz;
begin
  if v_uid is null or not exists(select 1 from public.report_admins a where a.auth_user_id=v_uid) then
    raise exception 'Testi on vain ylläpitäjälle.' using errcode='42501';
  end if;
  -- Old UI cannot issue amounts using generated or typed references any more.
  if p_action in ('inspect','grant') then
    return jsonb_build_object('ok',false,'reason','booking_required');
  end if;
  if p_action is null or p_action not in ('status','issue') then
    raise exception 'Tuntematon testitoiminto.' using errcode='22023';
  end if;
  insert into singbox_club_demo.passes(owner_id) values(v_uid) on conflict do nothing;
  if p_action='issue' then
    perform 1 from singbox_club_demo.passes where owner_id=v_uid for update;
  end if;
  select coalesce(sum(quantity),0)::int into v_count from singbox_club_demo.stamps where owner_id=v_uid;
  if p_action='status' then return jsonb_build_object('ok',true,'stamps',v_count); end if;
  v_now:=clock_timestamp();
  select * into v_code from singbox_club_demo.codes where owner_id=v_uid and used_at is null and expires_at>v_now order by issued_at desc limit 1;
  if not found then
    insert into singbox_club_demo.codes(owner_id,issued_at,expires_at) values(v_uid,v_now,v_now+interval '30 seconds') returning * into v_code;
  end if;
  return jsonb_build_object('ok',true,'token',v_code.token,'expires_at',v_code.expires_at,'server_now',v_now,'stamps',v_count);
end;
$$;

create function singbox_club_demo.staff_booking_action(p_action text,p_booking_id uuid default null,p_token uuid default null,p_device_uuid uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid();
  v_admin boolean;
  v_device bigint;
  v_booking singbox_club_demo.bookings%rowtype;
  v_code singbox_club_demo.codes%rowtype;
  v_quantity int;
  v_count int;
  v_now timestamptz;
begin
  if v_uid is null then raise exception 'Kirjaudu sisään.' using errcode='42501';end if;
  v_admin:=exists(select 1 from public.report_admins a where a.auth_user_id=v_uid);
  if not v_admin and not exists(
    select 1 from singbox_workforce.employees e join singbox_club.staff_access a on a.employee_id=e.id
    where e.auth_user_id=v_uid and e.active and a.can_issue_stamps
  ) then raise exception 'Clubin leimaamisoikeus puuttuu.' using errcode='42501';end if;
  if p_device_uuid is not null then
    select id into v_device from public.tablet_devices where device_uuid=p_device_uuid and device_type='staff' and active for share;
    if not found then return jsonb_build_object('ok',false,'reason','device_revoked');end if;
  elsif not v_admin then
    return jsonb_build_object('ok',false,'reason','device_required');
  end if;
  if p_action='samples' then
    if not v_admin then raise exception 'Vain ylläpitäjä luo testivarauksia.' using errcode='42501';end if;
    insert into singbox_club_demo.bookings(label,starts_at,ends_at,payment_status,status)
    select x.label,(current_date+time '22:00'),(current_date+time '22:00')+make_interval(mins=>x.minutes),x.payment_status,x.status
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
    return jsonb_build_object('ok',true,'admin',v_admin,'bookings',(
      select coalesce(jsonb_agg(to_jsonb(b) order by b.created_at desc,b.label),'[]'::jsonb) from (
        select d.id,d.label,d.created_at,d.payment_status,d.status,singbox_club_demo.hours_for_booking(d.starts_at,d.ends_at) as quantity,
          extract(epoch from (d.ends_at-d.starts_at))/60 as minutes,
          exists(select 1 from singbox_club_demo.stamps s where s.booking_id=d.id) as used
        from singbox_club_demo.bookings d order by d.created_at desc,d.label limit 60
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
  insert into singbox_club_demo.stamps(owner_id,token,purchase_ref,quantity,booking_id,issued_by,staff_device_id)
  values(v_code.owner_id,p_token,'BOOKING-'||v_booking.id,v_quantity,v_booking.id,v_uid,v_device);
  return jsonb_build_object('ok',true,'quantity',v_quantity,'stamps',v_count+v_quantity);
end;
$$;
revoke all on function singbox_club_demo.staff_booking_action(text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function singbox_club_demo.staff_booking_action(text,uuid,uuid,uuid) to authenticated;
create function public.singbox_club_demo_staff_booking(p_action text,p_booking_id uuid default null,p_token uuid default null,p_device_uuid uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
  select singbox_club_demo.staff_booking_action(p_action,p_booking_id,p_token,p_device_uuid)
$$;
revoke all on function public.singbox_club_demo_staff_booking(text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.singbox_club_demo_staff_booking(text,uuid,uuid,uuid) to authenticated;
comment on table singbox_club_demo.bookings is 'Ainoastaan erillisiä kuvitteellisia testivarauksia. Ei oikeita varauksia tai maksuja.';
comment on function public.singbox_club_demo_staff_booking(text,uuid,uuid,uuid) is 'Suljettu Club-testi: varauskohtainen, palvelimella laskettu leimamäärä.';
