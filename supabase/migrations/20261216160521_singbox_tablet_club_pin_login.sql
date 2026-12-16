-- Paired-tablet PIN authentication for the isolated Club test.
-- No changes to employee portal passwords, production payments or discounts.
create schema singbox_tablet_auth;
revoke all on schema singbox_tablet_auth from public,anon,authenticated;
grant usage on schema singbox_tablet_auth to anon,authenticated;
create table singbox_tablet_auth.staff_pins (
  employee_id bigint primary key references singbox_workforce.employees(id) on delete cascade,
  pin_hash text not null,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null,
  failures integer not null default 0,
  window_start timestamptz not null default clock_timestamp(),
  blocked_until timestamptz
);
create table singbox_tablet_auth.device_limits (
  device_id bigint primary key references public.tablet_devices(id) on delete cascade,
  failures integer not null default 0,
  window_start timestamptz not null default clock_timestamp(),
  blocked_until timestamptz
);
create table singbox_tablet_auth.sessions (
  token_hash bytea primary key,
  device_id bigint not null unique references public.tablet_devices(id) on delete cascade,
  device_key_hash bytea not null,
  employee_id bigint not null references singbox_tablet_auth.staff_pins(employee_id) on delete cascade,
  created_at timestamptz not null,
  last_seen timestamptz not null,
  expires_at timestamptz not null
);
alter table singbox_tablet_auth.staff_pins enable row level security;
alter table singbox_tablet_auth.device_limits enable row level security;
alter table singbox_tablet_auth.sessions enable row level security;
revoke all on all tables in schema singbox_tablet_auth from public,anon,authenticated;
alter table singbox_club_demo.stamps add column issued_employee_id bigint;
-- Shared booking operation is private. External wrappers must authenticate the actor first.
create function singbox_club_demo.booking_action_for_actor(p_action text,p_booking_id uuid,p_token uuid,p_actor uuid,p_employee bigint,p_device bigint,p_admin boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  v_booking singbox_club_demo.bookings%rowtype;
  v_code singbox_club_demo.codes%rowtype;
  v_quantity int;
  v_count int;
  v_now timestamptz;
begin
  if p_action='samples' then
    if not p_admin then raise exception 'Vain ylläpitäjä luo testivarauksia.' using errcode='42501';end if;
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
    return jsonb_build_object('ok',true,'admin',p_admin,'bookings',(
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
  insert into singbox_club_demo.stamps(owner_id,token,purchase_ref,quantity,booking_id,issued_by,staff_device_id,issued_employee_id)
  values(v_code.owner_id,p_token,'BOOKING-'||v_booking.id,v_quantity,v_booking.id,p_actor,p_device,p_employee);
  return jsonb_build_object('ok',true,'quantity',v_quantity,'stamps',v_count+v_quantity);
end;
$$;

revoke all on function singbox_club_demo.booking_action_for_actor(text,uuid,uuid,uuid,bigint,bigint,boolean) from public,anon,authenticated;

-- The standalone admin scanner remains available for preparing test examples.
-- Ordinary tablet staff only use PIN, never a shared admin password.
create or replace function singbox_club_demo.staff_booking_action(p_action text,p_booking_id uuid default null,p_token uuid default null,p_device_uuid uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_device bigint;
begin
  if v_uid is null or not exists(select 1 from public.report_admins where auth_user_id=v_uid) then
    raise exception 'Ylläpitäjän testi. Työntekijä käyttää tabletin PIN-koodia.' using errcode='42501';
  end if;
  if p_device_uuid is not null then
    select id into v_device from public.tablet_devices where device_uuid=p_device_uuid and device_type='staff' and active for share;
    if not found then return jsonb_build_object('ok',false,'reason','device_revoked');end if;
  end if;
  return singbox_club_demo.booking_action_for_actor(p_action,p_booking_id,p_token,v_uid,null,v_device,true);
end;
$$;

create function singbox_tablet_auth.admin_action(p_action text,p_employee_id bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_pin text; v_name text; v_bytes bytea; v_random int; v_old_hash text;
begin
  if v_uid is null or not exists(select 1 from public.report_admins where auth_user_id=v_uid) then
    raise exception 'Vain ylläpitäjä voi hallita PIN-koodeja.' using errcode='42501';
  end if;
  if p_action='list' then
    return jsonb_build_object('ok',true,'employees',(
      select coalesce(jsonb_agg(jsonb_build_object('employee_id',e.id,'has_pin',p.employee_id is not null) order by e.id),'[]'::jsonb)
      from singbox_workforce.employees e left join singbox_tablet_auth.staff_pins p on p.employee_id=e.id where e.active
    ));
  elsif p_action='revoke' then
    delete from singbox_tablet_auth.staff_pins where employee_id=p_employee_id;
    return jsonb_build_object('ok',true);
  elsif p_action='generate' then
    select e.name into v_name from singbox_workforce.employees e join singbox_club.staff_access a on a.employee_id=e.id
    where e.id=p_employee_id and e.active and a.can_issue_stamps;
    if not found then raise exception 'Ota työntekijän leimaamisoikeus ensin käyttöön.' using errcode='22023';end if;
    select pin_hash into v_old_hash from singbox_tablet_auth.staff_pins where employee_id=p_employee_id for update;
    -- Uniform random six digit PIN. Never store or return it in a list.
    loop
      v_bytes:=extensions.gen_random_bytes(3);
      v_random:=get_byte(v_bytes,0)*65536+get_byte(v_bytes,1)*256+get_byte(v_bytes,2);
      if v_random<16000000 then
        v_pin:=lpad(mod(v_random,1000000)::text,6,'0');
        exit when v_old_hash is null or extensions.crypt(v_pin,v_old_hash)<>v_old_hash;
      end if;
    end loop;
    insert into singbox_tablet_auth.staff_pins(employee_id,pin_hash,created_by)
      values(p_employee_id,extensions.crypt(v_pin,extensions.gen_salt('bf',10)),v_uid)
    on conflict(employee_id) do update set pin_hash=excluded.pin_hash,created_by=excluded.created_by,
      created_at=clock_timestamp(),failures=0,window_start=clock_timestamp(),blocked_until=null;
    delete from singbox_tablet_auth.sessions where employee_id=p_employee_id;
    return jsonb_build_object('ok',true,'pin',v_pin,'name',v_name);
  else raise exception 'Tuntematon PIN-toiminto.' using errcode='22023';end if;
end;
$$;
revoke all on function singbox_tablet_auth.admin_action(text,bigint) from public,anon,authenticated;
grant execute on function singbox_tablet_auth.admin_action(text,bigint) to authenticated;
create function public.singbox_tablet_pin_admin(p_action text,p_employee_id bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
 select singbox_tablet_auth.admin_action(p_action,p_employee_id)
$$;
revoke all on function public.singbox_tablet_pin_admin(text,bigint) from public,anon,authenticated;
grant execute on function public.singbox_tablet_pin_admin(text,bigint) to authenticated;

-- Anon is intentional: this endpoint authenticates a paired device and a personal
-- PIN/session, not a Supabase email login. No access to other application APIs.
create function singbox_tablet_auth.tablet_action(p_action text,p_device_uuid uuid,p_employee_id bigint default null,p_pin text default null,p_session text default null,p_booking_id uuid default null,p_qr_token uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_device bigint;
  v_name text;
  v_auth_user uuid;
  v_now timestamptz:=clock_timestamp();
  v_limit singbox_tablet_auth.device_limits%rowtype;
  v_cred singbox_tablet_auth.staff_pins%rowtype;
  v_session singbox_tablet_auth.sessions%rowtype;
  v_token text; v_hash bytea;
  v_valid boolean:=false;
begin
  -- Device credential is validated on every request; revoked tablets cannot log in
  -- or use an existing session. Row lock serializes with device revocation.
  select id into v_device from public.tablet_devices where device_uuid=p_device_uuid and device_type='staff' and active for share;
  if not found then return jsonb_build_object('ok',false,'reason','device_revoked');end if;
  if p_action='staff_list' then
    return jsonb_build_object('ok',true,'employees',(
      select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',e.name) order by e.name),'[]'::jsonb)
      from singbox_workforce.employees e join singbox_club.staff_access a on a.employee_id=e.id
      join singbox_tablet_auth.staff_pins p on p.employee_id=e.id
      where e.active and a.can_issue_stamps
    ));
  elsif p_action='login' then
    insert into singbox_tablet_auth.device_limits(device_id) values(v_device) on conflict do nothing;
    select * into v_limit from singbox_tablet_auth.device_limits where device_id=v_device for update;
    if v_limit.blocked_until>v_now then return jsonb_build_object('ok',false,'reason','pin_locked');end if;
    if v_limit.window_start<=v_now-interval '5 minutes' then
      update singbox_tablet_auth.device_limits set failures=0,window_start=v_now,blocked_until=null where device_id=v_device returning * into v_limit;
    end if;
    select p.* into v_cred from singbox_tablet_auth.staff_pins p
      join singbox_workforce.employees e on e.id=p.employee_id
      join singbox_club.staff_access a on a.employee_id=e.id
      where p.employee_id=p_employee_id and e.active and a.can_issue_stamps for update of p;
    if found then
      if v_cred.blocked_until>v_now then return jsonb_build_object('ok',false,'reason','pin_locked');end if;
      if v_cred.window_start<=v_now-interval '5 minutes' then
        update singbox_tablet_auth.staff_pins set failures=0,window_start=v_now,blocked_until=null where employee_id=p_employee_id returning * into v_cred;
      end if;
      if p_pin ~ '^[0-9]{6}$' then
        v_valid:=extensions.crypt(p_pin,v_cred.pin_hash)=v_cred.pin_hash;
      end if;
    end if;
    if not coalesce(v_valid,false) then
      update singbox_tablet_auth.device_limits set failures=failures+1,blocked_until=case when failures+1>=5 then v_now+interval '5 minutes' else null end
        where device_id=v_device returning * into v_limit;
      if v_cred.employee_id is not null then
        update singbox_tablet_auth.staff_pins set failures=failures+1,blocked_until=case when failures+1>=5 then v_now+interval '5 minutes' else null end
          where employee_id=p_employee_id returning * into v_cred;
      end if;
      return jsonb_build_object('ok',false,'reason',case when v_limit.blocked_until>v_now or v_cred.blocked_until>v_now then 'pin_locked' else 'pin_invalid' end);
    end if;
    select name into v_name from singbox_workforce.employees where id=p_employee_id;
    update singbox_tablet_auth.staff_pins set failures=0,window_start=v_now,blocked_until=null where employee_id=p_employee_id;
    v_token:=encode(extensions.gen_random_bytes(32),'hex');v_hash:=extensions.digest(v_token,'sha256');
    -- Only one authenticated employee at a time per paired tablet.
    delete from singbox_tablet_auth.sessions where device_id=v_device;
    insert into singbox_tablet_auth.sessions(token_hash,device_id,device_key_hash,employee_id,created_at,last_seen,expires_at)
      values(v_hash,v_device,extensions.digest(p_device_uuid::text,'sha256'),p_employee_id,v_now,v_now,v_now+interval '12 hours');
    return jsonb_build_object('ok',true,'session',v_token,'name',v_name);
  end if;
  if p_session is null or p_session !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok',false,'reason','session_required');end if;
  v_hash:=extensions.digest(p_session,'sha256');
  select * into v_session from singbox_tablet_auth.sessions where token_hash=v_hash and device_id=v_device and device_key_hash=extensions.digest(p_device_uuid::text,'sha256') for update;
  if not found then return jsonb_build_object('ok',false,'reason','session_required');end if;
  if p_action='logout' then
    delete from singbox_tablet_auth.sessions where token_hash=v_hash;
    return jsonb_build_object('ok',true);
  end if;
  if v_session.expires_at<=v_now or v_session.last_seen<=v_now-interval '30 minutes' then
    delete from singbox_tablet_auth.sessions where token_hash=v_hash;
    return jsonb_build_object('ok',false,'reason','session_required');
  end if;
  select e.name,e.auth_user_id into v_name,v_auth_user from singbox_workforce.employees e join singbox_club.staff_access a on a.employee_id=e.id
    where e.id=v_session.employee_id and e.active and a.can_issue_stamps;
  if not found then
    delete from singbox_tablet_auth.sessions where token_hash=v_hash;
    return jsonb_build_object('ok',false,'reason','session_required');
  end if;
  if p_action not in ('session','list','inspect','grant') or p_action is null then
    return jsonb_build_object('ok',false,'reason','invalid');
  end if;
  update singbox_tablet_auth.sessions set last_seen=v_now where token_hash=v_hash;
  if p_action='session' then return jsonb_build_object('ok',true,'name',v_name);end if;
  return singbox_club_demo.booking_action_for_actor(p_action,p_booking_id,p_qr_token,v_auth_user,v_session.employee_id,v_device,false);
end;
$$;
revoke all on function singbox_tablet_auth.tablet_action(text,uuid,bigint,text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function singbox_tablet_auth.tablet_action(text,uuid,bigint,text,text,uuid,uuid) to anon,authenticated;
create function public.singbox_tablet_pin_action(p_action text,p_device_uuid uuid,p_employee_id bigint default null,p_pin text default null,p_session text default null,p_booking_id uuid default null,p_qr_token uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
 select singbox_tablet_auth.tablet_action(p_action,p_device_uuid,p_employee_id,p_pin,p_session,p_booking_id,p_qr_token)
$$;
revoke all on function public.singbox_tablet_pin_action(text,uuid,bigint,text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.singbox_tablet_pin_action(text,uuid,bigint,text,text,uuid,uuid) to anon,authenticated;
comment on schema singbox_tablet_auth is 'PIN-tunnistus paritetulle henkilökunnan tabletille. Ei anna Supabase Auth -tunnuksia tai oikeuksia muihin järjestelmiin.';

-- Invalidate PIN sessions immediately even if an administrator later restores access.
create function singbox_tablet_auth.invalidate_employee_session()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_schema='singbox_workforce' then
    delete from singbox_tablet_auth.sessions where employee_id=old.id;
  else
    delete from singbox_tablet_auth.sessions where employee_id=old.employee_id;
  end if;
  return new;
end;
$$;
revoke all on function singbox_tablet_auth.invalidate_employee_session() from public,anon,authenticated;
create trigger club_pin_clear_on_employee_active_change after update of active on singbox_workforce.employees
for each row when(old.active is distinct from new.active) execute function singbox_tablet_auth.invalidate_employee_session();
create trigger club_pin_clear_on_permission_change after update of can_issue_stamps on singbox_club.staff_access
for each row when(old.can_issue_stamps is distinct from new.can_issue_stamps) execute function singbox_tablet_auth.invalidate_employee_session();
create function singbox_tablet_auth.invalidate_device_session()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from singbox_tablet_auth.sessions where device_id=old.id;
  return new;
end;
$$;
revoke all on function singbox_tablet_auth.invalidate_device_session() from public,anon,authenticated;
create trigger club_pin_clear_on_device_change after update of active,device_uuid,device_type on public.tablet_devices
for each row when(old.active is distinct from new.active or old.device_uuid is distinct from new.device_uuid or old.device_type is distinct from new.device_type)
execute function singbox_tablet_auth.invalidate_device_session();
