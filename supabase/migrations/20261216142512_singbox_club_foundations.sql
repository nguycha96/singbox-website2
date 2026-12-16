-- Club foundations: customer data, staff-specific permissions, and public posts.
-- Customer registration remains closed until the launch settings are deliberately changed.
create schema singbox_club;
revoke all on schema singbox_club from public, anon, authenticated;
grant usage on schema singbox_club to authenticated;

create table singbox_club.customers (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  active boolean not null default true
);
create table singbox_club.staff_access (
  employee_id bigint primary key references singbox_workforce.employees(id) on delete cascade,
  can_issue_stamps boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid not null
);
create table singbox_club.stamp_events (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references singbox_club.customers(auth_user_id) on delete cascade,
  purchase_ref text not null unique,
  issued_by uuid not null,
  created_at timestamptz not null default now()
);
create index singbox_club_stamp_customer_idx on singbox_club.stamp_events(customer_id);
alter table singbox_club.customers enable row level security;
alter table singbox_club.staff_access enable row level security;
alter table singbox_club.stamp_events enable row level security;
revoke all on all tables in schema singbox_club from public, anon, authenticated;
comment on table singbox_club.customers is 'Clubin asiakasjäsenyydet; sähköposti ja salasana ainoastaan Supabase Authissa.';
comment on table singbox_club.staff_access is 'Clubin leimaamisoikeudet nykyisille työntekijätunnuksille. Ei anna muihin järjestelmiin uusia oikeuksia.';
comment on table singbox_club.stamp_events is 'Oikeat leimat, tyhjä kunnes maksetun ostoksen tarkistus kytketään. Ei asiakas- tai työntekijäkirjoitusoikeutta.';

create table public.singbox_club_settings (
  id boolean primary key default true check(id),
  registration_open boolean not null default false
);
insert into public.singbox_club_settings(id,registration_open) values(true,false);
alter table public.singbox_club_settings enable row level security;
revoke all on public.singbox_club_settings from public, anon, authenticated;
grant select on public.singbox_club_settings to anon,authenticated;
create policy club_read_settings on public.singbox_club_settings for select to anon,authenticated using (true);

create table public.singbox_club_posts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('campaign','news')),
  title text not null check(length(btrim(title)) between 1 and 120),
  body text not null check(length(btrim(body)) between 1 and 4000),
  starts_at timestamptz,
  ends_at timestamptz,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  check(ends_at is null or starts_at is null or ends_at>starts_at)
);
create index singbox_club_posts_public_idx on public.singbox_club_posts(kind,published_at desc) where published_at is not null;
alter table public.singbox_club_posts enable row level security;
revoke all on public.singbox_club_posts from public,anon,authenticated;
grant select on public.singbox_club_posts to anon,authenticated;
create policy club_read_published on public.singbox_club_posts for select to anon,authenticated using (
  published_at is not null and published_at<=now() and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now())
);
comment on table public.singbox_club_posts is 'Clubin uutiset ja kampanjat; yleisölle näkyvät vain voimassa olevat julkaisut.';

create function singbox_club.action(p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_admin boolean;
  v_employee bigint;
  v_staff boolean := false;
  v_member boolean;
  v_id uuid;
  v_kind text;
  v_title text;
  v_body text;
  v_start timestamptz;
  v_end timestamptz;
begin
  if v_uid is null then raise exception 'Kirjaudu sisään.' using errcode='42501'; end if;
  if jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Virheelliset tiedot.' using errcode='22023'; end if;
  v_admin:=exists(select 1 from public.report_admins where auth_user_id=v_uid);
  select e.id into v_employee from singbox_workforce.employees e where e.active and e.auth_user_id=v_uid limit 1;
  v_staff:=v_admin or coalesce((select s.can_issue_stamps from singbox_club.staff_access s where s.employee_id=v_employee),false);
  if p_action='status' then
    v_member:=exists(select 1 from singbox_club.customers where auth_user_id=v_uid and active);
    return jsonb_build_object('member',v_member,'admin',v_admin,'employee',v_employee is not null,'can_issue',v_staff,
      'stamps',case when v_member then (select count(*) from singbox_club.stamp_events where customer_id=v_uid) else 0 end,
      'registration_open',(select registration_open from public.singbox_club_settings where id));
  elsif p_action='join' then
    if not exists(select 1 from public.singbox_club_settings where id and registration_open) then
      raise exception 'Rekisteröityminen ei ole vielä avoinna.' using errcode='42501';
    end if;
    if not exists(select 1 from auth.users where id=v_uid and email_confirmed_at is not null) then
      raise exception 'Vahvista sähköpostiosoitteesi ensin.' using errcode='42501';
    end if;
    insert into singbox_club.customers(auth_user_id) values(v_uid) on conflict do nothing;
    return jsonb_build_object('ok',true);
  end if;
  if not v_admin then raise exception 'Vain Clubin ylläpitäjä voi hallita julkaisuja ja oikeuksia.' using errcode='42501'; end if;
  case p_action
  when 'posts_list' then
    return jsonb_build_object('posts',(select coalesce(jsonb_agg(to_jsonb(p) order by p.updated_at desc),'[]'::jsonb) from public.singbox_club_posts p));
  when 'post_save' then
    v_kind:=p_payload->>'kind'; v_title:=btrim(p_payload->>'title'); v_body:=btrim(p_payload->>'body');
    if v_kind is null or v_kind not in ('campaign','news') or coalesce(length(v_title),0) not between 1 and 120 or coalesce(length(v_body),0) not between 1 and 4000 then
      raise exception 'Tarkista julkaisun otsikko ja sisältö.' using errcode='22023';
    end if;
    v_start:=nullif(p_payload->>'starts_at','')::timestamptz;
    v_end:=nullif(p_payload->>'ends_at','')::timestamptz;
    if v_start is not null and v_end is not null and v_end<=v_start then raise exception 'Päättymisaika on ennen alkamisaikaa.' using errcode='22023'; end if;
    v_id:=nullif(p_payload->>'id','')::uuid;
    if v_id is null then
      insert into public.singbox_club_posts(kind,title,body,starts_at,ends_at) values(v_kind,v_title,v_body,v_start,v_end) returning id into v_id;
    else
      -- Edits always return the post to draft for explicit re-publication.
      update public.singbox_club_posts set kind=v_kind,title=v_title,body=v_body,starts_at=v_start,ends_at=v_end,published_at=null,updated_at=now() where id=v_id;
      if not found then raise exception 'Julkaisua ei löytynyt.' using errcode='P0002'; end if;
    end if;
    return jsonb_build_object('ok',true,'id',v_id);
  when 'post_publish' then
    v_id:=(p_payload->>'id')::uuid;
    update public.singbox_club_posts set published_at=now(),updated_at=now() where id=v_id and (ends_at is null or ends_at>now());
    if not found then raise exception 'Julkaisua ei löytynyt tai se on päättynyt.' using errcode='22023'; end if;
    return jsonb_build_object('ok',true);
  when 'post_unpublish' then
    v_id:=(p_payload->>'id')::uuid;
    update public.singbox_club_posts set published_at=null,updated_at=now() where id=v_id;
    if not found then raise exception 'Julkaisua ei löytynyt.' using errcode='P0002'; end if;
    return jsonb_build_object('ok',true);
  when 'staff_list' then
    return jsonb_build_object('employees',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,'active',e.active,'linked',e.auth_user_id is not null,'can_issue',coalesce(s.can_issue_stamps,false)) order by e.name),'[]'::jsonb) from singbox_workforce.employees e left join singbox_club.staff_access s on s.employee_id=e.id));
  when 'staff_save' then
    v_employee:=(p_payload->>'employee_id')::bigint;
    if not exists(select 1 from singbox_workforce.employees where id=v_employee and active) then raise exception 'Työntekijä ei ole aktiivinen.' using errcode='22023'; end if;
    if jsonb_typeof(p_payload->'can_issue') is distinct from 'boolean' then raise exception 'Virheellinen käyttöoikeus.' using errcode='22023';end if;
    insert into singbox_club.staff_access(employee_id,can_issue_stamps,updated_by) values(v_employee,(p_payload->>'can_issue')::boolean,v_uid)
      on conflict(employee_id) do update set can_issue_stamps=excluded.can_issue_stamps,updated_by=v_uid,updated_at=now();
    return jsonb_build_object('ok',true);
  else raise exception 'Tuntematon Club-toiminto.' using errcode='22023';
  end case;
end;
$$;
revoke all on function singbox_club.action(text,jsonb) from public,anon,authenticated;
grant execute on function singbox_club.action(text,jsonb) to authenticated;
create function public.singbox_club_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$select singbox_club.action(p_action,p_payload);$$;
revoke all on function public.singbox_club_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.singbox_club_action(text,jsonb) to authenticated;
