-- Add independently editable English campaign/news content. Preserve existing roles and RLS.
alter table public.singbox_club_posts
  add column title_en text,
  add column body_en text,
  add constraint club_posts_title_en_length check (title_en is null or length(btrim(title_en)) between 1 and 120),
  add constraint club_posts_body_en_length check (body_en is null or length(btrim(body_en)) between 1 and 4000),
  add constraint club_posts_published_bilingual check (published_at is null or (title_en is not null and body_en is not null));

CREATE OR REPLACE FUNCTION singbox_club.action(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_title_en text;
  v_body_en text;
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
    v_title_en:=nullif(btrim(p_payload->>'title_en'),'');
    v_body_en:=nullif(btrim(p_payload->>'body_en'),'');
    if coalesce(length(v_title_en),0)>120 or coalesce(length(v_body_en),0)>4000 then
      raise exception 'Tarkista englanninkielinen otsikko ja sisältö.' using errcode='22023';
    end if;
    v_start:=nullif(p_payload->>'starts_at','')::timestamptz;
    v_end:=nullif(p_payload->>'ends_at','')::timestamptz;
    if v_start is not null and v_end is not null and v_end<=v_start then raise exception 'Päättymisaika on ennen alkamisaikaa.' using errcode='22023'; end if;
    v_id:=nullif(p_payload->>'id','')::uuid;
    if v_id is null then
      insert into public.singbox_club_posts(kind,title,body,title_en,body_en,starts_at,ends_at) values(v_kind,v_title,v_body,v_title_en,v_body_en,v_start,v_end) returning id into v_id;
    else
      -- Edits always return the post to draft for explicit re-publication.
      update public.singbox_club_posts set kind=v_kind,title=v_title,body=v_body,title_en=case when p_payload ? 'title_en' then v_title_en else title_en end,body_en=case when p_payload ? 'body_en' then v_body_en else body_en end,starts_at=v_start,ends_at=v_end,published_at=null,updated_at=now() where id=v_id;
      if not found then raise exception 'Julkaisua ei löytynyt.' using errcode='P0002'; end if;
    end if;
    return jsonb_build_object('ok',true,'id',v_id);
  when 'post_publish' then
    v_id:=(p_payload->>'id')::uuid;
    if exists(select 1 from public.singbox_club_posts where id=v_id and (title_en is null or body_en is null)) then
      raise exception 'Täytä englanninkielinen otsikko ja sisältö ennen julkaisua.' using errcode='22023';
    end if;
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
$function$;

notify pgrst, 'reload schema';
