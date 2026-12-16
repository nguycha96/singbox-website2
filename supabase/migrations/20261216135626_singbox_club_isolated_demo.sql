-- Isolated SiNG BOX Club prototype. No existing records or policies changed.
create schema singbox_club_demo;
revoke all on schema singbox_club_demo from public, anon, authenticated;
grant usage on schema singbox_club_demo to authenticated;

create table singbox_club_demo.passes (
  owner_id uuid primary key,
  created_at timestamptz not null default now()
);
create table singbox_club_demo.codes (
  token uuid primary key default gen_random_uuid(),
  owner_id uuid not null references singbox_club_demo.passes(owner_id),
  issued_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  used_at timestamptz,
  check (expires_at > issued_at)
);
create index club_demo_codes_owner_idx on singbox_club_demo.codes(owner_id, issued_at desc);
create table singbox_club_demo.stamps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references singbox_club_demo.passes(owner_id),
  token uuid not null unique references singbox_club_demo.codes(token),
  purchase_ref text not null check (length(purchase_ref) between 1 and 80),
  created_at timestamptz not null default clock_timestamp(),
  unique(owner_id, purchase_ref)
);
alter table singbox_club_demo.passes enable row level security;
alter table singbox_club_demo.codes enable row level security;
alter table singbox_club_demo.stamps enable row level security;
revoke all on all tables in schema singbox_club_demo from public, anon, authenticated;
comment on schema singbox_club_demo is 'SiNG BOX Club – suljettu testi, ei oikeita asiakas- tai myyntitietoja';

create function singbox_club_demo.action(p_action text, p_token uuid default null, p_purchase_ref text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code singbox_club_demo.codes%rowtype;
  v_count int;
  v_now timestamptz;
  v_ref text;
begin
  if v_uid is null or not exists(select 1 from public.report_admins a where a.auth_user_id=v_uid) then
    raise exception 'Testi on vain ylläpitäjälle.' using errcode='42501';
  end if;
  if p_action is null or p_action not in ('status','issue','inspect','grant') then
    raise exception 'Tuntematon testitoiminto.' using errcode='22023';
  end if;
  if p_action in ('status','issue') then
    insert into singbox_club_demo.passes(owner_id) values(v_uid) on conflict do nothing;
  end if;
  -- Serialize all requests that modify a pass so concurrent scans never grant two stamps.
  if p_action in ('issue','grant') then
    perform 1 from singbox_club_demo.passes where owner_id=v_uid for update;
    if not found then return jsonb_build_object('ok',false,'reason','invalid'); end if;
  end if;
  select count(*)::int into v_count from singbox_club_demo.stamps where owner_id=v_uid;
  if p_action='status' then
    return jsonb_build_object('ok',true,'stamps',v_count);
  end if;
  v_now := clock_timestamp();
  if p_action='issue' then
    select * into v_code from singbox_club_demo.codes where owner_id=v_uid and used_at is null and expires_at > v_now order by issued_at desc limit 1;
    if not found then
      insert into singbox_club_demo.codes(owner_id,issued_at,expires_at) values(v_uid,v_now,v_now+interval '30 seconds') returning * into v_code;
    end if;
    return jsonb_build_object('ok',true,'token',v_code.token,'expires_at',v_code.expires_at,'server_now',v_now,'stamps',v_count);
  end if;
  select * into v_code from singbox_club_demo.codes where owner_id=v_uid and token=p_token;
  if not found then return jsonb_build_object('ok',false,'reason','invalid'); end if;
  if v_code.used_at is not null then return jsonb_build_object('ok',false,'reason','used'); end if;
  if v_code.expires_at <= v_now then return jsonb_build_object('ok',false,'reason','expired'); end if;
  if p_action='inspect' then
    return jsonb_build_object('ok',true,'expires_at',v_code.expires_at,'server_now',v_now,'stamps',v_count);
  end if;
  v_ref:=upper(btrim(coalesce(p_purchase_ref,'')));
  if v_ref !~ '^TEST-[A-Z0-9-]{1,60}$' then return jsonb_build_object('ok',false,'reason','purchase_required'); end if;
  if exists(select 1 from singbox_club_demo.stamps where owner_id=v_uid and purchase_ref=v_ref) then
    return jsonb_build_object('ok',false,'reason','purchase_used');
  end if;
  -- Recheck expiration at the moment of committing the stamp.
  update singbox_club_demo.codes set used_at=clock_timestamp()
  where token=p_token and owner_id=v_uid and used_at is null and expires_at > clock_timestamp();
  if not found then return jsonb_build_object('ok',false,'reason','expired'); end if;
  insert into singbox_club_demo.stamps(owner_id,token,purchase_ref) values(v_uid,p_token,v_ref);
  return jsonb_build_object('ok',true,'stamps',v_count+1);
end;
$$;
revoke all on function singbox_club_demo.action(text,uuid,text) from public, anon, authenticated;
grant execute on function singbox_club_demo.action(text,uuid,text) to authenticated;
create function public.singbox_club_demo_action(p_action text, p_token uuid default null, p_purchase_ref text default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select singbox_club_demo.action(p_action,p_token,p_purchase_ref);
$$;
revoke all on function public.singbox_club_demo_action(text,uuid,text) from public, anon, authenticated;
grant execute on function public.singbox_club_demo_action(text,uuid,text) to authenticated;
comment on function public.singbox_club_demo_action(text,uuid,text) is 'SiNG BOX Club – vain ylläpitäjille, testitoiminnot.';
