-- Test-only gift cards. No financial or production booking records are changed.
create table singbox_management.gift_cards (
 id uuid primary key default gen_random_uuid(),
 code_hash bytea unique not null,
 issue_request_id uuid unique not null,
 code_suffix text not null check (length(code_suffix)=4),
 kind text not null check (kind in ('money','hours')),
 initial_units integer not null check (initial_units>0 and initial_units<=1000000),
 balance_units integer not null check (balance_units>=0 and balance_units<=initial_units),
 purpose text not null check (purpose in ('sale','compensation')),
 reference text not null default '' check (length(reference)<=120),
 created_at timestamptz not null default now(),
 created_by uuid not null,
 valid_until date,
 revoked_at timestamptz,
 revoked_by uuid,
 is_test boolean not null default true check (is_test=true)
);
create table singbox_management.gift_card_events (
 id uuid primary key default gen_random_uuid(),
 card_id uuid not null references singbox_management.gift_cards(id),
 event_type text not null check (event_type in ('issued','test_redeemed','revoked')),
 units integer not null check (units>=0),
 remaining_units integer not null check (remaining_units>=0),
 request_id uuid,
 actor uuid,
 reason text not null default '' check(length(reason)<=120),
 created_at timestamptz not null default now(),
 unique(card_id,request_id)
);
alter table singbox_management.gift_cards enable row level security;
alter table singbox_management.gift_card_events enable row level security;
revoke all on singbox_management.gift_cards,singbox_management.gift_card_events from public,anon,authenticated;
grant usage on schema singbox_management to service_role;
grant select,update on singbox_management.gift_cards to service_role;
grant select,insert on singbox_management.gift_card_events to service_role;

create function singbox_management.gift_card_admin(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_uid uuid; v_card singbox_management.gift_cards%rowtype;
 v_kind text; v_units integer; v_request uuid; v_reason text; v_purpose text; v_reference text; v_expiry date;
 v_raw text; v_code text; v_today date:=(now() at time zone 'Europe/Helsinki')::date;
begin
 v_uid := singbox_management.require_admin();
 if p_action='list' then
   return coalesce((select jsonb_agg(jsonb_build_object(
     'id',g.id,'suffix',g.code_suffix,'kind',g.kind,'initial_units',g.initial_units,'balance_units',g.balance_units,
     'purpose',g.purpose,'reference',g.reference,'created_at',g.created_at,'valid_until',g.valid_until,'revoked_at',g.revoked_at,
     'status',case when g.revoked_at is not null then 'revoked' when g.valid_until<v_today then 'expired' when g.balance_units=0 then 'used' else 'active' end
   ) order by g.created_at desc) from singbox_management.gift_cards g),'[]'::jsonb);
 elsif p_action='history' then
   select * into v_card from singbox_management.gift_cards where id=(p_payload->>'id')::uuid;
   if not found then raise exception 'Lahjakorttia ei löydy.'; end if;
   return coalesce((select jsonb_agg(jsonb_build_object('type',e.event_type,'units',e.units,'remaining_units',e.remaining_units,'created_at',e.created_at,'reason',e.reason) order by e.created_at desc) from singbox_management.gift_card_events e where e.card_id=v_card.id),'[]'::jsonb);
 elsif p_action='issue' then
   v_kind:=p_payload->>'kind'; v_units:=(p_payload->>'units')::integer; v_request:=(p_payload->>'request_id')::uuid;
   if v_request is null then raise exception 'Pyyntötunniste puuttuu.'; end if;
   if exists(select 1 from singbox_management.gift_cards where issue_request_id=v_request) then raise exception 'Lahjakortti luotiin jo. Tarkista lista; jos koodi katosi, mitätöi kortti ja luo uusi.'; end if;
   v_purpose:=p_payload->>'purpose'; v_reference:=left(coalesce(trim(p_payload->>'reference'),''),120);
   v_expiry:=nullif(p_payload->>'valid_until','')::date;
   if v_kind is null or v_kind not in ('money','hours') or v_units is null or v_units<1 or v_units>1000000 or (v_kind='hours' and v_units>100) or v_purpose is null or v_purpose not in ('sale','compensation') or (v_expiry is not null and v_expiry<v_today) then
      raise exception 'Tarkista lahjakortin tiedot.';
   end if;
   v_raw:=upper(encode(extensions.gen_random_bytes(12),'hex'));
   v_code:='SB-'||substr(v_raw,1,6)||'-'||substr(v_raw,7,6)||'-'||substr(v_raw,13,6)||'-'||substr(v_raw,19,6);
   insert into singbox_management.gift_cards(code_hash,issue_request_id,code_suffix,kind,initial_units,balance_units,purpose,reference,created_by,valid_until)
   values(extensions.digest('SB'||v_raw,'sha256'),v_request,right(v_raw,4),v_kind,v_units,v_units,v_purpose,v_reference,v_uid,v_expiry) returning * into v_card;
   insert into singbox_management.gift_card_events(card_id,event_type,units,remaining_units,actor,reason) values(v_card.id,'issued',v_units,v_units,v_uid,v_purpose);
   return jsonb_build_object('id',v_card.id,'code',v_code,'kind',v_kind,'units',v_units,'valid_until',v_expiry);
 elsif p_action='revoke' then
   v_reason:=trim(coalesce(p_payload->>'reason',''));
   if length(v_reason)<1 or length(v_reason)>120 then raise exception 'Anna mitätöinnin syy.'; end if;
   select * into v_card from singbox_management.gift_cards where id=(p_payload->>'id')::uuid for update;
   if not found or v_card.revoked_at is not null then raise exception 'Lahjakortti ei ole käytössä.'; end if;
   update singbox_management.gift_cards set revoked_at=now(),revoked_by=v_uid where id=v_card.id;
   insert into singbox_management.gift_card_events(card_id,event_type,units,remaining_units,actor,reason) values(v_card.id,'revoked',0,v_card.balance_units,v_uid,v_reason);
   return jsonb_build_object('ok',true);
 else raise exception 'Tuntematon toiminto.';
 end if;
end; $$;
revoke all on function singbox_management.gift_card_admin(text,jsonb) from public,anon,authenticated;
grant execute on function singbox_management.gift_card_admin(text,jsonb) to authenticated;
create function public.singbox_gift_card_admin(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select singbox_management.gift_card_admin(p_action,p_payload);$$;
revoke all on function public.singbox_gift_card_admin(text,jsonb) from public,anon,authenticated;
grant execute on function public.singbox_gift_card_admin(text,jsonb) to authenticated;

-- Only the dedicated Edge Function may look up or simulate consumption.
-- Even with a valid code, this cannot affect a non-test card or an actual booking.
create function public.singbox_gift_card_test_operation(p_code text,p_action text,p_units integer default null,p_request uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_norm text:=upper(regexp_replace(coalesce(p_code,''),'[-[:space:]]','','g'));
 v_card singbox_management.gift_cards%rowtype;
 v_event singbox_management.gift_card_events%rowtype;
begin
 if v_norm !~ '^SB[0-9A-F]{24}$' or p_action not in ('quote','consume') then return null; end if;
 select * into v_card from singbox_management.gift_cards where code_hash=extensions.digest(v_norm,'sha256') and is_test for update;
 if not found then return null; end if;
 if p_action='consume' and p_request is not null then
   select * into v_event from singbox_management.gift_card_events where card_id=v_card.id and request_id=p_request;
   if found then
      if v_event.units<>p_units or v_event.event_type<>'test_redeemed' then return null; end if;
      return jsonb_build_object('kind',v_card.kind,'balance_units',v_event.remaining_units,'used_units',v_event.units,'is_test',true);
   end if;
 end if;
 if v_card.revoked_at is not null or v_card.balance_units<=0 or v_card.valid_until < (now() at time zone 'Europe/Helsinki')::date then return null; end if;
 if p_action='quote' then
   return jsonb_build_object('kind',v_card.kind,'balance_units',v_card.balance_units,'suffix',v_card.code_suffix,'is_test',true);
 end if;
 if p_request is null or p_units is null or p_units<=0 or p_units>v_card.balance_units then return null; end if;
 update singbox_management.gift_cards set balance_units=balance_units-p_units where id=v_card.id returning * into v_card;
 insert into singbox_management.gift_card_events(card_id,event_type,units,remaining_units,request_id,reason)
 values(v_card.id,'test_redeemed',p_units,v_card.balance_units,p_request,'Varaussivun maksusimulaatio');
 return jsonb_build_object('kind',v_card.kind,'balance_units',v_card.balance_units,'used_units',p_units,'is_test',true);
end;$$;
revoke all on function public.singbox_gift_card_test_operation(text,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.singbox_gift_card_test_operation(text,text,integer,uuid) to service_role;
